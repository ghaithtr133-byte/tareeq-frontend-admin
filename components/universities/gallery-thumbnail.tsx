"use client";
/* eslint-disable @next/next/no-img-element */

import { useEffect, useRef, useState } from "react";
import { CloseIcon } from "@/components/ui/admin-icons";
import { createLocalImagePreview, releaseLocalImagePreview } from "@/lib/local-image-preview";

export function GalleryThumbnail({ src, file, alt, onRemove, draggable, onDragStart, onDrop }: { src?: string; file?: File; alt?: string | null; onRemove: () => void; draggable?: boolean; onDragStart?: () => void; onDrop?: () => void }) {
  const [localUrl, setLocalUrl] = useState<string>();
  const [open, setOpen] = useState(false);
  const dialogRef = useRef<HTMLDialogElement>(null);
  useEffect(() => { const url = createLocalImagePreview(file); // eslint-disable-next-line react-hooks/set-state-in-effect
    setLocalUrl(url); return () => releaseLocalImagePreview(url); }, [file]);
  useEffect(() => { const dialog = dialogRef.current; if (!dialog) return; if (open && !dialog.open) dialog.showModal(); if (!open && dialog.open) dialog.close(); }, [open]);
  const imageUrl = file ? localUrl : src;
  return <div draggable={draggable} onDragStart={onDragStart} onDragOver={(event) => event.preventDefault()} onDrop={onDrop} className="relative aspect-[4/3] overflow-hidden rounded-xl border border-[var(--line)] bg-[var(--surface-subtle)]">
    {imageUrl ? <button type="button" onClick={() => setOpen(true)} className="block size-full"><img src={imageUrl} alt={alt ?? ""} className="size-full object-cover" onError={(event) => { event.currentTarget.style.display = "none"; }} /></button> : <span className="grid size-full place-items-center text-xs text-[var(--muted)]">الصورة غير متاحة</span>}
    <button type="button" aria-label="إزالة الصورة" onClick={(event) => { event.stopPropagation(); onRemove(); }} className="absolute top-2 right-2 grid size-7 place-items-center rounded-full bg-slate-950/75 text-white hover:bg-red-700"><CloseIcon className="size-4" /></button>
    <dialog ref={dialogRef} onCancel={(event) => { event.preventDefault(); setOpen(false); }} onClick={(event) => { if (event.target === dialogRef.current) setOpen(false); }} className="m-auto w-[calc(100%-2rem)] max-w-4xl rounded-2xl border border-[var(--line)] bg-white p-0 shadow-2xl backdrop:bg-slate-950/70"><img src={imageUrl} alt={alt ?? ""} className="max-h-[80vh] w-full object-contain" /></dialog>
  </div>;
}
