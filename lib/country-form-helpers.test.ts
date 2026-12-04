import test from "node:test";
import assert from "node:assert/strict";

import {
  COUNTRY_ADVANCED_FIELD_NAMES,
  COUNTRY_SECTION_ANCHORS,
  COUNTRY_SLUG_REGEX,
  countryCodeFromNames,
  lookupArabicCountrySlug,
  normalizeEnglishToSlug,
  resolveAutomaticCountryCode,
  resolveAutoCountrySlug,
  suggestCountrySeoDescription,
  suggestCountrySeoTitle,
} from "@/lib/country-form-helpers";
import { initialContentValues, toContentPatch, toContentPayload, validateContentValues } from "@/lib/content-form";
import type { Country, CountryStudyGuideSectionInput } from "@/lib/api-client/content";

test("lookupArabicCountrySlug maps common Arabic destinations reliably to lowercase valid slugs", () => {
  assert.equal(lookupArabicCountrySlug("مصر"), "egypt");
  assert.equal(lookupArabicCountrySlug("جمهورية مصر العربية"), "egypt");
  assert.equal(lookupArabicCountrySlug("ألمانيا"), "germany");
  assert.equal(lookupArabicCountrySlug("الإمارات العربية المتحدة"), "united-arab-emirates");
  assert.equal(lookupArabicCountrySlug("المملكة المتحدة"), "united-kingdom");
  assert.equal(lookupArabicCountrySlug("تركيا"), "turkey");
  assert.equal(lookupArabicCountrySlug("كوريا الجنوبية"), "south-korea");

  for (const sample of ["مصر", "ألمانيا", "الأردن", "ماليزيا", "تركيا"]) {
    const slug = lookupArabicCountrySlug(sample);
    assert.ok(slug && COUNTRY_SLUG_REGEX.test(slug));
  }
});

test("lookupArabicCountrySlug and normalizeEnglishToSlug return null rather than arbitrary invalid slugs when unmappable", () => {
  assert.equal(lookupArabicCountrySlug("وجهة غير معروفة تماما"), null);
  assert.equal(normalizeEnglishToSlug("مصر"), null);
  assert.equal(normalizeEnglishToSlug("a"), null);
  assert.equal(normalizeEnglishToSlug("   "), null);
  assert.equal(normalizeEnglishToSlug("United States & Canada"), "united-states-and-canada");
  assert.equal(normalizeEnglishToSlug("Czech Republic!!"), "czech-republic");
});

test("country codes are resolved only from matching catalogued Arabic or English names", () => {
  assert.equal(countryCodeFromNames({ nameAr: "الأردن" }), "JO");
  assert.equal(countryCodeFromNames({ nameEn: "Turkey" }), "TR");
  assert.equal(countryCodeFromNames({ nameAr: "الإمارات العربية المتحدة", nameEn: "United Arab Emirates" }), "AE");
  assert.equal(countryCodeFromNames({ nameAr: "الأردن", nameEn: "Turkey" }), null);
  assert.equal(countryCodeFromNames({ nameAr: "وجهة تجريبية" }), null);
});

test("automatic country-code updates preserve stored codes until the country identity changes", () => {
  assert.equal(resolveAutomaticCountryCode({ nameAr: "الأردن", identityChanged: true }), "JO");
  assert.equal(resolveAutomaticCountryCode({ nameEn: "Turkey", identityChanged: true }), "TR");
  assert.equal(resolveAutomaticCountryCode({ nameAr: "الأردن", currentCountryCode: "JO", identityChanged: false }), "JO");
  assert.equal(resolveAutomaticCountryCode({ nameAr: "وجهة تجريبية", currentCountryCode: "JO", identityChanged: true }), "");
});

