import assert from "node:assert/strict";
import test from "node:test";
import React from "react";
import { renderToString } from "react-dom/server";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { AxiosError } from "axios";

import { apiClient } from "@/lib/api-client/client";
import { queryKeys } from "@/lib/api-client/query-keys";
import { useUpdateContent } from "@/hook/mutations/use-content-mutations";
import { AdminAccessProvider } from "@/providers/admin-access-provider";

const actor = { id: "11111111-1111-4111-8111-111111111111", role: "ADMIN" as const, name: "Local", email: "fixture@example.invalid" };
const id = "22222222-2222-4222-8222-222222222222";

function updateHook(client: QueryClient) {
  let mutate!: ReturnType<typeof useUpdateContent<"articles">>["mutateAsync"];
  function Harness() { mutate = useUpdateContent("articles").mutateAsync; return null; }
  renderToString(<QueryClientProvider client={client}><AdminAccessProvider mockEnabled={false}><Harness /></AdminAccessProvider></QueryClientProvider>);
  return mutate;
}

test("featured mutation sends only featured, refreshes featured-only lists, and retains cached state on failure", async () => {
  const client = new QueryClient();
  client.setQueryData(queryKeys.session, actor);
  const mutate = updateHook(client);
  const original = apiClient.defaults.adapter;
  const listKey = queryKeys.admin.content.list("articles", { page: 1, limit: 12 });
  const featuredListKey = queryKeys.admin.content.list("articles", { page: 1, limit: 12, featured: "true" });
  const previous = { id, featured: false, titleAr: "مقال محلي" };
  client.setQueryData(listKey, { items: [previous], pagination: { page: 1, limit: 12, total: 1, totalPages: 1 } });
  client.setQueryData(featuredListKey, { items: [], pagination: { page: 1, limit: 12, total: 0, totalPages: 0 } });

  try {
    apiClient.defaults.adapter = async config => {
      assert.equal(config.method, "patch");
      assert.equal(config.url, `/admin/articles/${id}`);
      assert.deepEqual(JSON.parse(String(config.data)), { featured: true });
      return { config, data: { success: true, data: { ...previous, featured: true } }, headers: {}, status: 200, statusText: "OK" };
    };
    await mutate({ id, input: { featured: true } });
    assert.deepEqual(client.getQueryData(listKey), { items: [{ ...previous, featured: true }], pagination: { page: 1, limit: 12, total: 1, totalPages: 1 } });
    assert.equal(client.getQueryState(featuredListKey)?.isInvalidated, true);

    apiClient.defaults.adapter = async config => {
      throw new AxiosError("Synthetic failure", undefined, config, {}, { config, status: 403, statusText: "Forbidden", headers: {}, data: {} });
    };
    await assert.rejects(mutate({ id, input: { featured: false } }));
    assert.deepEqual(client.getQueryData(listKey), { items: [{ ...previous, featured: true }], pagination: { page: 1, limit: 12, total: 1, totalPages: 1 } });
  } finally {
    apiClient.defaults.adapter = original;
    client.clear();
  }
});
