// Backend API dashboard review Tokopedia. Semua angka dihitung MongoDB
// lewat aggregation pipeline di sisi server, browser hanya menggambar.
//
// Endpoint:
//   GET /api/health
//   GET /api/filters
//   GET /api/summary?category=&year=
//   GET /api/by-category?year=
//   GET /api/trend?category=&year=&granularity=month|year
//   GET /api/top-products?category=&year=&limit=10
//   GET /api/products?q=&category=&year=&sort=&page=&pageSize=
//   GET /api/products/export.csv?q=&category=&year=&sort=&page=&pageSize=
//   GET /api/bad-reasons?category=&year=
//
// Filter category adalah slug kategori induk, year adalah tahun
// reviewDate. Keduanya opsional dan selalu divalidasi di server.

import express from "express";
import compression from "compression";
import { fileURLToPath } from "node:url";
import path from "node:path";
import fs from "node:fs";
import { ObjectId } from "mongodb";
import {
  getDb,
  PRODUCTS_COLLECTION,
  REVIEWS_COLLECTION,
  SAVED_FILTERS_COLLECTION,
  ANNOTATIONS_COLLECTION,
  OWNER_ID,
  closeDb,
  ensureUserIndexes,
} from "./db.js";

const PORT = Number(process.env.PORT || 4020);
const CATEGORY_LABELS = {
  rumah_tangga: "Rumah Tangga",
  perawatan_tubuh: "Perawatan Tubuh",
  elektronik: "Elektronik",
  office_stationery: "Kantor & ATK",
  buku: "Buku",
  dapur: "Dapur",
  makanan_minuman: "Makanan & Minuman",
  kecantikan: "Kecantikan",
  handphone_tablet: "Handphone & Tablet",
  film_musik: "Film & Musik",
  perawatan_hewan: "Perawatan Hewan",
  gaming: "Gaming",
  fashion_anak: "Fashion Anak",
  fashion_pria: "Fashion Pria",
  fashion_muslim: "Fashion Muslim",
  fashion_wanita: "Fashion Wanita",
  otomotif: "Otomotif",
  komputer_laptop: "Komputer & Laptop",
  kamera: "Kamera",
  ibu_bayi: "Ibu & Bayi",
  kesehatan: "Kesehatan",
  olahraga: "Olahraga",
  lainnya: "Lainnya",
};

function categoryLabel(slug) {
  if (CATEGORY_LABELS[slug]) return CATEGORY_LABELS[slug];
  return slug
    .split("_")
    .map((w) => (w ? w[0].toUpperCase() + w.slice(1) : w))
    .join(" ");
}

const app = express();
const here = path.dirname(fileURLToPath(import.meta.url));
const distDir = path.join(here, "..", "dist");
const ACCESS_LOG_PATH = process.env.ACCESS_LOG_PATH || "/var/log/sites/bigdata-access.log";
const ACCESS_LOG_MAX_BYTES = 10 * 1024 * 1024;

function appendAccessLog(entry) {
  try {
    const dir = path.dirname(ACCESS_LOG_PATH);
    if (!fs.existsSync(dir)) return;
    try {
      const st = fs.statSync(ACCESS_LOG_PATH);
      if (st.size >= ACCESS_LOG_MAX_BYTES) {
        fs.renameSync(ACCESS_LOG_PATH, `${ACCESS_LOG_PATH}.1`);
      }
    } catch {
      // File may not exist yet.
    }
    fs.appendFile(ACCESS_LOG_PATH, `${JSON.stringify(entry)}\n`, () => {});
  } catch {
    // Never fail HTTP requests due to logging.
  }
}

app.use((req, res, next) => {
  const startedAt = Date.now();
  res.on("finish", () => {
    appendAccessLog({
      ts: new Date().toISOString(),
      method: req.method,
      path: req.originalUrl,
      status: res.statusCode,
      ms: Date.now() - startedAt,
      ip: req.socket?.remoteAddress || null,
      cfIp: req.headers["cf-connecting-ip"] || null,
      xff: req.headers["x-forwarded-for"] || null,
      ua: req.headers["user-agent"] || null,
    });
  });
  next();
});

app.use(compression());
app.use(express.static(distDir));
app.use(express.json({ limit: "16kb" }));
app.use((err, _req, res, next) => {
  if (err && err.type === "entity.parse.failed") {
    return res.status(400).json({ error: "Body JSON tidak valid", fields: {} });
  }
  return next(err);
});

function buildReviewMatch(query) {
  const match = {};
  if (typeof query.category === "string" && query.category.trim()) {
    match.category = query.category.trim();
  }
  if (typeof query.year === "string" && /^\d{4}$/.test(query.year)) {
    const y = Number(query.year);
    // Batas tahun memakai kalender Asia/Jakarta (UTC+7): 1 Januari
    // pukul 00.00 WIB sama dengan 31 Desember pukul 17.00 UTC sebelumnya.
    match.reviewDate = {
      $gte: new Date(Date.UTC(y - 1, 11, 31, 17)),
      $lt: new Date(Date.UTC(y, 11, 31, 17)),
    };
  }
  return match;
}

async function aggregate(collection, pipeline) {
  const db = await getDb();
  return db.collection(collection).aggregate(pipeline).toArray();
}

const round2 = (n) => Math.round(n * 100) / 100;

