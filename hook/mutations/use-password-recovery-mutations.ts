"use client";

import { useRef } from "react";
import { useMutation } from "@tanstack/react-query";

import { requestPasswordRecovery, resetPasswordRecovery, verifyPasswordRecoveryOtp } from "@/lib/api-client/password-recovery";
import { PasswordRecoveryError, safePasswordRecoveryError } from "@/lib/password-recovery";

type RequestResult = { message: string; challengeId: string };
type VerifyResult = { resetAuthorization: string };

/** Sensitive inputs/results live in refs, never in TanStack Mutation variables, data, or errors. */
export function usePasswordRecoveryMutations() {
  const requestInput = useRef<string | undefined>(undefined); const requestResult = useRef<RequestResult | undefined>(undefined);
  const verifyInput = useRef<{ challengeId: string; otp: string } | undefined>(undefined); const verifyResult = useRef<VerifyResult | undefined>(undefined);
  const resetInput = useRef<{ challengeId: string; resetAuthorization: string; newPassword: string } | undefined>(undefined);
  const busy = useRef({ request: false, verify: false, reset: false });
  const requestMutation = useMutation<void, PasswordRecoveryError, void>({ retry: false, gcTime: 0, mutationKey: ["auth", "password-recovery", "request"], mutationFn: async () => { requestResult.current = await requestPasswordRecovery(requestInput.current ?? ""); } });
  const verifyMutation = useMutation<void, PasswordRecoveryError, void>({ retry: false, gcTime: 0, mutationKey: ["auth", "password-recovery", "verify"], mutationFn: async () => { const input = verifyInput.current; if (!input) throw new PasswordRecoveryError("unknown"); verifyResult.current = await verifyPasswordRecoveryOtp(input.challengeId, input.otp); } });
  const resetMutation = useMutation<void, PasswordRecoveryError, void>({ retry: false, gcTime: 0, mutationKey: ["auth", "password-recovery", "reset"], mutationFn: async () => { const input = resetInput.current; if (!input) throw new PasswordRecoveryError("unknown"); await resetPasswordRecovery(input.challengeId, input.resetAuthorization, input.newPassword); } });
  return {
    requestPending: requestMutation.isPending, verifyPending: verifyMutation.isPending, resetPending: resetMutation.isPending,
    async request(email: string) { if (busy.current.request) throw new PasswordRecoveryError("unknown"); busy.current.request = true; requestInput.current = email; requestResult.current = undefined; try { await requestMutation.mutateAsync(); return requestResult.current!; } catch (error) { throw safePasswordRecoveryError(error); } finally { requestInput.current = undefined; busy.current.request = false; } },
    async verify(challengeId: string, otp: string) { if (busy.current.verify) throw new PasswordRecoveryError("unknown"); busy.current.verify = true; verifyInput.current = { challengeId, otp }; verifyResult.current = undefined; try { await verifyMutation.mutateAsync(); return verifyResult.current!; } catch (error) { throw safePasswordRecoveryError(error); } finally { verifyInput.current = undefined; busy.current.verify = false; } },
    async reset(challengeId: string, resetAuthorization: string, newPassword: string) { if (busy.current.reset) throw new PasswordRecoveryError("unknown"); busy.current.reset = true; resetInput.current = { challengeId, resetAuthorization, newPassword }; try { await resetMutation.mutateAsync(); } catch (error) { throw safePasswordRecoveryError(error); } finally { resetInput.current = undefined; busy.current.reset = false; } },
  };
}
