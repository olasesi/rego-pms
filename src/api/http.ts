import axios, { type AxiosError, type InternalAxiosRequestConfig } from 'axios';

import { getTenantId } from '@/api/tenant';
import { tokenStore } from '@/api/token';
import type { ApiEnvelope, LoginResponse } from '@/api/types';

interface RetriableConfig extends InternalAxiosRequestConfig {
  _retry?: boolean;
}

const baseURL = import.meta.env.VITE_API_BASE_URL;

const http = axios.create({
  baseURL,
  timeout: 15000,
  headers: { 'Content-Type': 'application/json' },
});

http.interceptors.request.use((config) => {
  const token = tokenStore.accessToken;
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  const tenantId = getTenantId();
  if (tenantId) {
    config.headers['x-tenant-id'] = tenantId;
  }
  if (typeof document !== 'undefined' && document.documentElement.lang) {
    config.headers['Accept-Language'] = document.documentElement.lang;
  }
  return config;
});

/**
 * Exchange the refresh token for a new access token. Uses a bare axios call so
 * the 401 interceptor cannot recurse, and is shared by every queued request.
 */
let refreshPromise: Promise<string | null> | null = null;

const refreshAccessToken = async (): Promise<string | null> => {
  const refreshToken = tokenStore.refreshToken;
  if (!refreshToken) return null;
  try {
    const { data } = await axios.post<ApiEnvelope<LoginResponse>>(
      `${baseURL}/auth/refresh`,
      { refreshToken },
      { headers: { 'Content-Type': 'application/json' } },
    );
    const payload = data?.data;
    if (!payload?.accessToken) return null;
    tokenStore.accessToken = payload.accessToken;
    tokenStore.refreshToken = payload.refreshToken;
    return payload.accessToken;
  } catch {
    return null;
  }
};

const signalUnauthorized = (): void => {
  tokenStore.clear();
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('pms:unauthorized'));
  }
};

http.interceptors.response.use(
  (response) => response,
  async (error: AxiosError) => {
    const config = error.config as RetriableConfig | undefined;
    const status = error.response?.status;
    const url = config?.url ?? '';
    const isAuthEndpoint = url.includes('/auth/login') || url.includes('/auth/refresh');

    if (status === 401 && config && !config._retry && !isAuthEndpoint) {
      config._retry = true;
      refreshPromise ??= refreshAccessToken().finally(() => {
        refreshPromise = null;
      });
      const token = await refreshPromise;
      if (token) {
        config.headers = config.headers ?? {};
        config.headers.Authorization = `Bearer ${token}`;
        return http.request(config);
      }
    }

    if (status === 401) {
      signalUnauthorized();
    }
    return Promise.reject(error);
  },
);

export default http;
