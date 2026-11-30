import assert from "node:assert/strict";
import test from "node:test";
import { AxiosError } from "axios";
import { apiClient } from "@/lib/api-client/client";
import { updateAuthenticatedUserName } from "@/lib/api-client/auth";
import { getAllowedDevApiEndpoint } from "@/lib/admin-dev-api-proxy";
import { changePasswordFormSchema } from "@/lib/change-password";
import { profileNameUpdateSchema } from "@/lib/profile";

const user = { id: "11111111-1111-4111-8111-111111111111", name: "اسم محدث", email: "admin@example.invalid", role: "ADMIN" as const };

test("profile update sends only a normalized name and accepts the documented user envelope", async () => {
  const previous = apiClient.defaults.adapter; const calls: { method?: string; url?: string; data: unknown }[] = [];
  apiClient.defaults.adapter = async config => { calls.push({ method: config.method, url: config.url, data: config.data }); return { config, status: 200, statusText: "OK", headers: {}, data: { success: true, data: { user } } }; };
  try { assert.deepEqual(await updateAuthenticatedUserName({ name: "  اسم   محدث " }), user); }
  finally { apiClient.defaults.adapter = previous; }
  assert.deepEqual(calls, [{ method: "patch", url: "/auth/me", data: '{"name":"اسم محدث"}' }]);
});

test("profile update and password confirmation reject unsupported or mismatched input before a request", async () => {
  assert.equal(profileNameUpdateSchema.safeParse({ name: "" }).success, false);
  assert.equal(profileNameUpdateSchema.safeParse({ name: "صالح", email: "not-allowed" }).success, false);
  assert.equal(changePasswordFormSchema.safeParse({ currentPassword: "CurrentPassword1", newPassword: "NewPassword123", confirmNewPassword: "DifferentPassword1" }).success, false);
  assert.equal(changePasswordFormSchema.safeParse({ currentPassword: "CurrentPassword1", newPassword: "NewPassword123", confirmNewPassword: "NewPassword123" }).success, true);
  const previous = apiClient.defaults.adapter; let calls = 0; apiClient.defaults.adapter = async () => { calls++; throw new Error("must not call network"); };
  try { await assert.rejects(() => updateAuthenticatedUserName({ name: "" })); assert.equal(calls, 0); }
  finally { apiClient.defaults.adapter = previous; }
});

test("development proxy permits only the documented self-profile PATCH", () => {
  assert.deepEqual(getAllowedDevApiEndpoint(["auth", "me"]), { path: "/auth/me", methods: ["GET", "PATCH", "OPTIONS"] });
  assert.equal(getAllowedDevApiEndpoint(["auth", "me", "role"]), undefined);
});

test("profile authentication failures retain their transport status for the UI", async () => {
  const previous = apiClient.defaults.adapter; const failure = new AxiosError("unauthorized", undefined, undefined, undefined, { config: {} as never, status: 401, statusText: "Unauthorized", headers: {}, data: {} });
  apiClient.defaults.adapter = async () => { throw failure; };
  try { await assert.rejects(() => updateAuthenticatedUserName({ name: "اسم صالح" }), error => error === failure); }
  finally { apiClient.defaults.adapter = previous; }
});
