import axios from "axios";

export type ApiErrorKind = "http" | "network" | "cancelled" | "unknown";

export interface ApiError {
  kind: ApiErrorKind;
  message: string;
  status?: number;
  /** The unmodified originating error for diagnostics and retry policy decisions. */
  cause: unknown;
  responseData?: unknown;
}

export interface ArabicApiErrorOptions {
  /** Use this for resources whose absence has a well-defined meaning. */
  notFoundMessage?: string;
  /** Documented conflict codes can refine the general conflict message. */
  conflictMessages?: Readonly<Record<string, string>>;
  /** Keeps an established action-specific message without exposing transport diagnostics. */
  fallbackMessage?: string;
  /** Allows established action copy while retaining one shared classification path. */
  messages?: {
    network?: string;
    timeout?: string;
    statuses?: Readonly<Partial<Record<number, string>>>;
  };
}

const arabicMessagePattern = /^[\u0600-\u06FF0-9٠-٩\s،؛؟!.,:()\-]+$/u;

function safeArabicMessage(value: unknown): string | undefined {
  if (typeof value !== "string") return undefined;
  const message = value.trim();
  return message.length > 0 && message.length <= 240 && arabicMessagePattern.test(message)
    ? message
    : undefined;
}

export function isRequestCancelled(error: unknown): boolean {
  return axios.isCancel(error) || (axios.isAxiosError(error) && error.code === "ERR_CANCELED");
}

/** Normalizes transport errors without discarding status, response data, or cause. */
export function normalizeApiError(error: unknown): ApiError {
  if (isRequestCancelled(error)) {
    return { kind: "cancelled", message: "Request was cancelled.", cause: error };
  }

  if (axios.isAxiosError(error)) {
    if (error.response) {
      return {
        kind: "http",
        message: error.message,
        status: error.response.status,
        responseData: error.response.data,
        cause: error,
      };
    }

    if (error.request) {
      return { kind: "network", message: error.message, cause: error };
    }
  }

  return {
    kind: "unknown",
    message: error instanceof Error ? error.message : "An unexpected error occurred.",
    cause: error,
  };
}

/** Reads the documented Backend error code without exposing the response body. */
export function getApiErrorCode(error: unknown): string | undefined {
  const data = normalizeApiError(error).responseData;
  if (typeof data !== "object" || data === null || !("error" in data)) return undefined;
  const code = (data as { error?: { code?: unknown } }).error?.code;
  return typeof code === "string" && /^[A-Z][A-Z0-9_]{1,99}$/.test(code) ? code : undefined;
}

/** Returns only a short Arabic Backend message that is safe for the Admin UI. */
export function getTrustedArabicApiMessage(error: unknown): string | undefined {
  const data = normalizeApiError(error).responseData;
  if (typeof data !== "object" || data === null || !("error" in data)) return undefined;
  return safeArabicMessage((data as { error?: { message?: unknown } }).error?.message);
}

function isTimeoutError(error: unknown, normalized: ApiError): boolean {
  if (axios.isAxiosError(error) && error.code === "ECONNABORTED") return true;
  if (normalized.kind !== "network" && normalized.kind !== "unknown") return false;
  return /\b(timeout|timed out)\b/i.test(normalized.message);
}

const documentedConflictMessages: Readonly<Record<string, string>> = {
  ADMIN_EMAIL_ALREADY_EXISTS: "البريد الإلكتروني مستخدم لحساب مشرف آخر.",
  CONTENT_UPDATE_CONFLICT: "تغيّرت البيانات على الخادم. حدّث الصفحة ثم راجع التعديلات.",
  DEMO_FIXTURE_PROTECTED: "لا يمكن تعديل أو حذف السجل المحمي.",
  DIRECTORY_SLUG_OR_PROGRAM_CONFLICT: "توجد بيانات متعارضة مع المدينة أو التخصص المحدد.",
  LAST_ACTIVE_SUPER_ADMIN_REQUIRED: "لا يمكن إلغاء تفعيل أو خفض دور آخر مشرف عام نشط.",
  PUBLISHED_SLUG_IMMUTABLE: "لا يمكن تعديل المعرّف النصي بعد النشر.",
};

/**
 * Shared, safe Arabic classification for mutation and action failures.
 * Authentication recovery remains owned by the calling query/mutation hook.
 */
