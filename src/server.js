// Backend API dashboard owner. Semua angka dihitung MongoDB lewat
// aggregation pipeline di sisi server, browser hanya menggambar.
//
// Endpoint:
//   GET /api/health
//   GET /api/summary?category=&year=
//   GET /api/by-category?year=
//   GET /api/trend?category=&year=&granularity=month|year
//   GET /api/top-customers?category=&year=&limit=10
//
// Filter yang diizinkan: category dari daftar tetap, year 2020 sampai 2023.

import express from "express";
import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";
import { getDb, COLLECTION_NAME } from "./db.js";

const CATEGORIES = ["Clothing", "Electronics", "Entertainment", "Food"];
const YEARS = ["2020", "2021", "2022", "2023"];
const PORT = Number(process.env.PORT || 4020);

const app = express();
const here = path.dirname(fileURLToPath(import.meta.url));
const distDir = path.join(here, "..", "dist");
const legacyDir = path.join(here, "..", "public-html-lama");
app.use(express.static(existsSync(distDir) ? distDir : legacyDir));

function buildMatch(query) {
  const match = {};
  if (query.category && CATEGORIES.includes(query.category)) {
    match.category = query.category;
  }
  if (query.year && YEARS.includes(String(query.year))) {
    match.date = {
      $gte: `${query.year}-01-01`,
      $lte: `${query.year}-12-31`,
    };
  }
  return match;
}

async function aggregate(pipeline) {
  const db = await getDb();
  return db.collection(COLLECTION_NAME).aggregate(pipeline).toArray();
}

app.get("/api/health", async (_req, res) => {
  try {
    const db = await getDb();
    const count = await db.collection(COLLECTION_NAME).estimatedDocumentCount();
    res.json({ ok: true, collection: COLLECTION_NAME, count });
  } catch (err) {
    res.status(500).json({ ok: false, error: err.message });
  }
});

app.get("/api/summary", async (req, res) => {
  try {
    const pipeline = [
      { $match: buildMatch(req.query) },
      {
        $group: {
          _id: "$customer_id",
          total: { $sum: "$amount" },
          n: { $sum: 1 },
        },
      },
      {
        $group: {
          _id: null,
          totalRevenue: { $sum: "$total" },
          transactionCount: { $sum: "$n" },
          uniqueCustomers: { $sum: 1 },
        },
      },
      {
        $project: {
          _id: 0,
          totalRevenue: { $round: ["$totalRevenue", 2] },
          transactionCount: 1,
          uniqueCustomers: 1,
        },
      },
    ];
    const rows = await aggregate(pipeline);
    const base = rows[0] || { totalRevenue: 0, transactionCount: 0, uniqueCustomers: 0 };
    const avgAmount =
      base.transactionCount > 0 ? base.totalRevenue / base.transactionCount : 0;
    res.json({ ...base, avgAmount: Math.round(avgAmount * 100) / 100 });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.get("/api/by-category", async (req, res) => {
  try {
    const pipeline = [
      { $match: buildMatch(req.query) },
      {
        $group: {
          _id: "$category",
          transactionCount: { $sum: 1 },
          totalRevenue: { $sum: "$amount" },
          avgAmount: { $avg: "$amount" },
        },
      },
      { $sort: { totalRevenue: -1 } },
      {
        $project: {
          _id: 0,
          category: "$_id",
          transactionCount: 1,
          totalRevenue: { $round: ["$totalRevenue", 2] },
          avgAmount: { $round: ["$avgAmount", 2] },
        },
      },
    ];
    res.json(await aggregate(pipeline));
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.get("/api/trend", async (req, res) => {
  try {
    const granularity = req.query.granularity === "year" ? "year" : "month";
    const expr =
      granularity === "year"
        ? { $substrCP: ["$date", 0, 4] }
        : { $substrCP: ["$date", 0, 7] };
    const pipeline = [
      { $match: buildMatch(req.query) },
      {
        $group: {
          _id: expr,
          transactionCount: { $sum: 1 },
          totalRevenue: { $sum: "$amount" },
        },
      },
      { $sort: { _id: 1 } },
      {
        $project: {
          _id: 0,
          period: "$_id",
          transactionCount: 1,
          totalRevenue: { $round: ["$totalRevenue", 2] },
        },
      },
    ];
    res.json({ granularity, points: await aggregate(pipeline) });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.get("/api/top-customers", async (req, res) => {
  try {
    const limitRaw = Number.parseInt(String(req.query.limit || "10"), 10);
    const limit = Number.isFinite(limitRaw)
      ? Math.min(Math.max(limitRaw, 1), 50)
      : 10;
    const pipeline = [
      { $match: buildMatch(req.query) },
      {
        $group: {
          _id: { id: "$customer_id", name: "$customer_name" },
          transactionCount: { $sum: 1 },
          totalSpent: { $sum: "$amount" },
          avgAmount: { $avg: "$amount" },
        },
      },
      { $sort: { totalSpent: -1 } },
      { $limit: limit },
      {
        $project: {
          _id: 0,
          customerId: "$_id.id",
          customerName: "$_id.name",
          transactionCount: 1,
          totalSpent: { $round: ["$totalSpent", 2] },
          avgAmount: { $round: ["$avgAmount", 2] },
        },
      },
    ];
    res.json(await aggregate(pipeline));
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.listen(PORT, () => {
  console.log(`Dashboard berjalan di http://localhost:${PORT}`);
});
