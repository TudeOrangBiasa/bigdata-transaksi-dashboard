// Importer dataset review Tokopedia dari berkas JSON array produk.
//
// Berkas sumber berisi 5.553 objek produk dan tiap produk membawa
// daftar review di dalam field "reviews". Sebagian objek produk
// berduplikat persis di sumber (product_id yang sama muncul lebih
// dari sekali dengan daftar review yang sama), jadi importer
// menggabungkan produk menurut product_id dan membuang review
// berduplikat menurut review_id. Review unik hasil dedupe adalah
// 1.228.798 dari 1.346.623 entri review di berkas sumber.
//
// Importer membaca berkas secara streaming (stream-json), lalu
// meledakkan (explode) setiap review unik menjadi satu dokumen di
// koleksi "reviews" dan menyimpan produk gabungan di koleksi
// "products". Seluruh array 663 MB tidak pernah dimuat sekaligus
// ke memori.
//
// Mode demo bersifat idempotent: kedua koleksi target dikosongkan
// dulu, lalu diisi ulang dari sumber yang sama, hasil akhirnya
// selalu sama.
//
// Pakai:
//   npm run import            (penuh, semua produk dan review unik)
//   npm run import:sample     (20 produk pertama, untuk uji cepat)
//   node src/import.js --file <path.json> --limit <n produk>

import { createReadStream } from "node:fs";
import streamArrayPkg from "stream-json/streamers/stream-array.js";

const streamArray = streamArrayPkg.streamArray || streamArrayPkg;
import {
  getDb,
  closeDb,
  DATABASE_NAME,
  PRODUCTS_COLLECTION,
  REVIEWS_COLLECTION,
} from "./db.js";
import { analyzeSentiment } from "./sentiment.js";

// Berkas sumber tidak ikut repo (ukuran 663 MB). Taruh di
// data/tokopedia_products_with_review.json atau arahkan lewat
// env DATASET_FILE / --file.
const DEFAULT_FILE =
  process.env.DATASET_FILE || "data/tokopedia_products_with_review.json";

function parseArgs(argv) {
  const out = { file: DEFAULT_FILE, limit: 0 };
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === "--file" && argv[i + 1]) out.file = argv[++i];
    else if (argv[i] === "--limit" && argv[i + 1]) out.limit = Number(argv[++i]);
  }
  if (!Number.isInteger(out.limit) || out.limit < 0) out.limit = 0;
  return out;
}

// Harga di sumber berbentuk string digit ("108500") atau "None".
// Format selain digit murni dicatat sebagai anomali, bukan dibiarkan
// berubah diam-diam: nilainya tetap diparsing dari digit yang ada
// agar dapat diaudit lewat counter.
function parsePriceIdr(value, stats) {
  if (value == null) return null;
  const text = String(value).trim();
  if (text === "" || text.toLowerCase() === "none") return null;
  if (!/^\d+$/.test(text)) stats.invalidPrice++;
  const n = Number(text.replace(/[^0-9]/g, ""));
  return Number.isFinite(n) && n > 0 ? n : null;
}

function parseCount(value) {
  if (value == null) return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}

// bad_rating_reason berbentuk "Kendala: Alasan A, Alasan B" atau "".
function parseBadReasons(text) {
  const cleaned = String(text || "").replace(/^Kendala:\s*/i, "").trim();
  if (!cleaned) return [];
  return cleaned
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
}

function splitCategory(raw) {
  const parts = String(raw || "").split("|").map((s) => s.trim());
  return {
    category: parts[0] || "lainnya",
    subcategory: parts[1] ? parts[1] : null,
  };
}