test("resolveAutoCountrySlug prefers nameEn, falls back to Arabic dictionary, respects manual lock, and never alters Edit/Published slugs", () => {
  // Dictionary fallback on Create without English name
  assert.deepEqual(
    resolveAutoCountrySlug({
      nameAr: "مصر",
      nameEn: "",
      currentSlug: "",
      slugManuallyEdited: false,
      isEditMode: false,
      isPublished: false,
    }),
    { slug: "egypt", source: "dictionary" },
  );

  // Explicit English name overrides dictionary when not manually edited
  assert.deepEqual(
    resolveAutoCountrySlug({
      nameAr: "مصر",
      nameEn: "Arab Republic of Egypt",
      currentSlug: "egypt",
      slugManuallyEdited: false,
      isEditMode: false,
      isPublished: false,
    }),
    { slug: "arab-republic-of-egypt", source: "nameEn" },
  );

  // Manual override prevents automatic overwrite
  assert.deepEqual(
    resolveAutoCountrySlug({
      nameAr: "تركيا",
      nameEn: "Republic of Turkey",
      currentSlug: "study-in-turkey",
      slugManuallyEdited: true,
      isEditMode: false,
      isPublished: false,
    }),
    { slug: "study-in-turkey", source: "manual" },
  );

  // Edit mode never auto-alters existing slug
  assert.deepEqual(
    resolveAutoCountrySlug({
      nameAr: "ألمانيا",
      nameEn: "Federal Republic of Germany",
      currentSlug: "germany",
      slugManuallyEdited: false,
      isEditMode: true,
      isPublished: false,
    }),
    { slug: "germany", source: "locked" },
  );

  // Published record slug stays strictly locked
  assert.deepEqual(
    resolveAutoCountrySlug({
      nameAr: "الأردن",
      nameEn: "Hashemite Kingdom of Jordan",
      currentSlug: "jordan",
      slugManuallyEdited: false,
      isEditMode: true,
      isPublished: true,
    }),
    { slug: "jordan", source: "locked" },
  );

  // Unreliable Arabic name without English input yields empty fallback prompt state
  assert.deepEqual(
    resolveAutoCountrySlug({
      nameAr: "كازاخستان",
      nameEn: "",
      currentSlug: "",
      slugManuallyEdited: false,
      isEditMode: false,
      isPublished: false,
    }),
    { slug: "", source: "none" },
  );
});

test("SEO suggestions derive clean Arabic metadata without exceeding backend field limits", () => {
  assert.equal(suggestCountrySeoTitle("تركيا"), "الدراسة في تركيا");
  assert.equal(suggestCountrySeoTitle("   "), "");

  const longIntro = "تعد تركيا واحدة من أبرز الوجهات الدراسية ".repeat(15);
  const desc = suggestCountrySeoDescription(longIntro);
  assert.ok(desc.length > 0 && desc.length <= 280);
});

test("Country Create works without English fields and Edit PATCH preserves hidden English fields", () => {
  const createValues = initialContentValues("countries");
  createValues.nameAr = "ماليزيا";
  createValues.slug = "malaysia";
  createValues.introductionAr = "وجهة تعليمية متقدمة في آسيا.";
  createValues.detailsAr = "تضم جامعات معترفًا بها دوليًا وتكاليف معيشة مناسبة.";

  assert.deepEqual(validateContentValues("countries", createValues), {});
  const createPayload = toContentPayload("countries", createValues);
  assert.equal(createPayload.nameEn, undefined);
  assert.equal(createPayload.slug, "malaysia");

  const stored: Country = {
    id: "0fdabb18-6aa3-4b91-9e78-8157ddc2ad51",
    slug: "jordan",
    featured: true,
    publishedAt: "2026-01-12T08:00:00.000Z",
    seoTitleAr: "عنوان محفوظ مسبقًا",
    seoDescriptionAr: "وصف محفوظ مسبقًا",
    nameAr: "الأردن",
    nameEn: "Jordan",
    introductionAr: "مقدمة عربية",
    introductionEn: "Stored English intro",
    detailsAr: "تفاصيل عربية",
    detailsEn: "Stored English details",
    imageUrl: "https://example.com/jordan.jpg",
    imageAltAr: "الأردن",
    imageAltEn: "Jordan EN",
    overviewImageUrl: null,
    overviewImageAltAr: null,
    studyLanguageAr: "العربية والإنجليزية",
    tuitionSummaryAr: null,
    admissionSummaryAr: null,
    applicationDatesSummaryAr: null,
    status: "PUBLISHED",
    createdAt: "2026-01-10T09:00:00.000Z",
    updatedAt: "2026-02-12T09:00:00.000Z",
  };

  const editValues = initialContentValues("countries", stored);
  editValues.studyLanguageAr = "العربية والإنجليزية في التخصصات الطبية";
  const patch = toContentPatch("countries", editValues, stored);
  assert.deepEqual(patch, { studyLanguageAr: "العربية والإنجليزية في التخصصات الطبية" });
  assert.equal("studyGuideSections" in patch, false);
  assert.equal("slug" in patch, false);
  assert.equal("seoTitleAr" in patch, false);
  assert.equal("introductionEn" in patch, false);
  assert.ok(COUNTRY_ADVANCED_FIELD_NAMES.has("slug"));
});

