"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";

import type { Article, ArticleListParams, PublicationStatus } from "@/lib/api-client/content";
import { featuredUpdateErrorMessage } from "@/lib/content-featured-error";
import { ArticleHardDeleteDialog } from "@/components/content/article-hard-delete-dialog";
import { ErrorState } from "@/components/dashboard/states";
import { DebouncedSearchBar } from "@/components/ui/debounced-search-bar";
import { NumberedPagination } from "@/components/ui/numbered-pagination";
import { activateRecordNavigation } from "@/components/ui/record-navigation";
import { SearchableSelect } from "@/components/ui/searchable-select";
import { SwitchToggle } from "@/components/ui/switch-toggle";
import {
  CheckIcon,
  ChevronDownIcon,
  InboxIcon,
  PencilIcon,
  PlusIcon,
  RotateCcwIcon,
  SearchIcon,
  SpinnerIcon,
  StarIcon,
  TrashIcon,
} from "@/components/ui/admin-icons";
import { useContentList, useContentSelector, useInfiniteContentList } from "@/hook/queries/use-content-queries";
import { useUpdateContent } from "@/hook/mutations/use-content-mutations";
import { useAdminAccess } from "@/providers/admin-access-provider";
import type { ListSearchParams } from "@/lib/content-filters";
import {
  activeArticlesAdditionalFilters,
  ARTICLES_MOBILE_PAGE_LIMIT,
  ARTICLE_STATUS_FILTER_OPTIONS,
  ARTICLE_STATUS_LABELS,
  buildArticlesFilterUrlParams,
  formatArticleDate,
  hasActiveArticlesFilters,
  parseArticlesListFilters,
} from "@/lib/articles-list-helpers";

const statusStyles: Record<PublicationStatus, string> = {
  DRAFT: "border-amber-200/90 bg-amber-50/90 text-amber-900",
  PUBLISHED: "border-emerald-200/90 bg-emerald-50/90 text-emerald-900",
  ARCHIVED: "border-slate-200 bg-slate-100 text-slate-700",
};

function ArticleStatusBadge({ status }: { status: PublicationStatus }) {
  return (
    <span className={`inline-flex shrink-0 items-center gap-1.5 rounded-md border px-2.5 py-1 text-[13px] font-semibold whitespace-nowrap ${statusStyles[status]}`}>
      {status === "PUBLISHED" ? <CheckIcon className="size-3.5 text-emerald-700" /> : null}
      {ARTICLE_STATUS_LABELS[status]}
    </span>
  );
}

function ArticleRelations({ article }: { article: Article }) {
  if (!article.country?.nameAr && !article.university?.nameAr) {
    return <span className="text-[13px] text-[var(--muted)]">غير مرتبط</span>;
  }
  return (
    <div className="min-w-0 space-y-0.5 text-[13px] text-[var(--navy)]">
      {article.country?.nameAr ? <p className="truncate">{article.country.nameAr}</p> : null}
      {article.university?.nameAr ? <p className="truncate text-[var(--muted)]">{article.university.nameAr}</p> : null}
    </div>
  );
}

function ArticleSkeleton({ mobileOnly = false }: { mobileOnly?: boolean }) {
  return (
    <div aria-busy="true" aria-label={mobileOnly ? "جارٍ تحميل المزيد من المقالات" : "جارٍ تحميل المقالات"}>
      <div className={`${mobileOnly ? "" : "hidden md:block"} overflow-hidden rounded-2xl border border-[var(--line)] bg-white shadow-[var(--shadow-card)]`}>
        <div className="divide-y divide-[var(--line)]">
          {Array.from({ length: mobileOnly ? 2 : 5 }).map((_, index) => (
            <div key={index} className="grid min-h-[76px] grid-cols-12 items-center gap-3 px-4 py-3.5">
              <div className="col-span-4 space-y-2"><div className="h-4 w-48 animate-pulse rounded bg-slate-200/80" /><div className="h-3 w-36 animate-pulse rounded bg-slate-100" /></div>
              <div className="col-span-2 h-4 w-24 animate-pulse rounded bg-slate-100" />
              <div className="col-span-2 h-7 w-16 animate-pulse rounded bg-slate-100" />
              <div className="col-span-2 h-4 w-20 animate-pulse rounded bg-slate-100" />
              <div className="col-span-2 h-9 w-20 animate-pulse rounded bg-slate-100" />
            </div>
          ))}
        </div>
      </div>
      {!mobileOnly ? <div className="grid gap-3 md:hidden">{Array.from({ length: 5 }).map((_, index) => <div key={index} className="h-44 animate-pulse rounded-2xl border border-[var(--line)] bg-white" />)}</div> : null}
    </div>
  );
}

