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
import { fileURLToPath } from "node:url";
import path from "node:path";
import {
  getDb,
  PRODUCTS_COLLECTION,
  REVIEWS_COLLECTION,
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
app.use(express.static(distDir));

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
    if (req.query.year && /^\d{4}$/.test(String(req.query.year))) {
      // buildReviewMatch sudah memasang rentang tahun; pertahankan.
    }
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
      {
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
      },
      { $sort: { reviewCount: -1, _id: 1 } },
      { $limit: limit },
    ]);
    res.json(
      rows.map((r) => ({
        productId: r._id,
        productName: r.productName,
        category: r.category,
        label: categoryLabel(r.category),
        priceIdr: r.priceIdr,
        reviewCount: r.reviewCount,
        avgRating: r.reviewCount > 0 ? round2(r.ratingSum / r.reviewCount) : 0,
        positiveShare: r.withText > 0 ? round2((r.positive / r.withText) * 100) : 0,
        lowRatingShare: r.reviewCount > 0 ? round2((r.lowRating / r.reviewCount) * 100) : 0,
      })),
    );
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

app.listen(PORT, () => {
  console.log(`Dashboard berjalan di http://localhost:${PORT}`);
});
