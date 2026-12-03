import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import test from "node:test";

test("Scholarship edit page no longer renders or references legacy detail-item management", () => {
  const source = readFileSync(join(process.cwd(), "components", "content", "scholarship-form-page.tsx"), "utf8");
  assert.doesNotMatch(source, /DetailCollectionManager|scholarship-detail-items|تفاصيل إضافية مرتبطة/);
  assert.match(source, /summaryAr|الوصف المختصر للمنحة/);
  assert.match(source, /requirementsAr/);
});
