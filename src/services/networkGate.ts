import { Capacitor } from '@capacitor/core';
import { Network } from '@capacitor/network';
import type { NetworkGatePhase, NetworkGateState } from '../types';
import { DEFAULT_HEALTH_ENDPOINT } from './storageMigration';

export interface NetworkCheckOptions {
  endpoint?: string;
  timeoutMs?: number;
  maxRetries?: number;
  fetchImpl?: typeof fetch;
  checkNavigatorOnline?: () => boolean;
  getNativeNetworkStatus?: () => Promise<{ connected: boolean; connectionType: string }>;
}

export function isValidHealthEndpoint(urlStr: string): boolean {
  try {
    const u = new URL(urlStr);
    return u.protocol === 'https:';
  } catch {
    return false;
  }
}

export async function runNetworkGateCheck(
  options: NetworkCheckOptions = {}
): Promise<NetworkGateState> {
  const isNative = Capacitor.isNativePlatform();
  const endpoint =
    options.endpoint && isValidHealthEndpoint(options.endpoint)
      ? options.endpoint
      : DEFAULT_HEALTH_ENDPOINT;
  const timeoutMs = options.timeoutMs ?? 6000;
  const maxRetries = options.maxRetries ?? 2;
  const fetchFn = options.fetchImpl ?? fetch;

  let connectionType = isNative ? 'unknown' : 'browser';
  let hasNetworkInterface = true;

  if (options.getNativeNetworkStatus) {
    try {
      const status = await options.getNativeNetworkStatus();
      hasNetworkInterface = status.connected;
      connectionType = status.connectionType;
    } catch {
      hasNetworkInterface = navigator.onLine;
    }
  } else if (isNative) {
    try {
      const status = await Network.getStatus();
      hasNetworkInterface = status.connected;
      connectionType = status.connectionType;
    } catch {
      hasNetworkInterface = navigator.onLine;
    }
  } else {
    hasNetworkInterface = options.checkNavigatorOnline
      ? options.checkNavigatorOnline()
      : typeof navigator !== 'undefined'
        ? navigator.onLine
        : true;
  }

  if (!hasNetworkInterface) {
    return {
      phase: 'no_network',
      isNative,
      connectionType,
      endpoint,
      lastCheckedAt: new Date().toISOString(),
      latencyMs: null,
      errorDetail: 'No active network interface detected.',
      retryAttempt: 0,
    };
  }

  let lastError = 'HTTPS connectivity check failed.';
  let lastPhase: NetworkGatePhase = 'no_internet';

  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    const start = Date.now();
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);

    try {
      const res = await fetchFn(endpoint, {
        method: 'GET',
        cache: 'no-store',
        signal: controller.signal,
      });
      clearTimeout(timer);
      const latencyMs = Date.now() - start;

      if (res.ok) {
        return {
          phase: 'ready',
          isNative,
          connectionType,
          endpoint,
          lastCheckedAt: new Date().toISOString(),
          latencyMs,
          errorDetail: null,
          retryAttempt: attempt,
        };
      }

      if (res.status === 401) {
        return {
          phase: 'auth_failed',
          isNative,
          connectionType,
          endpoint,
          lastCheckedAt: new Date().toISOString(),
          latencyMs,
          errorDetail: `Endpoint rejected credentials (HTTP 401).`,
          retryAttempt: attempt,
        };
      }

      if (res.status === 429 || (res.status === 403 && res.headers.get('X-RateLimit-Remaining') === '0')) {
        return {
          phase: 'rate_limited',
          isNative,
          connectionType,
          endpoint,
          lastCheckedAt: new Date().toISOString(),
          latencyMs,
          errorDetail: `API rate limit reached (HTTP ${res.status}).`,
          retryAttempt: attempt,
        };
      }

      if (res.status === 403) {
        return {
          phase: 'permission_error',
          isNative,
          connectionType,
          endpoint,
          lastCheckedAt: new Date().toISOString(),
          latencyMs,
          errorDetail: `Endpoint denied access (HTTP 403).`,
          retryAttempt: attempt,
        };
      }

      lastPhase = 'server_unreachable';
      lastError = `Health-check endpoint returned HTTP ${res.status}.`;
    } catch (err) {
      clearTimeout(timer);
      const isAbort = err instanceof Error && err.name === 'AbortError';
      lastPhase = 'no_internet';
      lastError = isAbort
        ? `Connection timed out after ${timeoutMs}ms.`
        : err instanceof Error
          ? err.message
          : 'Network request failed.';
    }

    if (attempt < maxRetries) {
      const backoffMs = Math.min(400 * Math.pow(2, attempt), 2000);
      await new Promise((resolve) => setTimeout(resolve, backoffMs));
    }
  }

  return {
    phase: lastPhase,
    isNative,
    connectionType,
    endpoint,
    lastCheckedAt: new Date().toISOString(),
    latencyMs: null,
    errorDetail: lastError,
    retryAttempt: maxRetries,
  };
}
