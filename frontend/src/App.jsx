import { Fragment, Suspense, lazy, useEffect, useRef, useState } from "react";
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
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Progress } from "@/components/ui/progress";
import { Toaster } from "@/components/ui/sonner";
import { toast } from "sonner";
import { fmtFull, fmt1, fmtPrice } from "@/lib/format";
import { getFixtureData } from "@/lib/worst-case-data";

const loadCharts = () => import("@/components/charts");
const TrendChart = lazy(() =>
  loadCharts().then((m) => ({ default: m.TrendChart })),
);
const CategoryBarChart = lazy(() =>
  loadCharts().then((m) => ({ default: m.CategoryBarChart })),
);

let chartsPrefetched = false;
function prefetchCharts() {
  if (chartsPrefetched) return;
  chartsPrefetched = true;
  loadCharts().catch(() => {
    chartsPrefetched = false;
  });
}

// Mode data demo hanya aktif bila parameter data hadir di URL, misalnya
// ?data=worst atau ?data=empty. Tanpa parameter, dashboard selalu memakai
// data API asli seperti biasa.
const DATA_PARAMS =
  typeof window !== "undefined"
    ? new URLSearchParams(window.location.search)
    : new URLSearchParams();
const DATA_MODE_RAW = DATA_PARAMS.get("data") || "demo";
const DATA_MODE = ["worst", "empty", "one"].includes(DATA_MODE_RAW)
  ? DATA_MODE_RAW
  : "demo";
const DEMO_SEGMENTS = ["demo", "worst", "empty", "one"].map((id) => {
  const params = new URLSearchParams(DATA_PARAMS);
  if (id === "demo") params.delete("data");
  else params.set("data", id);
  const qs = params.toString();
  return {
    id,
    label: id === "demo" ? "Demo" : id === "worst" ? "Worst case" : id === "empty" ? "Empty" : "One",
    href: (typeof window !== "undefined" ? window.location.pathname : "/") + (qs ? "?" + qs : ""),
    active: DATA_MODE === id,
  };
});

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
  { id: "produk-penyebab", label: "Produk & Keluhan" },
  { id: "catatan-pengguna", label: "Tindak Lanjut" },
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


