export function scholarshipFieldErrorMessage(field: string, message: string | undefined): string {
  if (field === "summaryAr") return "الوصف المختصر للمنحة مطلوب عند النشر.";
  if (field === "studyLevel") return "يرجى اختيار مستوى دراسي مفعّل.";
  if (field === "fundingType") return "يرجى اختيار نوع تمويل مفعّل.";
  if (message && /[\u0600-\u06ff]/.test(message)) return message;
  return "القيمة المدخلة غير صالحة.";
}
