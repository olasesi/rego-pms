<script setup lang="ts">
import { computed, onMounted, ref, watch, type Component } from 'vue';
import { useI18n } from 'vue-i18n';
import { useRoute, useRouter } from 'vue-router';
import {
  Aim,
  ArrowDown,
  Bell,
  Briefcase,
  Calendar,
  ChatDotRound,
  ChatLineSquare,
  Compass,
  Connection,
  DataAnalysis,
  DataBoard,
  Document,
  House,
  Menu,
  Money,
  Moon,
  Search,
  Setting,
  Sunny,
  SwitchButton,
  Trophy,
  User,
} from '@element-plus/icons-vue';

import api from '@/api/client';
import type { NotificationRow } from '@/api/types';
import { LOCALE_LABELS, SUPPORTED_LOCALES, type AppLocale } from '@/i18n';
import { NAV_ITEMS } from '@/modules/registry';
import { useAuthStore } from '@/stores/auth';
import { useSettingsStore, type ThemePreference } from '@/stores/settings';
import { relativeTime } from '@/utils/format';

const { t } = useI18n();
const route = useRoute();
const router = useRouter();
const settings = useSettingsStore();
const auth = useAuthStore();

const mobileOpen = ref(false);
const searchTarget = ref<string | null>(null);
const notifications = ref<NotificationRow[]>([]);

const navIcons: Record<string, Component> = {
  home: House,
  goals: Aim,
  reviews: Trophy,
  feedback: ChatDotRound,
  oneOnOnes: ChatLineSquare,
  surveys: Compass,
  timeOff: Calendar,
  people: User,
  compensation: Money,
  onboarding: Briefcase,
  calibration: DataBoard,
  documents: Document,
  insights: DataAnalysis,
  integrations: Connection,
  admin: Setting,
};

const themeIcons: Record<string, Component> = {
  light: Sunny,
  dark: Moon,
  midnight: Moon,
  'high-contrast': Sunny,
  system: Setting,
};

const themeLabelKeys: Record<ThemePreference, string> = {
  light: 'theme.light',
  dark: 'theme.dark',
  midnight: 'theme.midnight',
  'high-contrast': 'theme.highContrast',
  system: 'theme.system',
};

const visibleNavItems = computed(() =>
  NAV_ITEMS.filter((item) => !item.permission || auth.hasPermission(item.permission)),
);

const currentThemeIcon = computed(() => themeIcons[settings.theme] ?? Setting);
const currentThemeLabel = computed(() => t(themeLabelKeys[settings.theme]));
const currentLocaleLabel = computed(() => LOCALE_LABELS[settings.locale]);
const pageTitle = computed(() => {
  const key = route.meta.titleKey as string | undefined;
  return key ? t(key) : t('app.name');
});
const unreadCount = computed(() => notifications.value.filter((item) => !item.readAt).length);

const isActive = (path: string): boolean =>
  path === '/' ? route.path === '/' : route.path === path || route.path.startsWith(`${path}/`);

const onThemeCommand = (command: string | number | object): void => {
  settings.setTheme(String(command) as ThemePreference);
};

const onLocaleCommand = (command: string | number | object): void => {
  settings.setLocale(String(command));
};

const onSearchSelect = (value: string | number | object): void => {
  if (typeof value === 'string' && value) {
    void router.push(value);
    searchTarget.value = null;
  }
};

const onUserCommand = async (command: string | number | object): Promise<void> => {
  if (command === 'logout') {
    await auth.logout();
    await router.replace({ name: 'login' });
  }
};

const loadNotifications = async (): Promise<void> => {
  if (!auth.hasPermission('notifications:read')) return;
  try {
    const result = await api.list<NotificationRow>('/notifications/mine', { limit: 8 });
    notifications.value = result.items;
  } catch {
    notifications.value = [];
  }
};

