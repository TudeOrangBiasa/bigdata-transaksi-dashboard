import { useEffect, useState } from "react";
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
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { apiFetchJson, fieldErrorText } from "@/lib/api";

export function AnnotationTargetDialog({ open, categories, onClose, onPick }) {
  const [targetType, setTargetType] = useState("");
  const [categoryKey, setCategoryKey] = useState("");
  const [query, setQuery] = useState("");
  const [results, setResults] = useState([]);
  const [selectedProduct, setSelectedProduct] = useState(null);
  const [searching, setSearching] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!open) return;
    setTargetType("");
    setCategoryKey("");
    setQuery("");
    setResults([]);
    setSelectedProduct(null);
    setError("");
  }, [open]);

  useEffect(() => {
    if (!open || targetType !== "produk") return undefined;
    let cancelled = false;
    setSearching(true);
    setError("");
    const t = setTimeout(() => {
      const qs = new URLSearchParams({ pageSize: "8", sort: "reviewCount_desc" });
      if (query.trim()) qs.set("q", query.trim());
      apiFetchJson("/api/products?" + qs.toString())
        .then((res) => {
          if (!cancelled) setResults(res.data || []);
        })
        .catch((err) => {
          if (!cancelled) setError(fieldErrorText(err));
        })
        .finally(() => {
          if (!cancelled) setSearching(false);
        });
    }, 250);
    return () => {
      cancelled = true;
      clearTimeout(t);
    };
  }, [open, targetType, query]);

  const selectedCategory = categories.find((c) => c.slug === categoryKey);
  const canContinue = targetType === "kategori" ? Boolean(selectedCategory) : Boolean(selectedProduct);

  function continuePick() {
    if (targetType === "kategori" && selectedCategory) {
      onPick?.({ targetType: "category", targetKey: selectedCategory.slug, targetLabel: selectedCategory.label });
    } else if (targetType === "produk" && selectedProduct) {
      onPick?.({
        targetType: "product",
        targetKey: selectedProduct.productId,
        targetLabel: selectedProduct.productName || "Produk " + selectedProduct.productId,
      });
    }
  }

  return (
    <Dialog open={open} onOpenChange={(o) => { if (!o) onClose?.(); }}>
      <DialogContent className="max-h-[90vh] max-w-lg overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Pilih target catatan</DialogTitle>
          <DialogDescription>
            Pilih dulu mau menandai kategori atau produk. Catatan belum dibuat sebelum target dipilih.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-4">
          <div className="space-y-1">
            <Label>Jenis target</Label>
            <div className="flex flex-wrap gap-2">
              <Button
                type="button"
                variant={targetType === "kategori" ? "default" : "outline"}
                onClick={() => { setTargetType("kategori"); setError(""); }}
              >
                Kategori
              </Button>
              <Button
                type="button"
                variant={targetType === "produk" ? "default" : "outline"}
                onClick={() => { setTargetType("produk"); setError(""); }}
              >
                Produk
              </Button>
            </div>
          </div>

          {targetType === "" && (
            <p className="text-sm text-muted-foreground">Belum ada target dipilih. Pilih salah satu jenis target di atas.</p>
          )}

          {targetType === "kategori" && (
            <div className="space-y-1">
              <Label htmlFor="annotation-target-category">Kategori</Label>
              <Select value={categoryKey} onValueChange={setCategoryKey}>
                <SelectTrigger id="annotation-target-category">
                  <SelectValue placeholder="Pilih kategori" />
                </SelectTrigger>
                <SelectContent>
                  {categories.map((c) => (
                    <SelectItem key={c.slug} value={c.slug}>{c.label}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          )}

          {targetType === "produk" && (
            <div className="space-y-2">
              <div className="space-y-1">
                <Label htmlFor="annotation-target-product-search">Cari produk</Label>
                <Input
                  id="annotation-target-product-search"
                  type="search"
                  value={query}
                  maxLength={80}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Ketik nama produk untuk mencari"
                />
              </div>
              {searching && <p className="text-xs text-muted-foreground">Mencari...</p>}
              {!searching && results.length === 0 && (
                <p className="text-xs text-muted-foreground">Tidak ada produk yang cocok.</p>
              )}
              {results.length > 0 && (
                <ul className="max-h-56 space-y-1 overflow-y-auto" aria-label="Hasil pencarian produk">
                  {results.map((p) => {
                    const selected = selectedProduct?.productId === p.productId;
                    return (
                      <li key={p.productId}>
                        <button
                          type="button"
                          onClick={() => setSelectedProduct(p)}
                          className={
                            "w-full rounded-md border px-3 py-2 text-left text-sm " +
                            (selected ? "border-primary bg-primary/5" : "border-border hover:bg-muted/50")
                          }
                        >
                          <span className="block font-medium">{p.productName}</span>
                          <span className="block text-xs text-muted-foreground">
                            ID {p.productId} · {p.label} · {p.reviewCount} ulasan
                          </span>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
              {selectedProduct && (
                <p className="text-xs text-muted-foreground">
                  Dipilih: {selectedProduct.productName} (ID {selectedProduct.productId})
                </p>
              )}
            </div>
          )}

          {error && <p className="text-sm text-destructive">{error}</p>}
        </div>
        <DialogFooter className="gap-2">
          <Button type="button" variant="outline" onClick={onClose}>Batal</Button>
          <Button type="button" onClick={continuePick} disabled={!canContinue}>Lanjut</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
