"use client";
/* eslint-disable @next/next/no-img-element */

import { useEffect, useId, useRef, useState } from "react";
import type { UseFormRegisterReturn } from "react-hook-form";

import { validateImageFile } from "@/lib/api-client/images";
import { createLocalImagePreview, releaseLocalImagePreview } from "@/lib/local-image-preview";
import { CloseIcon, ImageIcon, SpinnerIcon, TrashIcon, UploadIcon, ZoomInIcon } from "@/components/ui/admin-icons";

export interface ContentImageCardProps {
  title: string;
  description: string;
  publicationHelperText?: string;
  sectionRequired?: boolean;
  uploadControlId?: string;
  sectionError?: string;
  urlFieldId: string;
  altFieldId: string;
  urlValue: string;
  urlError?: string;
  altError?: string;
  altPlaceholder: string;
  /** Kept for compatible callers; direct URL entry is intentionally not rendered. */
  manualUrlAvailable?: boolean;
  manualUrlPlaceholder?: string;
  canClear?: boolean;
  /** Clears an already persisted image locally; the parent decides PATCH semantics. */
  onRemoveSavedImage?: () => void;
  disabled?: boolean;
  selectedFile?: File;
  onFileChange?: (file?: File) => void;
  uploadProgress?: number;
  uploadError?: string;
  uploading?: boolean;
  urlInputProps: UseFormRegisterReturn;
  altInputProps: UseFormRegisterReturn;
}

function validUrl(value: string) {
  return /^https?:\/\//.test(value.trim());
}

