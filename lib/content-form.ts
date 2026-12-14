import { z } from "zod";

import { countryStudyGuideSectionKeys, type AdminContentResource, type Article, type ArticleInput, type ArticleRichTextBlock, type ContentRecord, type ContentTypeMap, type Country, type CountryStudyGuideSectionInput, type PublicationStatus, type Scholarship, type University } from "@/lib/api-client/content";
import { articleBlockOptions, contentDefinitions } from "@/lib/content-config";
import { uuidSchema } from "@/lib/university-schemas";

export type ContentFormValues = Record<string, string | boolean | ArticleRichTextBlock[] | string[] | CountryStudyGuideSectionInput[] | undefined>;
export type ParentCreateIntent = "finish" | "details";
export type ContentPatchOptions = {
  /**
   * An edit form may send a publication-status transition only after the
   * administrator explicitly changed its control. This prevents a transient
   * default form value from changing a stored publication state.
   */
  statusChanged?: boolean;
  /** Image fields explicitly removed through the form UI. These alone emit null. */
  clearedFields?: ReadonlySet<string>;
};
export type ContentValidationOptions = {
  /** Existing published legacy Scholarships can be edited without a summary until a later transition. */
  scholarshipBaselineStatus?: PublicationStatus;
  /** Image publication requirements apply only when entering PUBLISHED. */
  publicationBaselineStatus?: PublicationStatus;
  /** Locally selected files count as an image for validation before Save uploads them. */
  pendingImageFields?: ReadonlySet<string>;
};
const resourcesWithDetails = new Set<AdminContentResource>(["countries", "scholarships", "services"]);

export function supportsContentDetails(resource: AdminContentResource) { return resourcesWithDetails.has(resource); }
export function parentSaveDestination(resource: AdminContentResource, id: string, intent: ParentCreateIntent, existing = false) {
  if (existing || !supportsContentDetails(resource) || intent === "finish") return `/admin/${resource}`;
  return `/admin/${resource}/${id}#content-details`;
}

const slugSchema = z.string().min(2).max(120).regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/);
export const articleScholarshipIdsSchema = z.array(uuidSchema).max(50, "الحد الأقصى 50 منحة.").refine(ids => new Set(ids).size === ids.length, "لا تكرر المنحة المرتبطة.");
const urlSchema = z.string().url("أدخل رابطًا صالحًا.");
const articleBlockSchema = z.object({
  type: z.enum(articleBlockOptions.map((option) => option.value) as ["paragraph", "heading2", "heading3", "bulleted-list", "numbered-list", "quote"]),
  text: z.string().trim().min(1, "أدخل نص الكتلة.").max(10000),
});

export function initialContentValues(resource: AdminContentResource, record?: ContentRecord): ContentFormValues {
  const values: ContentFormValues = { featured: false, status: "DRAFT" };
  for (const field of contentDefinitions[resource].fields) {
    const recordValue = record ? (record as unknown as Record<string, unknown>)[field.name] : undefined;
    if (field.kind === "scholarships") continue;
    if (field.kind === "checkbox") values[field.name] = typeof recordValue === "boolean" ? recordValue : false;
    else if (field.kind === "number") values[field.name] = recordValue === undefined || recordValue === null ? "0" : String(recordValue);
    else values[field.name] = field.kind === "datetime-local" ? toDateTimeLocal(recordValue) : recordValue === undefined || recordValue === null ? "" : String(recordValue);
  }
  if (resource === "countries") {
    const country = record as Country | undefined;
    values.studyGuideSections = countryStudyGuideSectionKeys.map((section) => ({
      section,
      contentAr: country?.studyGuideSections?.find((item) => item.section === section)?.bodyAr ?? null,
    }));
  }
  if (resource === "scholarships" && !values.applicationStatus) values.applicationStatus = "OPEN";
  if (resource === "articles") {
    const article = record as Article | undefined;
    values.bodyAr = article?.bodyAr ?? [{ type: "paragraph", text: "" }];
    values.bodyEn = article?.bodyEn ?? [];
    values.scholarshipIds = [...(article?.scholarshipIds ?? (article?.scholarshipId ? [article.scholarshipId] : []))];
  }
  return values;
}

function isBlank(value: unknown): boolean {
  return typeof value !== "string" || value.trim() === "";
}

