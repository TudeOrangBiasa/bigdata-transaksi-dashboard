// Ringkasan statistik per produk disimpan di koleksi products supaya daftar
// produk (termasuk produk baru tanpa ulasan) bisa dibaca cepat tanpa
// memindai seluruh koleksi reviews. Nilai dihitung ulang dari reviews setiap
// kali ulasan produk berubah lewat CRUD atau import.

import { PRODUCTS_COLLECTION, REVIEWS_COLLECTION } from "./db.js";

const round2 = (n) => Math.round(n * 100) / 100;

function statsFromGroup(g) {
  const reviewCount = g?.reviewCount || 0;
  const withText = g?.withText || 0;
  const positive = g?.positive || 0;
  const lowRating = g?.lowRating || 0;
  const ratingSum = g?.ratingSum || 0;
  return {
    reviewCount,
    avgRating: reviewCount > 0 ? round2(ratingSum / reviewCount) : 0,
    positiveShare: withText > 0 ? round2((positive / withText) * 100) : 0,
    lowRatingShare: reviewCount > 0 ? round2((lowRating / reviewCount) * 100) : 0,
  };
}

function statGroupStage() {
  return {
    $group: {
      _id: "$productId",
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
      positive: { $sum: { $cond: [{ $eq: ["$sentimentLabel", "positif"] }, 1, 0] } },
      lowRating: { $sum: { $cond: [{ $lte: ["$rating", 2] }, 1, 0] } },
      ratingSum: { $sum: "$rating" },
    },
  };
}

export async function recomputeProductStats(db, productIds) {
  const ids = [...new Set(productIds.map(Number).filter(Number.isFinite))];
  if (ids.length === 0) return ids.length;
  const rows = await db
    .collection(REVIEWS_COLLECTION)
    .aggregate([{ $match: { productId: { $in: ids } } }, statGroupStage()])
    .toArray();
  const byId = new Map(rows.map((r) => [r._id, r]));
  const ops = ids.map((productId) => ({
    updateOne: {
      filter: { productId },
      update: { $set: statsFromGroup(byId.get(productId)) },
    },
  }));
  await db.collection(PRODUCTS_COLLECTION).bulkWrite(ops, { ordered: false });
  return ids.length;
}

export async function syncAllProductStats(db) {
  const rows = await db
    .collection(REVIEWS_COLLECTION)
    .aggregate([statGroupStage()])
    .toArray();
  const byId = new Map(rows.map((r) => [r._id, r]));
  const products = await db
    .collection(PRODUCTS_COLLECTION)
    .find({}, { projection: { _id: 0, productId: 1 } })
    .toArray();
  const ops = products.map((p) => ({
    updateOne: {
      filter: { productId: p.productId },
      update: { $set: statsFromGroup(byId.get(p.productId)) },
    },
  }));
  if (ops.length) {
    await db.collection(PRODUCTS_COLLECTION).bulkWrite(ops, { ordered: false });
  }
  return { products: ops.length, withReviews: rows.length };
}
