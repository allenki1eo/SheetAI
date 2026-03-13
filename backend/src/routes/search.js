import express from "express";
import axios from "axios";
import * as cheerio from "cheerio";

const router = express.Router();

// POST /api/search
router.post("/", async (req, res) => {
  const { query, numResults = 8 } = req.body;

  if (!query) {
    return res.status(400).json({ error: "Query is required" });
  }

  try {
    const results = await searchDuckDuckGo(query, Math.min(numResults, 15));
    res.json({ query, results, count: results.length });
  } catch (err) {
    console.error("Search error:", err.message);
    res.status(500).json({ error: err.message });
  }
});

async function searchDuckDuckGo(query, numResults) {
  const encoded = encodeURIComponent(query);
  const response = await axios.get(
    `https://html.duckduckgo.com/html/?q=${encoded}`,
    {
      headers: {
        "User-Agent":
          "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
        Accept:
          "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
        "Accept-Language": "en-US,en;q=0.5",
      },
      timeout: 10000,
    }
  );

  const $ = cheerio.load(response.data);
  const results = [];

  $(".result:not(.result--ad)").each((i, el) => {
    if (i >= numResults) return false;

    const titleEl = $(el).find(".result__title a");
    const snippetEl = $(el).find(".result__snippet");
    const urlEl = $(el).find(".result__url");

    const title = titleEl.text().trim();
    const snippet = snippetEl.text().trim();
    const url = urlEl.text().trim();
    const href = titleEl.attr("href");

    if (title) {
      results.push({ title, snippet, url, href });
    }
  });

  return results;
}

export default router;