const openNotification = async (item: NotificationRow): Promise<void> => {
  try {
    if (!item.readAt) await api.post(`/notifications/${item.id}/read`);
  } catch {
    // Navigation should still work if marking as read fails.
  }
  if (item.link) void router.push(item.link);
  await loadNotifications();
};

const markAllRead = async (): Promise<void> => {
  try {
    await api.post('/notifications/read-all');
    await loadNotifications();
  } catch {
    // Ignore; the badge will refresh on the next poll/navigation.
  }
};

watch(
  () => route.fullPath,
  () => {
    mobileOpen.value = false;
    void loadNotifications();
  },
);

onMounted(loadNotifications);

const localeOptions = SUPPORTED_LOCALES.map((locale) => ({
  value: locale,
  label: LOCALE_LABELS[locale],
}));

const themeOptions = (Object.keys(themeLabelKeys) as ThemePreference[]).map((value) => ({
  value,
  label: t(themeLabelKeys[value]),
}));

const localeLabel = (locale: AppLocale): string => LOCALE_LABELS[locale];
</script>

<template>
  <div class="shell" :class="{ 'shell--collapsed': settings.sidebarCollapsed }">
    <aside class="sidebar" :class="{ 'sidebar--open': mobileOpen }">
      <div class="brand">
        <span class="brand__mark" aria-hidden="true">P</span>
        <span class="brand__text">
          <strong>{{ t('app.shortName') }}</strong>
          <small>{{ t('app.tagline') }}</small>
        </span>
      </div>

      <nav class="nav" :aria-label="t('app.name')">
        <router-link
          v-for="item in visibleNavItems"
          :key="item.key"
          :to="item.to"
          class="nav-item"
          :class="{ 'nav-item--active': isActive(item.to) }"
        >
          <el-icon><component :is="navIcons[item.key] ?? House" /></el-icon>
          <span class="nav-item__label">{{ t(`nav.${item.key}`) }}</span>
        </router-link>
      </nav>

      <div class="sidebar__footer">
        <span class="sidebar__version">v0.1.0</span>
        <span class="sidebar__hint">{{ t('app.tagline') }}</span>
      </div>
    </aside>

    <div class="shell__body">
      <header class="header">
        <button
          type="button"
          class="icon-button header__menu"
          :aria-label="t('header.toggleMenu')"
          @click="mobileOpen = !mobileOpen"
        >
          <el-icon><Menu /></el-icon>
        </button>

        <h1 class="header__title">{{ pageTitle }}</h1>

        <div class="header__actions">
          <el-select
            v-model="searchTarget"
            class="header__search"
            filterable
            clearable
            :placeholder="t('header.searchPlaceholder')"
            @change="onSearchSelect"
          >
            <template #prefix>
              <el-icon><Search /></el-icon>
            </template>
            <el-option
              v-for="item in visibleNavItems"
              :key="item.to"
              :value="item.to"
              :label="t(`nav.${item.key}`)"
            />
          </el-select>

          <el-dropdown trigger="click" @command="onLocaleCommand">
            <button
              type="button"
              class="icon-button icon-button--wide"
              :aria-label="t('header.language')"
              :title="t('header.language')"
            >
              <el-icon><Compass /></el-icon>
              <span class="icon-button__label">{{ currentLocaleLabel }}</span>
              <el-icon class="icon-button__caret"><ArrowDown /></el-icon>
            </button>
            <template #dropdown>
              <el-dropdown-menu>
                <el-dropdown-item
                  v-for="option in localeOptions"
                  :key="option.value"
                  :command="option.value"
                  :disabled="option.value === settings.locale"
                >
                  {{ localeLabel(option.value) }}
                </el-dropdown-item>
              </el-dropdown-menu>
            </template>
          </el-dropdown>

          <el-dropdown trigger="click" @command="onThemeCommand">
            <button
              type="button"
              class="icon-button icon-button--wide"
              :aria-label="t('header.theme')"
              :title="t('header.theme')"
            >
              <el-icon><component :is="currentThemeIcon" /></el-icon>
              <span class="icon-button__label">{{ currentThemeLabel }}</span>
              <el-icon class="icon-button__caret"><ArrowDown /></el-icon>
            </button>
            <template #dropdown>
              <el-dropdown-menu>
                <el-dropdown-item
                  v-for="option in themeOptions"
                  :key="option.value"
                  :command="option.value"
                  :disabled="option.value === settings.theme"
                >
                  {{ option.label }}
                </el-dropdown-item>
              </el-dropdown-menu>
            </template>
          </el-dropdown>

          <el-popover v-if="auth.hasPermission('notifications:read')" placement="bottom-end" :width="340" trigger="click">
            <template #reference>
              <button
                type="button"
                class="icon-button header__notifications"
                :aria-label="t('header.notifications')"
                :title="t('header.notifications')"
              >
                <el-badge :value="unreadCount" :hidden="unreadCount === 0" :max="9">
                  <el-icon><Bell /></el-icon>
                </el-badge>
              </button>
            </template>
            <div class="notifications">
              <header class="notifications__header">
                <strong>{{ t('header.notifications') }}</strong>
                <el-button v-if="unreadCount > 0" link type="primary" @click="markAllRead">
                  {{ t('notifications.markAllRead') }}
                </el-button>
              </header>
              <div v-if="notifications.length === 0" class="notifications__empty">
                {{ t('notifications.empty') }}
              </div>
              <ul v-else class="notifications__list">
                <li v-for="item in notifications" :key="item.id">
                  <button type="button" class="notification" :class="{ 'notification--unread': !item.readAt }" @click="openNotification(item)">
                    <strong>{{ item.title }}</strong>
                    <span v-if="item.body">{{ item.body }}</span>
                    <small>{{ relativeTime(item.createdAt, settings.locale) }}</small>
                  </button>
                </li>
              </ul>
            </div>
          </el-popover>

          <el-dropdown trigger="click" @command="onUserCommand">
            <button type="button" class="user-button" :aria-label="t('header.profile')">
              <span class="avatar" aria-hidden="true">{{ auth.initials }}</span>
              <span class="user-button__text">
                <strong>{{ auth.fullName }}</strong>
                <small>{{ auth.user?.email }}</small>
              </span>
              <el-icon class="icon-button__caret"><ArrowDown /></el-icon>
            </button>
            <template #dropdown>
              <el-dropdown-menu>
                <el-dropdown-item disabled>{{ auth.fullName }}</el-dropdown-item>
                <el-dropdown-item divided command="logout">
                  <el-icon><SwitchButton /></el-icon>
                  {{ t('auth.logout') }}
                </el-dropdown-item>
              </el-dropdown-menu>
            </template>
          </el-dropdown>
        </div>
      </header>

      <main id="main-content" class="content">
        <slot />
      </main>

      <footer class="footer">
        <span>{{ t('app.name') }}</span>
        <span class="footer__dot" aria-hidden="true">·</span>
        <span>{{ t('app.tagline') }}</span>
      </footer>
    </div>

    <button
      v-if="mobileOpen"
      type="button"
      class="overlay"
      :aria-label="t('header.toggleMenu')"
      @click="mobileOpen = false"
    />
  </div>