function invalidStoredImageUrlMessage(fieldName: string): string | undefined {
  const labels: Record<string, string> = {
    imageUrl: "رابط الصورة المحفوظ غير صالح.",
    overviewImageUrl: "رابط صورة النظرة العامة المحفوظ غير صالح.",
    logoUrl: "رابط الشعار المحفوظ غير صالح.",
    coverImageUrl: "رابط صورة الغلاف المحفوظ غير صالح.",
  };
  return labels[fieldName];
}

export const imagePublicationError = "يرجى اختيار صورة أو إدخال النص البديل قبل النشر.";
/** Kept for the country form's existing field-error and focus mapping. */
export const countryCoverPublicationError = imagePublicationError;

const primaryImagePublicationRules: Partial<
  Record<AdminContentResource, { imageField: string; altField: string; errorField: string }>
> = {
  countries: { imageField: "imageUrl", altField: "imageAltAr", errorField: "countryCover" },
  universities: { imageField: "imageUrl", altField: "imageAltAr", errorField: "imagePublication" },
  scholarships: { imageField: "imageUrl", altField: "imageAltAr", errorField: "imagePublication" },
  services: { imageField: "imageUrl", altField: "imageAltAr", errorField: "imagePublication" },
  articles: { imageField: "coverImageUrl", altField: "coverImageAltAr", errorField: "imagePublication" },
};

function validatePrimaryImagePublication(
  resource: AdminContentResource,
  values: ContentFormValues,
  errors: Record<string, string>,
  pendingImageFields?: ReadonlySet<string>,
  baselineStatus?: PublicationStatus,
) {
  const rule = primaryImagePublicationRules[resource];
  if (!rule) return;
  if (
    values.status === "PUBLISHED" &&
    baselineStatus !== "PUBLISHED" &&
    isBlank(values[rule.imageField]) &&
    !pendingImageFields?.has(rule.imageField) &&
    isBlank(values[rule.altField])
  ) {
    errors[rule.errorField] = countryCoverPublicationError;
  }
}

function countryStudyGuidePayload(value: unknown): CountryStudyGuideSectionInput[] {
  const input = Array.isArray(value) ? value : [];
  return countryStudyGuideSectionKeys.map((section) => {
    const item = input.find(
      (candidate): candidate is CountryStudyGuideSectionInput =>
        typeof candidate === "object" && candidate !== null && (candidate as { section?: unknown }).section === section,
    );
    const content = typeof item?.contentAr === "string" ? item.contentAr.trim() : "";
    return { section, contentAr: content || null };
  });
}

