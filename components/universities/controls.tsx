"use client";

import { useState } from "react";
import type { ManagementPage, DirectoryKind, DirectoryRecords } from "@/lib/api-client/university-management";
import { useDirectoryList } from "@/hook/queries/use-university-management";
import { useAdminAccess } from "@/providers/admin-access-provider";
import { uuidSchema } from "@/lib/university-schemas";
import { SearchableSelect, type SearchableSelectOption } from "@/components/ui/searchable-select";
import { NumberedPagination } from "@/components/ui/numbered-pagination";

export const inputClass =
  "min-h-10 w-full min-w-0 rounded-lg border border-[var(--line)] bg-white px-3 py-2 text-sm text-[var(--navy)] placeholder:text-[var(--muted)]/80 hover:border-[var(--line-strong)] focus:border-[var(--gold)] focus:outline-none";

export const buttonClass =
  "inline-flex min-h-10 items-center justify-center gap-1.5 rounded-lg border border-[var(--line)] bg-white px-4 py-2 text-xs font-semibold text-[var(--navy)] transition-colors hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-45 whitespace-nowrap";

export const primaryButtonClass =
  "inline-flex min-h-10 items-center justify-center gap-1.5 rounded-lg bg-[var(--navy)] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[var(--navy-light)] disabled:cursor-not-allowed disabled:opacity-45 whitespace-nowrap";

export const panelClass =
  "space-y-4 rounded-2xl border border-[var(--line)] bg-white p-4 shadow-[var(--shadow-card)] sm:p-5";

export function FormField({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="min-w-0 space-y-1.5">
      <p className="text-xs font-semibold text-[var(--navy)]">{label}</p>
      {children}
    </div>
  );
}

export function PageControls({
  data,
  change,
}: {
  data?: ManagementPage<unknown>;
  change: (page: number) => void;
}) {
  if (!data) return null;
  const { page, totalPages, total } = data.pagination;
  return <NumberedPagination page={page} totalPages={totalPages} total={total} itemLabel="سجل" onPageChange={change} />;
}

/** Retain the selected UUID even outside the current server-side search page. */
export function DirectorySelector({
  kind,
  value,
  onChange,
  countryId,
  label,
  selectedLabel,
  onSelected,
  disabled,
  id,
  error,
}: {
  kind: DirectoryKind;
  value: string;
  onChange: (value: string) => void;
  countryId?: string;
  label: string;
  selectedLabel?: string;
  onSelected?: (item: DirectoryRecords[DirectoryKind] | undefined) => void;
  disabled?: boolean;
  id?: string;
  error?: string;
}) {
  const access = useAdminAccess();
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const validCountryId = uuidSchema.safeParse(countryId).success ? countryId : undefined;
  const enabled = !disabled && (kind !== "cities" || Boolean(validCountryId));

  const list = useDirectoryList(
    kind,
    {
      page,
      limit: 50,
      search: search.trim() || undefined,
      ...(kind === "cities" ? { countryId: validCountryId } : {}),
    },
    enabled,
  );

  const items = list.data?.items ?? [];
  const options: SearchableSelectOption[] = items.map((item) => ({
    value: item.id,
    label: item.nameAr,
    sublabel: item.nameEn || item.slug,
  }));

  if (value && !options.some((opt) => opt.value === value)) {
    options.unshift({
      value,
      label: selectedLabel ?? `${value} (مختار)`,
    });
  }

  const pagination = list.data?.pagination;

  return (
    <SearchableSelect
      id={id}
      label={label}
      value={value}
      onChange={(next) => {
        onChange(next);
        onSelected?.(items.find((item) => item.id === next));
      }}
      options={options}
      placeholder={kind === "cities" && !countryId ? "اختر الدولة أولًا" : "بلا اختيار"}
      clearLabel="بلا اختيار"
      searchPlaceholder={kind === "cities" ? "ابحث باسم المدينة..." : "ابحث باسم التخصص..."}
      disabled={disabled || (kind === "cities" && !countryId)}
      error={error}
      searchValue={search}
      onSearchChange={(q) => {
        setSearch(q);
        setPage(1);
      }}
      isLoading={!access.mockEnabled && list.isFetching}
      isError={!access.mockEnabled && list.isError}
      onRetry={() => void list.refetch()}
      emptyMessage={
        access.mockEnabled
          ? "قائمة الدليل تتطلب جلسة خادم متصلة."
          : "لا توجد نتائج مطابقة."
      }
      dropdownFooter={
        pagination && pagination.totalPages > 1 ? (
          <div className="flex justify-center">
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                disabled={pagination.page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="rounded border border-[var(--line)] bg-white px-2 py-0.5 font-medium text-[var(--navy)] disabled:opacity-40"
              >
                السابق
              </button>
              <span aria-current="page" className="inline-flex min-w-7 justify-center rounded border border-[var(--navy)] bg-[var(--navy)] px-2 py-0.5 font-bold text-white tabular-nums">
                {pagination.page}
              </span>
              <button
                type="button"
                disabled={pagination.page >= pagination.totalPages}
                onClick={() => setPage((p) => p + 1)}
                className="rounded border border-[var(--line)] bg-white px-2 py-0.5 font-medium text-[var(--navy)] disabled:opacity-40"
              >
                التالي
              </button>
            </div>
          </div>
        ) : null
      }
    />
  );
}
