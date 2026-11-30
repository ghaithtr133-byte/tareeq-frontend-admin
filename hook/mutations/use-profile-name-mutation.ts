"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { updateAuthenticatedUserName } from "@/lib/api-client/auth";
import { normalizeApiError } from "@/lib/api-client/error";
import { queryKeys } from "@/lib/api-client/query-keys";
import { profileNameUpdateSchema, type ProfileNameUpdate } from "@/lib/profile";
import { useAdminAccess } from "@/providers/admin-access-provider";

export function useProfileNameMutation() {
  const client = useQueryClient();
  const access = useAdminAccess();
  return useMutation({
    mutationKey: ["admin", "profile", "name"],
    gcTime: 0,
    retry: false,
    mutationFn: async (input: ProfileNameUpdate) => {
      if (access.mockEnabled || !access.user) throw new Error("A real authenticated session is required.");
      try { return await updateAuthenticatedUserName(profileNameUpdateSchema.parse(input)); }
      catch (error) {
        const status = normalizeApiError(error).status;
        if (status === 401) access.reportContentUnauthorized(); else if (status === 403) void access.refetchSession();
        throw error;
      }
    },
    onSuccess: (user) => {
      client.setQueryData(queryKeys.session, (current: { id?: string } | undefined) => current?.id === user.id ? user : current);
    },
  });
}
