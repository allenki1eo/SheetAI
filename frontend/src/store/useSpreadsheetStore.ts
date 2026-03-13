import { create } from "zustand";
import type { SheetData, ChatMessage, SpreadsheetOperation, Provider, MessageUsage, SessionUsage } from "../types";

const EMPTY_SESSION_USAGE: SessionUsage = {
  totalInputTokens: 0,
  totalOutputTokens: 0,
  totalTokens: 0,
  totalCostUsd: 0,
  messageCount: 0,
};

const DEFAULT_SHEET: SheetData = {
  name: "Sheet1",
  order: 0,
  status: 1,
  celldata: [],
  merge: {},
  columnlen: {},
  row: 100,
  column: 26,
};

interface SpreadsheetStore {
  sheets: SheetData[];
  activeSheet: number;
  chatMessages: ChatMessage[];
  apiHistory: Array<{ role: string; content: string }>;
  isAIPanelOpen: boolean;
  isLoading: boolean;
  selectedCell: { row: number; col: number } | null;
  fileName: string;
  isDirty: boolean;

  setSheets: (sheets: SheetData[]) => void;
  updateSheet: (index: number, sheet: SheetData) => void;
  setActiveSheet: (index: number) => void;
  addSheet: (name?: string) => void;
  renameSheet: (index: number, name: string) => void;
  deleteSheet: (index: number) => void;

  addChatMessage: (msg: ChatMessage) => void;
  setApiHistory: (history: Array<{ role: string; content: string }>) => void;
  clearChat: () => void;

  toggleAIPanel: () => void;
  setIsLoading: (loading: boolean) => void;
  setSelectedCell: (cell: { row: number; col: number } | null) => void;
  setFileName: (name: string) => void;
  setIsDirty: (dirty: boolean) => void;

  // AI model settings
  selectedProvider: Provider;
  selectedModel: string;
  anthropicKey: string;
  openrouterKey: string;
  sessionUsage: SessionUsage;
  lastMessageUsage: MessageUsage | null;

  setSelectedProvider: (provider: Provider) => void;
  setSelectedModel: (model: string) => void;
  setAnthropicKey: (key: string) => void;
  setOpenrouterKey: (key: string) => void;
  addMessageUsage: (usage: MessageUsage) => void;
  resetSessionUsage: () => void;

  applyOperation: (op: SpreadsheetOperation) => void;
}

