import { arabicApiErrorMessage } from "@/lib/api-client/error";

const genericFeaturedUpdateMessage = "حدث خطأ أثناء تحديث حالة التمييز. حاول مرة أخرى.";

/**
 * Maps a featured-toggle failure to copy that is safe to display in the Admin UI.
 * Transport diagnostics are deliberately never exposed to administrators.
 */
export function featuredUpdateErrorMessage(error: unknown): string | undefined {
  return arabicApiErrorMessage(error, {
    notFoundMessage: "لم يعد هذا العنصر موجودًا.",
    messages: {
      network: "تعذر الاتصال بالخادم. تحقق من الشبكة ثم أعد المحاولة.",
      statuses: {
        401: "انتهت الجلسة أو لا تملك صلاحية لتنفيذ هذا الإجراء.",
        403: "انتهت الجلسة أو لا تملك صلاحية لتنفيذ هذا الإجراء.",
        409: "تعذر تحديث حالة التمييز بسبب تعارض في البيانات. حدّث الصفحة ثم حاول مجددًا.",
        429: "عدد المحاولات كبير حاليًا. حاول مرة أخرى بعد قليل.",
        500: genericFeaturedUpdateMessage,
        502: genericFeaturedUpdateMessage,
        503: genericFeaturedUpdateMessage,
        504: genericFeaturedUpdateMessage,
      },
    },
    fallbackMessage: genericFeaturedUpdateMessage,
  });
}
