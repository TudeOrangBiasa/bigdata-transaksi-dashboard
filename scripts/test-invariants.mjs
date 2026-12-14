// Property test invariant dashboard Tokopedia atas server lokal nyata.
//
// Jalankan: server lokal sudah menyala (mis. PORT=4020 npm start setelah
// npm run build), lalu `npm test` atau `node scripts/test-invariants.mjs`.
// BASE_URL boleh menunjuk port lain. Skrip hanya membaca koleksi products
// dan reviews lewat API; satu-satunya tulisan adalah preset dan anotasi
// uji milik skrip ini, yang selalu dihapus di blok cleanup.
//
// Invariant yang dieksekusi di sini:
//   1. Paginasi produk tidak tumpang tindih antarhalaman dan urutan
//      stabil pada request identik (reviewCount menurun, productId naik
//      sebagai tie-breaker).
//   2. Ekspor CSV produk dan anotasi memiliki jumlah baris data dan
//      urutan kunci yang sama dengan halaman JSON untuk parameter sama.
//   3. Siklus CRUD preset dan anotasi: buat, duplikat ditolak 409,
//      ubah, baca, hapus, lalu tidak ditemukan lagi.
//   4. Denominator sentimen hanya memakai review terklasifikasi:
//      classified <= reviewsWithText <= totalReviews, positiveShare
//      berada dalam rentang share per kategori (rata-rata tertimbang
//      oleh denominator per kategori), dan pada filter tahun kecil
//      jumlah positif tersirat dari share terklasifikasi bulat dalam
//      toleransi pembulatan dua desimal.
//   5. Pemuatan mode demo tidak menulis: modul fixture statis tidak
//      memanggil jaringan, dan hitungan products, reviews, preset,
//      serta anotasi sama sebelum dan sesudah seluruh run.
//
// Batas formal (jujur, bukan klaim proof teorema):
//   - Ini property test berbasis eksekusi atas traversal dan sampel data
//     nyata saat skrip berjalan. Ia tidak membuktikan invariant untuk
//     semua data, semua parameter, atau semua run di masa depan.
//   - Denominator sentimen dibuktikan lewat respons API yang tersedia;
//     API tidak mengekspos jumlah terklasifikasi per kategori, jadi
//     rekonstruksi eksak per kategori tidak dilakukan skrip ini.
//   - Mode demo yang dibuktikan hanya pemuatan fixture/shell. Tombol
//     tulis interaktif (Tandai, Simpan tampilan) saat parameter demo
//     aktif tidak dibuktikan tertutup oleh skrip ini dan tetap terbuka.

import { readFile } from "node:fs/promises";

const BASE = (process.env.BASE_URL || "http://localhost:4020").replace(/\/$/, "");
const marker = "inv-" + Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 10);
const presetName = "Inv Uji " + marker;
const createdPresetIds = [];
const createdAnnotationIds = [];

let checks = 0;
let failures = 0;

function check(name, condition, detail = "") {
  checks += 1;
  if (condition) {
    console.log("PASS " + name);
  } else {
    failures += 1;
    console.log("FAIL " + name + (detail ? ": " + detail : ""));
  }
}

async function raw(path, options) {
  const res = await fetch(BASE + path, options);
  const text = await res.text();
  let json = null;
  if (text) {
    try {
      json = JSON.parse(text);
    } catch {
      json = null;
    }
  }
  return { status: res.status, text, json };
}

async function getJson(path) {
  const r = await raw(path);
  if (r.status !== 200 || !r.json) {
    throw new Error("GET " + path + " menjawab " + r.status);
  }
  return r.json;
}

