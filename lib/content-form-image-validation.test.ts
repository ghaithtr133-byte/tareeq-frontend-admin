import assert from "node:assert/strict";
import test from "node:test";

import { countryCoverPublicationError, imagePublicationError, initialContentValues, validateContentValues } from "@/lib/content-form";

test("Country publication accepts each cover field independently and requires one only when published", () => {
  assert.equal(countryCoverPublicationError, "يرجى اختيار صورة أو إدخال النص البديل قبل النشر.");
  const coverCases = [
    { imageUrl: "", imageAltAr: "", publicationError: countryCoverPublicationError },
    { imageUrl: "https://example.com/cover.jpg", imageAltAr: "", publicationError: undefined },
    { imageUrl: "", imageAltAr: "صورة غلاف الدولة", publicationError: undefined },
    { imageUrl: "https://example.com/cover.jpg", imageAltAr: "صورة غلاف الدولة", publicationError: undefined },
  ];

  for (const cover of coverCases) {
    const draft = initialContentValues("countries");
    Object.assign(draft, cover, { status: "DRAFT" });
    assert.equal(validateContentValues("countries", draft).countryCover, undefined);
    assert.equal(validateContentValues("countries", draft).imageAltAr, undefined);

    const published = initialContentValues("countries");
    Object.assign(published, cover, { status: "PUBLISHED" });
    assert.equal(validateContentValues("countries", published).countryCover, cover.publicationError);
    assert.equal(validateContentValues("countries", published).imageAltAr, undefined);
  }

  const invalidUrl = initialContentValues("countries");
  Object.assign(invalidUrl, { status: "PUBLISHED", imageUrl: "not-a-url" });
  assert.equal(validateContentValues("countries", invalidUrl).imageUrl, "رابط الصورة المحفوظ غير صالح.");
});

test("Country PATCH validation uses final values and preserves the documented existing-PUBLISHED exception", () => {
  const persisted = initialContentValues("countries");
  Object.assign(persisted, {
    status: "PUBLISHED",
    imageUrl: "https://example.com/persisted-cover.jpg",
    imageAltAr: "غلاف محفوظ",
  });
  assert.equal(validateContentValues("countries", persisted, { publicationBaselineStatus: "PUBLISHED" }).countryCover, undefined);

  persisted.imageUrl = "";
  persisted.imageAltAr = "";
  assert.equal(validateContentValues("countries", persisted, { publicationBaselineStatus: "PUBLISHED" }).countryCover, undefined);
  assert.equal(validateContentValues("countries", persisted, { publicationBaselineStatus: "DRAFT" }).countryCover, countryCoverPublicationError);
});

test("deployed primary-image rules are shared by Universities, Scholarships, Services, and Articles", () => {
  const resources = [
    ["universities", "imageUrl", "imageAltAr"],
    ["scholarships", "imageUrl", "imageAltAr"],
    ["services", "imageUrl", "imageAltAr"],
    ["articles", "coverImageUrl", "coverImageAltAr"],
  ] as const;

  for (const [resource, imageField, altField] of resources) {
    const missing = initialContentValues(resource);
    missing.status = "PUBLISHED";
    assert.equal(validateContentValues(resource, missing).imagePublication, imagePublicationError);

    const imageOnly = initialContentValues(resource);
    Object.assign(imageOnly, { status: "PUBLISHED", [imageField]: "https://example.com/image.jpg" });
    assert.equal(validateContentValues(resource, imageOnly).imagePublication, undefined);

    const altOnly = initialContentValues(resource);
    Object.assign(altOnly, { status: "PUBLISHED", [altField]: "وصف الصورة" });
    assert.equal(validateContentValues(resource, altOnly).imagePublication, undefined);

    const pending = initialContentValues(resource);
    pending.status = "PUBLISHED";
    assert.equal(
      validateContentValues(resource, pending, { pendingImageFields: new Set([imageField]) }).imagePublication,
      undefined,
    );
  }
});

test("optional secondary and other resource image fields do not invent an undocumented alt-text requirement", () => {
  const country = initialContentValues("countries");
  country.overviewImageUrl = "https://example.com/overview.jpg";
  assert.equal(validateContentValues("countries", country).overviewImageAltAr, undefined);

  const university = initialContentValues("universities");
  university.logoUrl = "https://example.com/logo.svg";
  assert.equal(validateContentValues("universities", university).logoAltAr, undefined);

  const article = initialContentValues("articles");
  article.coverImageUrl = "https://example.com/cover.jpg";
  assert.equal(validateContentValues("articles", article).coverImageAltAr, undefined);
});

test("a locally selected country cover satisfies the published pre-upload requirement", () => {
  const values = initialContentValues("countries");
  values.status = "PUBLISHED";
  assert.equal(
    validateContentValues("countries", values, { pendingImageFields: new Set(["imageUrl"]) }).countryCover,
    undefined,
  );
});
