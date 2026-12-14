import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import test from "node:test";

const source = readFileSync(
  join(process.cwd(), "components/layout/admin-shell.tsx"),
  "utf8",
);
const dialogStart = source.indexOf("ref={profileDialogRef}");
const dialogSource = source.slice(dialogStart);
const profileFormSource = readFileSync(join(process.cwd(), "components/account/profile-name-form.tsx"), "utf8");

test("TA-100: Profile Dialog is bounded by the dynamic viewport and scrolls only its content", () => {
  assert.ok(dialogStart > -1);
  assert.match(dialogSource, /100dvh-env\(safe-area-inset-top\)-env\(safe-area-inset-bottom\)/);
  assert.match(dialogSource, /overflow-hidden/);
  assert.match(profileFormSource, /overflow-y-auto overscroll-contain/);
  assert.match(profileFormSource, /<footer className="shrink-0 border-t/);
  assert.match(profileFormSource, /pb-\[max\(0\.875rem,env\(safe-area-inset-bottom\)\)\]/);
});

test("TA-86: Profile action controls fit narrow screens and save only a validated changed name", () => {
  assert.match(profileFormSource, /flex flex-col gap-2\.5 sm:flex-row/);
  assert.match(profileFormSource, /grid w-full gap-2 sm:flex sm:w-auto/);
  assert.match(profileFormSource, /حفظ التغييرات/);
  assert.match(profileFormSource, /mutation\.isPending \|\| !changed/);
  assert.doesNotMatch(profileFormSource, /حفظ التغييرات غير متاح/);
  assert.match(profileFormSource, /w-full.*sm:w-auto/);
  assert.match(profileFormSource, /إغلاق/);
});

test("TA-100: Long email values retain LTR direction, wrapping, and an accessible full value", () => {
  assert.match(profileFormSource, /dir="ltr"/);
  assert.match(profileFormSource, /title=\{user\.email\}/);
  assert.match(profileFormSource, /aria-label=\{`البريد الإلكتروني: \$\{user\.email\}`\}/);
  assert.match(profileFormSource, /min-w-0 break-all text-left font-mono/);
});

test("TA-100: Native dialog focus and Escape behavior remain intact with restoration to account control", () => {
  assert.match(source, /profileCloseButtonRef\.current\?\.focus\(\)/);
  assert.match(source, /accountButtonRef\.current\?\.focus\(\)/);
  assert.match(source, /ref=\{accountButtonRef\}[\s\S]{0,400}aria-label=\{`قائمة الحساب:/);
  assert.match(dialogSource, /onCancel=\{\(event\) => \{/);
  assert.match(dialogSource, /event\.preventDefault\(\);\s*closeProfileDialog\(\)/);
});

test("TA-112: A closed Profile Dialog retains the browser's hidden display and React state controls its lifecycle", () => {
  assert.match(dialogSource, /className="m-auto open:flex/);
  assert.doesNotMatch(dialogSource, /className="m-auto flex/);
  assert.match(source, /function closeProfileDialog\(\) \{\s*if \(!profileSavePending\) setProfileDialogOpen\(false\);\s*\}/);
  assert.match(dialogSource, /onClose=\{\(\) => setProfileDialogOpen\(false\)\}/);
  assert.match(dialogSource, /onCancel=\{\(event\) => \{\s*event\.preventDefault\(\);\s*closeProfileDialog\(\);/);
  assert.match(dialogSource, /onMouseDown=\{\(event\) => \{\s*if \(event\.target === event\.currentTarget\) closeProfileDialog\(\);/);
  assert.match(source, /onPendingChange=\{setProfileSavePending\}/);
});
