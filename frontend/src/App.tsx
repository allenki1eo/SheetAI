import { useRef } from "react";
import type { WorkbookInstance } from "@fortune-sheet/react";
import { Toolbar } from "./components/Toolbar";
import { SpreadsheetView } from "./components/SpreadsheetView";
import { AIPanel } from "./components/AIPanel";
import { StatusBar } from "./components/StatusBar";
import { useSpreadsheetStore } from "./store/useSpreadsheetStore";

function App() {
  const workbookRef = useRef<WorkbookInstance | null>(null);
  const { isAIPanelOpen } = useSpreadsheetStore();

  return (
    <div className="flex flex-col h-screen w-screen overflow-hidden bg-gray-50">
      {/* Top Toolbar */}
      <Toolbar workbookRef={workbookRef} />

      {/* Main content area */}
      <div className="flex flex-1 overflow-hidden min-h-0">
        {/* Spreadsheet */}
        <SpreadsheetView workbookRef={workbookRef} />

        {/* AI Panel */}
        {isAIPanelOpen && <AIPanel workbookRef={workbookRef} />}
      </div>

      {/* Status Bar */}
      <StatusBar />
    </div>
  );
}

export default App;
