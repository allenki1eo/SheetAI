import React, { useCallback } from "react";
import { Workbook } from "@fortune-sheet/react";
import type { WorkbookInstance } from "@fortune-sheet/react";
import type { Selection } from "@fortune-sheet/core";
import { useSpreadsheetStore } from "../store/useSpreadsheetStore";

interface SpreadsheetViewProps {
  workbookRef: React.RefObject<WorkbookInstance | null>;
}

export const SpreadsheetView: React.FC<SpreadsheetViewProps> = ({ workbookRef }) => {
  const { sheets, setSheets, setSelectedCell, setIsDirty } = useSpreadsheetStore();

  const handleChange = useCallback(
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (data: any[]) => {
      setSheets(data);
      setIsDirty(true);
    },
    [setSheets, setIsDirty]
  );

  return (
    <div className="flex-1 overflow-hidden" style={{ minHeight: 0 }}>
      <Workbook
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        ref={workbookRef as any}
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        data={sheets as any[]}
        onChange={handleChange as (data: unknown[]) => void}
        allowEdit={true}
        showToolbar={false}
        showFormulaBar={true}
        showSheetTabs={true}
        lang="en"
        hooks={{
          afterSelectionChange: (_sheetId: string, selection: Selection) => {
            if (selection?.row && selection?.column) {
              setSelectedCell({
                row: selection.row[0],
                col: selection.column[0],
              });
            }
          },
        }}
      />
    </div>
  );
};
