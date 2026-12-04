import assert from "node:assert/strict";
import test from "node:test";
import { AxiosError } from "axios";

import { arabicApiErrorMessage, getApiErrorCode, getArabicApiFieldErrors } from "@/lib/api-client/error";

function responseError(status: number, code = "VALIDATION_ERROR", details: Record<string, unknown> = {}) {
  return new AxiosError("Request failed with status code " + status, undefined, undefined, undefined, {
    config: {} as never,
    status,
    statusText: "Request failed",
    headers: {},
    data: { success: false, error: { code, details } },
  });
}

test("central Arabic error handling classifies server failures without implying validation", () => {
  assert.equal(arabicApiErrorMessage(responseError(400)), "تعذّر تنفيذ الطلب. يرجى التحقق من البيانات المدخلة.");
  assert.equal(arabicApiErrorMessage(responseError(401, "UNAUTHORIZED")), "انتهت الجلسة. سجّل الدخول مجددًا ثم أعد المحاولة.");
  assert.equal(arabicApiErrorMessage(responseError(403, "FORBIDDEN")), "لا تملك صلاحية لتنفيذ هذا الإجراء.");
  assert.equal(arabicApiErrorMessage(responseError(500, "INTERNAL_SERVER_ERROR")), "حدث خطأ في الخادم. يرجى المحاولة مرة أخرى لاحقًا.");
  assert.equal(arabicApiErrorMessage(responseError(503, "SERVICE_UNAVAILABLE")), "الخدمة غير متاحة مؤقتًا. يرجى المحاولة لاحقًا.");
  assert.equal(arabicApiErrorMessage(responseError(413, "PAYLOAD_TOO_LARGE")), "حجم البيانات المرسلة يتجاوز الحد المسموح.");
  assert.equal(arabicApiErrorMessage(responseError(429, "RATE_LIMITED")), "تم تجاوز عدد المحاولات المسموح بها. يرجى المحاولة لاحقًا.");
});

test("central Arabic error handling preserves documented conflicts and safe field placement", () => {
  const invalid = responseError(422, "VALIDATION_ERROR", { fields: { titleAr: ["Title must not be empty"] } });
  assert.deepEqual(getArabicApiFieldErrors(invalid), { titleAr: ["القيمة المدخلة غير صالحة."] });
  assert.equal(arabicApiErrorMessage(invalid), "يرجى تصحيح الحقول المعلَّمة ثم أعد المحاولة.");
  assert.equal(arabicApiErrorMessage(responseError(409, "ADMIN_EMAIL_ALREADY_EXISTS")), "البريد الإلكتروني مستخدم لحساب مشرف آخر.");
  assert.equal(arabicApiErrorMessage(responseError(409, "PUBLISHED_SLUG_IMMUTABLE")), "لا يمكن تعديل المعرّف النصي بعد النشر.");
  assert.equal(
    arabicApiErrorMessage(responseError(404, "CONTENT_NOT_FOUND"), { notFoundMessage: "تعذّر العثور على المنحة المطلوبة." }),
    "تعذّر العثور على المنحة المطلوبة.",
  );
  assert.equal(getApiErrorCode(responseError(400, "PUBLICATION_REQUIREMENTS_NOT_MET")), "PUBLICATION_REQUIREMENTS_NOT_MET");
});

test("central Arabic error handling distinguishes timeout from network failure", () => {
  const timeout = new AxiosError("timeout of 10000ms exceeded", "ECONNABORTED", {} as never, {} as never);
  const network = new AxiosError("Network Error", undefined, {} as never, {} as never);
  assert.equal(arabicApiErrorMessage(timeout), "استغرق الطلب وقتًا أطول من المتوقع.");
  assert.equal(arabicApiErrorMessage(network), "تعذّر الاتصال بالخادم. تحقق من اتصالك بالشبكة.");
});
