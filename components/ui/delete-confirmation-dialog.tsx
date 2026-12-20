"use client";

import { useEffect, useId, useRef } from "react";
import { DialogBackdrop } from "@/components/ui/dialog-backdrop";

type DeleteConfirmationDialogProps = {
  resourceLabel: string;
  resourceName: string;
  onConfirm: () => void;
  onCancel: () => void;
  pending?: boolean;
  error?: string;
  confirmLabel?: string;
  pendingLabel?: string;
};

export function deleteConfirmationTitle(resourceLabel: string) {
  return `حذف ${resourceLabel}؟`;
}

export function permanentDeleteDescription(resourceLabel: string, resourceName: string) {
  return `هل أنت متأكد من حذف ${resourceLabel} «${resourceName}»؟ لا يمكن التراجع عن هذا الإجراء.`;
}

/** Shared confirmation for simple, permanent Admin deletions. */
export function DeleteConfirmationDialog({
  resourceLabel,
  resourceName,
  onConfirm,
  onCancel,
  pending = false,
  error,
  confirmLabel = "تأكيد الحذف",
  pendingLabel = "جارٍ الحذف…",
}: DeleteConfirmationDialogProps) {
  const titleId = useId();
  const descriptionId = useId();
  const cancelRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const frame = window.requestAnimationFrame(() => cancelRef.current?.focus());
    return () => window.cancelAnimationFrame(frame);
  }, []);

  return (
    <DialogBackdrop
      className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-950/50 p-5"
      onDismiss={onCancel}
      dismissDisabled={pending}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={descriptionId}
        className="w-full max-w-md rounded-2xl bg-white p-5 text-right shadow-2xl"
      >
        <h3 id={titleId} className="font-bold text-[var(--navy)]">
          {deleteConfirmationTitle(resourceLabel)}
        </h3>
        <p id={descriptionId} className="mt-2 text-sm leading-6 text-[var(--muted)]">
          {permanentDeleteDescription(resourceLabel, resourceName)}
        </p>
        {error ? <p role="alert" className="mt-3 text-sm font-medium text-red-700">{error}</p> : null}
        <div className="mt-5 flex flex-wrap gap-2">
          <button
            type="button"
            disabled={pending}
            onClick={onConfirm}
            className="inline-flex min-h-10 items-center justify-center rounded-lg bg-red-700 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-red-800 disabled:cursor-wait disabled:opacity-45"
          >
            {pending ? pendingLabel : confirmLabel}
          </button>
          <button
            ref={cancelRef}
            type="button"
            disabled={pending}
            onClick={onCancel}
            className="inline-flex min-h-10 items-center justify-center rounded-lg border border-[var(--line)] px-4 py-2 text-xs font-semibold text-[var(--navy)] hover:bg-slate-50 disabled:opacity-45"
          >
            إلغاء
          </button>
        </div>
      </div>
    </DialogBackdrop>
  );
}
