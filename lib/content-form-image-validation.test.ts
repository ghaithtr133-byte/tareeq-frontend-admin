import assert from "node:assert/strict";
import test from "node:test";

import { countryCoverPublicationError, initialContentValues, validateContentValues } from "@/lib/content-form";

test("Country publication accepts each cover field independently and requires one only when published", () => {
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
  assert.equal(validateContentValues("countries", invalidUrl).imageUrl, "أدخل رابطًا صالحًا.");
});

test("Country PATCH validation uses final values, including persisted cover data and an explicit clear", () => {
  const persisted = initialContentValues("countries");
  Object.assign(persisted, {
    status: "PUBLISHED",
    imageUrl: "https://example.com/persisted-cover.jpg",
    imageAltAr: "غلاف محفوظ",
  });
  assert.equal(validateContentValues("countries", persisted).countryCover, undefined);

  persisted.imageUrl = "";
  persisted.imageAltAr = "";
  assert.equal(validateContentValues("countries", persisted).countryCover, countryCoverPublicationError);
});

test("overview and non-Country image alt validation remain conditional on an image", () => {
  const country = initialContentValues("countries");
  country.overviewImageUrl = "https://example.com/overview.jpg";
  assert.equal(validateContentValues("countries", country).overviewImageAltAr, "يرجى إدخال النص البديل للصورة.");

  const university = initialContentValues("universities");
  university.logoUrl = "https://example.com/logo.svg";
  assert.equal(validateContentValues("universities", university).logoAltAr, "يرجى إدخال النص البديل للصورة.");

  const article = initialContentValues("articles");
  article.coverImageUrl = "https://example.com/cover.jpg";
  assert.equal(validateContentValues("articles", article).coverImageAltAr, "يرجى إدخال النص البديل للصورة.");
});
