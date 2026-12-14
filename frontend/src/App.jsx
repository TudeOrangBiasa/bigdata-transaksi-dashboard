import { useEffect, useRef, useState } from "react";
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

const BAR_DEFAULT = "#0f766e";
const BAR_RISK = "#e11d48";

const fmtFull = new Intl.NumberFormat("id-ID", { maximumFractionDigits: 0 });
const fmt1 = (v) =>
  new Intl.NumberFormat("id-ID", {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  }).format(v);
const fmtAxis = (v) => {
  if (Math.abs(v) >= 1e6) return `${fmt1(v / 1e6)} jt`;
  if (Math.abs(v) >= 1e3) return `${fmt1(v / 1e3)} rb`;
  return `${v}`;
};
const fmtPrice = (v) =>
  v == null ? "-" : "Rp " + fmtFull.format(v);

// API selalu satu origin dengan halaman. BASE_URL mengikuti vite base,
// jadi fetch tetap benar saat aplikasi disajikan di bawah subpath.
const API_BASE = (import.meta.env.BASE_URL || "/").replace(/\/?$/, "/");

async function fetchJson(url) {
  const res = await fetch(API_BASE + url.replace(/^\/+/, ""));
  if (!res.ok) throw new Error(url + " menjawab status " + res.status);
  return res.json();
}

// Satu registry bagian dashboard. Navbar, id target, dan observer bagian
// aktif semua membaca daftar ini agar tautan dan tujuan tidak pernah meleset.
const SECTIONS = [
  { id: "ringkasan", label: "Ringkasan" },
  { id: "tren-kategori", label: "Tren & Kategori" },
  { id: "produk-penyebab", label: "Produk & Penyebab" },
  { id: "catatan-owner", label: "Catatan Owner" },
  { id: "sumber-data", label: "Sumber Data" },
];

function readInitialFilters() {
  if (typeof window === "undefined") {
    return { category: "", year: "", granularity: "month" };
  }
  const params = new URLSearchParams(window.location.search);
  return {
    category: params.get("category") || "",
    year: params.get("year") || "",
    granularity: params.get("granularity") === "year" ? "year" : "month",
  };
}

function prefersReducedMotion() {
  return (
    typeof window !== "undefined" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches
  );
}

function buildInsights(summary, byCategory, trendPoints, topProducts, badReasons) {
  const items = [];
  if (summary && summary.totalReviews > 0) {
    items.push(
      "Dari " + fmtFull.format(summary.totalReviews) + " review, " +
      fmt1(summary.positiveShare) + "% teks terklasifikasi leksikon bersentimen positif " +
      "dan hanya " + fmt1(summary.lowRatingShare) + "% review memberi rating 1 sampai 2. " +
      "Mayoritas pembeli puas, masalah terkonsentrasi pada sebagian kecil review.",
    );
  }
  if (byCategory.length > 0) {
    const top = byCategory[0];
    items.push(
      "Kategori dengan review terbanyak adalah " + top.label + " (" +
      fmtFull.format(top.reviewCount) + " review, " + fmt1(top.positiveShare) +
      "% positif). Volume besar seperti ini paling menentukan persepsi publik terhadap toko.",
    );
    const risky = byCategory
      .filter((c) => c.reviewCount >= 1000)
      .reduce(
        (worst, c) => (!worst || c.lowRatingShare > worst.lowRatingShare ? c : worst),
        null,
      );
    if (risky && risky.lowRatingShare > 0) {
      items.push(
        "Kategori yang perlu perhatian khusus: " + risky.label + " dengan " +
        fmt1(risky.lowRatingShare) + "% rating rendah. Periksa kualitas, kemasan, " +
        "dan deskripsi produk di kategori ini sebelum menambah stok.",
      );
    }
  }
  if (badReasons && badReasons.reasons.length > 0) {
    const r = badReasons.reasons[0];
    items.push(
      "Alasan rating rendah yang paling sering muncul adalah \"" + r.reason +
      "\" (" + fmtFull.format(r.count) + " review, " + fmt1(r.share) +
      "% dari review rating 1 sampai 2). Perbaiki penyebab yang satu ini dulu, " +
      "dampaknya paling besar dibanding alasan lain.",
    );
  }
  if (trendPoints.length > 1) {
    const peak = trendPoints.reduce((best, p) =>
      p.reviewCount > best.reviewCount ? p : best,
    );
    items.push(
      "Periode dengan review terbanyak adalah " + peak.period + " (" +
      fmtFull.format(peak.reviewCount) + " review, rata-rata rating " +
      fmt1(peak.avgRating) + "). Lonjakan volume seperti ini biasanya mengikuti " +
      "promo atau produk viral, pastikan stok dan balasan chat siap saat periode serupa berulang.",
    );
  }
  if (topProducts.length > 0) {
    const t = topProducts[0];
    items.push(
      "Produk paling banyak direview: " + t.productName + " (" +
      fmtFull.format(t.reviewCount) + " review, rata-rata rating " + fmt1(t.avgRating) +
      "). Produk bervolume tinggi sebaiknya menjadi prioritas pengecekan kualitas berkala.",
    );
  }
  if (summary && summary.totalReviews > 0) {
    items.push(
      "Penjual membalas " + fmt1(summary.sellerResponseRate) +
      "% review. Meningkatkan rasio balasan, terutama pada review rating rendah, " +
      "biasanya menaikkan kepercayaan pembeli berikutnya.",
    );
  }
  return items;
}

