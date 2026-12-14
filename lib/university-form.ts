import type { SectionRecords, UniversitySection } from "@/lib/api-client/university-management";
import { galleryInputSchema, galleryPatchSchema, isoFormDate, localDateValue, programCreateSchema, programPatchSchema, requirementCreateSchema, requirementPatchSchema } from "@/lib/university-schemas";

export type ManagementValues = Record<string, string>;
export function sectionValues(section: UniversitySection, record?: SectionRecords[UniversitySection]): ManagementValues {
  const values: ManagementValues = { status: "DRAFT", scope: "UNIVERSITY", studyLevel: "BACHELORS", durationUnit: "", billingPeriod: "YEAR", currency: "USD", languages: "" };
  if (record) for (const [name, value] of Object.entries(record)) {
    if (typeof value === "string" || typeof value === "number") values[name] = String(value);
    else if (name === "languages" && Array.isArray(value)) values[name] = value.join(",");
    else if (value === null) values[name] = "";
  }
  values.verifiedAt = localDateValue(record && "verifiedAt" in record ? record.verifiedAt : undefined);
  if (section === "programs" && record && "tuition" in record && record.tuition) {
    values.amount = record.tuition.amount;
    values.currency = record.tuition.currency;
    values.billingPeriod = record.tuition.billingPeriod;
    values.academicYear = record.tuition.academicYear;
  }
  if (section === "admission-requirements" && !record) values.studyLevel = "";
  return values;
}

/** Default currency and fee-cycle alone are presentation defaults, not a tuition write. */
export function hasTuitionInput(values: ManagementValues): boolean {
  return Boolean(
    values.amount?.trim() ||
      values.academicYear?.trim() ||
      (values.currency && values.currency !== "USD") ||
      (values.billingPeriod && values.billingPeriod !== "YEAR"),
  );
}

/** Blank inline entries are allowed until the university's final Save. */
export function isUntouchedSectionDraft(section: UniversitySection, values: ManagementValues, image?: File): boolean {
  if (section === "programs") {
    return !values.academicMajorId && !values.nameAr?.trim() && !values.facultyNameAr?.trim() &&
      !values.durationValue && !values.durationUnit && !values.languages?.trim() &&
      !values.officialSourceUrl?.trim() && !values.verifiedAt && !hasTuitionInput(values);
  }
  if (section === "admission-requirements") {
    return !values.contentAr?.trim() && !values.contentEn?.trim() && !values.officialSourceUrl?.trim() && !values.verifiedAt;
  }
  return !image && !values.imageUrl?.trim() && !values.altAr?.trim() && !values.altEn?.trim();
}
export function sectionPayload(section: UniversitySection, values: ManagementValues, record?: SectionRecords[UniversitySection]) {
  const nullable = (name: string) => values[name]?.trim() || null;
  let input: Record<string, unknown>;
  if (section === "programs") input = {
    academicMajorId: values.academicMajorId, nameAr: values.nameAr?.trim(), nameEn: nullable("nameEn"), facultyNameAr: nullable("facultyNameAr"), facultyNameEn: nullable("facultyNameEn"), durationValue: values.durationValue ? Number(values.durationValue) : null, durationUnit: nullable("durationUnit"), studyLevel: values.studyLevel, languages: values.languages?.split(",").filter(Boolean) ?? [], status: values.status, officialSourceUrl: values.officialSourceUrl?.trim(), verifiedAt: isoFormDate(values.verifiedAt),
    ...(hasTuitionInput(values) ? { tuition: { amount: values.amount, currency: values.currency, billingPeriod: values.billingPeriod, academicYear: values.academicYear } } : {}),
  };
  else if (section === "admission-requirements") {
    input = { contentAr: values.contentAr?.trim(), contentEn: nullable("contentEn"), status: values.status, officialSourceUrl: nullable("officialSourceUrl"), verifiedAt: isoFormDate(values.verifiedAt) };
    if (!record) Object.assign(input, {
      scope: values.scope,
      studyLevel: values.scope === "STUDY_LEVEL" ? nullable("studyLevel") : null,
      ...(values.scope === "PROGRAM" ? { programId: values.programId } : {}),
    });
    if (input.status === "PUBLISHED" && (typeof input.officialSourceUrl !== "string" || !input.officialSourceUrl.startsWith("https://") || typeof input.verifiedAt !== "string" || Date.parse(input.verifiedAt) > Date.now())) throw new Error("النشر يتطلب مصدر HTTPS وتاريخ تحقق غير مستقبلي.");
  } else input = { imageUrl: values.imageUrl?.trim(), altAr: nullable("altAr"), altEn: nullable("altEn"), status: values.status };
  if (record) {
    const original = sectionValues(section, record);
    // Compare normalized form dates, not second precision that datetime-local cannot display.
    for (const key of Object.keys(input)) {
      if (key === "tuition") continue;
      if ((original[key] ?? "") === (values[key] ?? "")) delete input[key];
    }
    if (section === "programs" && ("durationValue" in input || "durationUnit" in input)) Object.assign(input, { durationValue: values.durationValue ? Number(values.durationValue) : null, durationUnit: nullable("durationUnit") });
    if (section === "programs" && "tuition" in input && record && "tuition" in record && JSON.stringify(input.tuition) === JSON.stringify(record.tuition)) delete input.tuition;
  }
  return (section === "programs" ? record ? programPatchSchema : programCreateSchema : section === "gallery" ? record ? galleryPatchSchema : galleryInputSchema : record ? requirementPatchSchema : requirementCreateSchema).parse(input);
}
