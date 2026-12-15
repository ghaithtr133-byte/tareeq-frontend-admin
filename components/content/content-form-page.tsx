"use client";

import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import { useForm, useWatch } from "react-hook-form";

import type {
  AdminContentResource,
  Article,
  ArticleInput,
  ContentRecord,
  HardDeletableContentResource,
  University,
} from "@/lib/api-client/content";
import {
  applyAcceptedContentSuggestion,
  articleAiGenerationAction,
  articleAiSuggestionError,
  articleOptimizationInput,
  sameArticleOptimizationInput,
  type ArticleContentSuggestion,
  type ArticleContentSuggestionField,
  type ArticleOptimizationInput,
} from "@/lib/article-ai-suggestions";
import { getApiErrorCode, getArabicApiFieldErrors, normalizeApiError } from "@/lib/api-client/error";
import {
  ArticleContentSuggestionPreview,
} from "@/components/content/article-ai-suggestions";
import { ContentHardDeleteDialog } from "@/components/content/content-hard-delete-dialog";
import { ArticleScholarships } from "@/components/content/article-scholarships";
import { DetailCollectionManager } from "@/components/content/detail-collection-manager";
import { ScholarshipOptionsModal } from "@/components/content/scholarship-options-modal";
import { useScholarshipOptionCatalog } from "@/hook/queries/use-scholarship-option-queries";
import type { ScholarshipOptionKind } from "@/lib/api-client/scholarship-options";
import { DirectorySelector } from "@/components/universities/controls";
import { ContentImageCard } from "@/components/content/content-image-card";
import { SearchableSelect } from "@/components/ui/searchable-select";
import { SwitchToggle } from "@/components/ui/switch-toggle";
import { DialogBackdrop } from "@/components/ui/dialog-backdrop";
import { ErrorState, LoadingState } from "@/components/dashboard/states";
import {
  ChevronDownIcon,
  ChevronRightIcon,
  Settings2Icon,
  SpinnerIcon,
} from "@/components/ui/admin-icons";
import { useCreateContent, useUpdateContent } from "@/hook/mutations/use-content-mutations";
import { PendingImageUploadError, usePendingImageUploads, type PendingImageFiles } from "@/hook/mutations/use-pending-image-uploads";
import { useArticleContentSuggestions, useArticleSeoSuggestions } from "@/hook/mutations/use-article-ai-suggestions";
import { useContentDetail, useContentSelector } from "@/hook/queries/use-content-queries";
import { contentDefinitions, type ContentFieldDefinition } from "@/lib/content-config";
import {
  applyUniversitySeoDefaults,
  imagePublicationError,
  initialContentValues,
  toContentPatch,
  toContentPayload,
  withDeterministicArticleSeo,
  type ContentFormValues,
  validateContentValues,
} from "@/lib/content-form";
import { articleSlugConflictFallback, articleSlugFallback } from "@/lib/article-slug";
import { StaleContentSessionError } from "@/lib/content-session";
import { contentErrorFieldName, contentSaveErrorMessage } from "@/lib/content-save-feedback";
import { focusFirstInvalidField } from "@/lib/form-error-navigation";
import { UniversityRelatedSaveError, UniversityRelatedValidationError, type UniversityRelatedSaveCoordinator } from "@/lib/university-unified-save";
import { useAdminAccess } from "@/providers/admin-access-provider";

const inputClass =
  "mt-1.5 min-h-10 w-full rounded-lg border border-[var(--line)] bg-white px-3 py-2 text-sm text-[var(--navy)] placeholder:text-[var(--muted)]/75 hover:border-[var(--line-strong)] focus:border-[var(--gold)] focus:outline-none aria-[invalid=true]:border-red-600 aria-[invalid=true]:focus:border-red-600";

function SaveErrorMessage({ message }: { message?: string }) {
  if (!message) return null;
  return (
    <p role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-900">
      {message}
    </p>
  );
}

/** Loaded only for Article forms because it relies on browser editing APIs. */
const ArticleRichTextEditor = dynamic(
  () => import("@/components/content/article-block-editor").then((module) => module.ArticleRichTextEditor),
  {
    ssr: false,
    loading: () => <div className="min-h-64 animate-pulse rounded-xl border border-[var(--line)] bg-slate-100" aria-label="جارٍ تحميل محرر المقال" />,
  },
);

const createSubmitLabels: Record<AdminContentResource, string> = {
  countries: "إضافة الدولة",
  universities: "إضافة الجامعة",
  scholarships: "إضافة المنحة",
  services: "إضافة الخدمة",
  articles: "إنشاء المقال",
};

type ArticleContentSuggestionState = {
  articleId: string;
  original: Pick<ArticleContentSuggestion, "titleAr" | "summaryAr" | "bodyAr">;
  suggestion: ArticleContentSuggestion;
  decisions: Partial<Record<ArticleContentSuggestionField, "accepted" | "rejected">>;
};

type PendingArticleSave = { values: ContentFormValues };
type ArticleSaveConflict = { values: ContentFormValues; code: "PUBLISHED_SLUG_IMMUTABLE" | "CONTENT_UPDATE_CONFLICT" };

function articleAiErrorDetail(error: ReturnType<typeof articleAiSuggestionError>) {
  if (!error) return null;
  if (error.resetAt) return `يتجدد الحد في ${error.resetAt}.`;
  if (error.retryAfterSeconds !== undefined) return `يمكن إعادة المحاولة بعد ${error.retryAfterSeconds} ثانية.`;
  return null;
}

type FormSectionGroup = {
  id: string;
  title: string;
  description?: string;
  fieldNames: string[];
  mediaBlocks?: ("primary" | "country-overview" | "university-logo")[];
  extraSlot?: "article-scholarships" | "article-body" | "article-ai";
};

