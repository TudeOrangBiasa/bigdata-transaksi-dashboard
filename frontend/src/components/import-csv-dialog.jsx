import { useEffect, useState } from "react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { apiFetchJson, fieldErrorText } from "@/lib/api";

const PRODUCT_TEMPLATE = [
  "product_id,name,category,price_idr,sold_count,stock,shop_location,product_url",
  "990000001,Contoh Produk Baru,elektronik,45000,0,10,Kota Denpasar,https://www.tokopedia.com/contoh",
].join("\n");

const REVIEW_TEMPLATE = [
  "review_id,product_id,rating,message,review_date,variant_name,bad_reasons",
  "manual-001,990000001,5,Barang bagus dan pengiriman cepat,2026-12-20,Merah,",
  "manual-002,990000001,1,Barang rusak sayang sekali,2026-12-21,Hitam,Kualitas barang bermasalah",
].join("\n");

function templateHref(text) {
  return "data:text/csv;charset=utf-8," + encodeURIComponent(text);
}

export function ImportCsvDialog({ open, onClose, onImported }) {
  const [csvText, setCsvText] = useState("");
  const [fileName, setFileName] = useState("");
  const [reading, setReading] = useState(false);
  const [result, setResult] = useState(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [importResult, setImportResult] = useState(null);

  useEffect(() => {
    if (!open) return;
    setCsvText("");
    setFileName("");
    setResult(null);
    setError("");
    setImportResult(null);
    setBusy(false);
  }, [open]);

  async function onFileChange(event) {
    const file = event.target.files?.[0];
    if (!file) return;
    setReading(true);
    setError("");
    setResult(null);
    setImportResult(null);
    setFileName(file.name);
    try {
      const text = await file.text();
      setCsvText(text);
    } catch (err) {
      setError("Gagal membaca berkas: " + (err.message || ""));
    } finally {
      setReading(false);
    }
  }

  async function validate() {
    if (!csvText.trim() || busy) return;
    setBusy(true);
    setError("");
    setImportResult(null);
    try {
      const res = await apiFetchJson("/api/import/csv?dryRun=1", {
        method: "POST",
        headers: { "Content-Type": "text/csv" },
        body: csvText,
      });
      setResult(res);
    } catch (err) {
      setError(fieldErrorText(err));
      setResult(null);
    } finally {
      setBusy(false);
    }
  }

  async function commit() {
    if (!csvText.trim() || busy) return;
    setBusy(true);
    setError("");
    try {
      const res = await apiFetchJson("/api/import/csv", {
        method: "POST",
        headers: { "Content-Type": "text/csv" },
        body: csvText,
      });
      setImportResult(res);
      setResult(res);
      if (res.type === "products") {
        onImported?.("Import CSV produk selesai: " + (res.created || 0) + " baru, " + (res.updated || 0) + " diperbarui.");
      } else {
        onImported?.("Import CSV ulasan selesai: " + (res.inserted || 0) + " ulasan ditambahkan.");
      }
    } catch (err) {
      setError(fieldErrorText(err));
    } finally {
      setBusy(false);
    }
  }

  const canImport = result && result.invalidRows === 0 && result.validRows > 0 && !importResult;
  const errorRows = result?.errors || [];

  return (
    <Dialog open={open} onOpenChange={(o) => { if (!o) onClose?.(); }}>
      <DialogContent className="max-h-[90vh] max-w-2xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Import CSV</DialogTitle>
          <DialogDescription>
            Unggah CSV produk atau ulasan. Jenis CSV dideteksi otomatis dari header. Validasi dulu sebelum menulis ke MongoDB.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <div className="space-y-2 rounded-lg border border-border p-3">
            <div className="text-sm font-medium">1. Pilih berkas CSV</div>
            <Input type="file" accept=".csv,text/csv" onChange={onFileChange} />
            {fileName && (
              <p className="text-xs text-muted-foreground">
                {fileName}{reading ? " (membaca...)" : ` · ${csvText.length.toLocaleString("id-ID")} karakter`}
              </p>
            )}
            <div className="flex flex-wrap gap-2 text-xs">
              <a className="text-primary underline" href={templateHref(PRODUCT_TEMPLATE)} download="template-produk.csv">
                Unduh template CSV produk
              </a>
              <a className="text-primary underline" href={templateHref(REVIEW_TEMPLATE)} download="template-ulasan.csv">
                Unduh template CSV ulasan
              </a>
            </div>
            <p className="text-xs text-muted-foreground">
              Produk butuh kolom product_id dan name. Ulasan butuh review_id, product_id, dan rating; produknya harus sudah ada di database.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Button type="button" variant="outline" onClick={validate} disabled={!csvText.trim() || busy || reading || Boolean(importResult)}>
              {busy && !importResult ? "Memproses..." : "Validasi CSV"}
            </Button>
            {canImport && (
              <Button type="button" onClick={commit} disabled={busy}>
                Import {result.validRows} baris
              </Button>
            )}
            {importResult && (
              <Button type="button" variant="secondary" onClick={onClose}>Tutup</Button>
            )}
          </div>

          {error && (
            <Alert variant="destructive">
              <AlertDescription>{error}</AlertDescription>
            </Alert>
          )}

          {result && (
            <div className="space-y-3 rounded-lg border border-border p-3">
              <div className="flex flex-wrap items-center gap-2 text-sm">
                <Badge variant="outline">{result.type === "products" ? "CSV produk" : "CSV ulasan"}</Badge>
                <Badge variant="outline">{result.totalRows} baris</Badge>
                <Badge variant="secondary">{result.validRows} valid</Badge>
                {result.invalidRows > 0 && <Badge variant="destructive">{result.invalidRows} tidak valid</Badge>}
                {importResult && (
                  <Badge>
                    {importResult.type === "products"
                      ? `${importResult.created} baru, ${importResult.updated} diperbarui`
                      : `${importResult.inserted} ulasan masuk`}
                  </Badge>
                )}
              </div>
              {errorRows.length > 0 && (
                <div className="space-y-1">
                  <div className="text-xs font-medium text-muted-foreground">Baris bermasalah:</div>
                  <ul className="max-h-40 space-y-1 overflow-y-auto text-xs text-destructive">
                    {errorRows.map((e, i) => (
                      <li key={i}>Baris {e.row}: {e.message}</li>
                    ))}
                  </ul>
                </div>
              )}
              {result.invalidRows === 0 && !importResult && (
                <p className="text-xs text-muted-foreground">Semua baris valid. Klik tombol Import untuk menulis ke MongoDB.</p>
              )}
              {Array.isArray(result.sample) && result.sample.length > 0 && (
                <div className="space-y-1">
                  <div className="text-xs font-medium text-muted-foreground">Contoh baris:</div>
                  <ul className="space-y-1 text-xs text-muted-foreground">
                    {result.sample.map((s, i) => (
                      <li key={i} className="truncate">
                        {result.type === "products"
                          ? `${s.productId} · ${s.name} · ${s.category}`
                          : `${s.reviewId} · produk ${s.productId} · ★${s.rating} · ${s.message || "(tanpa teks)"}`}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          )}
        </div>
        <DialogFooter>
          <Button type="button" variant="outline" onClick={onClose}>Batal</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
