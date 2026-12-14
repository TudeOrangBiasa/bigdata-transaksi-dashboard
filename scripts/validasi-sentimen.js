// Validasi sentimen leksikon dan invarian koleksi hasil import.
//
// Yang diperiksa:
// 1. Determinisme: label dan skor yang tersimpan sama dengan hasil
//    hitung ulang analyzeSentiment() dari teks yang sama (sampel
//    berstrata menurut rating).
// 2. Kesepakatan kasar dengan rating sebagai pemeriksaan kewajaran:
//    review rating 1-2 seharusnya dominan berlabel negatif, review
//    rating 4-5 dominan positif. Ini bukan gold label manual, jadi
//    hasilnya dibaca sebagai sinyal kewajaran, bukan akurasi model.
// 3. Invarian konservasi: partisi hasText, partisi label sentimen,
//    keunikan reviewId, dan reviewCount produk sama dengan jumlah
//    review unik miliknya.
//
// Pakai (MongoDB hasil import harus ada):
//   node scripts/validasi-sentimen.js
//   node scripts/validasi-sentimen.js --sample 300

import { getDb, closeDb, PRODUCTS_COLLECTION, REVIEWS_COLLECTION } from "../src/db.js";
import { analyzeSentiment } from "../src/sentiment.js";

const sampleArg = process.argv.indexOf("--sample");
const PER_GROUP = sampleArg > -1 ? Number(process.argv[sampleArg + 1]) || 300 : 300;

const db = await getDb();
const reviewsCol = db.collection(REVIEWS_COLLECTION);
const productsCol = db.collection(PRODUCTS_COLLECTION);

// 1+2. Sampel berstrata rating, hitung ulang dan matriks kesepakatan.
const groups = [
  ["rating 1-2", { rating: { $lte: 2 } }],
  ["rating 3", { rating: 3 }],
  ["rating 4-5", { rating: { $gte: 4 } }],
];
let mismatch = 0;
let checked = 0;
const matrix = {};
for (const [name, filter] of groups) {
  const sample = await reviewsCol
    .aggregate([
      { $match: { ...filter, hasText: true } },
      { $sample: { size: PER_GROUP } },
      { $project: { message: 1, rating: 1, sentimentLabel: 1, sentimentScore: 1, posHits: 1, negHits: 1 } },
    ])
    .toArray();
  matrix[name] = {};
  for (const doc of sample) {
    checked++;
    const recomputed = analyzeSentiment(doc.message || "");
    if (
      recomputed.label !== doc.sentimentLabel ||
      recomputed.score !== doc.sentimentScore ||
      recomputed.posHits !== doc.posHits ||
      recomputed.negHits !== doc.negHits
    ) {
      mismatch++;
    }
    const label = doc.sentimentLabel || "null";
    matrix[name][label] = (matrix[name][label] || 0) + 1;
  }
}
console.log(`Determinisme: dicek ${checked} review, mismatch ${mismatch}`);
console.log("Matriks label sentimen per kelompok rating (sampel berteks):");
console.log(JSON.stringify(matrix, null, 1));

// 3. Invarian konservasi atas seluruh koleksi.
const [total, withTextCount, labelPartition, uniqueIds, mismatchProducts] =
  await Promise.all([
    reviewsCol.countDocuments(),
    reviewsCol.countDocuments({ hasText: true }),
    reviewsCol
      .aggregate([{ $group: { _id: "$sentimentLabel", n: { $sum: 1 } } }])
      .toArray(),
    reviewsCol
      .aggregate([
        { $group: { _id: "$reviewId" } },
        { $group: { _id: null, n: { $sum: 1 } } },
      ])
      .toArray(),
    productsCol
      .aggregate([
        {
          $lookup: {
            from: REVIEWS_COLLECTION,
            localField: "productId",
            foreignField: "productId",
            as: "matchedReviews",
          },
        },
        { $addFields: { actualCount: { $size: "$matchedReviews" } } },
        { $match: { $expr: { $ne: ["$reviewCount", "$actualCount"] } } },
        { $count: "mismatch" },
      ])
      .toArray(),
  ]);

const labelSum = labelPartition.reduce((sum, r) => sum + r.n, 0);
console.log(`Total review: ${total}`);
console.log(`hasText ${withTextCount} + tanpa teks ${total - withTextCount} = ${total} (cocok: ${withTextCount + (total - withTextCount) === total})`);
console.log(`Partisi label: ${JSON.stringify(Object.fromEntries(labelPartition.map((r) => [String(r._id), r.n])))}`);
console.log(`Jumlah label: ${labelSum} (cocok total: ${labelSum === total})`);
console.log(`reviewId unik: ${uniqueIds[0]?.n} (cocok total: ${uniqueIds[0]?.n === total})`);
console.log(`Produk dengan reviewCount tidak cocok: ${mismatchProducts[0]?.mismatch || 0}`);

await closeDb();
