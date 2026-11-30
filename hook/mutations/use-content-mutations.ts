"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";

import { normalizeApiError } from "@/lib/api-client/error";
import type { AdminContentResource, ContentTypeMap } from "@/lib/api-client/content";
import { queryKeys } from "@/lib/api-client/query-keys";
import { useAdminAccess, useContentRepository } from "@/providers/admin-access-provider";
import { assertContentSession, captureContentSession, type ContentSessionContext } from "@/lib/content-session";

export async function invalidateContentAfterCreate(queryClient: Pick<ReturnType<typeof useQueryClient>, "invalidateQueries">) {
  await Promise.all([
    queryClient.invalidateQueries({ queryKey: queryKeys.admin.content.lists() }),
    // Countries, universities, and scholarships are all form relationships.
    // A successful create must therefore refresh selector collections too.
    queryClient.invalidateQueries({ queryKey: queryKeys.admin.content.selectors() }),
  ]);
}

function isFeaturedOnlyUpdate(value: unknown): value is { id: string; input: { featured: boolean } } {
  if (!value || typeof value !== "object") return false;
  const candidate = value as { id?: unknown; input?: unknown };
  if (typeof candidate.id !== "string" || !candidate.input || typeof candidate.input !== "object") return false;
  const input = candidate.input as Record<string, unknown>;
  return Object.keys(input).length === 1 && typeof input.featured === "boolean";
}

type CachedContentPage = { items: Array<{ id: string }>; pagination: unknown };

function replaceCachedRecord(value: unknown, record: { id: string }) {
  const replacePage = (page: CachedContentPage) => ({
    ...page,
    items: page.items.map(item => item.id === record.id ? { ...item, ...record } : item),
  });
  if (typeof value !== "object" || value === null) return value;
  if (Array.isArray((value as { items?: unknown }).items)) return replacePage(value as CachedContentPage);
  if (Array.isArray((value as { pages?: unknown }).pages)) {
    const paged = value as { pages: CachedContentPage[] };
    return { ...paged, pages: paged.pages.map(replacePage) };
  }
  return value;
}

/** Keep ordinary cached lists responsive; featured-only lists must refetch to preserve server featuredAt ordering. */
export async function updateFeaturedContentCaches(
  queryClient: ReturnType<typeof useQueryClient>,
  resource: AdminContentResource,
  record: ContentTypeMap[AdminContentResource]["record"],
) {
  const queries = queryClient.getQueryCache().findAll({ queryKey: queryKeys.admin.content.resourceLists(resource) });
  for (const query of queries) {
    const params = query.queryKey[4] as { featured?: unknown } | undefined;
    if (params?.featured === "true") continue;
    queryClient.setQueryData(query.queryKey, value => replaceCachedRecord(value, record));
  }
  await queryClient.invalidateQueries({
    predicate: query => {
      if (query.queryKey[0] !== "admin" || query.queryKey[1] !== "content" || query.queryKey[2] !== "list" || query.queryKey[3] !== resource) return false;
      return (query.queryKey[4] as { featured?: unknown } | undefined)?.featured === "true";
    },
  });
}

function useGuardedContentMutation<K extends AdminContentResource, V>(resource: K, write: (value: V) => Promise<ContentTypeMap[K]["record"]>, create: boolean) {
  const queryClient = useQueryClient();
  const access = useAdminAccess();
  const mutation = useMutation({
    gcTime: 0,
    mutationFn: async ({ value, context }: { value: V; context: ContentSessionContext }) => {
      assertContentSession(queryClient, context);
      try {
        const record = await write(value);
        assertContentSession(queryClient, context);
        return record;
      } catch (error) {
        // Late failures must not revalidate or disturb another session either.
        assertContentSession(queryClient, context, error);
        if (normalizeApiError(error).status === 401) access.reportContentUnauthorized();
        throw error;
      }
    },
    retry: false,
    onSuccess: async (record, { context, value }) => {
      assertContentSession(queryClient, context);
      if (create) await invalidateContentAfterCreate(queryClient);
      else {
        queryClient.setQueryData(queryKeys.admin.content.detail(resource, record.id), record);
        // A star action only changes featured/featuredAt server-side. Refresh the
        // featured-only result set, while ordinary cached lists update in place.
        if (isFeaturedOnlyUpdate(value)) {
          await updateFeaturedContentCaches(queryClient, resource, record);
        } else {
          await Promise.all([
            queryClient.invalidateQueries({ queryKey: queryKeys.admin.content.resourceLists(resource) }),
            queryClient.invalidateQueries({ queryKey: queryKeys.admin.content.detail(resource, record.id) }),
            queryClient.invalidateQueries({ queryKey: queryKeys.admin.content.selector(resource) }),
          ]);
        }
      }
    },
  });
  async function mutateAsync(value: V) {
    const context = captureContentSession(queryClient, access.user?.id, access.mockEnabled);
    const record = await mutation.mutateAsync({ value, context });
    // Also guard the caller's redirect/success continuation after async invalidation.
    assertContentSession(queryClient, context);
    return record;
  }
  return { ...mutation, mutateAsync, mutate: (value: V) => { void mutateAsync(value).catch(() => undefined); } };
}

export function useCreateContent<K extends AdminContentResource>(resource: K) {
  const getApi = useContentRepository();
  return useGuardedContentMutation(resource, (input: ContentTypeMap[K]["input"]) => getApi(resource).create(input), true);
}

export function useUpdateContent<K extends AdminContentResource>(resource: K) {
  const getApi = useContentRepository();
  return useGuardedContentMutation(resource, ({ id, input }: { id: string; input: ContentTypeMap[K]["input"] }) => getApi(resource).update(id, input), false);
}
