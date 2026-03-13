import express from "express";
import axios from "axios";
import * as cheerio from "cheerio";

const router = express.Router();

// POST /api/scrape
router.post("/", async (req, res) => {
  const { url, selector } = req.body;

  if (!url) {
    return res.status(400).json({ error: "URL is required" });
  }

  try {
    const response = await axios.get(url, {
      headers: {
        "User-Agent":
          "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
        Accept:
          "text/html,application/xhtml+xml,application/xml;q=0.9,image/webp,*/*;q=0.8",
        "Accept-Language": "en-US,en;q=0.5",
      },
      timeout: 20000,
      maxRedirects: 5,
    });

    const $ = cheerio.load(response.data);

    // Remove noise
    $("script, style, noscript, iframe").remove();

    const result = {
      url,
      title: $("title").text().trim(),
      meta: {
        description: $('meta[name="description"]').attr("content") || "",
        keywords: $('meta[name="keywords"]').attr("content") || "",
      },
      tables: [],
      lists: [],
      headings: [],
      text: "",
      links: [],
    };

    // Extract tables
    $("table").each((i, table) => {
      const tableData = {
        headers: [],
        rows: [],
      };

      // Try to get headers
      $(table)
        .find("thead tr th, thead tr td")
        .each((j, th) => {
          tableData.headers.push($(th).text().trim());
        });

      $(table)
        .find("tbody tr")
        .each((j, row) => {
          const rowData = [];
          $(row)
            .find("td, th")
            .each((k, cell) => {
              rowData.push($(cell).text().trim());
            });
          if (rowData.some((c) => c)) tableData.rows.push(rowData);
        });

      // If no thead, try first row as headers
      if (tableData.headers.length === 0 && tableData.rows.length > 0) {
        tableData.headers = tableData.rows.shift() || [];
      }

      if (tableData.rows.length > 0 || tableData.headers.length > 0) {
        result.tables.push(tableData);
      }
    });

    // Extract lists
    $("ul, ol").each((i, list) => {
      const items = [];
      $(list)
        .find("li")
        .each((j, li) => {
          items.push($(li).text().trim());
        });
      if (items.length > 0) result.lists.push(items);
    });

    // Extract headings
    $("h1, h2, h3, h4").each((i, h) => {
      result.headings.push({
        level: h.name,
        text: $(h).text().trim(),
      });
    });

    // Extract links
    if (selector) {
      $(selector)
        .find("a")
        .each((i, a) => {
          if (i < 50) {
            result.links.push({
              text: $(a).text().trim(),
              href: $(a).attr("href"),
            });
          }
        });
    }

    // Extract text (limit to 5000 chars)
    if (selector) {
      result.text = $(selector).text().replace(/\s+/g, " ").trim();
    } else {
      $("nav, footer, header, .sidebar, #sidebar, .menu, .ads").remove();
      result.text = $("body").text().replace(/\s+/g, " ").trim();
    }
    result.text = result.text.substring(0, 5000);

    res.json(result);
  } catch (err) {
    console.error("Scrape error:", err.message);
    res.status(500).json({
      error: err.message,
      url,
    });
  }
});

// POST /api/scrape/tables - Extract only tables from URL
router.post("/tables", async (req, res) => {
  const { url } = req.body;
  if (!url) return res.status(400).json({ error: "URL is required" });

  try {
    const response = await axios.get(url, {
      headers: {
        "User-Agent":
          "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36",
      },
      timeout: 15000,
    });

    const $ = cheerio.load(response.data);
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
      if (rows.length > 1) tables.push(rows);
    });

    res.json({ tables, url, count: tables.length });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

export default router;
