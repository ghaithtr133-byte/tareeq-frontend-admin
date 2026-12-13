"use client";

import { useEffect, useId, useState } from "react";

import { CloseIcon, PencilIcon, PlusIcon, Settings2Icon } from "@/components/ui/admin-icons";
import { useCreateStudyLanguage, useUpdateStudyLanguage } from "@/hook/mutations/use-study-language-mutations";
import { useStudyLanguageCatalog } from "@/hook/queries/use-study-languages";
import { arabicApiErrorMessage, getArabicApiFieldErrors } from "@/lib/api-client/error";
import type { StudyLanguage } from "@/lib/api-client/study-languages";

function languageError(error: unknown, operation: "create" | "update") {
  const fields = getArabicApiFieldErrors(error);
  if (fields.code?.length) return "أدخل رمزًا ثابتًا صالحًا بأحرف إنجليزية كبيرة وشرطات سفلية فقط.";
  if (fields.nameAr?.length) return "أدخل اسم اللغة بالعربية.";
  return arabicApiErrorMessage(error, {
    notFoundMessage: operation === "create" ? "تعذّر الوصول إلى كتالوج لغات الدراسة." : "لم تعد هذه اللغة موجودة. حدّث القائمة ثم حاول مجددًا.",
    fallbackMessage: "تعذّر حفظ لغة الدراسة. لم تُفقد التعديلات؛ حاول مرة أخرى.",
  }) ?? "تعذّر حفظ لغة الدراسة. لم تُفقد التعديلات؛ حاول مرة أخرى.";
}