test("Optional Country cover fields are omitted when empty and image-only values remain valid", () => {
  const values = initialContentValues("countries");
  Object.assign(values, {
    nameAr: "ماليزيا",
    slug: "malaysia",
    introductionAr: "وجهة تعليمية متقدمة في آسيا.",
    detailsAr: "تضم جامعات معترفًا بها دوليًا وتكاليف معيشة مناسبة.",
  });

  assert.equal(validateContentValues("countries", values).imageAltAr, undefined);
  const payload = toContentPayload("countries", values);
  assert.equal("imageUrl" in payload, false);
  assert.equal("imageAltAr" in payload, false);
  assert.equal(payload.countryCode, null);

  values.imageUrl = "https://example.com/malaysia.jpg";
  assert.equal(validateContentValues("countries", values).imageAltAr, undefined);

});

test("Country ISO code is persisted through the documented nullable countryCode field", () => {
  const values = initialContentValues("countries");
  values.countryCode = "JO";
  assert.equal(toContentPayload("countries", values).countryCode, "JO");
});

test("Country study-guide sections round-trip through the atomic Country payload", () => {
  const stored: Country = {
    id: "0fdabb18-6aa3-4b91-9e78-8157ddc2ad51", slug: "jordan", featured: false, publishedAt: null, seoTitleAr: null, seoDescriptionAr: null,
    nameAr: "الأردن", nameEn: null, introductionAr: "مقدمة", introductionEn: null, detailsAr: "تفاصيل", detailsEn: null,
    imageUrl: null, imageAltAr: null, imageAltEn: null, overviewImageUrl: null, overviewImageAltAr: null,
    studyLanguageAr: null, tuitionSummaryAr: null, admissionSummaryAr: null, applicationDatesSummaryAr: null,
    studyGuideSections: [
      { id: "1", section: "ACADEMIC_SYSTEM", titleAr: "نظام الدراسة والتخصصات", bodyAr: "محتوى النظام", displayOrder: 1 },
      { id: "2", section: "ADMISSION_DOCUMENTS", titleAr: "القبول والوثائق المطلوبة", bodyAr: "محتوى القبول", displayOrder: 2 },
      { id: "3", section: "COSTS_STUDENT_LIFE", titleAr: "التكاليف والحياة الطلابية", bodyAr: "محتوى التكاليف", displayOrder: 3 },
    ],
    status: "DRAFT", createdAt: "2026-01-10T09:00:00.000Z", updatedAt: "2026-02-12T09:00:00.000Z",
  };
  const values = initialContentValues("countries", stored);
  assert.deepEqual(toContentPayload("countries", values).studyGuideSections, [
    { section: "ACADEMIC_SYSTEM", contentAr: "محتوى النظام" },
    { section: "ADMISSION_DOCUMENTS", contentAr: "محتوى القبول" },
    { section: "COSTS_STUDENT_LIFE", contentAr: "محتوى التكاليف" },
  ]);

  const sections = values.studyGuideSections as CountryStudyGuideSectionInput[];
  sections[1] = { ...sections[1], contentAr: "محتوى قبول محدّث" };
  assert.deepEqual(toContentPatch("countries", values, stored), {
    studyGuideSections: [
      { section: "ACADEMIC_SYSTEM", contentAr: "محتوى النظام" },
      { section: "ADMISSION_DOCUMENTS", contentAr: "محتوى قبول محدّث" },
      { section: "COSTS_STUDENT_LIFE", contentAr: "محتوى التكاليف" },
    ],
  });
});

test("COUNTRY_SECTION_ANCHORS exposes the integrated study-guide group", () => {
  assert.equal(COUNTRY_SECTION_ANCHORS.length, 5);
  assert.deepEqual(
    COUNTRY_SECTION_ANCHORS.map((item) => item.id),
    [
      "country-group-basic",
      "country-group-student-facts",
      "country-group-study-guide",
      "country-group-media",
      "country-group-publishing",
    ],
  );
});

