import { normalizeApiError } from "@/lib/api-client/error";

const genericFeaturedUpdateMessage = "حدث خطأ أثناء تحديث حالة التمييز. حاول مرة أخرى.";

function trustedArabicMessage(responseData: unknown) {
  if (typeof responseData !== "object" || responseData === null || !("error" in responseData)) return undefined;
  const message = (responseData as { error?: { message?: unknown } }).error?.message;
  if (typeof message !== "string") return undefined;

  const trimmed = message.trim();
  return trimmed.length > 0 && trimmed.length <= 240 && /^[\u0600-\u06FF0-9٠-٩\s،؛؟!.,:()\-]+$/u.test(trimmed)
    ? trimmed
    : undefined;
}

/**
 * Maps a featured-toggle failure to copy that is safe to display in the Admin UI.
 * Transport diagnostics are deliberately never exposed to administrators.
 */
export function featuredUpdateErrorMessage(error: unknown): string | undefined {
  const normalized = normalizeApiError(error);
  if (normalized.kind === "cancelled") return undefined;

  const backendMessage = trustedArabicMessage(normalized.responseData);
  if (backendMessage) return backendMessage;

  if (normalized.kind === "network") {
    return "تعذر الاتصال بالخادم. تحقق من الشبكة ثم أعد المحاولة.";
  }

  switch (normalized.status) {
    case 401:
    case 403:
      return "انتهت الجلسة أو لا تملك صلاحية لتنفيذ هذا الإجراء.";
    case 404:
      return "لم يعد هذا العنصر موجودًا.";
    case 409:
      return "تعذر تحديث حالة التمييز بسبب تعارض في البيانات. حدّث الصفحة ثم حاول مجددًا.";
    case 429:
      return "عدد المحاولات كبير حاليًا. حاول مرة أخرى بعد قليل.";
    case 500:
    case 502:
    case 503:
    case 504:
      return genericFeaturedUpdateMessage;
    default:
      return genericFeaturedUpdateMessage;
  }
}
