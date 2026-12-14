import { Fragment } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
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
  onAskDelete,
  onPrefetchForm,
  onPrefetchConfirm,
  pageInfoRef,
  panelLoaded,
}) {
  return (
    <Card className="rounded-2xl shadow-sm">
      <CardHeader className="pb-2">
        <CardTitle>
          <h2>Tindak Lanjut Saya</h2>
        </CardTitle>
      </CardHeader>
      <CardContent>
        {!panelLoaded ? (
          <Skeleton className="h-[280px] w-full" aria-hidden="true" />
        ) : guideOnly ? (
          <p className="py-4 text-sm leading-relaxed text-muted-foreground">
            Belum ada yang ditandai.{" "}
            <a
              href="#produk-penyebab"
              className="font-semibold text-primary underline-offset-4 hover:underline"
            >
              Pilih produk atau kategori untuk ditandai
            </a>{" "}
            di bagian Produk dan Keluhan.
          </p>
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
                  className="min-h-[44px] px-3 text-sm tabular-nums"
                >
                  {chip.label} · {fmtFull.format(chip.count)}
                </Button>
              ))}
              <div className="flex min-h-[44px] items-center gap-2 px-2 text-sm font-semibold text-foreground">
                <Checkbox
                  id="annotation-watched-only"
                  checked={annotationWatchedOnly}
                  onCheckedChange={(checked) => onWatchedOnlyChange(checked === true)}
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
                  maxLength={200}
                  value={annotationQuery}
                  onChange={(e) => onQueryChange(e.target.value)}
                  className="min-h-[44px] w-full px-2.5 font-normal"
                />
              </div>
              <Button asChild variant="outline" className="min-h-[44px] px-3 font-semibold text-primary">
                <a href={exportUrl}>Unduh CSV</a>
              </Button>
            </div>
            {panel.length === 0 ? (
              <p className="py-4 text-sm text-muted-foreground">
                Belum ada catatan yang cocok. Gunakan tombol Tandai pada tabel produk atau daftar kategori untuk membuat catatan pertama.
              </p>
            ) : (
              <ul>
                {panel.map((ann, index) => (
                  <Fragment key={ann._id}>
                    {index > 0 && <Separator />}
                    <li className="flex flex-wrap items-center gap-2 py-3">
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-medium">{labelFor(ann)}</p>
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
                        onMouseEnter={onPrefetchForm}
                        onFocus={onPrefetchForm}
                        onTouchStart={onPrefetchForm}
                        onClick={() => onOpenForm(ann)}
                        className="min-h-[44px] px-3 font-semibold text-primary"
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
                disabled={page <= 1}
                onClick={onPrevPage}
                className="min-h-[44px] px-3"
              >
                Sebelumnya
              </Button>
              <span
                ref={pageInfoRef}
                tabIndex={-1}
                className="rounded-sm text-sm tabular-nums text-muted-foreground focus:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
              >
                Halaman {page} dari {Math.max(1, Math.ceil(total / 10))} · {fmtFull.format(total)} catatan
              </span>
              <Button
                type="button"
                variant="outline"
                disabled={page * 10 >= total}
                onClick={onNextPage}
                className="min-h-[44px] px-3"
              >
                Berikutnya
              </Button>
            </div>
          </>
        )}
      </CardContent>
    </Card>
  );
}
