"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";

import { normalizeApiError } from "@/lib/api-client/error";
import { queryKeys } from "@/lib/api-client/query-keys";
import {
  studyLanguageCatalogApi,
  type StudyLanguageCreateInput,
  type StudyLanguageUpdateInput,
} from "@/lib/api-client/study-languages";
import { useAdminAccess } from "@/providers/admin-access-provider";

function useStudyLanguageMutation<T, TResult>(write: (value: T) => Promise<TResult>) {
  const access = useAdminAccess();
  const queryClient = useQueryClient();
  return useMutation<TResult, Error, T>({
    retry: false,
    gcTime: 0,
    mutationFn: async (value) => {
      if (access.mockEnabled || !access.user) throw new Error("An authenticated administrator session is required.");
      try {
        return await write(value);
      } catch (error) {
        if (normalizeApiError(error).status === 401) access.reportContentUnauthorized();
        throw error;
      }
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: queryKeys.admin.studyLanguages }),
  });
}

export function useCreateStudyLanguage() {
  return useStudyLanguageMutation<StudyLanguageCreateInput, Awaited<ReturnType<typeof studyLanguageCatalogApi.create>>>(
    studyLanguageCatalogApi.create,
  );
}

export function useUpdateStudyLanguage() {
  return useStudyLanguageMutation<{ id: string; input: StudyLanguageUpdateInput }, Awaited<ReturnType<typeof studyLanguageCatalogApi.update>>>(
    ({ id, input }) => studyLanguageCatalogApi.update(id, input),
  );
}
