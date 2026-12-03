import { arabicApiErrorMessage } from "@/lib/api-client/error";

/** Maps a nested validation path to the form control that can display it. */
export function contentErrorFieldName(field: string): string {
  return field.split(/[.[\]]/, 1)[0] || field;
}

/** Provides Arabic save feedback while preserving an Arabic message supplied by the documented API envelope. */
export function contentSaveErrorMessage(error: unknown, fieldErrors: Record<string, string[]>): string | undefined {
  if (error instanceof Error && error.message === "لا توجد تغييرات للحفظ.") return error.message;
  if (Object.keys(fieldErrors).length) return undefined;
  return arabicApiErrorMessage(error, {
    notFoundMessage: "تعذّر العثور على السجل المطلوب. حدّث الصفحة قبل إعادة الحفظ.",
    fallbackMessage: "تعذّر حفظ التغييرات. لم تُفقد بيانات النموذج؛ حاول مرة أخرى.",
  }) ?? "تعذّر حفظ التغييرات. لم تُفقد بيانات النموذج؛ حاول مرة أخرى.";
}
