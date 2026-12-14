import { useEffect, useState } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Line,
  LineChart,
  ReferenceDot,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

const CATEGORIES = ["Clothing", "Electronics", "Entertainment", "Food"];
const YEARS = ["2020", "2021", "2022", "2023"];
const CATEGORY_COLORS = {
  Clothing: "#0f766e",
  Electronics: "#2563eb",
  Entertainment: "#b45309",
  Food: "#be185d",
};

const fmtFull = new Intl.NumberFormat("id-ID", { maximumFractionDigits: 0 });
const fmtAxis = (v) =>
  `${new Intl.NumberFormat("id-ID", { maximumFractionDigits: 1 }).format(v / 1e9)} M`;

// API selalu satu origin dengan halaman. BASE_URL mengikuti vite base,
// jadi fetch tetap benar saat aplikasi disajikan di bawah subpath.
const API_BASE = (import.meta.env.BASE_URL || "/").replace(/\/?$/, "/");

async function fetchJson(url) {
  const res = await fetch(API_BASE + url.replace(/^\/+/, ""));
  if (!res.ok) throw new Error(url + " menjawab status " + res.status);
  return res.json();
}

function buildInsights(summary, byCategory, trendPoints, topRows) {
  const items = [];
  if (byCategory.length > 1 && summary && summary.totalRevenue > 0) {
    const top = byCategory[0];
    const share = (top.totalRevenue / summary.totalRevenue) * 100;
    items.push(
      "Kategori pendapatan terbesar saat ini " +
        top.category +
        " dengan " +
        fmtFull.format(top.totalRevenue) +
        " (" +
        share.toLocaleString("id-ID", { maximumFractionDigits: 1 }) +
        "% dari total terfilter). Owner dapat memprioritaskan stok dan promosi pada kategori ini.",
    );
    const last = byCategory[byCategory.length - 1];
    items.push(
      "Kategori terendah " +
        last.category +
        " (" +
        fmtFull.format(last.totalRevenue) +
        "). Selisih terhadap kategori teratas layak dicek penyebabnya, misalnya harga, ketersediaan, atau musim.",
    );
  } else if (byCategory.length === 1) {
    items.push(
      "Filter kategori aktif pada " +
        byCategory[0].category +
        ", jadi grafik kategori hanya menampilkan satu batang. Kosongkan filter kategori untuk membandingkan empat kategori.",
    );
  }
  if (trendPoints.length > 1) {
    let peak = trendPoints[0];
    for (const p of trendPoints) {
      if (p.totalRevenue > peak.totalRevenue) peak = p;
    }
    items.push(
      "Periode pendapatan tertinggi adalah " +
        peak.period +
        " dengan " +
        fmtFull.format(peak.totalRevenue) +
        " dari " +
        fmtFull.format(peak.transactionCount) +
        " transaksi. Pola musiman pada periode ini dapat menjadi acuan jadwal promosi berikutnya.",
    );
  }
  if (topRows.length > 0) {
    const t = topRows[0];
    items.push(
      "Pelanggan teratas " +
        t.customerName +
        " (" +
        t.customerId +
        ") menyumbang " +
        fmtFull.format(t.totalSpent) +
        " lewat " +
        fmtFull.format(t.transactionCount) +
        " transaksi. Segmen pelanggan aktif seperti ini sensitif terhadap program loyalitas.",
    );
  }
  if (summary && summary.transactionCount > 0) {
    items.push(
      "Rata-rata nilai transaksi terfilter " +
        fmtFull.format(summary.avgAmount) +
        " dari " +
        fmtFull.format(summary.uniqueCustomers) +
        " pelanggan unik. Kenaikan pelanggan unik tanpa penurunan rata-rata transaksi menandakan pertumbuhan yang sehat.",
    );
  }
  return items;
}

