const els = {
  category: document.getElementById("categoryFilter"),
  year: document.getElementById("yearFilter"),
  granularity: document.getElementById("granularityFilter"),
  body: document.getElementById("dashboardBody"),
  loading: document.getElementById("loadingNote"),
  error: document.getElementById("errorBox"),
  datasetInfo: document.getElementById("datasetInfo"),
  kpiRevenue: document.getElementById("kpiRevenue"),
  kpiCount: document.getElementById("kpiCount"),
  kpiAvg: document.getElementById("kpiAvg"),
  kpiCustomers: document.getElementById("kpiCustomers"),
  trendChart: document.getElementById("trendChart"),
  trendDesc: document.getElementById("trendDesc"),
  categoryChart: document.getElementById("categoryChart"),
  topBody: document.getElementById("topCustomersBody"),
  insights: document.getElementById("insightList"),
};

const CATEGORY_COLORS = {
  Clothing: "#0f766e",
  Electronics: "#2563eb",
  Entertainment: "#b45309",
  Food: "#be185d",
};

const fmt = new Intl.NumberFormat("id-ID", { maximumFractionDigits: 0 });
const fmtAxis = (v) =>
  `${new Intl.NumberFormat("id-ID", { maximumFractionDigits: 1 }).format(v / 1e9)} M`;

function esc(text) {
  return String(text)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

async function fetchJson(url) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`${url} menjawab status ${res.status}`);
  return res.json();
}

function filterParams(extra) {
  const params = new URLSearchParams();
  if (els.category.value) params.set("category", els.category.value);
  if (els.year.value) params.set("year", els.year.value);
  if (extra) for (const [k, v] of Object.entries(extra)) params.set(k, v);
  return params.toString();
}

function renderCategoryChart(rows) {
  if (!rows.length) {
    els.categoryChart.innerHTML = "<p>Tidak ada data untuk filter ini.</p>";
    return;
  }
  const width = 560;
  const rowH = 66;
  const labelW = 118;
  const valueW = 132;
  const barMax = width - labelW - valueW;
  const height = rows.length * rowH + 12;
  const max = Math.max(...rows.map((r) => r.totalRevenue), 1);
  const bars = rows
    .map((r, i) => {
      const y = 10 + i * rowH;
      const w = Math.max(2, (r.totalRevenue / max) * barMax);
      const color = CATEGORY_COLORS[r.category] || "#33505c";
      return `
        <text x="0" y="${y + 24}" font-size="13" fill="#24434f">${esc(r.category)}</text>
        <rect x="${labelW}" y="${y}" width="${w.toFixed(1)}" height="30" rx="6" fill="${color}"></rect>
        <text x="${labelW + w + 10}" y="${y + 21}" font-size="12" fill="#33505c">${fmtAxis(r.totalRevenue)}</text>
        <text x="${labelW}" y="${y + 50}" font-size="11" fill="#6b828d">${fmt.format(r.transactionCount)} transaksi, rata-rata ${fmt.format(r.avgAmount)}</text>`;
    })
    .join("");
  els.categoryChart.innerHTML =
    `<svg viewBox="0 0 ${width} ${height}" role="img" aria-label="Grafik pendapatan per kategori">${bars}</svg>`;
}

