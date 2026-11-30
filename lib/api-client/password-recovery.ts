import { z } from "zod";

import { apiClient } from "@/lib/api-client/client";
import { PasswordRecoveryError, recoveryEmailSchema, recoveryOtpSchema, safePasswordRecoveryError } from "@/lib/password-recovery";

const requestResponseSchema = z.object({ success: z.literal(true), data: z.object({ message: z.string(), challengeId: z.string().uuid() }) });
const verifyResponseSchema = z.object({ success: z.literal(true), data: z.object({ resetAuthorization: z.string().min(1) }) });
const resetResponseSchema = z.object({ success: z.literal(true), data: z.object({}).passthrough() });

export async function requestPasswordRecovery(email: string) {
  const parsed = recoveryEmailSchema.safeParse({ email });
  if (!parsed.success) throw new PasswordRecoveryError("unknown");
  try {
    const response = await apiClient.post("/auth/password-recovery/request", parsed.data);
    return requestResponseSchema.parse(response.data).data;
  } catch (error) { throw safePasswordRecoveryError(error); }
}

export async function verifyPasswordRecoveryOtp(challengeId: string, otp: string) {
  const parsed = recoveryOtpSchema.safeParse({ challengeId, otp });
  if (!parsed.success) throw new PasswordRecoveryError("unknown");
  try {
    const response = await apiClient.post("/auth/password-recovery/verify", parsed.data);
    return verifyResponseSchema.parse(response.data).data;
  } catch (error) { throw safePasswordRecoveryError(error); }
}

export async function resetPasswordRecovery(challengeId: string, resetAuthorization: string, newPassword: string) {
  try {
    const response = await apiClient.post("/auth/password-recovery/reset", { challengeId, resetAuthorization, newPassword });
    resetResponseSchema.parse(response.data);
  } catch (error) { throw safePasswordRecoveryError(error); }
}
