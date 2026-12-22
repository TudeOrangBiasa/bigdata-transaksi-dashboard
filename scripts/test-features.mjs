// Uji fitur CRUD produk/ulasan, import CSV, dan ML insight terhadap server
// yang sedang berjalan. Tidak memakai data asli; semua yang dibuat diuji
// dihapus kembali di blok cleanup.
//
// Pakai: BASE_URL=http://127.0.0.1:4020 node scripts/test-features.mjs

const BASE = (process.env.BASE_URL || "http://localhost:4020").replace(/\/$/, "");
const marker = Date.now().toString(36);
const PID = 990000000 + Math.floor(Math.random() * 999999);
const PID2 = PID + 1;
let checks = 0;
let failures = 0;
const cleanupProductIds = new Set();

function check(name, cond, detail = "") {
  checks += 1;
  if (!cond) failures += 1;
  console.log((cond ? "PASS" : "FAIL") + " " + name + (detail ? " :: " + String(detail).slice(0, 240) : ""));
}

async function req(method, path, body, headers = {}) {
  const opts = { method, headers: { ...headers } };
  if (body !== undefined && body !== null) {
    if (typeof body === "string") {
      opts.body = body;
    } else {
      opts.headers["Content-Type"] = "application/json";
      opts.body = JSON.stringify(body);
    }
  }
  const res = await fetch(BASE + path, opts);
  const text = await res.text();
  let json;
  if (text) {
    try {
      json = JSON.parse(text);
    } catch {
      json = null;
    }
  }
  return { status: res.status, json, text, headers: res.headers };
}

const healthBefore = (await req("GET", "/api/health")).json;
const annotationsBefore = (await req("GET", "/api/annotations?page=1&pageSize=1")).json?.total ?? 0;