const RESOURCE_SECTIONS: Record<AdminContentResource, FormSectionGroup[]> = {
  countries: [
    {
      id: "identity",
      title: "البيانات الأساسية والهوية",
      description: "الاسم العربي والإنجليزي والمعرّف النصي لصفحة الدولة.",
      fieldNames: ["nameAr", "nameEn", "slug"],
    },
    {
      id: "content",
      title: "المحتوى التعريفي",
      description: "المقدمة والتفاصيل العامة المعروضة في صفحة الوجهة الدراسية.",
      fieldNames: ["introductionAr", "detailsAr"],
    },
    {
      id: "study-summary",
      title: "ملخص دليل الدراسة",
      description: "ملخصات سريعة للغة الدراسة والرسوم والقبول والمواعيد.",
      fieldNames: [
        "studyLanguageAr",
        "tuitionSummaryAr",
        "admissionSummaryAr",
        "applicationDatesSummaryAr",
      ],
    },
    {
      id: "media",
      title: "الصور والوسائط",
      description: "الصورة الرئيسية أو العلم وصورة النظرة العامة مع النص البديل.",
      fieldNames: [],
      mediaBlocks: ["primary", "country-overview"],
    },
    {
      id: "publishing",
      title: "النشر",
      fieldNames: ["status", "featured"],
    },
  ],
  universities: [
    {
      id: "identity",
      title: "المعلومات الأساسية",
      // description: "الاسم الرسمي ونوع الجامعة وموقعها الجغرافي.",
      fieldNames: ["nameAr", "officialName", "universityType", "countryId", "cityId", "cityAr", "summaryAr", "officialWebsite"],
    },
    {
      id: "media",
      title: "الشعار وصورة الغلاف",
      // description: "رفع ومعاينة شعار الجامعة وصورة الحرم الجامعي.",
      fieldNames: [],
      mediaBlocks: ["university-logo", "primary"],
    },
    {
      id: "overview",
      title: "محتوى صفحة الجامعة",
      // description: "المحتوى التعريفي والموقع الرسمي المعتمد.",
      fieldNames: ["overviewAr"],
    },
    {
      id: "publishing",
      title: "حالة النشر",
      fieldNames: ["status", "featured"],
    },
  ],
  scholarships: [
    {
      id: "identity",
      title: "العنوان والتعريف",
      fieldNames: ["titleAr", "titleEn", "slug"],
    },
    {
      id: "academic",
      title: "الدولة والجامعة والتصنيف الأكاديمي",
      description: "تحديد الجهة المانحة والمستوى الدراسي ونوع التمويل.",
      fieldNames: ["countryId", "universityId", "studyLevel", "fundingType"],
    },
    {
      id: "application",
      title: "حالة التقديم والمواعيد",
      fieldNames: ["applicationStatus", "verifiedDeadline", "officialSourceUrl"],
    },
    {
      id: "details",
      title: "الوصف والمتطلبات",
      fieldNames: ["descriptionAr", "requirementsAr"],
    },
    {
      id: "media",
      title: "الصورة التعريفية",
      fieldNames: [],
      mediaBlocks: ["primary"],
    },
    {
      id: "publishing",
      title: "النشر",
      fieldNames: ["status", "featured"],
    },
  ],
  services: [
    {
      id: "identity",
      title: "البيانات الأساسية للخدمة",
      fieldNames: ["titleAr", "titleEn", "slug"],
    },
    {
      id: "content",
      title: "الملخص والوصف التفصيلي",
      fieldNames: ["summaryAr", "descriptionAr"],
    },
    {
      id: "media",
      title: "الصورة التعريفية",
      fieldNames: [],
      mediaBlocks: ["primary"],
    },
    {
      id: "publishing",
      title: "النشر وتحسين محركات البحث (SEO)",
      fieldNames: ["status", "featured", "seoTitleAr", "seoDescriptionAr"],
    },
  ],
  articles: [
    {
      id: "identity",
      title: "المعلومات الأساسية",
      fieldNames: ["titleAr", "summaryAr"],
    },
    {
      id: "body",
      title: "محتوى المقال",
      fieldNames: [],
      extraSlot: "article-body",
    },
    {
      id: "ai-optimization",
      title: "تحسين المقال بالذكاء الاصطناعي",
      description: "يحسّن الزر الاختياري القيم الحالية محليًا. تُنشأ بيانات SEO تلقائيًا عند الحفظ فقط.",
      fieldNames: [],
      extraSlot: "article-ai",
    },
    {
      id: "media",
      title: "صورة المقال",
      fieldNames: [],
      mediaBlocks: ["primary"],
    },
    {
      id: "relationships",
      title: "المحتوى المرتبط",
      description: "المنح المختارة يدويًا لها الأولوية، وتُستخدم دولة المقال لاقتراح المنح تلقائيًا.",
      fieldNames: ["countryId"],
      extraSlot: "article-scholarships",
    },
    {
      id: "publishing",
      title: "حالة النشر",
      fieldNames: ["status", "featured"],
    },
  ],
};

function fieldDirection(field: ContentFieldDefinition): "rtl" | "ltr" {
  if (field.kind === "url" || field.kind === "number" || field.kind === "datetime-local")
    return "ltr";
  if (field.name === "slug" || field.name.endsWith("En") || field.name === "officialName")
    return "ltr";
  return "rtl";
}

function isFullWidthField(field: ContentFieldDefinition): boolean {
  return (
    field.kind === "textarea" ||
    field.kind === "checkbox" ||
    field.name === "officialSourceUrl" ||
    field.name === "officialWebsite"
  );
}

function universitySlugFallback(officialName: unknown): string {
  return String(officialName ?? "")
    .toLocaleLowerCase("en")
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 120);
}

