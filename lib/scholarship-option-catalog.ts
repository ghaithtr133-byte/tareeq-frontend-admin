import type { ScholarshipOption } from "@/lib/api-client/scholarship-options";

export type ScholarshipOptionSelectOption = { value: string; label: string };

/** Active catalog records are selectable; an already persisted or URL-selected legacy code remains visible. */
export function scholarshipOptionSelectOptions(
  options: readonly ScholarshipOption[],
  current: string,
  preserveCurrent: boolean,
  fallbackLabel: (code: string) => string,
): ScholarshipOptionSelectOption[] {
  const selected = options.find((option) => option.code === current);
  const currentOption = current && (preserveCurrent || selected?.isActive || !selected)
    ? [{ value: current, label: selected ? `${selected.nameAr}${selected.isActive ? "" : " (غير مفعّل)"}` : fallbackLabel(current) }]
    : [];
  return [
    ...currentOption,
    ...options
      .filter((option) => option.isActive && option.code !== current)
      .map((option) => ({ value: option.code, label: option.nameAr })),
  ];
}
