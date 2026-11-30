import type { AxiosError, InternalAxiosRequestConfig } from "axios";

import { apiClient } from "@/lib/api-client/client";
import { isRequestCancelled, normalizeApiError } from "@/lib/api-client/error";

type RecoveryConfig = InternalAxiosRequestConfig & {
  __tareeqSessionRecoveryAttempted?: boolean;
  __tareeqSkipSessionRecovery?: boolean;
};

type RefreshHandler = () => Promise<unknown>;
const terminalListeners = new Set<() => void>();
const recoveredListeners = new Set<(session: unknown) => void>();
let refreshHandler: RefreshHandler | undefined;
let installed = false;

/** Refresh failed temporarily; the original request was not replayed. */
export class SessionRecoveryUnavailableError extends Error {
  constructor(readonly cause: unknown) {
    super("تعذّر التحقق من الجلسة مؤقتًا. لم يُعَد تنفيذ الطلب.", { cause });
    this.name = "SessionRecoveryUnavailableError";
  }
}

/** Refresh credentials were rejected permanently and private UI must sign out. */
export class TerminalSessionRecoveryError extends Error {
  constructor(readonly cause: unknown) {
    super("The authenticated session is no longer valid.", { cause });
    this.name = "TerminalSessionRecoveryError";
  }
}

function isAuthRequest(config: RecoveryConfig) {
  return /^\/?auth\/(?:login|logout|me|refresh|change-password|password-recovery\/(?:request|verify|reset)|admin\/users\/[0-9a-f-]{36}\/password-recovery)$/.test(String(config.url ?? ""));
}

function installInterceptor() {
  if (installed) return;
  installed = true;
  apiClient.interceptors.response.use(undefined, async (error: AxiosError) => {
    const config = error.config as RecoveryConfig | undefined;
    if (
      !config ||
      isRequestCancelled(error) ||
      error.response?.status !== 401 ||
      config.__tareeqSessionRecoveryAttempted ||
      config.__tareeqSkipSessionRecovery ||
      isAuthRequest(config) ||
      !refreshHandler
    ) {
      return Promise.reject(error);
    }

    try {
      // The refresh handler is single-flight. A 401 response confirms this
      // request was rejected by authentication middleware before its handler
      // executed, so one replay is safe even for a mutation.
      const session = await refreshHandler();
      for (const listener of recoveredListeners) listener(session);
      return apiClient.request({ ...config, __tareeqSessionRecoveryAttempted: true } as RecoveryConfig);
    } catch (refreshError) {
      if (isRequestCancelled(refreshError)) return Promise.reject(refreshError);
      const status = normalizeApiError(refreshError).status;
      if (status === 401 || status === 403) {
        for (const listener of terminalListeners) listener();
        return Promise.reject(new TerminalSessionRecoveryError(refreshError));
      }
      // Network and upstream errors are deliberately not treated as logout and
      // never replay the original write or Gemini request.
      return Promise.reject(new SessionRecoveryUnavailableError(refreshError));
    }
  });
}

export function registerSessionRefreshHandler(handler: RefreshHandler) {
  refreshHandler = handler;
  installInterceptor();
}

export function subscribeSessionRecovery(
  listeners: { onRecovered?: (session: unknown) => void; onTerminal?: () => void },
) {
  if (listeners.onRecovered) recoveredListeners.add(listeners.onRecovered);
  if (listeners.onTerminal) terminalListeners.add(listeners.onTerminal);
  return () => {
    if (listeners.onRecovered) recoveredListeners.delete(listeners.onRecovered);
    if (listeners.onTerminal) terminalListeners.delete(listeners.onTerminal);
  };
}
