import { Fragment, useEffect, useRef, useState } from "react";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Separator } from "@/components/ui/separator";
import { Skeleton } from "@/components/ui/skeleton";
import { Spinner } from "@/components/ui/spinner";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Textarea } from "@/components/ui/textarea";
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

async function fetchJson(url, options) {
  const res = await fetch(API_BASE + url.replace(/^\/+/, ""), options);
  if (!res.ok) throw new Error(url + " menjawab status " + res.status);
  return res.json();
}

// Satu registry bagian dashboard. Navbar, id target, dan observer bagian
// aktif semua membaca daftar ini agar tautan dan tujuan tidak pernah meleset.
const SECTIONS = [
  { id: "ringkasan", label: "Ringkasan" },
  { id: "tren-kategori", label: "Tren & Kategori" },
  { id: "produk-penyebab", label: "Produk & Penyebab" },
  { id: "catatan-owner", label: "Temuan" },
  { id: "catatan-pengguna", label: "Catatan Saya" },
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
  const risky = byCategory
    .filter((c) => c.reviewCount >= 1000)
    .reduce(
      (worst, c) => (!worst || c.lowRatingShare > worst.lowRatingShare ? c : worst),
      null,
    );
  if (risky && risky.lowRatingShare > 0) {
    items.push(
      "Prioritas kategori: " + risky.label + " (" +
      fmt1(risky.lowRatingShare) + "% rating rendah). Audit kualitas, kemasan, " +
      "dan deskripsi sebelum restok.",
    );
  }
  if (badReasons && badReasons.reasons.length > 0) {
    const r = badReasons.reasons[0];
    items.push(
      "Keluhan utama: " + r.reason + " (" + fmtFull.format(r.count) +
      " review, " + fmt1(r.share) + "% dari rating 1-2). Selesaikan masalah ini lebih dulu.",
    );
  }
  if (summary && summary.totalReviews > 0) {
    items.push(
      "Rasio balasan penjual: " + fmt1(summary.sellerResponseRate) +
      "%. Prioritaskan membalas review rating 1-2.",
    );
    items.push(
      "Dari " + fmtFull.format(summary.totalReviews) + " review, " +
      fmt1(summary.positiveShare) + "% positif dan " +
      fmt1(summary.lowRatingShare) + "% rating 1-2.",
    );
  }
  if (byCategory.length > 0) {
    const top = byCategory[0];
    items.push(
      top.label + " paling banyak dibicarakan (" +
      fmtFull.format(top.reviewCount) + " review, " + fmt1(top.positiveShare) + "% positif).",
    );
  }
  if (trendPoints.length > 1) {
    const peak = trendPoints.reduce((best, p) =>
      p.reviewCount > best.reviewCount ? p : best,
    );
    items.push(
      "Periode teramai " + peak.period + " (" +
      fmtFull.format(peak.reviewCount) + " review, rating " +
      fmt1(peak.avgRating) + "). Siapkan stok dan balasan saat volume naik.",
    );
  }
  if (topProducts.length > 0) {
    const t = topProducts[0];
    items.push(
      "Produk teramai: " + t.productName + " (" +
      fmtFull.format(t.reviewCount) + " review, rating " + fmt1(t.avgRating) + ").",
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
  const [productQuery, setProductQuery] = useState("");
  const [debouncedProductQuery, setDebouncedProductQuery] = useState("");
  const [productSort, setProductSort] = useState("reviewCount_desc");
  const [productsPage, setProductsPage] = useState(1);
  const [productsData, setProductsData] = useState([]);
  const [productsTotal, setProductsTotal] = useState(0);
  const [productsTotalPages, setProductsTotalPages] = useState(0);
  const [savedPresets, setSavedPresets] = useState([]);
  const [presetName, setPresetName] = useState("");
  const [showPresetForm, setShowPresetForm] = useState(false);
  const [presetError, setPresetError] = useState("");
  const [annotationsByProduct, setAnnotationsByProduct] = useState({});
  const [productLabels, setProductLabels] = useState({});
  const [annotationsByCategory, setAnnotationsByCategory] = useState({});
  const [annotationForm, setAnnotationForm] = useState(null);
  const [annotationPanel, setAnnotationPanel] = useState([]);
  const [annotationTotal, setAnnotationTotal] = useState(0);
  const [annotationPage, setAnnotationPage] = useState(1);
  const [annotationStatus, setAnnotationStatus] = useState("");
  const [annotationWatchedOnly, setAnnotationWatchedOnly] = useState(false);
  const [annotationQuery, setAnnotationQuery] = useState("");
  const [confirmDialog, setConfirmDialog] = useState(null);
  const [actionMessage, setActionMessage] = useState("");
  const [annotationRefreshTick, setAnnotationRefreshTick] = useState(0);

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

  useEffect(() => {
    const t = setTimeout(() => {
      setDebouncedProductQuery(productQuery.trim());
      setProductsPage(1);
    }, 300);
    return () => clearTimeout(t);
  }, [productQuery]);

  useEffect(() => {
    setProductsPage(1);
  }, [category, year, productSort]);

  useEffect(() => {
    let cancelled = false;
    const params = new URLSearchParams();
    if (debouncedProductQuery) params.set("q", debouncedProductQuery);
    if (category) params.set("category", category);
    if (year) params.set("year", year);
    params.set("sort", productSort);
    params.set("page", String(productsPage));
    params.set("pageSize", "10");
    fetchJson("/api/products?" + params.toString())
      .then((r) => {
        if (cancelled) return;
        setProductsData(r.data || []);
        setProductsTotal(r.total || 0);
        setProductsTotalPages(r.totalPages || 0);
      })
      .catch(() => {
        if (!cancelled) {
          setProductsData([]);
          setProductsTotal(0);
          setProductsTotalPages(0);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [category, year, debouncedProductQuery, productSort, productsPage]);

  useEffect(() => {
    if (productsData.length === 0) return;
    setProductLabels((prev) => {
      const next = { ...prev };
      for (const r of productsData) next[r.productId] = r.productName;
      return next;
    });
  }, [productsData]);

  async function reloadPresets() {
    try {
      const r = await fetchJson("/api/saved-filters?pageSize=50");
      setSavedPresets(r.data || []);
    } catch {
      setSavedPresets([]);
    }
  }

  useEffect(() => {
    reloadPresets();
  }, []);

  useEffect(() => {
    const ids = productsData.map((r) => r.productId);
    if (ids.length === 0) {
      setAnnotationsByProduct({});
      return undefined;
    }
    let cancelled = false;
    fetchJson(
      "/api/annotations?targetType=product&targetKeys=" + ids.join(",") + "&pageSize=100",
    )
      .then((r) => {
        if (cancelled) return;
        const m = {};
        for (const a of r.data || []) m[a.targetKey] = a;
        setAnnotationsByProduct(m);
      })
      .catch(() => {
        if (!cancelled) setAnnotationsByProduct({});
      });
    return () => {
      cancelled = true;
    };
  }, [productsData, annotationRefreshTick]);

  useEffect(() => {
    const slugs = byCategory.slice(0, 4).map((c) => c.category);
    if (slugs.length === 0) {
      setAnnotationsByCategory({});
      return undefined;
    }
    let cancelled = false;
    fetchJson(
      "/api/annotations?targetType=category&targetKeys=" + slugs.join(",") + "&pageSize=100",
    )
      .then((r) => {
        if (cancelled) return;
        const m = {};
        for (const a of r.data || []) m[a.targetKey] = a;
        setAnnotationsByCategory(m);
      })
      .catch(() => {
        if (!cancelled) setAnnotationsByCategory({});
      });
    return () => {
      cancelled = true;
    };
  }, [byCategory, annotationRefreshTick]);

  useEffect(() => {
    let cancelled = false;
    const t = setTimeout(() => {
      const params = new URLSearchParams();
      if (annotationStatus) params.set("status", annotationStatus);
      if (annotationWatchedOnly) params.set("isWatched", "true");
      if (annotationQuery.trim()) params.set("q", annotationQuery.trim());
      params.set("page", String(annotationPage));
      params.set("pageSize", "10");
      fetchJson("/api/annotations?" + params.toString())
        .then((r) => {
          if (cancelled) return;
          setAnnotationPanel(r.data || []);
          setAnnotationTotal(r.total || 0);
        })
        .catch(() => {
          if (!cancelled) {
            setAnnotationPanel([]);
            setAnnotationTotal(0);
          }
        });
    }, 300);
    return () => {
      cancelled = true;
      clearTimeout(t);
    };
  }, [annotationStatus, annotationWatchedOnly, annotationQuery, annotationPage, annotationRefreshTick]);

  useEffect(() => {
    function onKey(e) {
      if (e.key === "Escape") {
        setConfirmDialog(null);
        setAnnotationForm(null);
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  useEffect(() => {
    if (!actionMessage) return undefined;
    const t = setTimeout(() => setActionMessage(""), 6000);
    return () => clearTimeout(t);
  }, [actionMessage]);

  function applyPreset(preset) {
    setCategory(preset.filters?.category || "");
    setYear(preset.filters?.year || "");
    setGranularity(preset.filters?.granularity === "year" ? "year" : "month");
    if (preset.filters?.sort) setProductSort(preset.filters.sort);
    setActionMessage("Tampilan " + preset.name + " diterapkan.");
  }

  async function savePreset() {
    setPresetError("");
    try {
      await fetchJson("/api/saved-filters", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: presetName,
          filters: { category, year, granularity, sort: productSort },
        }),
      });
      setPresetName("");
      setShowPresetForm(false);
      setActionMessage("Tampilan tersimpan.");
      reloadPresets();
    } catch (err) {
      setPresetError(
        String(err.message).includes("409")
          ? "Nama tampilan sudah dipakai. Pilih nama lain."
          : "Tampilan gagal disimpan. Periksa nama dan coba lagi.",
      );
    }
  }

  function askDeletePreset(preset) {
    setConfirmDialog({
      title: "Hapus tampilan",
      message: 'Hapus tampilan "' + preset.name + '"? Tindakan ini tidak bisa dibatalkan.',
      confirmLabel: "Hapus tampilan",
      onConfirm: async () => {
        await fetchJson("/api/saved-filters/" + preset._id, { method: "DELETE" });
        setActionMessage("Tampilan " + preset.name + " dihapus.");
        reloadPresets();
      },
    });
  }

  function openAnnotationForm({ targetType, targetKey, targetLabel, existing }) {
    setAnnotationForm({
      targetType,
      targetKey,
      targetLabel,
      mode: existing ? "edit" : "create",
      id: existing?._id || null,
      status: existing?.status || "perlu_dicek",
      isWatched: existing?.isWatched || false,
      note: existing?.note || "",
      error: "",
    });
  }

  function annotationLabelFor(ann) {
    if (ann.targetType === "category") return categoryLabelOf(ann.targetKey);
    const row = productsData.find((r) => r.productId === ann.targetKey);
    return row ? row.productName : productLabels[ann.targetKey] || "Produk " + ann.targetKey;
  }

  function categoryLabelOf(slug) {
    const found = filters.categories.find((c) => c.slug === slug);
    return found ? found.label : slug;
  }

  async function submitAnnotation() {
    if (!annotationForm) return;
    const payload = {
      status: annotationForm.status,
      isWatched: annotationForm.isWatched,
      note: annotationForm.note,
    };
    try {
      if (annotationForm.mode === "edit") {
        await fetchJson("/api/annotations/" + annotationForm.id, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        });
      } else {
        await fetchJson("/api/annotations", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ ...payload, targetType: annotationForm.targetType, targetKey: annotationForm.targetKey }),
        });
      }
      setAnnotationForm(null);
      setActionMessage("Catatan tersimpan.");
      setAnnotationRefreshTick((t) => t + 1);
    } catch (err) {
      if (String(err.message).includes("409") && annotationForm.mode === "create") {
        try {
          const r = await fetchJson(
            "/api/annotations?targetType=" + annotationForm.targetType + "&targetKeys=" + annotationForm.targetKey,
          );
          const existing = (r.data || [])[0];
          if (existing) {
            setAnnotationForm({
              ...annotationForm,
              mode: "edit",
              id: existing._id,
              status: existing.status,
              isWatched: existing.isWatched || false,
              note: existing.note || "",
              error: "Catatan sudah ada, dialihkan ke mode ubah.",
            });
            return;
          }
        } catch { /* jatuh ke pesan umum di bawah */ }
      }
      setAnnotationForm({
        ...annotationForm,
        error: String(err.message).includes("422")
          ? "Produk atau kategori tidak ditemukan."
          : "Catatan gagal disimpan. Coba lagi.",
      });
    }
  }

  function askDeleteAnnotation(ann) {
    const label = annotationLabelFor(ann);
    setConfirmDialog({
      title: "Hapus catatan",
      message: 'Hapus catatan untuk "' + label + '"? Tindakan ini tidak bisa dibatalkan.',
      confirmLabel: "Hapus catatan",
      onConfirm: async () => {
        await fetchJson("/api/annotations/" + ann._id, { method: "DELETE" });
        setActionMessage("Catatan dihapus.");
        setAnnotationRefreshTick((t) => t + 1);
      },
    });
  }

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
    ? "Katalog: " + fmtFull.format(health.products) +
      " produk · " + fmtFull.format(health.reviews) + " review"
    : "Info katalog tidak tersedia";

  const hasActiveFilter = Boolean(category || year || granularity === "year");
  function resetFilters() {
    setCategory("");
    setYear("");
    setGranularity("month");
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

  const productsExportParams = new URLSearchParams();
  if (productQuery.trim()) productsExportParams.set("q", productQuery.trim());
  if (category) productsExportParams.set("category", category);
  if (year) productsExportParams.set("year", year);
  productsExportParams.set("sort", productSort);
  productsExportParams.set("page", String(productsPage));
  productsExportParams.set("pageSize", "10");
  const annotationExportParams = new URLSearchParams();
  if (annotationStatus) annotationExportParams.set("status", annotationStatus);
  if (annotationWatchedOnly) annotationExportParams.set("isWatched", "true");
  if (annotationQuery.trim()) annotationExportParams.set("q", annotationQuery.trim());
  annotationExportParams.set("page", String(annotationPage));
  annotationExportParams.set("pageSize", "10");

  const scrollToTop = () =>
    window.scrollTo({
      top: 0,
      behavior: prefersReducedMotion() ? "auto" : "smooth",
    });

  const selectClass = "mt-1.5 w-full sm:w-52";

  const navLinkClass = (id) =>
    "inline-flex min-h-[44px] shrink-0 items-center rounded-full px-2.5 text-xs font-medium sm:px-3 sm:text-sm " +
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
              <Button
                type="button"
                variant="outline"
                onClick={resetFilters}
                className="min-h-[44px] shrink-0 px-3"
              >
                Reset filter
              </Button>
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
              Ringkasan kepuasan pembeli dan prioritas perbaikan produk.
            </p>
          </div>
          {!error && (
            <p className="max-w-sm text-xs leading-relaxed text-slate-500">{healthText}</p>
          )}
        </header>

        <Card ref={filterCardRef} className="mt-4 rounded-2xl shadow-sm">
          <CardContent className="flex flex-wrap items-end gap-5 p-5 pt-5">
          <div className="flex w-full flex-col text-sm font-semibold text-slate-700 sm:w-auto">
            Kategori
            <Select
              value={category || "__all"}
              onValueChange={(v) => setCategory(v === "__all" ? "" : v)}
            >
              <SelectTrigger aria-label="Kategori" className={selectClass}>
                <SelectValue placeholder="Semua kategori" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="__all">Semua kategori</SelectItem>
                {filters.categories.map((c) => (
                  <SelectItem key={c.slug} value={c.slug}>
                    {c.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="flex w-full flex-col text-sm font-semibold text-slate-700 sm:w-auto">
            Tahun review
            <Select
              value={year || "__all"}
              onValueChange={(v) => setYear(v === "__all" ? "" : v)}
            >
              <SelectTrigger aria-label="Tahun review" className={selectClass}>
                <SelectValue placeholder="Semua tahun" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="__all">Semua tahun</SelectItem>
                {filters.years.map((y) => (
                  <SelectItem key={y} value={String(y)}>
                    {y}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="flex w-full flex-col text-sm font-semibold text-slate-700 sm:w-auto">
            Tren per
            <Select value={granularity} onValueChange={setGranularity}>
              <SelectTrigger aria-label="Tren per" className={selectClass}>
                <SelectValue placeholder="Per bulan" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="month">Per bulan</SelectItem>
                <SelectItem value="year">Per tahun</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <Button
            type="button"
            variant="outline"
            onClick={resetFilters}
            disabled={!hasActiveFilter}
            className="min-h-[44px] px-4"
          >
            Reset filter
          </Button>
          <Button
            type="button"
            variant="outline"
            onClick={() => setShowPresetForm((v) => !v)}
            className="min-h-[44px] px-4"
          >
            Simpan tampilan
          </Button>
          {showPresetForm && (
            <div className="flex basis-full flex-wrap items-end gap-2">
              <div className="flex flex-col gap-1.5 text-sm font-semibold text-slate-700">
                <Label htmlFor="preset-name">Nama tampilan</Label>
                <Input
                  id="preset-name"
                  type="text"
                  value={presetName}
                  onChange={(e) => setPresetName(e.target.value)}
                  maxLength={60}
                  placeholder="Misal Elektronik 2025"
                  className="min-h-[44px] w-full px-2.5 sm:w-64"
                />
              </div>
              <Button
                type="button"
                disabled={!presetName.trim()}
                onClick={savePreset}
                className="min-h-[44px] px-4"
              >
                Simpan
              </Button>
              <Button
                type="button"
                variant="outline"
                onClick={() => { setShowPresetForm(false); setPresetError(""); }}
                className="min-h-[44px] px-4"
              >
                Batal
              </Button>
              {presetError && (
                <Alert variant="destructive" className="basis-full">
                  <AlertDescription>{presetError}</AlertDescription>
                </Alert>
              )}
            </div>
          )}
          {savedPresets.length > 0 && (
            <div className="flex basis-full flex-wrap items-center gap-2" aria-label="Preset tampilan tersimpan">
              <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">Tersimpan</span>
              {savedPresets.map((p) => (
                <span key={p._id} className="inline-flex min-h-[44px] items-center gap-1 rounded-full border border-slate-300 bg-white py-1 pl-3 pr-1 text-sm">
                  <Button type="button" variant="ghost" onClick={() => applyPreset(p)} className="min-h-[44px] px-1 font-medium text-slate-800">{p.name}</Button>
                  <Button type="button" variant="ghost" size="icon" onClick={() => askDeletePreset(p)} aria-label={"Hapus tampilan " + p.name} className="min-h-[44px] min-w-[44px] rounded-full text-base font-bold text-slate-600">×</Button>
                </span>
              ))}
            </div>
          )}
          </CardContent>
        </Card>

        {actionMessage && (
          <div role="status" className="fixed bottom-4 left-4 z-40 flex max-w-sm items-center gap-2 rounded-xl border border-teal-200 bg-white px-4 py-2.5 text-sm text-teal-900 shadow-lg">
            <p className="flex-1">{actionMessage}</p>
            <Button type="button" variant="ghost" size="icon" aria-label="Tutup pesan" onClick={() => setActionMessage("")} className="min-h-[44px] min-w-[44px] rounded-full font-bold text-teal-800">×</Button>
          </div>
        )}
        {loading && summary && (
          <p role="status" className="mt-3 flex items-center gap-2 text-sm text-slate-600">
            <Spinner />
            Memuat data untuk filter baru...
          </p>
        )}

        {error && (
          <Alert
            variant="destructive"
            className="mt-4 flex flex-wrap items-center gap-3 rounded-xl border-red-300 bg-red-50 px-4 py-3 text-red-800"
          >
            <AlertDescription className="flex-1">
              Gagal memuat data dashboard. Silakan coba muat ulang.
            </AlertDescription>
            <Button
              type="button"
              variant="outline"
              onClick={() => setReloadTick((tick) => tick + 1)}
              className="min-h-[44px] px-3 font-semibold text-red-800"
            >
              Coba muat ulang
            </Button>
          </Alert>
        )}

        <main id="konten-utama" tabIndex={-1} className="pb-2 pt-4">
          {loading && !summary && (
            <div role="status" aria-label="Memuat agregasi review dari MongoDB" className="pt-2">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4" aria-hidden="true">
                {[0, 1, 2, 3].map((i) => (
                  <Card key={i} className="h-28 rounded-2xl shadow-sm">
                    <CardContent className="p-5 pt-5">
                      <Skeleton className="h-3 w-24" />
                      <Skeleton className="mt-3 h-7 w-20" />
                    </CardContent>
                  </Card>
                ))}
              </div>
              <p className="py-6 text-center text-slate-600">
                Memuat ringkasan review...
              </p>
            </div>
          )}

          {summary && (<>
            {isEmpty && !loading && (
              <Alert
                role="status"
                className="mb-4 flex flex-wrap items-center gap-3 rounded-xl border-amber-300 bg-amber-50 px-4 py-3 text-amber-900"
              >
                <AlertDescription className="flex-1">
                  Tidak ada review untuk filter terpilih. Coba longgarkan filter
                  kategori atau tahun.
                </AlertDescription>
                <Button
                  type="button"
                  variant="outline"
                  onClick={resetFilters}
                  className="min-h-[44px] px-3 font-semibold text-amber-900"
                >
                  Reset filter
                </Button>
              </Alert>
            )}

            <section
              id="ringkasan"
              className="mb-4 grid scroll-mt-20 grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4"
            >
              <Card className="rounded-2xl shadow-sm">
                <CardContent className="p-5 pt-5">
                  <CardTitle className="text-xs font-semibold uppercase tracking-wide text-slate-600">
                    <h2>Total review</h2>
                  </CardTitle>
                  <p className="mt-2 break-words text-[28px] font-bold tabular-nums">
                    {fmtFull.format(summary.totalReviews)}
                  </p>
                  <CardDescription className="mt-1 text-xs text-slate-500">
                    Dari {fmtFull.format(summary.distinctProducts)} produk
                  </CardDescription>
                </CardContent>
              </Card>
              <Card className="rounded-2xl shadow-sm">
                <CardContent className="p-5 pt-5">
                  <CardTitle className="text-xs font-semibold uppercase tracking-wide text-slate-600">
                    <h2>Rata-rata rating</h2>
                  </CardTitle>
                  <p className="mt-2 break-words text-[28px] font-bold tabular-nums">
                    {fmt1(summary.avgRating)}
                    <span className="text-base font-semibold text-slate-500"> / 5</span>
                  </p>
                </CardContent>
              </Card>
              <Card className="rounded-2xl shadow-sm">
                <CardContent className="p-5 pt-5">
                  <CardTitle className="text-xs font-semibold uppercase tracking-wide text-slate-600">
                    <h2>Review positif</h2>
                  </CardTitle>
                  <p className="mt-2 break-words text-[28px] font-bold tabular-nums text-teal-800">
                    {fmt1(summary.positiveShare)}%
                  </p>
                  <CardDescription className="mt-1 text-xs text-slate-500">
                    Dari {fmtFull.format(summary.sentimentClassified || 0)} review bersentimen
                  </CardDescription>
                </CardContent>
              </Card>
              <Card className="rounded-2xl shadow-sm">
                <CardContent className="p-5 pt-5">
                  <CardTitle className="text-xs font-semibold uppercase tracking-wide text-slate-600">
                    <h2>Rating rendah (1-2)</h2>
                  </CardTitle>
                  <p className="mt-2 break-words text-[28px] font-bold tabular-nums text-rose-700">
                    {fmtFull.format(summary.lowRatingReviews)}
                  </p>
                  <CardDescription className="mt-1 text-xs text-slate-500">
                    {fmt1(summary.lowRatingShare)}% dari total review
                  </CardDescription>
                </CardContent>
              </Card>
            </section>

            <section
              id="tren-kategori"
              className="mb-4 grid scroll-mt-20 grid-cols-1 gap-4 lg:grid-cols-3"
            >
              <Card className="rounded-2xl shadow-sm lg:col-span-2">
                <CardHeader className="p-5 pb-2">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <CardTitle className="text-base font-semibold text-slate-800">
                    <h2>Tren review</h2>
                  </CardTitle>
                  {peak && (
                    <p className="text-sm text-slate-700">
                      <span className="font-semibold">Puncak:</span> {peak.period} (
                      {fmtFull.format(peak.reviewCount)} review, rating {fmt1(peak.avgRating)})
                    </p>
                  )}
                </div>
                </CardHeader>
                <CardContent className="px-5 pb-5">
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
                    <p className="mt-1 text-xs text-slate-500">
                      Periode terakhir belum penuh.
                    </p>
                  </>
                )}
                </CardContent>
              </Card>

              <Card className="rounded-2xl shadow-sm">
                <CardHeader className="p-5 pb-2">
                  <CardTitle className="text-base font-semibold text-slate-800">
                    <h2>Review per kategori</h2>
                  </CardTitle>
                  <CardDescription className="text-sm text-slate-500">
                    {Math.min(8, byCategory.length)} kategori dengan review terbanyak
                  </CardDescription>
                </CardHeader>
                <CardContent className="px-5 pb-5 pt-0">
                {byCategory.length === 0 ? (
                  <p className="py-8 text-sm text-slate-500">
                    Tidak ada data kategori untuk filter ini.
                  </p>
                ) : (
                  <>
                    <div className="mb-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-600" aria-hidden="true">
                      <span className="inline-flex items-center gap-1.5">
                        <span className="h-2.5 w-2.5 rounded-sm bg-[#0f766e]" /> Volume aman
                      </span>
                      <span className="inline-flex items-center gap-1.5">
                        <span className="h-2.5 w-2.5 rounded-sm bg-[#e11d48]" /> Rating rendah tertinggi
                      </span>
                    </div>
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
                        <li key={d.category} className="flex flex-wrap items-center gap-1">
                          <span className="tabular-nums">
                            {d.label} · {fmt1(d.avgRating)} ★ · {fmt1(d.lowRatingShare)}% rendah
                          </span>
                          <Button
                            type="button"
                            variant="ghost"
                            onClick={() => openAnnotationForm({ targetType: "category", targetKey: d.category, targetLabel: d.label, existing: annotationsByCategory[d.category] })}
                            className="min-h-[44px] px-2 text-xs font-semibold text-teal-800"
                          >
                            {annotationsByCategory[d.category] ? "Ubah" : "Catat"}
                          </Button>
                        </li>
                      ))}
                    </ul>
                  </>
                )}
                </CardContent>
              </Card>
            </section>

            <section
              id="produk-penyebab"
              className="mb-4 grid scroll-mt-20 grid-cols-1 gap-4 lg:grid-cols-3"
            >
              <Card className="rounded-2xl shadow-sm lg:col-span-2">
                <CardHeader className="p-5 pb-2">
                  <CardTitle className="text-base font-semibold text-slate-800">
                    <h2>Daftar produk</h2>
                  </CardTitle>
                </CardHeader>
                <CardContent className="px-5 pb-5 pt-0">
                <div className="mb-3 flex flex-wrap items-end gap-3">
                  <div className="flex flex-col gap-1.5 text-sm font-semibold text-slate-700">
                    <Label htmlFor="product-search">Cari produk</Label>
                    <Input
                      id="product-search"
                      type="search"
                      value={productQuery}
                      onChange={(e) => setProductQuery(e.target.value)}
                      placeholder="Misal rak atau setrika"
                      className="min-h-[44px] w-full px-2.5 font-normal sm:w-64"
                    />
                  </div>
                  <div className="flex flex-col text-sm font-semibold text-slate-700">
                    Urutkan
                    <Select value={productSort} onValueChange={setProductSort}>
                      <SelectTrigger aria-label="Urutkan" className="mt-1.5 w-full font-normal sm:w-56">
                        <SelectValue placeholder="Paling banyak direview" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="reviewCount_desc">Paling banyak direview</SelectItem>
                        <SelectItem value="reviewCount_asc">Paling sedikit direview</SelectItem>
                        <SelectItem value="avgRating_desc">Rating tertinggi</SelectItem>
                        <SelectItem value="avgRating_asc">Rating terendah</SelectItem>
                        <SelectItem value="lowRatingShare_desc">Keluhan (1-2) tertinggi</SelectItem>
                        <SelectItem value="positiveShare_desc">Positif tertinggi</SelectItem>
                        <SelectItem value="priceIdr_asc">Harga terendah</SelectItem>
                        <SelectItem value="priceIdr_desc">Harga tertinggi</SelectItem>
                        <SelectItem value="name_asc">Nama A-Z</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <Button asChild variant="outline" className="min-h-[44px] px-3 font-semibold text-teal-800">
                    <a href={API_BASE + "api/products/export.csv?" + productsExportParams.toString()}>
                      Unduh CSV
                    </a>
                  </Button>
                </div>
                <p className="mb-2 text-xs text-slate-500 sm:hidden">
                  Geser tabel ke samping
                </p>
                <div
                  className="overflow-x-auto"
                  tabIndex={0}
                  aria-label="Tabel produk paling banyak direview, geser ke samping di layar kecil"
                >
                  <Table className="w-full min-w-[640px] text-sm">
                    <TableHeader>
                      <TableRow className="border-b border-slate-200 text-left text-xs uppercase tracking-wide text-slate-500 hover:bg-transparent">
                        <TableHead className="px-2 py-2 text-xs uppercase tracking-wide text-slate-500">#</TableHead>
                        <TableHead className="px-2 py-2 text-xs uppercase tracking-wide text-slate-500">Produk</TableHead>
                        <TableHead className="px-2 py-2 text-right text-xs uppercase tracking-wide text-slate-500">Harga</TableHead>
                        <TableHead className="px-2 py-2 text-right text-xs uppercase tracking-wide text-slate-500">Review</TableHead>
                        <TableHead className="px-2 py-2 text-right text-xs uppercase tracking-wide text-slate-500">Rating</TableHead>
                        <TableHead className="px-2 py-2 text-right text-xs uppercase tracking-wide text-slate-500">Positif</TableHead>
                        <TableHead className="px-2 py-2 text-right text-xs uppercase tracking-wide text-slate-500">Aksi</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {productsData.length === 0 ? (
                        <TableRow>
                          <TableCell colSpan={7} className="px-2 py-4 text-slate-500">
                            Tidak ada produk untuk filter ini.
                          </TableCell>
                        </TableRow>
                      ) : (
                        productsData.map((r, i) => (
                          <TableRow key={r.productId} className="border-b border-slate-100 hover:bg-transparent">
                            <TableCell className="px-2 py-2">{(productsPage - 1) * 10 + i + 1}</TableCell>
                            <TableCell className="max-w-[280px] px-2 py-2">
                              <span className="line-clamp-2" title={r.productName}>{r.productName}</span>
                              {category === "" && (
                                <span className="block text-xs text-slate-500">{r.label}</span>
                              )}
                            </TableCell>
                            <TableCell className="whitespace-nowrap px-2 py-2 text-right tabular-nums">
                              {fmtPrice(r.priceIdr)}
                            </TableCell>
                            <TableCell className="px-2 py-2 text-right tabular-nums">
                              {fmtFull.format(r.reviewCount)}
                            </TableCell>
                            <TableCell className="px-2 py-2 text-right tabular-nums">{fmt1(r.avgRating)}</TableCell>
                            <TableCell className="px-2 py-2 text-right tabular-nums">
                              {fmt1(r.positiveShare)}%
                            </TableCell>
                            <TableCell className="px-2 py-2 text-right">
                              {annotationsByProduct[r.productId] && (
                                <Badge variant="secondary" className="mb-1 text-[11px] font-semibold uppercase tracking-wide text-teal-800">
                                  {annotationsByProduct[r.productId].status.replaceAll("_", " ")}
                                </Badge>
                              )}
                              <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                onClick={() => openAnnotationForm({ targetType: "product", targetKey: r.productId, targetLabel: r.productName, existing: annotationsByProduct[r.productId] })}
                                className="min-h-[44px] px-2.5 text-xs font-semibold text-teal-800"
                              >
                                {annotationsByProduct[r.productId] ? "Ubah" : "Catat"}
                              </Button>
                            </TableCell>
                          </TableRow>
                        ))
                      )}
                    </TableBody>
                  </Table>
                </div>
                <div className="mt-3 flex flex-wrap items-center gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    disabled={productsPage <= 1}
                    onClick={() => setProductsPage((p) => Math.max(p - 1, 1))}
                    className="min-h-[44px] px-3"
                  >
                    Sebelumnya
                  </Button>
                  <span className="text-sm tabular-nums text-slate-600">
                    Halaman {productsPage} dari {productsTotalPages || 1} · {fmtFull.format(productsTotal)} produk
                  </span>
                  <Button
                    type="button"
                    variant="outline"
                    disabled={productsPage >= productsTotalPages}
                    onClick={() => setProductsPage((p) => p + 1)}
                    className="min-h-[44px] px-3"
                  >
                    Berikutnya
                  </Button>
                </div>
                </CardContent>
              </Card>

              <Card className="rounded-2xl shadow-sm">
                <CardHeader className="p-5 pb-2">
                  <CardTitle className="text-base font-semibold text-slate-800">
                    <h2>Penyebab rating rendah</h2>
                  </CardTitle>
                  <CardDescription className="text-sm text-slate-500">
                    Keluhan dari {fmtFull.format(badReasons?.totalLowRating || 0)} review rating 1-2
                  </CardDescription>
                </CardHeader>
                <CardContent className="px-5 pb-5 pt-0">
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
                </>
              )}
                </CardContent>
              </Card>
            </section>

            <section id="catatan-owner" className="mb-4 scroll-mt-20">
              <Card className="rounded-2xl shadow-sm">
                <CardHeader className="p-5 pb-2">
                  <CardTitle className="text-base font-semibold text-slate-800">
                    <h2>Ringkasan temuan untuk owner</h2>
                  </CardTitle>
                </CardHeader>
                <CardContent className="px-5 pb-5 pt-0">
                  {insights.length === 0 ? (
                    <p className="text-sm text-slate-500">
                      Belum ada temuan untuk filter ini.
                    </p>
                  ) : (
                    <ul className="list-disc space-y-2 pl-5 text-sm leading-relaxed">
                      {insights.map((text, i) => (
                        <li key={i}>{text}</li>
                      ))}
                    </ul>
                  )}
                </CardContent>
              </Card>
            </section>

          </>)}
        </main>

        {summary && (
          <section id="catatan-pengguna" className="mb-4 scroll-mt-20">
            <Card className="rounded-2xl shadow-sm">
              <CardHeader className="p-5 pb-2">
                <CardTitle className="text-base font-semibold text-slate-800">
                  <h2>Catatan dan pantauan saya</h2>
                </CardTitle>
                <CardDescription className="text-sm text-slate-500">
                  Catatan tindak lanjut pribadi untuk produk dan kategori.
                </CardDescription>
              </CardHeader>
              <CardContent className="px-5 pb-5 pt-0">
              <div className="mb-3 flex flex-wrap items-end gap-3">
                <div className="flex flex-col text-sm font-semibold text-slate-700">
                  Status
                  <Select
                    value={annotationStatus || "__all"}
                    onValueChange={(v) => { setAnnotationStatus(v === "__all" ? "" : v); setAnnotationPage(1); }}
                  >
                    <SelectTrigger aria-label="Status" className="mt-1.5 w-full font-normal sm:w-48">
                      <SelectValue placeholder="Semua status" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="__all">Semua status</SelectItem>
                      <SelectItem value="perlu_dicek">Perlu dicek</SelectItem>
                      <SelectItem value="dipantau">Dipantau</SelectItem>
                      <SelectItem value="selesai">Selesai</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div className="flex min-h-[44px] items-center gap-2 text-sm font-semibold text-slate-700">
                  <Checkbox
                    id="annotation-watched-only"
                    checked={annotationWatchedOnly}
                    onCheckedChange={(checked) => { setAnnotationWatchedOnly(checked === true); setAnnotationPage(1); }}
                  />
                  <Label htmlFor="annotation-watched-only">Hanya yang dipantau</Label>
                </div>
                <div className="flex flex-col gap-1.5 text-sm font-semibold text-slate-700">
                  <Label htmlFor="annotation-search">Cari catatan</Label>
                  <Input
                    id="annotation-search"
                    type="search"
                    value={annotationQuery}
                    onChange={(e) => { setAnnotationQuery(e.target.value); setAnnotationPage(1); }}
                    placeholder="Kata kunci catatan"
                    className="min-h-[44px] w-full px-2.5 font-normal sm:w-56"
                  />
                </div>
                <Button asChild variant="outline" className="min-h-[44px] px-3 font-semibold text-teal-800">
                  <a href={API_BASE + "api/annotations/export.csv?" + annotationExportParams.toString()}>
                    Unduh CSV
                  </a>
                </Button>
              </div>
              {annotationPanel.length === 0 ? (
                <p className="py-4 text-sm text-slate-500">
                  Belum ada catatan yang cocok. Gunakan tombol Catat pada tabel produk atau daftar kategori untuk membuat catatan pertama.
                </p>
              ) : (
                <ul>
                  {annotationPanel.map((ann, index) => (
                    <Fragment key={ann._id}>
                      {index > 0 && <Separator />}
                      <li className="flex flex-wrap items-center gap-2 py-3">
                        <div className="min-w-0 flex-1">
                          <p className="text-sm font-medium">{annotationLabelFor(ann)}</p>
                          <p className="mt-0.5 flex flex-wrap items-center gap-1 text-xs text-slate-500">
                            <Badge variant="secondary" className="font-semibold uppercase tracking-wide text-teal-800">{ann.status.replaceAll("_", " ")}</Badge>
                            {ann.isWatched ? <span>· Dipantau</span> : ""}
                            <span>· Diubah{" "}{new Date(ann.updatedAt).toLocaleDateString("id-ID")}</span>
                          </p>
                          {ann.note && <p className="mt-1 text-sm text-slate-700">{ann.note}</p>}
                        </div>
                        <Button
                          type="button"
                          variant="outline"
                          onClick={() => openAnnotationForm({ targetType: ann.targetType, targetKey: ann.targetKey, targetLabel: annotationLabelFor(ann), existing: ann })}
                          className="min-h-[44px] px-3 font-semibold text-teal-800"
                        >
                          Ubah
                        </Button>
                        <Button
                          type="button"
                          variant="destructive"
                          onClick={() => askDeleteAnnotation(ann)}
                          className="min-h-[44px] px-3"
                        >
                          Hapus
                        </Button>
                      </li>
                    </Fragment>
                  ))}
                </ul>
              )}
              <div className="mt-3 flex flex-wrap items-center gap-2">
                <Button
                  type="button"
                  variant="outline"
                  disabled={annotationPage <= 1}
                  onClick={() => setAnnotationPage((p) => Math.max(p - 1, 1))}
                  className="min-h-[44px] px-3"
                >
                  Sebelumnya
                </Button>
                <span className="text-sm tabular-nums text-slate-600">
                  Halaman {annotationPage} · {fmtFull.format(annotationTotal)} catatan
                </span>
                <Button
                  type="button"
                  variant="outline"
                  disabled={annotationPage * 10 >= annotationTotal}
                  onClick={() => setAnnotationPage((p) => p + 1)}
                  className="min-h-[44px] px-3"
                >
                  Berikutnya
                </Button>
              </div>
              </CardContent>
            </Card>
          </section>
        )}

        <Separator />
        <footer
          id="sumber-data"
          className="scroll-mt-20 pb-24 pt-4 text-sm leading-relaxed text-slate-600"
        >
          <p>Sumber data: Tokopedia Product and Review Dataset (Kaggle, 2025).</p>
        </footer>
      </div>
      {annotationForm && (
        <Dialog
          open={Boolean(annotationForm)}
          onOpenChange={(open) => {
            if (!open) setAnnotationForm(null);
          }}
        >
          <DialogContent className="max-w-md rounded-2xl p-5 shadow-xl">
            <DialogHeader>
              <DialogTitle className="text-base font-semibold text-slate-900">
                {annotationForm.mode === "edit" ? "Ubah catatan" : "Catat"}
              </DialogTitle>
              <DialogDescription className="line-clamp-2 text-sm text-slate-600">
                {annotationForm.targetLabel}
              </DialogDescription>
            </DialogHeader>
            <div className="flex flex-col text-sm font-semibold text-slate-700">
              Status tindak lanjut
              <Select
                value={annotationForm.status}
                onValueChange={(v) => setAnnotationForm((f) => ({ ...f, status: v }))}
              >
                <SelectTrigger aria-label="Status tindak lanjut" className="mt-1 w-full font-normal">
                  <SelectValue placeholder="Perlu dicek" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="perlu_dicek">Perlu dicek</SelectItem>
                  <SelectItem value="dipantau">Dipantau</SelectItem>
                  <SelectItem value="selesai">Selesai</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="flex min-h-[44px] items-center gap-2 text-sm font-medium text-slate-700">
              <Checkbox
                id="annotation-form-watched"
                checked={annotationForm.isWatched}
                onCheckedChange={(checked) => setAnnotationForm((f) => ({ ...f, isWatched: checked === true }))}
              />
              <Label htmlFor="annotation-form-watched">
                {annotationForm.targetType === "product" ? "Pantau produk ini" : "Pantau kategori ini"}
              </Label>
            </div>
            <div className="flex flex-col gap-1 text-sm font-semibold text-slate-700">
              <Label htmlFor="annotation-note">Catatan</Label>
              <Textarea
                id="annotation-note"
                value={annotationForm.note}
                maxLength={500}
                rows={4}
                onChange={(e) => setAnnotationForm((f) => ({ ...f, note: e.target.value }))}
                className="w-full px-2.5 font-normal"
              />
            </div>
            <p className="text-right text-xs tabular-nums text-slate-500">{annotationForm.note.length}/500</p>
            {annotationForm.error && (
              <Alert variant="destructive">
                <AlertDescription>{annotationForm.error}</AlertDescription>
              </Alert>
            )}
            <DialogFooter className="gap-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => setAnnotationForm(null)}
                className="min-h-[44px] px-4"
              >
                Batal
              </Button>
              <Button
                type="button"
                onClick={submitAnnotation}
                className="min-h-[44px] px-4"
              >
                Simpan catatan
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      )}
      {confirmDialog && (
        <Dialog
          open={Boolean(confirmDialog)}
          onOpenChange={(open) => {
            if (!open) setConfirmDialog(null);
          }}
        >
          <DialogContent className="max-w-md rounded-2xl p-5 shadow-xl">
            <DialogHeader>
              <DialogTitle className="text-base font-semibold text-slate-900">{confirmDialog.title}</DialogTitle>
              <DialogDescription className="text-sm leading-relaxed text-slate-600">
                {confirmDialog.message}
              </DialogDescription>
            </DialogHeader>
            <DialogFooter className="gap-2">
              <Button
                type="button"
                variant="outline"
                autoFocus
                onClick={() => setConfirmDialog(null)}
                className="min-h-[44px] px-4"
              >
                Batal
              </Button>
              <Button
                type="button"
                variant="destructive"
                onClick={async () => {
                  const dialog = confirmDialog;
                  setConfirmDialog(null);
                  try {
                    await dialog.onConfirm();
                  } catch {
                    setActionMessage("Tindakan gagal. Coba lagi.");
                  }
                }}
                className="min-h-[44px] px-4"
              >
                {confirmDialog.confirmLabel || "Hapus"}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      )}
      {showBackToTop && (
        <Button
          type="button"
          onClick={scrollToTop}
          aria-label="Kembali ke atas"
          className="fixed bottom-4 right-4 z-40 min-h-[44px] min-w-[44px] rounded-full px-4 shadow-lg"
        >
          ↑ Atas
        </Button>
      )}
    </div>
  );
}
