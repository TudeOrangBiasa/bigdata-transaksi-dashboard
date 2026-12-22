import { Suspense, lazy, useEffect, useRef, useState } from "react";
import { AlertTriangle, Download, MessageSquareText, Star, TrendingUp } from "lucide-react";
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
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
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
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Toaster } from "@/components/ui/sonner";
import { toast } from "sonner";
import { fmtFull, fmt1, fmtPrice } from "@/lib/format";
import { getFixtureData } from "@/lib/worst-case-data";
import { AnnotationTargetDialog } from "@/components/annotation-target-dialog";
import { ProductFormDialog } from "@/components/product-form-dialog";
import { ImportCsvDialog } from "@/components/import-csv-dialog";
import { MlInsightPanel } from "@/components/ml-insight-panel";

const loadCharts = () => import("@/components/charts");
const TrendChart = lazy(() =>
  loadCharts().then((m) => ({ default: m.TrendChart })),
);
const CategoryBarChart = lazy(() =>
  loadCharts().then((m) => ({ default: m.CategoryBarChart })),
);
const BadReasonsChart = lazy(() =>
  loadCharts().then((m) => ({ default: m.BadReasonsChart })),
);
const ProductDetailDialog = lazy(() =>
  import("@/components/product-detail-dialog").then((m) => ({
    default: m.ProductDetailDialog,
  })),
);
const loadPipelineFlow = () => import("@/components/pipeline-flow");
const PipelineFlow = lazy(() =>
  loadPipelineFlow().then((m) => ({ default: m.PipelineFlow })),
);

let chartsPrefetched = false;
function prefetchCharts() {
  if (chartsPrefetched) return;
  chartsPrefetched = true;
  loadCharts().catch(() => {
    chartsPrefetched = false;
  });
}

const loadAnnotationDialog = () => import("@/components/annotation-dialog");
const AnnotationDialog = lazy(() =>
  loadAnnotationDialog().then((m) => ({ default: m.AnnotationDialog })),
);
let annotationDialogPrefetched = false;
function prefetchAnnotationDialog() {
  if (annotationDialogPrefetched) return;
  annotationDialogPrefetched = true;
  loadAnnotationDialog().catch(() => {
    annotationDialogPrefetched = false;
  });
}

const loadConfirmDialog = () => import("@/components/confirm-dialog");
const ConfirmDialog = lazy(() =>
  loadConfirmDialog().then((m) => ({ default: m.ConfirmDialog })),
);
let confirmDialogPrefetched = false;
function prefetchConfirmDialog() {
  if (confirmDialogPrefetched) return;
  confirmDialogPrefetched = true;
  loadConfirmDialog().catch(() => {
    confirmDialogPrefetched = false;
  });
}

