"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";

import type { University, UniversityListParams } from "@/lib/api-client/content";
import { ContentHardDeleteDialog } from "@/components/content/content-hard-delete-dialog";
import { StatusBadge } from "@/components/content/status-badge";
import { DirectorySlugSelect } from "@/components/content/directory-slug-select";
import { ErrorState } from "@/components/dashboard/states";
import { normalizeApiError } from "@/lib/api-client/error";
import { DebouncedSearchBar } from "@/components/ui/debounced-search-bar";
import { NumberedPagination } from "@/components/ui/numbered-pagination";
import { SearchableSelect } from "@/components/ui/searchable-select";
import { SortableTableHeader } from "@/components/ui/sortable-table-header";
import { SwitchToggle } from "@/components/ui/switch-toggle";
import { ChevronDownIcon, InboxIcon, PencilIcon, PlusIcon, RotateCcwIcon, SearchIcon, SpinnerIcon, StarIcon, TrashIcon } from "@/components/ui/admin-icons";
import { activateRecordNavigation } from "@/components/ui/record-navigation";
import { useUpdateContent } from "@/hook/mutations/use-content-mutations";
import { useContentList, useContentSelector, useInfiniteContentList } from "@/hook/queries/use-content-queries";
import { useAdminAccess } from "@/providers/admin-access-provider";
import { useStudyLanguageCatalog } from "@/hook/queries/use-study-languages";
import { buildContentFilterUrlParams, countActiveContentFilters, parseContentListFilters, type ListSearchParams } from "@/lib/content-filters";
import { programStudyLevelLabels, teachingLanguageLabels, universityTypeLabel } from "@/lib/content-labels";
import { programStudyLevels, teachingLanguages } from "@/lib/university-schemas";

const statusOptions = [
  { value: "DRAFT", label: "مسودة" },
  { value: "PUBLISHED", label: "منشورة" },
  { value: "ARCHIVED", label: "مؤرشفة" },
] as const;

const studyLevelOptions = programStudyLevels.map((value) => ({ value, label: programStudyLevelLabels[value] }));
const fallbackLanguageOptions = teachingLanguages.map((value) => ({ value, label: teachingLanguageLabels[value] }));

function dateLabel(value: string) {
  return new Intl.DateTimeFormat("ar", { dateStyle: "medium" }).format(new Date(value));
}

function UniversitiesSkeleton() {
  return (
    <div aria-busy="true" aria-label="جارٍ تحميل الجامعات">
      <div className="hidden overflow-hidden rounded-2xl border border-[var(--line)] bg-white shadow-[var(--shadow-card)] md:block">
        <div className="grid grid-cols-12 gap-3 border-b border-[var(--line)] bg-[var(--surface-subtle)] px-4 py-3.5">
          {Array.from({ length: 6 }).map((_, index) => <div key={index} className="h-3.5 animate-pulse rounded bg-slate-200/80" />)}
        </div>
        {Array.from({ length: 6 }).map((_, index) => <div key={index} className="grid min-h-[72px] grid-cols-12 gap-3 border-b border-[var(--line)] px-4 py-4"><div className="col-span-3 h-4 animate-pulse rounded bg-slate-100" /><div className="col-span-2 h-4 animate-pulse rounded bg-slate-100" /><div className="col-span-2 h-7 animate-pulse rounded bg-slate-100" /><div className="col-span-2 h-7 animate-pulse rounded bg-slate-100" /><div className="col-span-1 h-4 animate-pulse rounded bg-slate-100" /><div className="col-span-2 h-9 animate-pulse rounded bg-slate-100" /></div>)}
      </div>
      <div className="grid gap-3 sm:grid-cols-2 md:hidden">{Array.from({ length: 4 }).map((_, index) => <div key={index} className="space-y-3 rounded-2xl border border-[var(--line)] bg-white p-4 shadow-[var(--shadow-card)]"><div className="h-5 w-3/4 animate-pulse rounded bg-slate-200" /><div className="h-4 w-1/2 animate-pulse rounded bg-slate-100" /><div className="h-7 w-20 animate-pulse rounded bg-slate-100" /></div>)}</div>
    </div>
  );
}