export function StudyLanguagesModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const titleId = useId();
  const codeId = useId();
  const nameId = useId();
  const catalog = useStudyLanguageCatalog();
  const create = useCreateStudyLanguage();
  const update = useUpdateStudyLanguage();
  const [code, setCode] = useState("");
  const [nameAr, setNameAr] = useState("");
  const [editing, setEditing] = useState<StudyLanguage>();
  const [editingNameAr, setEditingNameAr] = useState("");
  const [error, setError] = useState("");
  const pending = create.isPending || update.isPending;

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !pending) onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onClose, open, pending]);

  if (!open) return null;

  async function add() {
    const nextCode = code.trim().toUpperCase();
    const nextName = nameAr.trim();
    if (!nextCode || !nextName) {
      setError("أدخل رمز اللغة واسمها بالعربية.");
      return;
    }
    setError("");
    try {
      await create.mutateAsync({ code: nextCode, nameAr: nextName });
      setCode("");
      setNameAr("");
    } catch (nextError) {
      setError(languageError(nextError, "create"));
    }
  }

  async function saveName() {
    if (!editing) return;
    const nextName = editingNameAr.trim();
    if (!nextName) {
      setError("أدخل اسم اللغة بالعربية.");
      return;
    }
    setError("");
    try {
      await update.mutateAsync({ id: editing.id, input: { nameAr: nextName } });
      setEditing(undefined);
    } catch (nextError) {
      setError(languageError(nextError, "update"));
    }
  }

  async function toggle(language: StudyLanguage) {
    setError("");
    try {
      await update.mutateAsync({ id: language.id, input: { isActive: !language.isActive } });
    } catch (nextError) {
      setError(languageError(nextError, "update"));
    }
  }

  const languages = catalog.data ?? [];
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/45 p-0 backdrop-blur-[1px] sm:items-center sm:p-4" role="presentation" onClick={() => !pending && onClose()}>
      <div role="dialog" aria-modal="true" aria-labelledby={titleId} className="flex max-h-[90dvh] w-full max-w-xl flex-col overflow-hidden rounded-t-2xl border border-[var(--line)] bg-white shadow-[var(--shadow-dropdown)] sm:rounded-2xl" onClick={(event) => event.stopPropagation()}>
        <div className="flex items-start justify-between gap-3 border-b border-[var(--line)] px-4 py-4 sm:px-5">
          <div className="flex min-w-0 items-center gap-3"><span className="grid size-10 shrink-0 place-items-center rounded-xl bg-[var(--gold-soft)] text-[var(--gold-dark)]"><Settings2Icon className="size-5" /></span><div className="min-w-0"><h3 id={titleId} className="text-[18px] font-bold text-[var(--navy)]">إدارة لغات الدراسة</h3><p className="mt-0.5 text-[13px] text-[var(--muted)]">الرمز ثابت بعد الإنشاء، ويمكن تعديل الاسم والتفعيل فقط.</p></div></div>
          <button type="button" aria-label="إغلاق النافذة" disabled={pending} onClick={onClose} className="grid size-9 shrink-0 place-items-center rounded-lg border border-transparent text-[var(--muted)] hover:border-[var(--line)] hover:bg-slate-50 disabled:opacity-45"><CloseIcon className="size-4" /></button>
        </div>
        <div className="space-y-4 overflow-y-auto p-4 sm:p-5">
          <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,1.5fr)_auto] sm:items-end">
            <div><label htmlFor={codeId} className="mb-1.5 block text-[14px] font-semibold text-[var(--navy)]">رمز اللغة</label><input id={codeId} dir="ltr" value={code} disabled={pending} onChange={(event) => setCode(event.target.value.toUpperCase())} maxLength={64} placeholder="POLISH" className="h-11 w-full rounded-xl border border-[var(--line)] px-3 text-sm text-[var(--navy)] focus:border-[var(--gold)] focus:outline-none disabled:opacity-45" /></div>
            <div><label htmlFor={nameId} className="mb-1.5 block text-[14px] font-semibold text-[var(--navy)]">اسم اللغة بالعربية</label><input id={nameId} value={nameAr} disabled={pending} onChange={(event) => setNameAr(event.target.value)} maxLength={200} placeholder="البولندية" className="h-11 w-full rounded-xl border border-[var(--line)] px-3 text-sm text-[var(--navy)] focus:border-[var(--gold)] focus:outline-none disabled:opacity-45" /></div>
            <button type="button" disabled={pending} onClick={() => void add()} className="inline-flex h-11 items-center justify-center gap-1.5 rounded-xl bg-[var(--navy)] px-4 text-sm font-bold text-white hover:bg-[var(--navy-light)] disabled:cursor-wait disabled:opacity-45"><PlusIcon className="size-4" />إضافة</button>
          </div>
          {error ? <p role="alert" className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm font-medium text-red-800">{error}</p> : null}
          {catalog.isPending ? <p className="text-sm text-[var(--muted)]">جارٍ تحميل اللغات…</p> : null}
          {catalog.isError ? <div className="flex items-center gap-2 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-800">تعذّر تحميل الكتالوج.<button type="button" onClick={() => void catalog.refetch()} className="font-bold underline">إعادة المحاولة</button></div> : null}
          {languages.length ? <div className="divide-y divide-[var(--line)] overflow-hidden rounded-xl border border-[var(--line)]">{languages.map((language) => {
            const isEditing = editing?.id === language.id;
            return <div key={language.id} className="flex flex-wrap items-center justify-between gap-3 px-3.5 py-3"><div className="min-w-0 flex-1">{isEditing ? <div className="flex gap-2"><input aria-label="اسم اللغة بالعربية" value={editingNameAr} disabled={pending} onChange={(event) => setEditingNameAr(event.target.value)} maxLength={200} className="h-9 min-w-0 flex-1 rounded-lg border border-[var(--line)] px-2.5 text-sm focus:border-[var(--gold)] focus:outline-none" /><button type="button" disabled={pending} onClick={() => void saveName()} className="text-xs font-bold text-[var(--gold-dark)]">حفظ</button></div> : <><span className="block font-semibold text-[var(--navy)]">{language.nameAr}</span><span dir="ltr" className="text-[11px] text-[var(--muted)]">{language.code}</span>{!language.isActive ? <span className="mr-2 text-[12px] font-semibold text-amber-700">غير مفعّلة</span> : null}</>}</div><div className="flex shrink-0 gap-1"><button type="button" disabled={pending || isEditing} aria-label={`تعديل ${language.nameAr}`} onClick={() => { setEditing(language); setEditingNameAr(language.nameAr); setError(""); }} className="grid size-9 place-items-center rounded-lg text-[var(--muted)] hover:bg-slate-50 disabled:opacity-45"><PencilIcon className="size-4" /></button><button type="button" disabled={pending || isEditing} onClick={() => void toggle(language)} className="h-9 rounded-lg border border-[var(--line)] px-2.5 text-[12px] font-semibold text-[var(--navy)] hover:bg-slate-50 disabled:opacity-45">{language.isActive ? "تعطيل" : "إعادة تفعيل"}</button></div></div>;
          })}</div> : !catalog.isPending && !catalog.isError ? <p className="rounded-xl border border-dashed border-[var(--line)] p-4 text-sm text-[var(--muted)]">لا توجد لغات مسجّلة بعد.</p> : null}
        </div>
        <div className="flex justify-end border-t border-[var(--line)] bg-[var(--surface-subtle)] px-4 py-3.5"><button type="button" disabled={pending} onClick={onClose} className="h-10 rounded-xl bg-[var(--navy)] px-5 text-sm font-bold text-white disabled:opacity-45">إغلاق</button></div>
      </div>
    </div>
  );
}