export default function App() {
  const [category, setCategory] = useState(() => readInitialFilters().category);
  const [year, setYear] = useState(() => readInitialFilters().year);
  const [granularity, setGranularity] = useState(
    () => readInitialFilters().granularity,
  );
  const [filters, setFilters] = useState({ categories: [], years: [] });
  const [health, setHealth] = useState(null);
  const [summary, setSummary] = useState(null);
  const [byCategory, setByCategory] = useState([]);
  const [trendPoints, setTrendPoints] = useState([]);
  const [topProducts, setTopProducts] = useState([]);
  const [badReasons, setBadReasons] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [reloadTick, setReloadTick] = useState(0);
  const [activeSectionId, setActiveSectionId] = useState(SECTIONS[0].id);
  const [showBackToTop, setShowBackToTop] = useState(false);
  const [filterCardVisible, setFilterCardVisible] = useState(true);
  const filterCardRef = useRef(null);
  const navLinksRef = useRef(null);

  useEffect(() => {
    fetchJson("/api/health")
      .then(setHealth)
      .catch(() => setHealth(null));
    fetchJson("/api/filters")
      .then(setFilters)
      .catch(() => setFilters({ categories: [], years: [] }));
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
        const [nextSummary, nextByCategory, nextTrend, nextTop, nextBad] =
          await Promise.all([
            fetchJson("/api/summary?" + params.toString()),
            fetchJson("/api/by-category?" + params.toString()),
            fetchJson("/api/trend?" + trendParams.toString()),
            fetchJson("/api/top-products?" + topParams.toString()),
            fetchJson("/api/bad-reasons?" + params.toString()),
          ]);
        if (cancelled) return;
        setSummary(nextSummary);
        setByCategory(nextByCategory);
        setTrendPoints(nextTrend.points);
        setTopProducts(nextTop);
        setBadReasons(nextBad);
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
  }, [category, year, granularity, reloadTick]);

  // Filter ikut URL sebagai query string agar tautan terfilter bisa dibagikan
  // dan refresh tidak kehilangan pilihan. replaceState dipakai supaya riwayat
  // tombol Back browser tidak menumpuk setiap kali filter diganti.
  useEffect(() => {
    const params = new URLSearchParams();
    if (category) params.set("category", category);
    if (year) params.set("year", year);
    if (granularity === "year") params.set("granularity", "year");
    const qs = params.toString();
    window.history.replaceState(
      null,
      "",
      window.location.pathname + (qs ? "?" + qs : "") + window.location.hash,
    );
  }, [category, year, granularity]);

  // Nilai dari URL manual bisa tidak ada di daftar server. Buang yang tidak
  // valid supaya select dan angka yang tampil tidak saling bertentangan.
  useEffect(() => {
    if (
      filters.categories.length > 0 &&
      category &&
      !filters.categories.some((c) => c.slug === category)
    ) {
      setCategory("");
    }
    if (
      filters.years.length > 0 &&
      year &&
      !filters.years.some((y) => String(y) === year)
    ) {
      setYear("");
    }
  }, [filters, category, year]);

  // Bagian aktif untuk penanda aria-current pada navbar. Observer dipasang
  // setelah data pertama ada karena <main> baru dirender saat summary tiba.
  useEffect(() => {
    if (!summary) return undefined;
    const targets = SECTIONS.map((s) => document.getElementById(s.id)).filter(
      Boolean,
    );
    if (targets.length === 0) return undefined;
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) setActiveSectionId(entry.target.id);
        }
      },
      { rootMargin: "-30% 0px -60% 0px", threshold: 0 },
    );
    targets.forEach((el) => observer.observe(el));
    return () => observer.disconnect();
  }, [summary]);

  useEffect(() => {
    function onScroll() {
      setShowBackToTop(window.scrollY > 360);
    }
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  // Tombol Reset di navbar hanya muncul saat kartu filter sudah tergulir
  // keluar layar, supaya pada posisi atas hanya ada satu tombol Reset yang
  // terlihat dan konteks filter tidak dobel.
  useEffect(() => {
    const el = filterCardRef.current;
    if (!el) return undefined;
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) setFilterCardVisible(entry.isIntersecting);
      },
      { threshold: 0 },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  // Pil bagian aktif selalu terlihat penuh di navbar mobile yang bisa
  // digeser horizontal, tanpa menggeser halaman secara vertikal.
  useEffect(() => {
    const container = navLinksRef.current;
    if (!container) return;
    const link = container.querySelector(`a[href="#${activeSectionId}"]`);
    if (!link) return;
    container.scrollTo({
      left: link.offsetLeft - (container.clientWidth - link.offsetWidth) / 2,
      behavior: prefersReducedMotion() ? "auto" : "smooth",
    });
  }, [activeSectionId]);

  const peak =
    trendPoints.length > 0
      ? trendPoints.reduce((best, p) =>
          p.reviewCount > best.reviewCount ? p : best,
        )
      : null;

  const insights = buildInsights(
    summary, byCategory, trendPoints, topProducts, badReasons,
  );
  const isEmpty = summary !== null && summary.totalReviews === 0;
  const riskyCategory = byCategory
    .filter((c) => c.reviewCount >= 1000)
    .reduce(
      (worst, c) => (!worst || c.lowRatingShare > worst.lowRatingShare ? c : worst),
      null,
    );

  const healthText = health
    ? "Dataset Tokopedia berisi " + fmtFull.format(health.products) +
      " produk dan " + fmtFull.format(health.reviews) +
      " review di MongoDB."
    : "Info dataset belum dapat dibaca dari server.";

  const hasActiveFilter = Boolean(category || year || granularity === "year");
  function resetFilters() {
    setCategory("");
    setYear("");
    setGranularity("month");
  }
  function clearFilter(kind) {
    if (kind === "category") setCategory("");
    if (kind === "year") setYear("");
    if (kind === "granularity") setGranularity("month");
  }
  const activeCategory = filters.categories.find((c) => c.slug === category);
  const activeChips = [
    ...(category
      ? [{ kind: "category", label: "Kategori: " + (activeCategory ? activeCategory.label : category) }]
      : []),
    ...(year ? [{ kind: "year", label: "Tahun: " + year }] : []),
    ...(granularity === "year"
      ? [{ kind: "granularity", label: "Tren per tahun" }]
      : []),
  ];
  const navFilterText = activeChips
    .map((chip) => chip.label.replace(/^(Kategori|Tahun): /, ""))
    .join(" · ");

  const scrollToTop = () =>
    window.scrollTo({
      top: 0,
      behavior: prefersReducedMotion() ? "auto" : "smooth",
    });

  const cardClass =
    "rounded-2xl border border-slate-200 bg-white p-5 shadow-sm";
  const selectClass =
    "mt-1.5 min-h-[44px] w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-sm sm:w-52";

  const navLinkClass = (id) =>
    "inline-flex min-h-[44px] shrink-0 items-center rounded-full px-3 text-sm font-medium " +
    (activeSectionId === id
      ? "bg-teal-700 text-white"
      : "text-slate-700 hover:bg-slate-100");

  return (
    <div className="min-h-screen text-slate-900">
      <a
        href="#konten-utama"
        className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-50 focus:rounded-lg focus:bg-teal-700 focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-white"
      >
        Lewati ke konten utama
      </a>
      <nav
        aria-label="Navigasi bagian"
        className="sticky top-0 z-40 border-b border-slate-200 bg-white/95 shadow-sm backdrop-blur"
      >
        <div className="mx-auto flex h-14 max-w-6xl items-center gap-2 px-4 sm:px-5">
          <span className="hidden shrink-0 text-sm font-bold text-teal-800 md:inline">
            Sentimen Tokopedia
          </span>
          <div ref={navLinksRef} className="flex flex-1 items-center gap-1 overflow-x-auto">
            {SECTIONS.map((section) => (
              <a
                key={section.id}
                href={"#" + section.id}
                aria-current={
                  activeSectionId === section.id ? "location" : undefined
                }
                onClick={() => setActiveSectionId(section.id)}
                className={navLinkClass(section.id)}
              >
                {section.label}
              </a>
            ))}
          </div>
          {hasActiveFilter && !filterCardVisible && (
            <>
              <span className="hidden max-w-44 truncate text-xs text-slate-600 lg:inline">
                {navFilterText}
              </span>
              <button
                type="button"
                onClick={resetFilters}
                className="inline-flex min-h-[44px] shrink-0 items-center rounded-lg border border-teal-700 px-3 text-sm font-semibold text-teal-800 hover:bg-teal-50"
              >
                Reset filter
              </button>
            </>
          )}
        </div>
      </nav>
      <div className="mx-auto max-w-6xl px-4 sm:px-5">
        <header className="flex flex-wrap items-start justify-between gap-4 pb-2 pt-7">
          <div>
            <h1 className="text-2xl font-bold sm:text-3xl">
              Dashboard Sentimen Review Tokopedia
            </h1>
            <p className="mt-1.5 max-w-xl text-sm text-slate-600">
              Membantu owner membaca kepuasan pembeli dari 1,3 juta review
              produk dan menemukan masalah yang perlu diperbaiki lebih dulu.
            </p>
          </div>
          <div className="max-w-sm rounded-xl border border-teal-200 bg-teal-50 px-4 py-3 text-sm leading-relaxed text-teal-900">
            {healthText}
          </div>
        </header>

        <section ref={filterCardRef} className={cardClass + " mt-4 flex flex-wrap items-end gap-5"}>
          <label className="flex w-full flex-col text-sm font-semibold text-slate-700 sm:w-auto">
            Kategori
            <select
              className={selectClass}
              value={category}
              onChange={(e) => setCategory(e.target.value)}
            >
              <option value="">Semua kategori</option>
              {filters.categories.map((c) => (
                <option key={c.slug} value={c.slug}>
                  {c.label}
                </option>
              ))}
            </select>
          </label>
          <label className="flex w-full flex-col text-sm font-semibold text-slate-700 sm:w-auto">
            Tahun review
            <select
              className={selectClass}
              value={year}
              onChange={(e) => setYear(e.target.value)}
            >
              <option value="">Semua tahun</option>
              {filters.years.map((y) => (
                <option key={y} value={y}>
                  {y}
                </option>
              ))}
            </select>
          </label>
          <label className="flex w-full flex-col text-sm font-semibold text-slate-700 sm:w-auto">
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
            Berlaku untuk semua kartu dan grafik.
          </span>
          <button
            type="button"
            onClick={resetFilters}
            disabled={!hasActiveFilter}
            className="inline-flex min-h-[44px] items-center rounded-lg border border-teal-700 px-4 text-sm font-semibold text-teal-800 hover:bg-teal-50 disabled:cursor-not-allowed disabled:border-slate-300 disabled:text-slate-400 disabled:hover:bg-transparent"
          >
            Reset filter
          </button>
          {activeChips.length > 0 && (
            <div
              className="flex basis-full flex-wrap items-center gap-2"
              aria-label="Filter aktif"
            >
              <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                Aktif
              </span>
              {activeChips.map((chip) => (
                <span
                  key={chip.kind}
                  className="inline-flex min-h-[44px] items-center gap-1 rounded-full border border-teal-200 bg-teal-50 py-1 pl-3 pr-1 text-sm text-teal-900"
                >
                  {chip.label}
                  <button
                    type="button"
                    onClick={() => clearFilter(chip.kind)}
                    aria-label={"Hapus filter " + chip.label}
                    className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-full text-base font-bold text-teal-800 hover:bg-teal-100"
                  >
                    ×
                  </button>
                </span>
              ))}
            </div>
          )}
        </section>

        {loading && summary && (
          <p role="status" className="mt-3 text-sm text-slate-600">
            Memuat ulang agregasi untuk filter baru...
          </p>
        )}

        {error && (
          <div
            role="alert"
            className="mt-4 flex flex-wrap items-center gap-3 rounded-xl border border-red-300 bg-red-50 px-4 py-3 text-sm text-red-800"
          >
            <p className="flex-1">
              Gagal memuat dashboard: {error}. Pastikan server backend dan
              MongoDB berjalan.
            </p>
            <button
              type="button"
              onClick={() => setReloadTick((tick) => tick + 1)}
              className="inline-flex min-h-[44px] items-center rounded-lg border border-red-400 bg-white px-3 font-semibold text-red-800 hover:bg-red-100"
            >
              Coba muat ulang
            </button>
          </div>
        )}

        <main id="konten-utama" tabIndex={-1} className="pb-2 pt-4">
          {loading && !summary && (
            <div role="status" aria-label="Memuat agregasi review dari MongoDB" className="pt-2">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4" aria-hidden="true">
                {[0, 1, 2, 3].map((i) => (
                  <div key={i} className="h-28 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm motion-safe:animate-pulse">
                    <div className="h-3 w-24 rounded bg-slate-200" />
                    <div className="mt-3 h-7 w-20 rounded bg-slate-200" />
                  </div>
                ))}
              </div>
              <p className="py-6 text-center text-slate-600">
                Memuat agregasi review dari MongoDB...
              </p>
            </div>
          )}

          {summary && (<>
            {isEmpty && !loading && (
              <div
                role="status"
                className="mb-4 flex flex-wrap items-center gap-3 rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-900"
              >
                <p className="flex-1">
                  Tidak ada review untuk filter terpilih. Coba longgarkan filter
                  kategori atau tahun.
                </p>
                <button
                  type="button"
                  onClick={resetFilters}
                  className="inline-flex min-h-[44px] items-center rounded-lg border border-amber-500 bg-white px-3 font-semibold text-amber-900 hover:bg-amber-100"
                >
                  Reset filter
                </button>
              </div>
            )}

            <section
              id="ringkasan"
              className="mb-4 grid scroll-mt-20 grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4"
            >
              <article className={cardClass}>
                <h2 className="text-xs font-semibold uppercase tracking-wide text-slate-600">
                  Total review
                </h2>
                <p className="mt-2 break-words text-[28px] font-bold tabular-nums">
                  {fmtFull.format(summary.totalReviews)}
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  Dari {fmtFull.format(summary.distinctProducts)} produk yang
                  punya review dalam filter ini
                </p>
              </article>
              <article className={cardClass}>
                <h2 className="text-xs font-semibold uppercase tracking-wide text-slate-600">
                  Rata-rata rating
                </h2>
                <p className="mt-2 break-words text-[28px] font-bold tabular-nums">
                  {fmt1(summary.avgRating)}
                  <span className="text-base font-semibold text-slate-500"> / 5</span>
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  Dihitung dari seluruh {fmtFull.format(summary.totalReviews)}{" "}
                  review dalam filter ini, termasuk yang tanpa teks.
                </p>
              </article>
              <article className={cardClass}>
                <h2 className="text-xs font-semibold uppercase tracking-wide text-slate-600">
                  Review positif
                </h2>
                <p className="mt-2 break-words text-[28px] font-bold tabular-nums text-teal-800">
                  {fmt1(summary.positiveShare)}%
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  Dari {fmtFull.format(summary.sentimentClassified || 0)} review
                  terklasifikasi leksikon. Skor rata-rata{" "}
                  {fmt1(summary.avgSentimentScore)} adalah selisih hit kata
                  positif dan negatif per review, bukan skala 0 sampai 5.
                </p>
              </article>
              <article className={cardClass}>
                <h2 className="text-xs font-semibold uppercase tracking-wide text-slate-600">
                  Rating rendah (1-2)
                </h2>
                <p className="mt-2 break-words text-[28px] font-bold tabular-nums text-rose-700">
                  {fmtFull.format(summary.lowRatingReviews)}
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  {fmt1(summary.lowRatingShare)}% dari total review, sumber
                  keluhan utama ada di panel bawah
                </p>
              </article>
            </section>

            <section
              id="tren-kategori"
              className="mb-4 grid scroll-mt-20 grid-cols-1 gap-4 lg:grid-cols-3"
            >
              <article className={cardClass + " lg:col-span-2"}>
                <h2 className="text-base font-semibold text-slate-800">
                  Tren review
                </h2>
                <p className="mb-2 mt-1 text-sm text-slate-500">
                  Jumlah review per {granularity === "year" ? "tahun" : "bulan"}.
                  Garis merah muda adalah review rating rendah di periode yang sama.
                  Titik jingga menandai volume review tertinggi. Periode
                  paling akhir terpotong karena dataset adalah snapshot scrape.
                </p>
                {trendPoints.length === 0 ? (
                  <p className="py-8 text-sm text-slate-500">
                    Tidak ada data tren untuk filter ini.
                  </p>
                ) : (
                  <>
                    <div className="mb-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-600" aria-hidden="true">
                      <span className="inline-flex items-center gap-1.5">
                        <span className="h-0.5 w-5 rounded bg-[#0f766e]" /> Total review
                      </span>
                      <span className="inline-flex items-center gap-1.5">
                        <span className="h-0.5 w-5 rounded bg-[#e11d48]" /> Rating rendah
                      </span>
                      <span className="inline-flex items-center gap-1.5">
                        <span className="h-2.5 w-2.5 rounded-full bg-[#b45309]" /> Puncak volume
                      </span>
                    </div>
                    <div role="img" aria-label={`Grafik tren review per periode. Periode terbanyak ${peak ? peak.period + " dengan " + fmtFull.format(peak.reviewCount) + " review" : "tidak tersedia"}.`}>
                    <ResponsiveContainer width="100%" height={300}>
                      <LineChart data={trendPoints} margin={{ top: 8, right: 12, left: 4, bottom: 4 }}>
                        <CartesianGrid strokeDasharray="3 3" vertical={false} />
                        <XAxis dataKey="period" tick={{ fontSize: 11 }} minTickGap={36} />
                        <YAxis tickFormatter={fmtAxis} width={62} tick={{ fontSize: 11 }} />
                        <Tooltip
                          formatter={(value, name) => [fmtFull.format(value), name]}
                        />
                        <Line
                          type={trendPoints.length <= 2 ? "linear" : "monotone"}
                          dataKey="reviewCount"
                          name="Total review"
                          stroke="#0f766e"
                          strokeWidth={2.5}
                          dot={trendPoints.length <= 2 ? { r: 3 } : false}
                          activeDot={{ r: 4 }}
                          isAnimationActive={false}
                        />
                        <Line
                          type="monotone"
                          dataKey="lowRating"
                          name="Rating rendah"
                          stroke="#e11d48"
                          strokeWidth={1.75}
                          dot={false}
                          activeDot={{ r: 3 }}
                          isAnimationActive={false}
                        />
                        {peak && (
                          <ReferenceDot
                            x={peak.period}
                            y={peak.reviewCount}
                            r={6}
                            fill="#b45309"
                            stroke="#ffffff"
                            strokeWidth={2}
                          />
                        )}
                      </LineChart>
                    </ResponsiveContainer>
                    </div>
                    {trendPoints.length === 1 && (
                      <p className="mt-1 text-xs text-slate-500">
                        Hanya satu periode dalam filter ini, jadi tren digambar sebagai satu titik.
                      </p>
                    )}
                    {peak && (
                      <p className="mt-1 text-xs text-amber-800">
                        Puncak {peak.period}: {fmtFull.format(peak.reviewCount)} review,
                        rata-rata rating {fmt1(peak.avgRating)}.
                      </p>
                    )}
                  </>
                )}
              </article>

              <article className={cardClass}>
                <h2 className="text-base font-semibold text-slate-800">
                  Review per kategori
                </h2>
                <p className="mb-2 mt-1 text-sm text-slate-500">
                  Kategori induk dengan review terbanyak dalam filter ini.
                </p>
                {byCategory.length === 1 && (
                  <p className="mb-2 text-xs text-slate-500">
                    Hanya satu kategori yang tersisa dalam filter ini.
                  </p>
                )}
                {byCategory.length === 0 ? (
                  <p className="py-8 text-sm text-slate-500">
                    Tidak ada data kategori untuk filter ini.
                  </p>
                ) : (
                  <>
                    <div role="img" aria-label={`Grafik batang review per kategori. Kategori terbanyak ${byCategory[0] ? byCategory[0].label + " dengan " + fmtFull.format(byCategory[0].reviewCount) + " review" : "tidak tersedia"}.`}>
                    <ResponsiveContainer width="100%" height={230}>
                      <BarChart
                        data={byCategory.slice(0, 8)}
                        layout="vertical"
                        margin={{ top: 4, right: 12, left: 4, bottom: 4 }}
                      >
                        <XAxis type="number" tickFormatter={fmtAxis} tick={{ fontSize: 11 }} />
                        <YAxis
                          type="category"
                          dataKey="label"
                          width={104}
                          tick={{ fontSize: 12 }}
                        />
                        <Tooltip formatter={(value) => [fmtFull.format(value), "Review"]} />
                        <Bar
                          dataKey="reviewCount"
                          name="Review"
                          barSize={20}
                          radius={[0, 6, 6, 0]}
                          isAnimationActive={false}
                        >
                          {byCategory.slice(0, 8).map((d) => (
                            <Cell
                              key={d.category}
                              fill={
                                riskyCategory && d.category === riskyCategory.category
                                  ? BAR_RISK
                                  : BAR_DEFAULT
                              }
                            />
                          ))}
                        </Bar>
                      </BarChart>
                    </ResponsiveContainer>
                    </div>
                    <ul className="mt-2 space-y-1 text-xs text-slate-500">
                      {byCategory.slice(0, 4).map((d) => (
                        <li key={d.category}>
                          {d.label}: rating {fmt1(d.avgRating)}, {fmt1(d.positiveShare)}% positif,{" "}
                          {fmt1(d.lowRatingShare)}% rating rendah
                        </li>
                      ))}
                    </ul>
                  </>
                )}
              </article>
            </section>

            <section
              id="produk-penyebab"
              className="mb-4 grid scroll-mt-20 grid-cols-1 gap-4 lg:grid-cols-3"
            >
              <article className={cardClass + " lg:col-span-2"}>
                <h2 className="text-base font-semibold text-slate-800">
                  Produk paling banyak direview
                </h2>
                <p className="mb-3 mt-1 text-sm text-slate-500">
                  Volume review terbesar dalam filter ini, lengkap dengan
                  kualitas rating dan sentimen teksnya. Kolom Positif dihitung
                  dari review berteks yang terklasifikasi sentimen leksikon.
                </p>
                <p className="mb-2 text-xs text-slate-500 sm:hidden">
                  Geser tabel ke samping untuk melihat harga dan sentimen lengkap.
                </p>
                <div
                  className="overflow-x-auto"
                  tabIndex={0}
                  aria-label="Tabel produk paling banyak direview, geser ke samping di layar kecil"
                >
                  <table className="w-full min-w-[640px] text-sm">
                    <thead>
                      <tr className="border-b border-slate-200 text-left text-xs uppercase tracking-wide text-slate-500">
                        <th className="px-2 py-2">#</th>
                        <th className="px-2 py-2">Produk</th>
                        <th className="px-2 py-2 text-right">Harga</th>
                        <th className="px-2 py-2 text-right">Review</th>
                        <th className="px-2 py-2 text-right">Rating</th>
                        <th className="px-2 py-2 text-right">Positif</th>
                      </tr>
                    </thead>
                    <tbody>
                      {topProducts.length === 0 ? (
                        <tr>
                          <td colSpan={6} className="px-2 py-4 text-slate-500">
                            Tidak ada produk untuk filter ini.
                          </td>
                        </tr>
                      ) : (
                        topProducts.map((r, i) => (
                          <tr key={r.productId} className="border-b border-slate-100">
                            <td className="px-2 py-2">{i + 1}</td>
                            <td className="max-w-[280px] px-2 py-2">
                              <span className="line-clamp-2" title={r.productName}>{r.productName}</span>
                              <span className="block text-xs text-slate-500">{r.label}</span>
                            </td>
                            <td className="whitespace-nowrap px-2 py-2 text-right tabular-nums">
                              {fmtPrice(r.priceIdr)}
                            </td>
                            <td className="px-2 py-2 text-right tabular-nums">
                              {fmtFull.format(r.reviewCount)}
                            </td>
                            <td className="px-2 py-2 text-right tabular-nums">{fmt1(r.avgRating)}</td>
                            <td className="px-2 py-2 text-right tabular-nums">
                              {fmt1(r.positiveShare)}%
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
                  Penyebab rating rendah
                </h2>
                <p className="mb-3 mt-1 text-sm text-slate-500">
                  Alasan terstruktur dari review rating 1 sampai 2
                  ({fmtFull.format(badReasons?.totalLowRating || 0)} review).
                </p>
                {!badReasons || badReasons.reasons.length === 0 ? (
                  <p className="text-sm text-slate-500">
                    Tidak ada alasan rating rendah untuk filter ini.
                  </p>
                ) : (
                  <>
                  <ul className="space-y-3">
                    {badReasons.reasons.slice(0, 6).map((r) => (
                      <li key={r.reason}>
                        <div className="flex items-baseline justify-between gap-2 text-sm">
                          <span className="font-medium">{r.reason}</span>
                          <span className="whitespace-nowrap text-slate-500">
                            {fmtFull.format(r.count)} ({fmt1(r.share)}%)
                          </span>
                        </div>
                        <div className="mt-1 h-2 rounded-full bg-slate-100">
                          <div
                            className="h-2 rounded-full bg-[#e11d48]"
                            style={{
                              width: `${(r.count / badReasons.reasons[0].count) * 100}%`,
                            }}
                          />
                        </div>
                      </li>
                    ))}
                  </ul>
                  <p className="mt-3 text-xs text-slate-500">
                    Panjang batang relatif terhadap penyebab terbanyak dalam
                    filter ini. Angka dan persentase tetap dihitung dari seluruh
                    review rating 1 sampai 2.
                  </p>
                </>
              )}
              </article>
            </section>

            <section id="catatan-owner" className="mb-4 scroll-mt-20">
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

          </>)}
        </main>

        <footer
          id="sumber-data"
          className="scroll-mt-20 border-t border-slate-200 pb-24 pt-4 text-sm leading-relaxed text-slate-600"
        >
          <p>
            Sumber: dataset Kaggle <code>musabiam/tokopedia-product-and-review-dataset</code>{" "}
            (5.553 produk, 1.346.623 review, scrape 2025, untuk riset dan
            pendidikan). Semua angka dihitung server lewat aggregation
            pipeline MongoDB, bukan di browser.
          </p>
          <p className="mt-1">
            Sentimen teks dihitung dengan leksikon Bahasa Indonesia berbasis
            rule di server saat import. Review tanpa teks tidak diberi label
            sentimen dan dikeluarkan dari denominator persentase positif.
          </p>
          <p className="mt-1 break-words text-xs">
            Endpoint: <code>GET /api/summary</code>,{" "}
            <code>GET /api/by-category</code>, <code>GET /api/trend</code>,{" "}
            <code>GET /api/top-products</code>, <code>GET /api/bad-reasons</code>,{" "}
            <code>GET /api/filters</code>, <code>GET /api/health</code>.
          </p>
        </footer>
      </div>
      {showBackToTop && (
        <button
          type="button"
          onClick={scrollToTop}
          aria-label="Kembali ke atas"
          className="fixed bottom-4 right-4 z-40 inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-full bg-teal-700 px-4 text-sm font-semibold text-white shadow-lg hover:bg-teal-800"
        >
          ↑ Atas
        </button>
      )}
    </div>
  );
}