export default function App() {
  const [category, setCategory] = useState("");
  const [year, setYear] = useState("");
  const [granularity, setGranularity] = useState("month");
  const [health, setHealth] = useState(null);
  const [summary, setSummary] = useState(null);
  const [byCategory, setByCategory] = useState([]);
  const [trendPoints, setTrendPoints] = useState([]);
  const [topCustomers, setTopCustomers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    fetchJson("/api/health")
      .then(setHealth)
      .catch(() => setHealth(null));
  }, []);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      setLoading(true);
      setError("");
      const params = new URLSearchParams();
      if (category) params.set("category", category);
      if (year) params.set("year", year);
      const trendParams = new URLSearchParams(params);
      trendParams.set("granularity", granularity);
      const topParams = new URLSearchParams(params);
      topParams.set("limit", "10");
      try {
        const [nextSummary, nextByCategory, nextTrend, nextTop] =
          await Promise.all([
            fetchJson("/api/summary?" + params.toString()),
            fetchJson("/api/by-category?" + params.toString()),
            fetchJson("/api/trend?" + trendParams.toString()),
            fetchJson("/api/top-customers?" + topParams.toString()),
          ]);
        if (cancelled) return;
        setSummary(nextSummary);
        setByCategory(nextByCategory);
        setTrendPoints(nextTrend.points);
        setTopCustomers(nextTop);
      } catch (err) {
        if (!cancelled) setError(err.message);
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    load();
    return () => {
      cancelled = true;
    };
  }, [category, year, granularity]);

  const peak =
    trendPoints.length > 0
      ? trendPoints.reduce((best, p) =>
          p.totalRevenue > best.totalRevenue ? p : best,
        )
      : null;

  const insights = buildInsights(summary, byCategory, trendPoints, topCustomers);
  const isEmpty = summary !== null && summary.transactionCount === 0;

  const healthText = health
    ? "Koleksi bigdata_transaksi.transactions berisi " +
      fmtFull.format(health.count) +
      " dokumen dari MongoDB lokal (service lerd mongo, port 27017)." +
      (health.count !== 1000000
        ? " Jumlah ini bukan dataset penuh 1.000.000 baris. Jalankan importer terhadap berkas penuh untuk menggantinya."
        : " Jumlah ini sama dengan dataset penuh modul MERN.")
    : "Info dataset belum dapat dibaca dari server.";

  const cardClass =
    "rounded-2xl border border-slate-200 bg-white p-5 shadow-sm";
  const selectClass =
    "mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-sm sm:w-44";

  return (
    <div className="min-h-screen text-slate-900">
      <div className="mx-auto max-w-6xl px-4 sm:px-5">
        <header className="flex flex-wrap items-start justify-between gap-4 pb-2 pt-7">
          <div>
            <h1 className="text-2xl font-bold sm:text-3xl">
              Dashboard Transaksi
            </h1>
            <p className="mt-1.5 max-w-xl text-sm text-slate-600">
              Platform pendukung keputusan bisnis owner berbasis MongoDB,
              data transaksi modul Big Data.
            </p>
          </div>
          <div className="max-w-sm rounded-xl bg-teal-700 px-4 py-3 text-sm leading-relaxed text-white">
            {healthText}
          </div>
        </header>

        <section className={cardClass + " mt-4 flex flex-wrap items-end gap-5"}>
          <label className="flex flex-col text-sm font-semibold text-slate-700">
            Kategori
            <select
              className={selectClass}
              value={category}
              onChange={(e) => setCategory(e.target.value)}
            >
              <option value="">Semua kategori</option>
              {CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </label>
          <label className="flex flex-col text-sm font-semibold text-slate-700">
            Tahun
            <select
              className={selectClass}
              value={year}
              onChange={(e) => setYear(e.target.value)}
            >
              <option value="">Semua tahun</option>
              {YEARS.map((y) => (
                <option key={y} value={y}>
                  {y}
                </option>
              ))}
            </select>
          </label>
          <label className="flex flex-col text-sm font-semibold text-slate-700">
            Tren per
            <select
              className={selectClass}
              value={granularity}
              onChange={(e) => setGranularity(e.target.value)}
            >
              <option value="month">Per bulan</option>
              <option value="year">Per tahun</option>
            </select>
          </label>
          <span className="pb-2 text-sm text-slate-500">
            Filter berlaku untuk semua kartu, grafik, dan tabel.
          </span>
        </section>

        {error && (
          <p className="mt-4 rounded-xl border border-red-300 bg-red-50 px-4 py-3 text-sm text-red-800">
            Gagal memuat dashboard: {error}. Pastikan server backend dan
            MongoDB berjalan.
          </p>
        )}

        {loading && !summary && (
          <p className="py-10 text-center text-slate-600">
            Memuat agregasi dari MongoDB...
          </p>
        )}

        {summary && (
          <main className="pb-2 pt-4">
            {isEmpty && !loading && (
              <p className="mb-4 rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-900">
                Tidak ada data untuk filter terpilih. Coba longgarkan filter
                kategori atau tahun.
              </p>
            )}

            <section className="mb-4 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <article className={cardClass}>
                <h2 className="text-sm font-semibold text-slate-700">
                  Total pendapatan
                </h2>
                <p className="mt-2 break-words text-2xl font-bold">
                  {fmtFull.format(summary.totalRevenue)}
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  Jumlah amount seluruh transaksi terfilter
                </p>
              </article>
              <article className={cardClass}>
                <h2 className="text-sm font-semibold text-slate-700">
                  Jumlah transaksi
                </h2>
                <p className="mt-2 break-words text-2xl font-bold">
                  {fmtFull.format(summary.transactionCount)}
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  Dokumen transaksi yang masuk hitungan
                </p>
              </article>
              <article className={cardClass}>
                <h2 className="text-sm font-semibold text-slate-700">
                  Rata-rata per transaksi
                </h2>
                <p className="mt-2 break-words text-2xl font-bold">
                  {fmtFull.format(summary.avgAmount)}
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  Total pendapatan dibagi jumlah transaksi
                </p>
              </article>
              <article className={cardClass}>
                <h2 className="text-sm font-semibold text-slate-700">
                  Pelanggan unik
                </h2>
                <p className="mt-2 break-words text-2xl font-bold">
                  {fmtFull.format(summary.uniqueCustomers)}
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  customer_id berbeda dalam data terfilter
                </p>
              </article>
            </section>

            <section className="mb-4 grid grid-cols-1 gap-4 lg:grid-cols-3">
              <article className={cardClass + " lg:col-span-2"}>
                <h2 className="text-base font-semibold text-slate-800">
                  Tren pendapatan
                </h2>
                <p className="mb-2 mt-1 text-sm text-slate-500">
                  {granularity === "year"
                    ? "Pendapatan per tahun dari agregasi MongoDB. Sumbu tegak dalam miliaran satuan amount sumber."
                    : "Pendapatan per bulan dari agregasi MongoDB. Titik jingga menandai periode tertinggi. Sumbu tegak dalam miliaran satuan amount sumber."}
                </p>
                {trendPoints.length === 0 ? (
                  <p className="py-8 text-sm text-slate-500">
                    Tidak ada data tren untuk filter ini.
                  </p>
                ) : (
                  <>
                    <ResponsiveContainer width="100%" height={300}>
                      <LineChart data={trendPoints} margin={{ top: 8, right: 12, left: 4, bottom: 4 }}>
                        <CartesianGrid strokeDasharray="3 3" vertical={false} />
                        <XAxis
                          dataKey="period"
                          tick={{ fontSize: 11 }}
                          minTickGap={36}
                        />
                        <YAxis tickFormatter={fmtAxis} width={62} tick={{ fontSize: 11 }} />
                        <Tooltip
                          formatter={(value) => [fmtFull.format(value), "Pendapatan"]}
                        />
                        <Line
                          type="monotone"
                          dataKey="totalRevenue"
                          name="Pendapatan"
                          stroke="#0f766e"
                          strokeWidth={2.5}
                          dot={false}
                          activeDot={{ r: 4 }}
                          isAnimationActive={false}
                        />
                        {peak && (
                          <ReferenceDot
                            x={peak.period}
                            y={peak.totalRevenue}
                            r={6}
                            fill="#b45309"
                            stroke="#ffffff"
                            strokeWidth={2}
                          />
                        )}
                      </LineChart>
                    </ResponsiveContainer>
                    {peak && (
                      <p className="mt-1 text-xs text-amber-800">
                        Puncak {peak.period}: {fmtFull.format(peak.totalRevenue)}{" "}
                        dari {fmtFull.format(peak.transactionCount)} transaksi.
                      </p>
                    )}
                  </>
                )}
              </article>

              <article className={cardClass}>
                <h2 className="text-base font-semibold text-slate-800">
                  Pendapatan per kategori
                </h2>
                <p className="mb-2 mt-1 text-sm text-slate-500">
                  Total amount per kategori, diurutkan terbesar.
                </p>
                {byCategory.length === 0 ? (
                  <p className="py-8 text-sm text-slate-500">
                    Tidak ada data kategori untuk filter ini.
                  </p>
                ) : (
                  <>
                    <ResponsiveContainer width="100%" height={230}>
                      <BarChart
                        data={byCategory}
                        layout="vertical"
                        margin={{ top: 4, right: 12, left: 4, bottom: 4 }}
                      >
                        <XAxis type="number" tickFormatter={fmtAxis} tick={{ fontSize: 11 }} />
                        <YAxis
                          type="category"
                          dataKey="category"
                          width={104}
                          tick={{ fontSize: 12 }}
                        />
                        <Tooltip
                          formatter={(value) => [fmtFull.format(value), "Pendapatan"]}
                        />
                        <Bar
                          dataKey="totalRevenue"
                          name="Pendapatan"
                          barSize={24}
                          radius={[0, 6, 6, 0]}
                          isAnimationActive={false}
                        >
                          {byCategory.map((d) => (
                            <Cell
                              key={d.category}
                              fill={CATEGORY_COLORS[d.category] || "#33505c"}
                            />
                          ))}
                        </Bar>
                      </BarChart>
                    </ResponsiveContainer>
                    <ul className="mt-2 space-y-1 text-xs text-slate-500">
                      {byCategory.map((d) => (
                        <li key={d.category}>
                          {d.category}: {fmtFull.format(d.transactionCount)}{" "}
                          transaksi, rata-rata {fmtFull.format(d.avgAmount)}
                        </li>
                      ))}
                    </ul>
                  </>
                )}
              </article>
            </section>

            <section className="mb-4 grid grid-cols-1 gap-4 lg:grid-cols-3">
              <article className={cardClass + " lg:col-span-2"}>
                <h2 className="text-base font-semibold text-slate-800">
                  Pelanggan teratas
                </h2>
                <p className="mb-3 mt-1 text-sm text-slate-500">
                  Berdasarkan total belanja dalam data terfilter.
                </p>
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[520px] text-sm">
                    <thead>
                      <tr className="border-b border-slate-200 text-left text-xs uppercase tracking-wide text-slate-500">
                        <th className="px-2 py-2">#</th>
                        <th className="px-2 py-2">Pelanggan</th>
                        <th className="px-2 py-2 text-right">Transaksi</th>
                        <th className="px-2 py-2 text-right">Total belanja</th>
                        <th className="px-2 py-2 text-right">Rata-rata</th>
                      </tr>
                    </thead>
                    <tbody>
                      {topCustomers.length === 0 ? (
                        <tr>
                          <td colSpan={5} className="px-2 py-4 text-slate-500">
                            Tidak ada pelanggan untuk filter ini.
                          </td>
                        </tr>
                      ) : (
                        topCustomers.map((r, i) => (
                          <tr key={r.customerId} className="border-b border-slate-100">
                            <td className="px-2 py-2">{i + 1}</td>
                            <td className="px-2 py-2">
                              {r.customerName}{" "}
                              <span className="text-slate-500">({r.customerId})</span>
                            </td>
                            <td className="px-2 py-2 text-right">
                              {fmtFull.format(r.transactionCount)}
                            </td>
                            <td className="px-2 py-2 text-right">
                              {fmtFull.format(r.totalSpent)}
                            </td>
                            <td className="px-2 py-2 text-right">
                              {fmtFull.format(r.avgAmount)}
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </article>

              <article className={cardClass}>
                <h2 className="text-base font-semibold text-slate-800">
                  Catatan untuk owner
                </h2>
                <p className="mb-3 mt-1 text-sm text-slate-500">
                  Temuan langsung dari angka terfilter di halaman ini.
                </p>
                {insights.length === 0 ? (
                  <p className="text-sm text-slate-500">
                    Belum ada catatan untuk filter ini.
                  </p>
                ) : (
                  <ul className="list-disc space-y-2 pl-5 text-sm leading-relaxed">
                    {insights.map((text, i) => (
                      <li key={i}>{text}</li>
                    ))}
                  </ul>
                )}
              </article>
            </section>

            {loading && (
              <p className="pb-4 text-center text-sm text-slate-500">
                Memuat ulang agregasi untuk filter baru...
              </p>
            )}
          </main>
        )}

        <footer className="pb-8 pt-2 text-sm leading-relaxed text-slate-500">
          <p>
            Sumber: koleksi MongoDB <code>bigdata_transaksi.transactions</code>.
            Semua angka dihitung server lewat aggregation pipeline, bukan di
            browser.
          </p>
          <p className="mt-1">
            Dataset tidak mencantumkan satuan mata uang, nilai ditampilkan apa
            adanya dari field <code>amount</code> sumber.
          </p>
          <p className="mt-1">
            Endpoint: <code>GET /api/summary</code>,{" "}
            <code>GET /api/by-category</code>, <code>GET /api/trend</code>,{" "}
            <code>GET /api/top-customers</code>, <code>GET /api/health</code>.
          </p>
        </footer>
      </div>
    </div>
  );
}
