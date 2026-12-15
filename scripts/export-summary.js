// Ekspor ringkasan agregasi dashboard ke satu berkas JSON kecil.
// Mengambil jawaban endpoint API yang sedang berjalan, jadi isinya
// persis angka yang tampil di dashboard.
//
// Pakai (server harus berjalan di PORT):
//   npm run export-summary
//   node scripts/export-summary.js <path-output.json>

import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";

const PORT = Number(process.env.PORT || 4020);
const base = `http://localhost:${PORT}`;
const DEFAULT_OUT = "ringkasan-agregat.json";
const out = process.argv[2] || DEFAULT_OUT;

async function get(route) {
  const res = await fetch(`${base}${route}`);
  if (!res.ok) throw new Error(`${route} menjawab status ${res.status}`);
  return res.json();
}

const summary = await get("/api/summary");
const byCategory = await get("/api/by-category");
const trendMonth = await get("/api/trend?granularity=month");
const trendYear = await get("/api/trend?granularity=year");
const topProducts = await get("/api/top-products?limit=10");
const badReasons = await get("/api/bad-reasons");
const filters = await get("/api/filters");
const health = await get("/api/health");

const payload = {
  generatedFrom: base,
  health,
  summary,
  byCategory,
  trendMonth,
  trendYear,
  topProducts,
  badReasons,
  filters,
};

await mkdir(path.dirname(out), { recursive: true });
await writeFile(out, JSON.stringify(payload, null, 2) + "\n", "utf8");
console.log(`Terkirim ke ${out}`);
console.log(`reviews=${health.reviews} totalReviews=${summary.totalReviews}`);
