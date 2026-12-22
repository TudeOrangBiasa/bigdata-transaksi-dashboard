import { useEffect, useState } from "react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { apiFetchJson, fieldErrorText, toDateInputValue } from "@/lib/api";

export function ReviewFormDialog({ open, productId, productName, review, onClose, onSaved }) {
  const editing = Boolean(review);
  const [rating, setRating] = useState("5");
  const [message, setMessage] = useState("");
  const [reviewDate, setReviewDate] = useState("");
  const [variantName, setVariantName] = useState("");
  const [badReasons, setBadReasons] = useState("");
  const [hasSellerResponse, setHasSellerResponse] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!open) return;
    setError("");
    setRating(review ? String(review.rating ?? 5) : "5");
    setMessage(review?.message ?? "");
    setReviewDate(toDateInputValue(review?.reviewDate));
    setVariantName(review?.variantName ?? "");
    setBadReasons(Array.isArray(review?.badReasons) ? review.badReasons.join(", ") : "");
    setHasSellerResponse(Boolean(review?.hasSellerResponse));
  }, [open, review]);

  async function submit() {
    setError("");
    if (saving) return;
    const payload = {
      rating: Number(rating),
      message,
      reviewDate: reviewDate || null,
      variantName: variantName.trim() || null,
      badReasons,
      hasSellerResponse,
    };
    setSaving(true);
    try {
      if (editing) {
        await apiFetchJson("/api/reviews/" + review._id, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        });
        onSaved?.("Ulasan diperbarui.");
      } else {
        await apiFetchJson("/api/products/" + productId + "/reviews", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        });
        onSaved?.("Ulasan ditambahkan.");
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
          <DialogTitle>{editing ? "Ubah ulasan" : "Tambah ulasan"}</DialogTitle>
          <DialogDescription className="line-clamp-2">{productName}</DialogDescription>
        </DialogHeader>
        <div className="space-y-3">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="space-y-1">
              <Label htmlFor="review-form-rating">Rating bintang</Label>
              <Select value={rating} onValueChange={setRating}>
                <SelectTrigger id="review-form-rating">
                  <SelectValue placeholder="Pilih rating" />
                </SelectTrigger>
                <SelectContent>
                  {["1", "2", "3", "4", "5"].map((n) => (
                    <SelectItem key={n} value={n}>{n} bintang</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1">
              <Label htmlFor="review-form-date">Tanggal ulasan</Label>
              <Input id="review-form-date" type="date" value={reviewDate} onChange={(e) => setReviewDate(e.target.value)} />
            </div>
          </div>
          <div className="space-y-1">
            <Label htmlFor="review-form-message">Isi ulasan</Label>
            <Textarea id="review-form-message" rows={4} maxLength={5000} value={message} onChange={(e) => setMessage(e.target.value)} placeholder="Tulis ulasan pembeli..." />
          </div>
          <div className="space-y-1">
            <Label htmlFor="review-form-variant">Varian (opsional)</Label>
            <Input id="review-form-variant" value={variantName} onChange={(e) => setVariantName(e.target.value)} maxLength={200} />
          </div>
          {Number(rating) <= 2 && (
            <div className="space-y-1">
              <Label htmlFor="review-form-badreasons">Alasan rating rendah (pisahkan koma)</Label>
              <Input id="review-form-badreasons" value={badReasons} onChange={(e) => setBadReasons(e.target.value)} placeholder="Kualitas barang bermasalah, Pengiriman lama" />
            </div>
          )}
          <label className="flex items-center gap-2 text-sm">
            <Checkbox checked={hasSellerResponse} onCheckedChange={(v) => setHasSellerResponse(v === true)} />
            Dibalas penjual
          </label>
          {error && (
            <Alert variant="destructive">
              <AlertDescription>{error}</AlertDescription>
            </Alert>
          )}
        </div>
        <DialogFooter className="gap-2">
          <Button type="button" variant="outline" onClick={onClose}>Batal</Button>
          <Button type="button" onClick={submit} disabled={saving}>{saving ? "Menyimpan..." : "Simpan ulasan"}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
