import assert from "node:assert/strict";
import test from "node:test";

import { AxiosError } from "axios";

import { apiClient } from "@/lib/api-client/client";
import { refreshSession } from "@/lib/api-client/auth";
import {
  SessionRecoveryUnavailableError,
  TerminalSessionRecoveryError,
  subscribeSessionRecovery,
} from "@/lib/api-client/session-recovery";

const user = { id: "11111111-1111-4111-8111-111111111111", name: "Fixture", email: "fixture@example.invalid", role: "ADMIN" as const };

function unauthorized(config: object) {
  return new AxiosError("expired", undefined, config as never, {}, {
    config: config as never,
    status: 401,
    statusText: "Unauthorized",
    headers: {},
    data: { success: false, error: { code: "AUTHENTICATION_REQUIRED", message: "expired" } },
  });
}

test("session recovery transparently refreshes and replays one rejected GET", async () => {
  const previous = apiClient.defaults.adapter;
  const calls: string[] = [];
  let recovered: unknown;
  const unsubscribe = subscribeSessionRecovery({ onRecovered: (session) => { recovered = session; } });
  let protectedCalls = 0;
  apiClient.defaults.adapter = async (config) => {
    calls.push(`${config.method} ${config.url}`);
    if (config.url === "/auth/refresh") return { config, status: 200, statusText: "OK", headers: {}, data: { success: true, data: { user } } };
    if (++protectedCalls === 1) throw unauthorized(config);
    return { config, status: 200, statusText: "OK", headers: {}, data: { success: true, data: { items: [] } } };
  };
  try {
    await apiClient.get("/admin/countries");
    assert.deepEqual(calls, ["get /admin/countries", "post /auth/refresh", "get /admin/countries"]);
    assert.deepEqual(recovered, user);
  } finally { unsubscribe(); apiClient.defaults.adapter = previous; }
});

test("simultaneous 401 responses share refresh-token rotation and replay individually", async () => {
  const previous = apiClient.defaults.adapter;
  let refreshes = 0;
  const attempts = new Map<string, number>();
  apiClient.defaults.adapter = async (config) => {
    if (config.url === "/auth/refresh") {
      refreshes++;
      await Promise.resolve();
      return { config, status: 200, statusText: "OK", headers: {}, data: { success: true, data: { user } } };
    }
    const count = (attempts.get(String(config.url)) ?? 0) + 1;
    attempts.set(String(config.url), count);
    if (count === 1) throw unauthorized(config);
    return { config, status: 200, statusText: "OK", headers: {}, data: { success: true, data: {} } };
  };
  try {
    await Promise.all([apiClient.get("/admin/countries"), apiClient.get("/admin/universities")]);
    assert.equal(refreshes, 1);
    assert.deepEqual([...attempts.values()], [2, 2]);
  } finally { apiClient.defaults.adapter = previous; }
});

test("a definite authentication 401 may replay a mutation once, while network ambiguity never does", async () => {
  const previous = apiClient.defaults.adapter;
  let writes = 0;
  apiClient.defaults.adapter = async (config) => {
    if (config.url === "/auth/refresh") return { config, status: 200, statusText: "OK", headers: {}, data: { success: true, data: { user } } };
    writes++;
    if (writes === 1) throw unauthorized(config);
    return { config, status: 200, statusText: "OK", headers: {}, data: { success: true, data: {} } };
  };
  try {
    await apiClient.patch("/admin/articles/11111111-1111-4111-8111-111111111111", { titleAr: "تعديل" });
    assert.equal(writes, 2);
  } finally { apiClient.defaults.adapter = previous; }
});

test("temporary refresh failures preserve the request and never replay it or sign out", async () => {
  const previous = apiClient.defaults.adapter;
  let calls = 0;
  let terminal = 0;
  const unsubscribe = subscribeSessionRecovery({ onTerminal: () => { terminal++; } });
  apiClient.defaults.adapter = async (config) => {
    calls++;
    if (config.url === "/auth/refresh") throw new AxiosError("offline", undefined, config, {});
    throw unauthorized(config);
  };
  try {
    await assert.rejects(() => apiClient.post("/admin/articles", { titleAr: "مقال" }), SessionRecoveryUnavailableError);
    assert.equal(calls, 2);
    assert.equal(terminal, 0);
  } finally { unsubscribe(); apiClient.defaults.adapter = previous; }
});

test("revoked refresh credentials emit terminal recovery once and never loop", async () => {
  const previous = apiClient.defaults.adapter;
  let calls = 0;
  let terminal = 0;
  const unsubscribe = subscribeSessionRecovery({ onTerminal: () => { terminal++; } });
  apiClient.defaults.adapter = async (config) => {
    calls++;
    if (config.url === "/auth/refresh") throw unauthorized(config);
    throw unauthorized(config);
  };
  try {
    await assert.rejects(() => apiClient.get("/admin/articles"), TerminalSessionRecoveryError);
    assert.equal(calls, 2);
    assert.equal(terminal, 1);
  } finally { unsubscribe(); apiClient.defaults.adapter = previous; }
});

test("ordinary successful requests do not refresh the session", async () => {
  const previous = apiClient.defaults.adapter;
  let refreshes = 0;
  apiClient.defaults.adapter = async (config) => {
    if (config.url === "/auth/refresh") refreshes++;
    return { config, status: 200, statusText: "OK", headers: {}, data: { success: true, data: {} } };
  };
  try {
    await apiClient.get("/admin/analytics/summary");
    assert.equal(refreshes, 0);
    // Reference the exported single-flight API so this test file keeps the
    // production handler initialized through the real auth module.
    assert.equal(typeof refreshSession, "function");
  } finally { apiClient.defaults.adapter = previous; }
});

test("password-recovery mutations are never refreshed or replayed", async () => {
  const previous = apiClient.defaults.adapter;
  const calls: string[] = [];
  apiClient.defaults.adapter = async (config) => {
    calls.push(`${config.method} ${config.url}`);
    throw unauthorized(config);
  };
  try {
    await assert.rejects(() => apiClient.post("/auth/password-recovery/verify", {
      challengeId: "11111111-1111-4111-8111-111111111111",
      otp: "123456",
    }));
    await assert.rejects(() => apiClient.post("/auth/admin/users/11111111-1111-4111-8111-111111111111/password-recovery"));
    assert.deepEqual(calls, ["post /auth/password-recovery/verify", "post /auth/admin/users/11111111-1111-4111-8111-111111111111/password-recovery"]);
  } finally { apiClient.defaults.adapter = previous; }
});
