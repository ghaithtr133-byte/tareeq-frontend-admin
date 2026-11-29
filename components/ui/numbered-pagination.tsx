"use client";

import { ChevronLeftIcon, ChevronRightIcon } from "@/components/ui/admin-icons";

type PageItem = number | "ellipsis-left" | "ellipsis-right";

export function getNumberedPaginationItems(page: number, totalPages: number): PageItem[] {
  const safeTotal = Math.max(1, totalPages);
  const safePage = Math.min(Math.max(1, page), safeTotal);

  if (safeTotal <= 7) {
    return Array.from({ length: safeTotal }, (_, index) => index + 1);
  }

  if (safePage <= 4) {
    return [1, 2, 3, 4, 5, "ellipsis-right", safeTotal];
  }

  if (safePage >= safeTotal - 3) {
    return [1, "ellipsis-left", safeTotal - 4, safeTotal - 3, safeTotal - 2, safeTotal - 1, safeTotal];
  }

  return [1, "ellipsis-left", safePage - 1, safePage, safePage + 1, "ellipsis-right", safeTotal];
}

type NumberedPaginationProps = {
  page: number;
  totalPages: number;
  total: number;
  itemLabel: string;
  isFetching?: boolean;
  onPageChange: (page: number) => void;
};

/**
 * Desktop pagination only. Mobile resource lists retain their existing infinite-scroll flow.
 */
export function NumberedPagination({
  page,
  totalPages,
  total,
  itemLabel,
  isFetching = false,
  onPageChange,
}: NumberedPaginationProps) {
  const safeTotalPages = Math.max(1, totalPages);
  const safePage = Math.min(Math.max(1, page), safeTotalPages);
  const items = getNumberedPaginationItems(safePage, safeTotalPages);

  return (
    <nav
      aria-label={`صفحات ${itemLabel}`}
      className="flex flex-col gap-3 rounded-2xl border border-[var(--line)] bg-white px-3.5 py-3 shadow-[var(--shadow-card)] sm:flex-row sm:flex-wrap sm:items-center sm:justify-between sm:px-4"
    >
      <p className="text-xs font-medium text-[var(--muted)] tabular-nums sm:text-sm">
        صفحة <strong className="text-[var(--navy)]">{safePage}</strong> من{" "}
        <strong className="text-[var(--navy)]">{safeTotalPages}</strong>{" "}
        <span aria-hidden="true">·</span> إجمالي <strong className="text-[var(--navy)]">{total}</strong> {itemLabel}
      </p>

      <div className="flex max-w-full items-center gap-1 overflow-x-auto pb-0.5 [scrollbar-width:thin]" aria-busy={isFetching}>
        <button
          type="button"
          aria-label="الصفحة السابقة"
          disabled={safePage <= 1 || isFetching}
          onClick={() => onPageChange(safePage - 1)}
          className="inline-flex size-9 shrink-0 items-center justify-center rounded-lg border border-[var(--line)] bg-white text-[var(--navy)] transition-colors hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-45"
        >
          <ChevronRightIcon className="size-4" />
        </button>

        {items.map((item) =>
          typeof item === "number" ? (
            <button
              key={item}
              type="button"
              aria-label={`الانتقال إلى الصفحة ${item}`}
              aria-current={item === safePage ? "page" : undefined}
              disabled={isFetching || item === safePage}
              onClick={() => onPageChange(item)}
              className={`inline-flex size-9 shrink-0 items-center justify-center rounded-lg border text-xs font-bold transition-colors disabled:cursor-not-allowed ${
                item === safePage
                  ? "border-[var(--navy)] bg-[var(--navy)] text-white"
                  : "border-[var(--line)] bg-white text-[var(--navy)] hover:bg-slate-50 disabled:opacity-45"
              }`}
            >
              {item}
            </button>
          ) : (
            <span key={item} aria-hidden="true" className="inline-flex size-7 shrink-0 items-center justify-center text-[var(--muted)]">
              …
            </span>
          ),
        )}

        <button
          type="button"
          aria-label="الصفحة التالية"
          disabled={safePage >= safeTotalPages || isFetching}
          onClick={() => onPageChange(safePage + 1)}
          className="inline-flex size-9 shrink-0 items-center justify-center rounded-lg border border-[var(--line)] bg-white text-[var(--navy)] transition-colors hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-45"
        >
          <ChevronLeftIcon className="size-4" />
        </button>
      </div>
    </nav>
  );
}
