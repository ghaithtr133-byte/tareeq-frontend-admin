"use client";

import { useEffect, useId, useState } from "react";

import { CloseIcon, PencilIcon, PlusIcon, Settings2Icon } from "@/components/ui/admin-icons";
import { useCreateScholarshipOption, useUpdateScholarshipOption } from "@/hook/mutations/use-scholarship-option-mutations";
import { useScholarshipOptionCatalog } from "@/hook/queries/use-scholarship-option-queries";
import { arabicApiErrorMessage, getArabicApiFieldErrors } from "@/lib/api-client/error";
import { scholarshipOptionTypeForKind, type ScholarshipOption, type ScholarshipOptionKind } from "@/lib/api-client/scholarship-options";

const TITLES: Record<ScholarshipOptionKind, string> = {
  studyLevel: "إدارة خيارات المستوى الدراسي",
  fundingType: "إدارة خيارات نوع التمويل",
};

function optionErrorMessage(error: unknown, operation: "create" | "update") {
  if (getArabicApiFieldErrors(error).nameAr?.length) return "أدخل اسمًا عربيًا صالحًا للخيار.";
  return arabicApiErrorMessage(error, {
    notFoundMessage: operation === "create"
      ? "تعذّر الوصول إلى خدمة خيارات المنح. حدّث الصفحة ثم حاول مجددًا."
      : "لم يعد هذا الخيار موجودًا. حدّث القائمة ثم حاول مجددًا.",
    conflictMessages: {
      DIRECTORY_SLUG_OR_PROGRAM_CONFLICT: "تعذّر حفظ الخيار بسبب تعارض في البيانات. حدّث القائمة ثم حاول مجددًا.",
    },
    fallbackMessage: "تعذّر حفظ الخيار. لم تُحفظ التعديلات؛ حاول مرة أخرى.",
  }) ?? "تعذّر حفظ الخيار. لم تُحفظ التعديلات؛ حاول مرة أخرى.";
}