function seoText(value: unknown, maxLength: number): string | undefined {
  const text = String(value ?? "")
    .replace(/<[^>]*>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  return text ? text.slice(0, maxLength).trim() : undefined;
}

function universitySeoTitle(nameAr: unknown): string | undefined {
  return seoText(nameAr, 120);
}

function universitySeoDescription(summaryAr: unknown, overviewAr: unknown): string | undefined {
  return seoText(summaryAr, 320) ?? seoText(overviewAr, 320);
}

/**
 * SEO stays automatic and hidden in the University form. On edits only absent
 * or previously generated values are refreshed, so existing custom metadata is
 * never overwritten. The short Arabic description is the preferred source.
 */
export function applyUniversitySeoDefaults(values: ContentFormValues, record?: University): ContentFormValues {
  const next = { ...values };
  const title = universitySeoTitle(next.nameAr);
  const description = universitySeoDescription(next.summaryAr, next.overviewAr);

  if (!record) {
    if (isBlank(next.seoTitleAr) && title) next.seoTitleAr = title;
    if (isBlank(next.seoDescriptionAr) && description) next.seoDescriptionAr = description;
    return next;
  }

  const oldTitle = universitySeoTitle(record.nameAr);
  const oldDescription = universitySeoDescription(record.summaryAr, record.overviewAr);
  const titleChanged = String(next.nameAr ?? "") !== record.nameAr;
  const descriptionChanged =
    String(next.summaryAr ?? "") !== String(record.summaryAr ?? "") ||
    String(next.overviewAr ?? "") !== record.overviewAr;

  if (titleChanged && title && (record.seoTitleAr === null || record.seoTitleAr === oldTitle)) {
    next.seoTitleAr = title;
  }
  if (
    descriptionChanged &&
    description &&
    (record.seoDescriptionAr === null || record.seoDescriptionAr === oldDescription)
  ) {
    next.seoDescriptionAr = description;
  }
  return next;
}

function articleSeoTitle(titleAr: unknown): string | undefined {
  return seoText(titleAr, 120);
}

function legacyArticleSeoTitle(titleAr: unknown): string | undefined {
  const title = seoText(titleAr, 120);
  return title ? `${title} | طريق الأكاديمية`.slice(0, 120) : undefined;
}

function articleSeoDescription(summaryAr: unknown): string | undefined {
  return seoText(summaryAr, 320);
}

/** Preserve custom Article SEO while refreshing only absent or previously generated values. */
export function applyArticleSeoDefaults(
  values: ContentFormValues,
  record?: Article,
  options?: { preserveExplicitSeo?: ReadonlySet<"seoTitleAr" | "seoDescriptionAr"> },
): ContentFormValues {
  const next = { ...values };
  const title = articleSeoTitle(next.titleAr);
  const description = articleSeoDescription(next.summaryAr);

  if (!record) {
    if (!options?.preserveExplicitSeo?.has("seoTitleAr") && isBlank(next.seoTitleAr) && title) next.seoTitleAr = title;
    if (!options?.preserveExplicitSeo?.has("seoDescriptionAr") && isBlank(next.seoDescriptionAr) && description) next.seoDescriptionAr = description;
    return next;
  }

  if (
    !options?.preserveExplicitSeo?.has("seoTitleAr") &&
    String(next.titleAr ?? "") !== record.titleAr &&
    title &&
    (record.seoTitleAr === null ||
      record.seoTitleAr === articleSeoTitle(record.titleAr) ||
      record.seoTitleAr === legacyArticleSeoTitle(record.titleAr))
  ) {
    next.seoTitleAr = title;
  }
  if (
    !options?.preserveExplicitSeo?.has("seoDescriptionAr") &&
    String(next.summaryAr ?? "") !== record.summaryAr &&
    description &&
    (record.seoDescriptionAr === null || record.seoDescriptionAr === articleSeoDescription(record.summaryAr))
  ) {
    next.seoDescriptionAr = description;
  }
  return next;
}

function countrySeoTitle(nameAr: unknown): string | undefined {
  return seoText(nameAr, 120);
}

function legacyCountrySeoTitle(nameAr: unknown): string | undefined {
  const name = seoText(nameAr, 110);
  return name ? `الدراسة في ${name}`.slice(0, 120) : undefined;
}

function countrySeoDescription(introductionAr: unknown, detailsAr: unknown): string | undefined {
  return seoText(introductionAr, 320) ?? seoText(detailsAr, 320);
}

/** Keep saved custom Country SEO and only refresh values we can prove were generated. */
export function applyCountrySeoDefaults(values: ContentFormValues, record?: Country): ContentFormValues {
  const next = { ...values };
  const title = countrySeoTitle(next.nameAr);
  const description = countrySeoDescription(next.introductionAr, next.detailsAr);

  if (!record) {
    if (isBlank(next.seoTitleAr) && title) next.seoTitleAr = title;
    if (isBlank(next.seoDescriptionAr) && description) next.seoDescriptionAr = description;
    return next;
  }

  const titleChanged = String(next.nameAr ?? "") !== record.nameAr;
  const descriptionChanged =
    String(next.introductionAr ?? "") !== String(record.introductionAr ?? "") ||
    String(next.detailsAr ?? "") !== String(record.detailsAr ?? "");
  if (
    titleChanged &&
    title &&
    (record.seoTitleAr === null ||
      record.seoTitleAr === countrySeoTitle(record.nameAr) ||
      record.seoTitleAr === legacyCountrySeoTitle(record.nameAr))
  ) {
    next.seoTitleAr = title;
  }
  if (
    descriptionChanged &&
    description &&
    (record.seoDescriptionAr === null || record.seoDescriptionAr === countrySeoDescription(record.introductionAr, record.detailsAr))
  ) {
    next.seoDescriptionAr = description;
  }
  return next;
}

function scholarshipSeoTitle(titleAr: unknown): string | undefined {
  return seoText(titleAr, 120);
}

function legacyScholarshipSeoTitle(titleAr: unknown, countryName?: unknown): string | undefined {
  const title = seoText(titleAr, 120);
  const country = seoText(countryName, 120);
  return title ? (country ? `${title} - ${country}` : title).slice(0, 120) : undefined;
}

function scholarshipSeoDescription(descriptionAr: unknown, requirementsAr: unknown): string | undefined {
  return seoText(descriptionAr, 320) ?? seoText(requirementsAr, 320);
}

/** Scholarship summaryAr is independent author content; descriptionAr remains the SEO fallback source. */
export function applyScholarshipSeoDefaults(values: ContentFormValues, record?: Scholarship): ContentFormValues {
  const next = { ...values };
  const title = scholarshipSeoTitle(next.titleAr);
  const description = scholarshipSeoDescription(next.descriptionAr, next.requirementsAr);

  if (!record) {
    if (isBlank(next.seoTitleAr) && title) next.seoTitleAr = title;
    if (isBlank(next.seoDescriptionAr) && description) next.seoDescriptionAr = description;
    return next;
  }

  const titleChanged = String(next.titleAr ?? "") !== record.titleAr;
  const descriptionChanged =
    String(next.descriptionAr ?? "") !== String(record.descriptionAr ?? "") ||
    String(next.requirementsAr ?? "") !== String(record.requirementsAr ?? "");
  if (
    titleChanged &&
    title &&
    (record.seoTitleAr === null ||
      record.seoTitleAr === scholarshipSeoTitle(record.titleAr) ||
      record.seoTitleAr === legacyScholarshipSeoTitle(record.titleAr, record.country?.nameAr))
  ) {
    next.seoTitleAr = title;
  }
  if (
    descriptionChanged &&
    description &&
    (record.seoDescriptionAr === null || record.seoDescriptionAr === scholarshipSeoDescription(record.descriptionAr, record.requirementsAr))
  ) {
    next.seoDescriptionAr = description;
  }
  return next;
}

function toDateTimeLocal(value: unknown): string {
  if (typeof value !== "string" || !Number.isFinite(Date.parse(value))) return "";
  const date = new Date(value);
  // datetime-local needs local wall time, including the original seconds/milliseconds.
  return new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, -1);
}