const loadAnnotationPanel = () => import("@/components/annotation-panel");
const AnnotationPanel = lazy(() =>
  loadAnnotationPanel().then((m) => ({ default: m.AnnotationPanel })),
);
let annotationPanelPrefetched = false;
function prefetchAnnotationPanel() {
  if (annotationPanelPrefetched) return;
  annotationPanelPrefetched = true;
  loadAnnotationPanel().catch(() => {
    annotationPanelPrefetched = false;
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
  if (res.status === 204) return null;
  const text = await res.text();
  if (!text) return null;
  return JSON.parse(text);
}

// Satu registry bagian dashboard. Navbar, id target, dan observer bagian
// aktif semua membaca daftar ini agar tautan dan tujuan tidak pernah meleset.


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
  const [activeTab, setActiveTab] = useState("ringkasan");
  const [selectedProductId, setSelectedProductId] = useState(null);
  const [annotationTargetOpen, setAnnotationTargetOpen] = useState(false);
  const [productForm, setProductForm] = useState(null);
  const [importCsvOpen, setImportCsvOpen] = useState(false);
  const presetToggleRef = useRef(null);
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
  const [debouncedAnnotationQuery, setDebouncedAnnotationQuery] = useState("");
  const [productsLoading, setProductsLoading] = useState(false);
  const [productsError, setProductsError] = useState("");
  const [isSavingPreset, setIsSavingPreset] = useState(false);
  const [isSavingAnnotation, setIsSavingAnnotation] = useState(false);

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
      if (fixture) {
        setSummary(fixture.summary);
        setByCategory(fixture.byCategory);
        setBadReasons(fixture.badReasons);
        setLoading(false);
        return;
      }
      try {
        const [nextSummary, nextByCategory, nextBad] = await Promise.all([
          fetchJson("/api/summary?" + params.toString()),
          fetchJson("/api/by-category?" + params.toString()),
          fetchJson("/api/bad-reasons?" + params.toString()),
        ]);
        if (cancelled) return;
        setSummary(nextSummary);
        setByCategory(nextByCategory);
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
  }, [category, year, reloadTick]);

  useEffect(() => {
    if (fixture) {
      setTrendPoints(fixture.trendPoints);
      return undefined;
    }
    let cancelled = false;
    const params = new URLSearchParams();
    if (category) params.set("category", category);
    if (year) params.set("year", year);
    params.set("granularity", granularity);
    fetchJson("/api/trend?" + params.toString())
      .then((r) => {
        if (!cancelled) setTrendPoints(r.points || []);
      })
      .catch(() => {
        if (!cancelled) setTrendPoints([]);
      });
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
    if (fixture) {
      setProductsData(fixture.topProducts);
      setProductsTotal(fixture.topProducts.length);
      setProductsTotalPages(1);
      setProductsLoading(false);
      setProductsError("");
      return undefined;
    }
    let cancelled = false;
    setProductsLoading(true);
    setProductsError("");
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
        setProductsLoading(false);
      })
      .catch(() => {
        if (!cancelled) {
          setProductsData([]);
          setProductsTotal(0);
          setProductsTotalPages(0);
          setProductsLoading(false);
          setProductsError("Gagal memuat daftar produk.");
        }
      });
    return () => {
      cancelled = true;
    };
  }, [category, year, debouncedProductQuery, productSort, productsPage, reloadTick]);

  useEffect(() => {
    if (productsData.length === 0) return;
    setProductLabels((prev) => {
      const next = { ...prev };
      for (const r of productsData) next[r.productId] = r.productName;
      return next;
    });
  }, [productsData]);

  async function reloadPresets() {
    if (fixture) {
      setSavedPresets([]);
      return;
    }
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
    if (fixture) {
      setAnnotationsByProduct({});
      return undefined;
    }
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
    if (fixture) {
      setAnnotationsByCategory({});
      return undefined;
    }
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
    const t = setTimeout(() => {
      setDebouncedAnnotationQuery(annotationQuery.trim());
    }, 300);
    return () => clearTimeout(t);
  }, [annotationQuery]);

  useEffect(() => {
    if (fixture) {
      setAnnotationPanel([]);
      setAnnotationTotal(0);
      setAnnotationPanelLoaded(true);
      return undefined;
    }
    let cancelled = false;
    const params = new URLSearchParams();
    if (annotationStatus) params.set("status", annotationStatus);
    if (annotationWatchedOnly) params.set("isWatched", "true");
    if (debouncedAnnotationQuery) params.set("q", debouncedAnnotationQuery);
    params.set("page", String(annotationPage));
    params.set("pageSize", "10");
    fetchJson("/api/annotations?" + params.toString())
      .then((r) => {
        if (cancelled) return;
        setAnnotationPanel(r.data || []);
        setAnnotationTotal(r.total || 0);
        setAnnotationPanelLoaded(true);
        if ((r.data || []).length === 0 && r.total > 0 && annotationPage > 1) {
          setAnnotationPage(Math.max(1, Math.ceil(r.total / 10)));
        }
      })
      .catch(() => {
        if (!cancelled) {
          setAnnotationPanel([]);
          setAnnotationTotal(0);
          setAnnotationPanelLoaded(true);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [annotationStatus, annotationWatchedOnly, debouncedAnnotationQuery, annotationPage, annotationRefreshTick]);

  useEffect(() => {
    if (fixture) {
      setAnnotationCounts({ perlu_dicek: 0, dipantau: 0, selesai: 0 });
      return undefined;
    }
    let cancelled = false;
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
    return () => {
      cancelled = true;
    };
  }, [annotationRefreshTick]);

  useEffect(() => {
    if (!actionMessage) return;
    toast.success(actionMessage);
    setActionMessage("");
  }, [actionMessage]);

  function applyPreset(preset) {
    setCategory(preset.filters?.category || "");
    setYear(preset.filters?.year || "");
    setGranularity(preset.filters?.granularity === "year" ? "year" : "month");
    setProductSort(preset.filters?.sort || "reviewCount_desc");
    setProductsPage(1);
    setActionMessage("Tampilan " + preset.name + " diterapkan.");
  }

  async function savePreset() {
    setPresetError("");
    if (fixture) {
      setPresetError("Mode demo data hanya baca. Muat ulang tanpa parameter data untuk menulis.");
      return;
    }
    if (isSavingPreset) return;
    setIsSavingPreset(true);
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
    } finally {
      setIsSavingPreset(false);
    }
  }

  function askDeletePreset(preset) {
    if (fixture) {
      setActionMessage("Mode demo data hanya baca. Muat ulang tanpa parameter data untuk menulis.");
      return;
    }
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

  function openAnnotationTargetPicker() {
    if (fixture) {
      setActionMessage("Mode demo data hanya baca. Muat ulang tanpa parameter data untuk menulis.");
      return;
    }
    annotationTriggerRef.current = document.activeElement;
    setAnnotationTargetOpen(true);
  }

  function handleAnnotationTargetPick(target) {
    setAnnotationTargetOpen(false);
    const existing = target.targetType === "category"
      ? annotationsByCategory[target.targetKey]
      : annotationsByProduct[target.targetKey];
    openAnnotationForm({ ...target, existing });
  }

  function refreshCatalog() {
    if (fixture) return;
    setReloadTick((t) => t + 1);
    fetchJson("/api/health").then(setHealth).catch(() => {});
    fetchJson("/api/filters").then(setFilters).catch(() => {});
  }

  function askDeleteProduct(row) {
    if (fixture) {
      setActionMessage("Mode demo data hanya baca. Muat ulang tanpa parameter data untuk menulis.");
      return;
    }
    confirmTriggerRef.current = document.activeElement;
    confirmFallbackRef.current = "panel";
    confirmActionRef.current = false;
    setConfirmDialog({
      title: "Hapus produk",
      message: 'Hapus produk "' + row.productName + '" beserta ' + fmtFull.format(row.reviewCount || 0) + ' ulasan? Tindakan ini tidak bisa dibatalkan.',
      confirmLabel: "Hapus produk",
      onConfirm: async () => {
        const res = await fetchJson("/api/products/" + row.productId, { method: "DELETE" });
        setActionMessage("Produk dihapus." + (res?.reviewsDeleted ? " " + res.reviewsDeleted + " ulasan ikut dihapus." : ""));
        refreshCatalog();
      },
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
    if (fixture) {
      setAnnotationForm((f) => (f ? { ...f, error: "Mode demo data hanya baca. Muat ulang tanpa parameter data untuk menulis." } : f));
      return;
    }
    if (isSavingAnnotation) return;
    setIsSavingAnnotation(true);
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
            setAnnotationForm((f) => (f ? {
              ...f,
              mode: "edit",
              id: existing._id,
              error: "Catatan sudah ada, dialihkan ke mode ubah.",
            } : f));
            return;
          }
        } catch { /* jatuh ke pesan umum di bawah */ }
      }
      setAnnotationForm((f) => (f ? {
        ...f,
        error: String(err.message).includes("422")
          ? "Produk atau kategori tidak ditemukan."
          : "Catatan gagal disimpan. Coba lagi.",
      } : f));
    } finally {
      setIsSavingAnnotation(false);
    }
  }

  function askDeleteAnnotation(ann) {
    if (fixture) {
      setActionMessage("Mode demo data hanya baca. Muat ulang tanpa parameter data untuk menulis.");
      return;
    }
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

  async function runConfirmedAction(dialog) {
    setConfirmDialog(null);
    try {
      await dialog.onConfirm();
    } catch {
      toast.error("Tindakan gagal. Coba lagi.");
    }
  }

  // Filter ikut URL sebagai query string agar tautan terfilter bisa dibagikan
  // dan refresh tidak kehilangan pilihan. replaceState dipakai supaya riwayat
  // tombol Back browser tidak menumpuk setiap kali filter diganti.
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    params.delete("category");
    params.delete("year");
    params.delete("granularity");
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
    setProductQuery("");
    setProductSort("reviewCount_desc");
    setProductsPage(1);
    // Tombol Reset hilang dari DOM begitu filter kosong, jadi fokus
    // dipindah ke combobox pertama agar tidak jatuh ke body.
    document.getElementById("filter-category")?.focus();
  }
  const productsExportParams = new URLSearchParams();
  if (debouncedProductQuery) productsExportParams.set("q", debouncedProductQuery);
  if (category) productsExportParams.set("category", category);
  if (year) productsExportParams.set("year", year);
  productsExportParams.set("sort", productSort);
  productsExportParams.set("page", String(productsPage));
  productsExportParams.set("pageSize", "10");

  const annotationExportParams = new URLSearchParams();
  if (annotationStatus) annotationExportParams.set("status", annotationStatus);
  if (annotationWatchedOnly) annotationExportParams.set("isWatched", "true");
  if (debouncedAnnotationQuery) annotationExportParams.set("q", debouncedAnnotationQuery);
  annotationExportParams.set("page", String(annotationPage));
  annotationExportParams.set("pageSize", "10");

  const totalAnnotationsCount =
    annotationCounts.perlu_dicek +
    annotationCounts.dipantau +
    annotationCounts.selesai;

  const selectClass = "mt-1.5 h-10 w-full sm:w-48";

  return (
    <div className="min-h-screen bg-muted/30 text-foreground">
      <a
        href="#konten-utama"
        className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-50 focus:rounded-md focus:bg-primary focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-primary-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
      >
        Lewati ke konten utama
      </a>

      <Tabs value={activeTab} onValueChange={(v) => {
        setActiveTab(v);
        if (v === "tindak-lanjut") prefetchAnnotationPanel();
      }}>
        <header className="sticky top-0 z-40 border-b border-border bg-card/95 backdrop-blur">
          <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
            <div className="min-w-0">
              <h1 className="text-lg font-semibold tracking-tight sm:text-xl">
                Dashboard Sentimen Review Tokopedia
              </h1>
              {!error && (
                <p className="text-xs text-muted-foreground">{healthText}</p>
              )}
            </div>
            <TabsList aria-label="Tampilan dashboard">
              <TabsTrigger value="ringkasan">Ringkasan &amp; Tren</TabsTrigger>
              <TabsTrigger value="produk">Produk &amp; Keluhan</TabsTrigger>
              <TabsTrigger value="tindak-lanjut" onMouseEnter={prefetchAnnotationPanel} onFocus={prefetchAnnotationPanel}>
                Tindak Lanjut
                {totalAnnotationsCount > 0 && (
                  <Badge variant="secondary" className="ml-1 px-1.5 py-0 text-xs tabular-nums">
                    {totalAnnotationsCount}
                  </Badge>
                )}
              </TabsTrigger>
              <TabsTrigger value="alur" onMouseEnter={() => loadPipelineFlow()} onFocus={() => loadPipelineFlow()}>
                Alur Sistem
              </TabsTrigger>
            </TabsList>
          </div>
        </header>

        <div className="mx-auto max-w-7xl px-4 py-5 sm:px-6">
          <div className="mb-5 rounded-lg border border-border bg-card p-3 sm:p-4">
            <div className="flex flex-wrap items-end gap-3">
              <div className="flex min-w-0 flex-1 flex-col sm:flex-none">
                <Label htmlFor="filter-category" className="text-xs font-medium text-muted-foreground">Kategori</Label>
                <Select
                  value={category || "__all"}
                  onValueChange={(v) => { setCategory(v === "__all" ? "" : v); setProductsPage(1); }}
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
              <div className="flex min-w-0 flex-1 flex-col sm:flex-none">
                <Label htmlFor="filter-year" className="text-xs font-medium text-muted-foreground">Tahun review</Label>
                <Select
                  value={year || "__all"}
                  onValueChange={(v) => { setYear(v === "__all" ? "" : v); setProductsPage(1); }}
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
              {activeTab === "ringkasan" && (
                <div className="flex min-w-0 flex-1 flex-col sm:flex-none">
                  <Label htmlFor="filter-granularity" className="text-xs font-medium text-muted-foreground">Tren per</Label>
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
              )}
              <div className="flex flex-wrap items-center gap-2 sm:ml-auto">
                {hasActiveFilter && (
                  <Button type="button" variant="ghost" onClick={resetFilters} className="h-10 px-3.5 text-sm transition-all duration-150 active:scale-[0.98]">
                    Reset filter
                  </Button>
                )}
                <Button
                  type="button"
                  variant="outline"
                  ref={presetToggleRef}
                  onClick={() => setShowPresetForm((v) => !v)}
                  className="h-10 px-3.5 text-sm transition-all duration-150 active:scale-[0.98]"
                >
                  Simpan tampilan
                </Button>
              </div>
            </div>

            {loading && summary && (
              <div role="status" className="mt-2 inline-flex items-center gap-2 text-xs text-muted-foreground">
                <Spinner />
                Memuat data untuk filter baru...
              </div>
            )}

            {showPresetForm && (
              <div className="mt-3 flex flex-wrap items-end gap-2 border-t border-border pt-3">
                <div className="flex flex-col gap-1">
                  <Label htmlFor="preset-name" className="text-xs font-medium text-muted-foreground">Nama tampilan</Label>
                  <Input
                    id="preset-name"
                    type="text"
                    value={presetName}
                    onChange={(e) => setPresetName(e.target.value)}
                    maxLength={60}
                    placeholder="Misal Elektronik 2025"
                    className="h-10 w-full px-3 sm:w-64"
                  />
                </div>
                <Button type="button" disabled={isSavingPreset || !presetName.trim()} onClick={savePreset} className="h-10 px-3.5">
                  Simpan
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => { setShowPresetForm(false); setPresetError(""); presetToggleRef.current?.focus({ preventScroll: true }); }}
                  className="h-10 px-3.5"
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
              <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-border pt-3" aria-label="Preset tampilan tersimpan">
                <span className="text-xs font-medium text-muted-foreground">Tersimpan:</span>
                {savedPresets.map((p) => (
                  <span key={p._id} className="inline-flex items-center gap-1 rounded-md border border-border bg-muted/40 pl-2.5 pr-1 text-xs">
                    <Button type="button" variant="ghost" onClick={() => applyPreset(p)} className="h-7 px-1 text-xs font-medium text-foreground">{p.name}</Button>
                    <Button type="button" variant="ghost" size="icon" onMouseEnter={prefetchConfirmDialog} onFocus={prefetchConfirmDialog} onTouchStart={prefetchConfirmDialog} onClick={() => askDeletePreset(p)} aria-label={"Hapus tampilan " + p.name} className="h-7 w-7 text-sm text-muted-foreground">×</Button>
                  </span>
                ))}
              </div>
            )}
          </div>

          {error && (
            <Alert variant="destructive" className="mb-5">
              <AlertDescription>Gagal memuat data dashboard. Silakan coba muat ulang.</AlertDescription>
              <Button type="button" variant="outline" onClick={() => setReloadTick((tick) => tick + 1)} className="mt-2 h-9 px-3 font-semibold">
                Coba muat ulang
              </Button>
            </Alert>
          )}

          {actionMessage && (
            <Alert className="mb-5 border-primary/40 bg-primary/5">
              <AlertDescription>{actionMessage}</AlertDescription>
            </Alert>
          )}

          <main id="konten-utama" tabIndex={-1} className="focus:outline-none">
            {loading && !summary && (
              <div className="space-y-4" aria-busy="true" aria-label="Memuat data dashboard">
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
                  <Skeleton className="h-28 w-full rounded-lg" />
                  <Skeleton className="h-28 w-full rounded-lg" />
                  <Skeleton className="h-28 w-full rounded-lg" />
                  <Skeleton className="h-28 w-full rounded-lg" />
                </div>
                <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
                  <Skeleton className="h-[380px] w-full rounded-lg lg:col-span-7" />
                  <Skeleton className="h-[380px] w-full rounded-lg lg:col-span-5" />
                </div>
              </div>
            )}

            {summary && (
              <>
                {isEmpty && (
                  <Alert className="mb-5">
                    <AlertDescription>Tidak ada review untuk kombinasi filter ini.</AlertDescription>
                    <Button type="button" variant="outline" onClick={resetFilters} className="mt-2 h-9 px-3 font-semibold">
                      Reset filter
                    </Button>
                  </Alert>
                )}

                <TabsContent value="ringkasan" className="space-y-5">
                  <section aria-label="Ringkasan metrik utama" className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
                    <Card className="rounded-lg shadow-none transition-all duration-200 hover:-translate-y-0.5 hover:border-sky-300">
                      <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-1.5">
                        <CardTitle className="text-sm font-medium text-muted-foreground">Total Review</CardTitle>
                        <span className="flex h-7 w-7 items-center justify-center rounded-md bg-sky-50 text-sky-600">
                          <MessageSquareText className="h-4 w-4" />
                        </span>
                      </CardHeader>
                      <CardContent>
                        <div className="text-2xl font-bold tabular-nums">{fmtFull.format(summary.totalReviews)}</div>
                        <p className="mt-1 text-xs text-muted-foreground">
                          Dari {fmtFull.format(summary.distinctProducts)} produk berulasan
                        </p>
                      </CardContent>
                    </Card>

                    <Card className="rounded-lg shadow-none transition-all duration-200 hover:-translate-y-0.5 hover:border-amber-300">
                      <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-1.5">
                        <CardTitle className="text-sm font-medium text-muted-foreground">Rata-rata Rating</CardTitle>
                        <span className="flex h-7 w-7 items-center justify-center rounded-md bg-amber-50 text-amber-600">
                          <Star className="h-4 w-4" />
                        </span>
                      </CardHeader>
                      <CardContent>
                        <div className="text-2xl font-bold tabular-nums">
                          {fmt1(summary.avgRating)} <span className="text-sm font-normal text-muted-foreground">/ 5</span>
                        </div>
                        <p className="mt-1 text-xs text-muted-foreground">
                          {fmt1(summary.sellerResponseRate)}% dibalas penjual
                        </p>
                      </CardContent>
                    </Card>

                    <Card className="rounded-lg shadow-none transition-all duration-200 hover:-translate-y-0.5 hover:border-emerald-300">
                      <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-1.5">
                        <CardTitle className="text-sm font-medium text-muted-foreground">Sentimen Positif</CardTitle>
                        <span className="flex h-7 w-7 items-center justify-center rounded-md bg-emerald-50 text-emerald-600">
                          <TrendingUp className="h-4 w-4" />
                        </span>
                      </CardHeader>
                      <CardContent>
                        <div className="flex items-baseline gap-2">
                          <span className="text-2xl font-bold tabular-nums text-emerald-700">{fmt1(summary.positiveShare)}%</span>
                          <Badge variant="outline" className="border-emerald-200 bg-emerald-50 text-emerald-700 tabular-nums">
                            {fmt1(summary.lowRatingShare)}% rendah
                          </Badge>
                        </div>
                        <p className="mt-1 text-xs text-muted-foreground">
                          Basis {fmtFull.format(summary.sentimentClassified || 0)} ulasan berteks
                        </p>
                      </CardContent>
                    </Card>

                    <Card className="rounded-lg shadow-none transition-all duration-200 hover:-translate-y-0.5 hover:border-rose-300">
                      <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-1.5">
                        <CardTitle className="text-sm font-medium text-muted-foreground">Prioritas Perbaikan</CardTitle>
                        <span className="flex h-7 w-7 items-center justify-center rounded-md bg-rose-50 text-rose-600">
                          <AlertTriangle className="h-4 w-4" />
                        </span>
                      </CardHeader>
                      <CardContent>
                        <div className="flex items-center gap-2">
                          <span className="truncate text-2xl font-bold text-destructive">
                            {riskyCategory ? riskyCategory.label : topBadReason ? topBadReason.reason : "Aman"}
                          </span>
                          {riskyCategory && (
                            <Badge variant="destructive" className="shrink-0 tabular-nums">
                              {fmt1(riskyCategory.lowRatingShare)}%
                            </Badge>
                          )}
                        </div>
                        <p className="mt-1 truncate text-xs text-muted-foreground">
                          {topBadReason
                            ? `Keluhan utama: ${topBadReason.reason} (${fmt1(topBadReason.share)}%)`
                            : "Belum ada keluhan utama"}
                        </p>
                      </CardContent>
                    </Card>
                  </section>

                  <section aria-label="Grafik tren dan kategori" className="grid grid-cols-1 gap-4 lg:grid-cols-12">
                    <Card className="rounded-lg shadow-none lg:col-span-7">
                      <CardHeader className="pb-2">
                        <div className="flex flex-wrap items-baseline justify-between gap-2">
                          <div>
                            <CardTitle className="text-base">Tren Volume &amp; Rating Rendah</CardTitle>
                            <CardDescription>Perbandingan jumlah review dengan keluhan rating 1-2</CardDescription>
                          </div>
                          {peak && (
                            <span className="text-xs font-medium text-muted-foreground">
                              Puncak: <span className="text-foreground">{peak.period}</span> ({fmtFull.format(peak.reviewCount)} review)
                            </span>
                          )}
                        </div>
                      </CardHeader>
                      <CardContent>
                        {trendPoints.length === 0 ? (
                          <p className="py-12 text-center text-sm text-muted-foreground">Tidak ada data tren untuk filter ini.</p>
                        ) : (
                          <Suspense fallback={<Skeleton className="h-[320px] w-full" />}>
                            <TrendChart points={trendPoints} peak={peak} />
                          </Suspense>
                        )}
                      </CardContent>
                    </Card>

                    <Card className="rounded-lg shadow-none lg:col-span-5">
                      <CardHeader className="pb-2">
                        <CardTitle className="text-base">Review per Kategori</CardTitle>
                        <CardDescription>
                          {Math.min(8, byCategory.length)} kategori dengan volume review terbanyak
                        </CardDescription>
                      </CardHeader>
                      <CardContent>
                        {byCategory.length === 0 ? (
                          <p className="py-12 text-center text-sm text-muted-foreground">Tidak ada data kategori untuk filter ini.</p>
                        ) : (
                          <Suspense fallback={<Skeleton className="h-[320px] w-full" />}>
                            <CategoryBarChart
                              data={byCategory}
                              riskyCategory={riskyCategory}
                              activeCategory={category}
                              onSelectCategory={(slug) => {
                                setCategory((prev) => (prev === slug ? "" : slug));
                                setProductsPage(1);
                              }}
                            />
                          </Suspense>
                        )}
                      </CardContent>
                    </Card>
                  </section>

                  <section aria-label="Penyebab keluhan dan ringkasan kategori" className="grid grid-cols-1 gap-4 lg:grid-cols-12">
                    <Card className="rounded-lg shadow-none lg:col-span-6">
                      <CardHeader className="pb-3">
                        <CardTitle className="text-base">Penyebab Rating Rendah</CardTitle>
                        <CardDescription>
                          Distribusi keluhan dari {fmtFull.format(badReasons?.totalLowRating || 0)} review rating 1-2
                        </CardDescription>
                      </CardHeader>
                      <CardContent>
                        {!badReasons || badReasons.reasons.length === 0 ? (
                          <p className="py-6 text-sm text-muted-foreground">Tidak ada alasan rating rendah untuk filter ini.</p>
                        ) : (
                          <Suspense fallback={<Skeleton className="h-[240px] w-full" />}>
                            <BadReasonsChart
                              reasons={badReasons.reasons}
                              totalLowRating={badReasons.totalLowRating}
                            />
                          </Suspense>
                        )}
                      </CardContent>
                    </Card>

                    <Card className="rounded-lg shadow-none lg:col-span-6">
                      <CardHeader className="pb-3">
                        <div className="flex items-center justify-between gap-2">
                          <div>
                            <CardTitle className="text-base">Kategori Teratas</CardTitle>
                            <CardDescription>Perbandingan rating, rasio keluhan, dan penandaan</CardDescription>
                          </div>
                          <Button type="button" variant="ghost" size="sm" onClick={() => setActiveTab("produk")} className="text-xs text-primary">
                            Lihat semua produk
                          </Button>
                        </div>
                      </CardHeader>
                      <CardContent>
                        {byCategory.length === 0 ? (
                          <p className="py-6 text-sm text-muted-foreground">Tidak ada data kategori untuk filter ini.</p>
                        ) : (
                          <Table className="text-sm">
                            <TableHeader>
                              <TableRow>
                                <TableHead className="h-8 px-2 text-xs">Kategori</TableHead>
                                <TableHead className="h-8 px-2 text-right text-xs">Rating</TableHead>
                                <TableHead className="h-8 px-2 text-right text-xs">Rendah</TableHead>
                                <TableHead className="h-8 px-2 text-right text-xs">Aksi</TableHead>
                              </TableRow>
                            </TableHeader>
                            <TableBody>
                              {byCategory.slice(0, 5).map((d) => (
                                <TableRow key={d.category}>
                                  <TableCell className="px-2 py-2 font-medium">{d.label}</TableCell>
                                  <TableCell className="px-2 py-2 text-right tabular-nums">{fmt1(d.avgRating)}</TableCell>
                                  <TableCell className="px-2 py-2 text-right tabular-nums">
                                    <span className={d.lowRatingShare >= 3 ? "font-medium text-destructive" : "text-muted-foreground"}>
                                      {fmt1(d.lowRatingShare)}%
                                    </span>
                                  </TableCell>
                                  <TableCell className="px-2 py-2 text-right">
                                    <Button
                                      type="button"
                                      variant="ghost"
                                      size="sm"
                                      onMouseEnter={prefetchAnnotationDialog}
                                      onFocus={prefetchAnnotationDialog}
                                      onClick={() => openAnnotationForm({ targetType: "category", targetKey: d.category, targetLabel: d.label, existing: annotationsByCategory[d.category] })}
                                      className="h-8 px-2 text-xs font-medium text-primary"
                                    >
                                      {annotationsByCategory[d.category] ? "Ubah tanda" : "Tandai"}
                                    </Button>
                                  </TableCell>
                                </TableRow>
                              ))}
                            </TableBody>
                          </Table>
                        )}
                      </CardContent>
                    </Card>
                  </section>
                  {!fixture && <MlInsightPanel />}
                </TabsContent>

                <TabsContent value="produk">
                  <Card className="rounded-lg shadow-none">
                    <CardHeader className="pb-3">
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <div>
                          <CardTitle className="text-base">Daftar Produk</CardTitle>
                          <CardDescription>
                            Cari, urutkan, dan tandai produk untuk tindak lanjut owner
                          </CardDescription>
                        </div>
                        <div className="flex flex-wrap items-center gap-2">
                          <Button
                            type="button"
                            variant="outline"
                            className="h-10 gap-1.5 px-3.5 text-sm font-medium"
                            onClick={() => {
                              if (fixture) {
                                setActionMessage("Mode demo data hanya baca. Muat ulang tanpa parameter data untuk menulis.");
                                return;
                              }
                              setProductForm({ mode: "create" });
                            }}
                          >
                            Tambah Produk
                          </Button>
                          <Button
                            type="button"
                            variant="outline"
                            className="h-10 gap-1.5 px-3.5 text-sm font-medium"
                            onClick={() => {
                              if (fixture) {
                                setActionMessage("Mode demo data hanya baca. Muat ulang tanpa parameter data untuk menulis.");
                                return;
                              }
                              setImportCsvOpen(true);
                            }}
                          >
                            Import CSV
                          </Button>
                          <Button asChild variant="outline" className="h-10 gap-1.5 px-3.5 text-sm font-medium text-primary transition-all duration-150 active:scale-[0.98]">
                            <a href={API_BASE + "api/products/export.csv?" + productsExportParams.toString()}>
                              <Download className="h-4 w-4" />
                              Unduh CSV
                            </a>
                          </Button>
                        </div>
                      </div>
                    </CardHeader>
                    <CardContent>
                      <div className="mb-4 flex flex-wrap items-end gap-3">
                        <div className="flex flex-1 flex-col gap-1 sm:max-w-xs">
                          <Label htmlFor="product-search" className="text-xs font-medium text-muted-foreground">Cari produk</Label>
                          <Input
                            id="product-search"
                            type="search"
                            maxLength={80}
                            value={productQuery}
                            onChange={(e) => setProductQuery(e.target.value)}
                            placeholder="Misal rak atau setrika"
                            className="h-10 w-full px-3 sm:w-72"
                          />
                        </div>
                        <div className="flex flex-col gap-1">
                          <Label htmlFor="product-sort" className="text-xs font-medium text-muted-foreground">Urutkan</Label>
                          <Select value={productSort} onValueChange={setProductSort}>
                            <SelectTrigger id="product-sort" aria-label="Urutkan" className="mt-0 h-10 w-full sm:w-56">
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
                      </div>

                      {productsError && (
                        <Alert variant="destructive" className="mb-3">
                          <AlertDescription className="flex flex-wrap items-center gap-2">
                            <span className="flex-1">{productsError}</span>
                            <Button type="button" variant="outline" size="sm" onClick={() => setReloadTick((t) => t + 1)}>
                              Coba muat ulang
                            </Button>
                          </AlertDescription>
                        </Alert>
                      )}

                      {productsLoading && productsData.length === 0 ? (
                        <Skeleton className="mb-3 h-56 w-full" aria-hidden="true" />
                      ) : (
                        <Table
                          tabIndex={0}
                          aria-label="Tabel produk"
                          className="w-full min-w-[680px] text-sm"
                        >
                          <TableHeader>
                            <TableRow>
                              <TableHead className="w-12 px-2 py-2 text-xs text-muted-foreground">#</TableHead>
                              <TableHead className="px-2 py-2 text-xs text-muted-foreground">Produk</TableHead>
                              <TableHead className="px-2 py-2 text-right text-xs text-muted-foreground">Harga</TableHead>
                              <TableHead className="px-2 py-2 text-right text-xs text-muted-foreground">Review</TableHead>
                              <TableHead className="px-2 py-2 text-right text-xs text-muted-foreground">Rating</TableHead>
                              <TableHead className="px-2 py-2 text-right text-xs text-muted-foreground">Sentimen Positif</TableHead>
                              <TableHead className="px-2 py-2 text-right text-xs text-muted-foreground">Aksi</TableHead>
                            </TableRow>
                          </TableHeader>
                          <TableBody>
                            {productsData.length === 0 ? (
                              <TableRow>
                                <TableCell colSpan={7} className="px-2 py-6 text-center text-muted-foreground">
                                  Tidak ada produk untuk filter ini.
                                </TableCell>
                              </TableRow>
                            ) : (
                              productsData.map((r, i) => (
                                <TableRow key={r.productId}>
                                  <TableCell className="px-2 py-2.5 tabular-nums text-muted-foreground">{(productsPage - 1) * 10 + i + 1}</TableCell>
                                  <TableCell className="max-w-[380px] px-2 py-2.5">
                                    <button
                                      type="button"
                                      onClick={() => setSelectedProductId(r.productId)}
                                      className="line-clamp-2 text-left font-medium text-foreground underline-offset-4 hover:text-primary hover:underline [overflow-wrap:anywhere] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                                      title={r.productName}
                                    >
                                      {r.productName}
                                    </button>
                                    {category === "" && (
                                      <span className="block text-xs text-muted-foreground">{r.label}</span>
                                    )}
                                  </TableCell>
                                  <TableCell className="whitespace-nowrap px-2 py-2.5 text-right tabular-nums">
                                    {fmtPrice(r.priceIdr)}
                                  </TableCell>
                                  <TableCell className="px-2 py-2.5 text-right tabular-nums">
                                    {fmtFull.format(r.reviewCount)}
                                  </TableCell>
                                  <TableCell className="px-2 py-2.5 text-right tabular-nums">{fmt1(r.avgRating)}</TableCell>
                                  <TableCell className="px-2 py-2.5 text-right tabular-nums">
                                    {fmt1(r.positiveShare)}%
                                  </TableCell>
                                  <TableCell className="px-2 py-2.5 text-right">
                                    <div className="inline-flex items-center justify-end gap-1.5">
                                      <Button
                                        type="button"
                                        variant="ghost"
                                        size="sm"
                                        onClick={() => setSelectedProductId(r.productId)}
                                        className="h-8 px-2.5 text-xs font-medium text-foreground"
                                      >
                                        Detail
                                      </Button>
                                      <Button
                                        type="button"
                                        variant="outline"
                                        size="sm"
                                        onClick={() => {
                                          if (fixture) {
                                            setActionMessage("Mode demo data hanya baca. Muat ulang tanpa parameter data untuk menulis.");
                                            return;
                                          }
                                          setProductForm({ mode: "edit", productId: r.productId });
                                        }}
                                        className="h-8 px-2.5 text-xs font-medium"
                                      >
                                        Ubah
                                      </Button>
                                      <Button
                                        type="button"
                                        variant="outline"
                                        size="sm"
                                        onClick={() => askDeleteProduct(r)}
                                        className="h-8 px-2.5 text-xs font-medium text-destructive"
                                      >
                                        Hapus
                                      </Button>
                                      <Button
                                        type="button"
                                        variant="outline"
                                        size="sm"
                                        onMouseEnter={prefetchAnnotationDialog}
                                        onFocus={prefetchAnnotationDialog}
                                        onClick={() => openAnnotationForm({ targetType: "product", targetKey: r.productId, targetLabel: r.productName, existing: annotationsByProduct[r.productId] })}
                                        className="h-8 px-2.5 text-xs font-medium text-primary"
                                      >
                                        {annotationsByProduct[r.productId] ? "Ubah tanda" : "Tandai"}
                                      </Button>
                                    </div>
                                  </TableCell>
                                </TableRow>
                              ))
                            )}
                          </TableBody>
                        </Table>
                      )}

                      <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-border pt-3">
                        <span ref={productsPageInfoRef} tabIndex={-1} className="text-xs tabular-nums text-muted-foreground focus:outline-none">
                          Halaman {productsPage} dari {productsTotalPages || 1} · {fmtFull.format(productsTotal)} produk
                        </span>
                        <div className="flex items-center gap-2">
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            disabled={productsPage <= 1}
                            onClick={() => {
                              const prevPage = Math.max(productsPage - 1, 1);
                              setProductsPage(prevPage);
                              if (prevPage <= 1) {
                                window.setTimeout(() => productsPageInfoRef.current?.focus({ preventScroll: true }), 0);
                              }
                            }}
                            className="h-8 px-3"
                          >
                            Sebelumnya
                          </Button>
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            disabled={productsPage >= productsTotalPages}
                            onClick={() => {
                              const nextPage = productsPage + 1;
                              setProductsPage(nextPage);
                              if (nextPage >= productsTotalPages) {
                                window.setTimeout(() => productsPageInfoRef.current?.focus({ preventScroll: true }), 0);
                              }
                            }}
                            className="h-8 px-3"
                          >
                            Berikutnya
                          </Button>
                        </div>
                      </div>
                    </CardContent>
                  </Card>
                </TabsContent>

                <TabsContent value="tindak-lanjut">
                  <Suspense
                    fallback={
                      <Card className="rounded-lg shadow-none" aria-hidden="true">
                        <CardContent className="p-6">
                          <Skeleton className="h-5 w-40" />
                          <Skeleton className="mt-4 h-[280px] w-full" />
                        </CardContent>
                      </Card>
                    }
                  >
                    <AnnotationPanel
                      guideOnly={annotationGuideOnly}
                      panelLoaded={annotationPanelLoaded}
                      statusChips={annotationStatusChips}
                      annotationStatus={annotationStatus}
                      onToggleStatus={(value) => {
                        setAnnotationStatus(annotationStatus === value ? "" : value);
                        setAnnotationPage(1);
                      }}
                      annotationWatchedOnly={annotationWatchedOnly}
                      onWatchedOnlyChange={(checked) => { setAnnotationWatchedOnly(checked); setAnnotationPage(1); }}
                      annotationQuery={annotationQuery}
                      onQueryChange={(value) => { setAnnotationQuery(value); setAnnotationPage(1); }}
                      exportUrl={API_BASE + "api/annotations/export.csv?" + annotationExportParams.toString()}
                      panel={annotationPanel}
                      total={annotationTotal}
                      page={annotationPage}
                      onPrevPage={() => {
                        setAnnotationPage((p) => Math.max(p - 1, 1));
                        window.setTimeout(() => annotationsPageInfoRef.current?.focus({ preventScroll: true }), 0);
                      }}
                      onNextPage={() => {
                        setAnnotationPage((p) => p + 1);
                        window.setTimeout(() => annotationsPageInfoRef.current?.focus({ preventScroll: true }), 0);
                      }}
                      pageInfoRef={annotationsPageInfoRef}
                      labelFor={annotationLabelFor}
                      onOpenForm={(ann) => openAnnotationForm({ targetType: ann.targetType, targetKey: ann.targetKey, targetLabel: annotationLabelFor(ann), existing: ann })}
                      onCreateNew={openAnnotationTargetPicker}
                      onGoToProducts={() => setActiveTab("produk")}
                      onAskDelete={askDeleteAnnotation}
                      onPrefetchForm={prefetchAnnotationDialog}
                      onPrefetchConfirm={prefetchConfirmDialog}
                    />
                  </Suspense>
                </TabsContent>

                <TabsContent value="alur">
                  <Suspense fallback={<Skeleton className="h-[480px] w-full rounded-lg" />}>
                    <PipelineFlow health={health} summary={summary} />
                  </Suspense>
                </TabsContent>
              </>
            )}
          </main>

          {summary && (
            <footer id="sumber-data" className="mt-6 border-t border-border pt-4 text-xs text-muted-foreground">
              <p>Sumber data: Tokopedia Product and Review Dataset (Kaggle, 2025).</p>
            </footer>
          )}
        </div>
      </Tabs>

      {annotationForm && (
        <Suspense
          fallback={
            <div className="fixed inset-0 z-50 flex items-center justify-center p-4" aria-hidden="true">
              <Skeleton className="h-[420px] w-full max-w-md rounded-lg" />
            </div>
          }
        >
          <AnnotationDialog
            form={annotationForm}
            setForm={setAnnotationForm}
            onSubmit={submitAnnotation}
            saving={isSavingAnnotation}
            onClose={() => setAnnotationForm(null)}
            triggerRef={annotationTriggerRef}
          />
        </Suspense>
      )}
      {confirmDialog && (
        <Suspense
          fallback={
            <div className="fixed inset-0 z-50 flex items-center justify-center p-4" aria-hidden="true">
              <Skeleton className="h-[180px] w-full max-w-md" />
            </div>
          }
        >
          <ConfirmDialog
            dialog={confirmDialog}
            onClose={() => setConfirmDialog(null)}
            onRun={runConfirmedAction}
            triggerRef={confirmTriggerRef}
            actionRef={confirmActionRef}
            fallbackRef={confirmFallbackRef}
            presetToggleRef={presetToggleRef}
            onActionStart={() => { confirmActionRef.current = true; }}
          />
        </Suspense>
      )}
      {selectedProductId && (
        <Suspense fallback={null}>
          <ProductDetailDialog
            productId={selectedProductId}
            onClose={() => setSelectedProductId(null)}
            onAnnotate={(prod) => {
              setSelectedProductId(null);
              openAnnotationForm({
                targetType: "product",
                targetKey: prod.productId,
                targetLabel: prod.name,
                existing: annotationsByProduct[prod.productId],
              });
            }}
            onChanged={(msg) => {
              if (msg) setActionMessage(msg);
              refreshCatalog();
            }}
          />
        </Suspense>
      )}
      <AnnotationTargetDialog
        open={annotationTargetOpen}
        categories={filters.categories}
        onClose={() => setAnnotationTargetOpen(false)}
        onPick={handleAnnotationTargetPick}
      />
      <ProductFormDialog
        open={Boolean(productForm)}
        mode={productForm?.mode || "create"}
        productId={productForm?.productId || null}
        categories={filters.categories}
        onClose={() => setProductForm(null)}
        onSaved={(msg) => {
          if (msg) setActionMessage(msg);
          refreshCatalog();
        }}
      />
      <ImportCsvDialog
        open={importCsvOpen}
        onClose={() => setImportCsvOpen(false)}
        onImported={(msg) => {
          if (msg) setActionMessage(msg);
          refreshCatalog();
        }}
      />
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
    </div>
  );
}