export function ScholarshipOptionsModal({
  kind,
  open,
  onClose,
  currentValue,
  onSelectValue,
}: {
  kind: ScholarshipOptionKind;
  open: boolean;
  onClose: () => void;
  currentValue?: string;
  onSelectValue?: (value: string) => void;
}) {
  const titleId = useId();
  const addInputId = useId();
  const catalog = useScholarshipOptionCatalog(kind);
  const create = useCreateScholarshipOption();
  const update = useUpdateScholarshipOption();
  const [newNameAr, setNewNameAr] = useState("");
  const [editing, setEditing] = useState<ScholarshipOption>();
  const [editingNameAr, setEditingNameAr] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    if (!open) return;
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape" && !create.isPending && !update.isPending) onClose();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose, create.isPending, update.isPending]);

  if (!open) return null;

  const options = catalog.data?.items ?? [];
  const pending = create.isPending || update.isPending;
  const current = currentValue?.trim() ?? "";

  async function addOption() {
    const nameAr = newNameAr.trim();
    if (!nameAr) {
      setError("أدخل الاسم العربي للخيار.");
      return;
    }
    setError("");
    try {
      const created = await create.mutateAsync({ type: scholarshipOptionTypeForKind[kind], nameAr });
      setNewNameAr("");
      onSelectValue?.(created.code);
    } catch (nextError) {
      setError(optionErrorMessage(nextError, "create"));
    }
  }

  async function saveOption() {
    if (!editing) return;
    const nameAr = editingNameAr.trim();
    if (!nameAr) {
      setError("أدخل الاسم العربي للخيار.");
      return;
    }
    setError("");
    try {
      await update.mutateAsync({ id: editing.id, input: { nameAr } });
      setEditing(undefined);
    } catch (nextError) {
      setError(optionErrorMessage(nextError, "update"));
    }
  }

  async function toggleOption(option: ScholarshipOption) {
    setError("");
    try {
      await update.mutateAsync({ id: option.id, input: { isActive: !option.isActive } });
    } catch (nextError) {
      setError(optionErrorMessage(nextError, "update"));
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/45 p-0 backdrop-blur-[1px] sm:items-center sm:p-4" role="presentation" onClick={() => !pending && onClose()}>
      <div role="dialog" aria-modal="true" aria-labelledby={titleId} className="flex max-h-[90dvh] w-full max-w-xl flex-col overflow-hidden rounded-t-2xl border border-[var(--line)] bg-white shadow-[var(--shadow-dropdown)] sm:rounded-2xl" onClick={(event) => event.stopPropagation()}>
        <div className="flex items-start justify-between gap-3 border-b border-[var(--line)] px-4 py-4 sm:px-5">
          <div className="flex min-w-0 items-center gap-3"><span className="grid size-10 shrink-0 place-items-center rounded-xl bg-[var(--gold-soft)] text-[var(--gold-dark)]"><Settings2Icon className="size-5" /></span><div className="min-w-0"><h3 id={titleId} className="text-[18px] font-bold leading-snug text-[var(--navy)]">{TITLES[kind]}</h3><p className="mt-0.5 text-[13px] text-[var(--muted)]">تُدار الخيارات المركزية من الخادم وتُستخدم رموزها الثابتة في المنح.</p></div></div>
          <button type="button" aria-label="إغلاق النافذة" disabled={pending} onClick={onClose} className="grid size-9 shrink-0 place-items-center rounded-lg border border-transparent text-[var(--muted)] transition-colors hover:border-[var(--line)] hover:bg-slate-50 hover:text-[var(--navy)] disabled:opacity-45"><CloseIcon className="size-4" /></button>
        </div>
        <div className="space-y-4 overflow-y-auto p-4 sm:p-5">
          <div className="space-y-1.5"><label htmlFor={addInputId} className="block text-[14px] font-semibold text-[var(--navy)]">إضافة خيار مركزي جديد</label><div className="flex items-center gap-2"><input id={addInputId} type="text" disabled={pending} value={newNameAr} onChange={(event) => setNewNameAr(event.target.value)} maxLength={200} placeholder={kind === "studyLevel" ? "اسم المستوى الدراسي الجديد" : "اسم نوع التمويل الجديد"} aria-invalid={Boolean(error)} className="h-11 min-w-0 flex-1 rounded-xl border border-[var(--line)] bg-white px-3.5 text-[15px] text-[var(--navy)] placeholder:text-[var(--muted)] focus:border-[var(--gold)] focus:outline-none disabled:opacity-45" /><button type="button" disabled={pending} onClick={() => void addOption()} className="inline-flex h-11 shrink-0 items-center gap-1.5 rounded-xl bg-[var(--navy)] px-4 text-[14px] font-bold text-white transition-colors hover:bg-[var(--navy-light)] disabled:cursor-wait disabled:opacity-45"><PlusIcon className="size-4" /><span>إضافة</span></button></div></div>
          {error ? <p role="alert" className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm font-medium text-red-800">{error}</p> : null}
          {catalog.isPending ? <p className="text-sm text-[var(--muted)]">جارٍ تحميل الخيارات…</p> : null}
          {catalog.isError ? <div className="flex flex-wrap items-center gap-2 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-800"><span>تعذّر تحميل الخيارات من الخادم.</span><button type="button" onClick={() => void catalog.refetch()} className="font-bold underline">إعادة المحاولة</button></div> : null}
          {!catalog.isPending && !catalog.isError && options.length === 0 ? <p className="rounded-xl border border-dashed border-[var(--line)] p-4 text-sm text-[var(--muted)]">لا توجد خيارات مسجّلة بعد. أضف خيارًا عربيًا جديدًا للبدء.</p> : null}
          {options.length ? <div className="divide-y divide-[var(--line)] overflow-hidden rounded-xl border border-[var(--line)] bg-white">{options.map((option) => {
            const selected = current === option.code;
            const editingThis = editing?.id === option.id;
            return <div key={option.id} className={`flex flex-wrap items-center justify-between gap-3 px-3.5 py-3 ${selected ? "bg-[var(--surface-subtle)]" : ""}`}><div className="min-w-0 flex-1">{editingThis ? <div className="flex gap-2"><input aria-label="اسم الخيار بالعربية" value={editingNameAr} disabled={pending} onChange={(event) => setEditingNameAr(event.target.value)} maxLength={200} className="h-9 min-w-0 flex-1 rounded-lg border border-[var(--line)] px-2.5 text-sm focus:border-[var(--gold)] focus:outline-none" /><button type="button" disabled={pending} onClick={() => void saveOption()} className="shrink-0 text-xs font-bold text-[var(--gold-dark)]">حفظ</button></div> : <><span className="block break-words text-[15px] font-semibold text-[var(--navy)]">{option.nameAr}</span><span dir="ltr" className="text-[11px] text-[var(--muted)]">{option.code}</span>{!option.isActive ? <span className="mr-2 text-[12px] font-semibold text-amber-700">غير مفعّل</span> : null}</>}</div><div className="flex shrink-0 items-center gap-1">{option.isActive && onSelectValue ? <button type="button" disabled={pending} onClick={() => { onSelectValue(option.code); onClose(); }} className="inline-flex h-9 items-center rounded-lg border border-[var(--line)] px-3 text-[13px] font-semibold text-[var(--navy)] hover:bg-slate-50 disabled:opacity-45">{selected ? "مختار" : "اختيار"}</button> : null}<button type="button" disabled={pending || editingThis} aria-label={`تعديل ${option.nameAr}`} onClick={() => { setEditing(option); setEditingNameAr(option.nameAr); setError(""); }} className="inline-flex size-9 items-center justify-center rounded-lg text-[var(--muted)] hover:bg-slate-50 disabled:opacity-45"><PencilIcon className="size-4" /></button><button type="button" disabled={pending || editingThis} onClick={() => void toggleOption(option)} className="h-9 rounded-lg border border-[var(--line)] px-2.5 text-[12px] font-semibold text-[var(--navy)] hover:bg-slate-50 disabled:opacity-45">{option.isActive ? "تعطيل" : "إعادة تفعيل"}</button></div></div>;
          })}</div> : null}
        </div>
        <div className="flex justify-end border-t border-[var(--line)] bg-[var(--surface-subtle)] px-4 py-3.5 sm:px-5"><button type="button" disabled={pending} onClick={onClose} className="inline-flex h-10 items-center justify-center rounded-xl bg-[var(--navy)] px-5 text-[14px] font-bold text-white transition-colors hover:bg-[var(--navy-light)] disabled:opacity-45">إغلاق</button></div>
      </div>
    </div>
  );
}
