import { z } from "zod";

import { normalizeApiError, type ApiErrorKind } from "@/lib/api-client/error";

export const recoveryEmailSchema = z.object({
  email: z.string().trim().email("أدخل بريدًا إلكترونيًا صحيحًا."),
}).strict();

export const recoveryOtpSchema = z.object({
  challengeId: z.string().uuid(),
  otp: z.string().regex(/^\d{6}$/, "أدخل رمز التحقق المكوّن من ستة أرقام."),
}).strict();

export const recoveryResetSchema = z.object({
  challengeId: z.string().uuid(),
  resetAuthorization: z.string().min(32).max(256),
  newPassword: z.string().min(12, "استخدم 12 حرفًا على الأقل.").max(128, "الحد الأقصى 128 حرفًا.").regex(/[a-z]/, "أضف حرفًا صغيرًا.").regex(/[A-Z]/, "أضف حرفًا كبيرًا.").regex(/[0-9]/, "أضف رقمًا."),
  passwordConfirmation: z.string(),
}).strict().refine((value) => value.newPassword === value.passwordConfirmation, {
  path: ["passwordConfirmation"],
  message: "تأكيد كلمة المرور غير مطابق.",
});

export type RecoveryResetValues = z.infer<typeof recoveryResetSchema>;

/** Deliberately excludes Axios configuration, cause, response body, and secrets. */
export class PasswordRecoveryError extends Error {
  constructor(public readonly kind: ApiErrorKind, public readonly status?: number, public readonly code?: string) {
    super("تعذّر إتمام استعادة كلمة المرور.");
  }
}

export function safePasswordRecoveryError(error: unknown): PasswordRecoveryError {
  if (error instanceof PasswordRecoveryError) return error;
  const normalized = normalizeApiError(error);
  const data = normalized.responseData;
  const code = typeof data === "object" && data !== null && "error" in data && typeof (data as { error?: { code?: unknown } }).error?.code === "string"
    ? (data as { error: { code: string } }).error.code
    : undefined;
  return new PasswordRecoveryError(normalized.kind, normalized.status, code);
}

export function passwordRecoveryMessage(error: PasswordRecoveryError, stage: "request" | "verify" | "reset") {
  if (error.kind === "cancelled") return undefined;
  if (error.kind === "network") return "تعذّر الاتصال بالخادم. تحقق من الاتصال ثم حاول مجددًا.";
  if (error.status === 429) return "تم تجاوز الحد المؤقت للمحاولات. انتظر ثم حاول لاحقًا.";
  if (stage === "verify" && (error.status === 400 || error.status === 401 || error.status === 404)) return "رمز التحقق غير صحيح أو انتهت صلاحيته. اطلب رمزًا جديدًا ثم حاول مجددًا.";
  if (stage === "reset" && (error.status === 400 || error.status === 401 || error.status === 404)) return "انتهت صلاحية تفويض إعادة التعيين. ابدأ الاستعادة من جديد.";
  if (error.status === 403) return "تعذّر تنفيذ الطلب بسبب حماية الخادم. أعد المحاولة من صفحة الاستعادة.";
  if (error.status !== undefined && error.status >= 500) return "الخادم غير متاح حاليًا. حاول مرة أخرى لاحقًا.";
  return stage === "request" ? "تعذّر إرسال طلب الاستعادة حاليًا. حاول لاحقًا." : "تعذّر التحقق من الطلب. حاول مجددًا.";
}
