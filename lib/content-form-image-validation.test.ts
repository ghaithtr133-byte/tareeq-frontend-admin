import assert from "node:assert/strict";
import test from "node:test";

import { initialContentValues, validateContentValues } from "@/lib/content-form";

test("image alternative text is conditional on its corresponding image across content forms", () => {
  const country = initialContentValues("countries");
  assert.equal(validateContentValues("countries", country).imageAltAr, undefined);
  country.overviewImageUrl = "https://example.com/overview.jpg";
  assert.equal(validateContentValues("countries", country).overviewImageAltAr, "يرجى إدخال النص البديل للصورة.");

  const university = initialContentValues("universities");
  university.logoUrl = "https://example.com/logo.svg";
  assert.equal(validateContentValues("universities", university).logoAltAr, "يرجى إدخال النص البديل للصورة.");

  const article = initialContentValues("articles");
  article.coverImageUrl = "https://example.com/cover.jpg";
  assert.equal(validateContentValues("articles", article).coverImageAltAr, "يرجى إدخال النص البديل للصورة.");
});
