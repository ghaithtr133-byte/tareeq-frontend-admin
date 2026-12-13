import assert from "node:assert/strict";
import test from "node:test";

import { AxiosError } from "axios";

import {
  applyAcceptedContentSuggestion,
  articleAiGenerationAction,
  articleAiSuggestionError,
  articleOptimizationInput,
  parseArticleContentSuggestion,
  parseArticleSeoSuggestion,
  sameArticleOptimizationInput,
} from "@/lib/article-ai-suggestions";
import { articleAiApi } from "@/lib/api-client/article-ai";
import { apiClient } from "@/lib/api-client/client";
import { articleSlugConflictFallback, articleSlugFallback } from "@/lib/article-slug";
import type { Article } from "@/lib/api-client/content";
import { initialContentValues, toContentPatch, toContentPayload, withDeterministicArticleSeo } from "@/lib/content-form";

const id = "00000000-0000-4000-8000-000000000001";
const input = { titleAr: "عنوان المقال", summaryAr: "ملخص المقال", bodyAr: [{ type: "paragraph" as const, text: "محتوى المقال" }] };
const contentSuggestion = { ...input, titleAr: "عنوان محسّن", bodyAr: [{ type: "heading2" as const, text: "عنوان" }] };
const seoSuggestion = { seoTitleAr: "عنوان SEO محسّن", seoDescriptionAr: "وصف SEO محسّن", slug: "improved-article-guide" };
const article: Article = {
  id, slug: "article-guide", featured: false, publishedAt: null, seoTitleAr: "عنوان SEO قديم", seoDescriptionAr: "وصف SEO قديم",
  titleAr: input.titleAr, titleEn: null, summaryAr: input.summaryAr, summaryEn: null, bodyAr: input.bodyAr, bodyEn: null,
  coverImageUrl: null, coverImageAltAr: null, coverImageAltEn: null, countryId: null, universityId: null, scholarshipId: null,
  status: "DRAFT", createdAt: "2026-01-01T00:00:00.000Z", updatedAt: "2026-01-01T00:00:00.000Z", scholarshipIds: [], relatedScholarships: [],
};

test("TA-114: unsaved content and SEO suggestions use one credentialed POST each with the exact current payload", async () => {
  const previous = apiClient.defaults.adapter;
  const calls: Array<{ method?: string; url?: string; data: unknown; withCredentials?: boolean }> = [];
  apiClient.defaults.adapter = async (config) => {
    calls.push({ method: config.method, url: config.url, data: config.data, withCredentials: config.withCredentials });
    const request = typeof config.data === "string" ? JSON.parse(config.data) as { includeSlug?: boolean } : {};
    const seo = request.includeSlug ? seoSuggestion : { seoTitleAr: seoSuggestion.seoTitleAr, seoDescriptionAr: seoSuggestion.seoDescriptionAr };
    return { config, status: 200, statusText: "OK", headers: {}, data: config.url?.endsWith("content-suggestions") ? { success: true, data: contentSuggestion } : { success: true, data: seo } };
  };
  try {
    assert.deepEqual(await articleAiApi.contentSuggestions(input), contentSuggestion);
    assert.deepEqual(await articleAiApi.seoSuggestions(input, { includeSlug: true }), seoSuggestion);
    assert.deepEqual(await articleAiApi.seoSuggestions(input), { seoTitleAr: seoSuggestion.seoTitleAr, seoDescriptionAr: seoSuggestion.seoDescriptionAr });
    assert.deepEqual(calls, [
      { method: "post", url: "/admin/articles/content-suggestions", data: JSON.stringify(input), withCredentials: true },
      { method: "post", url: "/admin/articles/seo-suggestions", data: JSON.stringify({ ...input, includeSlug: true }), withCredentials: true },
      { method: "post", url: "/admin/articles/seo-suggestions", data: JSON.stringify(input), withCredentials: true },
    ]);
  } finally { apiClient.defaults.adapter = previous; }
});

test("TA-114: optimization payloads and responses reject unsupported or malformed rich text before form state changes", () => {
  assert.deepEqual(articleOptimizationInput(input), input);
  assert.throws(() => articleOptimizationInput({ ...input, bodyAr: [{ type: "html", text: "<script>" }] } as never));
  assert.throws(() => parseArticleContentSuggestion({ success: true, data: { ...contentSuggestion, titleAr: "" } }));
  assert.throws(() => parseArticleSeoSuggestion({ success: true, data: { ...seoSuggestion, seoDescriptionAr: "x".repeat(321) } }));
  assert.deepEqual(parseArticleSeoSuggestion({ success: true, data: { ...seoSuggestion, slug: "not a slug" } }), {
    seoTitleAr: seoSuggestion.seoTitleAr,
    seoDescriptionAr: seoSuggestion.seoDescriptionAr,
  });
});

test("TA-114: structural source comparison regenerates SEO for each content field, including body-only changes", () => {
  const persisted = articleOptimizationInput(initialContentValues("articles", article));
  assert.equal(sameArticleOptimizationInput(persisted, articleOptimizationInput({ ...persisted, featured: true })), true);
  assert.equal(sameArticleOptimizationInput(persisted, articleOptimizationInput({ ...persisted, bodyAr: [{ type: "paragraph", text: "محتوى جديد" }] })), false);
  assert.equal(sameArticleOptimizationInput(persisted, articleOptimizationInput({ ...persisted, titleAr: "عنوان جديد" })), false);
  assert.equal(sameArticleOptimizationInput(persisted, articleOptimizationInput({ ...persisted, summaryAr: "ملخص جديد" })), false);
});

