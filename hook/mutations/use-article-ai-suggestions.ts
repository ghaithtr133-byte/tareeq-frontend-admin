"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";

import { articleAiApi } from "@/lib/api-client/article-ai";
import { normalizeApiError } from "@/lib/api-client/error";
import type { ArticleOptimizationInput } from "@/lib/article-ai-suggestions";
import { assertContentSession, captureContentSession, type ContentSessionContext } from "@/lib/content-session";
import { useAdminAccess } from "@/providers/admin-access-provider";

type SuggestionRequest = { input: ArticleOptimizationInput; signal?: AbortSignal; includeSlug?: boolean; context: ContentSessionContext };

function useArticleAiMutation<TResult>(
  request: (input: ArticleOptimizationInput, options?: { signal?: AbortSignal; includeSlug?: boolean }) => Promise<TResult>,
) {
  const queryClient = useQueryClient();
  const access = useAdminAccess();
  const mutation = useMutation<TResult, unknown, SuggestionRequest>({
    gcTime: 0,
    retry: false,
    mutationFn: async ({ input, signal, includeSlug, context }: SuggestionRequest) => {
      assertContentSession(queryClient, context);
      try {
        const result = await request(input, { signal, includeSlug });
        assertContentSession(queryClient, context);
        return result;
      } catch (error) {
        assertContentSession(queryClient, context, error);
        if (normalizeApiError(error).status === 401) access.reportContentUnauthorized();
        throw error;
      }
    },
  });

  return {
    ...mutation,
    generate: (input: ArticleOptimizationInput, options?: { signal?: AbortSignal; includeSlug?: boolean }) =>
      mutation.mutateAsync({
        input,
        signal: options?.signal,
        includeSlug: options?.includeSlug,
        context: captureContentSession(queryClient, access.user?.id, access.mockEnabled),
      }),
  };
}

export function useArticleContentSuggestions() {
  return useArticleAiMutation((input, options) => articleAiApi.contentSuggestions(input, { signal: options?.signal }));
}

export function useArticleSeoSuggestions() {
  return useArticleAiMutation((input, options) => articleAiApi.seoSuggestions(input, options));
}
