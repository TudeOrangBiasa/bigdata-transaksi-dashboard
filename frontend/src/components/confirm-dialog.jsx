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

export function ConfirmDialog({
  dialog,
  onClose,
  onRun,
  triggerRef,
  actionRef,
  fallbackRef,
  presetToggleRef,
  onActionStart,
}) {
  return (
    <AlertDialog
      open={Boolean(dialog)}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <AlertDialogContent
        className="max-w-md"
        onCloseAutoFocus={(event) => {
          event.preventDefault();
          if (actionRef?.current) {
            actionRef.current = false;
            if (fallbackRef?.current === "presetToggle") {
              presetToggleRef?.current?.focus({ preventScroll: true });
            } else {
              document.getElementById("catatan-pengguna")?.focus({ preventScroll: true });
            }
            return;
          }
          const trigger = triggerRef?.current;
          if (trigger && trigger !== document.body && document.contains(trigger)) {
            trigger.focus({ preventScroll: true });
          }
        }}
      >
        <AlertDialogHeader>
          <AlertDialogTitle>{dialog.title}</AlertDialogTitle>
          <AlertDialogDescription>{dialog.message}</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel autoFocus className="min-h-[44px] px-4">
            Batal
          </AlertDialogCancel>
          <AlertDialogAction
            className="min-h-[44px] px-4"
            onClick={() => {
              onActionStart?.();
              onRun(dialog);
            }}
          >
            {dialog.confirmLabel || "Hapus"}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
