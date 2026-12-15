"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { z } from "zod";
import type {
  GalleryImage,
  ManagementListParams,
  SectionRecords,
  UniversityProgram,
  UniversitySection,
} from "@/lib/api-client/university-management";
import type { University } from "@/lib/api-client/content";
import { getApiErrorCode } from "@/lib/api-client/error";
import { ContentFormPage } from "@/components/content/content-form-page";
import { StatusBadge } from "@/components/content/status-badge";
import { ErrorState, LoadingState } from "@/components/dashboard/states";
import { useContentDetail } from "@/hook/queries/use-content-queries";
import { useUniversitySection } from "@/hook/queries/use-university-management";
import { useStudyLanguageCatalog } from "@/hook/queries/use-study-languages";
import { useGalleryAction, useUniversitySave } from "@/hook/mutations/use-university-management";
import { PendingImageUploadError, usePendingImageUploads } from "@/hook/mutations/use-pending-image-uploads";
import { validateImageFile } from "@/lib/api-client/images";
import { GalleryThumbnail } from "@/components/universities/gallery-thumbnail";
import { useAdminAccess } from "@/providers/admin-access-provider";
import {
  admissionScopes,
  programStudyLevels,
  publicationStates,
  teachingLanguages,
} from "@/lib/university-schemas";
import {
  admissionScopeLabels,
  billingPeriodLabels,
  durationUnitLabels,
  programStudyLevelLabels,
  studyLevelLabel,
  teachingLanguageLabel,
  teachingLanguageLabels,
  universityTypeLabel,
} from "@/lib/content-labels";
import {
  CalendarIcon,
  ChevronDownIcon,
  ExternalLinkIcon,
  PencilIcon,
  PlusIcon,
  RotateCcwIcon,
  SlidersHorizontalIcon,
  TrashIcon,
} from "@/components/ui/admin-icons";
import { buttonClass, inputClass, PageControls, panelClass, primaryButtonClass } from "./controls";
import { SectionEditor } from "./section-editor";
import { isUntouchedSectionDraft, sectionPayload, type ManagementValues } from "@/lib/university-form";
import { UniversityRelatedSaveError, UniversityRelatedValidationError, type UniversityRelatedSaveCoordinator } from "@/lib/university-unified-save";
import { removeLocalRecord, upsertLocalRecord } from "@/lib/university-local-collections";

const labels: Record<UniversitySection | "overview", string> = {
  overview: "بيانات الجامعة",
  programs: "التخصصات والرسوم",
  "admission-requirements": "شروط القبول",
  gallery: "صور الجامعة",
};

const statusFilterLabels: Record<(typeof publicationStates)[number], string> = {
  DRAFT: "مسودة",
  PUBLISHED: "منشور",
  ARCHIVED: "مؤرشف",
};

const selectClass = `${inputClass} appearance-none pr-3 pl-9`;

type PendingUniversitySection = {
  id: string;
  section: UniversitySection;
  values: ManagementValues;
  image?: File;
  record?: SectionRecords[UniversitySection];
  operation?: "detach" | "reorder";
  orderedIds?: string[];
};

const addLabels: Record<UniversitySection, string> = {
  programs: "إضافة تخصص آخر",
  "admission-requirements": "إضافة شرط قبول آخر",
  gallery: "إضافة صورة أخرى",
};

const sectionAnchors: Record<UniversitySection, "university-programs" | "university-admission-requirements" | "university-gallery"> = {
  programs: "university-programs",
  "admission-requirements": "university-admission-requirements",
  gallery: "university-gallery",
};

type SectionValidation = {
  draftId: string;
  fieldErrors: Record<string, string>;
};

const fieldValidationMessages: Record<string, string> = {
  academicMajorId: "يرجى اختيار التخصص الأكاديمي.",
  nameAr: "يرجى إدخال اسم البرنامج بالعربية.",
  studyLevel: "يرجى اختيار المستوى الدراسي.",
  languages: "يرجى اختيار لغة دراسة واحدة على الأقل.",
  officialSourceUrl: "يرجى إدخال رابط مصدر رسمي صالح.",
  durationValue: "يرجى إدخال مدة دراسة صحيحة مع وحدتها.",
  durationUnit: "يرجى اختيار وحدة مدة الدراسة.",
  tuition: "يرجى استكمال بيانات الرسوم الدراسية بصيغة صحيحة.",
  amount: "يرجى إدخال مبلغ رسوم صحيح.",
  currency: "يرجى اختيار عملة صحيحة.",
  billingPeriod: "يرجى اختيار دورية الرسوم الدراسية.",
  academicYear: "يرجى اختيار سنة أكاديمية صحيحة.",
  contentAr: "يرجى إدخال شروط القبول بالعربية.",
  imageUrl: "يرجى اختيار صورة للمعرض قبل الحفظ.",
};