</template>

<style scoped lang="scss">
.shell {
  display: flex;
  min-height: 100vh;
  background: var(--pms-color-bg);
}

.sidebar {
  position: sticky;
  top: 0;
  display: flex;
  flex-direction: column;
  gap: 1.25rem;
  flex: 0 0 264px;
  width: 264px;
  height: 100vh;
  padding: 1.25rem 1rem;
  background: var(--pms-sidebar-bg);
  color: var(--pms-sidebar-text);
  border-inline-end: 1px solid var(--pms-color-border);
  transition: width 180ms ease;
  z-index: 30;
}

.shell--collapsed .sidebar {
  flex-basis: 80px;
  width: 80px;
}

.brand {
  display: flex;
  align-items: center;
  gap: 0.7rem;
  padding: 0.25rem 0.4rem 0.75rem;
  border-bottom: 1px solid rgba(148, 163, 184, 0.18);
}

.brand__mark {
  display: grid;
  place-items: center;
  width: 38px;
  height: 38px;
  flex: 0 0 38px;
  border-radius: 10px;
  background: var(--pms-color-primary);
  color: var(--pms-color-on-primary);
  font-weight: 800;
  font-size: 1.15rem;
}

.brand__text {
  display: flex;
  flex-direction: column;
  min-width: 0;
  line-height: 1.25;
}

