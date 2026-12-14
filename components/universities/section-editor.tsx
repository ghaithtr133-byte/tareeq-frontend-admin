"use client";

import { useEffect, useId, useRef, useState } from "react";
import { z } from "zod";
import type {
  SectionRecords,
  SectionInputs,
  UniversitySection,
} from "@/lib/api-client/university-management";
import { arabicApiErrorMessage, getArabicApiFieldErrors, normalizeApiError } from "@/lib/api-client/error";
import { useUniversitySave } from "@/hook/mutations/use-university-management";
import { PendingImageUploadError, usePendingImageUploads } from "@/hook/mutations/use-pending-image-uploads";
import { useUniversitySection } from "@/hook/queries/use-university-management";
import { useStudyLanguageCatalog } from "@/hook/queries/use-study-languages";
import { admissionScopes, programStudyLevels } from "@/lib/university-schemas";
import {
  admissionScopeLabels,
  billingPeriodLabels,
  durationUnitLabels,
  programStudyLevelLabels,
  studyLevelLabel,
} from "@/lib/content-labels";
import type { StudyLanguage } from "@/lib/api-client/study-languages";
import { sectionPayload, sectionValues, type ManagementValues } from "@/lib/university-form";
import { ImageUpload } from "@/components/media/image-upload";
import { SearchableSelect, type SearchableSelectOption } from "@/components/ui/searchable-select";
import { ChevronDownIcon, CloseIcon, SearchIcon, Settings2Icon } from "@/components/ui/admin-icons";
import { StudyLanguagesModal } from "@/components/universities/study-languages-modal";
import {
  buttonClass,
  DirectorySelector,
  FormField,
  inputClass,
  panelClass,
  primaryButtonClass,
} from "./controls";