function EmptyUniversities({ filtered, onReset }: { filtered: boolean; onReset: () => void }) {
  return <section className="rounded-2xl border border-[var(--line)] bg-white px-6 py-10 text-center shadow-[var(--shadow-card)]"><div className="mx-auto grid size-12 place-items-center rounded-xl bg-[var(--surface-subtle)] text-[var(--navy)]">{filtered ? <SearchIcon className="size-5" /> : <InboxIcon className="size-5" />}</div><h3 className="mt-3 text-lg font-bold text-[var(--navy)]">{filtered ? "لا توجد جامعات مطابقة" : "لا توجد جامعات مضافة بعد"}</h3><p className="mt-1.5 text-sm text-[var(--muted)]">{filtered ? "غيّر معايير البحث أو التصفية ثم أعد المحاولة." : "أضف أول جامعة لبدء إدارة محتواها وحالة نشرها."}</p>{filtered ? <button type="button" onClick={onReset} className="mt-5 inline-flex h-10 items-center gap-2 rounded-xl border border-[var(--line)] px-4 text-sm font-semibold text-[var(--navy)]"><RotateCcwIcon className="size-4" />إعادة ضبط الفلاتر</button> : <Link href="/admin/universities/new" className="mt-5 inline-flex h-10 items-center gap-2 rounded-xl bg-[var(--navy)] px-4 text-sm font-semibold text-white"><PlusIcon className="size-4" />إضافة جامعة</Link>}</section>;
}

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

