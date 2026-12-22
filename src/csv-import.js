// Import CSV untuk produk dan ulasan. Mendukung dry-run untuk validasi
// sebelum menulis, lalu commit all-or-nothing bila semua baris valid.

import { parse } from "csv-parse/sync";
import { PRODUCTS_COLLECTION, REVIEWS_COLLECTION } from "./db.js";
import {
  buildReviewDocument,
  buildReviewFields,
  parseReviewDate,
} from "./review-fields.js";
import { recomputeProductStats } from "./product-stats.js";

export class CsvImportError extends Error {
  constructor(message, details = {}) {
    super(message);
    this.name = "CsvImportError";
    this.status = 400;
    this.details = details;
  }
}

const PRODUCT_ALIASES = {
  product_id: "productId",
  productid: "productId",
  id_produk: "productId",
  name: "name",
  product_name: "name",
  productname: "name",
  nama: "name",
  nama_produk: "name",
  category: "category",
  kategori: "category",
  subcategory: "subcategory",
  sub_kategori: "subcategory",
  price_idr: "priceIdr",
  priceidr: "priceIdr",
  price: "priceIdr",
  harga: "priceIdr",
  sold_count: "soldCount",
  soldcount: "soldCount",
  stock: "stock",
  stok: "stock",
  shop_location: "shopLocation",
  shoplocation: "shopLocation",
  lokasi_toko: "shopLocation",
  product_url: "productUrl",
  producturl: "productUrl",
  url_produk: "productUrl",
};

const REVIEW_ALIASES = {
  review_id: "reviewId",
  reviewid: "reviewId",
  id_review: "reviewId",
  product_id: "productId",
  productid: "productId",
  rating: "rating",
  bintang: "rating",
  message: "message",
  text: "message",
  ulasan: "message",
  review_date: "reviewDate",
  reviewdate: "reviewDate",
  date: "reviewDate",
  tanggal: "reviewDate",
  variant_name: "variantName",
  variantname: "variantName",
  varian: "variantName",
  bad_reasons: "badReasons",
  badreasons: "badReasons",
  bad_rating_reason: "badReasons",
  review_like: "reviewLike",
  reviewlike: "reviewLike",
  has_seller_response: "hasSellerResponse",
  hassellerresponse: "hasSellerResponse",
  dibalas_penjual: "hasSellerResponse",
};

function normKey(k) {
  return String(k || "")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "");
}

function mapRow(raw, aliases) {
  const out = {};
  for (const [key, value] of Object.entries(raw)) {
    const field = aliases[normKey(key)];
    if (field && out[field] === undefined) out[field] = value;
  }
  return out;
}

function parseOptionalInt(value, { min = 0, max = Number.MAX_SAFE_INTEGER } = {}) {
  if (value === undefined || value === null || String(value).trim() === "") {
    return { ok: true, value: null };
  }
  const text = String(value).trim();
  if (!/^\d+$/.test(text)) return { ok: false };
  const n = Number(text);
  if (!Number.isSafeInteger(n) || n < min || n > max) return { ok: false };
  return { ok: true, value: n };
}

function cleanText(value, max) {
  if (value === undefined || value === null) return { ok: true, value: "" };
  const text = String(value).trim();
  if (text.length > max) return { ok: false };
  return { ok: true, value: text };
}

function parseCsvRecords(text) {
  let records;
  try {
    records = parse(text, {
      columns: true,
      bom: true,
      skip_empty_lines: true,
      trim: true,
    });
  } catch (err) {
    throw new CsvImportError("CSV tidak dapat dibaca: " + err.message);
  }
  if (!Array.isArray(records) || records.length === 0) {
    throw new CsvImportError("CSV kosong atau tidak memiliki baris data");
  }
  return records;
}

function detectType(records) {
  const sample = records[0];
  const reviewShape = mapRow(sample, REVIEW_ALIASES);
  if ("reviewId" in reviewShape || "rating" in reviewShape || "message" in reviewShape) {
    return "reviews";
  }
  const productShape = mapRow(sample, PRODUCT_ALIASES);
  if ("productId" in productShape && "name" in productShape) return "products";
  throw new CsvImportError(
    "Format CSV tidak dikenali. Produk butuh kolom product_id dan name; ulasan butuh review_id, product_id, dan rating.",
  );
}

