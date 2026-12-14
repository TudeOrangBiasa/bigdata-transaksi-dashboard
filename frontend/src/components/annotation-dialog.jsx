import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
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
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";

export function AnnotationDialog({ form, setForm, onSubmit, onClose, triggerRef, saving }) {
  return (
    <Dialog
      open={Boolean(form)}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <DialogContent
        className="max-w-md rounded-2xl p-4 shadow-xl sm:p-6"
        onCloseAutoFocus={(event) => {
          event.preventDefault();
          const trigger = triggerRef?.current;
          if (trigger && trigger !== document.body && document.contains(trigger)) {
            trigger.focus({ preventScroll: true });
          }
        }}
      >
        <DialogHeader>
          <DialogTitle>
            {form.mode === "edit" ? "Ubah tanda" : "Tandai item"}
          </DialogTitle>
          <DialogDescription title={form.targetLabel} className="line-clamp-2">
            {form.targetLabel}
          </DialogDescription>
        </DialogHeader>
        <div className="flex flex-col text-sm font-semibold text-foreground">
          <Label htmlFor="annotation-status">Status tindak lanjut</Label>
          <Select
            value={form.status}
            onValueChange={(v) => setForm((f) => ({ ...f, status: v }))}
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
            checked={form.isWatched}
            onCheckedChange={(checked) => setForm((f) => ({ ...f, isWatched: checked === true }))}
          />
          <Label htmlFor="annotation-form-watched" className="inline-flex min-h-[44px] cursor-pointer items-center">
            {form.targetType === "product" ? "Pantau produk ini" : "Pantau kategori ini"}
          </Label>
        </div>
        <div className="flex flex-col gap-1 text-sm font-semibold text-foreground">
          <Label htmlFor="annotation-note">Catatan</Label>
          <Textarea
            id="annotation-note"
            value={form.note}
            maxLength={500}
            rows={4}
            onChange={(e) => setForm((f) => ({ ...f, note: e.target.value }))}
            className="w-full px-2.5 font-normal"
          />
        </div>
        <p className="text-right text-xs tabular-nums text-muted-foreground">{form.note.length}/500</p>
        {form.error && (
          <Alert variant="destructive">
            <AlertDescription>{form.error}</AlertDescription>
          </Alert>
        )}
        <DialogFooter className="gap-2">
          <Button
            type="button"
            variant="outline"
            onClick={onClose}
            className="min-h-[44px] px-4"
          >
            Batal
          </Button>
          <Button
            type="button"
            disabled={saving}
            onClick={onSubmit}
            className="min-h-[44px] px-4"
          >
            Simpan catatan
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
