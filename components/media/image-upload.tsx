"use client";
/* eslint-disable @next/next/no-img-element */

import { useEffect, useId, useRef, useState } from "react";

import { validateImageFile } from "@/lib/api-client/images";
import { createLocalImagePreview, releaseLocalImagePreview } from "@/lib/local-image-preview";
import { CloseIcon, ImageIcon, SpinnerIcon, TrashIcon, UploadIcon } from "@/components/ui/admin-icons";

/** Compact local-only image picker for forms with an external alt-text input. */
export function ImageUpload({ file, existingUrl, onFileChange, onRemoveExisting, disabled = false, label = "صورة", inputId, error, uploading = false, progress = 0, compact = false }: {
  file?: File;
  existingUrl?: string | null;
  onFileChange: (file?: File) => void;
  onRemoveExisting?: () => void;
  disabled?: boolean;
  label?: string;
  inputId?: string;
  error?: string;
  uploading?: boolean;
  progress?: number;
  compact?: boolean;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const generatedId = useId();
  const [preview, setPreview] = useState<{ file?: File; url?: string }>({});
  const [dragging, setDragging] = useState(false);
  const [fileError, setFileError] = useState<string>();
  const disabledPicker = disabled || uploading;
  const pendingPreviewUrl = preview.file === file ? preview.url : undefined;
  const hasPending = Boolean(file && pendingPreviewUrl);
  const displayUrl = file ? (pendingPreviewUrl ?? "") : existingUrl ?? "";

  useEffect(() => {
    const url = createLocalImagePreview(file);
    // Keep the active URL in step with the effect lifecycle under React Strict Mode.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setPreview({ file, url });
    return () => releaseLocalImagePreview(url);
  }, [file]);
  function select(next?: File) {
    setFileError(undefined);
    if (next) {
      const invalid = validateImageFile(next);
      if (invalid) return setFileError(invalid);
    }
    onFileChange(next);
  }
  const openPicker = () => { if (!disabledPicker) inputRef.current?.click(); };

  return <div className={`space-y-3 rounded-xl border bg-[var(--surface-subtle)]/60 ${compact ? "p-3" : "p-4"} ${error ? "border-red-500" : "border-[var(--line)]"}`}>
    <div className="flex items-center justify-between gap-2"><h4 className="text-[15px] font-bold text-[var(--navy)]">{label}</h4>{existingUrl && !hasPending ? <div className="flex shrink-0 items-center gap-1.5"><button type="button" onClick={openPicker} disabled={disabledPicker} className="inline-flex h-8 items-center gap-1 rounded-lg border border-[var(--line)] bg-white px-2.5 text-[13px] font-semibold text-[var(--navy)] disabled:opacity-50"><UploadIcon className="size-3.5" />استبدال</button>{onRemoveExisting ? <button type="button" onClick={onRemoveExisting} disabled={disabledPicker} aria-label={`إزالة ${label}`} title={`إزالة ${label}`} className="grid size-8 place-items-center rounded-lg border border-red-200 bg-white text-red-700 transition-colors hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-50"><TrashIcon className="size-4" /></button> : null}</div> : null}</div>
    <input ref={inputRef} id={inputId ?? generatedId} type="file" accept="image/jpeg,image/png,image/webp" disabled={disabledPicker} onChange={(event) => { select(event.target.files?.[0]); event.target.value = ""; }} className="sr-only" />
    {displayUrl ? <div className="relative"><a href={displayUrl} target="_blank" rel="noreferrer" className="block overflow-hidden rounded-xl border border-[var(--line)] bg-white"><img src={displayUrl} alt={`معاينة ${label}`} className={`${compact ? "h-36 sm:h-40" : "h-52 sm:h-60"} w-full object-contain`} /></a>{hasPending ? <button type="button" onClick={(event) => { event.stopPropagation(); select(); }} disabled={disabledPicker} aria-label={`إزالة ${label}`} className="absolute top-2 right-2 z-10 grid size-8 place-items-center rounded-full bg-slate-950/75 text-white hover:bg-red-700 disabled:opacity-50"><CloseIcon className="size-4" /></button> : null}</div> : <div role="button" tabIndex={disabledPicker ? -1 : 0} onClick={openPicker} onKeyDown={(event) => { if (!disabledPicker && (event.key === "Enter" || event.key === " ")) { event.preventDefault(); openPicker(); } }} onDragOver={(event) => { if (!disabledPicker) { event.preventDefault(); setDragging(true); } }} onDragLeave={() => setDragging(false)} onDrop={(event) => { if (!disabledPicker) { event.preventDefault(); setDragging(false); select(event.dataTransfer.files?.[0]); } }} className={`flex items-center justify-between gap-3 rounded-xl border border-dashed px-3.5 py-3 transition-colors ${disabledPicker ? "cursor-not-allowed border-[var(--line)] bg-white/80 opacity-80" : dragging ? "cursor-pointer border-[var(--gold)] bg-[var(--gold-soft)]/60" : "cursor-pointer border-[var(--line-strong)] bg-white hover:border-[var(--gold)]"}`}><div className="flex min-w-0 items-center gap-2.5"><span className="grid size-9 shrink-0 place-items-center rounded-lg border border-[var(--line)] bg-[var(--surface-subtle)]"><ImageIcon className="size-4 text-[var(--gold-dark)]" /></span><div><p className="text-[13px] font-semibold text-[var(--navy)]">اسحب الصورة هنا أو انقر لاختيار ملف</p><p className="mt-0.5 text-[12px] text-[var(--muted)]">JPEG · PNG · WebP · 4MB</p></div></div><span className="inline-flex h-8 shrink-0 items-center rounded-lg border border-[var(--line)] bg-white px-2.5 text-[13px] font-semibold text-[var(--navy)]">اختيار ملف</span></div>}
    {uploading ? <div className="space-y-1 rounded-lg border border-[var(--line)] bg-white px-3 py-2 text-[13px] font-semibold text-[var(--navy)]"><span className="inline-flex items-center gap-2"><SpinnerIcon className="size-4 animate-spin text-[var(--gold-dark)]" />جارٍ رفع الصورة…</span><progress value={progress} max={100} className="mt-1 block h-1.5 w-full" /></div> : null}
    {error || fileError ? <p role="alert" className="text-xs font-medium text-red-700">{error ?? fileError}</p> : null}
  </div>;
}