export function ContentFormPage({
  resource,
  id,
  universityRelatedSections,
  universityRelatedSave,
}: {
  resource: AdminContentResource;
  id?: string;
  universityRelatedSections?: ReactNode;
  universityRelatedSave?: UniversityRelatedSaveCoordinator;
}) {
  const router = useRouter();
  const access = useAdminAccess();
  const definition = contentDefinitions[resource];
  const detail = useContentDetail(resource, id);

  const relationships = useMemo(
    () => ({
      countries: definition.fields.some((field) => field.kind === "country"),
      universities: resource !== "articles" && definition.fields.some((field) => field.kind === "university"),
      scholarships: definition.fields.some((field) => field.kind === "scholarship"),
    }),
    [definition.fields, resource],
  );

  const countrySelector = useContentSelector("countries", "newest", {
    available: relationships.countries,
  });
  const universitySelector = useContentSelector("universities", "name", {
    available: relationships.universities,
  });
  const create = useCreateContent(resource);
  const update = useUpdateContent(resource);
  const imageUploads = usePendingImageUploads(resource);
  const contentSuggestions = useArticleContentSuggestions();
  const seoSuggestions = useArticleSeoSuggestions();

  const studyLevelCatalog = useScholarshipOptionCatalog("studyLevel");
  const fundingTypeCatalog = useScholarshipOptionCatalog("fundingType");
  const [optionsModalKind, setOptionsModalKind] = useState<ScholarshipOptionKind | null>(
    null,
  );
  const [manualArticleSlug, setManualArticleSlug] = useState(false);
  const [hardDeleteOpen, setHardDeleteOpen] = useState(false);

  const [submitError, setSubmitError] = useState<string>();
  const [pendingImages, setPendingImages] = useState<PendingImageFiles>({});
  const [clearedImageFields, setClearedImageFields] = useState<Set<string>>(() => new Set());
  const [relationshipChecks, setRelationshipChecks] = useState(0);
  const [contentSuggestion, setContentSuggestion] = useState<ArticleContentSuggestionState>();
  const [articleAiError, setArticleAiError] = useState<ReturnType<typeof articleAiSuggestionError>>();
  const [articleAiBusy, setArticleAiBusy] = useState(false);
  const [pendingArticleSave, setPendingArticleSave] = useState<PendingArticleSave>();
  const [seoFailure, setSeoFailure] = useState<ReturnType<typeof articleAiSuggestionError>>();
  const [saveConflict, setSaveConflict] = useState<ArticleSaveConflict>();
  const [createdRecord, setCreatedRecord] = useState<ContentRecord>();
  const submissionRef = useRef(false);
  const articleAiRequestRef = useRef<"content" | "seo" | undefined>(undefined);
  const articleAiAbortRef = useRef<AbortController | undefined>(undefined);
  const currentContentSuggestion = contentSuggestion?.articleId === (id ?? "new") ? contentSuggestion : undefined;
  const currentArticleAiError = articleAiError;
  const currentArticleAiBusy = articleAiBusy;

  const form = useForm<ContentFormValues>({
    defaultValues: initialContentValues(resource),
    shouldUnregister: false,
  });

  const { register, handleSubmit, reset, setError, setValue, clearErrors, formState } = form;
  const imageField = resource === "articles" ? "coverImageUrl" : "imageUrl";
  const imageAltField = resource === "articles" ? "coverImageAltAr" : "imageAltAr";

  const watchedImage = useWatch({ control: form.control, name: imageField });
  const watchedImageAlt = useWatch({ control: form.control, name: imageAltField });
  const watchedOverviewImage = useWatch({
    control: form.control,
    name: "overviewImageUrl",
  });
  const watchedLogoImage = useWatch({ control: form.control, name: "logoUrl" });
  const watchedFeatured = useWatch({ control: form.control, name: "featured" });
  const watchedStudyLevel = useWatch({ control: form.control, name: "studyLevel" });
  const watchedFundingType = useWatch({ control: form.control, name: "fundingType" });
  const selectedCountryId = useWatch({ control: form.control, name: "countryId" });
  const selectedCityId = useWatch({ control: form.control, name: "cityId" });
  const selectedUniversityId = useWatch({ control: form.control, name: "universityId" });
  const selectedScholarshipIds = useWatch({
    control: form.control,
    name: "scholarshipIds",
  });

  const relationshipValue = (value: unknown) =>
    typeof value === "string" ? value : undefined;

  useEffect(() => () => {
    articleAiAbortRef.current?.abort();
    articleAiAbortRef.current = undefined;
    articleAiRequestRef.current = undefined;
  }, [id, resource]);

  async function generateArticleSuggestion() {
    if (resource !== "articles" || articleAiRequestRef.current) return;
    let input: ArticleOptimizationInput;
    try {
      input = articleOptimizationInput(form.getValues());
    } catch {
      setArticleAiError({ message: "أكمل عنوان المقال وملخصه ومحتواه العربي قبل طلب التحسين." });
      return;
    }
    const controller = new AbortController();
    articleAiRequestRef.current = "content";
    articleAiAbortRef.current = controller;
    setArticleAiBusy(true);
    setArticleAiError(undefined);
    try {
      const suggestion = await contentSuggestions.generate(input, { signal: controller.signal });
      if (!controller.signal.aborted && sameArticleOptimizationInput(input, articleOptimizationInput(form.getValues()))) {
        setContentSuggestion({ articleId: id ?? "new", original: input, suggestion, decisions: {} });
      }
    } catch (error) {
      if (!controller.signal.aborted && !(error instanceof StaleContentSessionError)) {
        setArticleAiError(articleAiSuggestionError(error));
      }
    } finally {
      if (articleAiAbortRef.current === controller) articleAiAbortRef.current = undefined;
      if (articleAiRequestRef.current === "content") articleAiRequestRef.current = undefined;
      setArticleAiBusy(false);
    }
  }

  function requestArticleSuggestion() {
    if (resource !== "articles" || articleAiGenerationAction(currentArticleAiBusy || Boolean(articleAiRequestRef.current)) === "unavailable") return;
    void generateArticleSuggestion();
  }

  function acceptContentSuggestion(fields: readonly ArticleContentSuggestionField[]) {
    if (!contentSuggestion) return;
    const next = applyAcceptedContentSuggestion(form.getValues(), contentSuggestion.suggestion, fields);
    for (const field of fields) {
      setValue(field, next[field], { shouldDirty: true, shouldValidate: true });
      clearErrors(field);
    }
    setContentSuggestion((current) => current ? {
      ...current,
      decisions: { ...current.decisions, ...Object.fromEntries(fields.map((field) => [field, "accepted" as const])) },
    } : current);
  }

  function rejectContentSuggestion(field: ArticleContentSuggestionField) {
    setContentSuggestion((current) => current ? {
      ...current,
      decisions: { ...current.decisions, [field]: "rejected" },
    } : current);
  }

  async function countryChanged(countryId: string) {
    if (resource === "universities") {
      if (countryId !== selectedCountryId) {
        setValue("cityId", "", { shouldDirty: true });
      }
      return;
    }
    if (resource !== "scholarships" || !countryId) return;
    const universityId = relationshipValue(form.getValues("universityId"));
    if (!universityId) return;
    setRelationshipChecks((count) => count + 1);
    try {
      const result =
        universitySelector.isError || !universitySelector.data
          ? await universitySelector.refetch()
          : universitySelector;
      if (
        form.getValues("countryId") !== countryId ||
        form.getValues("universityId") !== universityId
      )
        return;
      if (result.isError || !result.data) {
        setError("universityId", {
          message:
            "تعذّر التحقق من ارتباط الجامعة. أعد تحميل الخيارات أو اختر بلا ارتباط.",
        });
        return;
      }
      const university = result.data.pages
        .flatMap((page) => page.items)
        .find((item) => item.id === universityId);
      if (!university || university.countryId !== countryId) {
        setValue("universityId", "", { shouldDirty: true });
      }
    } finally {
      setRelationshipChecks((count) => count - 1);
    }
  }

  useEffect(() => {
    if (detail.data) {
      reset(initialContentValues(resource, detail.data as ContentRecord));
    }
  }, [detail.data, reset, resource]);

  useEffect(() => {
    if (
      pendingImages[imageField] ||
      String(watchedImage ?? "").trim() ||
      String(watchedImageAlt ?? "").trim()
    ) {
      clearErrors("imagePublication");
    }
  }, [clearErrors, imageField, pendingImages, watchedImage, watchedImageAlt]);

  useEffect(() => {
    function warn(event: BeforeUnloadEvent) {
      if (formState.isDirty) event.preventDefault();
    }
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [formState.isDirty]);

  async function submit(values: ContentFormValues, options?: { seoMode?: "deterministic" }) {
    setSubmitError(undefined);
    if (!id && resource === "universities" && !String(values.slug ?? "").trim()) {
      const generated = universitySlugFallback(values.officialName);
      if (generated.length >= 2) {
        values.slug = generated;
        setValue("slug", generated, { shouldDirty: true });
      }
    }
    if (!id && resource === "articles" && !String(values.slug ?? "").trim()) {
      const generated = articleSlugFallback(values.titleAr, values.titleEn);
      if (generated.length >= 2) {
        values.slug = generated;
        setValue("slug", generated, { shouldDirty: true });
      } else {
        setManualArticleSlug(true);
        setError("slug", {
          type: "validate",
          message: "تعذّر إنشاء معرّف نصي تلقائيًا؛ أدخله يدويًا.",
        });
        window.requestAnimationFrame(() => {
          document.getElementById("articles-slug")?.focus();
        });
        return;
      }
    }
    if (resource === "universities") {
      Object.assign(
        values,
        applyUniversitySeoDefaults(values, detail.data as University | undefined),
      );
    }
    const validation = validateContentValues(resource, values, {
      publicationBaselineStatus: (detail.data as ContentRecord | undefined)?.status,
      pendingImageFields: new Set(
        Object.entries(pendingImages)
          .filter(([, file]) => Boolean(file))
          .map(([field]) => field),
      ),
    });
    if (Object.keys(validation).length) {
      for (const [name, message] of Object.entries(validation)) {
        setError(name, { type: "validate", message });
      }
      focusFirstInvalidField(
        Object.keys(validation).map((field) =>
          field === "imagePublication"
            ? `${resource}-${imageField}-upload`
            : `${resource}-${contentErrorFieldName(field)}`,
        ),
      );
      return;
    }
    const baseline = detail.data
      ? initialContentValues(resource, detail.data as ContentRecord)
      : undefined;
    const relationshipsChanged =
      !baseline ||
      values.countryId !== baseline.countryId ||
      values.universityId !== baseline.universityId;
    if (
      resource === "scholarships" &&
      relationshipsChanged &&
      values.countryId &&
      values.universityId
    ) {
      const university = universitySelector.items.find(
        (item) => item.id === values.universityId,
      );
      if (
        relationshipChecks ||
        universitySelector.isError ||
        !university ||
        university.countryId !== values.countryId
      ) {
        setError("universityId", {
          message: "تحقق من جامعة تابعة للدولة المختارة؛ لم تُرسل العلاقات غير المتوافقة.",
        });
        return;
      }
    }
    const oldStatus = (detail.data as ContentRecord | undefined)?.status;
    const newStatus = values.status;
    if (
      oldStatus !== newStatus &&
      (newStatus === "PUBLISHED" || newStatus === "ARCHIVED") &&
      !window.confirm("هل تريد تأكيد تغيير الحالة التحريرية؟")
    ) {
      return;
    }
    if (submissionRef.current || create.isPending || update.isPending) return;
    submissionRef.current = true;
    try {
      if (resource === "universities" && universityRelatedSave?.hasPendingChanges) {
        universityRelatedSave.validate(values.status as "DRAFT" | "PUBLISHED" | "ARCHIVED");
      }
      let valuesForPersistence = values;
      if (resource === "articles") {
        const optimizationInput = articleOptimizationInput(values);
        const persistedInput = detail.data
          ? articleOptimizationInput(initialContentValues("articles", detail.data as Article))
          : undefined;
        const needsSeo = !persistedInput || !sameArticleOptimizationInput(optimizationInput, persistedInput);
        if (needsSeo && options?.seoMode !== "deterministic") {
          articleAiRequestRef.current = "seo";
          setArticleAiBusy(true);
          try {
            const seo = await seoSuggestions.generate(optimizationInput, { includeSlug: !id });
            // A suggestion is valid only for the exact content snapshot that will be persisted.
            if (!sameArticleOptimizationInput(optimizationInput, articleOptimizationInput(form.getValues()))) {
              setSubmitError("تغيّر محتوى المقال أثناء توليد SEO. راجع التعديلات ثم اضغط حفظ مرة أخرى.");
              return;
            }
            valuesForPersistence = {
              ...values,
              ...(!id && seo.slug ? { slug: seo.slug } : {}),
              seoTitleAr: seo.seoTitleAr,
              seoDescriptionAr: seo.seoDescriptionAr,
            };
          } catch (error) {
            if (error instanceof StaleContentSessionError) return;
            setPendingArticleSave({ values: { ...values } });
            setSeoFailure(articleAiSuggestionError(error) ?? { message: "فشل توليد SEO باستخدام Gemini. لم يُحفظ المقال." });
            return;
          } finally {
            if (articleAiRequestRef.current === "seo") articleAiRequestRef.current = undefined;
            setArticleAiBusy(false);
          }
        }
      }
      valuesForPersistence = await imageUploads.uploadPending(
        valuesForPersistence,
        pendingImages,
        (field, url) => {
          setValue(field, url, { shouldDirty: true, shouldValidate: true });
          setPendingImages((current) => ({ ...current, [field]: undefined }));
          setClearedImageFields((current) => {
            const next = new Set(current);
            next.delete(field);
            return next;
          });
        },
      );
      const persistedRecord = (detail.data as ContentRecord | undefined) ?? createdRecord;
      const persistedId = id ?? createdRecord?.id;
      if (
        resource === "universities" &&
        persistedId &&
        universityRelatedSave?.hasPendingChanges &&
        !formState.isDirty &&
        !Object.values(pendingImages).some(Boolean)
      ) {
          await universityRelatedSave.save(persistedId, valuesForPersistence.status as "DRAFT" | "PUBLISHED" | "ARCHIVED");
        router.replace(`/admin/${resource}`);
        return;
      }
      const contentPayload =
        persistedId && persistedRecord
          ? toContentPatch(resource, valuesForPersistence, persistedRecord, {
              statusChanged: Boolean(formState.dirtyFields.status),
              clearedFields: clearedImageFields,
            })
          : toContentPayload(resource, valuesForPersistence);
      const payload =
        resource === "articles" && options?.seoMode === "deterministic"
          ? withDeterministicArticleSeo(contentPayload as ArticleInput)
          : contentPayload;
      let savedRecord: ContentRecord | undefined = persistedRecord;
      if (persistedId) {
        if (!createdRecord || formState.isDirty) {
          savedRecord = await update.mutateAsync({ id: persistedId, input: payload }) as ContentRecord;
        }
      } else {
        try {
          savedRecord = await create.mutateAsync(payload) as ContentRecord;
        } catch (error) {
          if (resource !== "articles" || getApiErrorCode(error) !== "SLUG_CONFLICT") throw error;
          const articlePayload = payload as ArticleInput;
          const slug = articleSlugConflictFallback(articlePayload.slug, values.titleAr, values.titleEn);
          if (slug.length < 2) throw error;
          savedRecord = await create.mutateAsync({ ...articlePayload, slug }) as ContentRecord;
        }
        if (savedRecord) {
          setCreatedRecord(savedRecord);
          reset(initialContentValues(resource, savedRecord));
        }
      }
      if (resource === "universities" && universityRelatedSave?.hasPendingChanges) {
        const relatedUniversityId = persistedId ?? savedRecord?.id;
        if (!relatedUniversityId) throw new UniversityRelatedSaveError("university-programs");
        if (savedRecord) reset(initialContentValues(resource, savedRecord));
        await universityRelatedSave.save(relatedUniversityId, valuesForPersistence.status as "DRAFT" | "PUBLISHED" | "ARCHIVED");
      }
      router.replace(`/admin/${resource}`);
    } catch (error) {
      if (error instanceof PendingImageUploadError) return;
      if (error instanceof StaleContentSessionError) return;
      if (error instanceof UniversityRelatedValidationError) {
        setSubmitError(undefined);
        focusFirstInvalidField([error.fieldId ?? error.sectionId]);
        return;
      }
      if (error instanceof UniversityRelatedSaveError) {
        setSubmitError(error.fieldId ? undefined : "تم حفظ الجامعة، لكن تعذّر حفظ أحد الأقسام المرتبطة. لم تُفقد التغييرات المتبقية.");
        focusFirstInvalidField([error.fieldId ?? error.sectionId]);
        return;
      }
      const publicationRequirementsNotMet = getApiErrorCode(error) === "PUBLICATION_REQUIREMENTS_NOT_MET";
      const fieldErrors = getArabicApiFieldErrors(error, {
        imageUrl: "رابط الصورة المحفوظ غير صالح.",
        imageAltAr: "يرجى إدخال النص البديل للصورة.",
        logoUrl: "رابط الشعار المحفوظ غير صالح.",
        logoAltAr: "يرجى إدخال النص البديل للشعار.",
        coverImageUrl: "رابط صورة الغلاف المحفوظ غير صالح.",
        coverImageAltAr: "يرجى إدخال النص البديل لصورة الغلاف.",
      });
      const displayFieldErrors: Record<string, string[]> = {};
      for (const [name, messages] of Object.entries(fieldErrors)) {
        if (publicationRequirementsNotMet && (name === imageField || name === imageAltField)) continue;
        const field = contentErrorFieldName(name);
        if (!displayFieldErrors[field]) displayFieldErrors[field] = messages;
        setError(field, { type: "server", message: messages[0] });
      }
      if (publicationRequirementsNotMet) {
        displayFieldErrors.imagePublication = [imagePublicationError];
        setError("imagePublication", { type: "server", message: imagePublicationError });
      }
      const normalized = normalizeApiError(error);
      if (normalized.kind !== "cancelled") {
        const response = normalized.responseData;
        const code = typeof response === "object" && response && "error" in response && typeof (response as { error?: { code?: unknown } }).error?.code === "string"
          ? (response as { error: { code: string } }).error.code
          : undefined;
        if (normalized.status === 409 && (code === "PUBLISHED_SLUG_IMMUTABLE" || code === "CONTENT_UPDATE_CONFLICT")) {
          setSaveConflict({ values: { ...values }, code });
        }
        setSubmitError(contentSaveErrorMessage(error, displayFieldErrors));
        focusFirstInvalidField(
          Object.keys(displayFieldErrors).map((field) =>
            field === "imagePublication" ? `${resource}-${imageField}-upload` : `${resource}-${field}`,
          ),
        );
      }
    } finally {
      submissionRef.current = false;
    }
  }

  const fieldMap = useMemo(
    () => new Map(definition.fields.map((field) => [field.name, field])),
    [definition.fields],
  );

  const countrySelectOptions = useMemo(
    () =>
      countrySelector.items.map((item) => ({
        value: item.id,
        label: item.nameAr,
        sublabel: item.nameEn ?? item.slug,
      })),
    [countrySelector.items],
  );

  const universitySelectOptions = useMemo(() => {
    const cid = relationshipValue(selectedCountryId);
    return universitySelector.items
      .filter((item) => !cid || item.countryId === cid)
      .map((item) => ({
        value: item.id,
        label: item.nameAr,
        sublabel: item.cityAr,
      }));
  }, [universitySelector.items, selectedCountryId]);

  const studyLevelSelectOptions = useMemo(() => {
    const current = typeof watchedStudyLevel === "string" ? watchedStudyLevel.trim() : "";
    const merged = studyLevelCatalog.data?.items ?? [];
    return [
      ...(current && !merged.some((item) => item.code === current) ? [{ value: current, label: current }] : []),
      ...merged.filter((item) => item.isActive).map((item) => ({ value: item.code, label: item.nameAr })),
    ];
  }, [studyLevelCatalog.data?.items, watchedStudyLevel]);

  const fundingTypeSelectOptions = useMemo(() => {
    const current = typeof watchedFundingType === "string" ? watchedFundingType.trim() : "";
    const merged = fundingTypeCatalog.data?.items ?? [];
    return [
      ...(current && !merged.some((item) => item.code === current) ? [{ value: current, label: current }] : []),
      ...merged.filter((item) => item.isActive).map((item) => ({ value: item.code, label: item.nameAr })),
    ];
  }, [fundingTypeCatalog.data?.items, watchedFundingType]);

  if (id && detail.isPending) return <LoadingState />;
  if (id && detail.isError)
    return (
      <ErrorState
        action={
          <button
            type="button"
            onClick={() => void detail.refetch()}
            className="rounded-xl bg-[var(--navy)] px-4 py-2 text-sm font-bold text-white"
          >
            إعادة المحاولة
          </button>
        }
      />
    );


  const errors = formState.errors as Record<string, { message?: string }>;
  const formId = `content-form-${resource}-${id ?? "new"}`;
  const isPending = create.isPending || update.isPending || relationshipChecks > 0 || currentArticleAiBusy || Boolean(imageUploads.uploadingField);
  const submitLabel = id ? "حفظ التغييرات" : createSubmitLabels[resource];
  const universityCityLabel =
    resource === "universities" ? (detail.data as University | undefined)?.city?.nameAr : undefined;
  const hardDeleteResource = (["articles", "universities"] as const).includes(resource as "articles" | "universities")
    ? resource as HardDeletableContentResource
    : undefined;
  const hardDeleteName = resource === "articles"
    ? (detail.data as Article | undefined)?.titleAr
    : resource === "universities"
      ? (detail.data as University | undefined)?.nameAr
      : undefined;
  const canHardDelete =
    Boolean(hardDeleteResource) &&
    Boolean(id && detail.data) &&
    !access.mockEnabled &&
    (access.user?.role === "ADMIN" || access.user?.role === "SUPER_ADMIN");

  function renderField(fieldName: string) {
    const field = fieldMap.get(fieldName);
    if (!field || field.uiHidden || field.kind === "scholarships") return null;
    if (
      (resource === "universities" && (field.name === "logoUrl" || field.name === "imageUrl")) ||
      (resource === "articles" && field.name === "coverImageUrl")
    ) {
      return null;
    }

    const fieldId = `${resource}-${field.name}`;
    const error = errors[field.name]?.message;
    const direction = fieldDirection(field);
    const directionalClass = direction === "ltr" ? "text-left" : "text-right";
    const spanClass = isFullWidthField(field) ? "md:col-span-2" : "";
    const publishingControlClass =
      resource === "universities" && (field.name === "status" || field.name === "featured")
        ? "w-full"
        : field.name === "status"
        ? "w-full sm:w-64"
        : field.name === "featured"
          ? "w-full sm:w-auto"
          : "";

    if (field.kind === "city") {
      return (
        <div key={field.name} className={`${spanClass} ${publishingControlClass}`}>
          <DirectorySelector
            key={relationshipValue(selectedCountryId) ?? "no-country"}
            kind="cities"
            label={field.label}
            countryId={relationshipValue(selectedCountryId)}
            value={relationshipValue(selectedCityId) ?? ""}
            selectedLabel={universityCityLabel}
            onChange={(value) => {
              setValue("cityId", value, { shouldDirty: true, shouldValidate: true });
              clearErrors("cityId");
            }}
          />
          {field.hint ? (
            <p className="mt-1 text-xs text-[var(--muted)]">{field.hint}</p>
          ) : null}
          {error ? (
            <p role="alert" className="mt-1 text-xs font-medium text-red-700">
              {error}
            </p>
          ) : null}
        </div>
      );
    }

    if (field.kind === "checkbox") {
      return (
        <div key={field.name} className={`${spanClass} ${publishingControlClass}`}>
          <SwitchToggle
            id={fieldId}
            label={field.label}
            // description="تفعيل هذا الخيار يبرز المحتوى في الواجهة العامة وقوائم المميزة."
            checked={Boolean(watchedFeatured)}
            showStarIcon
            onChange={(checked) => setValue(field.name, checked, { shouldDirty: true })}
          />
        </div>
      );
    }

    if (resource === "scholarships" && (field.name === "studyLevel" || field.name === "fundingType")) {
      const kind: ScholarshipOptionKind =
        field.name === "studyLevel" ? "studyLevel" : "fundingType";
      const currentVal =
        kind === "studyLevel"
          ? relationshipValue(watchedStudyLevel) ?? ""
          : relationshipValue(watchedFundingType) ?? "";
      const opts =
        kind === "studyLevel" ? studyLevelSelectOptions : fundingTypeSelectOptions;

      return (
        <div key={field.name} className="space-y-1.5">
          <div className="flex items-end gap-2">
            <div className="min-w-0 flex-1">
              <SearchableSelect
                id={fieldId}
                label={field.label}
                required={field.required}
                value={currentVal}
                options={opts}
                placeholder={`اختر ${field.label}`}
                allowClear={!field.required}
                error={error}
                onChange={(nextValue) => {
                  setValue(field.name, nextValue, {
                    shouldDirty: true,
                    shouldValidate: true,
                  });
                  clearErrors(field.name);
                }}
              />
            </div>
            <button
              type="button"
              onClick={() => setOptionsModalKind(kind)}
              className="inline-flex h-10 shrink-0 items-center gap-1.5 rounded-lg border border-[var(--line)] bg-white px-3 text-xs font-semibold text-[var(--navy)] transition-colors hover:border-[var(--gold)] hover:bg-[var(--gold-soft)]/50 whitespace-nowrap"
            >
              <Settings2Icon className="size-3.5 text-[var(--gold-dark)]" />
              <span>إدارة الخيارات</span>
            </button>
          </div>
        </div>
      );
    }

    if (field.kind === "country" || field.kind === "university") {
      const isCountry = field.kind === "country";
      const val = isCountry
        ? relationshipValue(selectedCountryId) ?? ""
        : relationshipValue(selectedUniversityId) ?? "";
      const lookup = isCountry ? countrySelector : universitySelector;
      const selectedLabel = isCountry
        ? (detail.data as { country?: { nameAr?: string } } | undefined)?.country?.nameAr
        : (detail.data as { university?: { nameAr?: string } } | undefined)?.university?.nameAr;

      return (
        <div key={field.name} className={spanClass}>
          <SearchableSelect
            id={fieldId}
            label={field.label}
            required={field.required}
            value={val}
            options={isCountry ? countrySelectOptions : universitySelectOptions}
            selectedLabel={selectedLabel}
            placeholder={field.nullable ? "بلا ارتباط" : "اختر عنصرًا"}
            clearLabel={field.nullable ? "بلا ارتباط" : "إزالة الاختيار"}
            allowClear={Boolean(field.nullable)}
            isLoading={lookup.isFetching || lookup.isSearchPending}
            isError={lookup.isError}
            onRetry={() => void lookup.refetch()}
            searchPlaceholder={isCountry ? "ابحث في جميع الدول..." : "ابحث في جميع الجامعات..."}
            searchValue={lookup.search}
            onSearchChange={lookup.setSearch}
            onOpenChange={lookup.setOpen}
            hasMore={!lookup.isSearchPending && Boolean(lookup.hasNextPage)}
            isLoadingMore={lookup.isFetchingNextPage}
            onLoadMore={() => void lookup.fetchNextPage()}
            endMessage={isCountry ? "تم عرض جميع الدول المطابقة." : "تم عرض جميع الجامعات المطابقة."}
            error={error}
            onChange={(nextValue) => {
              setValue(field.name, nextValue, {
                shouldDirty: true,
                shouldValidate: true,
              });
              clearErrors(field.name);
              if (isCountry) void countryChanged(nextValue);
            }}
          />
          {field.hint ? (
            <p className="mt-1 text-xs text-[var(--muted)]">{field.hint}</p>
          ) : null}
        </div>
      );
    }

    const common = {
      id: fieldId,
      "aria-invalid": Boolean(error),
      "aria-describedby": error ? `${fieldId}-error` : undefined,
    };

    return (
      <div key={field.name} className={`${spanClass} ${publishingControlClass}`}>
        <label htmlFor={fieldId} className="block text-xs font-semibold text-[var(--navy)]">
          {field.label}
          {field.required ? <span className="text-red-700"> *</span> : null}
        </label>

        {field.kind === "textarea" ? (
          <textarea
            {...common}
            dir={direction}
            rows={5}
            maxLength={field.maxLength}
            className={`${inputClass} leading-6 ${directionalClass}`}
            {...register(field.name)}
          />
        ) : field.kind === "select" ? (
          <div className="relative mt-1.5">
            <select
              {...common}
              className="min-h-10 w-full appearance-none rounded-lg border border-[var(--line)] bg-white py-2 pr-3 pl-9 text-sm text-[var(--navy)] hover:border-[var(--line-strong)] focus:border-[var(--gold)] focus:outline-none aria-[invalid=true]:border-red-600 aria-[invalid=true]:focus:border-red-600"
              {...register(field.name)}
            >
              {field.options?.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
            <ChevronDownIcon className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-[var(--muted)]" />
          </div>
        ) : (
          <input
            {...common}
            type={
              field.kind === "datetime-local"
                ? "datetime-local"
                : field.kind === "number"
                  ? "number"
                  : field.kind === "url"
                    ? "url"
                    : "text"
            }
            step={field.kind === "datetime-local" ? "any" : undefined}
            dir={direction}
            maxLength={field.maxLength}
            min={field.kind === "number" ? 0 : undefined}
            max={field.kind === "number" ? 1000000 : undefined}
            className={`${inputClass} ${directionalClass}`}
            {...register(field.name)}
          />
        )}

        {field.hint ? (
          <p className="mt-1 text-xs text-[var(--muted)]">{field.hint}</p>
        ) : null}
        {error ? (
          <p id={`${fieldId}-error`} className="mt-1 text-xs font-medium text-red-700" role="alert">
            {error}
          </p>
        ) : null}
      </div>
    );
  }

  return (
    <section className="space-y-5">
      {/* Header */}
      <header className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div>
          <p className="text-xs font-semibold text-[var(--gold-dark)]">
            {definition.label}
          </p>
          <h2 className="mt-1 text-2xl font-bold text-[var(--navy)]">
            {id ? `تعديل ${definition.singular}` : `إضافة ${definition.singular} جديدة`}
          </h2>
        </div>

        <Link
          href={`/admin/${resource}`}
          className="inline-flex h-10 items-center gap-1.5 self-start rounded-xl border border-[var(--line)] bg-white px-4 text-xs font-semibold text-[var(--navy)] transition-colors hover:bg-slate-50 sm:self-auto"
        >
          <ChevronRightIcon className="size-4" />
          <span>العودة إلى القائمة</span>
        </Link>
      </header>

      <form
        id={formId}
        noValidate
        onSubmit={(event) => {
          clearErrors();
          void handleSubmit((values) => submit(values))(event);
        }}
        className="space-y-8 rounded-2xl border border-[var(--line)] bg-white p-5 pb-[calc(6rem+env(safe-area-inset-bottom))] shadow-[var(--shadow-card)] sm:p-7"
      >
        {RESOURCE_SECTIONS[resource].map((section) => (
          <section key={section.id} className="space-y-4">
            <div className="border-b border-[var(--line)] pb-2.5">
              <h3 className="text-base font-bold text-[var(--navy)]">{section.title}</h3>
              {section.description ? (
                <p className="mt-0.5 text-xs text-[var(--muted)]">{section.description}</p>
              ) : null}
            </div>

            {(() => {
              const fieldNames =
                resource === "articles" && section.id === "identity" && manualArticleSlug
                  ? [...section.fieldNames, "slug"]
                  : section.fieldNames;
              return fieldNames.length > 0 ? (
                <>
                  {resource === "universities" && section.id === "overview" ? (
                    <h4 className="text-sm font-bold text-[var(--navy)]">نظرة عامة عن الجامعة</h4>
                  ) : null}
                  <div className={section.id === "publishing" ? resource === "universities" ? "grid gap-4 md:grid-cols-2" : "flex flex-wrap items-end gap-4" : "grid gap-4 md:grid-cols-2"}>
                    {fieldNames.map((name) => renderField(name))}
                  </div>
                </>
              ) : null;
            })()}

            {section.extraSlot === "article-scholarships" ? (
              <ArticleScholarships
                value={
                  Array.isArray(selectedScholarshipIds)
                    ? (selectedScholarshipIds as string[])
                    : []
                }
                selected={(detail.data as Article | undefined)?.relatedScholarships}
                onChange={(ids) =>
                  setValue("scholarshipIds", ids, {
                    shouldDirty: true,
                    shouldValidate: true,
                  })
                }
                disabled={isPending}
                error={errors.scholarshipIds?.message}
              />
            ) : null}

            {section.extraSlot === "article-body" ? (
              <div className="space-y-4">
                <ArticleRichTextEditor
                  control={form.control}
                  name="bodyAr"
                  fieldId="articles-bodyAr"
                  label="محتوى المقال بالعربية"
                  required
                  error={errors.bodyAr?.message}
                />
                {/* <ArticleRichTextEditor
                  control={form.control}
                  name="bodyEn"
                  fieldId="articles-bodyEn"
                  label="محتوى المقال بالإنجليزية"
                  error={errors.bodyEn?.message}
                /> */}
              </div>
            ) : null}

            {section.extraSlot === "article-ai" ? (
              <div className="space-y-4">
                <div className="flex flex-col gap-3 rounded-xl border border-[var(--line)] bg-[var(--surface-subtle)] p-4 sm:flex-row sm:items-center sm:justify-between">
                  <p className="max-w-2xl text-sm leading-6 text-[var(--muted)]">
                    يحسّن هذا الخيار المحتوى العربي الحالي دون حفظه. راجع المعاينة واعتمد ما تريده فقط.
                  </p>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      disabled={currentArticleAiBusy || contentSuggestions.isPending || seoSuggestions.isPending}
                      onClick={requestArticleSuggestion}
                      className={`min-h-10 rounded-xl bg-[var(--navy)] px-4 text-xs font-bold text-white transition-colors hover:bg-[var(--navy-light)] disabled:cursor-not-allowed disabled:opacity-55 ${contentSuggestions.isPending ? "cursor-wait" : "cursor-pointer"}`}
                      aria-busy={contentSuggestions.isPending}
                    >
                      {contentSuggestions.isPending ? "جارٍ تحسين المحتوى…" : "تحسين محتوى المقال بالذكاء الاصطناعي"}
                    </button>
                  </div>
                </div>

                {currentArticleAiError ? (
                  <div role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-900">
                    <p className="font-semibold">{currentArticleAiError.message}</p>
                    {articleAiErrorDetail(currentArticleAiError) ? <p className="mt-1 text-xs">{articleAiErrorDetail(currentArticleAiError)}</p> : null}
                  </div>
                ) : null}

                {currentContentSuggestion ? (
                  <ArticleContentSuggestionPreview
                    original={currentContentSuggestion.original}
                    suggestion={currentContentSuggestion.suggestion}
                    decisions={currentContentSuggestion.decisions}
                    onAccept={(field) => acceptContentSuggestion([field])}
                    onReject={rejectContentSuggestion}
                    onAcceptAll={() => acceptContentSuggestion((["titleAr", "summaryAr", "bodyAr"] as const).filter((field) => !currentContentSuggestion.decisions[field]))}
                  />
                ) : null}
              </div>
            ) : null}

            {section.mediaBlocks?.length ? (
              <div className="grid gap-4 lg:grid-cols-2">
                {section.mediaBlocks.includes("university-logo") ? (
                  <ContentImageCard
                    key={pendingImages.logoUrl ? `logoUrl-pending-${pendingImages.logoUrl.name}-${pendingImages.logoUrl.lastModified}-${pendingImages.logoUrl.size}` : `logoUrl-stored-${watchedLogoImage ?? ""}`}
                    title="شعار الجامعة"
                    description="صورة اختيارية لهوية الجامعة."
                    urlFieldId="universities-logoUrl"
                    altFieldId="universities-logoAltAr"
                    urlValue={typeof watchedLogoImage === "string" ? watchedLogoImage : ""}
                    urlError={errors.logoUrl?.message}
                    altError={errors.logoAltAr?.message}
                    altPlaceholder="مثال: شعار الجامعة الرسمي"
                    manualUrlAvailable={false}
                    canClear={Boolean(id)}
                    disabled={isPending}
                    selectedFile={pendingImages.logoUrl}
                    onFileChange={(file) => {
                      imageUploads.clearError("logoUrl");
                      setPendingImages((current) => ({ ...current, logoUrl: file }));
                      if (file) setClearedImageFields((current) => {
                        const next = new Set(current);
                        next.delete("logoUrl");
                        return next;
                      });
                    }}
                    uploading={imageUploads.uploadingField === "logoUrl"}
                    uploadProgress={imageUploads.progressByField.logoUrl}
                    uploadError={imageUploads.errorsByField.logoUrl}
                    onRemoveSavedImage={() => {
                      setPendingImages((current) => ({ ...current, logoUrl: undefined }));
                      setValue("logoUrl", "", { shouldDirty: true, shouldValidate: true });
                      setClearedImageFields((current) => new Set(current).add("logoUrl"));
                      clearErrors("logoUrl");
                    }}
                    urlInputProps={register("logoUrl")}
                    altInputProps={register("logoAltAr")}
                  />
                ) : null}

                {section.mediaBlocks.includes("primary") ? (
                  <ContentImageCard
                    key={pendingImages[imageField] ? `${imageField}-pending-${pendingImages[imageField]!.name}-${pendingImages[imageField]!.lastModified}-${pendingImages[imageField]!.size}` : `${imageField}-stored-${watchedImage ?? ""}`}
                    title={resource === "universities" ? "صورة غلاف الجامعة" : resource === "articles" ? "صورة غلاف المقال" : "الصورة الرئيسية"}
                    description="يمكن اختيار الصورة الآن؛ سترفع تلقائيًا عند حفظ النموذج."
                    publicationHelperText="للنشر، يكفي اختيار صورة أو إدخال نص بديل."
                    uploadControlId={`${resource}-${imageField}-upload`}
                    sectionError={errors.imagePublication?.message}
                    urlFieldId={`${resource}-${imageField}`}
                    altFieldId={`${resource}-${imageField === "coverImageUrl" ? "coverImageAltAr" : "imageAltAr"}`}
                    urlValue={typeof watchedImage === "string" ? watchedImage : ""}
                    urlError={errors[imageField]?.message}
                    altError={errors[imageAltField]?.message}
                    altPlaceholder="مثال: صورة توضيحية مناسبة للمحتوى"
                    manualUrlAvailable={false}
                    canClear={Boolean(id)}
                    disabled={isPending}
                    selectedFile={pendingImages[imageField]}
                    onFileChange={(file) => {
                      imageUploads.clearError(imageField);
                      setPendingImages((current) => ({ ...current, [imageField]: file }));
                      if (file) setClearedImageFields((current) => {
                        const next = new Set(current);
                        next.delete(imageField);
                        return next;
                      });
                    }}
                    uploading={imageUploads.uploadingField === imageField}
                    uploadProgress={imageUploads.progressByField[imageField]}
                    uploadError={imageUploads.errorsByField[imageField]}
                    onRemoveSavedImage={() => {
                      setPendingImages((current) => ({ ...current, [imageField]: undefined }));
                      setValue(imageField, "", { shouldDirty: true, shouldValidate: true });
                      setClearedImageFields((current) => new Set(current).add(imageField));
                      clearErrors(imageField);
                    }}
                    urlInputProps={register(imageField)}
                    altInputProps={register(imageAltField)}
                  />
                ) : null}

                {section.mediaBlocks.includes("country-overview") ? (
                  <ContentImageCard
                    key={pendingImages.overviewImageUrl ? `overviewImageUrl-pending-${pendingImages.overviewImageUrl.name}-${pendingImages.overviewImageUrl.lastModified}-${pendingImages.overviewImageUrl.size}` : `overviewImageUrl-stored-${watchedOverviewImage ?? ""}`}
                    title="صورة النظرة العامة"
                    description="صورة اختيارية لقسم النظرة العامة."
                    urlFieldId="countries-overviewImageUrl"
                    altFieldId="countries-overviewImageAltAr"
                    urlValue={typeof watchedOverviewImage === "string" ? watchedOverviewImage : ""}
                    urlError={errors.overviewImageUrl?.message}
                    altError={errors.overviewImageAltAr?.message}
                    altPlaceholder="مثال: طلبة في الحرم الجامعي"
                    canClear={Boolean(id)}
                    disabled={isPending}
                    selectedFile={pendingImages.overviewImageUrl}
                    onFileChange={(file) => {
                      imageUploads.clearError("overviewImageUrl");
                      setPendingImages((current) => ({ ...current, overviewImageUrl: file }));
                      if (file) setClearedImageFields((current) => {
                        const next = new Set(current);
                        next.delete("overviewImageUrl");
                        return next;
                      });
                    }}
                    uploading={imageUploads.uploadingField === "overviewImageUrl"}
                    uploadProgress={imageUploads.progressByField.overviewImageUrl}
                    uploadError={imageUploads.errorsByField.overviewImageUrl}
                    onRemoveSavedImage={() => {
                      setPendingImages((current) => ({ ...current, overviewImageUrl: undefined }));
                      setValue("overviewImageUrl", "", { shouldDirty: true, shouldValidate: true });
                      setClearedImageFields((current) => new Set(current).add("overviewImageUrl"));
                      clearErrors("overviewImageUrl");
                    }}
                    urlInputProps={register("overviewImageUrl")}
                    altInputProps={register("overviewImageAltAr")}
                  />
                ) : null}
              </div>
            ) : null}

            {resource === "universities" && section.id === "overview" ? universityRelatedSections : null}
          </section>
        ))}
      </form>

      {/* Desktop Actions */}
      <div className="hidden border-t border-[var(--line)] pt-5 sm:block">
          <div className="flex flex-wrap items-center gap-3">
            <button
              type="submit"
              form={formId}
              disabled={isPending}
              className="inline-flex h-11 items-center gap-2 rounded-xl bg-[var(--navy)] px-5 text-sm font-bold text-white transition-colors hover:bg-[var(--navy-light)] disabled:cursor-wait disabled:opacity-60"
            >
              {isPending ? <SpinnerIcon className="size-4 animate-spin" /> : null}
              <span>{isPending ? "جارٍ الحفظ…" : submitLabel}</span>
            </button>

            <Link
              href={`/admin/${resource}`}
              className="inline-flex h-11 items-center rounded-xl border border-[var(--line)] px-5 text-sm font-semibold text-[var(--navy)] hover:bg-slate-50"
            >
              إلغاء
            </Link>
          </div>
          <div className="mt-3 max-w-xl"><SaveErrorMessage message={submitError} /></div>
      </div>

      {canHardDelete ? (
        <section className="rounded-2xl border border-red-200 bg-red-50/60 p-5 sm:p-6">
          <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
            <div>
              <h3 className="text-base font-bold text-red-900">منطقة خطرة</h3>
              <p className="mt-1 text-sm leading-6 text-red-800">
                الحذف نهائي ولا يمكن التراجع عنه. قد يطلب الخادم تأكيدًا إضافيًا لحماية البيانات المرتبطة.
              </p>
            </div>
            <button
              type="button"
              disabled={isPending}
              onClick={() => setHardDeleteOpen(true)}
              className="inline-flex min-h-11 shrink-0 items-center justify-center rounded-xl border border-red-300 bg-white px-4 text-sm font-bold text-red-700 transition-colors hover:bg-red-100 disabled:cursor-wait disabled:opacity-45"
            >
              حذف نهائي
            </button>
          </div>
        </section>
      ) : null}

      {/* Preserved Detail Collection Manager on Edit */}
      {id &&
      (resource === "countries" ||
        resource === "services" ||
        resource === "scholarships") ? (
        <DetailCollectionManager resource={resource} parentId={id} />
      ) : null}

      {/* Mobile Sticky Action Bar */}
      <div
        className="fixed inset-x-0 bottom-0 z-40 border-t border-[var(--line)] bg-white/95 px-4 py-2.5 shadow-[0_-8px_24px_rgba(15,35,66,0.1)] backdrop-blur sm:hidden"
        style={{ paddingBottom: "max(0.625rem, env(safe-area-inset-bottom))" }}
        aria-label="إجراءات النموذج"
      >
        <div className="mx-auto flex max-w-xl items-center gap-2">
          <button
            type="submit"
            form={formId}
            disabled={isPending}
            className="h-10 min-w-0 flex-1 rounded-xl bg-[var(--navy)] px-4 text-sm font-bold text-white disabled:cursor-wait disabled:opacity-60"
          >
            {isPending ? "جارٍ الحفظ…" : submitLabel}
          </button>
          <Link
            href={`/admin/${resource}`}
            className="inline-flex h-10 items-center rounded-xl border border-[var(--line)] px-3 text-xs font-semibold text-[var(--navy)]"
          >
            إلغاء
          </Link>
        </div>
        <div className="mx-auto mt-2 max-w-xl"><SaveErrorMessage message={submitError} /></div>
      </div>

      {/* Dynamic Options Modal for Scholarships */}
      {optionsModalKind ? (
        <ScholarshipOptionsModal
          kind={optionsModalKind}
          open={Boolean(optionsModalKind)}
          onClose={() => setOptionsModalKind(null)}
          currentValue={
            optionsModalKind === "studyLevel"
              ? relationshipValue(watchedStudyLevel)
              : relationshipValue(watchedFundingType)
          }
          onSelectValue={(val) =>
            setValue(optionsModalKind, val, { shouldDirty: true, shouldValidate: true })
          }
        />
      ) : null}

      {seoFailure && pendingArticleSave ? (
        <DialogBackdrop className="fixed inset-0 z-50 flex items-end bg-slate-950/45 p-4 sm:items-center sm:justify-center" dir="rtl" onDismiss={() => { setSeoFailure(undefined); setPendingArticleSave(undefined); }}>
          <div role="dialog" aria-modal="true" aria-labelledby="article-seo-failure-title" className="w-full max-w-lg rounded-2xl bg-white p-5 shadow-2xl sm:p-6">
            <h3 id="article-seo-failure-title" className="text-lg font-bold text-[var(--navy)]">فشل توليد SEO باستخدام Gemini</h3>
            <p className="mt-2 text-sm leading-6 text-[var(--muted)]">{seoFailure.message}</p>
            {articleAiErrorDetail(seoFailure) ? <p className="mt-1 text-xs text-[var(--muted)]">{articleAiErrorDetail(seoFailure)}</p> : null}
            <p className="mt-3 text-xs leading-5 text-[var(--muted)]">لم يُرسل أي طلب حفظ. تبقى جميع تعديلات المقال في النموذج.</p>
            <div className="mt-5 flex flex-wrap gap-2">
              <button type="button" onClick={() => { setSeoFailure(undefined); void submit(form.getValues()); }} className="min-h-10 cursor-pointer rounded-xl bg-[var(--navy)] px-4 text-xs font-bold text-white hover:bg-[var(--navy-light)]">
                إعادة المحاولة
              </button>
              <button type="button" onClick={() => { setSeoFailure(undefined); setPendingArticleSave(undefined); void submit(form.getValues(), { seoMode: "deterministic" }); }} className="min-h-10 cursor-pointer rounded-xl border border-[var(--line)] bg-white px-4 text-xs font-semibold text-[var(--navy)] hover:bg-slate-50">
                المتابعة بالتوليد العادي بدون ذكاء اصطناعي
              </button>
              <button type="button" onClick={() => { setSeoFailure(undefined); setPendingArticleSave(undefined); }} className="min-h-10 cursor-pointer rounded-xl border border-[var(--line)] bg-white px-4 text-xs font-semibold text-[var(--navy)] hover:bg-slate-50">
                إلغاء الحفظ
              </button>
            </div>
            <p className="mt-3 text-xs leading-5 text-[var(--muted)]">يُنشئ الخادم بيانات SEO من المحتوى الحالي دون استدعاء Gemini.</p>
          </div>
        </DialogBackdrop>
      ) : null}

      {saveConflict ? (
        <DialogBackdrop className="fixed inset-0 z-50 flex items-end bg-slate-950/45 p-4 sm:items-center sm:justify-center" dir="rtl" onDismiss={() => setSaveConflict(undefined)}>
          <div role="dialog" aria-modal="true" aria-labelledby="article-conflict-title" className="w-full max-w-lg rounded-2xl bg-white p-5 shadow-2xl sm:p-6">
            <h3 id="article-conflict-title" className="text-lg font-bold text-[var(--navy)]">{saveConflict.code === "PUBLISHED_SLUG_IMMUTABLE" ? "المعرّف النصي للمقال المنشور ثابت" : "تعارض في آخر نسخة محفوظة"}</h3>
            <p className="mt-2 text-sm leading-6 text-[var(--muted)]">{saveConflict.code === "PUBLISHED_SLUG_IMMUTABLE" ? "احتفظنا بتعديلاتك. لا يمكن تغيير معرّف المقال بعد أول نشر؛ راجع المعرّف ثم احفظ التعديلات الأخرى دون إعادة محاولة تلقائية." : "احتفظنا بتعديلاتك ولم نعد إرسالها. حمّل النسخة الأحدث للمراجعة ثم وفّق التغييرات يدويًا قبل محاولة حفظ جديدة."}</p>
            <div className="mt-5 flex flex-wrap gap-2">
              {saveConflict.code === "CONTENT_UPDATE_CONFLICT" && id ? <button type="button" onClick={() => { void detail.refetch(); }} className="min-h-10 cursor-pointer rounded-xl bg-[var(--navy)] px-4 text-xs font-bold text-white hover:bg-[var(--navy-light)]">تحميل النسخة الأحدث</button> : null}
              <button type="button" onClick={() => { reset(saveConflict.values, { keepDefaultValues: true }); }} className="min-h-10 cursor-pointer rounded-xl border border-[var(--line)] bg-white px-4 text-xs font-semibold text-[var(--navy)] hover:bg-slate-50">استعادة مسودتي للمقارنة</button>
              <button type="button" onClick={() => setSaveConflict(undefined)} className="min-h-10 cursor-pointer rounded-xl border border-[var(--line)] bg-white px-4 text-xs font-semibold text-[var(--navy)] hover:bg-slate-50">إغلاق</button>
            </div>
          </div>
        </DialogBackdrop>
      ) : null}

      {hardDeleteOpen && hardDeleteResource && id && hardDeleteName ? (
        <ContentHardDeleteDialog
          resource={hardDeleteResource}
          record={{ id, nameAr: hardDeleteName }}
          onClose={() => setHardDeleteOpen(false)}
          onDeleted={() => {
            setHardDeleteOpen(false);
            router.replace(`/admin/${resource}`);
          }}
        />
      ) : null}
    </section>
  );
}
