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
