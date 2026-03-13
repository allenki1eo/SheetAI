export interface CellValue {
  v?: string | number | boolean | null;
  m?: string;
  f?: string;
  bl?: number;
  it?: number;
  un?: number;
  fs?: number;
  fc?: string;
  bg?: string;
  ht?: number;
  vt?: number;
  ct?: { fa: string; t: string };
  mc?: { r: number; c: number; rs: number; cs: number };
  tb?: number;
}

export interface CellData {
  r: number;
  c: number;
  v: CellValue | null;
}

export interface MergeCell {
  r: number;
  c: number;
  rs: number;
  cs: number;
}

export interface SheetData {
  name: string;
  order: number;
  status: number;
  celldata: CellData[];
  merge?: Record<string, MergeCell>;
  columnlen?: Record<string, number>;
  rowlen?: Record<string, number>;
  row?: number;
  column?: number;
  config?: {
    merge?: Record<string, MergeCell>;
    columnlen?: Record<string, number>;
    rowlen?: Record<string, number>;
    freezen?: { row?: number; column?: number };
  };
  frozen?: { row?: number; column?: number };
}

export interface SpreadsheetOperation {
  operation: string;
  params: Record<string, unknown>;
}

export type Provider = "anthropic" | "openrouter";

export interface ModelInfo {
  id: string;
  name: string;
  contextWindow: number;
  inputCost: number;
  outputCost: number;
  supportsTools: boolean;
}

export interface MessageUsage {
  inputTokens: number;
  outputTokens: number;
  totalTokens: number;
  estimatedCostUsd: number;
  model: string;
  provider: Provider;
  modelName: string;
  contextWindow: number;
}

export interface SessionUsage {
  totalInputTokens: number;
  totalOutputTokens: number;
  totalTokens: number;
  totalCostUsd: number;
  messageCount: number;
}

export interface ChatMessage {
  role: "user" | "assistant";
  content: string;
  timestamp: number;
  operations?: SpreadsheetOperation[];
  usage?: MessageUsage;
}

export interface ApiChatResponse {
  response: string;
  operations: SpreadsheetOperation[];
  updatedHistory: Array<{ role: string; content: string }>;
  usage?: MessageUsage;
}
