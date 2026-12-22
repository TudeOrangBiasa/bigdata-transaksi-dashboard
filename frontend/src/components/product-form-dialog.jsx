import { useEffect, useState } from "react";
import { Alert, AlertDescription } from "@/components/ui/alert";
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

const EMPTY = {
  productId: "",
  name: "",
  category: "lainnya",
  subcategory: "",
  priceIdr: "",
  soldCount: "",
  stock: "",
  shopLocation: "",
  productUrl: "",
};

export function ProductFormDialog({ open, mode, productId, categories, onClose, onSaved }) {
  const [values, setValues] = useState(EMPTY);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!open) return undefined;
    let cancelled = false;
    setError("");
    if (mode === "edit" && productId) {
      setLoading(true);
      apiFetchJson("/api/products/" + productId)
        .then((p) => {
          if (cancelled) return;
          setValues({
            productId: String(p.productId ?? ""),
            name: p.productName ?? "",
            category: p.category ?? "lainnya",
            subcategory: p.subcategory ?? "",
            priceIdr: p.priceIdr != null ? String(p.priceIdr) : "",
            soldCount: p.soldCount != null ? String(p.soldCount) : "",
            stock: p.stock != null ? String(p.stock) : "",
            shopLocation: p.shopLocation ?? "",
            productUrl: p.productUrl ?? "",
          });
        })
        .catch((err) => {
          if (!cancelled) setError(fieldErrorText(err));
        })
        .finally(() => {
          if (!cancelled) setLoading(false);
        });
    } else {
      setValues(EMPTY);
      setLoading(false);
    }
    return () => {
      cancelled = true;
    };
  }, [open, mode, productId]);

  function setField(key, value) {
    setValues((v) => ({ ...v, [key]: value }));
  }

  async function submit() {
    setError("");
    if (saving) return;
    const payload = {
      name: values.name.trim(),
      category: values.category,
      subcategory: values.subcategory.trim() || null,
      priceIdr: values.priceIdr === "" ? null : Number(values.priceIdr),
      soldCount: values.soldCount === "" ? null : Number(values.soldCount),
      stock: values.stock === "" ? null : Number(values.stock),
      shopLocation: values.shopLocation.trim() || null,
      productUrl: values.productUrl.trim() || null,
    };
    if (mode === "create" && values.productId.trim() !== "") {
      payload.productId = Number(values.productId);
    }
    setSaving(true);
    try {
      if (mode === "edit") {
        await apiFetchJson("/api/products/" + productId, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        });
        onSaved?.("Produk diperbarui.");
      } else {
        const created = await apiFetchJson("/api/products", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        });
        onSaved?.("Produk " + created.productId + " ditambahkan.");
      }
      onClose?.();
    } catch (err) {
      setError(fieldErrorText(err));
    } finally {
      setSaving(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={(o) => { if (!o) onClose?.(); }}>
      <DialogContent className="max-h-[90vh] max-w-lg overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{mode === "edit" ? "Ubah produk" : "Tambah produk"}</DialogTitle>
          <DialogDescription>
            {mode === "edit"
              ? "Perubahan nama, kategori, dan harga ikut diteruskan ke ulasan produk ini."
              : "Produk dibuat di koleksi products. Tambahkan ulasan lewat dialog detail produk."}
          </DialogDescription>
        </DialogHeader>
        {loading ? (
          <p className="text-sm text-muted-foreground">Memuat data produk...</p>
        ) : (
          <div className="space-y-3">
            {mode === "create" && (
              <div className="space-y-1">
                <Label htmlFor="product-form-id">productId (opsional)</Label>
                <Input
                  id="product-form-id"
                  value={values.productId}
                  onChange={(e) => setField("productId", e.target.value)}
                  placeholder="Kosongkan untuk otomatis"
                  inputMode="numeric"
                />
              </div>
            )}
            <div className="space-y-1">
              <Label htmlFor="product-form-name">Nama produk</Label>
              <Input
                id="product-form-name"
                value={values.name}
                onChange={(e) => setField("name", e.target.value)}
                maxLength={300}
              />
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="space-y-1">
                <Label htmlFor="product-form-category">Kategori</Label>
                <Select value={values.category} onValueChange={(v) => setField("category", v)}>
                  <SelectTrigger id="product-form-category">
                    <SelectValue placeholder="Pilih kategori" />
                  </SelectTrigger>
                  <SelectContent>
                    {categories.map((c) => (
                      <SelectItem key={c.slug} value={c.slug}>{c.label}</SelectItem>
                    ))}
                    {!categories.some((c) => c.slug === "lainnya") && (
                      <SelectItem value="lainnya">Lainnya</SelectItem>
                    )}
                    {values.category && !categories.some((c) => c.slug === values.category) && values.category !== "lainnya" && (
                      <SelectItem value={values.category}>{values.category}</SelectItem>
                    )}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1">
                <Label htmlFor="product-form-subcategory">Subkategori (opsional)</Label>
                <Input
                  id="product-form-subcategory"
                  value={values.subcategory}
                  onChange={(e) => setField("subcategory", e.target.value)}
                  maxLength={120}
                />
              </div>
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div className="space-y-1">
                <Label htmlFor="product-form-price">Harga (Rp)</Label>
                <Input id="product-form-price" type="number" min="0" value={values.priceIdr} onChange={(e) => setField("priceIdr", e.target.value)} />
              </div>
              <div className="space-y-1">
                <Label htmlFor="product-form-sold">Terjual</Label>
                <Input id="product-form-sold" type="number" min="0" value={values.soldCount} onChange={(e) => setField("soldCount", e.target.value)} />
              </div>
              <div className="space-y-1">
                <Label htmlFor="product-form-stock">Stok</Label>
                <Input id="product-form-stock" type="number" min="0" value={values.stock} onChange={(e) => setField("stock", e.target.value)} />
              </div>
            </div>
            <div className="space-y-1">
              <Label htmlFor="product-form-location">Lokasi toko</Label>
              <Input id="product-form-location" value={values.shopLocation} onChange={(e) => setField("shopLocation", e.target.value)} maxLength={120} />
            </div>
            <div className="space-y-1">
              <Label htmlFor="product-form-url">URL produk (opsional)</Label>
              <Input id="product-form-url" value={values.productUrl} onChange={(e) => setField("productUrl", e.target.value)} maxLength={500} />
            </div>
            {error && (
              <Alert variant="destructive">
                <AlertDescription>{error}</AlertDescription>
              </Alert>
            )}
          </div>
        )}
        <DialogFooter className="gap-2">
          <Button type="button" variant="outline" onClick={onClose}>Batal</Button>
          <Button type="button" onClick={submit} disabled={saving || loading}>{saving ? "Menyimpan..." : "Simpan produk"}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
