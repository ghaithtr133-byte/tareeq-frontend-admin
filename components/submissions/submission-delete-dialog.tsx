"use client";

import { useEffect, useRef, useState } from "react";

import type { SubmissionResource } from "@/lib/api-client/submissions";
import {
  canDismissSubmissionDeletion,
  runSubmissionDeletionOnce,
  submissionErrorMessage,
} from "@/lib/submissions";
import {
  canDeleteSubmission,
  useSubmissionDeletionMutation,
} from "@/hook/mutations/use-submission-mutation";
import { useAdminAccess } from "@/providers/admin-access-provider";

export function SubmissionDeleteDialog({
  resource,
  record,
  onClose,
  onDeleted,
}: {
  resource: SubmissionResource;
  record: { id: string; fullName: string };
  onClose: () => void;
  onDeleted: () => void;
}) {
  const access = useAdminAccess();
  const deletion = useSubmissionDeletionMutation(resource, record.id);
  const requestInFlight = useRef(false);
  const cancelRef = useRef<HTMLButtonElement>(null);
  const [message, setMessage] = useState("");
  const label = resource === "applications" ? "طلب التقديم" : "الاستفسار";
  const canDelete = canDeleteSubmission(access.user?.role);
  const canDismiss = () => canDismissSubmissionDeletion(deletion.isPending, requestInFlight.current);

  useEffect(() => {
    window.requestAnimationFrame(() => cancelRef.current?.focus());
  }, []);

  async function submit() {
    if (!canDelete || access.mockEnabled) return;
    setMessage("");
    try {
      const deleted = await runSubmissionDeletionOnce(
        requestInFlight,
        deletion.isPending,
        async () => {
          await deletion.mutateAsync();
        },
      );
      if (deleted) onDeleted();
    } catch (error) {
      setMessage(submissionErrorMessage(error));
    }
  }

  return (
    <div
      className="fixed inset-0 z-[70] flex items-end justify-center overflow-y-auto bg-slate-950/50 p-3 sm:items-center sm:p-5"
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && canDismiss()) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="submission-delete-title"
        aria-describedby="submission-delete-description"
        className="max-h-[calc(100dvh-1.5rem)] w-full max-w-md overflow-y-auto rounded-2xl bg-white p-4 text-right shadow-2xl sm:max-h-[calc(100dvh-2.5rem)] sm:p-5"
      >
        <h3
          id="submission-delete-title"
          className="text-lg font-bold text-[var(--navy)]"
        >
          حذف {label} نهائيًا
        </h3>
        <p
          id="submission-delete-description"
          className="mt-2 text-sm leading-6 text-[var(--muted)]"
        >
          سيُحذف {label} المرسل من «{record.fullName}» نهائيًا، ولا يمكن التراجع
          عن هذا الإجراء.
        </p>
        {/* <p className="mt-2 text-xs leading-5 text-[var(--muted)]">
          لن تُحذف أي سجلات محتوى أو سجلات تشغيلية غير مرتبطة بهذا {label}.
        </p> */}
        {message ? (
          <p role="alert" className="mt-3 text-sm font-medium text-red-700">
            {message}
          </p>
        ) : null}
        <div className="mt-5 flex flex-wrap gap-2">
          <button
            type="button"
            disabled={!canDelete || deletion.isPending}
            onClick={() => void submit()}
            className="inline-flex min-h-10 cursor-pointer items-center justify-center rounded-lg bg-red-700 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-red-800 disabled:cursor-wait disabled:opacity-45"
          >
            {deletion.isPending ? "جارٍ الحذف…" : "تأكيد الحذف النهائي"}
          </button>
          <button
            ref={cancelRef}
            type="button"
            disabled={deletion.isPending}
            onClick={() => {
              if (canDismiss()) onClose();
            }}
            className="inline-flex min-h-10 cursor-pointer items-center justify-center rounded-lg border border-[var(--line)] px-4 py-2 text-xs font-semibold text-[var(--navy)] hover:bg-slate-50 disabled:cursor-wait disabled:opacity-45"
          >
            إلغاء
          </button>
        </div>
      </div>
    </div>
  );
}
