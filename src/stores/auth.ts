import { defineStore } from 'pinia';

import http from '@/api/http';
import { setTenantId } from '@/api/tenant';
import { tokenStore } from '@/api/token';
import type { ApiEnvelope, LoginResponse, UserProfile } from '@/api/types';

interface AuthState {
  user: UserProfile | null;
  loading: boolean;
  /** True once the persisted session has been checked at least once. */
  ready: boolean;
}

const applyTenant = (user: UserProfile | null): void => {
  setTenantId(user?.orgId ?? null);
};

export const useAuthStore = defineStore('auth', {
  state: (): AuthState => ({
    user: null,
    loading: false,
    ready: false,
  }),
  getters: {
    isAuthenticated: (state) => Boolean(state.user && tokenStore.accessToken),
    fullName: (state) =>
      state.user ? `${state.user.firstName} ${state.user.lastName}`.trim() : '',
    initials: (state) => {
      if (!state.user) return '?';
      return `${state.user.firstName.charAt(0)}${state.user.lastName.charAt(0)}`.toUpperCase();
    },
    isAdmin: (state) => Boolean(state.user?.roles?.some((role) => role === 'super_admin' || role === 'org_admin')),
    hasPermission: (state) => (permission: string) => {
      if (!state.user) return false;
      if (state.user.roles?.includes('super_admin')) return true;
      return state.user.permissions?.includes(permission) ?? false;
    },
  },
  actions: {
    async login(email: string, password: string): Promise<void> {
      this.loading = true;
      try {
        const { data } = await http.post<ApiEnvelope<LoginResponse>>('/auth/login', { email, password });
        if (!data.data) throw new Error('Unexpected empty login response');
        const { accessToken, refreshToken, user } = data.data;
        tokenStore.accessToken = accessToken;
        tokenStore.refreshToken = refreshToken;
        this.user = user;
        applyTenant(user);
        this.ready = true;
      } finally {
        this.loading = false;
      }
    },

    async fetchMe(): Promise<void> {
      const { data } = await http.get<ApiEnvelope<UserProfile>>('/auth/me');
      if (data.data) {
        this.user = data.data;
        applyTenant(data.data);
      }
    },

    /** Restore a persisted session; safe to call more than once. */
    async bootstrap(): Promise<void> {
      if (this.ready) return;
      if (!tokenStore.accessToken) {
        this.ready = true;
        return;
      }
      try {
        await this.fetchMe();
      } catch {
        this.clearSession();
      } finally {
        this.ready = true;
      }
    },

    async logout(): Promise<void> {
      const refreshToken = tokenStore.refreshToken;
      if (refreshToken) {
        try {
          await http.post('/auth/logout', { refreshToken });
        } catch {
          // Local sign-out must succeed even when the API is unreachable.
        }
      }
      this.clearSession();
    },

    clearSession(): void {
      tokenStore.clear();
      applyTenant(null);
      this.user = null;
      this.ready = true;
    },
  },
});
