import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

import { AxiosError } from "axios";

import { apiClient } from "@/lib/api-client/client";
import {
  requestPasswordRecovery,
  resetPasswordRecovery,
  verifyPasswordRecoveryOtp,
} from "@/lib/api-client/password-recovery";
import {
  passwordRecoveryMessage,
  recoveryEmailSchema,
  recoveryOtpSchema,
  recoveryResetSchema,
  safePasswordRecoveryError,
} from "@/lib/password-recovery";

const challengeId = "11111111-1111-4111-8111-111111111111";

test("password recovery uses only the documented request, verify, and reset payloads", async () => {
  const previous = apiClient.defaults.adapter;
  const requests: Array<{ url?: string; method?: string; data?: unknown }> = [];
  apiClient.defaults.adapter = async (config) => {
    requests.push({ url: config.url, method: config.method, data: config.data ? JSON.parse(String(config.data)) : undefined });
    const data = config.url === "/auth/password-recovery/request"
      ? { success: true, data: { message: "Generic", challengeId } }
      : config.url === "/auth/password-recovery/verify"
        ? { success: true, data: { resetAuthorization: "a".repeat(32) } }
        : { success: true, data: {} };
    return { config, status: 200, statusText: "OK", headers: {}, data };
  };
  try {
    assert.deepEqual(await requestPasswordRecovery("admin@example.com"), { message: "Generic", challengeId });
    assert.deepEqual(await verifyPasswordRecoveryOtp(challengeId, "583921"), { resetAuthorization: "a".repeat(32) });
    await resetPasswordRecovery(challengeId, "a".repeat(32), "NewPassword1");
    assert.deepEqual(requests, [
      { method: "post", url: "/auth/password-recovery/request", data: { email: "admin@example.com" } },
      { method: "post", url: "/auth/password-recovery/verify", data: { challengeId, otp: "583921" } },
      { method: "post", url: "/auth/password-recovery/reset", data: { challengeId, resetAuthorization: "a".repeat(32), newPassword: "NewPassword1" } },
    ]);
  } finally { apiClient.defaults.adapter = previous; }
});

test("password-recovery schemas enforce the documented six-digit OTP and password policy", () => {
  assert.equal(recoveryEmailSchema.safeParse({ email: "not-an-email" }).success, false);
  assert.equal(recoveryOtpSchema.safeParse({ challengeId, otp: "12345x" }).success, false);
  assert.equal(recoveryOtpSchema.safeParse({ challengeId, otp: "583921" }).success, true);
  assert.equal(recoveryResetSchema.safeParse({ challengeId, resetAuthorization: "a".repeat(32), newPassword: "NewPassword1", passwordConfirmation: "OtherPassword1" }).success, false);
  assert.equal(recoveryResetSchema.safeParse({ challengeId, resetAuthorization: "a".repeat(32), newPassword: "NewPassword1", passwordConfirmation: "NewPassword1" }).success, true);
});

test("recovery errors remain sanitized and provide safe Arabic rate-limit and expiration feedback", () => {
  const rateLimited = new AxiosError("too many", undefined, undefined, {}, {
    config: {} as never,
    status: 429,
    statusText: "Too Many Requests",
    headers: {},
    data: { success: false, error: { code: "RATE_LIMITED", message: "provider detail" } },
  });
  const safe = safePasswordRecoveryError(rateLimited);
  assert.equal(safe.status, 429);
  assert.equal(passwordRecoveryMessage(safe, "request"), "تم تجاوز الحد المؤقت للمحاولات. انتظر ثم حاول لاحقًا.");
  assert.equal(passwordRecoveryMessage(safePasswordRecoveryError(new AxiosError("bad", undefined, undefined, {}, {
    config: {} as never, status: 400, statusText: "Bad Request", headers: {}, data: {},
  })), "verify"), "رمز التحقق غير صحيح أو انتهت صلاحيته. اطلب رمزًا جديدًا ثم حاول مجددًا.");
  assert.equal(passwordRecoveryMessage(safePasswordRecoveryError(new AxiosError("bad", undefined, undefined, {}, {
    config: {} as never, status: 400, statusText: "Bad Request", headers: {}, data: {},
  })), "reset"), "انتهت صلاحية تفويض إعادة التعيين. ابدأ الاستعادة من جديد.");
});

test("recovery UI keeps sensitive values in memory, clears private state after reset, and uses explicit resend only", () => {
  const source = readFileSync("app/admin/password-recovery/password-recovery-form.tsx", "utf8");
  assert.match(source, /setCooldown\(60\)/);
  assert.match(source, /onClick=\{\(\) => void requestRecovery\(emailForm\.getValues\("email"\)\)\}/);
  assert.match(source, /clearSensitive\(\);\s*clearPrivateAdminCache\(queryClient\);\s*queryClient\.setQueryData\(queryKeys\.session, null\);/);
  assert.match(source, /disabled=\{mutations\.verifyPending \|\| otp\.length !== 6\}/);
  assert.doesNotMatch(source, /localStorage|sessionStorage/);
});
