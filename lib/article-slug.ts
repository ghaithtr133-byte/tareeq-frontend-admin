/**
 * Generates a stable, URL-safe article slug at creation time only. Arabic is
 * the required article title, therefore it is preferred over the optional
 * English translation.
 */
export function articleSlugFallback(titleAr: unknown, titleEn?: unknown): string {
  const normalize = (value: string) =>
    value
      .toLocaleLowerCase("en")
      .normalize("NFKD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 120);

  const arabicToLatin: Record<string, string> = {
    ا: "a", أ: "a", إ: "i", آ: "a", ب: "b", ت: "t", ث: "th", ج: "j", ح: "h", خ: "kh",
    د: "d", ذ: "dh", ر: "r", ز: "z", س: "s", ش: "sh", ص: "s", ض: "d", ط: "t", ظ: "z",
    ع: "a", غ: "gh", ف: "f", ق: "q", ك: "k", ل: "l", م: "m", ن: "n", ه: "h", و: "w",
    ي: "y", ى: "a", ة: "h", ء: "", ئ: "y", ؤ: "w", "ً": "", "ٌ": "", "ٍ": "", "َ": "", "ُ": "", "ِ": "", "ّ": "", "ْ": "",
  };
  const transliterated = Array.from(String(titleAr ?? ""))
    .map((character) => arabicToLatin[character] ?? character)
    .join("");
  return normalize(transliterated) || normalize(String(titleEn ?? ""));
}

/** One local retry suffix for a creation-time slug conflict; it stays URL-safe and bounded. */
export function articleSlugConflictFallback(slug: unknown, titleAr: unknown, titleEn?: unknown): string {
  const base = String(slug ?? "").trim() || articleSlugFallback(titleAr, titleEn);
  if (!base) return "";
  const suffix = `-${Date.now().toString(36)}`;
  return `${base.slice(0, Math.max(0, 120 - suffix.length)).replace(/-+$/, "")}${suffix}`;
}