function renderTrendChart(points, granularity) {
  if (!points.length) {
    els.trendChart.innerHTML = "<p>Tidak ada data untuk filter ini.</p>";
    return;
  }
  const width = 760;
  const height = 300;
  const padL = 58;
  const padR = 16;
  const padT = 18;
  const padB = 38;
  const innerW = width - padL - padR;
  const innerH = height - padT - padB;
  const maxY = Math.max(...points.map((p) => p.totalRevenue), 1) * 1.12;
  const x = (i) =>
    points.length === 1 ? padL + innerW / 2 : padL + (i * innerW) / (points.length - 1);
  const y = (v) => padT + innerH - (v / maxY) * innerH;

  let grid = "";
  for (let g = 0; g <= 4; g++) {
    const vy = (maxY / 4) * g;
    const gy = y(vy);
    grid += `<line x1="${padL}" y1="${gy}" x2="${width - padR}" y2="${gy}" stroke="#e4ebee" stroke-width="1"/>
      <text x="${padL - 8}" y="${gy + 4}" font-size="11" fill="#6b828d" text-anchor="end">${fmtAxis(vy)}</text>`;
  }

  const labelIdx = new Set();
  const tickCount = Math.min(points.length, 8);
  for (let t = 0; t < tickCount; t++) {
    labelIdx.add(Math.round((t * (points.length - 1)) / Math.max(1, tickCount - 1)));
  }
  const labels = points
    .map((p, i) => {
      if (!labelIdx.has(i)) return "";
      const anchor =
        i === 0 ? "start" : i === points.length - 1 ? "end" : "middle";
      return `<text x="${x(i)}" y="${height - 12}" font-size="11" fill="#6b828d" text-anchor="${anchor}">${esc(p.period)}</text>`;
    })
    .join("");

  const line = points.map((p, i) => `${x(i).toFixed(1)},${y(p.totalRevenue).toFixed(1)}`).join(" ");
  const area = `${padL},${y(0).toFixed(1)} ${line} ${x(points.length - 1).toFixed(1)},${y(0).toFixed(1)}`;
  let peakIndex = 0;
  points.forEach((p, i) => {
    if (p.totalRevenue > points[peakIndex].totalRevenue) peakIndex = i;
  });
  const peak = points[peakIndex];

  els.trendChart.innerHTML = `
    <svg viewBox="0 0 ${width} ${height}" role="img" aria-label="Grafik tren pendapatan">
      ${grid}
      <polygon points="${area}" fill="#0f766e" opacity="0.12"></polygon>
      <polyline points="${line}" fill="none" stroke="#0f766e" stroke-width="2.5" stroke-linejoin="round"></polyline>
      <circle cx="${x(peakIndex)}" cy="${y(peak.totalRevenue)}" r="5" fill="#b45309"></circle>
      <text x="${x(peakIndex)}" y="${y(peak.totalRevenue) - 10}" font-size="12" fill="#92400e" text-anchor="middle">Puncak ${esc(peak.period)}: ${fmtAxis(peak.totalRevenue)}</text>
      ${labels}
    </svg>`;
  els.trendDesc.textContent =
    granularity === "year"
      ? "Pendapatan per tahun dari agregasi MongoDB. Sumbu tegak dalam miliaran satuan amount sumber."
      : "Pendapatan per bulan dari agregasi MongoDB. Titik jingga menandai periode tertinggi. Sumbu tegak dalam miliaran satuan amount sumber.";
}

function renderTopCustomers(rows) {
  els.topBody.innerHTML = rows
    .map(
      (r, i) => `<tr>
        <td>${i + 1}</td>
        <td>${esc(r.customerName)} <span style="color:#6b828d">(${esc(r.customerId)})</span></td>
        <td class="num">${fmt.format(r.transactionCount)}</td>
        <td class="num">${fmt.format(r.totalSpent)}</td>
        <td class="num">${fmt.format(r.avgAmount)}</td>
      </tr>`,
    )
    .join("");
}