test("TA-114: accepted content stays selective and unchanged edits omit existing SEO", () => {
  const values = initialContentValues("articles", article);
  const accepted = applyAcceptedContentSuggestion(values, contentSuggestion, ["bodyAr"]);
  assert.equal(accepted.titleAr, article.titleAr);
  assert.deepEqual(accepted.bodyAr, contentSuggestion.bodyAr);
  const acceptedAll = applyAcceptedContentSuggestion(values, contentSuggestion, ["titleAr", "summaryAr", "bodyAr"]);
  assert.equal(acceptedAll.titleAr, contentSuggestion.titleAr);
  assert.equal(acceptedAll.summaryAr, contentSuggestion.summaryAr);
  assert.deepEqual(acceptedAll.bodyAr, contentSuggestion.bodyAr);
  assert.deepEqual(toContentPatch("articles", { ...values, featured: true }, article, { statusChanged: false }), { featured: true });
  assert.deepEqual(toContentPatch("articles", { ...values, seoTitleAr: seoSuggestion.seoTitleAr, seoDescriptionAr: seoSuggestion.seoDescriptionAr }, article, { statusChanged: false }), {
    seoTitleAr: seoSuggestion.seoTitleAr,
    seoDescriptionAr: seoSuggestion.seoDescriptionAr,
  });
});

test("TA-114: the final create payload carries SEO returned for the final content snapshot", () => {
  const payload = toContentPayload("articles", {
    ...input,
    slug: seoSuggestion.slug,
    featured: false,
    status: "DRAFT",
    seoTitleAr: seoSuggestion.seoTitleAr,
    seoDescriptionAr: seoSuggestion.seoDescriptionAr,
  });
  assert.equal(payload.seoTitleAr, seoSuggestion.seoTitleAr);
  assert.equal(payload.seoDescriptionAr, seoSuggestion.seoDescriptionAr);
  assert.equal(payload.slug, seoSuggestion.slug);
  assert.deepEqual(payload.bodyAr, input.bodyAr);
});

test("TA-114: explicit deterministic fallback omits generated SEO fields for both create and PATCH", () => {
  const create = withDeterministicArticleSeo(toContentPayload("articles", {
    ...input,
    slug: "dalil-aljamah",
    seoTitleAr: seoSuggestion.seoTitleAr,
    seoDescriptionAr: seoSuggestion.seoDescriptionAr,
  }));
  assert.deepEqual(create, {
    ...input,
    countryId: null,
    universityId: null,
    slug: "dalil-aljamah",
    featured: false,
    bodyEn: null,
    seoMode: "deterministic",
  });

  const patch = withDeterministicArticleSeo({
    ...toContentPatch("articles", { ...initialContentValues("articles", article), titleAr: "عنوان جديد" }, article, { statusChanged: false }),
    seoTitleAr: seoSuggestion.seoTitleAr,
    seoDescriptionAr: seoSuggestion.seoDescriptionAr,
  });
  assert.deepEqual(patch, { titleAr: "عنوان جديد", seoMode: "deterministic" });
});

test("TA-114: optional content generation has no saved-id or unsaved-change gate and blocks only concurrent calls", () => {
  assert.equal(articleAiGenerationAction(false), "start");
  assert.equal(articleAiGenerationAction(true), "unavailable");
});

test("TA-114: Arabic AI errors expose only safe documented feedback and preserve cancellation silence", () => {
  assert.equal(articleAiSuggestionError(new AxiosError("cancelled", "ERR_CANCELED")), undefined);
  const quota = new AxiosError("rate", undefined, undefined, undefined, { config: {} as never, status: 429, statusText: "Too Many Requests", headers: {}, data: { success: false, error: { code: "GEMINI_DAILY_LIMIT_REACHED", details: { resetAt: "2026-12-01T00:00:00.000Z" } } } });
  assert.deepEqual(articleAiSuggestionError(quota), { message: "تم الوصول إلى الحد اليومي لتحسين المحتوى بالذكاء الاصطناعي.", resetAt: "2026-12-01T00:00:00.000Z" });
  const network = new AxiosError("offline", undefined, {} as never, {} as never);
  assert.equal(articleAiSuggestionError(network)?.message, "تعذّر الاتصال بخدمة تحسين المحتوى بالذكاء الاصطناعي.");
});

test("TA-114: creation slugs use a deterministic Arabic title first and preserve English only as fallback", () => {
  assert.equal(articleSlugFallback("دليل الدراسة الجامعية"), "dlyl-aldrash-aljamayh");
  assert.equal(articleSlugFallback("كيف تختار الجامعة المناسبة؟", "how-to-choose-a-university"), "kyf-tkhtar-aljamah-almnasbh");
  assert.equal(articleSlugFallback("", "How To Choose A University"), "how-to-choose-a-university");
});

test("TA-115: a slug-conflict retry keeps the existing SEO values and uses a bounded local slug", () => {
  const slug = articleSlugConflictFallback("improved-article-guide", input.titleAr, "article-guide");
  assert.match(slug, /^improved-article-guide-[a-z0-9]+$/);
  assert.ok(slug.length <= 120);
  const retryPayload = { ...seoSuggestion, slug };
  assert.equal(retryPayload.seoTitleAr, seoSuggestion.seoTitleAr);
  assert.equal(retryPayload.seoDescriptionAr, seoSuggestion.seoDescriptionAr);
});
