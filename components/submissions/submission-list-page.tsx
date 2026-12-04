"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { EmptyState, LoadingState } from "@/components/dashboard/states";
import {
  applicationTypes,
  submissionStatuses,
  type Submission,
  type SubmissionResource,
} from "@/lib/api-client/submissions";
import {
  useInfiniteSubmissionList,
  useSubmissionList,
} from "@/hook/queries/use-submission-queries";
import {
  applicationTypeLabels,
  parseSubmissionFilters,
  submissionLabels,
  submissionStatusLabels,
  type SubmissionSearchParams,
} from "@/lib/submissions";
import { useAdminAccess } from "@/providers/admin-access-provider";
import { canDeleteSubmission } from "@/hook/mutations/use-submission-mutation";
import { ChevronDownIcon, RotateCcwIcon, TrashIcon } from "@/components/ui/admin-icons";
import { SortableTableHeader } from "@/components/ui/sortable-table-header";
import { NumberedPagination } from "@/components/ui/numbered-pagination";
import { activateRecordNavigation } from "@/components/ui/record-navigation";
import {
  SubmissionError,
  SubmissionField,
  SubmissionStatusBadge,
  submissionControlClass,
  submissionDate,
} from "./submission-ui";
import { SubmissionDeleteDialog } from "./submission-delete-dialog";

function useDesktopLayout() {
  const [desktop, setDesktop] = useState<boolean | undefined>();
  useEffect(() => {
    const media = window.matchMedia("(min-width: 768px)");
    const update = () => setDesktop(media.matches);
    update();
    media.addEventListener("change", update);
    return () => media.removeEventListener("change", update);
  }, []);
  return desktop;
}