function renderInsights(summary, byCategory, trendPoints, topRows) {
  const items = [];
  if (byCategory.length > 1 && summary.totalRevenue > 0) {
    const top = byCategory[0];
    const share = (top.totalRevenue / summary.totalRevenue) * 100;
    items.push(
      `Kategori pendapatan terbesar saat ini ${esc(top.category)} dengan ${fmt.format(top.totalRevenue)} (${share.toLocaleString("id-ID", { maximumFractionDigits: 1 })}% dari total terfilter). Owner dapat memprioritaskan stok dan promosi pada kategori ini.`,
    );
    const last = byCategory[byCategory.length - 1];
    items.push(
      `Kategori terendah ${esc(last.category)} (${fmt.format(last.totalRevenue)}). Selisih terhadap kategori teratas layak dicek penyebabnya, misalnya harga, ketersediaan, atau musim.`,
    );
  } else if (byCategory.length === 1) {
    items.push(
      `Filter kategori aktif pada ${esc(byCategory[0].category)}, jadi grafik kategori hanya menampilkan satu batang. Kosongkan filter kategori untuk membandingkan empat kategori.`,
    );
  }
  if (trendPoints.length > 1) {
    let peak = trendPoints[0];
    for (const p of trendPoints) if (p.totalRevenue > peak.totalRevenue) peak = p;
    items.push(
      `Periode pendapatan tertinggi adalah ${esc(peak.period)} dengan ${fmt.format(peak.totalRevenue)} dari ${fmt.format(peak.transactionCount)} transaksi. Pola musiman pada periode ini dapat menjadi acuan jadwal promosi berikutnya.`,
    );
  }
  if (topRows.length > 0) {
    const t = topRows[0];
    items.push(
      `Pelanggan teratas ${esc(t.customerName)} (${esc(t.customerId)}) menyumbang ${fmt.format(t.totalSpent)} lewat ${fmt.format(t.transactionCount)} transaksi. Segmen pelanggan aktif seperti ini sensitif terhadap program loyalitas.`,
    );
  }
  if (summary.transactionCount > 0) {
    items.push(
      `Rata-rata nilai transaksi terfilter ${fmt.format(summary.avgAmount)} dari ${fmt.format(summary.uniqueCustomers)} pelanggan unik. Kenaikan pelanggan unik tanpa penurunan rata-rata transaksi menandakan pertumbuhan yang sehat.`,
    );
  }
  els.insights.innerHTML = items.map((text) => `<li>${text}</li>`).join("");
}

async function loadDashboard() {
  els.error.hidden = true;
  els.loading.hidden = false;
  els.body.hidden = true;
  try {
    const [summary, byCategory, trend, topCustomers] = await Promise.all([
      fetchJson(`/api/summary?${filterParams()}`),
      fetchJson(`/api/by-category?${filterParams()}`),
      fetchJson(`/api/trend?${filterParams({ granularity: els.granularity.value })}`),
      fetchJson(`/api/top-customers?${filterParams({ limit: 10 })}`),
    ]);

    els.kpiRevenue.textContent = fmt.format(summary.totalRevenue);
    els.kpiCount.textContent = fmt.format(summary.transactionCount);
    els.kpiAvg.textContent = fmt.format(summary.avgAmount);
    els.kpiCustomers.textContent = fmt.format(summary.uniqueCustomers);

    renderCategoryChart(byCategory);
    renderTrendChart(trend.points, trend.granularity);
    renderTopCustomers(topCustomers);
    renderInsights(summary, byCategory, trend.points, topCustomers);

    els.body.hidden = false;
  } catch (err) {
    els.error.hidden = false;
    els.error.textContent = `Gagal memuat dashboard: ${err.message}. Pastikan server backend dan MongoDB berjalan.`;
  } finally {
    els.loading.hidden = true;
  }
}

async function loadHealth() {
  try {
    const health = await fetchJson("/api/health");
    let text = `Koleksi bigdata_transaksi.transactions berisi ${fmt.format(health.count)} dokumen dari MongoDB lokal (service lerd mongo, port 27017).`;
    if (health.count !== 1000000) {
      text += " Jumlah ini bukan dataset penuh 1.000.000 baris. Jalankan importer terhadap berkas penuh untuk menggantinya.";
    } else {
      text += " Jumlah ini sama dengan dataset penuh modul MERN.";
    }
    els.datasetInfo.textContent = text;
  } catch {
    els.datasetInfo.textContent = "Info dataset belum dapat dibaca dari server.";
  }
}

for (const el of [els.category, els.year, els.granularity]) {
  el.addEventListener("change", loadDashboard);
}

loadHealth();
loadDashboard();