function parseCsv(text) {
  const rows = [];
  let row = [];
  let field = "";
  let quoted = false;
  for (let i = 0; i < text.length; i += 1) {
    const c = text[i];
    if (quoted) {
      if (c === '"' && text[i + 1] === '"') {
        field += '"';
        i += 1;
      } else if (c === '"') {
        quoted = false;
      } else {
        field += c;
      }
    } else if (c === '"') {
      quoted = true;
    } else if (c === ",") {
      row.push(field);
      field = "";
    } else if (c === "\n") {
      row.push(field);
      rows.push(row);
      field = "";
      row = [];
    } else if (c !== "\r") {
      field += c;
    }
  }
  if (field.length > 0 || row.length > 0) {
    row.push(field);
    rows.push(row);
  }
  return rows.filter((r) => r.length > 1 || r[0] !== "");
}

async function snapshotTotals() {
  const health = await getJson("/api/health");
  const presets = await getJson("/api/saved-filters?page=1&pageSize=1");
  const annotations = await getJson("/api/annotations?page=1&pageSize=1");
  return {
    products: health.products,
    reviews: health.reviews,
    presets: presets.total,
    annotations: annotations.total,
  };
}

async function cleanup() {
  for (const id of createdPresetIds) {
    await raw("/api/saved-filters/" + id, { method: "DELETE" }).catch(() => {});
  }
  for (const id of createdAnnotationIds) {
    await raw("/api/annotations/" + id, { method: "DELETE" }).catch(() => {});
  }
  const sweeps = [
    ["/api/saved-filters?q=" + encodeURIComponent(presetName) + "&page=1&pageSize=50", "/api/saved-filters/"],
    ["/api/annotations?q=" + encodeURIComponent(marker) + "&page=1&pageSize=50", "/api/annotations/"],
  ];
  for (const [path, prefix] of sweeps) {
    const r = await raw(path).catch(() => null);
    for (const item of r?.json?.data || []) {
      await raw(prefix + item._id, { method: "DELETE" }).catch(() => {});
    }
  }
}

let baselineTotals = null;

