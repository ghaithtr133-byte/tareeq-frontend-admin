import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

function source(path: string) {
  return readFileSync(path, "utf8");
}

test("custom dialogs share outside dismissal and block it during critical mutations", () => {
  const backdrop = source("components/ui/dialog-backdrop.tsx");
  assert.match(backdrop, /event\.target === event\.currentTarget && !dismissDisabled/);

  const hardDelete = source("components/content/content-hard-delete-dialog.tsx");
  assert.match(hardDelete, /<DialogBackdrop[\s\S]*dismissDisabled=\{pending\}/);

  const articleForm = source("components/content/content-form-page.tsx");
  assert.equal((articleForm.match(/<DialogBackdrop/g) ?? []).length, 2);

  for (const path of [
    "components/universities/academic-majors-management-page.tsx",
    "components/universities/cities-management-page.tsx",
  ]) {
    const page = source(path);
    assert.match(page, /onDismiss=\{requestClose\}/);
    assert.match(page, /dismissDisabled=\{isSaving\}/);
    assert.match(page, /dismissDisabled=\{remove\.isPending\}/);
  }

  const faq = source("components/faqs/faq-page.tsx");
  assert.match(faq, /dismissDisabled=\{remove\.isPending\}/);

  const submission = source("components/submissions/submission-delete-dialog.tsx");
  assert.match(submission, /event\.target === event\.currentTarget && canDismiss\(\)/);

  for (const path of [
    "components/content/scholarship-options-modal.tsx",
    "components/universities/study-languages-modal.tsx",
  ]) {
    const modal = source(path);
    assert.match(modal, /onClick=\{\(\) => !pending && onClose\(\)\}/);
    assert.match(modal, /onClick=\{\(event\) => event\.stopPropagation\(\)\}/);
  }
});
