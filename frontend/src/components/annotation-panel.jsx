import { Fragment } from "react";
import { Plus } from "lucide-react";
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
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Separator } from "@/components/ui/separator";
import { Skeleton } from "@/components/ui/skeleton";
import { fmtFull } from "@/lib/format";

export function AnnotationPanel({
  guideOnly,
  statusChips,
  annotationStatus,
  onToggleStatus,
  annotationWatchedOnly,
  onWatchedOnlyChange,
  annotationQuery,
  onQueryChange,
  exportUrl,
  panel,
  total,
  page,
  onPrevPage,
  onNextPage,
  labelFor,
  onOpenForm,
  onCreateNew,
  onGoToProducts,
  onAskDelete,
  onPrefetchForm,
  onPrefetchConfirm,
  pageInfoRef,
  panelLoaded,
}) {
  return (
    <Card className="rounded-lg shadow-none">
      <CardHeader className="pb-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <CardTitle className="text-base">Tindak Lanjut &amp; Catatan Keputusan (CRUD MongoDB)</CardTitle>
            <CardDescription>
              Kelola catatan evaluasi per kategori atau produk (Create, Read, Update, Delete ke koleksi annotations)
            </CardDescription>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {onCreateNew && (
              <Button
                type="button"
                onMouseEnter={onPrefetchForm}
                onFocus={onPrefetchForm}
                onClick={onCreateNew}
                className="h-10 gap-1.5 px-3.5 text-sm transition-all duration-150 active:scale-[0.98]"
              >
                <Plus className="h-4 w-4" />
                Tambah Catatan
              </Button>
            )}
            {!guideOnly && (
              <Button asChild variant="outline" className="h-10 px-3.5 text-sm font-medium text-primary transition-all duration-150 active:scale-[0.98]">
                <a href={exportUrl}>Unduh CSV</a>
              </Button>
            )}
          </div>
        </div>
      </CardHeader>
      <CardContent>
        {!panelLoaded ? (
          <Skeleton className="h-[280px] w-full" aria-hidden="true" />
        ) : guideOnly ? (
          <div className="rounded-lg border border-dashed border-border bg-muted/20 p-6 text-center">
            <p className="text-sm font-medium text-foreground">Belum ada catatan tindak lanjut.</p>
            <p className="mt-1 text-xs text-muted-foreground">
              Klik Tambah Catatan untuk menandai kategori aktif, atau pilih produk spesifik dari Daftar Produk.
            </p>
            <div className="mt-4 flex flex-wrap justify-center gap-2">
              {onCreateNew && (
                <Button type="button" onClick={onCreateNew} className="h-10 gap-1.5 px-4 text-sm">
                  <Plus className="h-4 w-4" />
                  Tambah Catatan Kategori
                </Button>
              )}
              {onGoToProducts && (
                <Button type="button" variant="outline" onClick={onGoToProducts} className="h-10 px-4 text-sm">
                  Pilih dari Daftar Produk
                </Button>
              )}
            </div>
          </div>
        ) : (
          <>
            <div className="mb-4 flex flex-wrap items-center gap-2">
              {statusChips.map((chip) => (
                <Button
                  key={chip.value || "semua"}
                  type="button"
                  variant={annotationStatus === chip.value ? "default" : "outline"}
                  aria-pressed={annotationStatus === chip.value}
                  onClick={() => onToggleStatus(chip.value)}
                  className="h-9 px-3 text-xs tabular-nums transition-all duration-150 active:scale-[0.98]"
                >
                  {chip.label} · {fmtFull.format(chip.count)}
                </Button>
              ))}
              <div className="flex h-9 items-center gap-2 px-2 text-sm font-medium text-foreground">
                <Checkbox
                  id="annotation-watched-only"
                  checked={annotationWatchedOnly}
                  onCheckedChange={(checked) => onWatchedOnlyChange(checked === true)}
                />
                <Label htmlFor="annotation-watched-only" className="cursor-pointer text-xs font-medium">Hanya yang dipantau</Label>
              </div>
            </div>
            <div className="mb-4 flex flex-wrap items-end gap-3">
              <div className="flex min-w-0 flex-1 flex-col gap-1 sm:max-w-sm">
                <Label htmlFor="annotation-search" className="text-xs font-medium text-muted-foreground">Cari catatan</Label>
                <Input
                  id="annotation-search"
                  type="search"
                  maxLength={200}
                  value={annotationQuery}
                  onChange={(e) => onQueryChange(e.target.value)}
                  placeholder="Cari nama produk atau isi catatan..."
                  className="h-10 w-full px-3"
                />
              </div>
            </div>
            {panel.length === 0 ? (
              <p className="py-6 text-center text-sm text-muted-foreground">
                Tidak ada catatan yang cocok dengan filter ini.
              </p>
            ) : (
              <ul>
                {panel.map((ann, index) => (
                  <Fragment key={ann._id}>
                    {index > 0 && <Separator />}
                    <li className="flex flex-wrap items-center gap-3 py-3 transition-colors hover:bg-muted/20">
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-medium">{labelFor(ann)}</p>
                        <p className="mt-1 flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
                          <Badge variant="secondary" className="font-medium uppercase tracking-wide text-primary">{ann.status.replaceAll("_", " ")}</Badge>
                          {ann.isWatched ? <span>· Dipantau</span> : ""}
                          <span>· Diubah {new Date(ann.updatedAt).toLocaleDateString("id-ID")}</span>
                        </p>
                        {ann.note && <p className="mt-1.5 text-sm text-foreground">{ann.note}</p>}
                      </div>
                      <div className="flex items-center gap-2">
                        <Button
                          type="button"
                          variant="outline"
                          onMouseEnter={onPrefetchForm}
                          onFocus={onPrefetchForm}
                          onTouchStart={onPrefetchForm}
                          onClick={() => onOpenForm(ann)}
                          className="h-9 px-3 text-xs font-medium text-primary transition-all duration-150 active:scale-[0.98]"
                        >
                          Ubah
                        </Button>
                        <Button
                          type="button"
                          variant="destructive"
                          onMouseEnter={onPrefetchConfirm}
                          onFocus={onPrefetchConfirm}
                          onTouchStart={onPrefetchConfirm}
                          onClick={() => onAskDelete(ann)}
                          className="h-9 px-3 text-xs transition-all duration-150 active:scale-[0.98]"
                        >
                          Hapus
                        </Button>
                      </div>
                    </li>
                  </Fragment>
                ))}
              </ul>
            )}
            <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-border pt-3">
              <span
                ref={pageInfoRef}
                tabIndex={-1}
                className="text-xs tabular-nums text-muted-foreground focus:outline-none"
              >
                Halaman {page} dari {Math.max(1, Math.ceil(total / 10))} · {fmtFull.format(total)} catatan
              </span>
              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  variant="outline"
                  disabled={page <= 1}
                  onClick={onPrevPage}
                  className="h-9 px-3 text-xs"
                >
                  Sebelumnya
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  disabled={page * 10 >= total}
                  onClick={onNextPage}
                  className="h-9 px-3 text-xs"
                >
                  Berikutnya
                </Button>
              </div>
            </div>
          </>
        )}
      </CardContent>
    </Card>
  );
}
