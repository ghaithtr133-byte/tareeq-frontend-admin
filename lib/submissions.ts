import { arabicApiErrorMessage, normalizeApiError } from "@/lib/api-client/error";
import { applicationTypes, submissionSorts, submissionStatuses, type ApplicationListParams, type Submission, type SubmissionResource, type SubmissionStatus, type SubmissionStatusUpdateRequest } from "@/lib/api-client/submissions";

export const submissionLabels = { applications: "طلبات التقديم", inquiries: "الاستفسارات العامة" };
export const submissionStatusLabels: Record<SubmissionStatus, string> = { NEW: "جديد", IN_REVIEW: "قيد المراجعة", RESOLVED: "تمت المعالجة", CLOSED: "مغلق" };
export const applicationTypeLabels = {
  UNIVERSITY_ADMISSION: "قبول جامعي",
  SCHOLARSHIP_ASSISTANCE: "مساعدة في منحة دراسية",
};
export type SubmissionSearchParams = Record<string, string | string[] | undefined>;

export function parseSubmissionFilters(resource: SubmissionResource, params: SubmissionSearchParams): ApplicationListParams {
  const positive = (value: unknown, fallback: number, maximum: number) => typeof value === "string" && Number.isInteger(Number(value)) && Number(value) >= 1 && Number(value) <= maximum ? Number(value) : fallback;
  const select = <T extends string>(value: unknown, values: readonly T[]): T | undefined => typeof value === "string" && values.includes(value as T) ? value as T : undefined;
  return {
    page: positive(params.page, 1, Number.MAX_SAFE_INTEGER),
    limit: positive(params.limit, 12, 50),
    sort: select(params.sort, submissionSorts) ?? "newest",
    status: select(params.status, submissionStatuses),
    ...(resource === "applications" ? { applicationType: select(params.applicationType, applicationTypes) } : {}),
  };
}

/** Empty string is valid; null is an explicit clear, and unchanged is omitted. */
export function submissionChanges(baseline: Pick<Submission, "status" | "internalNote">, status: SubmissionStatus, internalNote: string | null): SubmissionStatusUpdateRequest {
  return {
    ...(status !== baseline.status ? { status } : {}),
    ...(internalNote !== baseline.internalNote ? { internalNote } : {}),
  };
}

export function submissionErrorMessage(error: unknown): string {
  const normalized = normalizeApiError(error);
  if (normalized.kind === "cancelled") return "تم إلغاء الطلب.";
  return arabicApiErrorMessage(error, {
    notFoundMessage: "لم يتم العثور على السجل المطلوب.",
    messages: { statuses: { 415: "تعذّر إرسال التحديث بصيغة JSON المطلوبة." } },
    fallbackMessage: "تعذّر إتمام الطلب. أعد المحاولة لاحقًا.",
  }) ?? "تعذّر إتمام الطلب. أعد المحاولة لاحقًا.";
}

/** Serializes a destructive request so a repeated click cannot replay it. */
export async function runSubmissionDeletionOnce(
  requestInFlight: { current: boolean },
  pending: boolean,
  action: () => Promise<void>,
): Promise<boolean> {
  if (requestInFlight.current || pending) return false;
  requestInFlight.current = true;
  try {
    await action();
    return true;
  } finally {
    requestInFlight.current = false;
  }
}

export function canDismissSubmissionDeletion(pending: boolean, requestInFlight: boolean) {
  return !pending && !requestInFlight;
}

/** Only accepts an explicit E.164-style number; never guesses a country code. */
export function normalizeInternationalPhone(value: string | null): string | null {
  if (!value) return null;
  const compact = value.trim().replace(/[\s().-]/g, "");
  return /^\+[1-9]\d{7,14}$/.test(compact) ? compact : null;
}

export function whatsappUrl(value: string | null): string | null {
  const phone = normalizeInternationalPhone(value);
  return phone ? `https://wa.me/${phone.slice(1)}` : null;
}