function ProgramSelector({
  universityId,
  value,
  selectedLabel,
  onChange,
}: {
  universityId: string;
  value: string;
  selectedLabel?: string;
  onChange: (value: string) => void;
}) {
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const list = useUniversitySection("programs", universityId, {
    page,
    limit: 50,
    search: search.trim() || undefined,
  });

  const options: SearchableSelectOption[] = (list.data?.items ?? []).map((item) => ({
    value: item.id,
    label: item.nameAr ?? item.academicMajor.nameAr,
    sublabel: `${studyLevelLabel(item.studyLevel)}${item.facultyNameAr ? ` · ${item.facultyNameAr}` : ""}`,
  }));

  if (value && !options.some((item) => item.value === value)) {
    options.unshift({
      value,
      label: selectedLabel ?? `${value} (مختار)`,
    });
  }

  const pagination = list.data?.pagination;

  return (
    <SearchableSelect
      label="البرنامج المستهدف"
      required
      value={value}
      onChange={onChange}
      options={options}
      placeholder="اختر البرنامج"
      clearLabel="إلغاء اختيار البرنامج"
      searchPlaceholder="ابحث باسم البرنامج..."
      searchValue={search}
      onSearchChange={(q) => {
        setSearch(q);
        setPage(1);
      }}
      isLoading={list.isFetching}
      isError={list.isError}
      onRetry={() => void list.refetch()}
      emptyMessage="لا توجد برامج مطابقة في هذه الجامعة."
      dropdownFooter={
        pagination && pagination.totalPages > 1 ? (
          <div className="flex justify-center">
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                disabled={pagination.page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="rounded border border-[var(--line)] bg-white px-2 py-0.5 font-medium text-[var(--navy)] disabled:opacity-40"
              >
                السابق
              </button>
              <span aria-current="page" className="inline-flex min-w-7 justify-center rounded border border-[var(--navy)] bg-[var(--navy)] px-2 py-0.5 font-bold text-white tabular-nums">
                {pagination.page}
              </span>
              <button
                type="button"
                disabled={pagination.page >= pagination.totalPages}
                onClick={() => setPage((p) => p + 1)}
                className="rounded border border-[var(--line)] bg-white px-2 py-0.5 font-medium text-[var(--navy)] disabled:opacity-40"
              >
                التالي
              </button>
            </div>
          </div>
        ) : null
      }
    />
  );
}

const selectClass = `${inputClass} appearance-none pr-3 pl-9`;
const currencyCodes = ["USD", "EUR", "JOD", "SAR", "AED", "TRY", "GBP"] as const;
const statusOptionLabels: Record<string, string> = { DRAFT: "مسودة", PUBLISHED: "منشور", ARCHIVED: "مؤرشف" };

function currencyOptions(saved?: string) {
  return [...new Set([...(saved ? [saved] : []), ...currencyCodes])];
}

function academicYearOptions(saved?: string) {
  const year = new Date().getFullYear();
  const start = new Date().getMonth() >= 6 ? year : year - 1;
  const values = Array.from({ length: 9 }, (_, index) => {
    const current = start - 3 + index;
    return `${current}/${current + 1}`;
  });
  if (saved && /^\d{4}\/\d{4}$/.test(saved) && !values.includes(saved)) values.push(saved);
  return values.sort((left, right) => right.localeCompare(left));
}

function StudyLanguageMultiSelect({
  value,
  options,
  onChange,
  disabled,
  error,
}: {
  value: string;
  options: StudyLanguage[];
  onChange: (next: string) => void;
  disabled?: boolean;
  error?: string;
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const listboxId = useId();
  const containerRef = useRef<HTMLDivElement>(null);
  const selectedCodes = value.split(",").filter(Boolean);
  const selected = selectedCodes.map((code) => options.find((option) => option.code === code) ?? { code, nameAr: code, isActive: false });
  const term = query.trim().toLocaleLowerCase("ar");
  const visible = options.filter((option) =>
    (option.isActive || selectedCodes.includes(option.code)) &&
    (!term || option.nameAr.toLocaleLowerCase("ar").includes(term) || option.code.toLocaleLowerCase().includes(term)),
  );

  function toggle(code: string) {
    const current = selectedCodes.includes(code)
      ? selectedCodes.filter((item) => item !== code)
      : [...selectedCodes, code];
    onChange(current.join(","));
  }

  useEffect(() => {
    if (!open) return;
    const closeOnOutsidePress = (event: MouseEvent) => {
      if (!containerRef.current?.contains(event.target as Node)) setOpen(false);
    };
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    window.addEventListener("mousedown", closeOnOutsidePress);
    window.addEventListener("keydown", closeOnEscape);
    return () => {
      window.removeEventListener("mousedown", closeOnOutsidePress);
      window.removeEventListener("keydown", closeOnEscape);
    };
  }, [open]);

  return (
    <div ref={containerRef} className="relative min-w-0">
      <label className="mb-1.5 block text-xs font-semibold text-[var(--navy)]">لغات الدراسة <span className="text-red-700">*</span></label>
      <div role="combobox" tabIndex={disabled ? -1 : 0} aria-controls={listboxId} aria-expanded={open} aria-haspopup="listbox" aria-disabled={disabled} onClick={() => !disabled && setOpen((current) => !current)} onKeyDown={(event) => { if (!disabled && (event.key === "Enter" || event.key === " ")) { event.preventDefault(); setOpen((current) => !current); } }} className={`flex min-h-10 w-full items-center justify-between gap-2 rounded-lg border bg-white px-3 py-2 text-right text-sm transition-colors ${disabled ? "cursor-not-allowed bg-slate-50 opacity-60" : "cursor-pointer"} ${error ? "border-red-500" : open ? "border-[var(--gold)] ring-2 ring-[var(--gold)]/20" : "border-[var(--line)] hover:border-[var(--line-strong)]"}`}>
        <span className="flex min-w-0 flex-1 flex-wrap gap-1.5">{selected.length ? selected.map((option) => <span key={option.code} className="inline-flex max-w-full items-center gap-1 rounded-md bg-[var(--gold-soft)] px-2 py-0.5 text-xs font-semibold text-[var(--navy)]"><span className="truncate">{option.nameAr}</span><button type="button" disabled={disabled} aria-label={`إزالة ${option.nameAr}`} onClick={(event) => { event.stopPropagation(); toggle(option.code); }} className="grid size-4 shrink-0 place-items-center rounded hover:bg-white"><CloseIcon className="size-3" /></button></span>) : <span className="text-[var(--muted)]">اختر لغة واحدة أو أكثر</span>}</span>
        <ChevronDownIcon className={`size-4 shrink-0 text-[var(--muted)] transition-transform ${open ? "rotate-180" : ""}`} />
      </div>
      {open ? <div className="absolute inset-x-0 z-30 mt-1.5 overflow-hidden rounded-xl border border-[var(--line)] bg-white shadow-[var(--shadow-dropdown)]"><div className="border-b border-[var(--line)] bg-[var(--surface-subtle)] p-2"><div className="relative"><SearchIcon className="pointer-events-none absolute right-2.5 top-1/2 size-4 -translate-y-1/2 text-[var(--muted)]" /><input autoFocus type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="ابحث باللغة..." className="h-9 w-full rounded-lg border border-[var(--line)] bg-white pr-8 pl-2.5 text-sm text-[var(--navy)] focus:border-[var(--gold)] focus:outline-none" /></div></div><ul id={listboxId} role="listbox" aria-multiselectable="true" className="max-h-52 overflow-y-auto p-1.5">{visible.map((option) => { const checked = selectedCodes.includes(option.code); return <li key={option.id}><button type="button" role="option" aria-selected={checked} disabled={!option.isActive && !checked} onClick={() => toggle(option.code)} className={`flex w-full items-center justify-between gap-3 rounded-lg px-3 py-2 text-right text-sm ${checked ? "bg-[var(--gold-soft)] text-[var(--navy)]" : "hover:bg-slate-50"} disabled:cursor-not-allowed disabled:opacity-55`}><span>{option.nameAr}</span>{checked ? <span className="text-xs font-bold text-[var(--gold-dark)]">مختارة</span> : !option.isActive ? <span className="text-xs text-amber-700">غير مفعّلة</span> : null}</button></li>; })}{!visible.length ? <li className="px-3 py-2 text-sm text-[var(--muted)]">لا توجد لغات مطابقة.</li> : null}</ul></div> : null}
      {error ? <p role="alert" className="mt-1 text-xs font-medium text-red-700">{error}</p> : null}
    </div>
  );
}

export function SectionEditor<K extends UniversitySection>({
  section,
  universityId,
  record,
  close,
  onDraftSave,
  validationMessage,
}: {
  section: K;
  universityId?: string;
  record?: SectionRecords[K];
  close: (outcome?: "saved" | "queued") => void;
  onDraftSave?: (draftId: string, values: ManagementValues, image: File | undefined, record: SectionRecords[K] | undefined) => void;
  validationMessage?: string;
}) {
  const [values, setValues] = useState(() => sectionValues(section, record));
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [message, setMessage] = useState("");
  const save = useUniversitySave(section, universityId ?? "00000000-0000-0000-0000-000000000000");
  const imageUploads = usePendingImageUploads("universities");
  const [pendingImage, setPendingImage] = useState<File>();
  const [languageManagerOpen, setLanguageManagerOpen] = useState(false);
  const studyLanguageCatalog = useStudyLanguageCatalog();
  const draftId = useRef(crypto.randomUUID());
  const generatedProgramNameRef = useRef<string | undefined>(undefined);
  const queueDraft = (next: ManagementValues, image = pendingImage) =>
    onDraftSave?.(draftId.current, next, image, record);
  const set = (name: string, value: string) => {
    if (name === "nameAr" && value !== generatedProgramNameRef.current) {
      generatedProgramNameRef.current = undefined;
    }
    const next = { ...values, [name]: value };
    setValues(next);
    queueDraft(next);
  };
  const setGalleryImage = (image?: File) => {
    setPendingImage(image);
    queueDraft(values, image);
  };
  const languageOptions = studyLanguageCatalog.data ?? [];

  const field = (
    name: string,
    label: string,
    type = "text",
    maxLength?: number,
    colSpan?: string,
  ) => (
    <div key={name} className={colSpan}>
      <FormField label={label}>
        <label className="sr-only" htmlFor={`phase2-${name}`}>
          {label}
        </label>
        {type === "textarea" ? (
          <textarea
            id={`phase2-${name}`}
            aria-invalid={Boolean(errors[name])}
            rows={5}
            className={inputClass}
            maxLength={maxLength}
            value={values[name] ?? ""}
            onChange={(e) => set(name, e.target.value)}
          />
        ) : (
          <input
            id={`phase2-${name}`}
            aria-invalid={Boolean(errors[name])}
            dir={
              type === "url" ||
              type === "number" ||
              type === "datetime-local" ||
              ["academicYear", "currency", "amount"].includes(name)
                ? "ltr"
                : undefined
            }
            type={type}
            maxLength={maxLength}
            min={type === "number" ? 1 : undefined}
            max={type === "number" ? 240 : undefined}
            className={inputClass}
            value={values[name] ?? ""}
            onChange={(e) => set(name, e.target.value)}
          />
        )}
        {errors[name] ? (
          <p role="alert" className="text-xs font-medium text-red-700">
            {errors[name]}
          </p>
        ) : null}
      </FormField>
    </div>
  );

  const select = (
    name: string,
    label: string,
    options: readonly { value: string; label: string }[],
    blank = false,
  ) => (
    <FormField key={name} label={label}>
      <div className="relative">
        <select
          aria-label={label}
          className={selectClass}
          value={values[name] ?? ""}
          onChange={(e) => set(name, e.target.value)}
        >
          {blank ? <option value="">بلا اختيار</option> : null}
          {options.map((opt) => (
            <option key={opt.value} value={opt.value}>
              {opt.label}
            </option>
          ))}
        </select>
        <ChevronDownIcon className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-[var(--muted)]" />
      </div>
      {errors[name] ? (
        <p role="alert" className="text-xs font-medium text-red-700">
          {errors[name]}
        </p>
      ) : null}
    </FormField>
  );

  const sectionHeading =
    section === "programs"
      ? record
        ? "تعديل التخصص والرسوم"
        : "إضافة تخصص للجامعة"
      : section === "admission-requirements"
        ? record
          ? "تعديل متطلب القبول"
          : "إضافة متطلب قبول جديد"
        : record
          ? "تعديل صورة المعرض"
          : "إضافة صورة إلى معرض الجامعة";

  async function saveEditor() {
    setErrors({});
    setMessage("");
    try {
      if (onDraftSave) {
        if (section === "gallery" && !pendingImage && !values.imageUrl?.trim()) {
          setErrors({ imageUrl: "اختر صورة للمعرض قبل إضافتها." });
          return;
        }
        if (section !== "gallery") sectionPayload(section, values, record);
        onDraftSave(draftId.current, values, pendingImage, record);
        close("queued");
        return;
      }
      let valuesForSave = values;
      if (section === "gallery" && pendingImage) {
        const uploaded = await imageUploads.uploadPending(
          values as Record<string, unknown>,
          { imageUrl: pendingImage },
          (_field, url) => {
            valuesForSave = { ...valuesForSave, imageUrl: url };
            setValues(valuesForSave);
            setPendingImage(undefined);
          },
        );
        valuesForSave = uploaded as typeof values;
      }
      const input = sectionPayload(section, valuesForSave, record) as Partial<SectionInputs[K]>;
      if (
        (input.status === "PUBLISHED" || input.status === "ARCHIVED") &&
        input.status !== record?.status &&
        !window.confirm("تأكيد تغيير الحالة التحريرية؟")
      )
        return;
      await save.mutateAsync({ input, id: record?.id });
      close("saved");
    } catch (error) {
      if (error instanceof PendingImageUploadError) return;
      if (error instanceof z.ZodError) {
        setErrors(
          Object.fromEntries(
            error.issues.map((issue) => [
              String(issue.path[0] ?? "form"),
              `تحقق من هذا الحقل: ${issue.path.join(".") || "النموذج"}.`,
            ]),
          ),
        );
        setMessage("راجع الحقول المطلوبة وصيغ القيم.");
      } else {
        const fields = getArabicApiFieldErrors(error);
        setErrors(
          Object.fromEntries(
            Object.entries(fields).map(([key, messages]) => [key, messages[0]]),
          ),
        );
        const normalized = normalizeApiError(error);
        if (normalized.kind !== "cancelled")
          setMessage(
            error instanceof Error && error.message.startsWith("النشر")
              ? error.message
              : arabicApiErrorMessage(error, {
                  notFoundMessage: "تعذّر العثور على السجل المطلوب. حدّث القائمة قبل إعادة الحفظ.",
                  messages: { statuses: { 409: "تعارض مع سجل موجود. راجع القيم؛ لم تُفقد التعديلات." } },
                  fallbackMessage: "تعذّر الحفظ؛ بيانات النموذج محفوظة. راجع الحقول والاتصال.",
                }) ?? "تعذّر الحفظ؛ بيانات النموذج محفوظة. راجع الحقول والاتصال.",
          );
      }
    }
  }

  return (
    <div className={onDraftSave ? "space-y-5" : panelClass}>
      {!onDraftSave ? <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--line)] pb-3">
        <h3 className="text-base font-bold text-[var(--navy)]">{sectionHeading}</h3>
        <button
          type="button"
          className={buttonClass}
          disabled={save.isPending}
          onClick={() => close()}
        >
          إغلاق
        </button>
      </div> : null}

      {message ? (
        <p role="alert" className="rounded-xl border border-red-200 bg-red-50 p-3 text-xs font-medium text-red-700">
          {message}
        </p>
      ) : null}

      {validationMessage ? (
        <p role="alert" className="rounded-xl border border-red-200 bg-red-50 p-3 text-xs font-medium text-red-700">
          {validationMessage}
        </p>
      ) : null}

      <fieldset disabled={save.isPending} className="space-y-5">
        {section === "programs" ? (
          <>
            <div className="space-y-4">
              <div className="border-b border-[var(--line)] pb-2">
                <h4 className="text-sm font-bold text-[var(--navy)]">
                  البيانات الأكاديمية ولغات التدريس
                </h4>
                {/* <p className="text-xs text-[var(--muted)]">
                  التخصص المرتبط والكلية والمستوى الدراسي والمدة المعتمدة.
                </p> */}
              </div>

              <div className="grid min-w-0 gap-4 md:grid-cols-2">
                <div className="min-w-0">
                  <DirectorySelector
                    kind="academic-majors"
                    value={values.academicMajorId ?? ""}
                    label="التخصص الأكاديمي *"
                    selectedLabel={
                      record && "academicMajor" in record ? record.academicMajor.nameAr : undefined
                    }
                    onChange={(value) => set("academicMajorId", value)}
                    onSelected={(major) => {
                      const majorName = major && "nameAr" in major ? major.nameAr : undefined;
                      const shouldGenerateName = !values.nameAr?.trim() || values.nameAr === generatedProgramNameRef.current;
                      const next = {
                        ...values,
                        academicMajorId: major?.id ?? "",
                        ...(shouldGenerateName && majorName ? { nameAr: majorName } : {}),
                      };
                      if (shouldGenerateName && majorName) generatedProgramNameRef.current = majorName;
                      setValues(next);
                      queueDraft(next);
                    }}
                  />
                  {errors.academicMajorId ? (
                    <p role="alert" className="mt-1 text-xs font-medium text-red-700">
                      {errors.academicMajorId}
                    </p>
                  ) : null}
                </div>

                {field("nameAr", "اسم البرنامج بالعربية *", "text", 300)}
                {field("facultyNameAr", "الكلية بالعربية", "text", 300)}
                {select(
                  "studyLevel",
                  "المستوى الدراسي *",
                  programStudyLevels.map((v) => ({ value: v, label: programStudyLevelLabels[v] })),
                )}
                <div>
                  <FormField label="مدة الدراسة">
                    <div className="flex" dir="ltr">
                      <input type="number" min={1} max={240} value={values.durationValue ?? ""} onChange={(event) => set("durationValue", event.target.value)} aria-label="قيمة مدة الدراسة" className="min-h-10 min-w-0 flex-1 rounded-l-lg border border-[var(--line)] bg-white px-3 py-2 text-sm text-[var(--navy)] focus:border-[var(--gold)] focus:outline-none" />
                      <select value={values.durationUnit ?? ""} onChange={(event) => set("durationUnit", event.target.value)} aria-label="وحدة مدة الدراسة" className="min-h-10 shrink-0 rounded-r-lg border border-l-0 border-[var(--line)] bg-[var(--surface-subtle)] px-2.5 text-sm text-[var(--navy)] focus:border-[var(--gold)] focus:outline-none">
                        <option value="">الوحدة</option>
                        {(["MONTHS", "YEARS"] as const).map((unit) => <option key={unit} value={unit}>{durationUnitLabels[unit]}</option>)}
                      </select>
                    </div>
                    {errors.durationValue || errors.durationUnit ? <p role="alert" className="mt-1 text-xs font-medium text-red-700">{errors.durationValue ?? errors.durationUnit}</p> : null}
                  </FormField>
                </div>

                <div className="md:col-span-2">
                  <div className="flex w-full max-w-xl flex-wrap items-end gap-2"><div className="min-w-0 flex-1"><StudyLanguageMultiSelect value={values.languages ?? ""} options={languageOptions} onChange={(next) => set("languages", next)} disabled={studyLanguageCatalog.isFetching} error={errors.languages} /></div><button type="button" onClick={() => setLanguageManagerOpen(true)} className="inline-flex h-10 items-center gap-1.5 rounded-lg border border-[var(--line)] bg-white px-3 text-xs font-semibold text-[var(--navy)] hover:bg-slate-50"><Settings2Icon className="size-3.5" />إدارة لغات الدراسة</button></div>
                  {studyLanguageCatalog.isError ? <p className="mt-1.5 text-[11px] text-red-700">تعذّر تحميل كتالوج اللغات. تبقى اللغات المحفوظة قابلة للعرض حتى إعادة المحاولة.</p> : null}
                </div>
              </div>
            </div>

            <div className="grid gap-4 border-t border-[var(--line)] pt-4 sm:grid-cols-2">
              <div>
                <FormField label="الرسوم الدراسية">
                  <div className="flex" dir="ltr">
                    <input type="text" inputMode="decimal" value={values.amount ?? ""} onChange={(event) => set("amount", event.target.value)} aria-label="مبلغ الرسوم الدراسية" className="min-h-10 min-w-0 flex-1 rounded-l-lg border border-[var(--line)] bg-white px-3 py-2 text-sm text-[var(--navy)] focus:border-[var(--gold)] focus:outline-none" />
                    <select dir="ltr" value={values.currency ?? "USD"} onChange={(event) => set("currency", event.target.value)} aria-label="عملة الرسوم الدراسية" className="min-h-10 w-20 shrink-0 rounded-r-lg border border-l-0 border-[var(--line)] bg-[var(--surface-subtle)] px-2 text-center text-sm text-[var(--navy)] focus:border-[var(--gold)] focus:outline-none">
                      {currencyOptions(values.currency).map((currency) => <option key={currency} value={currency}>{currency}</option>)}
                    </select>
                  </div>
                  {errors.amount || errors.currency ? <p role="alert" className="mt-1 text-xs font-medium text-red-700">{errors.amount ?? errors.currency}</p> : null}
                </FormField>
              </div>
              {select(
                "billingPeriod",
                "دورية الرسوم",
                (["YEAR", "SEMESTER", "FULL_PROGRAM"] as const).map((v) => ({
                  value: v,
                  label: billingPeriodLabels[v],
                })),
              )}
              <FormField label="السنة الأكاديمية"><div className="relative"><select value={values.academicYear ?? ""} onChange={(event) => set("academicYear", event.target.value)} aria-label="السنة الأكاديمية" className={selectClass}><option value="">اختر السنة الأكاديمية</option>{academicYearOptions(values.academicYear).map((academicYear) => <option key={academicYear} value={academicYear}>{academicYear}</option>)}</select><ChevronDownIcon className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-[var(--muted)]" /></div>{errors.academicYear ? <p role="alert" className="mt-1 text-xs font-medium text-red-700">{errors.academicYear}</p> : null}</FormField>
              {errors.tuition ? <p role="alert" className="text-xs font-medium text-red-700 sm:col-span-2">{errors.tuition}</p> : null}
            </div>
          </>
        ) : null}

        {section === "admission-requirements" ? (
          <div className="grid min-w-0 gap-4 md:grid-cols-2">
            {record ? (
              <div className="rounded-xl border border-[var(--line)] bg-[var(--surface-subtle)] px-3.5 py-2.5 text-xs text-[var(--navy)] md:col-span-2">
                <span className="font-semibold">النطاق والهدف ثابتان: </span>
                <span>{"scope" in record ? admissionScopeLabels[record.scope] : ""}</span>
                <span aria-hidden="true"> · </span>
                <span>
                  {"studyLevel" in record && typeof record.studyLevel === "string"
                    ? studyLevelLabel(record.studyLevel)
                    : "program" in record && record.program?.nameAr
                      ? record.program.nameAr
                      : "programId" in record && record.programId
                        ? record.programId
                        : "على مستوى الجامعة"}
                </span>
              </div>
            ) : (
              <>
                {select(
                  "scope",
                  "نطاق المتطلبات *",
                  admissionScopes.map((v) => ({ value: v, label: admissionScopeLabels[v] })),
                )}
                {values.scope === "STUDY_LEVEL" ? (
                  select(
                    "studyLevel",
                    "المستوى المستهدف *",
                    programStudyLevels.map((v) => ({
                      value: v,
                      label: programStudyLevelLabels[v],
                    })),
                    true,
                  )
                ) : values.scope === "PROGRAM" ? (
                  <div className="min-w-0">
                    <ProgramSelector
                      universityId={universityId ?? ""}
                      value={values.programId ?? ""}
                      onChange={(value) => set("programId", value)}
                    />
                    {errors.programId ? (
                      <p role="alert" className="mt-1 text-xs font-medium text-red-700">
                        {errors.programId}
                      </p>
                    ) : null}
                  </div>
                ) : null}
              </>
            )}

            {field("contentAr", "متطلبات القبول بالعربية *", "textarea", 20000, "md:col-span-2")}
          </div>
        ) : null}

        <div className="space-y-4">
          <div className="border-b border-[var(--line)] pb-2">
            <h4 className="text-sm font-bold text-[var(--navy)]">{section === "gallery" ? "بيانات الصورة" : "التوثيق"}</h4>
          </div>

          <div className="grid min-w-0 gap-4 md:grid-cols-2">
            {section !== "gallery" ? (
              <>
                {field("officialSourceUrl", "رابط المصدر الرسمي *", "url", 2048)}
                {field("verifiedAt", "تاريخ التحقق *", "datetime-local")}
              </>
            ) : (
              <>
                <div className="min-w-0">
                  <ImageUpload
                    key={pendingImage ? `imageUrl-pending-${pendingImage.name}-${pendingImage.lastModified}-${pendingImage.size}` : `imageUrl-stored-${values.imageUrl ?? ""}`}
                    label="صورة المعرض"
                    compact
                    file={pendingImage}
                    existingUrl={values.imageUrl}
                    onFileChange={setGalleryImage}
                    disabled={save.isPending || Boolean(imageUploads.uploadingField)}
                    uploading={imageUploads.uploadingField === "imageUrl"}
                    progress={imageUploads.progressByField.imageUrl}
                    error={imageUploads.errorsByField.imageUrl}
                  />
                </div>
                {field("altAr", "النص البديل بالعربية", "text", 500)}
              </>
            )}

            {!onDraftSave ? select(
              "status",
              "الحالة التحريرية",
              (["DRAFT", "PUBLISHED", "ARCHIVED"] as const).map((v) => ({
                value: v,
                label: statusOptionLabels[v],
              })),
            ) : null}
          </div>
        </div>
      </fieldset>

      {!onDraftSave ? <div className="flex flex-wrap gap-2 border-t border-[var(--line)] pt-4">
        <button type="button" onClick={() => void saveEditor()} className={primaryButtonClass} disabled={save.isPending || Boolean(imageUploads.uploadingField)}>
          {save.isPending || imageUploads.uploadingField ? "جارٍ الحفظ…" : "حفظ السجل"}
        </button>
        <button
          type="button"
          className={buttonClass}
          disabled={save.isPending}
          onClick={() => close()}
        >
          إلغاء
        </button>
      </div> : null}
      <StudyLanguagesModal open={languageManagerOpen} onClose={() => setLanguageManagerOpen(false)} />
    </div>
  );
}
