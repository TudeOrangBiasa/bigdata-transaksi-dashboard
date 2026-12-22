import { useEffect, useState } from "react";
import { ExternalLink, MapPin, MessageSquare, Package, Star } from "lucide-react";
import { toast } from "sonner";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { fmt1, fmtFull, fmtPrice } from "@/lib/format";
import { apiFetchJson } from "@/lib/api";
import { ReviewFormDialog } from "@/components/review-form-dialog";
import { ConfirmDialog } from "@/components/confirm-dialog";

const API_BASE = (import.meta.env.BASE_URL || "/").replace(/\/?$/, "/");

const SENTIMENT_BADGE = {
  positif: "border-emerald-200 bg-emerald-50 text-emerald-700",
  negatif: "border-rose-200 bg-rose-50 text-rose-700",
  campuran: "border-amber-200 bg-amber-50 text-amber-700",
  "tanpa-hit": "border-slate-200 bg-slate-50 text-slate-600",
};

export function ProductDetailDialog({ productId, onClose, onAnnotate, onChanged }) {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [sentiment, setSentiment] = useState("");
  const [ratingFilter, setRatingFilter] = useState("");
  const [page, setPage] = useState(1);
  const [refreshTick, setRefreshTick] = useState(0);
  const [reviewForm, setReviewForm] = useState(null);
  const [confirmDialog, setConfirmDialog] = useState(null);

  useEffect(() => {
    if (!productId) return undefined;
    let cancelled = false;
    setLoading(true);
    setError("");
    const qs = new URLSearchParams();
    if (sentiment) qs.set("sentiment", sentiment);
    if (ratingFilter) qs.set("rating", ratingFilter);
    qs.set("page", String(page));

    fetch(`${API_BASE}api/products/${productId}/detail?${qs.toString()}`)
      .then((r) => {
        if (!r.ok) throw new Error(`Gagal memuat detail (${r.status})`);
        return r.json();
      })
      .then((json) => {
        if (!cancelled) setData(json);
      })
      .catch((err) => {
        if (!cancelled) setError(err.message);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [productId, sentiment, ratingFilter, page, refreshTick]);

  const product = data?.product;
  const stats = data?.stats;

  return (
    <>
    <Dialog open={Boolean(productId)} onOpenChange={(open) => { if (!open) onClose(); }}>
      <DialogContent className="max-h-[88vh] max-w-3xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="pr-6 text-base leading-snug sm:text-lg">
            {product ? product.name : "Memuat detail produk..."}
          </DialogTitle>
          <DialogDescription>
            {product
              ? `${product.categoryLabel}${product.subcategory ? " · " + product.subcategory.replaceAll("_", " ") : ""} · ID #${product.productId}`
              : "Mengambil data produk dan ulasan mentah dari MongoDB"}
          </DialogDescription>
        </DialogHeader>

        {error && (
          <Alert variant="destructive">
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        )}

        {loading && !data ? (
          <div className="space-y-3 py-2">
            <Skeleton className="h-20 w-full rounded-lg" />
            <Skeleton className="h-56 w-full rounded-lg" />
          </div>
        ) : product ? (
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-3 rounded-lg border border-border bg-muted/30 p-3 text-sm sm:grid-cols-4">
              <div>
                <p className="text-xs text-muted-foreground">Harga</p>
                <p className="mt-0.5 font-semibold tabular-nums">{fmtPrice(product.priceIdr)}</p>
              </div>
              <div>
                <p className="text-xs text-muted-foreground">Terjual</p>
                <p className="mt-0.5 flex items-center gap-1 font-semibold tabular-nums">
                  <Package className="h-3.5 w-3.5 text-muted-foreground" />
                  {product.soldCount != null ? fmtFull.format(product.soldCount) : "-"}
                </p>
              </div>
              <div>
                <p className="text-xs text-muted-foreground">Rating &amp; Review</p>
                <p className="mt-0.5 flex items-center gap-1 font-semibold tabular-nums">
                  <Star className="h-3.5 w-3.5 text-amber-500" />
                  {fmt1(stats?.avgRating || 0)} ({fmtFull.format(stats?.totalReviews || 0)})
                </p>
              </div>
              <div>
                <p className="text-xs text-muted-foreground">Lokasi Toko</p>
                <p className="mt-0.5 flex items-center gap-1 truncate text-xs font-medium">
                  <MapPin className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
                  <span className="truncate">{product.shopLocation || "-"}</span>
                </p>
              </div>
            </div>

            {stats && (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border bg-card p-3 text-xs">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge variant="outline" className="border-emerald-200 bg-emerald-50 text-emerald-700 tabular-nums">
                    Positif: {fmtFull.format(stats.positif)}
                  </Badge>
                  <Badge variant="outline" className="border-rose-200 bg-rose-50 text-rose-700 tabular-nums">
                    Negatif: {fmtFull.format(stats.negatif)}
                  </Badge>
                  <Badge variant="outline" className="border-amber-200 bg-amber-50 text-amber-700 tabular-nums">
                    Campuran: {fmtFull.format(stats.campuran)}
                  </Badge>
                  <Badge variant="secondary" className="tabular-nums">
                    Rating 1-2: {fmtFull.format(stats.lowRating)}
                  </Badge>
                </div>
                <div className="flex items-center gap-2">
                  {product.productUrl && (
                    <Button asChild variant="outline" size="sm" className="h-8 gap-1 px-2.5 text-xs">
                      <a href={product.productUrl} target="_blank" rel="noreferrer">
                        <ExternalLink className="h-3.5 w-3.5" />
                        Tokopedia
                      </a>
                    </Button>
                  )}
                  {onAnnotate && (
                    <Button
                      type="button"
                      size="sm"
                      className="h-8 px-2.5 text-xs"
                      onClick={() => onAnnotate(product)}
                    >
                      Tandai Produk
                    </Button>
                  )}
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    className="h-8 px-2.5 text-xs"
                    onClick={() => setReviewForm({ mode: "create", review: null })}
                  >
                    Tambah Ulasan
                  </Button>
                </div>
              </div>
            )}

            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="flex items-center gap-1.5 text-sm font-semibold">
                  <MessageSquare className="h-4 w-4 text-primary" />
                  Data Mentah Review Pembeli ({fmtFull.format(data.totalFiltered)})
                </h3>
                <div className="flex flex-wrap items-center gap-2">
                  <Select
                    value={sentiment || "__all"}
                    onValueChange={(v) => { setSentiment(v === "__all" ? "" : v); setPage(1); }}
                  >
                    <SelectTrigger aria-label="Filter sentimen review" className="h-9 w-36 text-xs">
                      <SelectValue placeholder="Semua sentimen" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="__all">Semua sentimen</SelectItem>
                      <SelectItem value="positif">Positif</SelectItem>
                      <SelectItem value="negatif">Negatif</SelectItem>
                      <SelectItem value="campuran">Campuran</SelectItem>
                      <SelectItem value="tanpa-hit">Tanpa hit</SelectItem>
                    </SelectContent>
                  </Select>
                  <Select
                    value={ratingFilter || "__all"}
                    onValueChange={(v) => { setRatingFilter(v === "__all" ? "" : v); setPage(1); }}
                  >
                    <SelectTrigger aria-label="Filter rating review" className="h-9 w-36 text-xs">
                      <SelectValue placeholder="Semua rating" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="__all">Semua rating</SelectItem>
                      <SelectItem value="low">Rating rendah (1-2)</SelectItem>
                      <SelectItem value="high">Rating tinggi (4-5)</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>

              {loading ? (
                <Skeleton className="h-40 w-full rounded-lg" />
              ) : data.reviews.length === 0 ? (
                <p className="rounded-lg border border-dashed border-border py-6 text-center text-xs text-muted-foreground">
                  Tidak ada review mentah yang cocok dengan filter ini.
                </p>
              ) : (
                <ul className="space-y-2.5">
                  {data.reviews.map((rev) => (
                    <li key={rev.reviewId} className="rounded-lg border border-border bg-card p-3 text-sm">
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <Badge variant="outline" className="tabular-nums">
                            ★ {rev.rating}
                          </Badge>
                          {rev.sentimentLabel && (
                            <Badge variant="outline" className={SENTIMENT_BADGE[rev.sentimentLabel] || ""}>
                              {rev.sentimentLabel} (skor {rev.sentimentScore})
                            </Badge>
                          )}
                          {rev.mlInsight && (
                            <Badge
                              variant="outline"
                              className="border-indigo-200 bg-indigo-50 text-indigo-700"
                              title={
                                "Saran ML, bukan keputusan final" +
                                (Array.isArray(rev.mlInsight.reasons) && rev.mlInsight.reasons.length
                                  ? ": " + rev.mlInsight.reasons.map((r) => r.term).join(", ")
                                  : "")
                              }
                            >
                              Insight ML: {rev.mlInsight.label} {Math.round((rev.mlInsight.confidence || 0) * 100)}%
                            </Badge>
                          )}
                          {rev.variantName && (
                            <span className="text-muted-foreground">Varian: {rev.variantName}</span>
                          )}
                        </div>
                        <span className="text-muted-foreground">
                          {rev.reviewDate ? new Date(rev.reviewDate).toLocaleDateString("id-ID") : "-"}
                          {rev.hasSellerResponse ? " · Dibalas penjual" : ""}
                        </span>
                      </div>
                      <p className="mt-2 whitespace-pre-wrap text-sm leading-relaxed text-foreground">
                        {rev.message || <span className="italic text-muted-foreground">(Tanpa teks ulasan)</span>}
                      </p>
                      {Array.isArray(rev.badReasons) && rev.badReasons.length > 0 && (
                        <div className="mt-2 flex flex-wrap gap-1">
                          {rev.badReasons.map((reason) => (
                            <Badge key={reason} variant="destructive" className="text-[11px]">
                              {reason}
                            </Badge>
                          ))}
                        </div>
                      )}
                      {rev._id && (
                        <div className="mt-2 flex justify-end gap-2">
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            className="h-8 px-2.5 text-xs"
                            onClick={() => setReviewForm({ mode: "edit", review: rev })}
                          >
                            Ubah
                          </Button>
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            className="h-8 px-2.5 text-xs"
                            onClick={() =>
                              setConfirmDialog({
                                title: "Hapus ulasan",
                                message: "Hapus ulasan " + (rev.reviewId || "ini") + "? Tindakan ini tidak bisa dibatalkan.",
                                confirmLabel: "Hapus ulasan",
                                onConfirm: async () => {
                                  await apiFetchJson("/api/reviews/" + rev._id, { method: "DELETE" });
                                  onChanged?.("Ulasan dihapus.");
                                  setRefreshTick((t) => t + 1);
                                },
                              })
                            }
                          >
                            Hapus
                          </Button>
                        </div>
                      )}
                    </li>
                  ))}
                </ul>
              )}

              {data.totalPages > 1 && (
                <div className="flex items-center justify-between border-t border-border pt-2.5 text-xs text-muted-foreground">
                  <span className="tabular-nums">
                    Halaman {data.page} dari {data.totalPages}
                  </span>
                  <div className="flex gap-2">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={page <= 1}
                      onClick={() => setPage((p) => Math.max(1, p - 1))}
                      className="h-8 px-2.5 text-xs"
                    >
                      Sebelumnya
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={page >= data.totalPages}
                      onClick={() => setPage((p) => p + 1)}
                      className="h-8 px-2.5 text-xs"
                    >
                      Berikutnya
                    </Button>
                  </div>
                </div>
              )}
            </div>
          </div>
        ) : null}
      </DialogContent>
    </Dialog>
      <ReviewFormDialog
        open={Boolean(reviewForm)}
        productId={productId}
        productName={data?.product?.name || ""}
        review={reviewForm?.review || null}
        onClose={() => setReviewForm(null)}
        onSaved={(msg) => {
          onChanged?.(msg);
          setRefreshTick((t) => t + 1);
        }}
      />
      {confirmDialog && (
        <ConfirmDialog
          dialog={confirmDialog}
          onClose={() => setConfirmDialog(null)}
          onRun={async (dialog) => {
            setConfirmDialog(null);
            try {
              await dialog.onConfirm();
            } catch {
              toast.error("Tindakan gagal. Coba lagi.");
            }
          }}
        />
      )}
    </>
  );
}