export function scholarshipSummaryRequired(values: ContentFormValues, baselineStatus?: PublicationStatus): boolean {
  return values.status === "PUBLISHED" && baselineStatus !== "PUBLISHED";
}

export function validateContentValues(resource: AdminContentResource, values: ContentFormValues, options: ContentValidationOptions = {}): Record<string, string> {
  const errors: Record<string, string> = {};
  if (resource === "universities") {
    if (String(values.slug ?? "").trim().length < 2) errors.slug = "المعرّف النصي حرفان على الأقل.";
    for (const name of ["countryId", "cityId"]) if (values[name] && !uuidSchema.safeParse(values[name]).success) errors[name] = "اختر معرّفًا صالحًا.";
    if (values.universityType && !["PUBLIC", "PRIVATE"].includes(String(values.universityType))) errors.universityType = "اختر نوعًا معتمدًا.";
  }
  for (const field of contentDefinitions[resource].fields) {
    const value = values[field.name];
    if (field.kind === "scholarships") continue;
    if (field.kind === "checkbox" || field.kind === "select" || field.kind === "country" || field.kind === "university" || field.kind === "scholarship") {
      if (field.required && isBlank(value)) errors[field.name] = "هذا الحقل مطلوب.";
      continue;
    }
    if (field.kind === "number") {
      if (!isBlank(value) && (!Number.isInteger(Number(value)) || Number(value) < 0 || Number(value) > 1000000)) errors[field.name] = "أدخل رقمًا صحيحًا بين 0 و1000000.";
      continue;
    }
    if (field.kind === "datetime-local" && !isBlank(value) && Number.isNaN(new Date(String(value)).getTime())) {
      errors[field.name] = "أدخل تاريخًا ووقتًا صالحين.";
      continue;
    }
    if (field.required && isBlank(value)) {
      errors[field.name] = "هذا الحقل مطلوب.";
      continue;
    }
    if (isBlank(value)) continue;
    const text = String(value).trim();
    if (field.maxLength && text.length > field.maxLength) errors[field.name] = `الحد الأقصى ${field.maxLength} حرفًا.`;
    if (field.name === "slug" && !slugSchema.safeParse(text).success) errors[field.name] = "أدخل معرّفًا من 2 إلى 120 حرفًا بأحرف إنجليزية صغيرة وأرقام وشرطات فقط.";
    if (field.kind === "url" && !urlSchema.safeParse(text).success) {
      errors[field.name] = invalidStoredImageUrlMessage(field.name) ?? "أدخل رابطًا صالحًا.";
    }
  }
  if (resource === "articles") {
    const associations = articleScholarshipIdsSchema.safeParse(values.scholarshipIds ?? []);
    if (!associations.success) errors.scholarshipIds = associations.error.issues[0]?.message ?? "تحقق من المنح المرتبطة.";
    const bodyAr = values.bodyAr ?? [];
    const parsedAr = z.array(articleBlockSchema).min(1, "أضف كتلة عربية واحدة على الأقل.").max(500).safeParse(bodyAr);
    if (!parsedAr.success) {
      const issue = parsedAr.error.issues[0];
      const blockIndex = typeof issue?.path[0] === "number" ? issue.path[0] + 1 : undefined;
      errors.bodyAr =
        blockIndex && issue?.path[1] === "type"
          ? `نوع المحتوى في الكتلة رقم ${blockIndex} غير مدعوم في المحرر الحالي. لم يُغيّر محتواها.`
          : blockIndex
            ? `تحقق من محتوى الكتلة رقم ${blockIndex}.`
            : issue?.message ?? "تحقق من محتوى المقال العربي.";
    }
    const bodyEn = Array.isArray(values.bodyEn) ? values.bodyEn : [];
    if (bodyEn.length) {
      const parsedEn = z.array(articleBlockSchema).min(1).max(500).safeParse(bodyEn);
      if (!parsedEn.success) errors.bodyEn = parsedEn.error.issues[0]?.message ?? "تحقق من محتوى المقال الإنجليزي.";
    }
  }
  if (resource === "scholarships" && scholarshipSummaryRequired(values, options.scholarshipBaselineStatus) && isBlank(values.summaryAr)) {
    errors.summaryAr = "الوصف المختصر للمنحة مطلوب عند النشر.";
  }
  validatePrimaryImagePublication(resource, values, errors, options.pendingImageFields, options.publicationBaselineStatus);
  return errors;
}