const existingProgramConflictMessage = "يوجد برنامج مسجّل مسبقًا لهذه الجامعة. راجع التخصص والمستوى الدراسي قبل إعادة الحفظ.";

function fieldErrorsFromValidation(error: unknown) {
  if (!(error instanceof z.ZodError)) return {};
  return Object.fromEntries(
    error.issues.map((issue) => {
      const field = issue.path[0] === "tuition" && issue.path[1]
        ? String(issue.path[1])
        : String(issue.path[0] ?? "form");
      return [field, fieldValidationMessages[field] ?? "يرجى تصحيح قيمة هذا الحقل."];
    }),
  );
}

function isNoChangesError(error: unknown) {
  return error instanceof Error && error.message.includes("لا توجد تغييرات للحفظ");
}

function formatIsoDate(value: string | null | undefined) {
  if (!value) return "—";
  const time = Date.parse(value);
  if (!Number.isFinite(time)) return value;
  return new Intl.DateTimeFormat("ar", { dateStyle: "medium" }).format(new Date(time));
}

function FeeValue({ fee }: { fee: NonNullable<UniversityProgram["tuition"]> }) {
  return (
    <>
      <bdi dir="ltr" className="font-bold text-[var(--navy)] tabular-nums">
        {fee.amount} {fee.currency}
      </bdi>{" "}
      <span aria-hidden="true">·</span> {billingPeriodLabels[fee.billingPeriod]}{" "}
      <span aria-hidden="true">·</span>{" "}
      <bdi dir="ltr" className="tabular-nums">
        {fee.academicYear}
      </bdi>
    </>
  );
}

function ProgramFees({ program }: { program: UniversityProgram }) {
  return (
    <section
      className="space-y-2 rounded-xl border border-[var(--line)] bg-[var(--surface-subtle)] p-3.5 text-sm"
      aria-label="الرسوم الدراسية"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 text-[var(--navy)]">
        <span className="text-xs font-bold text-[var(--muted)]">الرسوم الحالية</span>
        <span className="text-sm">
          {program.tuition ? <FeeValue fee={program.tuition} /> : "غير متاحة"}
        </span>
      </div>
      {program.tuitionFees.length ? (
        <details className="border-t border-[var(--line)] pt-2">
          <summary className="min-h-8 cursor-pointer py-1 text-xs font-semibold text-[var(--navy)]">
            سجل الرسوم حسب السنة الأكاديمية ({program.tuitionFees.length})
          </summary>
          <ul className="mt-2 space-y-1.5 text-xs text-[var(--muted)]">
            {program.tuitionFees.map((fee, index) => (
              <li
                key={`${fee?.id ?? "unavailable"}-${index}`}
                className="flex items-center justify-between gap-2 rounded-lg bg-white px-2.5 py-1.5"
              >
                {fee ? <FeeValue fee={fee} /> : "سجل رسوم غير متاح"}
              </li>
            ))}
          </ul>
        </details>
      ) : (
        <p className="text-xs text-[var(--muted)]">لا يوجد سجل رسوم سابق.</p>
      )}
    </section>
  );
}

