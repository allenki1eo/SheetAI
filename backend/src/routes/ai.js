import express from "express";
import Anthropic from "@anthropic-ai/sdk";
import OpenAI from "openai";
import axios from "axios";
import * as cheerio from "cheerio";

const router = express.Router();

// ─── Model registry ──────────────────────────────────────────────────────────
export const MODELS = {
  anthropic: [
    { id: "claude-sonnet-4-6",          name: "Claude Sonnet 4.6",  contextWindow: 200000, inputCost: 3.00,  outputCost: 15.00, supportsTools: true },
    { id: "claude-opus-4-6",            name: "Claude Opus 4.6",    contextWindow: 200000, inputCost: 15.00, outputCost: 75.00, supportsTools: true },
    { id: "claude-haiku-4-5-20251001",  name: "Claude Haiku 4.5",   contextWindow: 200000, inputCost: 0.25,  outputCost: 1.25,  supportsTools: true },
    { id: "claude-3-5-sonnet-20241022", name: "Claude 3.5 Sonnet",  contextWindow: 200000, inputCost: 3.00,  outputCost: 15.00, supportsTools: true },
    { id: "claude-3-5-haiku-20241022",  name: "Claude 3.5 Haiku",   contextWindow: 200000, inputCost: 0.80,  outputCost: 4.00,  supportsTools: true },
    { id: "claude-3-opus-20240229",     name: "Claude 3 Opus",      contextWindow: 200000, inputCost: 15.00, outputCost: 75.00, supportsTools: true },
  ],
  openrouter: [
    { id: "anthropic/claude-sonnet-4-5",         name: "Claude Sonnet 4.5",  contextWindow: 200000,  inputCost: 3.00,  outputCost: 15.00, supportsTools: true },
    { id: "anthropic/claude-3.5-sonnet",         name: "Claude 3.5 Sonnet",  contextWindow: 200000,  inputCost: 3.00,  outputCost: 15.00, supportsTools: true },
    { id: "openai/gpt-4o",                       name: "GPT-4o",             contextWindow: 128000,  inputCost: 2.50,  outputCost: 10.00, supportsTools: true },
    { id: "openai/gpt-4o-mini",                  name: "GPT-4o Mini",        contextWindow: 128000,  inputCost: 0.15,  outputCost: 0.60,  supportsTools: true },
    { id: "openai/o3-mini",                      name: "o3-mini",            contextWindow: 200000,  inputCost: 1.10,  outputCost: 4.40,  supportsTools: true },
    { id: "openai/o4-mini",                      name: "o4-mini",            contextWindow: 200000,  inputCost: 1.10,  outputCost: 4.40,  supportsTools: true },
    { id: "google/gemini-2.0-flash-001",         name: "Gemini 2.0 Flash",   contextWindow: 1000000, inputCost: 0.10,  outputCost: 0.40,  supportsTools: true },
    { id: "google/gemini-2.5-pro-preview-03-25", name: "Gemini 2.5 Pro",     contextWindow: 1000000, inputCost: 1.25,  outputCost: 10.00, supportsTools: true },
    { id: "deepseek/deepseek-r1",                name: "DeepSeek R1",        contextWindow: 64000,   inputCost: 0.55,  outputCost: 2.19,  supportsTools: false },
    { id: "deepseek/deepseek-chat-v3-0324",      name: "DeepSeek V3",        contextWindow: 64000,   inputCost: 0.27,  outputCost: 1.10,  supportsTools: true },
    { id: "meta-llama/llama-3.3-70b-instruct",   name: "Llama 3.3 70B",      contextWindow: 128000,  inputCost: 0.12,  outputCost: 0.12,  supportsTools: true },
    { id: "mistralai/mistral-large",             name: "Mistral Large",      contextWindow: 128000,  inputCost: 2.00,  outputCost: 6.00,  supportsTools: true },
    { id: "mistralai/mistral-small",             name: "Mistral Small",      contextWindow: 32000,   inputCost: 0.10,  outputCost: 0.30,  supportsTools: true },
    { id: "x-ai/grok-3-mini-beta",              name: "Grok-3 Mini",        contextWindow: 131072,  inputCost: 0.30,  outputCost: 0.50,  supportsTools: true },
    { id: "qwen/qwen-2.5-72b-instruct",          name: "Qwen 2.5 72B",       contextWindow: 131072,  inputCost: 0.35,  outputCost: 0.40,  supportsTools: true },
  ],
};