const PRODUCT_SORTS = {
  reviewCount_desc: { reviewCount: -1, _id: 1 },
  reviewCount_asc: { reviewCount: 1, _id: 1 },
  avgRating_desc: { avgRating: -1, _id: 1 },
  avgRating_asc: { avgRating: 1, _id: 1 },
  lowRatingShare_desc: { lowRatingShare: -1, _id: 1 },
  positiveShare_desc: { positiveShare: -1, _id: 1 },
  priceIdr_asc: { priceIdr: 1, _id: 1 },
  priceIdr_desc: { priceIdr: -1, _id: 1 },
  name_asc: { productName: 1, _id: 1 },
};

function escapeRegExp(text) {
  return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

// Parameter daftar produk divalidasi ketat dan gagal tertutup. Nilai di luar
// allowlist dibalas 400, tidak pernah template regex mentah ke MongoDB.
function parseProductListParams(query) {
  const fields = {};
  const q = typeof query.q === "string" ? query.q.trim() : "";
  if (q.length > 80) fields.q = "q maksimal 80 karakter";
  const category = typeof query.category === "string" ? query.category.trim() : "";
  if (category && !/^[a-z0-9_]+$/.test(category)) {
    fields.category = "category harus slug huruf kecil, angka, atau garis bawah";
  }
  const year = typeof query.year === "string" ? query.year.trim() : "";
  if (year && !/^\d{4}$/.test(year)) fields.year = "year harus empat digit";
  const sort =
    typeof query.sort === "string" && query.sort ? query.sort : "reviewCount_desc";
  if (!(sort in PRODUCT_SORTS)) fields.sort = "sort tidak dikenal";
  let page = 1;
  let pageSize = 10;
  if (query.page !== undefined) {
    if (!/^\d+$/.test(String(query.page)) || Number(query.page) < 1) {
      fields.page = "page minimal 1";
    } else {
      page = Number(query.page);
    }
  }
  if (query.pageSize !== undefined) {
    const n = Number(query.pageSize);
    if (!/^\d+$/.test(String(query.pageSize)) || n < 1 || n > 100) {
      fields.pageSize = "pageSize antara 1 sampai 100";
    } else {
      pageSize = n;
    }
  }
  return {
    fields,
    params: { q: escapeRegExp(q), category, year, sort, page, pageSize },
  };
}

function productGroupStage() {
  return {
    $group: {
      _id: "$productId",
      productName: { $first: "$productName" },
      category: { $first: "$category" },
      priceIdr: { $first: "$priceIdr" },
      reviewCount: { $sum: 1 },
      withText: {
        $sum: {
          $cond: [
            { $in: ["$sentimentLabel", ["positif", "negatif", "campuran"]] },
            1,
            0,
          ],
        },
      },
      positive: {
        $sum: { $cond: [{ $eq: ["$sentimentLabel", "positif"] }, 1, 0] },
      },
      lowRating: { $sum: { $cond: [{ $lte: ["$rating", 2] }, 1, 0] } },
      ratingSum: { $sum: "$rating" },
    },
  };
}

function productComputedStage() {
  return {
    $addFields: {
      avgRating: {
        $cond: [
          { $gt: ["$reviewCount", 0] },
          { $divide: ["$ratingSum", "$reviewCount"] },
          0,
        ],
      },
      positiveShare: {
        $cond: [
          { $gt: ["$withText", 0] },
          { $multiply: [{ $divide: ["$positive", "$withText"] }, 100] },
          0,
        ],
      },
      lowRatingShare: {
        $cond: [
          { $gt: ["$reviewCount", 0] },
          { $multiply: [{ $divide: ["$lowRating", "$reviewCount"] }, 100] },
          0,
        ],
      },
    },
  };
}

function mapProductRow(r) {
  return {
    productId: r._id,
    productName: r.productName,
    category: r.category,
    label: categoryLabel(r.category),
    priceIdr: r.priceIdr,
    reviewCount: r.reviewCount,
    avgRating: round2(r.avgRating || 0),
    positiveShare: round2(r.positiveShare || 0),
    lowRatingShare: round2(r.lowRatingShare || 0),
  };
}

function csvCell(value) {
  const text = value === null || value === undefined ? "" : String(value);
  return /[",\n\r]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

let userIndexesPromise = null;
async function getUserDb() {
  const db = await getDb();
  if (!userIndexesPromise) {
    userIndexesPromise = ensureUserIndexes(db).catch((err) => {
      userIndexesPromise = null;
      throw err;
    });
  }
  await userIndexesPromise;
  return db;
}

function isPlainObject(v) {
  return v !== null && typeof v === "object" && !Array.isArray(v);
}

function collectUnknown(body, allowed, fields, prefix = "") {
  for (const key of Object.keys(body)) {
    if (!allowed.includes(key)) fields[prefix + key] = "field tidak dikenal";
  }
}

function sendValidation(res, fields) {
  return res.status(400).json({ error: "Validasi gagal", fields });
}

function parseUserListParams(query, { sorts, defaultSort, qMax, allowIsWatched = false, allowTarget = false }) {
  const fields = {};
  const qRaw = typeof query.q === "string" ? query.q.trim() : "";
  if (qRaw.length > qMax) fields.q = `q maksimal ${qMax} karakter`;
  const sort = typeof query.sort === "string" && query.sort ? query.sort : defaultSort;
  if (!(sort in sorts)) fields.sort = "sort tidak dikenal";
  let page = 1;
  let pageSize = 10;
  if (query.page !== undefined) {
    if (!/^\d+$/.test(String(query.page)) || Number(query.page) < 1) fields.page = "page minimal 1";
    else page = Number(query.page);
  }
  if (query.pageSize !== undefined) {
    const n = Number(query.pageSize);
    if (!/^\d+$/.test(String(query.pageSize)) || n < 1 || n > 100) fields.pageSize = "pageSize antara 1 sampai 100";
    else pageSize = n;
  }
  const extra = {};
  if (allowIsWatched && query.isWatched !== undefined) {
    if (query.isWatched === "true") extra.isWatched = true;
    else if (query.isWatched === "false") extra.isWatched = false;
    else fields.isWatched = "isWatched harus true atau false";
  }
  if (allowTarget) {
    if (query.targetType !== undefined) {
      if (query.targetType === "product" || query.targetType === "category") extra.targetType = query.targetType;
      else fields.targetType = "targetType harus product atau category";
    }
    if (query.status !== undefined) {
      if (["perlu_dicek", "dipantau", "selesai"].includes(query.status)) extra.status = query.status;
      else fields.status = "status tidak dikenal";
    }
    if (typeof query.targetKeys === "string" && query.targetKeys.trim()) {
      const parts = query.targetKeys.split(",").map((s) => s.trim()).filter(Boolean);
      if (extra.targetType === "product") {
        if (parts.every((p) => /^\d+$/.test(p))) extra.targetKeys = parts.map(Number);
        else fields.targetKeys = "targetKeys produk harus berupa daftar productId numerik";
      } else if (extra.targetType === "category") {
        if (parts.every((p) => /^[a-z0-9_]+$/.test(p))) extra.targetKeys = parts;
        else fields.targetKeys = "targetKeys kategori harus slug";
      } else {
        fields.targetKeys = "targetKeys membutuhkan targetType";
      }
    }
  }
  return { fields, params: { q: escapeRegExp(qRaw), sort, page, pageSize, ...extra } };
}

function validateSavedFilterValues(filters, fields) {
  if (filters.category !== undefined) {
    if (typeof filters.category !== "string" || !/^[a-z0-9_]*$/.test(filters.category.trim())) {
      fields["filters.category"] = "category harus slug huruf kecil, angka, atau garis bawah, atau kosong";
    }
  }
  if (filters.year !== undefined) {
    if (typeof filters.year !== "string" || !(filters.year.trim() === "" || /^\d{4}$/.test(filters.year.trim()))) {
      fields["filters.year"] = "year harus empat digit atau kosong";
    }
  }
  if (filters.granularity !== undefined && !["month", "year"].includes(filters.granularity)) {
    fields["filters.granularity"] = "granularity harus month atau year";
  }
  if (filters.sort !== undefined) {
    if (typeof filters.sort !== "string" || !(filters.sort === "" || filters.sort in PRODUCT_SORTS)) {
      fields["filters.sort"] = "sort tidak dikenal";
    }
  }
}

function parseSavedFilterBody(body, { partial = false } = {}) {
  const fields = {};
  if (!isPlainObject(body)) {
    return { fields: { body: "body harus berupa objek JSON" }, value: null };
  }
  collectUnknown(body, ["name", "filters"], fields);
  if (body.ownerId !== undefined) fields.ownerId = "ownerId diturunkan server, tidak boleh dikirim client";
  let name;
  if (!partial || "name" in body) {
    if (typeof body.name !== "string" || body.name.trim().length < 1 || body.name.trim().length > 60) {
      fields.name = "name harus teks 1 sampai 60 karakter";
    } else {
      name = body.name.trim();
    }
  }
  let filtersPatch;
  if (!partial || "filters" in body) {
    const f = body.filters === undefined ? {} : body.filters;
    if (!isPlainObject(f)) {
      fields.filters = "filters harus berupa objek";
    } else {
      collectUnknown(f, ["category", "year", "granularity", "sort"], fields, "filters.");
      validateSavedFilterValues(
        {
          category: f.category,
          year: f.year,
          granularity: f.granularity,
          sort: f.sort,
        },
        fields,
      );
      filtersPatch = {
        ...(f.category !== undefined ? { category: f.category.trim() } : {}),
        ...(f.year !== undefined ? { year: f.year.trim() } : {}),
        ...(f.granularity !== undefined ? { granularity: f.granularity } : {}),
        ...(f.sort !== undefined ? { sort: f.sort } : {}),
      };
    }
  }
  if (partial && !("name" in body) && !("filters" in body)) {
    fields.body = "minimal satu field harus dikirim";
  }
  const value = { name, filtersPatch };
  return { fields, value };
}

function parseTargetKey(targetType, raw, fields) {
  if (targetType === "product") {
    if (typeof raw === "number" && Number.isInteger(raw) && raw > 0) return raw;
    if (typeof raw === "string" && /^\d+$/.test(raw.trim()) && Number(raw) > 0) return Number(raw);
    fields.targetKey = "targetKey produk harus productId numerik positif";
    return null;
  }
  if (targetType === "category") {
    if (typeof raw === "string" && /^[a-z0-9_]+$/.test(raw.trim())) return raw.trim();
    fields.targetKey = "targetKey kategori harus slug";
    return null;
  }
  return null;
}

function parseAnnotationBody(body, { partial = false } = {}) {
  const fields = {};
  if (!isPlainObject(body)) {
    return { fields: { body: "body harus berupa objek JSON" }, value: null };
  }
  const allowed = partial
    ? ["status", "isWatched", "note", "targetType", "targetKey"]
    : ["targetType", "targetKey", "status", "isWatched", "note"];
  collectUnknown(body, allowed, fields);
  if (body.ownerId !== undefined) fields.ownerId = "ownerId diturunkan server, tidak boleh dikirim client";
  if (partial && ("targetType" in body || "targetKey" in body)) {
    if ("targetType" in body) fields.targetType = "target tidak dapat diubah";
    if ("targetKey" in body) fields.targetKey = "target tidak dapat diubah";
  }
  const value = {};
  if (!partial) {
    if (!["product", "category"].includes(body.targetType)) {
      fields.targetType = "targetType harus product atau category";
    } else {
      value.targetType = body.targetType;
      const key = parseTargetKey(body.targetType, body.targetKey, fields);
      if (key !== null) value.targetKey = key;
    }
  }
  if (!partial || "status" in body) {
    if (!["perlu_dicek", "dipantau", "selesai"].includes(body.status)) {
      fields.status = "status harus perlu_dicek, dipantau, atau selesai";
    } else {
      value.status = body.status;
    }
  }
  if ("isWatched" in body) {
    if (typeof body.isWatched !== "boolean") fields.isWatched = "isWatched harus boolean";
    else value.isWatched = body.isWatched;
  } else if (!partial) {
    value.isWatched = false;
  }
  if ("note" in body) {
    if (typeof body.note !== "string" || body.note.trim().length > 500) {
      fields.note = "note maksimal 500 karakter";
    } else {
      value.note = body.note.trim();
    }
  } else if (!partial) {
    value.note = "";
  }
  if (partial && !("status" in body) && !("isWatched" in body) && !("note" in body)) {
    fields.body = "minimal satu field harus dikirim";
  }
  return { fields, value };
}

function parseObjectId(req, res) {
  const id = req.params.id;
  if (!ObjectId.isValid(id)) {
    sendValidation(res, { id: "format id tidak valid" });
    return null;
  }
  return new ObjectId(id);
}

function sendDuplicate(res, message) {
  return res.status(409).json({ error: message, fields: {} });
}

function isDuplicateKey(err) {
  return err && err.code === 11000;
}

app.get("/api/health", async (_req, res) => {
  try {
    const db = await getDb();
    const [products, reviews, latest] = await Promise.all([
      db.collection(PRODUCTS_COLLECTION).estimatedDocumentCount(),
      db.collection(REVIEWS_COLLECTION).estimatedDocumentCount(),
      aggregate(REVIEWS_COLLECTION, [
        { $group: { _id: null, maxDate: { $max: "$reviewDate" } } },
      ]),
    ]);
    res.json({
      ok: true,
      products,
      reviews,
      latestReviewDate: latest[0]?.maxDate || null,
    });
  } catch (err) {
    res.status(500).json({ ok: false, error: err.message });
  }
});

app.get("/api/filters", async (_req, res) => {
  try {
    const [productGroups, reviewGroups, yearGroups] = await Promise.all([
      aggregate(PRODUCTS_COLLECTION, [
        { $group: { _id: "$category", n: { $sum: 1 } } },
      ]),
      aggregate(REVIEWS_COLLECTION, [
        { $group: { _id: "$category", n: { $sum: 1 } } },
      ]),
      aggregate(REVIEWS_COLLECTION, [
        { $match: { reviewDate: { $ne: null } } },
        {
          $group: {
            _id: { $year: { date: "$reviewDate", timezone: "Asia/Jakarta" } },
          },
        },
        { $sort: { _id: 1 } },
      ]),
    ]);
    const productByCat = new Map(productGroups.map((g) => [g._id, g.n]));
    const categories = reviewGroups
      .map((g) => ({
        slug: g._id,
        label: categoryLabel(g._id),
        reviews: g.n,
        products: productByCat.get(g._id) || 0,
      }))
      .sort((a, b) => b.reviews - a.reviews);
    res.json({ categories, years: yearGroups.map((g) => String(g._id)) });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.get("/api/summary", async (req, res) => {
  try {
    const match = buildReviewMatch(req.query);
    const [rows, distinct] = await Promise.all([
      aggregate(REVIEWS_COLLECTION, [
        { $match: match },
        {
          $group: {
            _id: null,
            totalReviews: { $sum: 1 },
            withText: { $sum: { $cond: ["$hasText", 1, 0] } },
            classified: {
              $sum: {
                $cond: [
                  { $in: ["$sentimentLabel", ["positif", "negatif", "campuran"]] },
                  1,
                  0,
                ],
              },
            },
            positive: {
              $sum: { $cond: [{ $eq: ["$sentimentLabel", "positif"] }, 1, 0] },
            },
            negativeText: {
              $sum: { $cond: [{ $eq: ["$sentimentLabel", "negatif"] }, 1, 0] },
            },
            lowRating: {
              $sum: { $cond: [{ $lte: ["$rating", 2] }, 1, 0] },
            },
            ratingSum: { $sum: "$rating" },
            sentimentScoreSum: {
              $sum: {
                $cond: [
                  { $in: ["$sentimentLabel", ["positif", "negatif", "campuran"]] },
                  "$sentimentScore",
                  0,
                ],
              },
            },
            responded: {
              $sum: { $cond: ["$hasSellerResponse", 1, 0] },
            },
          },
        },
      ]),
      aggregate(REVIEWS_COLLECTION, [
        { $match: match },
        { $group: { _id: "$productId" } },
        { $group: { _id: null, n: { $sum: 1 } } },
      ]),
    ]);
    const base = rows[0] || {
      totalReviews: 0, withText: 0, classified: 0, positive: 0, negativeText: 0,
      lowRating: 0, ratingSum: 0, sentimentScoreSum: 0, responded: 0,
    };
    const avg = (sum, n) => (n > 0 ? round2(sum / n) : 0);
    res.json({
      totalReviews: base.totalReviews,
      reviewsWithText: base.withText,
      sentimentClassified: base.classified || 0,
      distinctProducts: distinct[0]?.n || 0,
      avgRating: avg(base.ratingSum, base.totalReviews),
      positiveShare: base.classified > 0 ? round2((base.positive / base.classified) * 100) : 0,
      negativeTextShare: base.classified > 0 ? round2((base.negativeText / base.classified) * 100) : 0,
      avgSentimentScore: avg(base.sentimentScoreSum, base.classified),
      lowRatingReviews: base.lowRating,
      lowRatingShare: base.totalReviews > 0 ? round2((base.lowRating / base.totalReviews) * 100) : 0,
      sellerResponseRate: base.totalReviews > 0 ? round2((base.responded / base.totalReviews) * 100) : 0,
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.get("/api/by-category", async (req, res) => {
  try {
    const match = buildReviewMatch(req.query);
    const rows = await aggregate(REVIEWS_COLLECTION, [
      { $match: match },
      {
        $group: {
          _id: "$category",
          reviewCount: { $sum: 1 },
          // withText di sini berarti terklasifikasi sentimen (ada hit
          // leksikon), menjadi denominator persentase positif.
          withText: {
            $sum: {
              $cond: [
                { $in: ["$sentimentLabel", ["positif", "negatif", "campuran"]] },
                1,
                0,
              ],
            },
          },
          positive: {
            $sum: { $cond: [{ $eq: ["$sentimentLabel", "positif"] }, 1, 0] },
          },
          lowRating: { $sum: { $cond: [{ $lte: ["$rating", 2] }, 1, 0] } },
          ratingSum: { $sum: "$rating" },
          sentimentScoreSum: {
            $sum: {
              $cond: [
                { $in: ["$sentimentLabel", ["positif", "negatif", "campuran"]] },
                "$sentimentScore",
                0,
              ],
            },
          },
        },
      },
      { $sort: { reviewCount: -1, _id: 1 } },
    ]);
    res.json(
      rows.map((r) => ({
        category: r._id,
        label: categoryLabel(r._id),
        reviewCount: r.reviewCount,
        avgRating: r.reviewCount > 0 ? round2(r.ratingSum / r.reviewCount) : 0,
        avgSentimentScore:
          r.withText > 0 ? round2(r.sentimentScoreSum / r.withText) : 0,
        positiveShare: r.withText > 0 ? round2((r.positive / r.withText) * 100) : 0,
        lowRatingShare: r.reviewCount > 0 ? round2((r.lowRating / r.reviewCount) * 100) : 0,
      })),
    );
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.get("/api/trend", async (req, res) => {
  try {
    const granularity = req.query.granularity === "year" ? "year" : "month";
    const format = granularity === "year" ? "%Y" : "%Y-%m";
    const match = buildReviewMatch(req.query);
    match.reviewDate = match.reviewDate || { $ne: null };
    const rows = await aggregate(REVIEWS_COLLECTION, [
      { $match: match },
      {
        $group: {
          _id: {
            $dateToString: { format, date: "$reviewDate", timezone: "Asia/Jakarta" },
          },
          reviewCount: { $sum: 1 },
          lowRating: { $sum: { $cond: [{ $lte: ["$rating", 2] }, 1, 0] } },
          ratingSum: { $sum: "$rating" },
        },
      },
      { $sort: { _id: 1 } },
      {
        $project: {
          _id: 0,
          period: "$_id",
          reviewCount: 1,
          lowRating: 1,
          avgRating: { $round: [{ $divide: ["$ratingSum", "$reviewCount"] }, 2] },
          lowRatingShare: {
            $round: [
              { $multiply: [{ $divide: ["$lowRating", "$reviewCount"] }, 100] },
              2,
            ],
          },
        },
      },
    ]);
    res.json({ granularity, points: rows });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.get("/api/top-products", async (req, res) => {
  try {
    const limitRaw = Number.parseInt(String(req.query.limit || "10"), 10);
    const limit = Number.isFinite(limitRaw)
      ? Math.min(Math.max(limitRaw, 1), 50)
      : 10;
    const match = buildReviewMatch(req.query);
    const rows = await aggregate(REVIEWS_COLLECTION, [
      { $match: match },
      productGroupStage(),
      productComputedStage(),
      { $sort: { reviewCount: -1, _id: 1 } },
      { $limit: limit },
    ]);
    res.json(rows.map(mapProductRow));
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.get("/api/products", async (req, res) => {
  try {
    const { fields, params } = parseProductListParams(req.query);
    if (Object.keys(fields).length > 0) {
      return res.status(400).json({ error: "Parameter tidak valid", fields });
    }
    const match = buildReviewMatch(params);
    const stages = [
      { $match: match },
      productGroupStage(),
      productComputedStage(),
    ];
    if (params.q) {
      stages.push({ $match: { productName: { $regex: params.q, $options: "i" } } });
    }
    stages.push(
      { $sort: PRODUCT_SORTS[params.sort] },
      {
        $facet: {
          rows: [
            { $skip: (params.page - 1) * params.pageSize },
            { $limit: params.pageSize },
          ],
          totalCount: [{ $count: "n" }],
        },
      },
    );
    const [facet] = await aggregate(REVIEWS_COLLECTION, stages);
    const total = facet.totalCount[0]?.n || 0;
    return res.json({
      data: facet.rows.map(mapProductRow),
      total,
      page: params.page,
      pageSize: params.pageSize,
      totalPages: total > 0 ? Math.ceil(total / params.pageSize) : 0,
    });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

app.get("/api/products/:productId/detail", async (req, res) => {
  try {
    const productId = Number(req.params.productId);
    if (!Number.isInteger(productId) || productId <= 0) {
      return res.status(400).json({ error: "productId tidak valid" });
    }
    const sentiment = String(req.query.sentiment || "");
    const ratingFilter = String(req.query.rating || "");
    const page = Math.max(1, Number.parseInt(String(req.query.page || "1"), 10) || 1);
    const pageSize = 10;

    const db = await getDb();
    const product = await db.collection(PRODUCTS_COLLECTION).findOne(
      { productId },
      { projection: { _id: 0 } },
    );
    if (!product) {
      return res.status(404).json({ error: "Produk tidak ditemukan" });
    }

    const [stats] = await db
      .collection(REVIEWS_COLLECTION)
      .aggregate([
        { $match: { productId } },
        {
          $group: {
            _id: null,
            totalReviews: { $sum: 1 },
            avgRating: { $avg: "$rating" },
            withText: { $sum: { $cond: ["$hasText", 1, 0] } },
            positif: { $sum: { $cond: [{ $eq: ["$sentimentLabel", "positif"] }, 1, 0] } },
            negatif: { $sum: { $cond: [{ $eq: ["$sentimentLabel", "negatif"] }, 1, 0] } },
            campuran: { $sum: { $cond: [{ $eq: ["$sentimentLabel", "campuran"] }, 1, 0] } },
            lowRating: { $sum: { $cond: [{ $lte: ["$rating", 2] }, 1, 0] } },
            sellerReplies: { $sum: { $cond: ["$hasSellerResponse", 1, 0] } },
          },
        },
      ])
      .toArray();

    const reviewMatch = { productId };
    if (["positif", "negatif", "campuran", "tanpa-hit"].includes(sentiment)) {
      reviewMatch.sentimentLabel = sentiment;
    }
    if (ratingFilter === "low") {
      reviewMatch.rating = { $lte: 2 };
    } else if (ratingFilter === "high") {
      reviewMatch.rating = { $gte: 4 };
    }

    const [totalFiltered, reviews] = await Promise.all([
      db.collection(REVIEWS_COLLECTION).countDocuments(reviewMatch),
      db
        .collection(REVIEWS_COLLECTION)
        .find(reviewMatch, {
          projection: {
            _id: 0,
            reviewId: 1,
            variantName: 1,
            message: 1,
            hasText: 1,
            rating: 1,
            reviewDate: 1,
            hasSellerResponse: 1,
            badReasons: 1,
            sentimentLabel: 1,
            sentimentScore: 1,
          },
        })
        .sort({ reviewDate: -1 })
        .skip((page - 1) * pageSize)
        .limit(pageSize)
        .toArray(),
    ]);

    return res.json({
      product: {
        ...product,
        categoryLabel: CATEGORY_LABELS[product.category] || product.category || "-",
      },
      stats: stats || {
        totalReviews: 0,
        avgRating: 0,
        withText: 0,
        positif: 0,
        negatif: 0,
        campuran: 0,
        lowRating: 0,
        sellerReplies: 0,
      },
      reviews,
      totalFiltered,
      page,
      pageSize,
      totalPages: totalFiltered > 0 ? Math.ceil(totalFiltered / pageSize) : 0,
    });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

app.get("/api/products/export.csv", async (req, res) => {
  try {
    const { fields, params } = parseProductListParams(req.query);
    if (Object.keys(fields).length > 0) {
      return res.status(400).json({ error: "Parameter tidak valid", fields });
    }
    const match = buildReviewMatch(params);
    const stages = [
      { $match: match },
      productGroupStage(),
      productComputedStage(),
    ];
    if (params.q) {
      stages.push({ $match: { productName: { $regex: params.q, $options: "i" } } });
    }
    stages.push(
      { $sort: PRODUCT_SORTS[params.sort] },
      { $skip: (params.page - 1) * params.pageSize },
      { $limit: params.pageSize },
    );
    const rows = await aggregate(REVIEWS_COLLECTION, stages);
    const header = [
      "productId",
      "productName",
      "category",
      "label",
      "priceIdr",
      "reviewCount",
      "avgRating",
      "positiveShare",
      "lowRatingShare",
    ];
    const lines = rows.map((r) => {
      const row = mapProductRow(r);
      return header.map((h) => csvCell(row[h])).join(",");
    });
    const body = [header.join(","), ...lines].join("\n") + "\n";
    res.setHeader("Content-Type", "text/csv; charset=utf-8");
    res.setHeader(
      "Content-Disposition",
      `attachment; filename="products-page-${params.page}.csv"`,
    );
    return res.status(200).send(body);
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

const SAVED_FILTER_SORTS = {
  createdAt_desc: { createdAt: -1, _id: 1 },
  name_asc: { nameLower: 1, _id: 1 },
};

app.get("/api/saved-filters", async (req, res) => {
  try {
    const { fields, params } = parseUserListParams(req.query, {
      sorts: SAVED_FILTER_SORTS,
      defaultSort: "createdAt_desc",
      qMax: 60,
    });
    if (Object.keys(fields).length > 0) return sendValidation(res, fields);
    await getUserDb();
    const match = { ownerId: OWNER_ID };
    if (params.q) match.name = { $regex: params.q, $options: "i" };
    const [facet] = await aggregate(SAVED_FILTERS_COLLECTION, [
      { $match: match },
      { $sort: SAVED_FILTER_SORTS[params.sort] },
      {
        $facet: {
          rows: [
            { $skip: (params.page - 1) * params.pageSize },
            { $limit: params.pageSize },
          ],
          totalCount: [{ $count: "n" }],
        },
      },
    ]);
    const total = facet.totalCount[0]?.n || 0;
    return res.json({
      data: facet.rows,
      total,
      page: params.page,
      pageSize: params.pageSize,
      totalPages: total > 0 ? Math.ceil(total / params.pageSize) : 0,
    });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

app.post("/api/saved-filters", async (req, res) => {
  try {
    const { fields, value } = parseSavedFilterBody(req.body || {});
    if (Object.keys(fields).length > 0) return sendValidation(res, fields);
    const db = await getUserDb();
    const now = new Date();
    const doc = {
      ownerId: OWNER_ID,
      name: value.name,
      nameLower: value.name.toLowerCase(),
      filters: {
        category: "",
        year: "",
        granularity: "month",
        sort: "",
        ...(value.filtersPatch || {}),
      },
      createdAt: now,
      updatedAt: now,
    };
    const inserted = await db.collection(SAVED_FILTERS_COLLECTION).insertOne(doc);
    doc._id = inserted.insertedId;
    return res.status(201).json(doc);
  } catch (err) {
    if (isDuplicateKey(err)) return sendDuplicate(res, "Nama preset sudah dipakai pemilik ini");
    return res.status(500).json({ error: err.message });
  }
});

app.get("/api/saved-filters/:id", async (req, res) => {
  try {
    const oid = parseObjectId(req, res);
    if (!oid) return undefined;
    const db = await getUserDb();
    const doc = await db.collection(SAVED_FILTERS_COLLECTION).findOne({ _id: oid, ownerId: OWNER_ID });
    if (!doc) return res.status(404).json({ error: "Preset tidak ditemukan", fields: {} });
    return res.json(doc);
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

app.patch("/api/saved-filters/:id", async (req, res) => {
  try {
    const oid = parseObjectId(req, res);
    if (!oid) return undefined;
    const { fields, value } = parseSavedFilterBody(req.body || {}, { partial: true });
    if (Object.keys(fields).length > 0) return sendValidation(res, fields);
    const db = await getUserDb();
    const existing = await db.collection(SAVED_FILTERS_COLLECTION).findOne({ _id: oid, ownerId: OWNER_ID });
    if (!existing) return res.status(404).json({ error: "Preset tidak ditemukan", fields: {} });
    const set = { updatedAt: new Date() };
    if (value.name !== undefined) {
      set.name = value.name;
      set.nameLower = value.name.toLowerCase();
    }
    if (value.filtersPatch) {
      set.filters = { ...existing.filters, ...value.filtersPatch };
    }
    const updated = await db.collection(SAVED_FILTERS_COLLECTION).findOneAndUpdate(
      { _id: oid, ownerId: OWNER_ID },
      { $set: set },
      { returnDocument: "after" },
    );
    if (!updated) return res.status(404).json({ error: "Preset tidak ditemukan", fields: {} });
    return res.json(updated);
  } catch (err) {
    if (isDuplicateKey(err)) return sendDuplicate(res, "Nama preset sudah dipakai pemilik ini");
    return res.status(500).json({ error: err.message });
  }
});

app.delete("/api/saved-filters/:id", async (req, res) => {
  try {
    const oid = parseObjectId(req, res);
    if (!oid) return undefined;
    const db = await getUserDb();
    const result = await db.collection(SAVED_FILTERS_COLLECTION).deleteOne({ _id: oid, ownerId: OWNER_ID });
    if (result.deletedCount === 0) return res.status(404).json({ error: "Preset tidak ditemukan", fields: {} });
    return res.status(204).end();
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

const ANNOTATION_SORTS = {
  updatedAt_desc: { updatedAt: -1, _id: 1 },
  createdAt_desc: { createdAt: -1, _id: 1 },
  status_asc: { status: 1, _id: 1 },
};

function annotationMatch(params) {
  const match = { ownerId: OWNER_ID };
  if (params.targetType) match.targetType = params.targetType;
  if (params.status) match.status = params.status;
  if (params.isWatched !== undefined) match.isWatched = params.isWatched;
  if (params.targetKeys) match.targetKey = { $in: params.targetKeys };
  if (params.q) match.note = { $regex: params.q, $options: "i" };
  return match;
}

app.get("/api/annotations", async (req, res) => {
  try {
    const { fields, params } = parseUserListParams(req.query, {
      sorts: ANNOTATION_SORTS,
      defaultSort: "updatedAt_desc",
      qMax: 200,
      allowIsWatched: true,
      allowTarget: true,
    });
    if (Object.keys(fields).length > 0) return sendValidation(res, fields);
    await getUserDb();
    const [facet] = await aggregate(ANNOTATIONS_COLLECTION, [
      { $match: annotationMatch(params) },
      { $sort: ANNOTATION_SORTS[params.sort] },
      {
        $facet: {
          rows: [
            { $skip: (params.page - 1) * params.pageSize },
            { $limit: params.pageSize },
          ],
          totalCount: [{ $count: "n" }],
        },
      },
    ]);
    const total = facet.totalCount[0]?.n || 0;
    return res.json({
      data: facet.rows,
      total,
      page: params.page,
      pageSize: params.pageSize,
      totalPages: total > 0 ? Math.ceil(total / params.pageSize) : 0,
    });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

app.get("/api/annotations/export.csv", async (req, res) => {
  try {
    const { fields, params } = parseUserListParams(req.query, {
      sorts: ANNOTATION_SORTS,
      defaultSort: "updatedAt_desc",
      qMax: 200,
      allowIsWatched: true,
      allowTarget: true,
    });
    if (Object.keys(fields).length > 0) return sendValidation(res, fields);
    const db = await getUserDb();
    const rows = await aggregate(ANNOTATIONS_COLLECTION, [
      { $match: annotationMatch(params) },
      { $sort: ANNOTATION_SORTS[params.sort] },
      { $skip: (params.page - 1) * params.pageSize },
      { $limit: params.pageSize },
    ]);
    const productIds = [...new Set(rows.filter((r) => r.targetType === "product").map((r) => r.targetKey))];
    const products = productIds.length
      ? await db.collection(PRODUCTS_COLLECTION).find({ productId: { $in: productIds } }, { projection: { productId: 1, name: 1 } }).toArray()
      : [];
    const nameByProduct = new Map(products.map((p) => [p.productId, p.name]));
    const header = ["targetType", "targetKey", "label", "status", "isWatched", "note", "createdAt", "updatedAt"];
    const lines = rows.map((r) => {
      const label =
        r.targetType === "product"
          ? nameByProduct.get(r.targetKey) || ""
          : categoryLabel(r.targetKey);
      const values = [
        r.targetType,
        r.targetKey,
        label,
        r.status,
        r.isWatched,
        r.note || "",
        r.createdAt instanceof Date ? r.createdAt.toISOString() : r.createdAt,
        r.updatedAt instanceof Date ? r.updatedAt.toISOString() : r.updatedAt,
      ];
      return values.map(csvCell).join(",");
    });
    res.setHeader("Content-Type", "text/csv; charset=utf-8");
    res.setHeader("Content-Disposition", `attachment; filename="annotations-page-${params.page}.csv"`);
    return res.status(200).send([header.join(","), ...lines].join("\n") + "\n");
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

app.post("/api/annotations", async (req, res) => {
  try {
    const { fields, value } = parseAnnotationBody(req.body || {});
    if (Object.keys(fields).length > 0) return sendValidation(res, fields);
    const db = await getUserDb();
    if (value.targetType === "product") {
      const found = await db.collection(PRODUCTS_COLLECTION).findOne(
        { productId: value.targetKey },
        { projection: { _id: 1 } },
      );
      if (!found) {
        return res.status(422).json({ error: "Target tidak ditemukan di dataset terverifikasi", fields: { targetKey: "tidak ditemukan" } });
      }
    } else {
      const foundCategory = await db.collection(PRODUCTS_COLLECTION).findOne(
        { category: value.targetKey },
        { projection: { _id: 1 } },
      );
      if (!foundCategory) {
        return res.status(422).json({ error: "Target tidak ditemukan di dataset terverifikasi", fields: { targetKey: "tidak ditemukan" } });
      }
    }
    const now = new Date();
    const doc = { ownerId: OWNER_ID, ...value, createdAt: now, updatedAt: now };
    const inserted = await db.collection(ANNOTATIONS_COLLECTION).insertOne(doc);
    doc._id = inserted.insertedId;
    return res.status(201).json(doc);
  } catch (err) {
    if (isDuplicateKey(err)) return sendDuplicate(res, "Target ini sudah punya anotasi, gunakan ubah");
    return res.status(500).json({ error: err.message });
  }
});

app.get("/api/annotations/:id", async (req, res) => {
  try {
    const oid = parseObjectId(req, res);
    if (!oid) return undefined;
    const db = await getUserDb();
    const doc = await db.collection(ANNOTATIONS_COLLECTION).findOne({ _id: oid, ownerId: OWNER_ID });
    if (!doc) return res.status(404).json({ error: "Anotasi tidak ditemukan", fields: {} });
    return res.json(doc);
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

app.patch("/api/annotations/:id", async (req, res) => {
  try {
    const oid = parseObjectId(req, res);
    if (!oid) return undefined;
    const { fields, value } = parseAnnotationBody(req.body || {}, { partial: true });
    if (Object.keys(fields).length > 0) return sendValidation(res, fields);
    const db = await getUserDb();
    const updated = await db.collection(ANNOTATIONS_COLLECTION).findOneAndUpdate(
      { _id: oid, ownerId: OWNER_ID },
      { $set: { ...value, updatedAt: new Date() } },
      { returnDocument: "after" },
    );
    if (!updated) return res.status(404).json({ error: "Anotasi tidak ditemukan", fields: {} });
    return res.json(updated);
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

app.delete("/api/annotations/:id", async (req, res) => {
  try {
    const oid = parseObjectId(req, res);
    if (!oid) return undefined;
    const db = await getUserDb();
    const result = await db.collection(ANNOTATIONS_COLLECTION).deleteOne({ _id: oid, ownerId: OWNER_ID });
    if (result.deletedCount === 0) return res.status(404).json({ error: "Anotasi tidak ditemukan", fields: {} });
    return res.status(204).end();
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

app.get("/api/bad-reasons", async (req, res) => {
  try {
    const match = buildReviewMatch(req.query);
    match.rating = { $lte: 2 };
    const [rows, totals] = await Promise.all([
      aggregate(REVIEWS_COLLECTION, [
        { $match: match },
        { $unwind: "$badReasons" },
        { $group: { _id: "$badReasons", n: { $sum: 1 } } },
        { $sort: { n: -1, _id: 1 } },
        { $limit: 10 },
      ]),
      aggregate(REVIEWS_COLLECTION, [
        { $match: match },
        { $group: { _id: null, n: { $sum: 1 } } },
      ]),
    ]);
    const totalLow = totals[0]?.n || 0;
    res.json({
      totalLowRating: totalLow,
      reasons: rows.map((r) => ({
        reason: r._id,
        count: r.n,
        share: totalLow > 0 ? round2((r.n / totalLow) * 100) : 0,
      })),
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

const server = app.listen(PORT, () => {
  console.log(`Dashboard berjalan di http://localhost:${PORT}`);
});

async function shutdown() {
  server.close(async () => {
    try {
      await closeDb();
    } finally {
      process.exit(0);
    }
  });
}
process.once("SIGINT", shutdown);
process.once("SIGTERM", shutdown);
