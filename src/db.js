import { MongoClient } from "mongodb";

try {
  process.loadEnvFile();
} catch {
  // Tanpa berkas .env, nilai bawaan di bawah yang dipakai.
}

const uri =
  process.env.MONGODB_URI || "mongodb://127.0.0.1:27017/tokopedia_review";

export const DATABASE_NAME = "tokopedia_review";
export const PRODUCTS_COLLECTION = "products";
export const REVIEWS_COLLECTION = "reviews";
export const SAVED_FILTERS_COLLECTION = "saved_filters";
export const ANNOTATIONS_COLLECTION = "annotations";

// Wilayah tulis hanya boleh memakai allowlist ini. Importer tidak pernah
// menyentuh koleksi pengguna karena hanya mengosongkan products dan reviews.
export const USER_COLLECTIONS = new Set([
  SAVED_FILTERS_COLLECTION,
  ANNOTATIONS_COLLECTION,
]);

// Dashboard belum memiliki autentikasi. Nilai pemilik tunggal diturunkan
// server dari environment dan tidak pernah diterima dari client.
export const OWNER_ID = process.env.DASHBOARD_OWNER_ID || "dashboard-owner";

export async function ensureUserIndexes(db) {
  await db.collection(SAVED_FILTERS_COLLECTION).createIndex(
    { ownerId: 1, nameLower: 1 },
    { unique: true, name: "owner_nameLower_unique" },
  );
  await db.collection(SAVED_FILTERS_COLLECTION).createIndex(
    { ownerId: 1, createdAt: -1 },
    { name: "owner_createdAt_desc" },
  );
  await db.collection(ANNOTATIONS_COLLECTION).createIndex(
    { ownerId: 1, targetType: 1, targetKey: 1 },
    { unique: true, name: "owner_target_unique" },
  );
  await db.collection(ANNOTATIONS_COLLECTION).createIndex(
    { ownerId: 1, isWatched: 1, updatedAt: -1 },
    { name: "owner_watched_updatedAt" },
  );
  await db.collection(ANNOTATIONS_COLLECTION).createIndex(
    { ownerId: 1, status: 1 },
    { name: "owner_status" },
  );
}

let client = null;

export async function getDb() {
  if (!client) {
    client = new MongoClient(uri);
    await client.connect();
  }
  return client.db(DATABASE_NAME);
}

export async function closeDb() {
  if (client) {
    await client.close();
    client = null;
  }
}