async function validateProductRows(db, records, errors) {
  const seen = new Set();
  const rows = [];
  const ids = [];
  const catRe = /^[a-z0-9_]+$/;
  records.forEach((record, index) => {
    const rowNo = index + 2;
    const row = mapRow(record, PRODUCT_ALIASES);
    const rowErrors = [];
    const pid = parseOptionalInt(row.productId, { min: 1 });
    if (!pid.ok || pid.value === null) rowErrors.push("product_id wajib bilangan bulat positif");
    else if (seen.has(pid.value)) rowErrors.push("product_id ganda di dalam CSV");
    else {
      seen.add(pid.value);
      ids.push(pid.value);
    }
    const name = cleanText(row.name, 300);
    if (!name.ok) rowErrors.push("name maksimal 300 karakter");
    else if (!name.value) rowErrors.push("name wajib diisi");
    const categoryRaw = cleanText(row.category, 80);
    const category = categoryRaw.ok && categoryRaw.value ? categoryRaw.value.toLowerCase() : "lainnya";
    if (!catRe.test(category)) rowErrors.push("category harus slug huruf kecil, angka, atau garis bawah");
    const subRaw = cleanText(row.subcategory, 120);
    if (!subRaw.ok) rowErrors.push("subcategory maksimal 120 karakter");
    const price = parseOptionalInt(row.priceIdr);
    if (!price.ok) rowErrors.push("price_idr harus bilangan bulat >= 0");
    const sold = parseOptionalInt(row.soldCount);
    if (!sold.ok) rowErrors.push("sold_count harus bilangan bulat >= 0");
    const stock = parseOptionalInt(row.stock);
    if (!stock.ok) rowErrors.push("stock harus bilangan bulat >= 0");
    const location = cleanText(row.shopLocation, 120);
    if (!location.ok) rowErrors.push("shop_location maksimal 120 karakter");
    const url = cleanText(row.productUrl, 500);
    if (!url.ok) rowErrors.push("product_url maksimal 500 karakter");
    if (rowErrors.length) {
      errors.push({ row: rowNo, message: rowErrors.join("; ") });
      return;
    }
    rows.push({
      rowNo,
      productId: pid.value,
      name: name.value,
      category,
      subcategory: subRaw.value || null,
      priceIdr: price.value,
      soldCount: sold.value,
      stock: stock.value,
      shopLocation: location.value || null,
      productUrl: url.value || null,
    });
  });
  const products = ids.length
    ? await db
        .collection(PRODUCTS_COLLECTION)
        .find(
          { productId: { $in: ids } },
          { projection: { _id: 0, productId: 1, name: 1, category: 1, subcategory: 1, priceIdr: 1 } },
        )
        .toArray()
    : [];
  return { rows, existing: new Map(products.map((p) => [p.productId, p])) };
}

async function validateReviewRows(db, records, errors) {
  const seen = new Set();
  const rows = [];
  const productIds = [];
  const reviewIds = [];
  records.forEach((record, index) => {
    const rowNo = index + 2;
    const row = mapRow(record, REVIEW_ALIASES);
    const rowErrors = [];
    const reviewId = cleanText(row.reviewId, 120);
    if (!reviewId.ok) rowErrors.push("review_id maksimal 120 karakter");
    else if (!reviewId.value) rowErrors.push("review_id wajib diisi");
    else if (seen.has(reviewId.value)) rowErrors.push("review_id ganda di dalam CSV");
    else {
      seen.add(reviewId.value);
      reviewIds.push(reviewId.value);
    }
    const pid = parseOptionalInt(row.productId, { min: 1 });
    if (!pid.ok || pid.value === null) rowErrors.push("product_id wajib bilangan bulat positif");
    else productIds.push(pid.value);
    const rating = parseOptionalInt(row.rating, { min: 1, max: 5 });
    if (!rating.ok || rating.value === null) rowErrors.push("rating wajib bilangan bulat 1 sampai 5");
    const msg = cleanText(row.message, 5000);
    if (!msg.ok) rowErrors.push("message maksimal 5000 karakter");
    const parsedDate = parseReviewDate(row.reviewDate);
    if (!parsedDate.ok) rowErrors.push("review_date tidak valid (pakai yyyy-mm-dd atau ISO)");
    const variant = cleanText(row.variantName, 200);
    if (!variant.ok) rowErrors.push("variant_name maksimal 200 karakter");
    const like = parseOptionalInt(row.reviewLike);
    if (!like.ok) rowErrors.push("review_like harus bilangan bulat >= 0");
    if (rowErrors.length) {
      errors.push({ row: rowNo, message: rowErrors.join("; ") });
      return;
    }
    rows.push({
      rowNo,
      input: {
        reviewId: reviewId.value,
        productId: pid.value,
        rating: rating.value,
        message: msg.value,
        reviewDate: parsedDate.value,
        variantName: variant.value || null,
        badReasons: row.badReasons || "",
        reviewLike: like.value || 0,
        hasSellerResponse: Boolean(row.hasSellerResponse) && ["1", "true", "ya", "yes", "y"].includes(String(row.hasSellerResponse).trim().toLowerCase()),
      },
    });
  });

  const products = productIds.length
    ? await db.collection(PRODUCTS_COLLECTION).find({ productId: { $in: [...new Set(productIds)] } }).toArray()
    : [];
  const productMap = new Map(products.map((p) => [p.productId, p]));
  const existingReviews = reviewIds.length
    ? await db
        .collection(REVIEWS_COLLECTION)
        .find({ reviewId: { $in: [...new Set(reviewIds)] } }, { projection: { _id: 0, reviewId: 1 } })
        .toArray()
    : [];
  const existingIds = new Set(existingReviews.map((r) => String(r.reviewId)));

  const valid = [];
  for (const item of rows) {
    const product = productMap.get(item.input.productId);
    const rowErrors = [];
    if (!product) rowErrors.push("product_id tidak ditemukan di koleksi products");
    if (existingIds.has(String(item.input.reviewId))) rowErrors.push("review_id sudah ada di database");
    if (rowErrors.length) {
      errors.push({ row: item.rowNo, message: rowErrors.join("; ") });
      continue;
    }
    valid.push({ ...item, product });
  }
  return { rows: valid, affectedProductIds: [...new Set(valid.map((r) => r.input.productId))] };
}

