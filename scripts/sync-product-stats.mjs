// Sinkronkan statistik ringkasan produk (reviewCount, avgRating,
// positiveShare, lowRatingShare) dari koleksi reviews ke products.
// Jalankan sekali setelah deploy fitur CRUD/import atau kapan pun statistik
// produk perlu dibangun ulang.
//
// Pakai: node scripts/sync-product-stats.mjs

import { getDb, closeDb } from "../src/db.js";
import { syncAllProductStats } from "../src/product-stats.js";

const db = await getDb();
const result = await syncAllProductStats(db);
console.log(
  `Sinkronisasi statistik produk selesai: ${result.products} produk, ${result.withReviews} produk berulasan.`,
);
await closeDb();
