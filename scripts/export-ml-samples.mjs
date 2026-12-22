// Ekspor sampel review berlabel bintang dari MongoDB untuk melatih model ML.
// Label bintang hanya dipakai sebagai weak label: rating 1-2 = negatif,
// rating 4-5 = positif. Rating 3 tidak diikutkan. Hasilnya JSONL di path
// yang diberikan (default /tmp/ml-review-samples.jsonl).
//
// Pakai: node scripts/export-ml-samples.mjs [outPath] [perClass]

import fs from "node:fs";
import { getDb, closeDb, REVIEWS_COLLECTION } from "../src/db.js";

const outPath = process.argv[2] || "/tmp/ml-review-samples.jsonl";
const perClass = Number(process.argv[3] || 15000);

async function sample(db, ratingMatch) {
  return db
    .collection(REVIEWS_COLLECTION)
    .aggregate([
      {
        $match: {
          hasText: true,
          rating: ratingMatch,
          message: { $type: "string" },
        },
      },
      {
        $project: {
          _id: 0,
          text: "$message",
          rating: 1,
          lexiconLabel: "$sentimentLabel",
        },
      },
      { $sample: { size: perClass } },
    ])
    .toArray();
}

const db = await getDb();
const negative = await sample(db, { $lte: 2 });
const positive = await sample(db, { $gte: 4 });
const rows = [...negative, ...positive].filter((r) => r.text.trim().length > 0);
const fd = fs.openSync(outPath, "w");
for (const r of rows) {
  fs.writeSync(fd, JSON.stringify(r) + "\n");
}
fs.closeSync(fd);
console.log(
  `Sampel ditulis ke ${outPath}: negatif=${negative.length}, positif=${positive.length}, total=${rows.length}`,
);
await closeDb();
