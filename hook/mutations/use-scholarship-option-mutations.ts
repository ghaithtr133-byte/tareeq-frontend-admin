"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";

import { scholarshipOptionApi, type ScholarshipOptionUpdateInput } from "@/lib/api-client/scholarship-options";
import { normalizeApiError } from "@/lib/api-client/error";
import { queryKeys } from "@/lib/api-client/query-keys";
import { useAdminAccess } from "@/providers/admin-access-provider";

function useScholarshipOptionMutation<T, TResult>(write: (value: T) => Promise<TResult>) {
  const access = useAdminAccess();
  const queryClient = useQueryClient();
  return useMutation<TResult, Error, T>({
    retry: false,
    gcTime: 0,
    mutationFn: async (value: T) => {
      if (access.mockEnabled || !access.user) throw new Error("An authenticated administrator session is required.");
      try {
        return await write(value);
      } catch (error) {
        if (normalizeApiError(error).status === 401) access.reportContentUnauthorized();
        throw error;
      }
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: queryKeys.admin.scholarshipOptions.root }),
  });
}

export function useCreateScholarshipOption() {
  return useScholarshipOptionMutation(scholarshipOptionApi.create);
}

export function useUpdateScholarshipOption() {
  return useScholarshipOptionMutation<{ id: string; input: ScholarshipOptionUpdateInput }, Awaited<ReturnType<typeof scholarshipOptionApi.update>>>(
    ({ id, input }) => scholarshipOptionApi.update(id, input),
  );
}