function getModelInfo(provider, modelId) {
  const list = MODELS[provider] || [];
  return (
    list.find((m) => m.id === modelId) || {
      id: modelId, name: modelId, contextWindow: 128000,
      inputCost: 1, outputCost: 4, supportsTools: true,
    }
  );
}

// ─── Client factories ────────────────────────────────────────────────────────
function getAnthropicClient(apiKey) {
  const key = apiKey || process.env.ANTHROPIC_API_KEY;
  if (!key) throw new Error("ANTHROPIC_API_KEY not configured. Add it in the AI Settings panel.");
  return new Anthropic({ apiKey: key });
}

function getOpenRouterClient(apiKey) {
  const key = apiKey || process.env.OPENROUTER_API_KEY;
  if (!key) throw new Error("OPENROUTER_API_KEY not configured. Add it in the AI Settings panel.");
  return new OpenAI({
    baseURL: "https://openrouter.ai/api/v1",
    apiKey: key,
    defaultHeaders: { "HTTP-Referer": "https://sheetai.local", "X-Title": "SheetAI" },
  });
}

// ─── Tool definitions (Anthropic format – converted for OpenRouter as needed) ─
const SPREADSHEET_TOOLS = [
  {
    name: "set_cell_value",
    description: "Set the value of one or more cells in the spreadsheet. Use this to write data, text, or numbers into specific cells.",
    input_schema: {
      type: "object",
      properties: {
        sheet: { type: "number", description: "Sheet index (0-based). Default is 0." },
        cells: {
          type: "array",
          description: "Array of cell updates",
          items: {
            type: "object",
            properties: {
              row: { type: "number", description: "Row index (0-based)" },
              col: { type: "number", description: "Column index (0-based)" },
              value: { type: "string", description: "The value to set (text or number as string)" },
            },
            required: ["row", "col", "value"],
          },
        },
      },
      required: ["cells"],
    },
  },
  {
    name: "set_cell_formula",
    description: "Set an Excel formula in one or more cells. Use standard Excel formula syntax like =SUM(A1:A10), =VLOOKUP(), etc.",
    input_schema: {
      type: "object",
      properties: {
        sheet: { type: "number", description: "Sheet index (0-based)" },
        cells: {
          type: "array",
          items: {
            type: "object",
            properties: {
              row: { type: "number" },
              col: { type: "number" },
              formula: { type: "string", description: "Excel formula starting with =" },
            },
            required: ["row", "col", "formula"],
          },
        },
      },
      required: ["cells"],
    },
  },
  {
    name: "format_cells",
    description: "Apply formatting to a range of cells (bold, italic, colors, alignment, borders, number format, etc.)",
    input_schema: {
      type: "object",
      properties: {
        sheet: { type: "number" },
        range: {
          type: "object",
          description: "Cell range to format",
          properties: {
            startRow: { type: "number" }, startCol: { type: "number" },
            endRow: { type: "number" },   endCol: { type: "number" },
          },
          required: ["startRow", "startCol", "endRow", "endCol"],
        },
        format: {
          type: "object",
          description: "Formatting options",
          properties: {
            bold: { type: "boolean" }, italic: { type: "boolean" },
            underline: { type: "boolean" }, fontSize: { type: "number" },
            fontColor: { type: "string", description: "Text color as hex (#FF0000)" },
            backgroundColor: { type: "string", description: "Background color as hex (#FFFF00)" },
            horizontalAlign: { type: "string", enum: ["left", "center", "right"] },
            verticalAlign: { type: "string", enum: ["top", "middle", "bottom"] },
            numberFormat: { type: "string", description: "Number format like '0.00', '$#,##0.00'" },
            wrapText: { type: "boolean" },
          },
        },
      },
      required: ["range", "format"],
    },
  },
  {
    name: "insert_rows",
    description: "Insert one or more empty rows at a specified position",
    input_schema: {
      type: "object",
      properties: {
        sheet: { type: "number" },
        afterRow: { type: "number", description: "Insert rows after this row index (0-based)" },
        count: { type: "number", description: "Number of rows to insert" },
      },
      required: ["afterRow", "count"],
    },
  },
  {
    name: "delete_rows",
    description: "Delete one or more rows from the spreadsheet",
    input_schema: {
      type: "object",
      properties: {
        sheet: { type: "number" },
        startRow: { type: "number", description: "First row to delete (0-based)" },
        count: { type: "number", description: "Number of rows to delete" },
      },
      required: ["startRow", "count"],
    },
  },
  {
    name: "insert_columns",
    description: "Insert one or more empty columns at a specified position",
    input_schema: {
      type: "object",
      properties: {
        sheet: { type: "number" },
        afterCol: { type: "number", description: "Insert columns after this column index (0-based)" },
        count: { type: "number", description: "Number of columns to insert" },
      },
      required: ["afterCol", "count"],
    },
  },
  {
    name: "delete_columns",
    description: "Delete one or more columns from the spreadsheet",
    input_schema: {
      type: "object",
      properties: {
        sheet: { type: "number" },
        startCol: { type: "number", description: "First column to delete (0-based)" },
        count: { type: "number", description: "Number of columns to delete" },
      },
      required: ["startCol", "count"],
    },
  },
  {
    name: "sort_range",
    description: "Sort a range of data by a specific column",
    input_schema: {
      type: "object",
      properties: {
        sheet: { type: "number" },
        range: {
          type: "object",
          properties: {
            startRow: { type: "number" }, startCol: { type: "number" },
            endRow: { type: "number" },   endCol: { type: "number" },
          },
          required: ["startRow", "startCol", "endRow", "endCol"],
        },
        sortByCol: { type: "number", description: "Column index to sort by (relative to range start)" },
        ascending: { type: "boolean", description: "Sort ascending if true" },
        hasHeader: { type: "boolean", description: "Whether first row is a header" },
      },
      required: ["range", "sortByCol", "ascending"],
    },
  },
  {
    name: "create_sheet",
    description: "Create a new sheet/tab in the workbook",
    input_schema: {
      type: "object",
      properties: { name: { type: "string", description: "Name for the new sheet" } },
      required: ["name"],
    },
  },
  {
    name: "clear_range",
    description: "Clear the contents of a cell range",
    input_schema: {
      type: "object",
      properties: {
        sheet: { type: "number" },
        range: {
          type: "object",
          properties: {
            startRow: { type: "number" }, startCol: { type: "number" },
            endRow: { type: "number" },   endCol: { type: "number" },
          },
          required: ["startRow", "startCol", "endRow", "endCol"],
        },
        clearFormat: { type: "boolean", description: "Also clear formatting (default false)" },
      },
      required: ["range"],
    },
  },
  {
    name: "merge_cells",
    description: "Merge a range of cells into one",
    input_schema: {
      type: "object",
      properties: {
        sheet: { type: "number" },
        range: {
          type: "object",
          properties: {
            startRow: { type: "number" }, startCol: { type: "number" },
            endRow: { type: "number" },   endCol: { type: "number" },
          },
          required: ["startRow", "startCol", "endRow", "endCol"],
        },
      },
      required: ["range"],
    },
  },
  {
    name: "scrape_web",
    description: "Scrape data from a webpage URL. Returns the text content and any tables found on the page.",
    input_schema: {
      type: "object",
      properties: {
        url: { type: "string", description: "The URL to scrape" },
        selector: { type: "string", description: "Optional CSS selector to target specific elements" },
      },
      required: ["url"],
    },
  },
  {
    name: "search_web",
    description: "Search the web for information and return relevant results with titles, URLs, and snippets.",
    input_schema: {
      type: "object",
      properties: {
        query: { type: "string", description: "The search query" },
        numResults: { type: "number", description: "Number of results to return (default 5, max 10)" },
      },
      required: ["query"],
    },
  },
  {
    name: "analyze_data",
    description: "Analyze the spreadsheet data and return statistics, insights, patterns, or summaries about the data.",
    input_schema: {
      type: "object",
      properties: {
        analysisType: {
          type: "string",
          enum: ["statistics", "trends", "outliers", "summary", "correlations"],
          description: "Type of analysis to perform",
        },
        range: {
          type: "object",
          description: "Optional range to analyze (if not provided, analyzes all data)",
          properties: {
            startRow: { type: "number" }, startCol: { type: "number" },
            endRow: { type: "number" },   endCol: { type: "number" },
          },
        },
      },
      required: ["analysisType"],
    },
  },
  {
    name: "create_chart",
    description: "Create a chart from spreadsheet data",
    input_schema: {
      type: "object",
      properties: {
        chartType: {
          type: "string",
          enum: ["bar", "line", "pie", "scatter", "area", "column"],
          description: "Type of chart to create",
        },
        dataRange: {
          type: "object",
          description: "Data range for the chart",
          properties: {
            startRow: { type: "number" }, startCol: { type: "number" },
            endRow: { type: "number" },   endCol: { type: "number" },
          },
          required: ["startRow", "startCol", "endRow", "endCol"],
        },
        title: { type: "string", description: "Chart title" },
        sheet: { type: "number" },
      },
      required: ["chartType", "dataRange"],
    },
  },
  {
    name: "set_column_width",
    description: "Set the width of one or more columns",
    input_schema: {
      type: "object",
      properties: {
        sheet: { type: "number" },
        columns: {
          type: "array",
          items: {
            type: "object",
            properties: {
              col: { type: "number" },
              width: { type: "number", description: "Width in pixels" },
            },
            required: ["col", "width"],
          },
        },
      },
      required: ["columns"],
    },
  },
  {
    name: "freeze_panes",
    description: "Freeze rows or columns so they stay visible while scrolling",
    input_schema: {
      type: "object",
      properties: {
        sheet: { type: "number" },
        frozenRows: { type: "number", description: "Number of rows to freeze from top" },
        frozenCols: { type: "number", description: "Number of columns to freeze from left" },
      },
    },
  },
];

