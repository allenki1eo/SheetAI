import express from "express";
import multer from "multer";
import * as XLSX from "xlsx";

const router = express.Router();
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 50 * 1024 * 1024 } });

// POST /api/excel/import - Import Excel/CSV file
router.post("/import", upload.single("file"), (req, res) => {
  if (!req.file) {
    return res.status(400).json({ error: "No file uploaded" });
  }

  try {
    const workbook = XLSX.read(req.file.buffer, { type: "buffer", cellDates: true, cellNF: true, cellStyles: true });

    const sheets = workbook.SheetNames.map((name, index) => {
      const ws = workbook.Sheets[name];
      const range = XLSX.utils.decode_range(ws["!ref"] || "A1:A1");

      // Convert to our cell data format
      const celldata = [];
      for (let r = range.s.r; r <= range.e.r; r++) {
        for (let c = range.s.c; c <= range.e.c; c++) {
          const cellAddr = XLSX.utils.encode_cell({ r, c });
          const cell = ws[cellAddr];
          if (cell) {
            const cellObj = {
              r,
              c,
              v: {
                v: cell.v,
                m: cell.w || String(cell.v ?? ""),
                ct: getCellType(cell),
              },
            };
            if (cell.f) cellObj.v.f = cell.f;
            if (cell.s) {
              const style = {};
              if (cell.s.font) {
                if (cell.s.font.bold) style.bl = 1;
                if (cell.s.font.italic) style.it = 1;
                if (cell.s.font.underline) style.un = 1;
                if (cell.s.font.sz) style.fs = cell.s.font.sz;
                if (cell.s.font.color?.rgb) style.fc = "#" + cell.s.font.color.rgb.substring(2);
              }
              if (cell.s.fill?.fgColor?.rgb) style.bg = "#" + cell.s.fill.fgColor.rgb.substring(2);
              if (cell.s.alignment) {
                if (cell.s.alignment.horizontal) style.ht = cell.s.alignment.horizontal === "center" ? 0 : cell.s.alignment.horizontal === "right" ? 2 : 1;
                if (cell.s.alignment.vertical) style.vt = cell.s.alignment.vertical === "middle" ? 0 : cell.s.alignment.vertical === "bottom" ? 2 : 1;
              }
              if (Object.keys(style).length > 0) cellObj.v = { ...cellObj.v, ...style };
            }
            celldata.push(cellObj);
          }
        }
      }

      // Get merged cells
      const merge = (ws["!merges"] || []).map((m) => ({
        r: m.s.r,
        c: m.s.c,
        rs: m.e.r - m.s.r + 1,
        cs: m.e.c - m.s.c + 1,
      }));

      // Get column widths
      const columnlen = {};
      if (ws["!cols"]) {
        ws["!cols"].forEach((col, i) => {
          if (col && col.wch) columnlen[i] = Math.round(col.wch * 7);
        });
      }

      return {
        name,
        order: index,
        status: index === 0 ? 1 : 0,
        celldata,
        merge,
        columnlen,
        row: Math.max(range.e.r + 1, 100),
        column: Math.max(range.e.c + 1, 26),
      };
    });

    res.json({
      sheets,
      sheetCount: sheets.length,
      fileName: req.file.originalname,
    });
  } catch (err) {
    console.error("Import error:", err);
    res.status(500).json({ error: "Failed to parse file: " + err.message });
  }
});

// POST /api/excel/export - Export to Excel
router.post("/export", (req, res) => {
  const { sheets, fileName = "spreadsheet" } = req.body;

  if (!sheets || !Array.isArray(sheets)) {
    return res.status(400).json({ error: "Sheets data is required" });
  }

  try {
    const workbook = XLSX.utils.book_new();

    sheets.forEach((sheet) => {
      const ws = {};
      let maxR = 0;
      let maxC = 0;

      (sheet.celldata || []).forEach((cell) => {
        const { r, c, v } = cell;
        if (v === null || v === undefined) return;

        const cellAddr = XLSX.utils.encode_cell({ r, c });
        const value = v?.v ?? v;
        const cellObj = {};

        if (typeof value === "number") {
          cellObj.t = "n";
          cellObj.v = value;
        } else if (typeof value === "boolean") {
          cellObj.t = "b";
          cellObj.v = value;
        } else if (value instanceof Date) {
          cellObj.t = "d";
          cellObj.v = value;
        } else {
          cellObj.t = "s";
          cellObj.v = String(value ?? "");
        }

        if (v?.f) cellObj.f = v.f;
        cellObj.w = v?.m || String(value ?? "");

        ws[cellAddr] = cellObj;
        maxR = Math.max(maxR, r);
        maxC = Math.max(maxC, c);
      });

      ws["!ref"] = XLSX.utils.encode_range({ s: { r: 0, c: 0 }, e: { r: maxR, c: maxC } });

      // Column widths
      if (sheet.columnlen) {
        ws["!cols"] = [];
        Object.entries(sheet.columnlen).forEach(([i, w]) => {
          ws["!cols"][parseInt(i)] = { wch: Math.round(w / 7) };
        });
      }

      XLSX.utils.book_append_sheet(workbook, ws, sheet.name || `Sheet${sheets.indexOf(sheet) + 1}`);
    });

    const buffer = XLSX.write(workbook, { type: "buffer", bookType: "xlsx" });

    res.setHeader("Content-Type", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
    res.setHeader("Content-Disposition", `attachment; filename="${fileName}.xlsx"`);
    res.send(buffer);
  } catch (err) {
    console.error("Export error:", err);
    res.status(500).json({ error: "Failed to export: " + err.message });
  }
});

// POST /api/excel/export-csv - Export active sheet to CSV
router.post("/export-csv", (req, res) => {
  const { sheet, fileName = "spreadsheet" } = req.body;

  if (!sheet) return res.status(400).json({ error: "Sheet data required" });

  try {
    const ws = {};
    let maxR = 0;
    let maxC = 0;

    (sheet.celldata || []).forEach((cell) => {
      const { r, c, v } = cell;
      if (!v) return;
      const cellAddr = XLSX.utils.encode_cell({ r, c });
      ws[cellAddr] = { t: "s", v: String(v?.v ?? v ?? "") };
      maxR = Math.max(maxR, r);
      maxC = Math.max(maxC, c);
    });

    ws["!ref"] = XLSX.utils.encode_range({ s: { r: 0, c: 0 }, e: { r: maxR, c: maxC } });

    const csv = XLSX.utils.sheet_to_csv(ws);
    res.setHeader("Content-Type", "text/csv");
    res.setHeader("Content-Disposition", `attachment; filename="${fileName}.csv"`);
    res.send(csv);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

function getCellType(cell) {
  if (cell.t === "n") return { fa: cell.z || "General", t: "n" };
  if (cell.t === "d") return { fa: "yyyy-MM-dd", t: "d" };
  if (cell.t === "b") return { fa: "General", t: "b" };
  return { fa: "General", t: "g" };
}

export default router;
