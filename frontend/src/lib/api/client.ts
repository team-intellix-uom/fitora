import axios, { type AxiosError, type InternalAxiosRequestConfig } from 'axios';

import { tokenStore } from '@/lib/auth/tokenStore';
import { branchStore } from '@/lib/branch/branchStore';

import { toApiError } from './errors';

const REQUEST_TIMEOUT_MS = 15_000;

/**
 * In dev we call a relative URL so the Vite proxy (/api -> VITE_API_URL) avoids CORS.
 * In production builds we call VITE_API_URL directly.
 */
export const API_BASE_URL = import.meta.env.DEV
  ? '/api/v1'
  : `${import.meta.env.VITE_API_URL ?? ''}/api/v1`;

// CONTRACT: refresh endpoint + response shape — align with docs/contracts.md when the backend lands.
const REFRESH_PATH = '/auth/refresh';

export const apiClient = axios.create({
  baseURL: API_BASE_URL,
  timeout: REQUEST_TIMEOUT_MS,
  withCredentials: true,
  headers: { Accept: 'application/json' },
});

// ---------------------------------------------------------------------------
// Request: attach auth + tenant branch headers
// ---------------------------------------------------------------------------
apiClient.interceptors.request.use((config) => {
  const token = tokenStore.get();
  if (token) config.headers.set('Authorization', `Bearer ${token}`);

  const branchId = branchStore.get();
  if (branchId) config.headers.set('X-Branch-Id', branchId);

  return config;
});

// ---------------------------------------------------------------------------
// Response: single-flight token refresh on 401, then normalise errors
// ---------------------------------------------------------------------------
let refreshPromise: Promise<string> | null = null;
let onAuthFailure: (() => void) | null = null;

/** AuthProvider registers this so a failed refresh logs the user out. */
export function setAuthFailureHandler(handler: (() => void) | null): void {
  onAuthFailure = handler;
}

/**
 * Exchange the refresh cookie for a new access token. Concurrent callers share
 * one in-flight request. Uses bare axios so it never hits our own interceptors.
 *
 * TODO(backend): until /auth/refresh exists this simply rejects, which is safe:
 * the caller logs out.
 */
export function refreshAccessToken(): Promise<string> {
  refreshPromise ??= axios
    .post<{ accessToken?: string }>(`${API_BASE_URL}${REFRESH_PATH}`, null, {
      withCredentials: true,
      timeout: REQUEST_TIMEOUT_MS,
    })
    .then((res) => {
      const token = res.data?.accessToken;
      if (!token) throw new Error('Refresh response did not contain an access token');
      tokenStore.set(token);
      return token;
    })
    .finally(() => {
      refreshPromise = null;
    });
  return refreshPromise;
}

type RetriableConfig = InternalAxiosRequestConfig & { _retry?: boolean };

apiClient.interceptors.response.use(undefined, async (error: AxiosError) => {
  const original = error.config as RetriableConfig | undefined;
  const isRefreshCall = original?.url?.includes(REFRESH_PATH) ?? false;

  if (error.response?.status === 401 && original && !original._retry && !isRefreshCall) {
    original._retry = true;
    try {
      const token = await refreshAccessToken();
      original.headers.set('Authorization', `Bearer ${token}`);
      return apiClient(original);
    } catch {
      tokenStore.clear();
      onAuthFailure?.();
      return Promise.reject(toApiError(error));
    }
  }

  return Promise.reject(toApiError(error));
});