// Convert Anthropic tool format → OpenAI / OpenRouter format
function toOpenAITools(tools) {
  return tools.map((t) => ({
    type: "function",
    function: { name: t.name, description: t.description, parameters: t.input_schema },
  }));
}

// ─── Server-side tool execution ───────────────────────────────────────────────
async function executeTool(toolName, toolInput) {
  if (toolName === "scrape_web") {
    try {
      const response = await axios.get(toolInput.url, {
        headers: {
          "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
          Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
        },
        timeout: 15000,
      });

      const $ = cheerio.load(response.data);
      $("script, style, nav, footer, header, .ads, #ads").remove();

      const tables = [];
      $("table").each((i, table) => {
        const rows = [];
        $(table).find("tr").each((j, row) => {
          const cells = [];
          $(row).find("td, th").each((k, cell) => { cells.push($(cell).text().trim()); });
          if (cells.length > 0) rows.push(cells);
        });
        if (rows.length > 0) tables.push(rows);
      });

      const textContent = $("body").text().replace(/\s+/g, " ").trim();
      const title = $("title").text().trim();

      return {
        url: toolInput.url, title,
        textContent: textContent.substring(0, 5000),
        tables: tables.slice(0, 5), tableCount: tables.length,
      };
    } catch (err) {
      return { error: `Failed to scrape: ${err.message}`, url: toolInput.url };
    }
  }

  if (toolName === "search_web") {
    try {
      const numResults = Math.min(toolInput.numResults || 5, 10);
      const query = encodeURIComponent(toolInput.query);
      const response = await axios.get(`https://html.duckduckgo.com/html/?q=${query}`, {
        headers: { "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36", Accept: "text/html" },
        timeout: 10000,
      });

      const $ = cheerio.load(response.data);
      const results = [];
      $(".result").each((i, el) => {
        if (i >= numResults) return false;
        const title = $(el).find(".result__title").text().trim();
        const snippet = $(el).find(".result__snippet").text().trim();
        const url = $(el).find(".result__url").text().trim();
        if (title) results.push({ title, snippet, url });
      });

      return { query: toolInput.query, results, count: results.length };
    } catch (err) {
      return { error: `Search failed: ${err.message}` };
    }
  }

  // All other tools are handled client-side
  return { clientSide: true, operation: toolName, params: toolInput };
}

