import type { AxiosRequestConfig } from "axios";

import {
  parseArticleContentSuggestion,
  parseArticleSeoSuggestion,
  type ArticleContentSuggestion,
  type ArticleOptimizationInput,
  type ArticleSeoSuggestion,
} from "@/lib/article-ai-suggestions";
import { apiClient } from "@/lib/api-client/client";

/** The current contract accepts the unsaved Arabic article content and never persists it. */
export const articleAiApi = {
  async contentSuggestions(
    input: ArticleOptimizationInput,
    config?: Pick<AxiosRequestConfig, "signal">,
  ): Promise<ArticleContentSuggestion> {
    const response = await apiClient.post<unknown>("/admin/articles/content-suggestions", input, config);
    return parseArticleContentSuggestion(response.data);
  },
  async seoSuggestions(
    input: ArticleOptimizationInput,
    config?: Pick<AxiosRequestConfig, "signal"> & { includeSlug?: boolean },
  ): Promise<ArticleSeoSuggestion> {
    const { includeSlug, ...requestConfig } = config ?? {};
    const response = await apiClient.post<unknown>(
      "/admin/articles/seo-suggestions",
      includeSlug ? { ...input, includeSlug: true } : input,
      requestConfig,
    );
    return parseArticleSeoSuggestion(response.data);
  },
};