/** Converts UI blanks to omission, except for fields the published schema explicitly allows as null. */
export function toContentPayload<K extends AdminContentResource>(resource: K, values: ContentFormValues): ContentTypeMap[K]["input"] {
  const payload: Record<string, unknown> = {};
  for (const field of contentDefinitions[resource].fields) {
    const value = values[field.name];
    if (field.kind === "scholarships") continue;
    if (field.kind === "checkbox") {
      payload[field.name] = Boolean(value);
      continue;
    }
    if (field.kind === "number") {
      payload[field.name] = Number(value || "0");
      continue;
    }
    if (isBlank(value)) {
      if (field.nullable) payload[field.name] = null;
      continue;
    }
    payload[field.name] = field.kind === "datetime-local" ? new Date(String(value)).toISOString() : String(value).trim();
  }
  if (resource === "articles") {
    if (values.scholarshipIds !== undefined) payload.scholarshipIds = articleScholarshipIdsSchema.parse(values.scholarshipIds);
    else if (values.scholarshipId !== undefined) payload.scholarshipId = isBlank(values.scholarshipId) ? null : values.scholarshipId;
    payload.bodyAr = values.bodyAr ?? [];
    payload.bodyEn = Array.isArray(values.bodyEn) && values.bodyEn.length ? values.bodyEn : null;
  }
  if (resource === "countries") payload.studyGuideSections = countryStudyGuidePayload(values.studyGuideSections);
  return payload as ContentTypeMap[K]["input"];
}

/** Core edit semantics: unchanged fields omitted, explicit documented null/[] clears retained. */
export function toContentPatch<K extends AdminContentResource>(
  resource: K,
  values: ContentFormValues,
  record: ContentRecord,
  options?: ContentPatchOptions,
): ContentTypeMap[K]["input"] {
  const next = toContentPayload(resource, values) as Record<string, unknown>;
  const before = toContentPayload(resource, initialContentValues(resource, record)) as Record<string, unknown>;
  const patch = Object.fromEntries(Object.entries(next).filter(([key, value]) => JSON.stringify(value) !== JSON.stringify(before[key])));
  for (const field of options?.clearedFields ?? []) {
    if (isBlank(values[field])) patch[field] = null;
  }
  // Existing publication state is server-owned metadata. A form default,
  // upload callback, or asynchronous reset must never demote a record; only
  // the editor's status control may opt into sending this field.
  if (options?.statusChanged === false) delete patch.status;
  if (!Object.keys(patch).length) throw new Error("لا توجد تغييرات للحفظ.");
  return patch as ContentTypeMap[K]["input"];
}

/** The deployed Article contract generates SEO only after the administrator explicitly chooses this fallback. */
export function withDeterministicArticleSeo(input: ArticleInput): ArticleInput {
  const payload = { ...input };
  delete payload.seoTitleAr;
  delete payload.seoDescriptionAr;
  return { ...payload, seoMode: "deterministic" };
}
