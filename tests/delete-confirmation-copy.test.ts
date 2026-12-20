import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

function source(path: string) {
  return readFileSync(path, "utf8");
}

test("simple Admin deletions share concise Arabic confirmation copy", () => {
  const dialog = source("components/ui/delete-confirmation-dialog.tsx");
  assert.match(dialog, /return `حذف \$\{resourceLabel\}؟`/);
  assert.match(dialog, /return `هل أنت متأكد من حذف \$\{resourceLabel\} «\$\{resourceName\}»؟ لا يمكن التراجع عن هذا الإجراء/);
  assert.match(dialog, /تأكيد الحذف/);
  assert.match(dialog, /إلغاء/);

  for (const path of [
    "components/universities/cities-management-page.tsx",
    "components/universities/academic-majors-management-page.tsx",
    "components/faqs/faq-page.tsx",
    "components/content/detail-collection-manager.tsx",
  ]) {
    assert.match(source(path), /DeleteConfirmationDialog/, path);
  }
  assert.doesNotMatch(source("components/content/detail-collection-manager.tsx"), /window\.confirm/);
});

test("specialized hard-delete and submission dialogs retain accurate permanent-delete wording", () => {
  const hardDelete = source("components/content/content-hard-delete-dialog.tsx");
  const submissionDelete = source("components/submissions/submission-delete-dialog.tsx");
  assert.match(hardDelete, /deleteConfirmationTitle\(label\)/);
  assert.match(hardDelete, /permanentDeleteDescription\(label, record\.nameAr\)/);
  assert.match(hardDelete, /requiresConfirmation \? "تأكيد الحذف النهائي" : "تأكيد الحذف"/);
  assert.match(submissionDelete, /حذف \{label\}؟/);
  assert.match(submissionDelete, /هل أنت متأكد من حذف \{label\} المرسل من «\{record\.fullName\}»؟ لا يمكن/);
});

test("directory deletion does not invent relationship restrictions from a generic conflict", () => {
  const cities = source("components/universities/cities-management-page.tsx");
  const majors = source("components/universities/academic-majors-management-page.tsx");
  assert.doesNotMatch(cities, /لا يمكن حذف هذه المدينة لأنها مرتبطة/);
  assert.doesNotMatch(majors, /لا يمكن حذف هذا التخصص لأنه مرتبط/);
});