// ─── Anthropic agentic loop ───────────────────────────────────────────────────
async function runAnthropicLoop(client, model, systemPrompt, messages, tools) {
  const clientSideOperations = [];
  let finalResponse = "";
  let totalInputTokens = 0;
  let totalOutputTokens = 0;
  let loopMessages = [...messages];
  let continueLoop = true;

  while (continueLoop) {
    const response = await client.messages.create({
      model, max_tokens: 8096, system: systemPrompt, tools, messages: loopMessages,
    });

    totalInputTokens += response.usage?.input_tokens || 0;
    totalOutputTokens += response.usage?.output_tokens || 0;

    const textBlocks = response.content.filter((b) => b.type === "text");
    if (textBlocks.length > 0) {
      finalResponse = textBlocks.map((b) => b.text).join("\n");
    }

    if (response.stop_reason === "end_turn") { continueLoop = false; break; }

    if (response.stop_reason === "tool_use") {
      const toolUseBlocks = response.content.filter((b) => b.type === "tool_use");
      if (toolUseBlocks.length === 0) { continueLoop = false; break; }

      loopMessages.push({ role: "assistant", content: response.content });

      const toolResults = [];
      for (const toolUse of toolUseBlocks) {
        const result = await executeTool(toolUse.name, toolUse.input);
        if (result.clientSide) {
          clientSideOperations.push({ operation: toolUse.name, params: toolUse.input });
          toolResults.push({
            type: "tool_result", tool_use_id: toolUse.id,
            content: JSON.stringify({ success: true, message: `Operation '${toolUse.name}' queued for client-side execution`, params: toolUse.input }),
          });
        } else {
          toolResults.push({ type: "tool_result", tool_use_id: toolUse.id, content: JSON.stringify(result) });
        }
      }
      loopMessages.push({ role: "user", content: toolResults });
    } else {
      continueLoop = false;
    }
  }

  return { finalResponse, clientSideOperations, inputTokens: totalInputTokens, outputTokens: totalOutputTokens };
}