export function SubmissionListPage({
  resource,
  searchParams,
}: {
  resource: SubmissionResource;
  searchParams: SubmissionSearchParams;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const access = useAdminAccess();
  const { mockEnabled } = access;
  const [deleteTarget, setDeleteTarget] = useState<Submission>();
  const canDelete = canDeleteSubmission(access.user?.role);
  const desktop = useDesktopLayout();
  const sentinelRef = useRef<HTMLDivElement>(null);
  const parsedFilters = parseSubmissionFilters(resource, searchParams);
  const filters = useMemo(
    () => ({ ...parsedFilters, limit: 12 }),
    [parsedFilters],
  );
  const mobileMode = desktop === false;
  const list = useSubmissionList(
    resource,
    filters,
    desktop === true,
  );
  const mobileFilters = useMemo(() => {
    const { page: _page, limit: _limit, ...rest } = filters;
    void _page;
    void _limit;
    return rest;
  }, [filters]);
  const mobileList = useInfiniteSubmissionList(
    resource,
    mobileFilters,
    5,
    mobileMode,
  );
  const {
    fetchNextPage,
    hasNextPage,
    isFetchingNextPage,
  } = mobileList;

  function navigate(values: Record<string, unknown>) {
    const params = new URLSearchParams();
    for (const [key, value] of Object.entries(values)) {
      if (key === "limit") continue;
      if (value !== undefined && value !== "") params.set(key, String(value));
    }
    router.push(`${pathname}?${params.toString()}`);
  }

  function patchFilters(patch: Record<string, unknown>, resetPage = true) {
    navigate({
      ...filters,
      ...patch,
      ...(resetPage ? { page: 1 } : {}),
    });
  }

  function toggleCreatedSort() {
    patchFilters({ sort: filters.sort === "newest" ? "oldest" : "newest" });
  }

  const metadata = list.data?.pagination;
  const mobileItems = useMemo(() => {
    const seen = new Set<string>();
    return (mobileList.data?.pages.flatMap((page) => page.items) ?? []).filter((item) => {
      if (seen.has(item.id)) return false;
      seen.add(item.id);
      return true;
    });
  }, [mobileList.data]);
  const items = mobileMode
    ? mobileItems
    : !list.isError
      ? list.data?.items
      : undefined;
  const hasActiveFilters = Boolean(filters.status || filters.applicationType);

  useEffect(() => {
    if (
      !mobileMode ||
      !sentinelRef.current ||
      !hasNextPage ||
      isFetchingNextPage
    ) {
      return;
    }
    const observer = new IntersectionObserver((entries) => {
      if (entries[0]?.isIntersecting) void fetchNextPage();
    }, { rootMargin: "240px" });
    observer.observe(sentinelRef.current);
    return () => observer.disconnect();
  }, [mobileMode, fetchNextPage, hasNextPage, isFetchingNextPage]);

  function summary(item: Submission) {
    return "applicationType" in item
      ? applicationTypeLabels[item.applicationType]
      : item.subject;
  }

  function detailPath(item: Submission) {
    const query = new URLSearchParams();
    for (const [key, value] of Object.entries(filters)) {
      if (key !== "limit" && value !== undefined) query.set(key, String(value));
    }
    const returnQuery = query.toString();
    return `/admin/${resource}/${item.id}${returnQuery ? `?${returnQuery}` : ""}`;
  }

  return (
    <section className="min-w-0 space-y-5">
      <header>
        <p className="text-xs font-semibold text-[var(--gold-dark)]">متابعة الطلبات</p>
        <h2 className="mt-1 text-2xl font-bold text-[var(--navy)]">
          {submissionLabels[resource]}
        </h2>
        <p className="mt-1 text-xs text-[var(--muted)]">
          مراجعة الطلبات الواردة وتحديث حالة المعالجة والملاحظات الداخلية.
        </p>
      </header>

      {/* Auto-apply filters */}
      <div className="flex flex-wrap items-end gap-3">
        <div className="w-full sm:w-48">
          <SubmissionField label="الحالة">
            <div className="relative">
              <select
                name="status"
                value={filters.status ?? ""}
                onChange={(event) =>
                  patchFilters({ status: event.target.value || undefined })
                }
                className={`${submissionControlClass} appearance-none pl-9`}
              >
                <option value="">كل الحالات</option>
                {submissionStatuses.map((status) => (
                  <option key={status} value={status}>
                    {submissionStatusLabels[status]}
                  </option>
                ))}
              </select>
              <ChevronDownIcon className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-[var(--muted)]" />
            </div>
          </SubmissionField>
        </div>

          {resource === "applications" ? (
            <div className="w-full sm:w-48">
            <SubmissionField label="نوع الطلب">
              <div className="relative">
                <select
                  name="applicationType"
                  value={filters.applicationType ?? ""}
                  onChange={(event) =>
                    patchFilters({ applicationType: event.target.value || undefined })
                  }
                  className={`${submissionControlClass} appearance-none pl-9`}
                >
                  <option value="">كل الأنواع</option>
                  {applicationTypes.map((type) => (
                    <option key={type} value={type}>
                      {applicationTypeLabels[type]}
                    </option>
                  ))}
                </select>
                <ChevronDownIcon className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-[var(--muted)]" />
              </div>
            </SubmissionField>
            </div>
          ) : null}

          <div className="w-full sm:w-48 md:hidden">
            <SubmissionField label="الترتيب">
              <div className="relative">
                <select
                  name="sort"
                  value={filters.sort ?? "newest"}
                  onChange={(event) => patchFilters({ sort: event.target.value })}
                  className={`${submissionControlClass} appearance-none pl-9`}
                >
                  <option value="newest">الأحدث أولًا</option>
                  <option value="oldest">الأقدم أولًا</option>
                  <option value="updated">آخر تحديث</option>
                </select>
                <ChevronDownIcon className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-[var(--muted)]" />
              </div>
            </SubmissionField>
          </div>

          {hasActiveFilters ? (
            <Link
              href={pathname}
              className="inline-flex h-10 items-center gap-1.5 rounded-lg border border-[var(--line)] bg-white px-3 text-xs font-semibold text-[var(--navy)] hover:bg-slate-50"
            >
              <RotateCcwIcon className="size-3.5 text-[var(--muted)]" />
              <span>إعادة ضبط</span>
            </Link>
          ) : null}
      </div>

      {mockEnabled ? (
        <p className="rounded-2xl border border-[var(--line)] bg-white p-5 text-sm text-[var(--muted)] shadow-[var(--shadow-card)]">
          معاينة تطوير فقط. استخدم جلسة خادم حقيقية لعرض {submissionLabels[resource]}؛ لا يتم
          الاتصال بالخادم في وضع المعاينة.
        </p>
      ) : (
        <>
          {desktop === undefined || (mobileMode ? mobileList.isPending : list.isPending) ? <LoadingState /> : null}
          {mobileMode ? mobileList.isError ? (
            <SubmissionError error={mobileList.error} retry={() => void mobileList.refetch()} />
          ) : null : list.isError ? (
            <SubmissionError error={list.error} retry={() => void list.refetch()} />
          ) : null}
          {items?.length === 0 && !(mobileMode ? mobileList.isPending || mobileList.isError : list.isPending) ? (
            <EmptyState />
          ) : null}

          {items?.length ? (
            <>
              <div className="hidden overflow-x-auto rounded-2xl border border-[var(--line)] bg-white shadow-[var(--shadow-card)] md:block">
                <table className="w-full min-w-[640px] border-collapse text-right text-sm">
                  <thead className="border-b border-[var(--line)] bg-[var(--surface-subtle)] text-xs font-semibold text-[var(--muted)]">
                    <tr>
                      <th scope="col" className="px-4 py-3.5 whitespace-nowrap">مقدم الطلب</th>
                      <th scope="col" className="hidden px-4 py-3.5 whitespace-nowrap xl:table-cell">معلومات التواصل</th>
                      <th scope="col" className="px-4 py-3.5 whitespace-nowrap">{resource === "applications" ? "نوع الطلب" : "الموضوع"}</th>
                      <th scope="col" className="px-4 py-3.5 whitespace-nowrap">الحالة</th>
                      <SortableTableHeader
                        label="تاريخ الإرسال"
                        active={filters.sort === "newest" || filters.sort === "oldest"}
                        direction={filters.sort === "oldest" ? "ascending" : "descending"}
                        onSort={toggleCreatedSort}
                        className="px-4 py-3.5"
                      />
                      <SortableTableHeader
                        label="آخر تحديث"
                        active={filters.sort === "updated"}
                        direction="descending"
                        onSort={() => patchFilters({ sort: "updated" })}
                        className="hidden px-4 py-3.5 lg:table-cell"
                      />
                      {canDelete ? <th scope="col" className="w-px px-4 py-3.5 whitespace-nowrap">الإجراءات</th> : null}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--line)]">
                    {items.map((item) => (
                      <tr
                        key={item.id}
                        tabIndex={0}
                        aria-label={`فتح تفاصيل ${item.fullName}`}
                        onClick={(event) => activateRecordNavigation(event, () => router.push(detailPath(item)))}
                        onKeyDown={(event) => activateRecordNavigation(event, () => router.push(detailPath(item)))}
                        className="cursor-pointer transition-colors hover:bg-[var(--surface-subtle)]/80 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[var(--gold)]"
                      >
                        <td className="max-w-56 break-words px-4 py-3.5 font-bold text-[var(--navy)]">
                          {item.fullName}
                        </td>
                        <td className="hidden max-w-64 px-4 py-3.5 text-xs text-[var(--muted)] xl:table-cell">
                          <bdi dir="ltr" className="block break-all font-medium text-[var(--navy)]">
                            {item.email}
                          </bdi>
                          <bdi dir="ltr" className="block tabular-nums">
                            {item.phone ?? "—"}
                          </bdi>
                        </td>
                        <td className="max-w-64 break-words px-4 py-3.5 text-[var(--navy)]">
                          {summary(item)}
                        </td>
                        <td className="px-4 py-3.5 whitespace-nowrap">
                          <SubmissionStatusBadge status={item.status} />
                        </td>
                        <td className="hidden px-4 py-3.5 text-xs text-[var(--muted)] tabular-nums whitespace-nowrap lg:table-cell">
                          {submissionDate(item.createdAt)}
                        </td>
                        <td className="px-4 py-3.5 text-xs text-[var(--muted)] tabular-nums whitespace-nowrap">
                          {submissionDate(item.updatedAt)}
                        </td>
                        {canDelete ? (
                          <td className="w-px px-4 py-3.5">
                            <button
                              type="button"
                              onClick={(event) => {
                                event.preventDefault();
                                event.stopPropagation();
                                setDeleteTarget(item);
                              }}
                              onKeyDown={(event) => event.stopPropagation()}
                              aria-label={`حذف ${item.fullName} نهائيًا`}
                              title="حذف نهائي"
                              className="inline-flex size-9 cursor-pointer items-center justify-center rounded-lg border border-red-200 bg-white text-red-700 transition-colors hover:bg-red-50"
                            >
                              <TrashIcon className="size-4" />
                            </button>
                          </td>
                        ) : null}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="space-y-3 md:hidden">
                {items.map((item) => (
                  <article
                    key={item.id}
                    tabIndex={0}
                    aria-label={`فتح تفاصيل ${item.fullName}`}
                    onClick={(event) => activateRecordNavigation(event, () => router.push(detailPath(item)))}
                    onKeyDown={(event) => activateRecordNavigation(event, () => router.push(detailPath(item)))}
                    className="cursor-pointer space-y-3 rounded-2xl border border-[var(--line)] bg-white p-4 shadow-[var(--shadow-card)] transition-colors hover:border-[var(--gold)]/60 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--gold)]"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <h3 className="min-w-0 break-words font-bold text-[var(--navy)]">
                        {item.fullName}
                      </h3>
                      <SubmissionStatusBadge status={item.status} />
                    </div>
                    <p className="break-words text-sm text-[var(--navy)]">{summary(item)}</p>
                    <div className="space-y-0.5 text-xs text-[var(--muted)]">
                      <bdi dir="ltr" className="block break-all">
                        {item.email}
                      </bdi>
                      <bdi dir="ltr" className="block tabular-nums">
                        {item.phone ?? "—"}
                      </bdi>
                    </div>
                    <div className="flex items-center justify-between gap-3 border-t border-[var(--line)] pt-3 text-xs text-[var(--muted)]">
                      <span className="tabular-nums">{submissionDate(item.createdAt)}</span>
                      {canDelete ? (
                        <button
                          type="button"
                          onClick={(event) => {
                            event.preventDefault();
                            event.stopPropagation();
                            setDeleteTarget(item);
                          }}
                          onKeyDown={(event) => event.stopPropagation()}
                          aria-label={`حذف ${item.fullName} نهائيًا`}
                          title="حذف نهائي"
                          className="inline-flex size-9 cursor-pointer items-center justify-center rounded-lg border border-red-200 bg-white text-red-700 transition-colors hover:bg-red-50"
                        >
                          <TrashIcon className="size-4" />
                        </button>
                      ) : null}
                    </div>
                  </article>
                ))}
              </div>

              {mobileMode ? (
                <div className="space-y-3 md:hidden">
                  <div ref={sentinelRef} aria-hidden="true" />
                  {mobileList.isFetchingNextPage ? (
                    <p role="status" className="py-1 text-center text-xs text-[var(--muted)]">
                      جارٍ تحميل المزيد…
                    </p>
                  ) : null}
                  {mobileList.isError && mobileItems.length ? (
                    <button
                      type="button"
                      onClick={() => void mobileList.fetchNextPage()}
                      className="mx-auto flex h-10 items-center rounded-xl border border-[var(--line)] bg-white px-4 text-sm font-semibold text-[var(--navy)]"
                    >
                      إعادة محاولة التحميل
                    </button>
                  ) : mobileList.hasNextPage ? (
                    <button
                      type="button"
                      onClick={() => void mobileList.fetchNextPage()}
                      disabled={mobileList.isFetchingNextPage}
                      className="mx-auto flex h-10 items-center rounded-xl border border-[var(--line)] bg-white px-4 text-sm font-semibold text-[var(--navy)] disabled:opacity-50"
                    >
                      تحميل المزيد
                    </button>
                  ) : (
                    <p className="py-1 text-center text-xs text-[var(--muted)]">تم عرض كل الطلبات.</p>
                  )}
                </div>
              ) : null}
            </>
          ) : null}

          {!mobileMode && !list.isError && metadata ? (
            <NumberedPagination
              page={metadata.page}
              totalPages={metadata.totalPages}
              total={metadata.total}
              itemLabel="سجل"
              isFetching={list.isFetching}
              onPageChange={(page) => patchFilters({ page }, false)}
            />
          ) : null}
        </>
      )}
      {deleteTarget ? (
        <SubmissionDeleteDialog
          resource={resource}
          record={deleteTarget}
          onClose={() => setDeleteTarget(undefined)}
          onDeleted={() => setDeleteTarget(undefined)}
        />
      ) : null}
    </section>
  );
}
