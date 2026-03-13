import React, { useRef } from "react";
import {
  Bold,
  Italic,
  Underline,
  AlignLeft,
  AlignCenter,
  AlignRight,
  Upload,
  Download,
  Undo2,
  Redo2,
  ChevronDown,
  Bot,
  FileSpreadsheet,
  Strikethrough,
  WrapText,
  Merge,
  SortAsc,
} from "lucide-react";
import type { WorkbookInstance } from "@fortune-sheet/react";
import { useSpreadsheetStore } from "../store/useSpreadsheetStore";
import { excelApi } from "../services/api";

interface ToolbarProps {
  workbookRef: React.RefObject<WorkbookInstance | null>;
}

export const Toolbar: React.FC<ToolbarProps> = ({ workbookRef }) => {
  const { sheets, activeSheet, toggleAIPanel, isAIPanelOpen, fileName, setFileName, setSheets } =
    useSpreadsheetStore();

  const fileInputRef = useRef<HTMLInputElement>(null);
  const [fontSizeInput, setFontSizeInput] = React.useState("11");
  const [fontFamily, setFontFamily] = React.useState("Arial");

  const wb = () => workbookRef.current;

  // Apply format to current selection using setCellFormatByRange
  const applyFormat = (attr: string, value: unknown) => {
    const workbook = wb();
    if (!workbook) return;
    const selection = workbook.getSelection();
    if (!selection || selection.length === 0) return;
    const sel = selection[0];
    workbook.setCellFormatByRange(
      attr as Parameters<WorkbookInstance["setCellFormatByRange"]>[0],
      value,
      { row: sel.row, column: sel.column }
    );
  };

  const handleBold = () => applyFormat("bl", 1);
  const handleItalic = () => applyFormat("it", 1);
  const handleUnderline = () => applyFormat("un", 1);
  const handleStrikethrough = () => applyFormat("cl", 1);

  const handleAlign = (align: "left" | "center" | "right") => {
    const map = { left: 1, center: 0, right: 2 };
    applyFormat("ht", map[align]);
  };

  const handleFontSize = (size: string) => {
    setFontSizeInput(size);
    const num = parseInt(size);
    if (!isNaN(num) && num > 0) applyFormat("fs", num);
  };

  const handleImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const result = await excelApi.import(file);
      setSheets(result.sheets);
      setFileName(file.name.replace(/\.[^.]+$/, ""));
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      workbookRef.current?.updateSheet(result.sheets as any[]);
    } catch {
      alert("Failed to import file. Make sure the backend is running.");
    }
    e.target.value = "";
  };

  const handleExportXlsx = async () => {
    try {
      await excelApi.exportXlsx(sheets, fileName);
    } catch {
      alert("Failed to export. Make sure the backend is running.");
    }
  };

  const handleExportCsv = async () => {
    try {
      await excelApi.exportCsv(sheets[activeSheet], fileName);
    } catch {
      alert("Failed to export CSV.");
    }
  };

  const handleMergeCells = () => {
    const workbook = wb();
    if (!workbook) return;
    const selection = workbook.getSelection();
    if (!selection || selection.length === 0) return;
    const sel = selection[0];
    workbook.mergeCells(
      [{ row: sel.row, column: sel.column }],
      "merge-all"
    );
  };

  const handleFontColor = (e: React.ChangeEvent<HTMLInputElement>) => {
    applyFormat("fc", e.target.value);
  };

  const handleBgColor = (e: React.ChangeEvent<HTMLInputElement>) => {
    applyFormat("bg", e.target.value);
  };

  const handleWrapText = () => applyFormat("tb", 2);

  const handleInsertRow = () => {
    const workbook = wb();
    if (!workbook) return;
    const sel = workbook.getSelection();
    const rowIdx = sel?.[0]?.row?.[0] ?? 0;
    workbook.insertRowOrColumn("row", rowIdx, 1, "rightbottom");
  };

  const handleInsertCol = () => {
    const workbook = wb();
    if (!workbook) return;
    const sel = workbook.getSelection();
    const colIdx = sel?.[0]?.column?.[0] ?? 0;
    workbook.insertRowOrColumn("column", colIdx, 1, "rightbottom");
  };

  return (
    <div className="flex flex-col bg-white border-b border-gray-200 select-none">
      {/* Toolbar row */}
      <div className="flex items-center gap-1 px-2 py-1.5 flex-wrap">
        {/* Logo */}
        <div className="flex items-center gap-2 mr-2">
          <FileSpreadsheet className="w-5 h-5 text-green-600" />
          <input
            value={fileName}
            onChange={(e) => setFileName(e.target.value)}
            className="text-sm font-semibold text-gray-800 bg-transparent border-none outline-none hover:bg-gray-50 rounded px-1 max-w-[160px]"
          />
        </div>

        <div className="toolbar-sep" />

        {/* File operations */}
        <button
          className="toolbar-btn"
          title="Import Excel/CSV"
          onClick={() => fileInputRef.current?.click()}
        >
          <Upload className="w-4 h-4" />
        </button>
        <input
          ref={fileInputRef}
          type="file"
          accept=".xlsx,.xls,.csv"
          className="hidden"
          onChange={handleImport}
        />

        <div className="relative group">
          <button className="toolbar-btn flex items-center gap-0.5" title="Export">
            <Download className="w-4 h-4" />
            <ChevronDown className="w-3 h-3" />
          </button>
          <div className="hidden group-hover:flex flex-col absolute top-full left-0 bg-white border border-gray-200 rounded shadow-lg z-50 min-w-[160px]">
            <button
              className="px-3 py-2 text-sm text-left hover:bg-gray-50"
              onClick={handleExportXlsx}
            >
              Export as Excel (.xlsx)
            </button>
            <button
              className="px-3 py-2 text-sm text-left hover:bg-gray-50"
              onClick={handleExportCsv}
            >
              Export as CSV
            </button>
          </div>
        </div>

        <div className="toolbar-sep" />

        {/* Undo/Redo */}
        <button
          className="toolbar-btn"
          title="Undo (Ctrl+Z)"
          onClick={() => wb()?.handleUndo()}
        >
          <Undo2 className="w-4 h-4" />
        </button>
        <button
          className="toolbar-btn"
          title="Redo (Ctrl+Y)"
          onClick={() => wb()?.handleRedo()}
        >
          <Redo2 className="w-4 h-4" />
        </button>

        <div className="toolbar-sep" />

        {/* Font Family */}
        <select
          value={fontFamily}
          onChange={(e) => {
            setFontFamily(e.target.value);
            applyFormat("ff", e.target.value);
          }}
          className="text-xs border border-gray-300 rounded px-1 py-0.5 bg-white w-[100px] cursor-pointer"
        >
          {["Arial", "Calibri", "Times New Roman", "Courier New", "Verdana", "Georgia"].map((f) => (
            <option key={f} value={f}>{f}</option>
          ))}
        </select>

        {/* Font Size */}
        <input
          type="number"
          value={fontSizeInput}
          onChange={(e) => handleFontSize(e.target.value)}
          className="text-xs border border-gray-300 rounded px-1 py-0.5 bg-white w-[50px] text-center"
          min="6"
          max="96"
        />

        <div className="toolbar-sep" />

        {/* Text formatting */}
        <button className="toolbar-btn font-bold" title="Bold (Ctrl+B)" onClick={handleBold}>
          <Bold className="w-4 h-4" />
        </button>
        <button className="toolbar-btn italic" title="Italic (Ctrl+I)" onClick={handleItalic}>
          <Italic className="w-4 h-4" />
        </button>
        <button className="toolbar-btn underline" title="Underline (Ctrl+U)" onClick={handleUnderline}>
          <Underline className="w-4 h-4" />
        </button>
        <button className="toolbar-btn" title="Strikethrough" onClick={handleStrikethrough}>
          <Strikethrough className="w-4 h-4" />
        </button>

        <div className="toolbar-sep" />

        {/* Font color */}
        <label className="toolbar-btn flex-col gap-0 p-0 justify-center cursor-pointer" title="Font Color">
          <span className="text-xs font-bold leading-none">A</span>
          <input type="color" className="sr-only" onChange={handleFontColor} />
          <div className="w-4 h-1 bg-black rounded-sm" />
        </label>

        {/* Background color */}
        <label className="toolbar-btn flex-col gap-0 p-0 justify-center cursor-pointer" title="Fill Color">
          <span className="text-base leading-none" style={{ fontSize: "14px" }}>&#9632;</span>
          <input type="color" className="sr-only" onChange={handleBgColor} />
        </label>

        <div className="toolbar-sep" />

        {/* Alignment */}
        <button className="toolbar-btn" title="Align Left" onClick={() => handleAlign("left")}>
          <AlignLeft className="w-4 h-4" />
        </button>
        <button className="toolbar-btn" title="Align Center" onClick={() => handleAlign("center")}>
          <AlignCenter className="w-4 h-4" />
        </button>
        <button className="toolbar-btn" title="Align Right" onClick={() => handleAlign("right")}>
          <AlignRight className="w-4 h-4" />
        </button>

        <div className="toolbar-sep" />

        {/* Wrap text & Merge */}
        <button className="toolbar-btn" title="Wrap Text" onClick={handleWrapText}>
          <WrapText className="w-4 h-4" />
        </button>
        <button className="toolbar-btn" title="Merge Cells" onClick={handleMergeCells}>
          <Merge className="w-4 h-4" />
        </button>

        <div className="toolbar-sep" />

        {/* Number format */}
        <select
          className="num-format-select"
          title="Number Format"
          defaultValue=""
          onChange={(e) => {
            const fmt = e.target.value;
            if (fmt) applyFormat("ct", { fa: fmt, t: "n" });
          }}
        >
          <option value="" disabled>Number Format</option>
          <option value="General">General</option>
          <option value="0">Number (0)</option>
          <option value="0.00">Decimal (0.00)</option>
          <option value="#,##0">Comma (#,##0)</option>
          <option value="#,##0.00">Comma (2dp)</option>
          <option value="$#,##0.00">Currency ($)</option>
          <option value="€#,##0.00">Currency (€)</option>
          <option value="0%">Percentage</option>
          <option value="0.00%">Percentage (2dp)</option>
          <option value="mm/dd/yyyy">Date</option>
          <option value="dd-mmm-yy">Date (short)</option>
          <option value="h:mm AM/PM">Time</option>
          <option value="0.00E+00">Scientific</option>
          <option value="@">Text</option>
        </select>

        <div className="toolbar-sep" />

        {/* Sort (placeholder — fortune-sheet built-in sort) */}
        <button className="toolbar-btn" title="Sort">
          <SortAsc className="w-4 h-4" />
        </button>

        <div className="toolbar-sep" />

        {/* Insert row/col */}
        <button
          className="toolbar-btn text-xs font-medium px-2 w-auto"
          title="Insert Row"
          onClick={handleInsertRow}
        >
          +Row
        </button>
        <button
          className="toolbar-btn text-xs font-medium px-2 w-auto"
          title="Insert Column"
          onClick={handleInsertCol}
        >
          +Col
        </button>

        <div className="flex-1" />

        {/* AI Toggle */}
        <button
          className={`flex items-center gap-2 px-3 py-1.5 rounded text-sm font-medium transition-colors ${
            isAIPanelOpen
              ? "bg-green-600 text-white hover:bg-green-700"
              : "bg-green-50 text-green-700 border border-green-200 hover:bg-green-100"
          }`}
          onClick={toggleAIPanel}
        >
          <Bot className="w-4 h-4" />
          {isAIPanelOpen ? "Hide AI" : "AI Assistant"}
        </button>
      </div>
    </div>
  );
};
