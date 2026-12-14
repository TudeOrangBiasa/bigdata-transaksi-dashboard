import { MongoClient } from "mongodb";

try {
  process.loadEnvFile();
} catch {
  // Tanpa berkas .env, nilai bawaan di bawah yang dipakai.
}

const uri =
  process.env.MONGODB_URI || "mongodb://127.0.0.1:27017/bigdata_transaksi";

export const DATABASE_NAME = "bigdata_transaksi";
export const COLLECTION_NAME = "transactions";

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
