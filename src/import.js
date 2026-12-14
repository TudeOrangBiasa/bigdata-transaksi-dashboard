// Importer sekali jalan dari berkas JSON array ke MongoDB.
// Membaca berkas secara streaming (stream-json), jadi berkas 205 MB
// dengan 1.000.000 dokumen tidak dimuat seluruhnya ke memori.
// Mode demo bersifat idempotent: koleksi target dihapus dulu, lalu
// diisi ulang dari sumber yang sama, hasil akhirnya selalu sama.
//
// Pakai:
//   npm run import            (berkas penuh 1.000.000 baris, bawaan)
//   npm run import:sample     (sampel 500 baris)
//   node src/import.js --file <path.json> --batch 2000

import { createReadStream } from "node:fs";
import streamArrayPkg from "stream-json/streamers/stream-array.js";

const streamArray = streamArrayPkg.streamArray || streamArrayPkg;
import { getDb, closeDb, DATABASE_NAME, COLLECTION_NAME } from "./db.js";

// Berkas sumber tidak ikut repo (ukuran 205 MB). Taruh di data/transactions.json
// atau arahkan lewat env TRANSACTIONS_FILE / --file.
const DEFAULT_FILE = process.env.TRANSACTIONS_FILE || "data/transactions.json";

function parseArgs(argv) {
  const out = { file: DEFAULT_FILE, batch: 2000 };
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === "--file" && argv[i + 1]) out.file = argv[++i];
    else if (argv[i] === "--batch" && argv[i + 1]) out.batch = Number(argv[++i]);
  }
  if (!Number.isInteger(out.batch) || out.batch < 1) out.batch = 2000;
  return out;
}

async function main() {
  const { file, batch } = parseArgs(process.argv.slice(2));
  const started = Date.now();
  const db = await getDb();
  const col = db.collection(COLLECTION_NAME);

  await col.drop().catch(() => {});
  console.log(`Koleksi ${DATABASE_NAME}.${COLLECTION_NAME} dikosongkan.`);
  console.log(`Sumber: ${file}`);

  const parser = createReadStream(file).pipe(
    streamArray.withParserAsStream(),
  );

  let docs = [];
  let inserted = 0;
  for await (const chunk of parser) {
    docs.push(chunk.value);
    if (docs.length >= batch) {
      await col.insertMany(docs, { ordered: false });
      inserted += docs.length;
      docs = [];
      if (inserted % 100000 === 0) {
        console.log(`... ${inserted} dokumen masuk`);
      }
    }
  }
  if (docs.length > 0) {
    await col.insertMany(docs, { ordered: false });
    inserted += docs.length;
  }

  // Index untuk filter dashboard. transaction_id tidak dibuat unik
  // di sini karena data sumber dipercaya dari modul dan tujuannya
  // hanya mempercepat agregasi per kategori, pelanggan, tanggal.
  await col.createIndex({ category: 1 });
  await col.createIndex({ customer_id: 1 });
  await col.createIndex({ date: 1 });

  const total = await col.countDocuments();
  const seconds = ((Date.now() - started) / 1000).toFixed(1);
  console.log(`Selesai dalam ${seconds} detik.`);
  console.log(`Dokumen dimasukkan: ${inserted}`);
  console.log(`Hasil countDocuments(): ${total}`);
  await closeDb();
}

main().catch(async (err) => {
  console.error("Import gagal:", err.message);
  await closeDb().catch(() => {});
  process.exit(1);
});