export default function App() {
  const [category, setCategory] = useState(() => readInitialFilters().category);
  const [year, setYear] = useState(() => readInitialFilters().year);
  const [granularity, setGranularity] = useState(
    () => readInitialFilters().granularity,
  );
  const fixture = getFixtureData(DATA_MODE);
  const [filters, setFilters] = useState({ categories: [], years: [] });
  const [health, setHealth] = useState(null);
  const [summary, setSummary] = useState(null);
  const [byCategory, setByCategory] = useState([]);
  const [trendPoints, setTrendPoints] = useState([]);
  const [badReasons, setBadReasons] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [reloadTick, setReloadTick] = useState(0);
  const [activeSectionId, setActiveSectionId] = useState(SECTIONS[0].id);
  const [showBackToTop, setShowBackToTop] = useState(false);
  const [filterCardVisible, setFilterCardVisible] = useState(true);
  const filterCardRef = useRef(null);
  const navLinksRef = useRef(null);
  const presetToggleRef = useRef(null);
  const topHeadingRef = useRef(null);
  const annotationTriggerRef = useRef(null);
  const confirmTriggerRef = useRef(null);
  const confirmFallbackRef = useRef(null);
  const confirmActionRef = useRef(false);
  const productsPageInfoRef = useRef(null);
  const annotationsPageInfoRef = useRef(null);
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
  const [annotationCounts, setAnnotationCounts] = useState({
    perlu_dicek: 0,
    dipantau: 0,
    selesai: 0,
  });
  const [annotationPanelLoaded, setAnnotationPanelLoaded] = useState(false);
  const [confirmDialog, setConfirmDialog] = useState(null);
  const [actionMessage, setActionMessage] = useState("");
  const [annotationRefreshTick, setAnnotationRefreshTick] = useState(0);

  useEffect(() => {
    if (fixture) {
      setHealth(fixture.health);
      setFilters(fixture.filters);
      return;
    }
    fetchJson("/api/health")
      .then(setHealth)
      .catch(() => setHealth(null));
    fetchJson("/api/filters")
      .then(setFilters)
      .catch(() => setFilters({ categories: [], years: [] }));
  }, []);

  useEffect(() => {
    if (typeof window === "undefined") return undefined;
    if ("requestIdleCallback" in window) {
      const id = window.requestIdleCallback(() => prefetchCharts(), {
        timeout: 2000,
      });
      return () => window.cancelIdleCallback(id);
    }
    const t = setTimeout(() => prefetchCharts(), 2000);
    return () => clearTimeout(t);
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
      if (fixture) {
        setSummary(fixture.summary);
        setByCategory(fixture.byCategory);
        setTrendPoints(fixture.trendPoints);
        setBadReasons(fixture.badReasons);
        setLoading(false);
        return;
      }
      try {
        const [nextSummary, nextByCategory, nextTrend, nextBad] =
          await Promise.all([
            fetchJson("/api/summary?" + params.toString()),
            fetchJson("/api/by-category?" + params.toString()),
            fetchJson("/api/trend?" + trendParams.toString()),
            fetchJson("/api/bad-reasons?" + params.toString()),
          ]);
        if (cancelled) return;
        setSummary(nextSummary);
        setByCategory(nextByCategory);
        setTrendPoints(nextTrend.points);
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
    if (fixture) {
      setProductsData(fixture.topProducts);
      setProductsTotal(fixture.topProducts.length);
      setProductsTotalPages(1);
      return undefined;
    }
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
          setAnnotationPanelLoaded(true);
        })
        .catch(() => {
          if (!cancelled) {
            setAnnotationPanel([]);
            setAnnotationTotal(0);
            setAnnotationPanelLoaded(true);
          }
        });
      const countStatuses = ["perlu_dicek", "dipantau", "selesai"];
      Promise.all(
        countStatuses.map((status) =>
          fetchJson(
            "/api/annotations?status=" + status + "&page=1&pageSize=1",
          ).catch(() => null),
        ),
      ).then((results) => {
        if (cancelled) return;
        const next = {};
        countStatuses.forEach((status, i) => {
          next[status] = results[i]?.total || 0;
        });
        setAnnotationCounts(next);
      });
    }, 300);
    return () => {
      cancelled = true;
      clearTimeout(t);
    };
  }, [annotationStatus, annotationWatchedOnly, annotationQuery, annotationPage, annotationRefreshTick]);

  useEffect(() => {
    if (!actionMessage) return;
    toast.success(actionMessage);
    setActionMessage("");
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
      // Tombol Simpan di form hilang bersama form, kembalikan fokus
      // ke tombol pemicu agar tidak jatuh ke body.
      presetToggleRef.current?.focus({ preventScroll: true });
    } catch (err) {
      setPresetError(
        String(err.message).includes("409")
          ? "Nama tampilan sudah dipakai. Pilih nama lain."
          : "Tampilan gagal disimpan. Periksa nama dan coba lagi.",
      );
    }
  }

  function askDeletePreset(preset) {
    confirmTriggerRef.current = document.activeElement;
    confirmFallbackRef.current = "presetToggle";
    confirmActionRef.current = false;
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
    annotationTriggerRef.current = document.activeElement;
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
    confirmTriggerRef.current = document.activeElement;
    confirmFallbackRef.current = "panel";
    confirmActionRef.current = false;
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

  const isEmpty = summary !== null && summary.totalReviews === 0;
  const topBadReason =
    badReasons && badReasons.reasons.length > 0 ? badReasons.reasons[0] : null;
  const annotationGuideOnly =
    annotationPanelLoaded &&
    annotationTotal === 0 &&
    !annotationStatus &&
    !annotationWatchedOnly &&
    !annotationQuery.trim();
  const annotationStatusChips = [
    {
      value: "",
      label: "Semua",
      count:
        annotationCounts.perlu_dicek +
        annotationCounts.dipantau +
        annotationCounts.selesai,
    },
    { value: "perlu_dicek", label: "Perlu dicek", count: annotationCounts.perlu_dicek },
    { value: "dipantau", label: "Dipantau", count: annotationCounts.dipantau },
    { value: "selesai", label: "Selesai", count: annotationCounts.selesai },
  ];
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
    // Tombol Reset hilang dari DOM begitu filter kosong, jadi fokus
    // dipindah ke combobox pertama agar tidak jatuh ke body.
    document.getElementById("filter-category")?.focus();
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

  const scrollToTop = () => {
    window.scrollTo({
      top: 0,
      behavior: prefersReducedMotion() ? "auto" : "smooth",
    });
    // Tombol ini hilang dari DOM begitu halaman mencapai atas, jadi
    // fokus dipindah ke judul halaman agar tidak jatuh ke body.
    topHeadingRef.current?.focus({ preventScroll: true });
  };

  const selectClass = "mt-2 w-full sm:w-52";

  const navLinkClass = (id) =>
    "inline-flex min-h-[44px] shrink-0 items-center rounded-full px-1 text-xs font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 sm:px-3 sm:text-sm " +
    (activeSectionId === id
      ? "bg-primary text-primary-foreground"
      : "text-foreground hover:bg-muted");

  return (
    <div className="min-h-screen text-foreground">
      <a
        href="#konten-utama"
        className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-50 focus:rounded-lg focus:bg-primary focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-primary-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
      >
        Lewati ke konten utama
      </a>
      <nav
        aria-label="Navigasi bagian"
        className="sticky top-0 z-40 border-b border-border bg-background/95 shadow-sm backdrop-blur"
      >
        <div className="mx-auto flex h-14 max-w-6xl items-center gap-2 px-2 sm:px-5">
          <span className="hidden shrink-0 text-sm font-bold text-primary md:inline">
            Sentimen Tokopedia
          </span>
          <div ref={navLinksRef} className="flex min-w-0 flex-1 items-center gap-0.5 overflow-x-auto sm:gap-1">
            {SECTIONS.map((section) => (
              <a
                key={section.id}
                href={"#" + section.id}
                aria-current={
                  activeSectionId === section.id ? "location" : undefined
                }
                onClick={() => setActiveSectionId(section.id)}
                onMouseEnter={
                  section.id === "tren-kategori" ? prefetchCharts : undefined
                }
                onFocus={
                  section.id === "tren-kategori" ? prefetchCharts : undefined
                }
                className={navLinkClass(section.id)}
              >
                {section.label}
              </a>
            ))}
          </div>
          {hasActiveFilter && !filterCardVisible && (
            <>
              <span className="hidden max-w-44 truncate text-xs text-muted-foreground lg:inline">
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
        <header className="flex flex-wrap items-start justify-between gap-2 pb-2 pt-4">
          <div className="min-w-0">
            <h1 ref={topHeadingRef} tabIndex={-1} className="rounded-md text-2xl font-bold leading-tight focus:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset">
              Dashboard Sentimen Review Tokopedia
            </h1>
            <p className="mt-1 max-w-xl text-sm text-muted-foreground">
              Ringkasan kepuasan pembeli dan prioritas perbaikan produk.
            </p>
          </div>
          {!error && (
            <p className="max-w-sm text-xs leading-relaxed text-muted-foreground">{healthText}</p>
          )}
        </header>

        <Card ref={filterCardRef} className="mt-4 rounded-2xl shadow-sm">
          <CardContent className="flex flex-wrap items-end gap-2 p-4 sm:gap-4 sm:p-6">
          <div className="grid w-full grid-cols-2 gap-2 sm:contents sm:gap-4">
          <div className="col-span-2 flex min-w-0 flex-col text-sm font-semibold text-foreground sm:col-span-1 sm:w-auto">
            <Label htmlFor="filter-category">Kategori</Label>
            <Select
              value={category || "__all"}
              onValueChange={(v) => setCategory(v === "__all" ? "" : v)}
            >
              <SelectTrigger id="filter-category" aria-label="Kategori" className={selectClass}>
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
          <div className="flex min-w-0 flex-col text-sm font-semibold text-foreground sm:w-auto">
            <Label htmlFor="filter-year">Tahun review</Label>
            <Select
              value={year || "__all"}
              onValueChange={(v) => setYear(v === "__all" ? "" : v)}
            >
              <SelectTrigger id="filter-year" aria-label="Tahun review" className={selectClass}>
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
          <div className="flex min-w-0 flex-col text-sm font-semibold text-foreground sm:w-auto">
            <Label htmlFor="filter-granularity">Tren per</Label>
            <Select value={granularity} onValueChange={setGranularity}>
              <SelectTrigger id="filter-granularity" aria-label="Tren per" className={selectClass}>
                <SelectValue placeholder="Per bulan" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="month">Per bulan</SelectItem>
                <SelectItem value="year">Per tahun</SelectItem>
              </SelectContent>
            </Select>
          </div>
          </div>
          {hasActiveFilter && (
            <Button
              type="button"
              variant="outline"
              onClick={resetFilters}
              className="min-h-[44px] px-4"
            >
              Reset filter
            </Button>
          )}
          <Button
            type="button"
            variant="outline"
            ref={presetToggleRef}
            onClick={() => setShowPresetForm((v) => !v)}
            className="min-h-[44px] px-4"
          >
            Simpan tampilan
          </Button>
          <span
            role="status"
            className="inline-flex h-11 items-center gap-2 text-sm text-muted-foreground"
          >
            {loading && summary ? (
              <>
                <Spinner />
                Memuat data untuk filter baru...
              </>
            ) : null}
          </span>
          {showPresetForm && (
            <div className="flex basis-full flex-wrap items-end gap-2">
              <div className="flex flex-col gap-1.5 text-sm font-semibold text-foreground">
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
                onClick={() => { setShowPresetForm(false); setPresetError(""); presetToggleRef.current?.focus({ preventScroll: true }); }}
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
              <span className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Tersimpan</span>
              {savedPresets.map((p) => (
                <span key={p._id} className="inline-flex min-h-[44px] items-center gap-1 rounded-full border border-border bg-background py-1 pl-3 pr-1 text-sm">
                  <Button type="button" variant="ghost" onClick={() => applyPreset(p)} className="min-h-[44px] px-1 font-medium text-foreground">{p.name}</Button>
                  <Button type="button" variant="ghost" size="icon" onClick={() => askDeletePreset(p)} aria-label={"Hapus tampilan " + p.name} className="min-h-[44px] min-w-[44px] rounded-full text-lg font-bold text-muted-foreground">×</Button>
                </span>
              ))}
            </div>
          )}
          </CardContent>
        </Card>

        {error && (
          <Alert variant="destructive" className="mt-4">
            <AlertDescription>
              Gagal memuat data dashboard. Silakan coba muat ulang.
            </AlertDescription>
            <Button
              type="button"
              variant="outline"
              onClick={() => setReloadTick((tick) => tick + 1)}
              className="mt-2 min-h-[44px] px-3 font-semibold"
            >
              Coba muat ulang
            </Button>
          </Alert>
        )}

        <main id="konten-utama" tabIndex={-1} className="rounded-md pb-2 pt-4 focus:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset">
          {loading && !summary && (
            <div role="status" aria-label="Memuat agregasi review dari MongoDB" className="pt-2">
              <div className="mb-6 grid grid-cols-1 gap-4 lg:grid-cols-3" aria-hidden="true">
                {[0, 1, 2].map((i) => (
                  <Card key={i} className="h-[144px] rounded-2xl shadow-sm">
                    <CardContent className="p-6">
                      <Skeleton className="h-3 w-28" />
                      <Skeleton className="mt-4 h-8 w-32" />
                      <Skeleton className="mt-4 h-4 w-48" />
                    </CardContent>
                  </Card>
                ))}
              </div>
              <div className="mb-6 grid grid-cols-1 gap-4 lg:grid-cols-3" aria-hidden="true">
                <Card className="h-[420px] rounded-2xl shadow-sm lg:col-span-2">
                  <CardContent className="p-6">
                    <Skeleton className="h-5 w-32" />
                    <Skeleton className="mt-4 h-[300px] w-full" />
                  </CardContent>
                </Card>
                <Card className="h-[420px] rounded-2xl shadow-sm">
                  <CardContent className="p-6">
                    <Skeleton className="h-5 w-40" />
                    <Skeleton className="mt-4 h-[230px] w-full" />
                  </CardContent>
                </Card>
              </div>
              <div className="grid grid-cols-1 gap-4 lg:grid-cols-3" aria-hidden="true">
                <Card className="h-[480px] rounded-2xl shadow-sm lg:col-span-2">
                  <CardContent className="p-6">
                    <Skeleton className="h-5 w-32" />
                    <Skeleton className="mt-4 h-[360px] w-full" />
                  </CardContent>
                </Card>
                <Card className="h-[480px] rounded-2xl shadow-sm">
                  <CardContent className="p-6">
                    <Skeleton className="h-5 w-44" />
                    <Skeleton className="mt-4 h-[300px] w-full" />
                  </CardContent>
                </Card>
              </div>
              <p className="py-6 text-center text-muted-foreground">
                Memuat ringkasan review...
              </p>
            </div>
          )}

          {summary && (<>
            {isEmpty && !loading && (
              <Alert variant="warning" role="status" className="mb-4">
                <AlertDescription>
                  Tidak ada review untuk filter terpilih. Coba longgarkan filter
                  kategori atau tahun.
                </AlertDescription>
                <Button
                  type="button"
                  variant="outline"
                  onClick={resetFilters}
                  className="mt-2 min-h-[44px] px-3 font-semibold"
                >
                  Reset filter
                </Button>
              </Alert>
            )}

            <section
              id="ringkasan"
              tabIndex={-1}
              className="mb-6 grid scroll-mt-20 grid-cols-1 gap-4 rounded-md focus:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset lg:grid-cols-3"
            >
              <Card className="rounded-2xl shadow-sm">
                <CardHeader>
                  <CardTitle className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                    <h2>Perlu Perbaikan Dulu</h2>
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  {riskyCategory ? (
                    <>
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="break-words text-[32px] font-bold leading-tight text-destructive">
                          {riskyCategory.label}
                        </p>
                        <Badge variant="destructive" className="tabular-nums">
                          {fmt1(riskyCategory.lowRatingShare)}% rating rendah
                        </Badge>
                      </div>
                      {topBadReason && (
                        <p className="mt-2 break-words text-sm leading-relaxed">
                          Keluhan utama: {topBadReason.reason} ({fmt1(topBadReason.share)}% dari rating 1-2).
                        </p>
                      )}
                    </>
                  ) : topBadReason ? (
                    <>
                      <p className="break-words text-[32px] font-bold leading-tight text-destructive">
                        {topBadReason.reason}
                      </p>
                      <p className="mt-2 text-sm tabular-nums leading-relaxed">
                        {fmtFull.format(topBadReason.count)} review ({fmt1(topBadReason.share)}% dari rating 1-2).
                      </p>
                    </>
                  ) : (
                    <>
                      <p className="break-words text-[32px] font-bold leading-tight text-destructive">
                        Tidak ada prioritas
                      </p>
                      <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
                        Belum ada keluhan utama untuk filter ini.
                      </p>
                    </>
                  )}
                </CardContent>
              </Card>
              <Card className="rounded-2xl shadow-sm">
                <CardHeader>
                  <CardTitle className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                    <h2>Kepuasan dan Respon</h2>
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <p className="break-words text-[32px] font-bold tabular-nums leading-tight text-primary">
                    {fmt1(summary.positiveShare)}%
                    <span className="ml-2 whitespace-nowrap text-sm font-semibold">positif</span>
                  </p>
                  <p className="mt-2 text-sm tabular-nums leading-relaxed">
                    Keluhan 1-2: {fmt1(summary.lowRatingShare)}% · Dibalas penjual: {fmt1(summary.sellerResponseRate)}%
                  </p>
                  <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                    Basis {fmtFull.format(summary.sentimentClassified || 0)} ulasan berteks
                  </p>
                </CardContent>
              </Card>
              <Card className="rounded-2xl shadow-sm">
                <CardHeader>
                  <CardTitle className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                    <h2>Volume dan Rating</h2>
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <p className="break-words text-[32px] font-bold tabular-nums leading-tight">
                    {fmtFull.format(summary.totalReviews)}
                    <span className="ml-2 whitespace-nowrap text-sm font-semibold text-muted-foreground">review</span>
                  </p>
                  <p className="mt-2 text-sm tabular-nums leading-relaxed">
                    Rata-rata rating {fmt1(summary.avgRating)} / 5 dari {fmtFull.format(summary.distinctProducts)} produk
                  </p>
                  <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                    {peak ? (
                      <>Puncak: {peak.period} ({fmtFull.format(peak.reviewCount)} review)</>
                    ) : (
                      "Belum ada puncak review untuk filter ini."
                    )}
                  </p>
                </CardContent>
              </Card>
            </section>

            <section
              id="tren-kategori"
              tabIndex={-1}
              className="mb-6 grid scroll-mt-20 grid-cols-1 gap-4 rounded-md focus:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset lg:grid-cols-3"
            >
              <Card className="rounded-2xl shadow-sm lg:col-span-2">
                <CardHeader className="pb-2">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <CardTitle>
                    <h2>Tren review</h2>
                  </CardTitle>
                  {peak && (
                    <p className="text-sm text-foreground">
                      <span className="font-semibold">Puncak:</span> {peak.period} (
                      {fmtFull.format(peak.reviewCount)} review, rating {fmt1(peak.avgRating)})
                    </p>
                  )}
                </div>
                </CardHeader>
                <CardContent>
                {trendPoints.length === 0 ? (
                  <p className="py-8 text-sm text-muted-foreground">
                    Tidak ada data tren untuk filter ini.
                  </p>
                ) : (
                  <>
                    <Suspense fallback={<Skeleton className="h-[300px] w-full" />}>
                      <TrendChart points={trendPoints} peak={peak} />
                    </Suspense>
                  </>
                )}
                </CardContent>
              </Card>

              <Card className="rounded-2xl shadow-sm">
                <CardHeader className="pb-2">
                  <CardTitle>
                    <h2>Review per kategori</h2>
                  </CardTitle>
                  <CardDescription>
                    {Math.min(8, byCategory.length)} kategori dengan review terbanyak
                  </CardDescription>
                </CardHeader>
                <CardContent>
                {byCategory.length === 0 ? (
                  <p className="py-8 text-sm text-muted-foreground">
                    Tidak ada data kategori untuk filter ini.
                  </p>
                ) : (
                  <>
                    <Suspense fallback={<Skeleton className="h-[230px] w-full" />}>
                      <CategoryBarChart data={byCategory} riskyCategory={riskyCategory} />
                    </Suspense>
                    <ul className="mt-4 text-sm text-muted-foreground">
                      {byCategory.slice(0, 4).map((d) => (
                        <li key={d.category} className="flex items-center justify-between gap-2 py-1">
                          <span className="min-w-0 tabular-nums">
                            {d.label} · {fmt1(d.avgRating)} ★ · {fmt1(d.lowRatingShare)}% rendah
                          </span>
                          <Button
                            type="button"
                            variant="ghost"
                            onClick={() => openAnnotationForm({ targetType: "category", targetKey: d.category, targetLabel: d.label, existing: annotationsByCategory[d.category] })}
                            className="min-h-[44px] shrink-0 px-2 text-sm font-semibold text-primary"
                          >
                            {annotationsByCategory[d.category] ? "Ubah tanda" : "Tandai"}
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
              tabIndex={-1}
              className="mb-6 grid scroll-mt-20 grid-cols-1 items-start gap-4 rounded-md focus:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset lg:grid-cols-3"
            >
              <Card className="rounded-2xl shadow-sm lg:col-span-2">
                <CardHeader className="pb-2">
                  <CardTitle>
                    <h2>Daftar produk</h2>
                  </CardTitle>
                </CardHeader>
                <CardContent>
                <div className="mb-3 flex flex-wrap items-end gap-3">
                  <div className="flex flex-col gap-1.5 text-sm font-semibold text-foreground">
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
                  <div className="flex flex-col text-sm font-semibold text-foreground">
                    <Label htmlFor="product-sort">Urutkan</Label>
                    <Select value={productSort} onValueChange={setProductSort}>
                      <SelectTrigger id="product-sort" aria-label="Urutkan" className="mt-1.5 w-full font-normal sm:w-56">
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
                  <Button asChild variant="outline" className="min-h-[44px] px-3 font-semibold text-primary">
                    <a href={API_BASE + "api/products/export.csv?" + productsExportParams.toString()}>
                      Unduh CSV
                    </a>
                  </Button>
                </div>
                <p className="mb-2 text-xs text-muted-foreground sm:hidden">
                  Geser tabel ke samping
                </p>
                <Table
                  tabIndex={0}
                  aria-label="Tabel produk paling banyak direview, geser ke samping di layar kecil"
                  className="w-full min-w-[640px] text-sm"
                >
                    <TableHeader>
                      <TableRow>
                        <TableHead className="px-2 py-2 text-xs uppercase tracking-wide text-muted-foreground">#</TableHead>
                        <TableHead className="px-2 py-2 text-xs uppercase tracking-wide text-muted-foreground">Produk</TableHead>
                        <TableHead className="px-2 py-2 text-right text-xs uppercase tracking-wide text-muted-foreground">Harga</TableHead>
                        <TableHead className="px-2 py-2 text-right text-xs uppercase tracking-wide text-muted-foreground">Review</TableHead>
                        <TableHead className="px-2 py-2 text-right text-xs uppercase tracking-wide text-muted-foreground">Rating</TableHead>
                        <TableHead className="px-2 py-2 text-right text-xs uppercase tracking-wide text-muted-foreground">Positif</TableHead>
                        <TableHead className="px-2 py-2 text-right text-xs uppercase tracking-wide text-muted-foreground">Aksi</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {productsData.length === 0 ? (
                        <TableRow>
                          <TableCell colSpan={7} className="px-2 py-4 text-muted-foreground">
                            Tidak ada produk untuk filter ini.
                          </TableCell>
                        </TableRow>
                      ) : (
                        productsData.map((r, i) => (
                          <TableRow key={r.productId}>
                            <TableCell className="px-2 py-2">{(productsPage - 1) * 10 + i + 1}</TableCell>
                            <TableCell className="max-w-[280px] px-2 py-2">
                              <span className="line-clamp-2 [overflow-wrap:anywhere]" title={r.productName}>{r.productName}</span>
                              {category === "" && (
                                <span className="block text-xs text-muted-foreground">{r.label}</span>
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
                                <Badge variant="secondary" className="mb-1 ml-auto block w-fit text-xs font-semibold uppercase tracking-wide text-primary">
                                  {annotationsByProduct[r.productId].status.replaceAll("_", " ")}
                                </Badge>
                              )}
                              <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                onClick={() => openAnnotationForm({ targetType: "product", targetKey: r.productId, targetLabel: r.productName, existing: annotationsByProduct[r.productId] })}
                                className="min-h-[44px] px-2.5 text-sm font-semibold text-primary"
                              >
                                {annotationsByProduct[r.productId] ? "Ubah tanda" : "Tandai"}
                              </Button>
                            </TableCell>
                          </TableRow>
                        ))
                      )}
                    </TableBody>
                </Table>
                <div className="mt-3 flex flex-wrap items-center gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    disabled={productsPage <= 1}
                    onClick={() => {
                      const prevPage = Math.max(productsPage - 1, 1);
                      setProductsPage(prevPage);
                      if (prevPage <= 1) {
                        window.setTimeout(() => productsPageInfoRef.current?.focus({ preventScroll: true }), 0);
                      }
                    }}
                    className="min-h-[44px] px-3"
                  >
                    Sebelumnya
                  </Button>
                  <span ref={productsPageInfoRef} tabIndex={-1} className="rounded-sm text-sm tabular-nums text-muted-foreground focus:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2">
                    Halaman {productsPage} dari {productsTotalPages || 1} · {fmtFull.format(productsTotal)} produk
                  </span>
                  <Button
                    type="button"
                    variant="outline"
                    disabled={productsPage >= productsTotalPages}
                    onClick={() => {
                      const nextPage = productsPage + 1;
                      setProductsPage(nextPage);
                      if (nextPage >= productsTotalPages) {
                        window.setTimeout(() => productsPageInfoRef.current?.focus({ preventScroll: true }), 0);
                      }
                    }}
                    className="min-h-[44px] px-3"
                  >
                    Berikutnya
                  </Button>
                </div>
                </CardContent>
              </Card>

              <Card className="rounded-2xl shadow-sm">
                <CardHeader className="pb-2">
                  <CardTitle>
                    <h2>Penyebab rating rendah</h2>
                  </CardTitle>
                  <CardDescription>
                    Keluhan dari {fmtFull.format(badReasons?.totalLowRating || 0)} review rating 1-2
                  </CardDescription>
                </CardHeader>
                <CardContent>
                {!badReasons || badReasons.reasons.length === 0 ? (
                  <p className="text-sm text-muted-foreground">
                    Tidak ada alasan rating rendah untuk filter ini.
                  </p>
                ) : (
                  <>
                  <ul className="space-y-3">
                    {badReasons.reasons.slice(0, 6).map((r) => (
                      <li key={r.reason}>
                        <div className="flex items-baseline justify-between gap-2 text-sm">
                          <span className="min-w-0 font-medium [overflow-wrap:anywhere]">{r.reason}</span>
                          <span className="shrink-0 whitespace-nowrap text-muted-foreground">
                            {fmtFull.format(r.count)} ({fmt1(r.share)}%)
                          </span>
                        </div>
                        <Progress
                          value={(r.count / badReasons.reasons[0].count) * 100}
                          aria-label={r.reason}
                          className="mt-1 h-2 [&>div]:bg-destructive"
                        />
                      </li>
                    ))}
                  </ul>
                </>
              )}
                </CardContent>
              </Card>
            </section>

          </>)}
        </main>

        {summary && (
          <section id="catatan-pengguna" tabIndex={-1} className="mb-6 scroll-mt-20 rounded-md focus:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset">
            <Card className="rounded-2xl shadow-sm">
              <CardHeader className="pb-2">
                <CardTitle>
                  <h2>Tindak Lanjut Saya</h2>
                </CardTitle>
                <CardDescription>
                  Daftar produk dan kategori yang Anda tandai untuk dicek ulang.
                </CardDescription>
              </CardHeader>
              <CardContent>
              {annotationGuideOnly ? (
                <p className="py-4 text-sm leading-relaxed text-muted-foreground">
                  Belum ada yang ditandai.{" "}
                  <a
                    href="#produk-penyebab"
                    className="rounded-sm font-semibold text-primary underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
                  >
                    Pilih produk atau kategori untuk ditandai
                  </a>{" "}
                  di bagian Produk dan Keluhan.
                </p>
              ) : (
                <>
              <div className="mb-4 flex flex-wrap items-center gap-2">
                {annotationStatusChips.map((chip) => (
                  <Button
                    key={chip.value || "semua"}
                    type="button"
                    variant={annotationStatus === chip.value ? "default" : "outline"}
                    aria-pressed={annotationStatus === chip.value}
                    onClick={() => {
                      setAnnotationStatus(annotationStatus === chip.value ? "" : chip.value);
                      setAnnotationPage(1);
                    }}
                    className="min-h-[44px] px-3 text-sm tabular-nums"
                  >
                    {chip.label} · {fmtFull.format(chip.count)}
                  </Button>
                ))}
                <div className="flex min-h-[44px] items-center gap-2 px-2 text-sm font-semibold text-foreground">
                  <Checkbox
                    id="annotation-watched-only"
                    checked={annotationWatchedOnly}
                    onCheckedChange={(checked) => { setAnnotationWatchedOnly(checked === true); setAnnotationPage(1); }}
                  />
                  <Label htmlFor="annotation-watched-only" className="inline-flex min-h-[44px] cursor-pointer items-center">Hanya yang dipantau</Label>
                </div>
              </div>
              <div className="mb-3 flex flex-wrap items-end gap-2">
                <div className="flex min-w-0 flex-1 flex-col gap-1.5 text-sm font-semibold text-foreground sm:max-w-sm">
                  <Label htmlFor="annotation-search">Cari catatan</Label>
                  <Input
                    id="annotation-search"
                    type="search"
                    value={annotationQuery}
                    onChange={(e) => { setAnnotationQuery(e.target.value); setAnnotationPage(1); }}
                    placeholder="Kata kunci catatan"
                    className="min-h-[44px] w-full px-2.5 font-normal"
                  />
                </div>
                <Button asChild variant="outline" className="min-h-[44px] px-3 font-semibold text-primary">
                  <a href={API_BASE + "api/annotations/export.csv?" + annotationExportParams.toString()}>
                    Unduh CSV
                  </a>
                </Button>
              </div>
              {annotationPanel.length === 0 ? (
                <p className="py-4 text-sm text-muted-foreground">
                  Belum ada catatan yang cocok. Gunakan tombol Tandai pada tabel produk atau daftar kategori untuk membuat catatan pertama.
                </p>
              ) : (
                <ul>
                  {annotationPanel.map((ann, index) => (
                    <Fragment key={ann._id}>
                      {index > 0 && <Separator />}
                      <li className="flex flex-wrap items-center gap-2 py-3">
                        <div className="min-w-0 flex-1">
                          <p className="text-sm font-medium">{annotationLabelFor(ann)}</p>
                          <p className="mt-1 flex flex-wrap items-center gap-1 text-xs text-muted-foreground">
                            <Badge variant="secondary" className="font-semibold uppercase tracking-wide text-primary">{ann.status.replaceAll("_", " ")}</Badge>
                            {ann.isWatched ? <span>· Dipantau</span> : ""}
                            <span>· Diubah{" "}{new Date(ann.updatedAt).toLocaleDateString("id-ID")}</span>
                          </p>
                          {ann.note && <p className="mt-1 text-sm text-foreground">{ann.note}</p>}
                        </div>
                        <Button
                          type="button"
                          variant="outline"
                          onClick={() => openAnnotationForm({ targetType: ann.targetType, targetKey: ann.targetKey, targetLabel: annotationLabelFor(ann), existing: ann })}
                          className="min-h-[44px] px-3 font-semibold text-primary"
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
                  onClick={() => {
                    const prevPage = Math.max(annotationPage - 1, 1);
                    setAnnotationPage(prevPage);
                    if (prevPage <= 1) {
                      window.setTimeout(() => annotationsPageInfoRef.current?.focus({ preventScroll: true }), 0);
                    }
                  }}
                  className="min-h-[44px] px-3"
                >
                  Sebelumnya
                </Button>
                <span ref={annotationsPageInfoRef} tabIndex={-1} className="rounded-sm text-sm tabular-nums text-muted-foreground focus:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2">
                  Halaman {annotationPage} · {fmtFull.format(annotationTotal)} catatan
                </span>
                <Button
                  type="button"
                  variant="outline"
                  disabled={annotationPage * 10 >= annotationTotal}
                  onClick={() => {
                    const nextPage = annotationPage + 1;
                    setAnnotationPage(nextPage);
                    if (nextPage * 10 >= annotationTotal) {
                      window.setTimeout(() => annotationsPageInfoRef.current?.focus({ preventScroll: true }), 0);
                    }
                  }}
                  className="min-h-[44px] px-3"
                >
                  Berikutnya
                </Button>
              </div>
                </>
              )}
              </CardContent>
            </Card>
          </section>
        )}

        {summary && (
          <>
            <Separator />
            <footer
              id="sumber-data"
              className="scroll-mt-20 pb-24 pt-4 text-sm leading-relaxed text-muted-foreground"
            >
              <p>Sumber data: Tokopedia Product and Review Dataset (Kaggle, 2025).</p>
            </footer>
          </>
        )}
      </div>
      {annotationForm && (
        <Dialog
          open={Boolean(annotationForm)}
          onOpenChange={(open) => {
            if (!open) setAnnotationForm(null);
          }}
        >
          <DialogContent
            className="max-w-md rounded-2xl p-4 shadow-xl sm:p-6"
            onCloseAutoFocus={(event) => {
              event.preventDefault();
              const trigger = annotationTriggerRef.current;
              if (trigger && trigger !== document.body && document.contains(trigger)) {
                trigger.focus({ preventScroll: true });
              }
            }}
          >
            <DialogHeader>
              <DialogTitle>
                {annotationForm.mode === "edit" ? "Ubah tanda" : "Tandai item"}
              </DialogTitle>
              <DialogDescription title={annotationForm.targetLabel} className="line-clamp-2">
                {annotationForm.targetLabel}
              </DialogDescription>
            </DialogHeader>
            <div className="flex flex-col text-sm font-semibold text-foreground">
              <Label htmlFor="annotation-status">Status tindak lanjut</Label>
              <Select
                value={annotationForm.status}
                onValueChange={(v) => setAnnotationForm((f) => ({ ...f, status: v }))}
              >
                <SelectTrigger id="annotation-status" aria-label="Status tindak lanjut" className="mt-1 w-full font-normal">
                  <SelectValue placeholder="Perlu dicek" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="perlu_dicek">Perlu dicek</SelectItem>
                  <SelectItem value="dipantau">Dipantau</SelectItem>
                  <SelectItem value="selesai">Selesai</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="flex min-h-[44px] items-center gap-2 px-2 text-sm font-medium text-foreground">
              <Checkbox
                id="annotation-form-watched"
                checked={annotationForm.isWatched}
                onCheckedChange={(checked) => setAnnotationForm((f) => ({ ...f, isWatched: checked === true }))}
              />
              <Label htmlFor="annotation-form-watched" className="inline-flex min-h-[44px] cursor-pointer items-center">
                {annotationForm.targetType === "product" ? "Pantau produk ini" : "Pantau kategori ini"}
              </Label>
            </div>
            <div className="flex flex-col gap-1 text-sm font-semibold text-foreground">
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
            <p className="text-right text-xs tabular-nums text-muted-foreground">{annotationForm.note.length}/500</p>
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
        <AlertDialog
          open={Boolean(confirmDialog)}
          onOpenChange={(open) => {
            if (!open) setConfirmDialog(null);
          }}
        >
          <AlertDialogContent
            className="max-w-md"
            onCloseAutoFocus={(event) => {
              event.preventDefault();
              if (confirmActionRef.current) {
                confirmActionRef.current = false;
                if (confirmFallbackRef.current === "presetToggle") {
                  presetToggleRef.current?.focus({ preventScroll: true });
                } else {
                  document.getElementById("catatan-pengguna")?.focus({ preventScroll: true });
                }
                return;
              }
              const trigger = confirmTriggerRef.current;
              if (trigger && trigger !== document.body && document.contains(trigger)) {
                trigger.focus({ preventScroll: true });
              }
            }}
          >
            <AlertDialogHeader>
              <AlertDialogTitle>{confirmDialog.title}</AlertDialogTitle>
              <AlertDialogDescription>
                {confirmDialog.message}
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel autoFocus className="min-h-[44px] px-4">
                Batal
              </AlertDialogCancel>
              <AlertDialogAction
                className="min-h-[44px] px-4"
                onClick={async () => {
                  const dialog = confirmDialog;
                  confirmActionRef.current = true;
                  setConfirmDialog(null);
                  try {
                    await dialog.onConfirm();
                  } catch {
                    setActionMessage("Tindakan gagal. Coba lagi.");
                  }
                }}
              >
                {confirmDialog.confirmLabel || "Hapus"}
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      )}
      <Toaster />

      {DATA_PARAMS.has("data") && (
        <nav aria-label="Data demo" className="fixed bottom-4 left-1/2 z-50 -translate-x-1/2">
          <div className="flex rounded-full bg-muted p-1 text-xs font-medium shadow">
            {DEMO_SEGMENTS.map((seg) => (
              <a
                key={seg.id}
                href={seg.href}
                aria-current={seg.active ? "true" : undefined}
                className={(seg.active ? "rounded-full bg-background px-3 py-1.5 text-foreground shadow" : "rounded-full px-3 py-1.5 text-muted-foreground") + " focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"}
              >
                {seg.label}
              </a>
            ))}
          </div>
        </nav>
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