try {
  // ---------- Produk CRUD ----------
  const created = await req("POST", "/api/products", {
    productId: PID,
    name: "Produk Uji " + marker,
    category: "elektronik",
    priceIdr: 12345,
    stock: 7,
  });
  check("POST /api/products membuat produk", created.status === 201 && created.json?.productId === PID, created.text);
  cleanupProductIds.add(PID);

  const dup = await req("POST", "/api/products", { productId: PID, name: "Duplikat" });
  check("POST produk duplikat ditolak 409", dup.status === 409);

  const listed = await req("GET", "/api/products?q=" + encodeURIComponent("Produk Uji " + marker));
  check(
    "produk baru muncul di daftar walau belum punya ulasan",
    listed.status === 200 && listed.json?.data?.some((r) => r.productId === PID && r.reviewCount === 0),
  );

  const patched = await req("PATCH", "/api/products/" + PID, { name: "Produk Uji Diubah " + marker, priceIdr: 20000 });
  check("PATCH /api/products mengubah metadata", patched.status === 200 && patched.json?.productName === "Produk Uji Diubah " + marker && patched.json?.priceIdr === 20000, patched.text);

  // ---------- Review CRUD ----------
  const rev1 = await req("POST", "/api/products/" + PID + "/reviews", {
    reviewId: "uji-" + marker + "-1",
    rating: 5,
    message: "barang bagus banget pengiriman cepat",
    reviewDate: "2026-12-01",
  });
  check("POST ulasan baru menjawab 201", rev1.status === 201 && rev1.json?._id, rev1.text);
  check("Ulasan baru dihitung sentimen positif oleh leksikon", rev1.json?.sentimentLabel === "positif");
  check("ML insight muncul untuk ulasan baru", rev1.json?.mlInsight?.label === "positif" && rev1.json?.mlInsight?.confidence > 0.5, JSON.stringify(rev1.json?.mlInsight));

  const detail = await req("GET", "/api/products/" + PID + "/detail?page=1");
  check("Detail produk memuat ulasan baru dan ML insight", detail.status === 200 && detail.json?.reviews?.some((r) => r.reviewId === "uji-" + marker + "-1" && r.mlInsight));
  check("Statistik produk terbarui setelah tambah ulasan", detail.json?.stats?.totalReviews === 1 && detail.json?.stats?.positif === 1, JSON.stringify(detail.json?.stats));

  const revPatch = await req("PATCH", "/api/reviews/" + rev1.json._id, {
    rating: 1,
    message: "barang rusak dan penjual tidak responsif",
    badReasons: ["Kualitas barang bermasalah", "Pelayanan penjual kurang"],
  });
  check(
    "PATCH ulasan menghitung ulang sentimen dan alasan",
    revPatch.status === 200 && revPatch.json?.sentimentLabel === "negatif" && revPatch.json?.mlInsight?.label === "negatif" && revPatch.json?.badReasons?.length === 2,
    revPatch.text,
  );
  const afterPatch = await req("GET", "/api/products/" + PID + "/detail?page=1");
  check("Statistik produk terbarui setelah ubah ulasan", afterPatch.json?.stats?.lowRating === 1 && afterPatch.json?.product?.name === "Produk Uji Diubah " + marker);

  // Edit produk harus meneruskan nama/kategori ke ulasan
  await req("PATCH", "/api/products/" + PID, { name: "Nama Baru " + marker, category: "perawatan_tubuh" });
  const afterPropagate = await req("GET", "/api/products/" + PID + "/detail?page=1");
  check("Edit produk meneruskan nama dan kategori ke ulasan", afterPropagate.json?.reviews?.[0]?.productName === "Nama Baru " + marker && afterPropagate.json?.reviews?.[0]?.category === "perawatan_tubuh");
  const catList = await req("GET", "/api/filters");
  check("Kategori produk baru masuk filter", catList.json?.categories?.some((c) => c.slug === "perawatan_tubuh"));

  const revDel = await req("DELETE", "/api/reviews/" + rev1.json._id);
  check("DELETE ulasan menghapus dan mengembalikan statistik", revDel.status === 200 && revDel.json?.deleted === true);
  const afterDel = await req("GET", "/api/products/" + PID + "/detail?page=1");
  check("Statistik produk kembali nol setelah ulasan dihapus", afterDel.json?.stats?.totalReviews === 0);

  const missingReview = await req("DELETE", "/api/reviews/" + rev1.json._id);
  check("DELETE ulasan yang sudah hilang menjawab 404", missingReview.status === 404);

  // ---------- CSV import produk ----------
  const productCsv = [
    "product_id,name,category,price_idr,stock,shop_location",
    `${PID2},Produk CSV ${marker},elektronik,33000,12,Kota Denpasar`,
    `${PID},Produk Uji CSV Diubah ${marker},elektronik,22000,9,Kab. Bogor`,
  ].join("\n");
  const dryProd = await req("POST", "/api/import/csv?dryRun=1", productCsv, { "Content-Type": "text/csv" });
  check(
    "Dry-run CSV produk mendeteksi tipe dan semua baris valid",
    dryProd.status === 200 && dryProd.json?.type === "products" && dryProd.json?.validRows === 2 && dryProd.json?.invalidRows === 0,
    dryProd.text,
  );
  check("Dry-run tidak menulis produk baru", !(await req("GET", "/api/products?q=" + encodeURIComponent("Produk CSV " + marker))).json?.data?.length);

  const impProd = await req("POST", "/api/import/csv", productCsv, { "Content-Type": "text/csv" });
  cleanupProductIds.add(PID2);
  check(
    "Import CSV produk membuat 1 dan memperbarui 1 produk",
    impProd.status === 200 && impProd.json?.created === 1 && impProd.json?.updated === 1,
    impProd.text,
  );
  const csvCheck = await req("GET", "/api/products?q=" + encodeURIComponent("Produk CSV " + marker));
  check("Produk hasil CSV muncul di daftar", csvCheck.json?.data?.some((r) => r.productId === PID2 && r.productName === "Produk CSV " + marker));

  const badProdCsv = [
    "product_id,name,category,price_idr",
    "abc,Produk Salah,Elektronik,1000",
    `${PID2 + 9},Produk Kurang Harga,elektronik,-5`,
  ].join("\n");
  const badProd = await req("POST", "/api/import/csv?dryRun=1", badProdCsv, { "Content-Type": "text/csv" });
  check("CSV produk tidak valid melaporkan error per baris", badProd.status === 200 && badProd.json?.invalidRows === 2 && badProd.json?.errors?.length === 2, badProd.text);
  const badCommit = await req("POST", "/api/import/csv", badProdCsv, { "Content-Type": "text/csv" });
  check("Commit CSV dengan error ditolak 400 tanpa menulis", badCommit.status === 400 && badCommit.json?.invalidRows === 2);

  // ---------- CSV import ulasan ----------
  const reviewCsv = [
    "review_id,product_id,rating,message,review_date,variant_name",
    `csv-${marker}-1,${PID2},5,produk bagus dan pengiriman cepat,2026-12-02,Merah`,
    `csv-${marker}-2,${PID2},1,barang rusak sayang sekali,2026-12-03,Hitam`,
  ].join("\n");
  const dryRev = await req("POST", "/api/import/csv?dryRun=1", reviewCsv, { "Content-Type": "text/csv" });
  check(
    "Dry-run CSV ulasan valid",
    dryRev.status === 200 && dryRev.json?.type === "reviews" && dryRev.json?.validRows === 2 && dryRev.json?.invalidRows === 0,
    dryRev.text,
  );
  const impRev = await req("POST", "/api/import/csv", reviewCsv, { "Content-Type": "text/csv" });
  check("Import CSV ulasan menyisipkan 2 ulasan", impRev.status === 200 && impRev.json?.inserted === 2, impRev.text);
  const csvDetail = await req("GET", "/api/products/" + PID2 + "/detail?page=1");
  check(
    "Ulasan CSV terhitung di statistik dan mendapat ML insight",
    csvDetail.json?.stats?.totalReviews === 2 && csvDetail.json?.stats?.lowRating === 1 && csvDetail.json?.reviews?.some((r) => r.mlInsight),
    JSON.stringify(csvDetail.json?.stats),
  );
  const dupRevCsv = [
    "review_id,product_id,rating,message",
    `csv-${marker}-1,${PID2},5,duplikat`,
  ].join("\n");
  const dupRev = await req("POST", "/api/import/csv?dryRun=1", dupRevCsv, { "Content-Type": "text/csv" });
  check("CSV ulasan dengan review_id duplikat ditolak saat validasi", dupRev.status === 200 && dupRev.json?.invalidRows === 1, dupRev.text);
  const unknownProductCsv = [
    "review_id,product_id,rating,message",
    `csv-${marker}-3,999999999,4,produk tidak ada`,
  ].join("\n");
  const unknownProduct = await req("POST", "/api/import/csv?dryRun=1", unknownProductCsv, { "Content-Type": "text/csv" });
  check("CSV ulasan dengan product_id tak dikenal ditolak", unknownProduct.json?.invalidRows === 1, unknownProduct.text);
  const badFormat = await req("POST", "/api/import/csv?dryRun=1", "foo,bar\n1,2", { "Content-Type": "text/csv" });
  check("CSV format tak dikenal ditolak 400", badFormat.status === 400, badFormat.text);

  // ---------- ML insight & keputusan ----------
  const insights = await req("GET", "/api/ml/insights?limit=5");
  check(
    "GET /api/ml/insights mengembalikan model dan kandidat",
    insights.status === 200 && insights.json?.available === true && insights.json?.model?.version && Array.isArray(insights.json?.items) && insights.json.items.length > 0,
    insights.text.slice(0, 200),
  );
  const firstInsight = insights.json?.items?.[0];
  check("Item insight memiliki label, confidence, dan alasan", firstInsight && firstInsight.mlLabel && firstInsight.mlConfidence > 0.65 && Array.isArray(firstInsight.mlReasons));
  if (firstInsight) {
    const decision = await req("POST", "/api/ml/insights/" + encodeURIComponent(firstInsight.reviewId) + "/decision", {
      decision: "dikoreksi",
      correctedLabel: firstInsight.mlLabel === "positif" ? "negatif" : "positif",
      note: "uji otomatis " + marker,
    });
    check("Keputusan ML dikoreksi tersimpan 201", decision.status === 201 && decision.json?.decision === "dikoreksi" && decision.json?.correctedLabel, decision.text);
    const afterDecision = await req("GET", "/api/ml/insights?limit=20");
    check("Ulasan yang sudah diputuskan keluar dari daftar insight", !(afterDecision.json?.items || []).some((i) => i.reviewId === firstInsight.reviewId));
    const reset = await req("DELETE", "/api/ml/insights/" + encodeURIComponent(firstInsight.reviewId) + "/decision");
    check("Keputusan ML bisa dihapus untuk reset", reset.status === 204);
    const afterReset = await req("GET", "/api/ml/insights?limit=20");
    check("Ulasan kembali muncul setelah keputusan direset", (afterReset.json?.items || []).some((i) => i.reviewId === firstInsight.reviewId));
  }
  const badDecision = await req("POST", "/api/ml/insights/" + encodeURIComponent(firstInsight?.reviewId || "x") + "/decision", { decision: "dikoreksi" });
  check("Keputusan dikoreksi tanpa correctedLabel ditolak 400", badDecision.status === 400);

  // ---------- Konkurensi: antrean tulis mencegah statistik basi dan data yatim ----------
  const PID3 = PID + 2;
  cleanupProductIds.add(PID3);
  const created3 = await req("POST", "/api/products", {
    productId: PID3,
    name: "Produk Konkuren " + marker,
    category: "elektronik",
  });
  check("Produk uji konkuren dibuat", created3.status === 201);
  const ratings = [5, 5, 5, 1, 1];
  const parallelAdds = await Promise.all(
    ratings.map((rating, i) =>
      req("POST", "/api/products/" + PID3 + "/reviews", {
        reviewId: `konk-${marker}-${i}`,
        rating,
        message: rating >= 4 ? "barang bagus dan pengiriman cepat" : "barang rusak dan penjual tidak responsif",
        reviewDate: "2026-12-22",
      }),
    ),
  );
  check("Lima ulasan paralel berhasil semua", parallelAdds.every((r) => r.status === 201));
  const konkDetail = await req("GET", "/api/products/" + PID3 + "/detail?page=1");
  check(
    "Statistik produk konsisten setelah lima ulasan paralel",
    konkDetail.json?.stats?.totalReviews === 5 &&
      konkDetail.json?.stats?.avgRating === 3.4 &&
      konkDetail.json?.stats?.lowRating === 2,
    JSON.stringify(konkDetail.json?.stats),
  );

  // Hapus produk bersamaan dengan tambah ulasan: tidak boleh menyisakan ulasan yatim.
  const [raceDelete, raceCreate] = await Promise.all([
    req("DELETE", "/api/products/" + PID3),
    req("POST", "/api/products/" + PID3 + "/reviews", {
      reviewId: `konk-${marker}-race`,
      rating: 4,
      message: "barang sesuai foto",
      reviewDate: "2026-12-22",
    }),
  ]);
  if (raceDelete.status === 200) cleanupProductIds.delete(PID3);
  const orphanSearch = await req("GET", "/api/products?q=" + encodeURIComponent("Produk Konkuren " + marker) + "&year=2026");
  check(
    "Hapus produk bersamaan dengan tambah ulasan tidak menyisakan ulasan yatim",
    raceDelete.status === 200 && (raceCreate.status === 201 || raceCreate.status === 404) && orphanSearch.json?.total === 0,
    JSON.stringify({ delete: raceDelete.status, create: raceCreate.status, total: orphanSearch.json?.total }),
  );

  // Bersihkan ulasan yatim bila ada (tidak diharapkan dengan antrean tulis).
  const raceReviewId = `konk-${marker}-race`;
  void raceReviewId;

  // Hapus produk bersamaan dengan buat anotasi: tidak boleh menyisakan anotasi yatim.
  const PID4 = PID + 3;
  cleanupProductIds.add(PID4);
  await req("POST", "/api/products", { productId: PID4, name: "Produk Konkuren Anotasi " + marker, category: "elektronik" });
  const annMarker = "uji-konkuren-" + marker;
  const [raceDelAnn, raceAddAnn] = await Promise.all([
    req("DELETE", "/api/products/" + PID4),
    req("POST", "/api/annotations", {
      targetType: "product",
      targetKey: PID4,
      status: "perlu_dicek",
      note: annMarker,
    }),
  ]);
  if (raceDelAnn.status === 200) cleanupProductIds.delete(PID4);
  const orphanAnn = await req("GET", "/api/annotations?q=" + encodeURIComponent(annMarker) + "&page=1&pageSize=10");
  check(
    "Hapus produk bersamaan dengan tambah anotasi tidak menyisakan anotasi yatim",
    raceDelAnn.status === 200 && orphanAnn.json?.total === 0,
    JSON.stringify({ delete: raceDelAnn.status, create: raceAddAnn.status, total: orphanAnn.json?.total }),
  );

  // Ubah nama produk bersamaan dengan tambah ulasan: metadata ulasan harus sama dengan produk.
  const PID5 = PID + 4;
  cleanupProductIds.add(PID5);
  await req("POST", "/api/products", { productId: PID5, name: "Nama Awal " + marker, category: "elektronik" });
  const [racePatch, raceAddReview] = await Promise.all([
    req("PATCH", "/api/products/" + PID5, { name: "Nama Baru " + marker }),
    req("POST", "/api/products/" + PID5 + "/reviews", {
      reviewId: `konk-${marker}-meta`,
      rating: 5,
      message: "barang bagus",
      reviewDate: "2026-12-22",
    }),
  ]);
  const metaDetail = await req("GET", "/api/products/" + PID5 + "/detail?page=1");
  check(
    "Ubah nama produk bersamaan dengan tambah ulasan tetap konsisten",
    racePatch.status === 200 && raceAddReview.status === 201 && metaDetail.json?.product?.name === "Nama Baru " + marker && metaDetail.json?.reviews?.[0]?.productName === "Nama Baru " + marker,
    JSON.stringify({ patch: racePatch.status, add: raceAddReview.status, reviewName: metaDetail.json?.reviews?.[0]?.productName }),
  );

  // ---------- Delete produk (cascade) ----------
  const delProd = await req("DELETE", "/api/products/" + PID2);
  cleanupProductIds.delete(PID2);
  check(
    "DELETE produk menghapus produk dan ulasannya",
    delProd.status === 200 && delProd.json?.deleted === true && delProd.json?.reviewsDeleted === 2,
    delProd.text,
  );
  check("Produk terhapus tidak bisa dibuka lagi", (await req("GET", "/api/products/" + PID2)).status === 404);
} finally {
  for (const id of cleanupProductIds) {
    await req("DELETE", "/api/products/" + id).catch(() => {});
  }
  const healthAfter = (await req("GET", "/api/health")).json;
  const annotationsAfter = (await req("GET", "/api/annotations?page=1&pageSize=1")).json?.total ?? 0;
  check("Jumlah produk dan ulasan kembali seperti sebelum uji", healthAfter?.products === healthBefore?.products && healthAfter?.reviews === healthBefore?.reviews, JSON.stringify({ before: healthBefore, after: healthAfter }));
  check("Anotasi tidak berubah oleh uji fitur", annotationsAfter === annotationsBefore);
}

console.log(`\nFEATURE TESTS: ${checks} checks, ${failures} failures`);
process.exit(failures > 0 ? 1 : 0);
