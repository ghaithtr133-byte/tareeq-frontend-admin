"use client";

import { useQuery } from "@tanstack/react-query";

import { scholarshipOptionApi, scholarshipOptionTypeForKind, type ScholarshipOptionKind } from "@/lib/api-client/scholarship-options";
import { normalizeApiError } from "@/lib/api-client/error";
import { queryKeys } from "@/lib/api-client/query-keys";
import { useAdminAccess } from "@/providers/admin-access-provider";

export function useScholarshipOptionCatalog(kind: ScholarshipOptionKind) {
  const access = useAdminAccess();
  return useQuery({
    queryKey: queryKeys.admin.scholarshipOptions.list(kind),
    enabled: !access.mockEnabled && Boolean(access.user),
    retry: false,
    staleTime: 5 * 60 * 1000,
    queryFn: async () => {
      try {
        const data = await scholarshipOptionApi.list(scholarshipOptionTypeForKind[kind]);
        return { ...data, items: [...data.items].sort((a, b) => a.sortOrder - b.sortOrder || a.nameAr.localeCompare(b.nameAr, "ar")) };
      } catch (error) {
        if (normalizeApiError(error).status === 401) access.reportContentUnauthorized();
        throw error;
      }
    },
  });
}