export async function importCsv(db, text, { dryRun = false } = {}) {
  const records = parseCsvRecords(text);
  const type = detectType(records);
  const errors = [];
  const resultBase = {
    dryRun,
    type,
    headers: Object.keys(records[0]),
    totalRows: records.length,
  };

  if (type === "products") {
    const { rows, existing } = await validateProductRows(db, records, errors);
    const sample = rows.slice(0, 3).map((r) => ({
      productId: r.productId,
      name: r.name,
      category: r.category,
      priceIdr: r.priceIdr,
    }));
    const validRowNos = new Set(rows.map((r) => r.rowNo));
    const validRows = records.length - errors.length;
    if (dryRun || errors.length) {
      return { ...resultBase, validRows, invalidRows: errors.length, errors: errors.slice(0, 50), sample };
    }
    let created = 0;
    let updated = 0;
    const productOps = [];
    const reviewPropagation = [];
    const now = new Date();
    for (const row of rows) {
      if (!validRowNos.has(row.rowNo)) continue;
      const prev = existing.get(row.productId);
      if (prev) {
        updated += 1;
        const set = {
          name: row.name,
          category: row.category,
          subcategory: row.subcategory,
          priceIdr: row.priceIdr,
          soldCount: row.soldCount,
          stock: row.stock,
          shopLocation: row.shopLocation,
          productUrl: row.productUrl,
          updatedAt: now,
        };
        productOps.push({ updateOne: { filter: { productId: row.productId }, update: { $set: set } } });
        if (
          prev.name !== row.name ||
          prev.category !== row.category ||
          (prev.subcategory ?? null) !== row.subcategory ||
          (prev.priceIdr ?? null) !== row.priceIdr
        ) {
          reviewPropagation.push({
            updateMany: {
              filter: { productId: row.productId },
              update: {
                $set: {
                  productName: row.name,
                  category: row.category,
                  subcategory: row.subcategory,
                  priceIdr: row.priceIdr,
                },
              },
            },
          });
        }
      } else {
        created += 1;
        productOps.push({
          insertOne: {
            document: {
              productId: row.productId,
              name: row.name,
              category: row.category,
              subcategory: row.subcategory,
              priceIdr: row.priceIdr,
              stickerPriceIdr: null,
              soldCount: row.soldCount,
              stock: row.stock,
              preorder: false,
              goldMerchant: false,
              isOfficial: false,
              isTopAds: false,
              ratingAverage: null,
              shopId: null,
              shopLocation: row.shopLocation,
              warehouseId: null,
              productUrl: row.productUrl,
              reviewCount: 0,
              avgRating: 0,
              positiveShare: 0,
              lowRatingShare: 0,
              createdAt: now,
              updatedAt: now,
            },
          },
        });
      }
    }
    if (productOps.length) await db.collection(PRODUCTS_COLLECTION).bulkWrite(productOps, { ordered: false });
    if (reviewPropagation.length) await db.collection(REVIEWS_COLLECTION).bulkWrite(reviewPropagation, { ordered: false });
    return { ...resultBase, validRows, invalidRows: 0, errors: [], sample, created, updated };
  }

  const { rows, affectedProductIds } = await validateReviewRows(db, records, errors);
  const sample = rows.slice(0, 3).map((r) => ({
    reviewId: r.input.reviewId,
    productId: r.input.productId,
    rating: r.input.rating,
    message: (r.input.message || "").slice(0, 120),
    reviewDate: r.input.reviewDate ? r.input.reviewDate.toISOString().slice(0, 10) : null,
  }));
  const validRows = records.length - errors.length;
  if (dryRun || errors.length) {
    return { ...resultBase, validRows, invalidRows: errors.length, errors: errors.slice(0, 50), sample };
  }
  const docs = rows.map((r) => {
    const fields = buildReviewFields({
      rating: r.input.rating,
      message: r.input.message,
      badReasons: r.input.badReasons,
      hasSellerResponse: r.input.hasSellerResponse,
      reviewLike: r.input.reviewLike,
    });
    return buildReviewDocument({ product: r.product, input: r.input, fields });
  });
  if (docs.length) {
    for (let i = 0; i < docs.length; i += 500) {
      await db.collection(REVIEWS_COLLECTION).insertMany(docs.slice(i, i + 500), { ordered: false });
    }
    await recomputeProductStats(db, affectedProductIds);
  }
  return { ...resultBase, validRows, invalidRows: 0, errors: [], sample, inserted: docs.length };
}
