import express from "express";
import Anthropic from "@anthropic-ai/sdk";
import axios from "axios";
import * as cheerio from "cheerio";

const router = express.Router();

const getClient = () => {
  if (!process.env.ANTHROPIC_API_KEY) {
    throw new Error("ANTHROPIC_API_KEY not configured");
  }
  return new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });
};

// Tool definitions for Claude
const SPREADSHEET_TOOLS = [
  {
    name: "set_cell_value",
    description:
      "Set the value of one or more cells in the spreadsheet. Use this to write data, text, or numbers into specific cells.",
    input_schema: {
      type: "object",
      properties: {
        sheet: {
          type: "number",
          description: "Sheet index (0-based). Default is 0.",
        },
        cells: {
          type: "array",
          description: "Array of cell updates",
          items: {
            type: "object",
            properties: {
              row: { type: "number", description: "Row index (0-based)" },
              col: { type: "number", description: "Column index (0-based)" },
              value: {
                type: "string",
                description: "The value to set (text or number as string)",
              },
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
    description:
      "Set an Excel formula in one or more cells. Use standard Excel formula syntax like =SUM(A1:A10), =VLOOKUP(), etc.",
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
              formula: {
                type: "string",
                description: "Excel formula starting with =",
              },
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
    description:
      "Apply formatting to a range of cells (bold, italic, colors, alignment, borders, number format, etc.)",
    input_schema: {
      type: "object",
      properties: {
        sheet: { type: "number" },
        range: {
          type: "object",
          description: "Cell range to format",
          properties: {
            startRow: { type: "number" },
            startCol: { type: "number" },
            endRow: { type: "number" },
            endCol: { type: "number" },
          },
          required: ["startRow", "startCol", "endRow", "endCol"],
        },
        format: {
          type: "object",
          description: "Formatting options",
          properties: {
            bold: { type: "boolean" },
            italic: { type: "boolean" },
            underline: { type: "boolean" },
            fontSize: { type: "number", description: "Font size in points" },
            fontColor: {
              type: "string",
              description: "Text color as hex (#FF0000)",
            },
            backgroundColor: {
              type: "string",
              description: "Background color as hex (#FFFF00)",
            },
            horizontalAlign: {
              type: "string",
              enum: ["left", "center", "right"],
            },
            verticalAlign: {
              type: "string",
              enum: ["top", "middle", "bottom"],
            },
            numberFormat: {
              type: "string",
              description:
                "Number format like '0.00', '$#,##0.00', 'mm/dd/yyyy'",
            },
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
        afterRow: {
          type: "number",
          description: "Insert rows after this row index (0-based)",
        },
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
        startRow: {
          type: "number",
          description: "First row to delete (0-based)",
        },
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
        afterCol: {
          type: "number",
          description: "Insert columns after this column index (0-based)",
        },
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
        startCol: {
          type: "number",
          description: "First column to delete (0-based)",
        },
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
            startRow: { type: "number" },
            startCol: { type: "number" },
            endRow: { type: "number" },
            endCol: { type: "number" },
          },
          required: ["startRow", "startCol", "endRow", "endCol"],
        },
        sortByCol: {
          type: "number",
          description: "Column index to sort by (relative to range start)",
        },
        ascending: { type: "boolean", description: "Sort ascending if true" },
        hasHeader: {
          type: "boolean",
          description: "Whether first row is a header",
        },
      },
      required: ["range", "sortByCol", "ascending"],
    },
  },
  {
    name: "create_sheet",
    description: "Create a new sheet/tab in the workbook",
    input_schema: {
      type: "object",
      properties: {
        name: { type: "string", description: "Name for the new sheet" },
      },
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
            startRow: { type: "number" },
            startCol: { type: "number" },
            endRow: { type: "number" },
            endCol: { type: "number" },
          },
          required: ["startRow", "startCol", "endRow", "endCol"],
        },
        clearFormat: {
          type: "boolean",
          description: "Also clear formatting (default false)",
        },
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
            startRow: { type: "number" },
            startCol: { type: "number" },
            endRow: { type: "number" },
            endCol: { type: "number" },
          },
          required: ["startRow", "startCol", "endRow", "endCol"],
        },
      },
      required: ["range"],
    },
  },
  {
    name: "scrape_web",
    description:
      "Scrape data from a webpage URL. Returns the text content and any tables found on the page.",
    input_schema: {
      type: "object",
      properties: {
        url: { type: "string", description: "The URL to scrape" },
        selector: {
          type: "string",
          description:
            "Optional CSS selector to target specific elements (e.g., 'table', '.data-class')",
        },
      },
      required: ["url"],
    },
  },
  {
    name: "search_web",
    description:
      "Search the web for information and return relevant results with titles, URLs, and snippets.",
    input_schema: {
      type: "object",
      properties: {
        query: { type: "string", description: "The search query" },
        numResults: {
          type: "number",
          description: "Number of results to return (default 5, max 10)",
        },
      },
      required: ["query"],
    },
  },
  {
    name: "analyze_data",
    description:
      "Analyze the spreadsheet data and return statistics, insights, patterns, or summaries about the data.",
    input_schema: {
      type: "object",
      properties: {
        analysisType: {
          type: "string",
          enum: [
            "statistics",
            "trends",
            "outliers",
            "summary",
            "correlations",
          ],
          description: "Type of analysis to perform",
        },
        range: {
          type: "object",
          description: "Optional range to analyze (if not provided, analyzes all data)",
          properties: {
            startRow: { type: "number" },
            startCol: { type: "number" },
            endRow: { type: "number" },
            endCol: { type: "number" },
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
            startRow: { type: "number" },
            startCol: { type: "number" },
            endRow: { type: "number" },
            endCol: { type: "number" },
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
        frozenRows: {
          type: "number",
          description: "Number of rows to freeze from top",
        },
        frozenCols: {
          type: "number",
          description: "Number of columns to freeze from left",
        },
      },
    },
  },
];

// Execute server-side tools
async function executeTool(toolName, toolInput) {
  if (toolName === "scrape_web") {
    try {
      const response = await axios.get(toolInput.url, {
        headers: {
          "User-Agent":
            "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
          Accept:
            "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
        },
        timeout: 15000,
      });

      const $ = cheerio.load(response.data);
      $("script, style, nav, footer, header, .ads, #ads").remove();

      const tables = [];
      $("table").each((i, table) => {
        const rows = [];
        $(table)
          .find("tr")
          .each((j, row) => {
            const cells = [];
            $(row)
              .find("td, th")
              .each((k, cell) => {
                cells.push($(cell).text().trim());
              });
            if (cells.length > 0) rows.push(cells);
          });
        if (rows.length > 0) tables.push(rows);
      });

      const textContent = $("body").text().replace(/\s+/g, " ").trim();
      const title = $("title").text().trim();

      return {
        url: toolInput.url,
        title,
        textContent: textContent.substring(0, 5000),
        tables: tables.slice(0, 5),
        tableCount: tables.length,
      };
    } catch (err) {
      return { error: `Failed to scrape: ${err.message}`, url: toolInput.url };
    }
  }

  if (toolName === "search_web") {
    try {
      const numResults = Math.min(toolInput.numResults || 5, 10);
      const query = encodeURIComponent(toolInput.query);
      const response = await axios.get(
        `https://html.duckduckgo.com/html/?q=${query}`,
        {
          headers: {
            "User-Agent":
              "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36",
            Accept: "text/html",
          },
          timeout: 10000,
        }
      );

      const $ = cheerio.load(response.data);
      const results = [];

      $(".result").each((i, el) => {
        if (i >= numResults) return false;
        const title = $(el).find(".result__title").text().trim();
        const snippet = $(el).find(".result__snippet").text().trim();
        const url = $(el).find(".result__url").text().trim();
        if (title) results.push({ title, snippet, url });
      });

      return {
        query: toolInput.query,
        results,
        count: results.length,
      };
    } catch (err) {
      return { error: `Search failed: ${err.message}` };
    }
  }

  // Other tools are handled client-side - return them as operations
  return { clientSide: true, operation: toolName, params: toolInput };
}

// POST /api/ai/chat
router.post("/chat", async (req, res) => {
  try {
    const client = getClient();
    const {
      message,
      spreadsheetData,
      history = [],
      activeSheet = 0,
    } = req.body;

    if (!message) {
      return res.status(400).json({ error: "Message is required" });
    }

    // Build system prompt with spreadsheet context
    const systemPrompt = `You are SheetAI, an intelligent spreadsheet assistant powered by Claude.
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

    // Build messages from history
    const messages = [
      ...history.slice(-20), // Keep last 20 messages for context
      { role: "user", content: message },
    ];

    const clientSideOperations = [];
    let finalResponse = "";

    // Agentic loop
    let continueLoop = true;
    let loopMessages = [...messages];

    while (continueLoop) {
      const response = await client.messages.create({
        model: "claude-sonnet-4-6",
        max_tokens: 8096,
        system: systemPrompt,
        tools: SPREADSHEET_TOOLS,
        messages: loopMessages,
      });

      // Collect text responses
      const textBlocks = response.content.filter((b) => b.type === "text");
      if (textBlocks.length > 0) {
        finalResponse = textBlocks.map((b) => b.text).join("\n");
      }

      if (response.stop_reason === "end_turn") {
        continueLoop = false;
        break;
      }

      if (response.stop_reason === "tool_use") {
        const toolUseBlocks = response.content.filter(
          (b) => b.type === "tool_use"
        );

        if (toolUseBlocks.length === 0) {
          continueLoop = false;
          break;
        }

        // Add assistant message
        loopMessages.push({ role: "assistant", content: response.content });

        // Execute tools and collect results
        const toolResults = [];
        for (const toolUse of toolUseBlocks) {
          const result = await executeTool(toolUse.name, toolUse.input);

          if (result.clientSide) {
            clientSideOperations.push({
              operation: toolUse.name,
              params: toolUse.input,
            });
            toolResults.push({
              type: "tool_result",
              tool_use_id: toolUse.id,
              content: JSON.stringify({
                success: true,
                message: `Operation '${toolUse.name}' queued for client-side execution`,
                params: toolUse.input,
              }),
            });
          } else {
            toolResults.push({
              type: "tool_result",
              tool_use_id: toolUse.id,
              content: JSON.stringify(result),
            });
          }
        }

        loopMessages.push({ role: "user", content: toolResults });
      } else {
        continueLoop = false;
      }
    }

    res.json({
      response: finalResponse,
      operations: clientSideOperations,
      updatedHistory: [
        ...messages,
        { role: "assistant", content: finalResponse },
      ],
    });
  } catch (err) {
    console.error("AI chat error:", err);
    res.status(500).json({
      error: err.message || "AI request failed",
    });
  }
});

// POST /api/ai/autocomplete - AI formula suggestions
router.post("/autocomplete", async (req, res) => {
  try {
    const client = getClient();
    const { cellContext, partial, spreadsheetData } = req.body;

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
