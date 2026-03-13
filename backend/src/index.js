import express from "express";
import cors from "cors";
import dotenv from "dotenv";
import aiRouter from "./routes/ai.js";
import scrapeRouter from "./routes/scrape.js";
import searchRouter from "./routes/search.js";
import excelRouter from "./routes/excel.js";

dotenv.config();

const app = express();
const PORT = process.env.PORT || 3001;

app.use(cors());
app.use(express.json({ limit: "50mb" }));
app.use(express.urlencoded({ extended: true, limit: "50mb" }));

app.use("/api/ai", aiRouter);
app.use("/api/scrape", scrapeRouter);
app.use("/api/search", searchRouter);
app.use("/api/excel", excelRouter);

app.get("/api/health", (req, res) => {
  res.json({ status: "ok", timestamp: new Date().toISOString() });
});

app.listen(PORT, () => {
  console.log(`SheetAI backend running on http://localhost:${PORT}`);
});