export function arabicApiErrorMessage(error: unknown, options: ArabicApiErrorOptions = {}): string | undefined {
  if (isRequestCancelled(error)) return undefined;

  const localMessage = error instanceof Error ? safeArabicMessage(error.message) : undefined;
  if (localMessage) return localMessage;

  const normalized = normalizeApiError(error);
  if (isTimeoutError(error, normalized)) return options.messages?.timeout ?? "استغرق الطلب وقتًا أطول من المتوقع.";
  if (normalized.kind === "network") return options.messages?.network ?? "تعذّر الاتصال بالخادم. تحقق من اتصالك بالشبكة.";

  const backendMessage = getTrustedArabicApiMessage(error);
  if (backendMessage) return backendMessage;

  const fieldErrors = getApiFieldErrors(error);
  if ((normalized.status === 400 || normalized.status === 422) && Object.keys(fieldErrors).length) {
    return "يرجى تصحيح الحقول المعلَّمة ثم أعد المحاولة.";
  }

  const code = getApiErrorCode(error);
  if (normalized.status === 409) {
    const conflictMessage = options.conflictMessages?.[code ?? ""] ?? documentedConflictMessages[code ?? ""];
    if (conflictMessage) return conflictMessage;
    return options.messages?.statuses?.[409] ?? "تعذّر تنفيذ العملية بسبب تعارض في البيانات. حدّث الصفحة ثم حاول مجددًا.";
  }

  if (normalized.status !== undefined && options.messages?.statuses?.[normalized.status]) {
    return options.messages.statuses[normalized.status];
  }

  switch (normalized.status) {
    case 400:
    case 422:
      return "تعذّر تنفيذ الطلب. يرجى التحقق من البيانات المدخلة.";
    case 401:
      return "انتهت الجلسة. سجّل الدخول مجددًا ثم أعد المحاولة.";
    case 403:
      return "لا تملك صلاحية لتنفيذ هذا الإجراء.";
    case 404:
      return options.notFoundMessage ?? "تعذّر العثور على المورد المطلوب.";
    case 413:
      return "حجم البيانات المرسلة يتجاوز الحد المسموح.";
    case 429:
      return "تم تجاوز عدد المحاولات المسموح بها. يرجى المحاولة لاحقًا.";
    case 500:
      return "حدث خطأ في الخادم. يرجى المحاولة مرة أخرى لاحقًا.";
    case 502:
    case 503:
    case 504:
      return "الخدمة غير متاحة مؤقتًا. يرجى المحاولة لاحقًا.";
    default:
      return options.fallbackMessage ?? "تعذّر تنفيذ العملية. يرجى المحاولة مرة أخرى.";
  }
}

/** Reads the documented API error message without exposing transport diagnostics. */
export function getApiErrorMessage(error: unknown): string | undefined {
  const data = normalizeApiError(error).responseData;
  if (typeof data !== "object" || data === null || !("error" in data)) return undefined;
  const message = (data as { error?: { message?: unknown } }).error?.message;
  return typeof message === "string" && message.trim() ? message.trim() : undefined;
}

/** Reads only the documented `error.details.fields` validation shape. */
export function getApiFieldErrors(error: unknown): Record<string, string[]> {
  const normalized = normalizeApiError(error);
  const data = normalized.responseData;
  if (typeof data !== "object" || data === null || !("error" in data)) return {};
  const details = (data as { error?: { details?: unknown } }).error?.details;
  if (typeof details !== "object" || details === null || !("fields" in details)) return {};
  const fields = (details as { fields?: unknown }).fields;
  if (typeof fields !== "object" || fields === null) return {};
  return Object.fromEntries(
    Object.entries(fields).flatMap(([field, messages]) =>
      Array.isArray(messages) && messages.every((message) => typeof message === "string") ? [[field, messages]] : [],
    ),
  );
}

/**
 * Converts untrusted English/technical field messages into safe Arabic while
 * preserving documented Arabic validation copy supplied by the Backend.
 */
export function getArabicApiFieldErrors(error: unknown, fieldMessages: Readonly<Record<string, string>> = {}): Record<string, string[]> {
  return Object.fromEntries(
    Object.entries(getApiFieldErrors(error)).map(([field, messages]) => [
      field,
      messages.map((message) => fieldMessages[field] ?? safeArabicMessage(message) ?? "القيمة المدخلة غير صالحة."),
    ]),
  );
}