export const useSpreadsheetStore = create<SpreadsheetStore>((set, get) => ({
  sheets: [{ ...DEFAULT_SHEET }],
  activeSheet: 0,
  chatMessages: [],
  apiHistory: [],
  isAIPanelOpen: true,
  isLoading: false,
  selectedCell: null,
  fileName: "Untitled Spreadsheet",
  isDirty: false,

  // AI model settings
  selectedProvider: "anthropic" as Provider,
  selectedModel: "claude-sonnet-4-6",
  anthropicKey: "",
  openrouterKey: "",
  sessionUsage: { ...EMPTY_SESSION_USAGE },
  lastMessageUsage: null,

  setSheets: (sheets) => set({ sheets, isDirty: false }),
  updateSheet: (index, sheet) =>
    set((state) => {
      const newSheets = [...state.sheets];
      newSheets[index] = sheet;
      return { sheets: newSheets, isDirty: true };
    }),
  setActiveSheet: (index) => set({ activeSheet: index }),

  addSheet: (name) =>
    set((state) => {
      const newIndex = state.sheets.length;
      const newSheet: SheetData = {
        ...DEFAULT_SHEET,
        name: name || `Sheet${newIndex + 1}`,
        order: newIndex,
        status: 0,
      };
      return {
        sheets: [...state.sheets, newSheet],
        activeSheet: newIndex,
        isDirty: true,
      };
    }),

  renameSheet: (index, name) =>
    set((state) => {
      const newSheets = [...state.sheets];
      newSheets[index] = { ...newSheets[index], name };
      return { sheets: newSheets, isDirty: true };
    }),

  deleteSheet: (index) =>
    set((state) => {
      if (state.sheets.length <= 1) return state;
      const newSheets = state.sheets.filter((_, i) => i !== index);
      const newActive = Math.min(state.activeSheet, newSheets.length - 1);
      return { sheets: newSheets, activeSheet: newActive, isDirty: true };
    }),

  addChatMessage: (msg) =>
    set((state) => ({ chatMessages: [...state.chatMessages, msg] })),

  setApiHistory: (history) => set({ apiHistory: history }),

  clearChat: () => set({ chatMessages: [], apiHistory: [] }),

  toggleAIPanel: () =>
    set((state) => ({ isAIPanelOpen: !state.isAIPanelOpen })),

  setIsLoading: (loading) => set({ isLoading: loading }),
  setSelectedCell: (cell) => set({ selectedCell: cell }),
  setFileName: (name) => set({ fileName: name }),
  setIsDirty: (dirty) => set({ isDirty: dirty }),

  setSelectedProvider: (provider) => set({ selectedProvider: provider }),
  setSelectedModel: (model) => set({ selectedModel: model }),
  setAnthropicKey: (key) => set({ anthropicKey: key }),
  setOpenrouterKey: (key) => set({ openrouterKey: key }),

  addMessageUsage: (usage) =>
    set((state) => ({
      lastMessageUsage: usage,
      sessionUsage: {
        totalInputTokens: state.sessionUsage.totalInputTokens + usage.inputTokens,
        totalOutputTokens: state.sessionUsage.totalOutputTokens + usage.outputTokens,
        totalTokens: state.sessionUsage.totalTokens + usage.totalTokens,
        totalCostUsd: state.sessionUsage.totalCostUsd + usage.estimatedCostUsd,
        messageCount: state.sessionUsage.messageCount + 1,
      },
    })),

  resetSessionUsage: () =>
    set({ sessionUsage: { ...EMPTY_SESSION_USAGE }, lastMessageUsage: null }),

  applyOperation: (op: SpreadsheetOperation) => {
    const { sheets, activeSheet } = get();
    const sheetIndex =
      (op.params.sheet as number) !== undefined
        ? (op.params.sheet as number)
        : activeSheet;

    if (sheetIndex >= sheets.length) return;

    const sheet = { ...sheets[sheetIndex] };
    const celldata = [...sheet.celldata];

    switch (op.operation) {
      case "set_cell_value": {
        const cells = op.params.cells as Array<{
          row: number;
          col: number;
          value: string;
        }>;
        cells.forEach(({ row, col, value }) => {
          const existing = celldata.findIndex(
            (c) => c.r === row && c.c === col
          );
          const numVal = parseFloat(value);
          const cellValue = {
            v: isNaN(numVal) ? value : numVal,
            m: value,
          };
          if (existing >= 0) {
            celldata[existing] = { r: row, c: col, v: cellValue };
          } else {
            celldata.push({ r: row, c: col, v: cellValue });
          }
        });
        break;
      }

      case "set_cell_formula": {
        const cells = op.params.cells as Array<{
          row: number;
          col: number;
          formula: string;
        }>;
        cells.forEach(({ row, col, formula }) => {
          const existing = celldata.findIndex(
            (c) => c.r === row && c.c === col
          );
          const f = formula.startsWith("=") ? formula.slice(1) : formula;
          const cellValue = { v: null, m: formula, f };
          if (existing >= 0) {
            celldata[existing] = { r: row, c: col, v: cellValue };
          } else {
            celldata.push({ r: row, c: col, v: cellValue });
          }
        });
        break;
      }

      case "format_cells": {
        const { range, format } = op.params as {
          range: { startRow: number; startCol: number; endRow: number; endCol: number };
          format: Record<string, unknown>;
        };

        for (let r = range.startRow; r <= range.endRow; r++) {
          for (let c = range.startCol; c <= range.endCol; c++) {
            const existing = celldata.findIndex(
              (cell) => cell.r === r && cell.c === c
            );
            const formatMap: Record<string, unknown> = {};
            if (format.bold !== undefined) formatMap.bl = format.bold ? 1 : 0;
            if (format.italic !== undefined) formatMap.it = format.italic ? 1 : 0;
            if (format.underline !== undefined) formatMap.un = format.underline ? 1 : 0;
            if (format.fontSize) formatMap.fs = format.fontSize;
            if (format.fontColor) formatMap.fc = format.fontColor;
            if (format.backgroundColor) formatMap.bg = format.backgroundColor;
            if (format.horizontalAlign) {
              formatMap.ht =
                format.horizontalAlign === "center" ? 0 : format.horizontalAlign === "right" ? 2 : 1;
            }
            if (format.numberFormat) {
              formatMap.ct = { fa: format.numberFormat, t: "n" };
            }

            if (existing >= 0) {
              celldata[existing] = {
                ...celldata[existing],
                v: { ...celldata[existing].v, ...formatMap },
              };
            } else {
              celldata.push({ r, c, v: formatMap });
            }
          }
        }
        break;
      }

      case "clear_range": {
        const { range } = op.params as {
          range: { startRow: number; startCol: number; endRow: number; endCol: number };
        };
        const filtered = celldata.filter(
          (c) =>
            !(c.r >= range.startRow && c.r <= range.endRow &&
              c.c >= range.startCol && c.c <= range.endCol)
        );
        sheet.celldata = filtered;
        const newSheets = [...sheets];
        newSheets[sheetIndex] = { ...sheet };
        set({ sheets: newSheets, isDirty: true });
        return;
      }

      case "insert_rows": {
        const { afterRow, count } = op.params as { afterRow: number; count: number };
        const shiftedCells = celldata.map((c) => {
          if (c.r > afterRow) return { ...c, r: c.r + count };
          return c;
        });
        sheet.celldata = shiftedCells;
        const newSheets = [...sheets];
        newSheets[sheetIndex] = { ...sheet };
        set({ sheets: newSheets, isDirty: true });
        return;
      }

      case "delete_rows": {
        const { startRow, count } = op.params as { startRow: number; count: number };
        const filtered = celldata
          .filter((c) => !(c.r >= startRow && c.r < startRow + count))
          .map((c) => {
            if (c.r >= startRow + count) return { ...c, r: c.r - count };
            return c;
          });
        sheet.celldata = filtered;
        const newSheets = [...sheets];
        newSheets[sheetIndex] = { ...sheet };
        set({ sheets: newSheets, isDirty: true });
        return;
      }

      case "insert_columns": {
        const { afterCol, count } = op.params as { afterCol: number; count: number };
        sheet.celldata = celldata.map((c) => {
          if (c.c > afterCol) return { ...c, c: c.c + count };
          return c;
        });
        const newSheets = [...sheets];
        newSheets[sheetIndex] = { ...sheet };
        set({ sheets: newSheets, isDirty: true });
        return;
      }

      case "delete_columns": {
        const { startCol, count } = op.params as { startCol: number; count: number };
        sheet.celldata = celldata
          .filter((c) => !(c.c >= startCol && c.c < startCol + count))
          .map((c) => {
            if (c.c >= startCol + count) return { ...c, c: c.c - count };
            return c;
          });
        const newSheets = [...sheets];
        newSheets[sheetIndex] = { ...sheet };
        set({ sheets: newSheets, isDirty: true });
        return;
      }

      case "set_column_width": {
        const { columns } = op.params as { columns: Array<{ col: number; width: number }> };
        const newColumnlen = { ...(sheet.columnlen || {}) };
        columns.forEach(({ col, width }) => {
          newColumnlen[col] = width;
        });
        sheet.columnlen = newColumnlen;
        const newSheets = [...sheets];
        newSheets[sheetIndex] = { ...sheet, celldata };
        set({ sheets: newSheets, isDirty: true });
        return;
      }

      case "create_sheet": {
        const { name } = op.params as { name: string };
        get().addSheet(name);
        return;
      }

      case "sort_range": {
        const { range, sortByCol, ascending, hasHeader } = op.params as {
          range: { startRow: number; startCol: number; endRow: number; endCol: number };
          sortByCol: number;
          ascending: boolean;
          hasHeader?: boolean;
        };

        // Extract rows in range
        const headerRows: typeof celldata = [];
        const dataRows: Map<number, typeof celldata> = new Map();

        celldata.forEach((cell) => {
          if (cell.r >= range.startRow && cell.r <= range.endRow &&
              cell.c >= range.startCol && cell.c <= range.endCol) {
            if (hasHeader && cell.r === range.startRow) {
              headerRows.push(cell);
            } else {
              const row = dataRows.get(cell.r) || [];
              row.push(cell);
              dataRows.set(cell.r, row);
            }
          }
        });

        const sortedRowNums = Array.from(dataRows.keys()).sort((a, b) => {
          const aRow = dataRows.get(a)!;
          const bRow = dataRows.get(b)!;
          const aCell = aRow.find((c) => c.c === range.startCol + sortByCol);
          const bCell = bRow.find((c) => c.c === range.startCol + sortByCol);
          const aVal = aCell?.v?.v ?? "";
          const bVal = bCell?.v?.v ?? "";

          if (typeof aVal === "number" && typeof bVal === "number") {
            return ascending ? aVal - bVal : bVal - aVal;
          }
          const aStr = String(aVal);
          const bStr = String(bVal);
          return ascending ? aStr.localeCompare(bStr) : bStr.localeCompare(aStr);
        });

        // Reassign rows
        const outsideCells = celldata.filter(
          (c) => !(c.r >= range.startRow && c.r <= range.endRow &&
            c.c >= range.startCol && c.c <= range.endCol)
        );

        const startDataRow = hasHeader ? range.startRow + 1 : range.startRow;
        const newCells = [...outsideCells, ...headerRows];

        sortedRowNums.forEach((oldRow, newIdx) => {
          const rowCells = dataRows.get(oldRow)!;
          rowCells.forEach((cell) => {
            newCells.push({ ...cell, r: startDataRow + newIdx });
          });
        });

        sheet.celldata = newCells;
        const newSheets = [...sheets];
        newSheets[sheetIndex] = { ...sheet };
        set({ sheets: newSheets, isDirty: true });
        return;
      }

      case "merge_cells": {
        const { range } = op.params as {
          range: { startRow: number; startCol: number; endRow: number; endCol: number };
        };
        const mergeKey = `${range.startRow}_${range.startCol}`;
        const newMerge = { ...(sheet.merge || {}) };
        newMerge[mergeKey] = {
          r: range.startRow,
          c: range.startCol,
          rs: range.endRow - range.startRow + 1,
          cs: range.endCol - range.startCol + 1,
        };
        sheet.merge = newMerge;
        break;
      }

      case "freeze_panes": {
        const { frozenRows, frozenCols } = op.params as {
          frozenRows?: number;
          frozenCols?: number;
        };
        sheet.frozen = {
          row: frozenRows,
          column: frozenCols,
        };
        break;
      }

      default:
        break;
    }

    sheet.celldata = celldata;
    const newSheets = [...sheets];
    newSheets[sheetIndex] = sheet;
    set({ sheets: newSheets, isDirty: true });
  },
}));