export function UniversitiesListPage({ searchParams }: { searchParams: ListSearchParams }) {
  const router = useRouter();
  const access = useAdminAccess();
  const pathname = usePathname();
  const desktop = useDesktopLayout();
  const [universityToDelete, setUniversityToDelete] = useState<University | null>(null);
  const [updatingFeaturedId, setUpdatingFeaturedId] = useState<string | null>(null);
  const [rowError, setRowError] = useState("");
  const updateUniversity = useUpdateContent("universities");
  const canHardDelete = !access.mockEnabled && (access.user?.role === "ADMIN" || access.user?.role === "SUPER_ADMIN");
  const filters = useMemo(() => parseContentListFilters("universities", searchParams), [searchParams]);
  const sentinelRef = useRef<HTMLDivElement>(null);
  const desktopFilters = useMemo(() => ({ ...filters, limit: 12 }), [filters]);
  const mobileFilters = useMemo(() => {
    const { page: _page, limit: _limit, ...rest } = desktopFilters;
    void _page;
    void _limit;
    return rest;
  }, [desktopFilters]);
  const list = useContentList("universities", desktopFilters, desktop === true);
  const mobileList = useInfiniteContentList("universities", mobileFilters, 5, desktop === false);
  const countrySelector = useContentSelector("countries", "manual");
  const studyLanguageCatalog = useStudyLanguageCatalog();
  const counts = useMemo(() => countActiveContentFilters("universities", filters as Record<string, string | number | undefined>), [filters]);
  const [moreOpen, setMoreOpen] = useState(() => counts.secondary > 0);
  const filtered = counts.total > 0;

  const countryOptions = useMemo(() => countrySelector.items.map((country) => ({ value: country.slug, label: country.nameAr })), [countrySelector.items]);
  const selectedCountryId = useMemo(() => countrySelector.items.find((country) => country.slug === filters.country)?.id, [countrySelector.items, filters.country]);
  const languageOptions = useMemo(() => {
    const options = studyLanguageCatalog.data?.map(({ code, nameAr }) => ({ value: code, label: nameAr })) ?? [...fallbackLanguageOptions];
    if (filters.language && !options.some((option) => option.value === filters.language)) {
      options.push({ value: filters.language, label: teachingLanguageLabels[filters.language] ?? filters.language });
    }
    return options;
  }, [filters.language, studyLanguageCatalog.data]);
  const apply = useCallback((patch: Partial<Record<keyof UniversityListParams, string | number | undefined>>, replace = false, resetPage = true) => {
    const next = buildContentFilterUrlParams(filters as Record<string, string | number | undefined>, patch, { resetPage });
    const target = `${pathname}?${next.toString()}`;
    if (replace) router.replace(target); else router.push(target);
  }, [filters, pathname, router]);
  const reset = useCallback(() => router.push(pathname), [pathname, router]);
  const onCountry = useCallback((country: string) => apply({ country: country || undefined, city: undefined }), [apply]);
  const toggleFeatured = useCallback(async (university: University) => {
    if (updatingFeaturedId) return;
    setRowError("");
    setUpdatingFeaturedId(university.id);
    try {
      await updateUniversity.mutateAsync({ id: university.id, input: { featured: !university.featured } });
    } catch (error) {
      const normalized = normalizeApiError(error);
      if (normalized.kind !== "cancelled") setRowError(normalized.message || "تعذّر تحديث حالة التمييز. حاول مرة أخرى.");
    } finally {
      setUpdatingFeaturedId(null);
    }
  }, [updateUniversity, updatingFeaturedId]);
  const desktopUniversities = list.data?.items ?? [];
  const mobileUniversities = useMemo(() => {
    const unique = new Map<string, University>();
    for (const page of mobileList.data?.pages ?? []) {
      for (const university of page.items) unique.set(university.id, university);
    }
    return [...unique.values()];
  }, [mobileList.data?.pages]);
  const universities = desktop ? desktopUniversities : mobileUniversities;
  const pagination = list.data?.pagination;
  const { fetchNextPage, hasNextPage, isFetchingNextPage } = mobileList;

  useEffect(() => {
    if (desktop !== false || !sentinelRef.current || !hasNextPage || isFetchingNextPage) return;
    const observer = new IntersectionObserver((entries) => {
      if (entries[0]?.isIntersecting) void fetchNextPage();
    }, { rootMargin: "240px" });
    observer.observe(sentinelRef.current);
    return () => observer.disconnect();
  }, [desktop, fetchNextPage, hasNextPage, isFetchingNextPage]);

  if (desktop === undefined) return <UniversitiesSkeleton />;
  const isPending = desktop ? list.isPending : mobileList.isPending;
  const isError = desktop ? list.isError : mobileList.isError;
  const retry = desktop ? () => void list.refetch() : () => void mobileList.refetch();

  return <section className="space-y-4">
    <header className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center"><div><h2 className="text-[26px] font-bold tracking-tight text-[var(--navy)] sm:text-[28px]">الجامعات</h2><p className="mt-1 text-[15px] text-[var(--muted)]">إدارة الجامعات ومحتواها وحالات نشرها</p></div><Link href="/admin/universities/new" className="inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-[var(--navy)] px-5 text-sm font-semibold text-white hover:bg-[var(--navy-light)]"><PlusIcon className="size-4" />إضافة جامعة</Link></header>

    <DebouncedSearchBar value={filters.search ?? ""} onDebouncedChange={(search) => apply({ search: search || undefined }, true)} delayMs={1000} placeholder="ابحث عن جامعة..." ariaLabel="ابحث عن جامعة" isFetching={desktop ? list.isFetching : mobileList.isFetching} />

    <div className="space-y-4 rounded-2xl border border-[var(--line)] bg-white p-4 shadow-[var(--shadow-card)]">
      <div className="flex flex-wrap items-center justify-between gap-3"><div className="flex items-center gap-2"><h3 className="text-sm font-bold text-[var(--navy)]">التصفية والفرز</h3>{counts.total ? <span className="rounded-md bg-[var(--gold-soft)] px-2 py-0.5 text-xs font-bold text-[var(--navy)]">{counts.total} فلتر نشط</span> : null}</div><div className="flex gap-2"><button type="button" aria-expanded={moreOpen} onClick={() => setMoreOpen((open) => !open)} className="inline-flex h-9 items-center gap-2 rounded-lg border border-[var(--line)] px-3 text-xs font-semibold text-[var(--navy)]">فلاتر إضافية{counts.secondary ? <span className="rounded bg-[var(--navy)] px-1.5 py-0.5 text-white">{counts.secondary}</span> : null}<ChevronDownIcon className={`size-3.5 ${moreOpen ? "rotate-180" : ""}`} /></button>{filtered ? <button type="button" onClick={reset} className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[var(--line)] px-3 text-xs font-semibold text-[var(--navy)]"><RotateCcwIcon className="size-3.5" />إعادة ضبط</button> : null}</div></div>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4"><SearchableSelect label="الدولة" value={filters.country ?? ""} onChange={onCountry} options={countryOptions} placeholder="الكل" clearLabel="الكل" searchPlaceholder="ابحث في جميع الدول..." searchValue={countrySelector.search} onSearchChange={countrySelector.setSearch} onOpenChange={countrySelector.setOpen} isLoading={countrySelector.isFetching || countrySelector.isSearchPending} isError={countrySelector.isError} onRetry={() => void countrySelector.refetch()} hasMore={!countrySelector.isSearchPending && Boolean(countrySelector.hasNextPage)} isLoadingMore={countrySelector.isFetchingNextPage} onLoadMore={() => void countrySelector.fetchNextPage()} endMessage="تم عرض جميع الدول المطابقة." /><SearchableSelect label="حالة النشر" value={filters.status ?? ""} onChange={(status) => apply({ status: status || undefined })} options={statusOptions} placeholder="جميع الحالات" clearLabel="جميع الحالات" /><div className="md:hidden"><SearchableSelect label="ترتيب حسب" value={filters.sort ?? "newest"} onChange={(sort) => apply({ sort: sort || undefined })} options={[{ value: "newest", label: "الأحدث أولاً" }, { value: "name", label: "الاسم أبجدياً" }]} allowClear={false} /></div><div className="flex items-end"><SwitchToggle label="عرض المميزة فقط" checked={filters.featured === "true"} showStarIcon onChange={(checked) => apply({ featured: checked ? "true" : undefined })} /></div></div>
      {moreOpen ? <div className="grid gap-3 border-t border-[var(--line)] pt-4 sm:grid-cols-2 lg:grid-cols-4"><SearchableSelect label="نوع الجامعة" value={filters.universityType ?? ""} onChange={(universityType) => apply({ universityType: universityType || undefined })} options={[{ value: "PUBLIC", label: "حكومية" }, { value: "PRIVATE", label: "خاصة" }]} placeholder="جميع الأنواع" clearLabel="جميع الأنواع" /><DirectorySlugSelect kind="cities" label="المدينة" value={filters.city ?? ""} countryId={selectedCountryId} onChange={(city) => apply({ city: city || undefined })} placeholder="الكل" /><DirectorySlugSelect kind="academic-majors" label="التخصص" value={filters.major ?? ""} onChange={(major) => apply({ major: major || undefined })} placeholder="الكل" /><SearchableSelect label="المستوى الدراسي" value={filters.studyLevel ?? ""} onChange={(studyLevel) => apply({ studyLevel: studyLevel || undefined })} options={studyLevelOptions} placeholder="كل المستويات" clearLabel="كل المستويات" /><SearchableSelect label="لغة الدراسة" value={filters.language ?? ""} onChange={(language) => apply({ language: language || undefined })} options={languageOptions} placeholder="كل اللغات" clearLabel="كل اللغات" isLoading={studyLanguageCatalog.isFetching} isError={studyLanguageCatalog.isError} onRetry={() => void studyLanguageCatalog.refetch()} /></div> : null}
    </div>

    {rowError ? <p role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-800">{rowError}</p> : null}
    {isPending ? <UniversitiesSkeleton /> : isError && universities.length === 0 ? <ErrorState action={<button type="button" onClick={retry} className="rounded-xl bg-[var(--navy)] px-4 py-2 text-sm font-semibold text-white">إعادة المحاولة</button>} /> : universities.length === 0 ? <EmptyUniversities filtered={filtered} onReset={reset} /> : <><div className="hidden overflow-hidden rounded-2xl border border-[var(--line)] bg-white shadow-[var(--shadow-card)] md:block"><table className="w-full text-right"><thead className="bg-[var(--surface-subtle)] text-xs text-[var(--muted)]"><tr><SortableTableHeader label="الجامعة" active={filters.sort === "name"} direction="ascending" onSort={() => apply({ sort: "name" })} className="px-4 py-3.5" /><th scope="col" className="px-4 py-3.5 font-semibold">الموقع</th><th scope="col" className="hidden px-4 py-3.5 font-semibold xl:table-cell">نوع الجامعة</th><th scope="col" className="px-4 py-3.5 font-semibold">حالة النشر</th><SortableTableHeader label="تاريخ الإضافة" active={(filters.sort ?? "newest") === "newest"} direction="descending" onSort={() => apply({ sort: "newest" })} className="hidden px-4 py-3.5 md:table-cell lg:table-cell" /><th scope="col" className="hidden px-4 py-3.5 font-semibold xl:table-cell">آخر تحديث</th><th scope="col" className="px-4 py-3.5 font-semibold">الإجراءات</th></tr></thead><tbody className="divide-y divide-[var(--line)]">{desktopUniversities.map((university) => <UniversityRow key={university.id} university={university} canHardDelete={canHardDelete} isUpdating={updatingFeaturedId === university.id} onToggleFeatured={(target) => void toggleFeatured(target)} onDelete={setUniversityToDelete} onNavigate={() => router.push(`/admin/universities/${university.id}`)} />)}</tbody></table></div><div className="grid gap-3 sm:grid-cols-2 md:hidden">{mobileUniversities.map((university) => <UniversityCard key={university.id} university={university} canHardDelete={canHardDelete} isUpdating={updatingFeaturedId === university.id} onToggleFeatured={(target) => void toggleFeatured(target)} onDelete={setUniversityToDelete} onNavigate={() => router.push(`/admin/universities/${university.id}`)} />)}</div></>}
    {desktop && pagination ? <NumberedPagination page={pagination.page} totalPages={pagination.totalPages} total={pagination.total} itemLabel="جامعة" isFetching={list.isFetching} onPageChange={(page) => apply({ page }, false, false)} /> : null}
    {desktop === false && universities.length > 0 ? <div className="space-y-3 md:hidden"><div ref={sentinelRef} aria-hidden="true" />{mobileList.isFetchingNextPage ? <UniversitiesSkeleton /> : null}{mobileList.isError ? <ErrorState action={<button type="button" onClick={() => void mobileList.refetch()} className="rounded-xl bg-[var(--navy)] px-4 py-2 text-sm font-semibold text-white">إعادة المحاولة</button>} /> : mobileList.hasNextPage ? <button type="button" onClick={() => void mobileList.fetchNextPage()} disabled={mobileList.isFetchingNextPage} className="mx-auto flex h-10 items-center rounded-xl border border-[var(--line)] bg-white px-4 text-sm font-semibold text-[var(--navy)] disabled:opacity-50">تحميل المزيد</button> : <p className="py-1 text-center text-xs text-[var(--muted)]">تم عرض كل الجامعات.</p>}</div> : null}
    {universityToDelete ? <ContentHardDeleteDialog resource="universities" record={{ id: universityToDelete.id, nameAr: universityToDelete.nameAr }} onClose={() => setUniversityToDelete(null)} onDeleted={() => setUniversityToDelete(null)} /> : null}
  </section>;
}

type UniversityActionsProps = {
  university: University;
  canHardDelete: boolean;
  isUpdating: boolean;
  onToggleFeatured: (university: University) => void;
  onDelete: (university: University) => void;
};

function UniversityActions({ university, canHardDelete, isUpdating, onToggleFeatured, onDelete }: UniversityActionsProps) {
  return <div className="flex items-center justify-end gap-1.5">
    <Link href={`/admin/universities/${university.id}`} aria-label={`تعديل ${university.nameAr}`} title={`تعديل ${university.nameAr}`} className="inline-flex size-9 items-center justify-center rounded-lg border border-[var(--line)] bg-white text-[var(--navy)] transition-colors hover:border-[var(--navy)] hover:bg-[var(--navy)] hover:text-white"><PencilIcon className="size-4" /></Link>
    <button type="button" disabled={isUpdating} onClick={() => onToggleFeatured(university)} aria-label={university.featured ? `إلغاء تمييز ${university.nameAr}` : `تمييز ${university.nameAr}`} title={university.featured ? "إلغاء التمييز" : "تمييز الجامعة"} className="inline-flex size-9 items-center justify-center rounded-lg border border-[var(--line)] bg-white text-[var(--muted)] transition-colors hover:border-[var(--gold)] hover:bg-[var(--gold-soft)]/50 disabled:cursor-wait disabled:opacity-50">{isUpdating ? <SpinnerIcon className="size-4 animate-spin text-[var(--gold-dark)]" /> : <StarIcon className={`size-4 ${university.featured ? "fill-[var(--gold)] text-[var(--gold)]" : "text-[var(--muted)]"}`} />}</button>
    {canHardDelete ? <button type="button" onClick={() => onDelete(university)} aria-label={`حذف ${university.nameAr}`} title="حذف نهائي" className="inline-flex size-9 items-center justify-center rounded-lg border border-red-200 bg-white text-red-700 transition-colors hover:bg-red-50"><TrashIcon className="size-4" /></button> : null}
  </div>;
}

type UniversityRecordProps = UniversityActionsProps & { onNavigate: () => void };

function UniversityRow({ university, onNavigate, ...actions }: UniversityRecordProps) {
  return <tr tabIndex={0} aria-label={`فتح ${university.nameAr}`} onClick={(event) => activateRecordNavigation(event, onNavigate)} onKeyDown={(event) => activateRecordNavigation(event, onNavigate)} className="cursor-pointer transition-colors hover:bg-[var(--surface-subtle)]/80 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[var(--gold)]"><td className="px-4 py-4"><div className="flex items-center gap-2"><Link href={`/admin/universities/${university.id}`} className="font-bold text-[var(--navy)] hover:underline">{university.nameAr}</Link>{university.featured ? <span className="rounded border border-[var(--gold)] bg-[var(--gold-soft)] px-1.5 py-0.5 text-[11px] font-bold text-[var(--navy)]">مميزة</span> : null}</div></td><td className="px-4 py-4 text-sm text-[var(--navy)]">{university.country?.nameAr ?? "—"}{university.cityAr ? ` · ${university.cityAr}` : ""}</td><td className="hidden px-4 py-4 text-sm text-[var(--navy)] xl:table-cell">{university.universityType ? universityTypeLabel(university.universityType) : "غير محدد"}</td><td className="px-4 py-4"><StatusBadge status={university.status} /></td><td className="px-4 py-4 text-sm tabular-nums text-[var(--muted)]">{dateLabel(university.createdAt)}</td><td className="hidden px-4 py-4 text-sm tabular-nums text-[var(--muted)] xl:table-cell">{dateLabel(university.updatedAt)}</td><td className="px-4 py-4"><UniversityActions university={university} {...actions} /></td></tr>;
}

function UniversityCard({ university, onNavigate, ...actions }: UniversityRecordProps) {
  return <article tabIndex={0} aria-label={`فتح ${university.nameAr}`} onClick={(event) => activateRecordNavigation(event, onNavigate)} onKeyDown={(event) => activateRecordNavigation(event, onNavigate)} className="cursor-pointer rounded-2xl border border-[var(--line)] bg-white p-4 shadow-[var(--shadow-card)] transition-colors hover:border-[var(--gold)]/60 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--gold)]"><div className="flex justify-between gap-3"><div className="min-w-0"><h3 className="break-words font-bold text-[var(--navy)]">{university.nameAr}</h3><p className="mt-1 text-sm text-[var(--muted)]">{university.country?.nameAr ?? "—"}{university.cityAr ? ` · ${university.cityAr}` : ""}</p></div><StatusBadge status={university.status} /></div><div className="mt-3 flex flex-wrap items-center justify-between gap-3 border-t border-[var(--line)] pt-3 text-sm"><span className="text-[var(--muted)]">{university.universityType ? universityTypeLabel(university.universityType) : "غير محدد"}</span><span className="text-[var(--muted)]">{dateLabel(university.updatedAt)}</span></div><div className="mt-3 border-t border-[var(--line)] pt-3"><UniversityActions university={university} {...actions} /></div></article>;
}