try {
  const health = await getJson("/api/health");
  check("health ok dengan dataset terisi", health.ok === true && health.products > 0 && health.reviews > 0);
  baselineTotals = await snapshotTotals();

  // 1. Paginasi produk: tidak tumpang tindih, urutan stabil.
  const pageQs = [1, 2, 3].map((p) => "sort=reviewCount_desc&page=" + p + "&pageSize=5");
  const pages = [];
  for (const qs of pageQs) pages.push(await getJson("/api/products?" + qs));
  const pagedIds = pages.flatMap((pg) => pg.data.map((r) => r.productId));
  check(
    "paginasi produk tidak tumpang tindih",
    new Set(pagedIds).size === pagedIds.length,
    "id terduplikasi antarhalaman",
  );
  let sorted = true;
  const allRows = pages.flatMap((pg) => pg.data);
  for (let i = 1; i < allRows.length; i += 1) {
    const a = allRows[i - 1];
    const b = allRows[i];
    if (a.reviewCount < b.reviewCount) sorted = false;
    if (a.reviewCount === b.reviewCount && a.productId > b.productId) sorted = false;
  }
  check("urutan produk stabil menurun dengan tie-breaker productId", sorted);
  check(
    "total paginasi konsisten antarhalaman",
    pages.every((pg) => pg.total === pages[0].total) && pages[0].total >= pagedIds.length,
  );
  const repeat = await getJson("/api/products?" + pageQs[0]);
  check(
    "halaman pertama identik pada request berulang",
    JSON.stringify(repeat.data.map((r) => r.productId)) ===
      JSON.stringify(pages[0].data.map((r) => r.productId)),
  );

  // 2. CSV produk sama dengan halaman JSON untuk parameter sama.
  const csvParams = pageQs[1];
  const csvRes = await raw("/api/products/export.csv?" + csvParams);
  const csvRows = parseCsv(csvRes.text);
  const csvHeader = csvRows[0] || [];
  const csvData = csvRows.slice(1);
  check("CSV produk menjawab 200 dengan header productId", csvRes.status === 200 && csvHeader[0] === "productId");
  check(
    "baris CSV produk sama dengan halaman JSON",
    csvData.length === pages[1].data.length &&
      csvData.every((r, i) => Number(r[0]) === pages[1].data[i].productId),
    "csv=" + csvData.length + " json=" + pages[1].data.length,
  );

  // 4. Denominator sentimen hanya review terklasifikasi.
  const summary = await getJson("/api/summary");
  check(
    "classified adalah subset dengan teks dan subset total",
    summary.sentimentClassified <= summary.reviewsWithText &&
      summary.reviewsWithText <= summary.totalReviews,
    JSON.stringify({
      classified: summary.sentimentClassified,
      withText: summary.reviewsWithText,
      total: summary.totalReviews,
    }),
  );
  check("share positif dan negatif dalam rentang sah", summary.positiveShare >= 0 && summary.positiveShare <= 100 && summary.negativeTextShare >= 0 && summary.positiveShare + summary.negativeTextShare <= 100.01);
  const byCategory = await getJson("/api/by-category");
  const catShares = byCategory.map((c) => c.positiveShare);
  check(
    "positiveShare ringkasan berada dalam rentang share per kategori",
    byCategory.length > 0 &&
      summary.positiveShare >= Math.min(...catShares) - 0.01 &&
      summary.positiveShare <= Math.max(...catShares) + 0.01,
  );
  const filters = await getJson("/api/filters");
  let smallYear = null;
  let smallSummary = null;
  for (const y of filters.years) {
    const s = await getJson("/api/summary?year=" + encodeURIComponent(y));
    if (s.sentimentClassified > 0 && s.sentimentClassified <= 20000 && s.sentimentClassified < s.totalReviews) {
      smallYear = y;
      smallSummary = s;
      break;
    }
  }
  check("ditemukan filter tahun kecil dengan classified < total", smallSummary !== null);
  if (smallSummary) {
    const impliedPositive = (smallSummary.positiveShare / 100) * smallSummary.sentimentClassified;
    const tolerance = smallSummary.sentimentClassified * 0.00005 + 0.001;
    check(
      "jumlah positif tersirat bulat dengan denominator classified (" + smallYear + ")",
      Math.abs(impliedPositive - Math.round(impliedPositive)) <= tolerance,
      "tersirat=" + impliedPositive + " toleransi=" + tolerance,
    );
  }

  // 3a. CRUD preset, termasuk duplikat.
  const createdPreset = await raw("/api/saved-filters", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      name: presetName,
      filters: { category: "elektronik", year: "2025", granularity: "month", sort: "reviewCount_desc" },
    }),
  });
  check("buat preset uji menjawab 201", createdPreset.status === 201, "status=" + createdPreset.status);
  const presetId = createdPreset.json?._id;
  if (presetId) createdPresetIds.push(presetId);
  check("preset uji memiliki id", Boolean(presetId));

  const duplicatePreset = await raw("/api/saved-filters", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ name: presetName, filters: {} }),
  });
  check("duplikat nama preset ditolak 409", duplicatePreset.status === 409, "status=" + duplicatePreset.status);

  const presetList = await getJson("/api/saved-filters?q=" + encodeURIComponent(presetName) + "&page=1&pageSize=50");
  check("preset uji ditemukan lewat daftar", presetList.data.some((p) => p._id === presetId));

  if (presetId) {
    const patchedPreset = await raw("/api/saved-filters/" + presetId, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ filters: { year: "2024" } }),
    });
    check(
      "ubah preset uji memakai nilai baru",
      patchedPreset.status === 200 && patchedPreset.json?.filters?.year === "2024",
      "status=" + patchedPreset.status,
    );
    const deletedPreset = await raw("/api/saved-filters/" + presetId, { method: "DELETE" });
    check("hapus preset uji menjawab 204", deletedPreset.status === 204, "status=" + deletedPreset.status);
    const gonePreset = await raw("/api/saved-filters/" + presetId);
    check("preset uji tidak ditemukan sesudah hapus", gonePreset.status === 404, "status=" + gonePreset.status);
  }

  // 3b. CRUD anotasi, termasuk duplikat dan ekspor CSV.
  let targetCategory = null;
  for (const c of filters.categories.slice(0, 10)) {
    const existing = await getJson(
      "/api/annotations?targetType=category&targetKeys=" + encodeURIComponent(c.slug) + "&page=1&pageSize=1",
    );
    if (existing.total === 0) {
      targetCategory = c.slug;
      break;
    }
  }
  check("ditemukan kategori tanpa anotasi untuk uji", targetCategory !== null);

  if (targetCategory) {
    const createdAnn = await raw("/api/annotations", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        targetType: "category",
        targetKey: targetCategory,
        status: "perlu_dicek",
        isWatched: true,
        note: marker,
      }),
    });
    check("buat anotasi uji menjawab 201", createdAnn.status === 201, "status=" + createdAnn.status + " " + createdAnn.text);
    const annId = createdAnn.json?._id;
    if (annId) createdAnnotationIds.push(annId);
    check("anotasi uji memiliki id", Boolean(annId));

    const duplicateAnn = await raw("/api/annotations", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        targetType: "category",
        targetKey: targetCategory,
        status: "dipantau",
        isWatched: false,
        note: marker + "-duplikat",
      }),
    });
    check("duplikat anotasi target sama ditolak 409", duplicateAnn.status === 409, "status=" + duplicateAnn.status);

    if (annId) {
      const patchedAnn = await raw("/api/annotations/" + annId, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: "selesai", isWatched: false, note: marker + "-patched" }),
      });
      check(
        "ubah anotasi uji memakai nilai baru",
        patchedAnn.status === 200 &&
          patchedAnn.json?.status === "selesai" &&
          patchedAnn.json?.note === marker + "-patched",
        "status=" + patchedAnn.status,
      );

      const annJson = await getJson("/api/annotations?q=" + encodeURIComponent(marker) + "&page=1&pageSize=10");
      const annCsvRes = await raw("/api/annotations/export.csv?q=" + encodeURIComponent(marker) + "&page=1&pageSize=10");
      const annCsvData = parseCsv(annCsvRes.text).slice(1);
      check(
        "baris CSV anotasi sama dengan halaman JSON",
        annCsvRes.status === 200 &&
          annCsvData.length === annJson.data.length &&
          annCsvData.every((r, i) => r[1] === String(annJson.data[i].targetKey)),
        "csv=" + annCsvData.length + " json=" + annJson.data.length,
      );

      const deletedAnn = await raw("/api/annotations/" + annId, { method: "DELETE" });
      check("hapus anotasi uji menjawab 204", deletedAnn.status === 204, "status=" + deletedAnn.status);
      const goneAnn = await raw("/api/annotations/" + annId);
      check("anotasi uji tidak ditemukan sesudah hapus", goneAnn.status === 404, "status=" + goneAnn.status);
    }
  }

  // 5. Pemuatan demo tidak menulis (batas lihat header skrip).
  const demoPage = await raw("/?data=worst");
  check("shell halaman demo terlayani", demoPage.status === 200 && demoPage.text.length > 0);
  const fixtureSource = await readFile(new URL("../frontend/src/lib/worst-case-data.js", import.meta.url), "utf8");
  check(
    "modul fixture statis tanpa panggilan jaringan atau tulis",
    !/fetch\s*\(|method\s*:/.test(fixtureSource),
  );
} catch (err) {
  failures += 1;
  checks += 1;
  console.log("FAIL eksekusi skrip: " + (err?.message || err));
} finally {
  await cleanup();
}

try {
  const finalTotals = await snapshotTotals();
  check(
    "hitungan database sama sebelum dan sesudah run (pemuatan demo tidak menulis)",
    baselineTotals !== null && JSON.stringify(finalTotals) === JSON.stringify(baselineTotals),
    "awal=" + JSON.stringify(baselineTotals) + " akhir=" + JSON.stringify(finalTotals),
  );
} catch (err) {
  failures += 1;
  checks += 1;
  console.log("FAIL snapshot akhir: " + (err?.message || err));
}

console.log("INVARIANTS " + checks + " checks, " + failures + " failures");
if (failures > 0) process.exitCode = 1;