function SectionPanel<K extends UniversitySection>({
  section,
  universityId,
  pendingItems = [],
  onDraftSave,
  onDiscardDraft,
  onQueueGalleryDetach,
  onReorderGallery,
  validation,
  onClearValidation,
}: {
  section: K;
  universityId?: string;
  pendingItems?: PendingUniversitySection[];
  onDraftSave?: (section: K, draftId: string, values: ManagementValues, image: File | undefined, record: SectionRecords[K] | undefined) => void;
  onDiscardDraft?: (id: string) => void;
  onQueueGalleryDetach?: (id: string) => void;
  onReorderGallery?: (ids: string[]) => void;
  validation?: SectionValidation;
  onClearValidation?: () => void;
}) {
  const [params, setParams] = useState<ManagementListParams>({ page: 1, limit: 12 });
  const [editor, setEditor] = useState<SectionRecords[K] | "new" | undefined>("new");
  const [editorVersion, setEditorVersion] = useState(0);
  const [localEditor, setLocalEditor] = useState<PendingUniversitySection>();
  const galleryPickerRef = useRef<HTMLInputElement>(null);
  const [galleryPickerError, setGalleryPickerError] = useState("");
  const [draggedGalleryId, setDraggedGalleryId] = useState<string>();
  const [notice, setNotice] = useState("");
  const noticeTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const list = useUniversitySection(section, universityId ?? "", params, Boolean(universityId));
  const generalAdmissions = section === "admission-requirements"
    ? (list.data?.items.filter((item) => "scope" in item && item.scope === "UNIVERSITY") ?? [])
    : [];
  const admissionAmbiguous = generalAdmissions.length > 1;
  const admissionRecord = generalAdmissions.length === 1 ? generalAdmissions[0] as SectionRecords[K] : undefined;
  const galleryEntries: Array<{ id: string; saved?: GalleryImage; pending?: PendingUniversitySection }> = [
    ...((list.data?.items ?? []) as GalleryImage[]).map((saved) => ({ id: saved.id, saved })),
    ...pendingItems.filter((item) => !item.operation).map((pending) => ({ id: pending.id, pending })),
  ];
  const action = useGalleryAction(universityId ?? "00000000-0000-0000-0000-000000000000");
  const studyLanguageCatalog = useStudyLanguageCatalog();
  const languageOptions = (
    studyLanguageCatalog.data?.map(({ code, nameAr }) => ({ code, nameAr })) ??
    teachingLanguages.map((code) => ({ code, nameAr: teachingLanguageLabels[code] }))
  );
  if (params.language && !languageOptions.some((option) => option.code === params.language)) {
    languageOptions.push({
      code: params.language,
      nameAr: teachingLanguageLabels[params.language] ?? params.language,
    });
  }
  const languageName = (code: string) =>
    studyLanguageCatalog.data?.find((language) => language.code === code)?.nameAr ??
    teachingLanguageLabel(code);
  const invalidDraft = validation?.draftId
    ? pendingItems.find((item) => item.id === validation.draftId)
    : undefined;
  const visibleEditor = invalidDraft ? "new" : editor;
  const visibleLocalEditor = invalidDraft ?? localEditor;

  useEffect(() => () => {
    if (noticeTimer.current) clearTimeout(noticeTimer.current);
  }, []);

  useEffect(() => {
    if (!validation || !notice) return;
    if (noticeTimer.current) clearTimeout(noticeTimer.current);
    const timer = window.setTimeout(() => setNotice(""), 0);
    return () => clearTimeout(timer);
  }, [notice, validation]);

  const clearNotice = () => {
    if (noticeTimer.current) clearTimeout(noticeTimer.current);
    setNotice("");
  };
  const showNotice = (message: string) => {
    if (noticeTimer.current) clearTimeout(noticeTimer.current);
    setNotice(message);
    noticeTimer.current = setTimeout(() => setNotice(""), 3000);
  };

  const hasActiveFilters = Boolean(
    params.search ||
      params.faculty ||
      params.studyLevel ||
      params.language ||
      params.scope ||
      params.status,
  );

  const close = (outcome?: "saved" | "queued") => {
    if (outcome === "queued" && section === "programs") {
      setEditor("new");
      setEditorVersion((current) => current + 1);
      showNotice("أُضيف التخصص محليًا وسيُحفظ مع بيانات الجامعة.");
      return;
    }
    setEditor(undefined);
    showNotice(
      outcome === "queued"
        ? "سيُحفظ السجل مع بيانات الجامعة عند الضغط على الحفظ النهائي."
        : outcome === "saved"
          ? "تم حفظ السجل بنجاح."
          : "",
    );
  };

  return (
    <section id={sectionAnchors[section]} className="scroll-mt-24 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h4 className="text-sm font-bold text-[var(--navy)]">{labels[section]}</h4>

        <div className="flex flex-wrap gap-2">
        </div>
      </div>

      {notice && !validation ? (
        <p
          role="status"
          className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-sm font-medium text-emerald-900"
        >
          {notice}
        </p>
      ) : null}

      {admissionAmbiguous ? (
        <p role="alert" className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm font-medium text-amber-900">
          توجد عدة سجلات عامة لشروط القبول. لم ندمجها أو ننشئ سجلًا جديدًا؛ يلزم اختيار السجل المراد تعديله بعد معالجة التكرار.
        </p>
      ) : visibleEditor && section !== "gallery" ? (
        <SectionEditor
          key={visibleEditor === "new" ? `${visibleLocalEditor?.id ?? (section === "admission-requirements" && admissionRecord ? admissionRecord.id : "new")}-${editorVersion}` : visibleEditor.id}
          section={section}
          universityId={universityId}
          record={(visibleEditor === "new" ? (visibleLocalEditor?.record ?? admissionRecord) : visibleEditor) as SectionRecords[K] | undefined}
          initialValues={visibleLocalEditor?.values}
          initialDraftId={visibleLocalEditor?.id}
          close={close}
          onDraftSave={onDraftSave ? (draftId, values, image, record) => onDraftSave(section, draftId, values, image, record) : undefined}
          fieldErrors={invalidDraft ? validation?.fieldErrors : undefined}
        />
      ) : null}


      {section === "gallery" ? (
        <div className="space-y-3">
          <input ref={galleryPickerRef} type="file" accept="image/jpeg,image/png,image/webp" multiple className="sr-only" onChange={(event) => {
            setGalleryPickerError("");
            for (const file of Array.from(event.target.files ?? [])) {
              const error = validateImageFile(file);
              if (error) { setGalleryPickerError(error); continue; }
              onDraftSave?.("gallery" as K, crypto.randomUUID(), { status: "DRAFT", imageUrl: "", altAr: "", altEn: "" }, file, undefined);
            }
            event.target.value = "";
          }} />
          <button type="button" className={primaryButtonClass} onClick={() => galleryPickerRef.current?.click()}><PlusIcon className="size-4" />اختيار الصور</button>
          {galleryPickerError ? <p role="alert" className="text-xs font-medium text-red-700">{galleryPickerError}</p> : null}
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            {galleryEntries.map((entry, index, entries) => <GalleryThumbnail key={entry.id} src={entry.saved?.imageUrl ?? entry.pending?.values.imageUrl} file={entry.pending?.image} alt={entry.saved?.altAr ?? entry.pending?.values.altAr} draggable onDragStart={() => setDraggedGalleryId(entry.id)} onDrop={() => { if (!draggedGalleryId || draggedGalleryId === entry.id) return; const ids = entries.map((item) => item.id); const from = ids.indexOf(draggedGalleryId); ids.splice(from, 1); ids.splice(index, 0, draggedGalleryId); onReorderGallery?.(ids); setDraggedGalleryId(undefined); }} onRemove={() => entry.saved ? onQueueGalleryDetach?.(entry.saved.id) : onDiscardDraft?.(entry.id)} />)}
          </div>
        </div>
      ) : null}

      {universityId && section !== "admission-requirements" && section !== "gallery" ? <>
      {/* Compact server-side program search; other list filters are intentionally omitted in the embedded form. */}
      <div className="contents">
        <div className="hidden">
          <div className="flex items-center gap-2">
            <SlidersHorizontalIcon className="size-4 text-[var(--gold-dark)]" />
            <h3 className="text-sm font-bold text-[var(--navy)]">تصفية النتائج</h3>
          </div>
          {hasActiveFilters ? (
            <button
              type="button"
              onClick={() => setParams({ page: 1, limit: params.limit ?? 12 })}
              className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[var(--line)] bg-white px-2.5 text-xs font-semibold text-[var(--navy)] hover:bg-slate-50"
            >
              <RotateCcwIcon className="size-3.5 text-[var(--muted)]" />
              <span>إعادة ضبط</span>
            </button>
          ) : null}
        </div>

        <div className="contents">
          {section === "programs" && Boolean(list.data?.items.length) ? (
            <>
              <input
                aria-label="بحث البرامج"
                maxLength={200}
                className={`${inputClass} max-w-sm`}
                placeholder="بحث باسم البرنامج..."
                value={params.search ?? ""}
                onChange={(event) =>
                  setParams((old) => ({
                    ...old,
                    page: 1,
                    search: event.target.value || undefined,
                  }))
                }
              />
              <input
                aria-label="الكلية"
                maxLength={200}
                className={`${inputClass} hidden`}
                placeholder="تصفية حسب الكلية..."
                value={params.faculty ?? ""}
                onChange={(event) =>
                  setParams((old) => ({
                    ...old,
                    page: 1,
                    faculty: event.target.value || undefined,
                  }))
                }
              />
              <div className="relative hidden">
                <select
                  aria-label="تصفية المستوى"
                  className={selectClass}
                  value={params.studyLevel ?? ""}
                  onChange={(event) =>
                    setParams((old) => ({
                      ...old,
                      page: 1,
                      studyLevel: (event.target.value || undefined) as ManagementListParams["studyLevel"],
                    }))
                  }
                >
                  <option value="">كل المستويات</option>
                  {programStudyLevels.map((value) => (
                    <option key={value} value={value}>
                      {programStudyLevelLabels[value]}
                    </option>
                  ))}
                </select>
                <ChevronDownIcon className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-[var(--muted)]" />
              </div>

              <div className="relative hidden">
                <select
                  aria-label="تصفية اللغة"
                  className={selectClass}
                  value={params.language ?? ""}
                  onChange={(event) =>
                    setParams((old) => ({
                      ...old,
                      page: 1,
                      language: event.target.value || undefined,
                    }))
                  }
                >
                  <option value="">كل اللغات</option>
                  {languageOptions.map((language) => (
                    <option key={language.code} value={language.code}>
                      {language.nameAr}
                    </option>
                  ))}
                </select>
                <ChevronDownIcon className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-[var(--muted)]" />
              </div>
            </>
          ) : section === "admission-requirements" ? (
            <div className="relative hidden">
              <select
                aria-label="تصفية النطاق"
                className={selectClass}
                value={params.scope ?? ""}
                onChange={(event) =>
                  setParams((old) => ({
                    ...old,
                    page: 1,
                    scope: (event.target.value || undefined) as ManagementListParams["scope"],
                  }))
                }
              >
                <option value="">كل النطاقات</option>
                {admissionScopes.map((value) => (
                  <option key={value} value={value}>
                    {admissionScopeLabels[value]}
                  </option>
                ))}
              </select>
              <ChevronDownIcon className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-[var(--muted)]" />
            </div>
          ) : null}

          <div className="relative hidden">
            <select
              aria-label="تصفية الحالة"
              className={selectClass}
              value={params.status ?? ""}
              onChange={(event) =>
                setParams((old) => ({
                  ...old,
                  page: 1,
                  status: (event.target.value || undefined) as ManagementListParams["status"],
                }))
              }
            >
              <option value="">كل الحالات</option>
              {publicationStates.map((value) => (
                <option key={value} value={value}>
                  {statusFilterLabels[value]}
                </option>
              ))}
            </select>
            <ChevronDownIcon className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-[var(--muted)]" />
          </div>

          <div className="relative hidden">
            <select
              aria-label="عدد السجلات"
              className={selectClass}
              value={params.limit ?? 12}
              onChange={(event) =>
                setParams((old) => ({
                  ...old,
                  page: 1,
                  limit: Number(event.target.value),
                }))
              }
            >
              {[12, 50, ...(section !== "programs" ? [100] : [])].map((value) => (
                <option key={value} value={value}>
                  {value} سجل
                </option>
              ))}
            </select>
            <ChevronDownIcon className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-[var(--muted)]" />
          </div>
        </div>
      </div>

      {list.isPending ? (
        <LoadingState />
      ) : list.isError ? (
        <ErrorState
          action={
            <button type="button" className={primaryButtonClass} onClick={() => void list.refetch()}>
              إعادة المحاولة
            </button>
          }
        />
      ) : list.data.items.length ? (
        <div className={section === "gallery" ? "grid gap-4 sm:grid-cols-2" : "grid gap-3.5"}>
          {list.data.items.map((item) => (
            <article className={panelClass} key={item.id}>
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0 flex-1 space-y-1">
                  <h3 className="break-words text-base font-bold text-[var(--navy)]">
                    {"nameAr" in item
                      ? (item.nameAr ?? item.academicMajor.nameAr)
                      : "contentAr" in item
                        ? admissionScopeLabels[item.scope]
                        : (item.altAr ?? "صورة بلا وصف")}
                  </h3>
                  {"academicMajor" in item ? (
                    <p className="text-xs font-medium text-[var(--muted)]">
                      التخصص: {item.academicMajor.nameAr}
                      {item.facultyNameAr ? ` · الكلية: ${item.facultyNameAr}` : ""}
                    </p>
                  ) : null}
                </div>
                <StatusBadge status={item.status} />
              </div>

              {"scope" in item ? (
                <>
                  <p className="text-xs font-semibold text-[var(--gold-dark)]">
                    {item.program?.nameAr ??
                      (item.studyLevel
                        ? `المستوى: ${studyLevelLabel(item.studyLevel)}`
                        : "ينطبق على مستوى الجامعة")}
                  </p>
                  <p className="whitespace-pre-wrap break-words text-sm leading-6 text-[var(--navy)]">
                    {item.contentAr}
                  </p>
                  <div className="flex flex-wrap items-center gap-3 text-xs text-[var(--muted)] tabular-nums">
                    {item.verifiedAt ? (
                      <span className="inline-flex items-center gap-1">
                        <CalendarIcon className="size-3.5" />
                        <span>التحقق: {formatIsoDate(item.verifiedAt)}</span>
                      </span>
                    ) : null}
                    {item.officialSourceUrl ? (
                      <a
                        href={item.officialSourceUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 font-medium text-[var(--navy)] hover:underline"
                      >
                        <ExternalLinkIcon className="size-3.5" />
                        <span>المصدر الرسمي</span>
                      </a>
                    ) : null}
                  </div>
                </>
              ) : null}

              {"languages" in item ? (
                <>
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs font-medium text-[var(--muted)] tabular-nums">
                    <span className="font-semibold text-[var(--navy)]">
                      {studyLevelLabel(item.studyLevel)}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>
                      اللغات: {item.languages.map((lang) => languageName(lang)).join("، ")}
                    </span>
                    {item.durationValue && item.durationUnit ? (
                      <>
                        <span aria-hidden="true">·</span>
                        <span>
                          المدة: {item.durationValue} {durationUnitLabels[item.durationUnit]}
                        </span>
                      </>
                    ) : null}
                    <span aria-hidden="true">·</span>
                    <span>التحقق: {formatIsoDate(item.verifiedAt)}</span>
                  </div>
                  <ProgramFees program={item} />
                </>
              ) : null}

              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--line)] pt-3">
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    className={buttonClass}
                    disabled={Boolean(editor)}
                    onClick={() => {
                      clearNotice();
                      onClearValidation?.();
                      setEditor(item);
                    }}
                  >
                    <PencilIcon className="size-3.5" />
                    <span>تعديل السجل</span>
                  </button>
                  {section === "gallery" ? (
                    <button
                      type="button"
                      className={`${buttonClass} border-red-200 text-red-700 hover:bg-red-50`}
                      disabled={action.isPending || Boolean(editor)}
                      onClick={() => onQueueGalleryDetach?.(item.id)}
                    >
                      <TrashIcon className="size-3.5" />
                      <span>إزالة عند الحفظ</span>
                    </button>
                  ) : null}
                </div>
                {"officialSourceUrl" in item && item.officialSourceUrl && !("scope" in item) ? (
                  <a
                    href={item.officialSourceUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--navy)] hover:underline"
                  >
                    <ExternalLinkIcon className="size-3.5" />
                    <span>المصدر الرسمي</span>
                  </a>
                ) : null}
              </div>
            </article>
          ))}
        </div>
      ) : null}

      <PageControls data={list.data} change={(page) => setParams((old) => ({ ...old, page }))} />
      </> : null}

      {section === "programs" && pendingItems.filter((item) => !item.operation).length ? (
        <div className="space-y-2">
          <p className="text-sm font-bold text-[var(--navy)]">التخصصات المضافة</p>
          {pendingItems.filter((item) => !item.operation).map((item) => (
            <div key={item.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[var(--line)] bg-white px-3 py-2 text-sm text-[var(--navy)] hover:bg-slate-50">
              <button type="button" onClick={() => { clearNotice(); onClearValidation?.(); setLocalEditor(item); setEditor("new"); setEditorVersion((current) => current + 1); }} className="min-w-0 flex-1 cursor-pointer text-right">{`${item.values.nameAr} · ${studyLevelLabel(item.values.studyLevel)}`}</button>
              <button type="button" aria-label="إزالة السجل" onClick={(event) => { event.stopPropagation(); onDiscardDraft?.(item.id); }} className="grid size-8 place-items-center rounded-lg text-red-700 hover:bg-red-50"><TrashIcon className="size-4" /></button>
            </div>
          ))}
        </div>
      ) : null}

      {section !== "admission-requirements" && section !== "gallery" ? <button
        type="button"
        className={primaryButtonClass}
        disabled={false}
        onClick={() => {
          clearNotice();
          onClearValidation?.();
          setEditor("new");
          setEditorVersion((current) => current + 1);
        }}
      >
        <PlusIcon className="size-4" />
        <span>{addLabels[section]}</span>
      </button> : null}
    </section>
  );
}

