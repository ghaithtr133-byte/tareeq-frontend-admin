import assert from "node:assert/strict";
import test from "node:test";

import { featuredUpdateErrorMessage } from "@/lib/content-featured-error";

function httpError(status: number, message?: string) {
  return {
    isAxiosError: true,
    message: `Request failed with status code ${status}`,
    response: { status, data: message ? { error: { message } } : {} },
    toJSON: () => ({}),
  };
}

test("featured update failures use safe Arabic messages instead of transport diagnostics", () => {
  assert.equal(featuredUpdateErrorMessage(httpError(401)), "انتهت الجلسة أو لا تملك صلاحية لتنفيذ هذا الإجراء.");
  assert.equal(featuredUpdateErrorMessage(httpError(403)), "انتهت الجلسة أو لا تملك صلاحية لتنفيذ هذا الإجراء.");
  assert.equal(featuredUpdateErrorMessage(httpError(404)), "لم يعد هذا العنصر موجودًا.");
  assert.equal(featuredUpdateErrorMessage(httpError(409)), "تعذر تحديث حالة التمييز بسبب تعارض في البيانات. حدّث الصفحة ثم حاول مجددًا.");
  assert.equal(featuredUpdateErrorMessage(httpError(429)), "عدد المحاولات كبير حاليًا. حاول مرة أخرى بعد قليل.");
  assert.equal(featuredUpdateErrorMessage(httpError(500)), "حدث خطأ أثناء تحديث حالة التمييز. حاول مرة أخرى.");
  assert.equal(featuredUpdateErrorMessage(httpError(502)), "حدث خطأ أثناء تحديث حالة التمييز. حاول مرة أخرى.");
  assert.equal(featuredUpdateErrorMessage(httpError(503)), "حدث خطأ أثناء تحديث حالة التمييز. حاول مرة أخرى.");
  assert.equal(featuredUpdateErrorMessage(httpError(504)), "حدث خطأ أثناء تحديث حالة التمييز. حاول مرة أخرى.");
});

test("featured update failures allow only a bounded Arabic Backend message", () => {
  assert.equal(featuredUpdateErrorMessage(httpError(409, "تعذر التحديث لأن السجل تغيّر.")), "تعذر التحديث لأن السجل تغيّر.");
  assert.equal(featuredUpdateErrorMessage(httpError(500, "Request failed with status code 500")), "حدث خطأ أثناء تحديث حالة التمييز. حاول مرة أخرى.");
});

test("featured update network failures have a safe connection message", () => {
  const error = { isAxiosError: true, message: "timeout of 10000ms exceeded", request: {} };
  assert.equal(featuredUpdateErrorMessage(error), "تعذر الاتصال بالخادم. تحقق من الشبكة ثم أعد المحاولة.");
});