.brand__text strong {
  font-size: 1rem;
  letter-spacing: 0.02em;
}

.brand__text small {
  color: var(--pms-sidebar-muted);
  font-size: 0.72rem;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.shell--collapsed .brand__text,
.shell--collapsed .nav-item__label,
.shell--collapsed .sidebar__footer {
  display: none;
}

.nav {
  display: flex;
  flex-direction: column;
  gap: 0.2rem;
  flex: 1 1 auto;
  overflow-y: auto;
}

.nav-item {
  display: flex;
  align-items: center;
  gap: 0.7rem;
  width: 100%;
  padding: 0.55rem 0.7rem;
  border: 0;
  border-radius: 8px;
  background: transparent;
  color: var(--pms-sidebar-text);
  font: inherit;
  font-size: 0.9rem;
  text-align: start;
  text-decoration: none;
  cursor: pointer;
  transition:
    background 140ms ease,
    color 140ms ease;
}

.nav-item:hover {
  background: rgba(148, 163, 184, 0.12);
}

.nav-item--active {
  background: var(--pms-sidebar-active-bg);
  color: var(--pms-sidebar-active-text);
  font-weight: 600;
}

.nav-item__label {
  flex: 1 1 auto;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.sidebar__footer {
  display: flex;
  flex-direction: column;
  gap: 0.35rem;
  padding: 0.75rem 0.4rem 0;
  border-top: 1px solid rgba(148, 163, 184, 0.18);
  color: var(--pms-sidebar-muted);
  font-size: 0.7rem;
  line-height: 1.4;
}

.sidebar__version {
  font-weight: 600;
  letter-spacing: 0.06em;
  text-transform: uppercase;
}

.shell__body {
  display: flex;
  flex-direction: column;
  flex: 1 1 auto;
  min-width: 0;
  min-height: 100vh;
}

.header {
  position: sticky;
  top: 0;
  display: flex;
  align-items: center;
  gap: 0.9rem;
  padding: 0.7rem 1.4rem;
  background: var(--pms-header-bg);
  border-bottom: 1px solid var(--pms-color-border);
  backdrop-filter: blur(10px);
  z-index: 20;
}

.header__menu {
  display: none;
}

.header__title {
  margin: 0;
  font-size: 1.05rem;
  font-weight: 650;
  letter-spacing: -0.01em;
  white-space: nowrap;
}

.header__actions {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  margin-inline-start: auto;
}

.header__search {
  width: 240px;
}

.header__search :deep(.el-select__wrapper) {
  background: var(--pms-color-surface-muted);
  box-shadow: none;
  border: 1px solid var(--pms-color-border);
}

.icon-button {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 0.4rem;
  height: 36px;
  min-width: 36px;
  padding: 0 0.55rem;
  border: 1px solid var(--pms-color-border);
  border-radius: 8px;
  background: var(--pms-color-surface);
  color: var(--pms-color-text);
  font: inherit;
  font-size: 0.82rem;
  cursor: pointer;
  transition:
    border-color 140ms ease,
    background 140ms ease;
}

.icon-button:hover {
  border-color: var(--pms-color-primary);
  color: var(--pms-color-primary);
}

.icon-button__caret {
  font-size: 0.7rem;
  color: var(--pms-color-text-muted);
}

.icon-button__label {
  display: none;
}

.user-button {
  display: inline-flex;
  align-items: center;
  gap: 0.5rem;
  padding: 0.2rem 0.35rem 0.2rem 0.2rem;
  border: 1px solid transparent;
  border-radius: 999px;
  background: transparent;
  color: var(--pms-color-text);
  font: inherit;
  cursor: pointer;
}

.user-button:hover {
  border-color: var(--pms-color-border);
  background: var(--pms-color-surface-muted);
}

.user-button__text {
  display: none;
  flex-direction: column;
  align-items: flex-start;
  line-height: 1.15;
}

.user-button__text strong {
  font-size: 0.82rem;
}

.user-button__text small {
  font-size: 0.7rem;
  color: var(--pms-color-text-muted);
}

.avatar {
  display: grid;
  place-items: center;
  width: 36px;
  height: 36px;
  border-radius: 50%;
  background: var(--pms-color-primary-soft);
  color: var(--pms-color-primary);
  font-size: 0.78rem;
  font-weight: 700;
  border: 1px solid var(--pms-color-border);
}

.notifications {
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
}

.notifications__header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.5rem;
  padding-bottom: 0.4rem;
  border-bottom: 1px solid var(--pms-color-border);
}

.notifications__empty {
  padding: 1rem;
  text-align: center;
  color: var(--pms-color-text-muted);
  font-size: 0.84rem;
}

.notifications__list {
  display: flex;
  flex-direction: column;
  gap: 0.25rem;
  margin: 0;
  padding: 0;
  list-style: none;
  max-height: 340px;
  overflow-y: auto;
}

.notification {
  display: flex;
  flex-direction: column;
  gap: 0.15rem;
  width: 100%;
  padding: 0.55rem 0.6rem;
  border: 0;
  border-radius: 8px;
  background: transparent;
  color: var(--pms-color-text);
  font: inherit;
  font-size: 0.82rem;
  text-align: start;
  cursor: pointer;
}

.notification:hover {
  background: var(--pms-color-surface-muted);
}

.notification--unread {
  background: var(--pms-color-primary-soft);
}

.notification span {
  color: var(--pms-color-text-muted);
}

.notification small {
  color: var(--pms-color-text-muted);
  font-size: 0.7rem;
}

.content {
  flex: 1 1 auto;
  width: 100%;
  max-width: 1360px;
  margin-inline: auto;
  padding: 1.75rem 1.5rem 2.5rem;
}

.footer {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.4rem;
  padding: 1rem 1.5rem 1.5rem;
  color: var(--pms-color-text-muted);
  font-size: 0.76rem;
}

.footer__dot {
  opacity: 0.6;
}

.overlay {
  position: fixed;
  inset: 0;
  border: 0;
  background: rgba(2, 6, 23, 0.55);
  z-index: 25;
}

@media (min-width: 1280px) {
  .icon-button__label {
    display: inline;
  }

  .user-button__text {
    display: flex;
  }

  .header__search {
    width: 300px;
  }
}

@media (max-width: 960px) {
  .sidebar {
    position: fixed;
    inset-block: 0;
    inset-inline-start: 0;
    transform: translateX(calc(-1 * (100% + 8px)));
    transition: transform 200ms ease;
    width: 264px;
    flex-basis: 264px;
  }

  [dir='rtl'] .sidebar {
    transform: translateX(calc(100% + 8px));
  }

  .sidebar--open {
    transform: translateX(0);
  }

  .shell--collapsed .sidebar {
    width: 264px;
    flex-basis: 264px;
  }

  .shell--collapsed .brand__text,
  .shell--collapsed .nav-item__label,
  .shell--collapsed .sidebar__footer {
    display: flex;
  }

  .header__menu {
    display: inline-flex;
  }

  .header__search {
    display: none;
  }

  .content {
    padding: 1.25rem 1rem 2rem;
  }
}

@media (max-width: 560px) {
  .icon-button--wide .icon-button__label {
    display: none;
  }

  .header__notifications {
    display: none;
  }
}
</style>