// ─── OpenRouter agentic loop (OpenAI-compatible API) ──────────────────────────
async function runOpenRouterLoop(client, model, systemPrompt, messages, tools) {
  const clientSideOperations = [];
  let finalResponse = "";
  let totalInputTokens = 0;
  let totalOutputTokens = 0;

  // Build OpenAI-format message list
  const openaiMessages = [
    { role: "system", content: systemPrompt },
    ...messages.map((m) => {
      if (typeof m.content === "string") return { role: m.role, content: m.content };
      if (Array.isArray(m.content)) {
        const text = m.content.filter((b) => b.type === "text").map((b) => b.text).join("\n");
        return { role: m.role, content: text || "(tool interaction)" };
      }
      return { role: m.role, content: String(m.content || "") };
    }),
  ];

  const openaiTools = toOpenAITools(tools);
  let continueLoop = true;

  while (continueLoop) {
    const reqBody = { model, messages: openaiMessages, max_tokens: 8096 };
    if (openaiTools.length > 0) {
      reqBody.tools = openaiTools;
      reqBody.tool_choice = "auto";
    }

    const response = await client.chat.completions.create(reqBody);
    totalInputTokens += response.usage?.prompt_tokens || 0;
    totalOutputTokens += response.usage?.completion_tokens || 0;

    const choice = response.choices[0];
    const assistantMsg = choice.message;
    if (assistantMsg.content) finalResponse = assistantMsg.content;

    if (choice.finish_reason === "tool_calls" && assistantMsg.tool_calls?.length > 0) {
      openaiMessages.push(assistantMsg);

      for (const tc of assistantMsg.tool_calls) {
        let toolInput;
        try { toolInput = JSON.parse(tc.function.arguments); } catch { toolInput = {}; }

        const result = await executeTool(tc.function.name, toolInput);
        if (result.clientSide) {
          clientSideOperations.push({ operation: tc.function.name, params: toolInput });
          openaiMessages.push({ role: "tool", tool_call_id: tc.id, content: JSON.stringify({ success: true }) });
        } else {
          openaiMessages.push({ role: "tool", tool_call_id: tc.id, content: JSON.stringify(result) });
        }
      }
    } else {
      continueLoop = false;
    }
  }

  return { finalResponse, clientSideOperations, inputTokens: totalInputTokens, outputTokens: totalOutputTokens };
}

