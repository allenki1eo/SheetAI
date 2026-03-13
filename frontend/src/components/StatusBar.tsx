import React from "react";
import { useSpreadsheetStore } from "../store/useSpreadsheetStore";

export const StatusBar: React.FC = () => {
  const { sheets, activeSheet, selectedCell, isDirty } = useSpreadsheetStore();

  const sheet = sheets[activeSheet];

  // Calculate stats from selected range (simplified: just from active sheet)
  const numericValues = sheet?.celldata
    .filter((c) => c.v && typeof c.v.v === "number")
    .map((c) => c.v!.v as number) || [];

  const sum = numericValues.reduce((a, b) => a + b, 0);
  const avg = numericValues.length > 0 ? sum / numericValues.length : 0;
  const count = sheet?.celldata.filter((c) => c.v && c.v.v !== null && c.v.v !== undefined && c.v.v !== "").length || 0;

  const colLetter = selectedCell ? String.fromCharCode(65 + selectedCell.col) : "";
  const cellRef = selectedCell ? `${colLetter}${selectedCell.row + 1}` : "";

  return (
    <div className="status-bar">
      <span className="text-gray-500">
        {isDirty ? "● Unsaved" : "Saved"}
      </span>

      <div className="w-px h-4 bg-gray-300" />

      {cellRef && (
        <span>Cell: <span className="font-mono font-medium">{cellRef}</span></span>
      )}

      <div className="w-px h-4 bg-gray-300" />

      <span>Cells: <span className="font-medium">{count}</span></span>

      {numericValues.length > 0 && (
        <>
          <div className="w-px h-4 bg-gray-300" />
          <span>Sum: <span className="font-medium">{sum.toLocaleString(undefined, { maximumFractionDigits: 4 })}</span></span>
          <div className="w-px h-4 bg-gray-300" />
          <span>Avg: <span className="font-medium">{avg.toLocaleString(undefined, { maximumFractionDigits: 4 })}</span></span>
          <div className="w-px h-4 bg-gray-300" />
          <span>Count: <span className="font-medium">{numericValues.length}</span></span>
        </>
      )}

      <div className="flex-1" />

      <span className="text-gray-400">
        {sheet?.name} · {sheet?.celldata.length || 0} cells
      </span>

      <div className="w-px h-4 bg-gray-300" />
      <span className="text-gray-400">100%</span>
    </div>
  );
};