function ArticlesEmptyState({ filtered, onReset }: { filtered: boolean; onReset: () => void }) {
  return (
    <section className="rounded-2xl border border-[var(--line)] bg-white px-6 py-10 text-center shadow-[var(--shadow-card)]">
      <div className="mx-auto mb-3.5 grid size-12 place-items-center rounded-xl border border-[var(--line)] bg-[var(--surface-subtle)] text-[var(--navy)]">
        {filtered ? <SearchIcon className="size-5" /> : <InboxIcon className="size-5" />}
      </div>
      <h3 className="text-lg font-bold text-[var(--navy)]">{filtered ? "لا توجد مقالات مطابقة" : "لا توجد مقالات مضافة بعد"}</h3>
      <p className="mx-auto mt-1.5 max-w-md text-sm leading-6 text-[var(--muted)]">
        {filtered ? "لم يتم العثور على مقالات تطابق البحث أو الفلاتر الحالية." : "أضف أول مقال لبدء إدارة المحتوى وحالات النشر."}
      </p>
      <div className="mt-5 flex justify-center">
        {filtered ? <button type="button" onClick={onReset} className="inline-flex h-10 items-center gap-2 rounded-xl border border-[var(--line)] bg-white px-4 text-sm font-semibold text-[var(--navy)] hover:bg-slate-50"><RotateCcwIcon className="size-4" />إعادة ضبط الفلاتر</button> : <Link href="/admin/articles/new" className="inline-flex h-10 items-center gap-2 rounded-xl bg-[var(--navy)] px-4 text-sm font-semibold text-white hover:bg-[var(--navy-light)]"><PlusIcon className="size-4" />إضافة مقال</Link>}
      </div>
    </section>
  );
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

export function ArticlesListPage({ searchParams }: { searchParams: ListSearchParams }) {
  const router = useRouter();
  const pathname = usePathname();
  const access = useAdminAccess();
  const desktop = useDesktopLayout();
  const filters = useMemo(() => parseArticlesListFilters(searchParams), [searchParams]);
  const filtersActive = useMemo(() => hasActiveArticlesFilters(filters), [filters]);
  const additionalCount = useMemo(() => activeArticlesAdditionalFilters(filters), [filters]);
  const [additionalOpen, setAdditionalOpen] = useState(() => additionalCount > 0);
  const [previousAdditionalCount, setPreviousAdditionalCount] = useState(additionalCount);
  const [articleToDelete, setArticleToDelete] = useState<Article>();
  const [notice, setNotice] = useState("");
  const [rowError, setRowError] = useState("");
  const [updatingFeaturedId, setUpdatingFeaturedId] = useState<string>();
  const sentinelRef = useRef<HTMLDivElement>(null);

  if (additionalCount !== previousAdditionalCount) {
    setPreviousAdditionalCount(additionalCount);
    if (additionalCount) setAdditionalOpen(true);
  }

  const applyPatch = useCallback((patch: Partial<Record<keyof ArticleListParams, string | number | undefined>>, resetPage = true) => {
    const params = buildArticlesFilterUrlParams(filters, patch, { resetPage });
    router.push(`${pathname}?${params.toString()}`);
  }, [filters, pathname, router]);

  const handleSearch = useCallback((search: string) => {
    applyPatch({ search: search || undefined });
  }, [applyPatch]);
  const reset = useCallback(() => router.push(pathname), [pathname, router]);

  const countrySelector = useContentSelector("countries", "newest");
  const desktopList = useContentList("articles", filters, desktop === true);
  const infiniteFilters = useMemo(
    () => ({
      search: filters.search,
      country: filters.country,
      status: filters.status,
      featured: filters.featured,
      sort: filters.sort,
    }),
    [filters.country, filters.featured, filters.search, filters.sort, filters.status],
  );
  const mobileList = useInfiniteContentList("articles", infiniteFilters, ARTICLES_MOBILE_PAGE_LIMIT, desktop === false);
  const updateArticle = useUpdateContent("articles");

  const countryOptions = useMemo(() => countrySelector.items.map((country) => ({
    value: country.slug,
    label: country.nameAr,
    sublabel: country.nameEn ?? country.slug,
  })), [countrySelector.items]);

  const mobileArticles = useMemo(() => {
    const unique = new Map<string, Article>();
    for (const page of mobileList.data?.pages ?? []) {
      for (const article of page.items) unique.set(article.id, article);
    }
    return [...unique.values()];
  }, [mobileList.data?.pages]);
  const { fetchNextPage, hasNextPage, isFetchingNextPage } = mobileList;

  useEffect(() => {
    if (desktop !== false || !sentinelRef.current || !hasNextPage || isFetchingNextPage) return;
    const observer = new IntersectionObserver((entries) => {
      if (entries[0]?.isIntersecting) void fetchNextPage();
    }, { rootMargin: "240px" });
    observer.observe(sentinelRef.current);
    return () => observer.disconnect();
  }, [desktop, fetchNextPage, hasNextPage, isFetchingNextPage]);

  if (desktop === undefined) return <ArticleSkeleton />;

  const desktopItems = desktopList.data?.items ?? [];
  const desktopPagination = desktopList.data?.pagination;
  const visibleItems = desktop ? desktopItems : mobileArticles;
  const isPending = desktop ? desktopList.isPending : mobileList.isPending;
  const isError = desktop ? desktopList.isError : mobileList.isError;
  const retry = desktop ? () => void desktopList.refetch() : () => void mobileList.refetch();
  const canHardDelete = !access.mockEnabled && (access.user?.role === "ADMIN" || access.user?.role === "SUPER_ADMIN");

  async function toggleFeatured(article: Article) {
    if (updatingFeaturedId) return;
    setRowError("");
    setUpdatingFeaturedId(article.id);
    try {
      await updateArticle.mutateAsync({ id: article.id, input: { featured: !article.featured } });
    } catch (error) {
      const message = featuredUpdateErrorMessage(error);
      if (message) setRowError(message);
    } finally {
      setUpdatingFeaturedId(undefined);
    }
  }

  return (
    <section className="space-y-4">
      <header className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div className="min-w-0">
          <h2 className="text-[26px] font-bold leading-tight tracking-tight text-[var(--navy)] sm:text-[28px]">المقالات</h2>
          <p className="mt-1 text-[15px] leading-6 text-[var(--muted)]">إدارة المقالات وحالات نشرها والمحتوى المرتبط بها</p>
        </div>
        <Link href="/admin/articles/new" className="inline-flex h-11 shrink-0 items-center justify-center gap-2 rounded-xl bg-[var(--navy)] px-4 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-[var(--navy-light)]"><PlusIcon className="size-4" />إضافة مقال</Link>
      </header>

      <div className="flex flex-wrap items-end gap-3">
        <DebouncedSearchBar className="w-full sm:w-80 sm:max-w-xs sm:shrink-0" value={filters.search ?? ""} onDebouncedChange={handleSearch} delayMs={1000} placeholder="ابحث عن مقال..." ariaLabel="بحث في المقالات" isFetching={desktop ? desktopList.isFetching : mobileList.isFetching} />
        <SearchableSelect className="w-full sm:w-48" id="articles-status-filter" label="حالة النشر" value={filters.status ?? ""} onChange={(status) => applyPatch({ status: status || undefined })} options={ARTICLE_STATUS_FILTER_OPTIONS} placeholder="جميع الحالات" clearLabel="جميع الحالات" searchPlaceholder="ابحث في حالات النشر..." />
        <div className="shrink-0"><SwitchToggle id="articles-featured-filter" label="عرض المميزة فقط" checked={filters.featured === "true"} showStarIcon onChange={(checked) => applyPatch({ featured: checked ? "true" : undefined })} /></div>
        <button type="button" aria-expanded={additionalOpen} onClick={() => setAdditionalOpen((open) => !open)} className={`inline-flex h-10 items-center gap-2 rounded-lg border px-3 text-xs font-semibold ${additionalOpen || additionalCount ? "border-[var(--gold)] bg-[var(--gold-soft)]/60 text-[var(--navy)]" : "border-[var(--line)] bg-white text-[var(--navy)] hover:bg-slate-50"}`}>
          فلاتر إضافية{additionalCount ? <span className="rounded bg-[var(--navy)] px-1.5 py-0.5 text-[11px] text-white">{additionalCount}</span> : null}<ChevronDownIcon className={`size-3.5 transition-transform ${additionalOpen ? "rotate-180" : ""}`} />
        </button>
        {filtersActive ? <button type="button" onClick={reset} className="inline-flex h-10 items-center gap-1.5 rounded-lg border border-[var(--line)] bg-white px-3 text-xs font-semibold text-[var(--navy)] hover:bg-slate-50"><RotateCcwIcon className="size-3.5" />إعادة ضبط</button> : null}
      </div>

      {additionalOpen ? <div className="flex flex-wrap items-end gap-3 border-t border-[var(--line)] pt-3">
        <SearchableSelect className="w-full sm:w-48" id="articles-country-filter" label="الدولة المرتبطة" value={filters.country ?? ""} onChange={(country) => applyPatch({ country: country || undefined })} options={countryOptions} placeholder="الكل" clearLabel="الكل" searchPlaceholder="ابحث في جميع الدول..." searchValue={countrySelector.search} onSearchChange={countrySelector.setSearch} onOpenChange={countrySelector.setOpen} isLoading={countrySelector.isFetching || countrySelector.isSearchPending} isError={countrySelector.isError} onRetry={() => void countrySelector.refetch()} hasMore={!countrySelector.isSearchPending && Boolean(countrySelector.hasNextPage)} isLoadingMore={countrySelector.isFetchingNextPage} onLoadMore={() => void countrySelector.fetchNextPage()} endMessage="تم عرض جميع الدول المطابقة." />
        <p className="max-w-xl self-end text-[11px] leading-5 text-[var(--muted)]">لا يدعم عقد قائمة المقالات الحالي التصفية حسب الجامعة أو المنحة المرتبطة؛ لم تُضف تصفية محلية بديلة.</p>
      </div> : null}

      {notice ? <p role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-800">{notice}</p> : null}

      {rowError ? <p role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-800">{rowError}</p> : null}
      {isPending ? <ArticleSkeleton /> : null}
      {isError ? <ErrorState action={<button type="button" onClick={retry} className="rounded-xl bg-[var(--navy)] px-4 py-2 text-sm font-semibold text-white">إعادة المحاولة</button>} /> : null}
      {!isPending && !isError && visibleItems.length === 0 ? <ArticlesEmptyState filtered={filtersActive} onReset={reset} /> : null}

      {!isPending && !isError && visibleItems.length > 0 ? <>
        <div className="hidden overflow-x-auto rounded-2xl border border-[var(--line)] bg-white shadow-[var(--shadow-card)] md:block">
          <table className="w-full border-collapse text-right">
            <thead className="border-b border-[var(--line)] bg-[var(--surface-subtle)] text-[13px] font-semibold text-[var(--muted)]"><tr>
              <th scope="col" className="px-4 py-3.5">المقال</th><th scope="col" className="admin-table-wide hidden px-4 py-3.5 2xl:table-cell">المحتوى المرتبط</th><th scope="col" className="px-4 py-3.5">حالة النشر</th><th scope="col" className="hidden px-4 py-3.5 lg:table-cell">تاريخ النشر</th><th scope="col" className="admin-table-wide hidden px-4 py-3.5 2xl:table-cell">آخر تحديث</th><th scope="col" className="w-px px-4 py-3.5 text-right">الإجراءات</th>
            </tr></thead>
            <tbody className="divide-y divide-[var(--line)]">{desktopItems.map((article) => <tr key={article.id} tabIndex={0} aria-label={`فتح ${article.titleAr}`} onClick={(event) => activateRecordNavigation(event, () => router.push(`/admin/articles/${article.id}`))} onKeyDown={(event) => activateRecordNavigation(event, () => router.push(`/admin/articles/${article.id}`))} className="cursor-pointer transition-colors hover:bg-[var(--surface-subtle)]/80 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[var(--gold)]">
              <td className="px-4 py-3.5"><Link href={`/admin/articles/${article.id}`} className="block truncate font-bold text-[var(--navy)] hover:text-[var(--gold-dark)] hover:underline">{article.titleAr}</Link><div className="mt-1 flex items-center gap-2"><p className="line-clamp-1 text-[13px] text-[var(--muted)]">{article.summaryAr}</p></div></td>
              <td className="admin-table-wide hidden px-4 py-3.5 2xl:table-cell"><ArticleRelations article={article} /></td><td className="px-4 py-3.5"><ArticleStatusBadge status={article.status} /></td><td className="hidden px-4 py-3.5 text-[13px] text-[var(--muted)] tabular-nums lg:table-cell">{article.publishedAt ? formatArticleDate(article.publishedAt) : "لم يُنشر"}</td><td className="admin-table-wide hidden px-4 py-3.5 text-[13px] text-[var(--muted)] tabular-nums 2xl:table-cell">{formatArticleDate(article.updatedAt)}</td>
              <td className="w-px px-4 py-3.5 text-right"><div className="inline-flex items-center gap-1.5"><Link href={`/admin/articles/${article.id}`} aria-label={`تعديل ${article.titleAr}`} title={`تعديل ${article.titleAr}`} className="inline-flex size-9 items-center justify-center rounded-lg border border-[var(--line)] bg-white text-[var(--navy)] transition-colors hover:border-[var(--navy)] hover:bg-[var(--navy)] hover:text-white"><PencilIcon className="size-4" /></Link><button type="button" disabled={updatingFeaturedId === article.id} onClick={() => void toggleFeatured(article)} aria-label={article.featured ? `إلغاء تمييز ${article.titleAr}` : `تمييز ${article.titleAr}`} title={article.featured ? "إلغاء التمييز" : "تمييز المقال"} className="inline-flex size-9 items-center justify-center rounded-lg border border-[var(--line)] bg-white text-[var(--muted)] transition-colors hover:border-[var(--gold)] hover:bg-[var(--gold-soft)]/50 disabled:cursor-wait disabled:opacity-50">{updatingFeaturedId === article.id ? <SpinnerIcon className="size-4 animate-spin text-[var(--gold-dark)]" /> : <StarIcon className={`size-4 ${article.featured ? "fill-[var(--gold)] text-[var(--gold)]" : "text-[var(--muted)]"}`} />}</button>{canHardDelete ? <button type="button" onClick={() => { setNotice(""); setArticleToDelete(article); }} aria-label={`حذف ${article.titleAr}`} title="حذف نهائي" className="inline-flex size-9 items-center justify-center rounded-lg border border-red-200 bg-white text-red-700 transition-colors hover:bg-red-50"><TrashIcon className="size-4" /></button> : null}</div></td>
            </tr>)}</tbody>
          </table>
        </div>

        <div role="list" aria-label="بطاقات المقالات" className="space-y-3 md:hidden">{mobileArticles.map((article) => <article key={article.id} role="listitem" tabIndex={0} aria-label={`فتح ${article.titleAr}`} onClick={(event) => activateRecordNavigation(event, () => router.push(`/admin/articles/${article.id}`))} onKeyDown={(event) => activateRecordNavigation(event, () => router.push(`/admin/articles/${article.id}`))} className="cursor-pointer space-y-3 rounded-2xl border border-[var(--line)] bg-white p-4 shadow-[var(--shadow-card)] transition-colors hover:border-[var(--gold)]/60 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--gold)]">
          <div className="flex items-start justify-between gap-3"><div className="min-w-0"><h3 className="break-words text-base font-bold text-[var(--navy)]">{article.titleAr}</h3>{article.summaryAr ? <p className="mt-1 line-clamp-2 text-[13px] leading-5 text-[var(--muted)]">{article.summaryAr}</p> : null}</div><ArticleStatusBadge status={article.status} /></div>
          <div className="flex flex-wrap items-center gap-2 border-y border-[var(--line)] py-2.5"><ArticleRelations article={article} /></div>
          <div className="flex items-center justify-between gap-3 text-[13px] text-[var(--muted)]"><span>{article.publishedAt ? `نُشر: ${formatArticleDate(article.publishedAt)}` : `تحديث: ${formatArticleDate(article.updatedAt)}`}</span><div className="flex items-center gap-1.5"><Link href={`/admin/articles/${article.id}`} aria-label={`تعديل ${article.titleAr}`} title={`تعديل ${article.titleAr}`} className="inline-flex size-10 items-center justify-center rounded-lg bg-[var(--navy)] text-white"><PencilIcon className="size-4" /></Link><button type="button" disabled={updatingFeaturedId === article.id} onClick={() => void toggleFeatured(article)} aria-label={article.featured ? `إلغاء تمييز ${article.titleAr}` : `تمييز ${article.titleAr}`} title={article.featured ? "إلغاء التمييز" : "تمييز المقال"} className="inline-flex size-10 items-center justify-center rounded-lg border border-[var(--line)] bg-white text-[var(--muted)] disabled:cursor-wait disabled:opacity-50">{updatingFeaturedId === article.id ? <SpinnerIcon className="size-4 animate-spin text-[var(--gold-dark)]" /> : <StarIcon className={`size-4 ${article.featured ? "fill-[var(--gold)] text-[var(--gold)]" : "text-[var(--muted)]"}`} />}</button>{canHardDelete ? <button type="button" onClick={() => { setNotice(""); setArticleToDelete(article); }} className="inline-flex size-10 items-center justify-center rounded-lg border border-red-200 text-red-700 hover:bg-red-50" aria-label={`حذف ${article.titleAr}`} title="حذف نهائي"><TrashIcon className="size-4" /></button> : null}</div></div>
        </article>)}</div>

        {desktop && desktopPagination ? (
          <NumberedPagination
            page={desktopPagination.page}
            totalPages={desktopPagination.totalPages}
            total={desktopPagination.total}
            itemLabel="مقال"
            isFetching={desktopList.isFetching}
            onPageChange={(page) => applyPatch({ page }, false)}
          />
        ) : null}

        {desktop === false ? <div className="space-y-3 md:hidden"><div ref={sentinelRef} aria-hidden="true" />{mobileList.isFetchingNextPage ? <ArticleSkeleton mobileOnly /> : null}{mobileList.hasNextPage ? <button type="button" onClick={() => void mobileList.fetchNextPage()} disabled={mobileList.isFetchingNextPage} className="mx-auto flex h-10 items-center rounded-xl border border-[var(--line)] bg-white px-4 text-sm font-semibold text-[var(--navy)] disabled:opacity-50">تحميل المزيد</button> : <p className="py-1 text-center text-xs text-[var(--muted)]">تم عرض كل المقالات.</p>}</div> : null}
      </> : null}
      {articleToDelete ? <ArticleHardDeleteDialog article={articleToDelete} onClose={() => setArticleToDelete(undefined)} onDeleted={() => { setArticleToDelete(undefined); setNotice("تم حذف المقال نهائياً بنجاح."); }} /> : null}
    </section>
  );
}