// ─── GET /api/ai/models ───────────────────────────────────────────────────────
router.get("/models", (_req, res) => res.json(MODELS));

// ─── GET /api/ai/status ───────────────────────────────────────────────────────
router.get("/status", (_req, res) => {
  res.json({
    anthropicConfigured: !!(process.env.ANTHROPIC_API_KEY),
    openrouterConfigured: !!(process.env.OPENROUTER_API_KEY),
  });
});

// ─── POST /api/ai/chat ────────────────────────────────────────────────────────
router.post("/chat", async (req, res) => {
  try {
    const {
      message, spreadsheetData, history = [], activeSheet = 0,
      provider = "anthropic", model = "claude-sonnet-4-6",
      anthropicKey, openrouterKey,
    } = req.body;

    if (!message) {
      return res.status(400).json({ error: "Message is required" });
    }

    const modelInfo = getModelInfo(provider, model);

    const systemPrompt = `You are SheetAI, an intelligent spreadsheet assistant.
You help users work with their spreadsheet data, perform analysis, scrape web data, search the web,
and automate spreadsheet tasks.

You have access to the following capabilities:
- Read and write cell values and formulas
- Format cells with colors, fonts, borders, alignment
- Insert, delete, sort, and filter rows/columns
- Merge cells and set column widths
- Create charts from data
- Scrape data from websites
- Search the web for information
- Analyze spreadsheet data

Current spreadsheet state:
${spreadsheetData ? JSON.stringify(spreadsheetData, null, 2).substring(0, 8000) : "No data yet"}
Active sheet index: ${activeSheet}

When the user asks you to perform spreadsheet operations, use the appropriate tools.
When writing data to the spreadsheet from web scraping or search results, organize it neatly in the grid.
Always confirm what you've done after completing operations.
Be helpful, precise, and thorough.`;

    const messages = [
      ...history.slice(-20),
      { role: "user", content: message },
    ];

    let result;
    if (provider === "openrouter") {
      const client = getOpenRouterClient(openrouterKey);
      const toolsToUse = modelInfo.supportsTools ? SPREADSHEET_TOOLS : [];
      result = await runOpenRouterLoop(client, model, systemPrompt, messages, toolsToUse);
    } else {
      const client = getAnthropicClient(anthropicKey);
      result = await runAnthropicLoop(client, model, systemPrompt, messages, SPREADSHEET_TOOLS);
    }

    const estimatedCostUsd =
      (result.inputTokens * modelInfo.inputCost / 1_000_000) +
      (result.outputTokens * modelInfo.outputCost / 1_000_000);

    res.json({
      response: result.finalResponse,
      operations: result.clientSideOperations,
      updatedHistory: [
        ...messages,
        { role: "assistant", content: result.finalResponse },
      ],
      usage: {
        inputTokens: result.inputTokens,
        outputTokens: result.outputTokens,
        totalTokens: result.inputTokens + result.outputTokens,
        estimatedCostUsd,
        model,
        provider,
        modelName: modelInfo.name,
        contextWindow: modelInfo.contextWindow,
      },
    });
  } catch (err) {
    console.error("AI chat error:", err);
    res.status(500).json({ error: err.message || "AI request failed" });
  }
});

// ─── POST /api/ai/autocomplete ─────────────────────────────────────────────────
router.post("/autocomplete", async (req, res) => {
  try {
    const { cellContext, partial, spreadsheetData, anthropicKey } = req.body;
    const client = getAnthropicClient(anthropicKey);

    const response = await client.messages.create({
      model: "claude-haiku-4-5-20251001",
      max_tokens: 500,
      messages: [
        {
          role: "user",
          content: `Suggest Excel formula completions for: "${partial}"
Cell context: ${JSON.stringify(cellContext)}
Available data columns: ${JSON.stringify(spreadsheetData?.columns || [])}
Return a JSON array of up to 5 suggestions with fields: formula (string), description (string).`,
        },
      ],
    });

    const text = response.content[0].text;
    const jsonMatch = text.match(/\[[\s\S]*\]/);
    const suggestions = jsonMatch ? JSON.parse(jsonMatch[0]) : [];

    res.json({ suggestions });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

export default router;