export function ContentImageCard({
  title,
  description,
  publicationHelperText,
  sectionRequired = false,
  uploadControlId,
  sectionError,
  urlFieldId,
  altFieldId,
  urlValue,
  urlError,
  altError,
  altPlaceholder,
  canClear = false,
  onRemoveSavedImage,
  disabled = false,
  selectedFile,
  onFileChange,
  uploadProgress = 0,
  uploadError,
  uploading = false,
  urlInputProps,
  altInputProps,
}: ContentImageCardProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const inputId = useId();
  const titleId = useId();
  const [preview, setPreview] = useState<{ file?: File; url?: string }>({});
  const [dragging, setDragging] = useState(false);
  const [fileError, setFileError] = useState<string>();
  const [lightboxOpen, setLightboxOpen] = useState(false);
  const pendingPreviewUrl = preview.file === selectedFile ? preview.url : undefined;
  const hasPendingImage = Boolean(selectedFile && pendingPreviewUrl);
  const savedUrl = validUrl(urlValue) ? urlValue.trim() : "";
  const displayUrl = selectedFile ? (pendingPreviewUrl ?? "") : savedUrl;
  const pickerDisabled = disabled || uploading;

  useEffect(() => {
    const url = createLocalImagePreview(selectedFile);
    // Blob URLs are external resources. Create one per effect setup so Strict Mode's
    // development cleanup never leaves the rendered preview pointing to a revoked URL.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setPreview({ file: selectedFile, url });
    return () => releaseLocalImagePreview(url);
  }, [selectedFile]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (lightboxOpen && !dialog.open) dialog.showModal();
    if (!lightboxOpen && dialog.open) dialog.close();
  }, [lightboxOpen]);

  function choose(file?: File) {
    setFileError(undefined);
    if (file) {
      const error = validateImageFile(file);
      if (error) {
        setFileError(error);
        return;
      }
    }
    onFileChange?.(file);
  }

  function openPicker() {
    if (!pickerDisabled) inputRef.current?.click();
  }

  function clearSavedImage() {
    if (!pickerDisabled && canClear) onRemoveSavedImage?.();
  }

  return (
    <div className={`space-y-3 rounded-xl border bg-[var(--surface-subtle)]/60 p-4 ${sectionError ? "border-red-500" : "border-[var(--line)]"}`}>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <h4 className="text-[15px] font-bold text-[var(--navy)]">{title}{sectionRequired ? <span className="text-red-700"> *</span> : null}</h4>
          {publicationHelperText ? <p className="mt-1 text-[13px] leading-5 text-[var(--muted)]">{publicationHelperText}</p> : null}
          {description ? <p className="sr-only">{description}</p> : null}
        </div>
        {savedUrl && !hasPendingImage ? (
          <div className="flex shrink-0 items-center gap-1.5">
            <button type="button" disabled={pickerDisabled} onClick={openPicker} className="inline-flex h-8 items-center gap-1 rounded-lg border border-[var(--line)] bg-white px-2.5 text-[13px] font-semibold text-[var(--navy)] hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50">
              <UploadIcon className="size-3.5" />
              <span>استبدال</span>
            </button>
            {canClear ? (
              <button type="button" disabled={pickerDisabled} onClick={clearSavedImage} aria-label={`إزالة ${title}`} title={`إزالة ${title}`} className="grid size-8 place-items-center rounded-lg border border-red-200 bg-white text-red-700 transition-colors hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-50">
                <TrashIcon className="size-4" />
              </button>
            ) : null}
          </div>
        ) : null}
      </div>

      <input ref={inputRef} id={inputId} type="file" accept="image/jpeg,image/png,image/webp" disabled={pickerDisabled} onChange={(event) => { choose(event.target.files?.[0]); event.target.value = ""; }} className="sr-only" />

      {displayUrl ? (
        <div className="relative">
          <button type="button" onClick={() => setLightboxOpen(true)} className="group relative block w-full bg-slate-100 text-right focus-visible:outline-offset-[-2px]" aria-label={`فتح معاينة ${title} بالحجم الكامل`}>
            <span className="relative block h-52 overflow-hidden rounded-xl border border-[var(--line)] bg-white sm:h-60">
              <img src={displayUrl} alt={title} referrerPolicy={hasPendingImage ? undefined : "no-referrer"} className="h-full w-full object-contain" />
              <span className="pointer-events-none absolute bottom-2 left-2 inline-flex items-center gap-1 rounded-lg bg-[var(--navy)]/85 px-2 py-1 text-xs font-semibold text-white"><ZoomInIcon className="size-3.5" /><span>تكبير</span></span>
            </span>
          </button>
          {hasPendingImage ? (
            <button type="button" disabled={pickerDisabled} onClick={(event) => { event.stopPropagation(); choose(); }} aria-label={`إزالة ${title}`} className="absolute top-2 right-2 z-10 grid size-8 place-items-center rounded-full bg-slate-950/75 text-white shadow-sm transition-colors hover:bg-red-700 disabled:cursor-not-allowed disabled:opacity-50">
              <CloseIcon className="size-4" />
            </button>
          ) : null}
        </div>
      ) : (
        <div id={uploadControlId} role="button" tabIndex={pickerDisabled ? -1 : 0} aria-disabled={pickerDisabled} aria-describedby={(sectionError || fileError || urlError) && uploadControlId ? `${uploadControlId}-error` : undefined} onClick={openPicker} onKeyDown={(event) => { if (!pickerDisabled && (event.key === "Enter" || event.key === " ")) { event.preventDefault(); openPicker(); } }} onDragOver={(event) => { if (!pickerDisabled) { event.preventDefault(); setDragging(true); } }} onDragLeave={() => setDragging(false)} onDrop={(event) => { if (!pickerDisabled) { event.preventDefault(); setDragging(false); choose(event.dataTransfer.files?.[0]); } }} className={`flex items-center justify-between gap-3 rounded-xl border border-dashed px-3.5 py-3 text-right transition-colors ${pickerDisabled ? "cursor-not-allowed border-[var(--line)] bg-white/80 opacity-80" : dragging ? "cursor-pointer border-[var(--gold)] bg-[var(--gold-soft)]/60" : "cursor-pointer border-[var(--line-strong)] bg-white hover:border-[var(--gold)] hover:bg-[var(--gold-soft)]/25"}`}>
          <div className="flex min-w-0 items-center gap-2.5"><span className="grid size-9 shrink-0 place-items-center rounded-lg border border-[var(--line)] bg-[var(--surface-subtle)]"><ImageIcon className="size-4 text-[var(--gold-dark)]" /></span><div className="min-w-0"><p className="text-[13px] font-semibold text-[var(--navy)]">اسحب الصورة هنا أو انقر لاختيار ملف</p><p className="mt-0.5 text-[12px] text-[var(--muted)]">JPEG · PNG · WebP · 4MB</p></div></div>
          <span className="inline-flex h-8 shrink-0 items-center rounded-lg border border-[var(--line)] bg-white px-2.5 text-[13px] font-semibold text-[var(--navy)]">اختيار ملف</span>
        </div>
      )}

      {sectionError && uploadControlId ? <p id={`${uploadControlId}-error`} role="alert" className="text-[13px] font-medium text-red-700">{sectionError}</p> : null}
      {fileError || (!displayUrl && urlError) ? <p role="alert" className="text-[13px] font-medium text-red-700">{fileError ?? urlError}</p> : null}
      {uploading ? <div className="space-y-1 rounded-lg border border-[var(--line)] bg-white px-3 py-2"><div className="flex items-center justify-between text-[13px] font-semibold text-[var(--navy)]"><span className="inline-flex items-center gap-2"><SpinnerIcon className="size-4 animate-spin text-[var(--gold-dark)]" />جارٍ رفع الصورة…</span><span>{uploadProgress}%</span></div><progress aria-label={`تقدم رفع ${title}`} value={uploadProgress} max={100} className="block h-1.5 w-full" /></div> : null}
      {uploadError ? <p role="alert" className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-[13px] font-medium text-red-800">{uploadError}</p> : null}

      <input id={urlFieldId} type="hidden" {...urlInputProps} />
      <div className="border-t border-[var(--line)] pt-3">
        <label htmlFor={altFieldId} className="block text-[14px] font-semibold text-[var(--navy)]">النص البديل للصورة بالعربية</label>
        <input id={altFieldId} type="text" dir="rtl" maxLength={300} placeholder={altPlaceholder} aria-invalid={Boolean(altError)} aria-describedby={altError ? `${altFieldId}-error` : undefined} className="mt-1.5 min-h-10 w-full rounded-xl border border-[var(--line)] bg-white px-3 py-2 text-right text-sm text-[var(--navy)] placeholder:text-[var(--muted)]/65 focus:border-[var(--gold)] focus:outline-none aria-[invalid=true]:border-red-600" {...altInputProps} />
        {altError ? <p id={`${altFieldId}-error`} role="alert" className="mt-1 text-[13px] font-medium text-red-700">{altError}</p> : null}
      </div>

      {displayUrl ? <dialog ref={dialogRef} aria-labelledby={titleId} onCancel={(event) => { event.preventDefault(); setLightboxOpen(false); }} onClick={(event) => { if (event.target === dialogRef.current) setLightboxOpen(false); }} className="m-auto w-[calc(100%-2rem)] max-w-4xl rounded-2xl border border-[var(--line)] bg-white p-0 shadow-2xl backdrop:bg-slate-950/70"><div className="flex items-center justify-between border-b border-[var(--line)] px-5 py-3"><h3 id={titleId} className="text-base font-bold text-[var(--navy)]">معاينة {title}</h3><button type="button" onClick={() => setLightboxOpen(false)} aria-label="إغلاق المعاينة" className="grid size-8 place-items-center rounded-lg border border-[var(--line)]"><CloseIcon className="size-4" /></button></div><div className="flex max-h-[75vh] items-center justify-center bg-slate-950/95 p-4"><img src={displayUrl} alt={title} referrerPolicy={hasPendingImage ? undefined : "no-referrer"} className="max-h-[68vh] max-w-full object-contain" /></div></dialog> : null}
    </div>
  );
}
