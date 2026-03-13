import axios from "axios";
import type { ApiChatResponse, SheetData } from "../types";

const api = axios.create({
  baseURL: "/api",
  timeout: 120000,
});

export const aiApi = {
  chat: async (
    message: string,
    spreadsheetData: SheetData[],
    history: Array<{ role: string; content: string }>,
    activeSheet: number
  ): Promise<ApiChatResponse> => {
    const response = await api.post("/ai/chat", {
      message,
      spreadsheetData: summarizeSpreadsheetData(spreadsheetData, activeSheet),
      history,
      activeSheet,
    });
    return response.data;
  },
};

export const scrapeApi = {
  scrape: async (url: string, selector?: string) => {
    const response = await api.post("/scrape", { url, selector });
    return response.data;
  },
  tables: async (url: string) => {
    const response = await api.post("/scrape/tables", { url });
    return response.data;
  },
};

export const searchApi = {
  search: async (query: string, numResults = 8) => {
    const response = await api.post("/search", { query, numResults });
    return response.data;
  },
};

export const excelApi = {
  import: async (file: File): Promise<{ sheets: SheetData[]; fileName: string }> => {
    const formData = new FormData();
    formData.append("file", file);
    const response = await api.post("/excel/import", formData, {
      headers: { "Content-Type": "multipart/form-data" },
    });
    return response.data;
  },

  exportXlsx: async (sheets: SheetData[], fileName = "spreadsheet") => {
    const response = await api.post(
      "/excel/export",
      { sheets, fileName },
      { responseType: "blob" }
    );
    const url = URL.createObjectURL(response.data);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${fileName}.xlsx`;
    a.click();
    URL.revokeObjectURL(url);
  },

  exportCsv: async (sheet: SheetData, fileName = "spreadsheet") => {
    const response = await api.post(
      "/excel/export-csv",
      { sheet, fileName },
      { responseType: "blob" }
    );
    const url = URL.createObjectURL(response.data);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${fileName}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  },
};

// Summarize spreadsheet data for AI context (limit size)
function summarizeSpreadsheetData(sheets: SheetData[], activeSheet: number) {
  return sheets.map((sheet, idx) => {
    const isActive = idx === activeSheet;
    const maxCells = isActive ? 500 : 100;

    // Get all non-empty cells
    const cells = sheet.celldata
      .filter((c) => c.v !== null && c.v !== undefined)
      .slice(0, maxCells)
      .map((c) => ({
        r: c.r,
        c: c.c,
        value: c.v?.m || c.v?.v,
        formula: c.v?.f,
      }));

    // Build a compact table view
    const table: Record<number, Record<number, string | number | boolean | null | undefined>> = {};
    cells.forEach((c) => {
      if (!table[c.r]) table[c.r] = {};
      table[c.r][c.c] = c.formula ? `=${c.formula}` : c.value;
    });

    return {
      name: sheet.name,
      index: idx,
      active: isActive,
      rows: Object.keys(table).length,
      cols: cells.length > 0 ? Math.max(...cells.map((c) => c.c)) + 1 : 0,
      data: table,
      columnWidths: sheet.columnlen,
    };
  });
}