export function UniversityWorkspace({ id }: { id?: string }) {
  const access = useAdminAccess();
  const detail = useContentDetail("universities", id);
  const university = detail.data as University | undefined;
  const [drafts, setDrafts] = useState<PendingUniversitySection[]>([]);
  const [validationErrors, setValidationErrors] = useState<Partial<Record<UniversitySection, SectionValidation>>>({});
  const programSave = useUniversitySave("programs", id ?? "00000000-0000-0000-0000-000000000000");
  const requirementSave = useUniversitySave("admission-requirements", id ?? "00000000-0000-0000-0000-000000000000");
  const gallerySave = useUniversitySave("gallery", id ?? "00000000-0000-0000-0000-000000000000");
  const galleryAction = useGalleryAction(id ?? "00000000-0000-0000-0000-000000000000");
  const imageUploads = usePendingImageUploads("universities");

  const coordinator = useMemo<UniversityRelatedSaveCoordinator>(() => ({
    hasPendingChanges: drafts.length > 0,
    validate: (parentStatus) => {
      const nextErrors: Partial<Record<UniversitySection, SectionValidation>> = {};
      let firstInvalid: { section: UniversitySection; draftId: string; field: string } | undefined;
      for (const draft of drafts) {
        if (draft.operation) continue;
        if (isUntouchedSectionDraft(draft.section, draft.values, draft.image)) continue;
        if (draft.section === "gallery" && !draft.image && !draft.values.imageUrl?.trim()) {
          const fieldErrors = { imageUrl: fieldValidationMessages.imageUrl };
          nextErrors[draft.section] ??= { draftId: draft.id, fieldErrors };
          firstInvalid ??= { section: draft.section, draftId: draft.id, field: "imageUrl" };
          continue;
        }
        const values = draft.record ? draft.values : { ...draft.values, status: parentStatus };
        try {
          if (draft.section !== "gallery") sectionPayload(draft.section, values, draft.record as never);
        } catch (error) {
          if (draft.record && isNoChangesError(error)) continue;
          const fieldErrors = fieldErrorsFromValidation(error);
          const field = Object.keys(fieldErrors)[0] ?? "form";
          nextErrors[draft.section] ??= { draftId: draft.id, fieldErrors };
          firstInvalid ??= { section: draft.section, draftId: draft.id, field };
        }
      }
      setValidationErrors(nextErrors);
      if (firstInvalid) {
        throw new UniversityRelatedValidationError(
          sectionAnchors[firstInvalid.section],
          `phase2-${firstInvalid.field}`,
        );
      }
    },
    save: async (universityId, parentStatus) => {
      for (const draft of drafts.filter((item) => !item.operation)) {
        if (isUntouchedSectionDraft(draft.section, draft.values, draft.image)) {
          setDrafts((current) => current.filter((item) => item.id !== draft.id));
          continue;
        }
        try {
          let values = draft.record ? draft.values : { ...draft.values, status: parentStatus };
          if (draft.section === "gallery" && draft.image) {
            const uploaded = await imageUploads.uploadPending(
              values as Record<string, unknown>,
              { imageUrl: draft.image },
              (_field, url) => {
                values = { ...values, imageUrl: url };
                setDrafts((current) => current.map((item) => item.id === draft.id ? { ...item, values, image: undefined } : item));
              },
            );
            values = uploaded as ManagementValues;
          }
          let input: never;
          try {
            input = sectionPayload(draft.section, values, draft.record as never) as never;
          } catch (error) {
            if (draft.record && isNoChangesError(error)) {
              setDrafts((current) => current.filter((item) => item.id !== draft.id));
              continue;
            }
            throw error;
          }
          if (draft.section === "programs") await programSave.mutateAsync({ input, universityId, id: draft.record?.id });
          else if (draft.section === "admission-requirements") await requirementSave.mutateAsync({ input, universityId, id: draft.record?.id });
          else await gallerySave.mutateAsync({ input, universityId, id: draft.record?.id });
          setDrafts((current) => current.filter((item) => item.id !== draft.id));
        } catch (error) {
          if (
            draft.section === "programs" &&
            getApiErrorCode(error) === "DIRECTORY_SLUG_OR_PROGRAM_CONFLICT"
          ) {
            setValidationErrors((current) => ({
              ...current,
              programs: {
                draftId: draft.id,
                fieldErrors: { academicMajorId: existingProgramConflictMessage },
              },
            }));
            throw new UniversityRelatedSaveError("university-programs", "phase2-academicMajorId");
          }
          if (error instanceof PendingImageUploadError) throw new UniversityRelatedSaveError(sectionAnchors[draft.section]);
          throw new UniversityRelatedSaveError(sectionAnchors[draft.section]);
        }
      }
      for (const draft of drafts.filter((item) => item.operation === "detach")) {
        try {
          await galleryAction.mutateAsync({ detach: draft.id.replace("detach-", "") });
          setDrafts((current) => current.filter((item) => item.id !== draft.id));
        } catch {
          throw new UniversityRelatedSaveError("university-gallery");
        }
      }
      for (const draft of drafts.filter((item) => item.operation === "reorder")) {
        try {
          const detachedIds = new Set(
            drafts
              .filter((item) => item.operation === "detach")
              .map((item) => item.id.replace("detach-", "")),
          );
          await galleryAction.mutateAsync({ orderedIds: (draft.orderedIds ?? []).filter((imageId) => !detachedIds.has(imageId)) });
          setDrafts((current) => current.filter((item) => item.id !== draft.id));
        } catch {
          throw new UniversityRelatedSaveError("university-gallery");
        }
      }
    },
  }), [drafts, galleryAction, gallerySave, imageUploads, programSave, requirementSave]);

  const addDraft = (
    section: UniversitySection,
    draftId: string,
    values: ManagementValues,
    image: File | undefined,
    record: SectionRecords[UniversitySection] | undefined,
  ) => {
    setValidationErrors((current) => {
      const validation = current[section];
      if (!validation || validation.draftId !== draftId) return current;
      if (isUntouchedSectionDraft(section, values, image)) {
        const next = { ...current };
        delete next[section];
        return next;
      }
      try {
        sectionPayload(section, values, record as never);
        const next = { ...current };
        delete next[section];
        return next;
      } catch (error) {
        const fieldErrors = fieldErrorsFromValidation(error);
        if (!Object.keys(fieldErrors).length) return current;
        return { ...current, [section]: { draftId, fieldErrors } };
      }
    });
    setDrafts((current) => {
      const draft = { id: draftId, section, values: { ...values }, image, record };
      return upsertLocalRecord(current, draft);
    });
  };
  const queueGalleryDetach = (galleryId: string) => {
    setDrafts((current) => current.some((item) => item.id === `detach-${galleryId}`) ? current : [
      ...current,
      { id: `detach-${galleryId}`, section: "gallery", values: {}, operation: "detach" },
    ]);
  };
  const queueGalleryOrder = (orderedIds: string[]) => {
    setDrafts((current) => [
      ...current.filter((item) => item.id !== "gallery-order"),
      { id: "gallery-order", section: "gallery", values: {}, operation: "reorder", orderedIds },
    ]);
  };
  const reorderGalleryLocal = (ids: string[]) => {
    const savedIds = ids.filter((id) => !drafts.some((draft) => draft.id === id));
    queueGalleryOrder(savedIds);
    setDrafts((current) => {
      const gallery = current.filter((item) => item.section === "gallery");
      const rest = current.filter((item) => item.section !== "gallery");
      const ordered = ids.flatMap((id) => gallery.filter((item) => item.id === id));
      return [...rest, ...ordered, ...gallery.filter((item) => !ids.includes(item.id))];
    });
  };
  const relatedSections = access.mockEnabled ? null : (
    <div className="space-y-8">
      {(["programs", "admission-requirements", "gallery"] as const).map((section) => (
        <SectionPanel
          key={section}
          section={section}
          universityId={id}
          pendingItems={drafts.filter((item) => item.section === section)}
          onDraftSave={addDraft}
          onDiscardDraft={(draftId) => {
            setDrafts((current) => removeLocalRecord(current, draftId));
            setValidationErrors((current) => {
              if (current[section]?.draftId !== draftId) return current;
              const next = { ...current };
              delete next[section];
              return next;
            });
          }}
          onQueueGalleryDetach={section === "gallery" ? queueGalleryDetach : undefined}
          onReorderGallery={section === "gallery" ? reorderGalleryLocal : undefined}
          validation={validationErrors[section]}
          onClearValidation={() => setValidationErrors((current) => {
            if (!current[section]) return current;
            const next = { ...current };
            delete next[section];
            return next;
          })}
        />
      ))}
    </div>
  );

  return (
    <div className="space-y-5">
      {university ? (
        <header className="flex flex-wrap items-start justify-between gap-4 rounded-2xl border border-[var(--line)] bg-white p-4 shadow-[var(--shadow-card)] sm:p-5">
          <div className="min-w-0 space-y-1">
            <p className="text-xs font-semibold text-[var(--gold-dark)]">مساحة إدارة الجامعة</p>
            <h2 className="break-words text-xl font-bold text-[var(--navy)]">
              {university.nameAr}
            </h2>
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[var(--muted)]">
              {university.country?.nameAr ? (
                <>
                  <span aria-hidden="true">·</span>
                  <span>{university.country.nameAr}</span>
                </>
              ) : null}
              {university.city?.nameAr || university.cityAr ? (
                <>
                  <span aria-hidden="true">·</span>
                  <span>{university.city?.nameAr ?? university.cityAr}</span>
                </>
              ) : null}
              {university.universityType ? (
                <>
                  <span aria-hidden="true">·</span>
                  <span>{universityTypeLabel(university.universityType)}</span>
                </>
              ) : null}
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <StatusBadge status={university.status} />
            {university.officialWebsite ? (
              <a
                href={university.officialWebsite}
                target="_blank"
                rel="noreferrer"
                className={buttonClass}
              >
                <ExternalLinkIcon className="size-3.5" />
                <span>الموقع الرسمي</span>
              </a>
            ) : null}
          </div>
        </header>
      ) : null}

      {access.mockEnabled ? (
        <p className="rounded-xl border border-amber-200/80 bg-amber-50/75 px-4 py-3 text-xs text-amber-950">
          أقسام البرامج ومتطلبات القبول ومعرض الصور تتطلب جلسة خادم متصلة؛ يمكن تعديل بيانات
          الجامعة الأساسية في وضع المعاينة.
        </p>
      ) : null}

      <ContentFormPage
        resource="universities"
        id={id}
        universityRelatedSections={relatedSections}
        universityRelatedSave={coordinator}
      />
    </div>
  );
}