async function main() {
  const { file, limit } = parseArgs(process.argv.slice(2));
  const started = Date.now();
  const db = await getDb();
  const productsCol = db.collection(PRODUCTS_COLLECTION);
  const reviewsCol = db.collection(REVIEWS_COLLECTION);

  await productsCol.drop().catch(() => {});
  await reviewsCol.drop().catch(() => {});
  console.log(`Koleksi ${DATABASE_NAME}.${PRODUCTS_COLLECTION} dan ${DATABASE_NAME}.${REVIEWS_COLLECTION} dikosongkan.`);
  console.log(`Sumber: ${file}`);

  const parser = createReadStream(file).pipe(
    streamArray.withParserAsStream(),
  );

  const productById = new Map();
  const seenReviewIds = new Set();
  const stats = { invalidPrice: 0 };
  let reviews = [];
  let sourceObjects = 0;
  let sourceReviewEntries = 0;
  let reviewCount = 0;
  let duplicateReviewsSkipped = 0;
  let reviewWithText = 0;

  async function flushReviews() {
    if (reviews.length === 0) return;
    await reviewsCol.insertMany(reviews, { ordered: false });
    reviews = [];
  }

  for await (const chunk of parser) {
    const p = chunk.value;
    sourceObjects++;
    const { category, subcategory } = splitCategory(p.category);
    const priceIdr = parsePriceIdr(p.price, stats);
    const productReviews = Array.isArray(p.reviews) ? p.reviews : [];
    sourceReviewEntries += productReviews.length;

    const productId = Number(p.product_id);
    if (!productById.has(productId)) {
      productById.set(productId, {
        productId,
        name: String(p.name || ""),
        category,
        subcategory,
        priceIdr,
        // discounted_price di sumber adalah harga coret sebelum diskon
        // (terverifikasi nilainya selalu lebih besar dari price bila ada).
        stickerPriceIdr: parsePriceIdr(p.discounted_price, stats),
        soldCount: parseCount(p.count_sold),
        stock: parseCount(p.stock),
        preorder: Boolean(p.preorder),
        goldMerchant: Boolean(p.gold_merchant),
        isOfficial: Boolean(p.is_official),
        isTopAds: Boolean(p.is_topads),
        ratingAverage: parseCount(p.rating_average),
        shopId: parseCount(p.shop_id),
        shopLocation: p.shop_location ? String(p.shop_location) : null,
        warehouseId: parseCount(p.warehouse_id),
        productUrl: p.product_url ? String(p.product_url) : null,
        reviewCount: 0,
        avgRating: 0,
        positiveShare: 0,
        lowRatingShare: 0,
      });
    }
    const productDoc = productById.get(productId);

    for (const rev of productReviews) {
      const reviewId =
        rev.review_id != null ? String(rev.review_id) : null;
      if (reviewId !== null) {
        // review_id sumber numerik; kunci numerik jauh lebih hemat
        // memori daripada 1,2 juta string di dalam Set.
        const dedupeKey = /^\d+$/.test(reviewId) ? Number(reviewId) : reviewId;
        if (seenReviewIds.has(dedupeKey)) {
          duplicateReviewsSkipped++;
          continue;
        }
        seenReviewIds.add(dedupeKey);
      }
      const message = String(rev.message || "").trim();
      const sentiment = analyzeSentiment(message);
      const epoch = Number(rev.review_time);
      reviews.push({
        reviewId,
        productId,
        productName: productDoc.name,
        category,
        subcategory,
        shopId: productDoc.shopId,
        variantName: rev.variant_name ? String(rev.variant_name).trim() || null : null,
        message: message || null,
        hasText: message.length > 0,
        rating: parseCount(rev.review_rating),
        reviewDate:
          Number.isFinite(epoch) && epoch > 0 ? new Date(epoch * 1000) : null,
        reviewLike: parseCount(rev.review_like) || 0,
        hasSellerResponse: Boolean(String(rev.review_response || "").trim()),
        badReasons:
          Number(rev.review_rating) <= 2
            ? parseBadReasons(rev.bad_rating_reason)
            : [],
        sentimentScore: sentiment.score,
        sentimentLabel: sentiment.label,
        posHits: sentiment.posHits,
        negHits: sentiment.negHits,
        priceIdr,
      });
      reviewCount++;
      productDoc.reviewCount++;
      productDoc._ratingSum = (productDoc._ratingSum || 0) + (Number(rev.review_rating) || 0);
      const isClassified = ["positif", "negatif", "campuran"].includes(sentiment.label);
      productDoc._withText = (productDoc._withText || 0) + (isClassified ? 1 : 0);
      productDoc._positive = (productDoc._positive || 0) + (sentiment.label === "positif" ? 1 : 0);
      productDoc._lowRating = (productDoc._lowRating || 0) + (Number(rev.review_rating) <= 2 ? 1 : 0);
      if (message) reviewWithText++;
      if (reviews.length >= 2000) await flushReviews();
    }

    if (sourceObjects % 500 === 0) {
      console.log(`... ${sourceObjects} objek produk sumber, ${reviewCount} review unik masuk`);
    }
    if (limit > 0 && sourceObjects >= limit) break;
  }
  await flushReviews();

  const mergedProducts = [...productById.values()].map((doc) => {
    const {
      _ratingSum = 0,
      _withText = 0,
      _positive = 0,
      _lowRating = 0,
      ...rest
    } = doc;
    const round2 = (n) => Math.round(n * 100) / 100;
    return {
      ...rest,
      avgRating: rest.reviewCount ? round2((_ratingSum || 0) / rest.reviewCount) : 0,
      positiveShare: _withText ? round2((_positive / _withText) * 100) : 0,
      lowRatingShare: rest.reviewCount ? round2((_lowRating / rest.reviewCount) * 100) : 0,
    };
  });
  for (let i = 0; i < mergedProducts.length; i += 500) {
    await productsCol.insertMany(mergedProducts.slice(i, i + 500), {
      ordered: false,
    });
  }

  await reviewsCol.createIndex({ category: 1, reviewDate: 1 });
  await reviewsCol.createIndex({ productId: 1 });
  await reviewsCol.createIndex({ sentimentLabel: 1 });
  await reviewsCol.createIndex({ rating: 1 });
  await reviewsCol.createIndex({ badReasons: 1 });
  await productsCol.createIndex({ category: 1 });
  await productsCol.createIndex({ productId: 1 });

  const totalProducts = await productsCol.countDocuments();
  const totalReviews = await reviewsCol.countDocuments();
  const seconds = ((Date.now() - started) / 1000).toFixed(1);
  console.log(`Selesai dalam ${seconds} detik.`);
  console.log(`Objek produk sumber: ${sourceObjects}, produk unik: ${totalProducts}`);
  console.log(`Entri review sumber: ${sourceReviewEntries}, review unik dimasukkan: ${totalReviews} (dengan teks: ${reviewWithText}, duplikat dibuang: ${duplicateReviewsSkipped})`);
  console.log(`Harga tidak berformat digit murni: ${stats.invalidPrice}`);
  await closeDb();
}

main().catch(async (err) => {
  console.error("Import gagal:", err.message);
  await closeDb().catch(() => {});
  process.exit(1);
});
