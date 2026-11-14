import { createRouter, createWebHistory } from 'vue-router';

import i18n from '@/i18n';
import { useAuthStore } from '@/stores/auth';

const router = createRouter({
  history: createWebHistory(import.meta.env.BASE_URL),
  routes: [
    {
      path: '/login',
      name: 'login',
      component: () => import('@/views/LoginView.vue'),
      meta: { layout: 'blank', titleKey: 'login.title' },
    },
    {
      path: '/',
      name: 'home',
      component: () => import('@/views/HomeView.vue'),
      meta: { titleKey: 'nav.home' },
    },
    {
      path: '/goals',
      name: 'goals',
      component: () => import('@/views/GoalsView.vue'),
      meta: { titleKey: 'modules.goals', permission: 'goals:read' },
    },
    {
      path: '/reviews',
      name: 'reviews',
      component: () => import('@/views/ModulePageView.vue'),
      props: { moduleKey: 'reviews' },
      meta: { titleKey: 'modules.reviews', permission: 'reviews:read' },
    },
    {
      path: '/feedback',
      name: 'feedback',
      component: () => import('@/views/ModulePageView.vue'),
      props: { moduleKey: 'feedback' },
      meta: { titleKey: 'modules.feedback', permission: 'feedback:read' },
    },
    {
      path: '/one-on-ones',
      name: 'oneOnOnes',
      component: () => import('@/views/ModulePageView.vue'),
      props: { moduleKey: 'oneOnOnes' },
      meta: { titleKey: 'modules.oneOnOnes', permission: 'one_on_ones:read' },
    },
    {
      path: '/surveys',
      name: 'surveys',
      component: () => import('@/views/ModulePageView.vue'),
      props: { moduleKey: 'surveys' },
      meta: { titleKey: 'modules.surveys', permission: 'surveys:read' },
    },
    {
      path: '/time-off',
      name: 'timeOff',
      component: () => import('@/views/TimeOffView.vue'),
      meta: { titleKey: 'modules.timeOff', permission: 'time_off:read' },
    },
    {
      path: '/people',
      name: 'people',
      component: () => import('@/views/ModulePageView.vue'),
      props: { moduleKey: 'people' },
      meta: { titleKey: 'modules.people', permission: 'users:read' },
    },
    {
      path: '/compensation',
      name: 'compensation',
      component: () => import('@/views/ModulePageView.vue'),
      props: { moduleKey: 'compensation' },
      meta: { titleKey: 'modules.compensation', permission: 'compensation:read' },
    },
    {
      path: '/onboarding',
      name: 'onboarding',
      component: () => import('@/views/ModulePageView.vue'),
      props: { moduleKey: 'onboarding' },
      meta: { titleKey: 'modules.onboarding', permission: 'onboarding:read' },
    },
    {
      path: '/calibration',
      name: 'calibration',
      component: () => import('@/views/ModulePageView.vue'),
      props: { moduleKey: 'calibration' },
      meta: { titleKey: 'modules.calibration', permission: 'calibration:read' },
    },
    {
      path: '/documents',
      name: 'documents',
      component: () => import('@/views/ModulePageView.vue'),
      props: { moduleKey: 'documents' },
      meta: { titleKey: 'modules.documents', permission: 'documents:read' },
    },
    {
      path: '/insights',
      name: 'insights',
      component: () => import('@/views/InsightsView.vue'),
      meta: { titleKey: 'modules.insights', permission: 'reports:read' },
    },
    {
      path: '/integrations',
      name: 'integrations',
      component: () => import('@/views/ModulePageView.vue'),
      props: { moduleKey: 'integrations' },
      meta: { titleKey: 'modules.integrations', permission: 'integrations:read' },
    },
    {
      path: '/admin',
      name: 'admin',
      component: () => import('@/views/AdminView.vue'),
      meta: { titleKey: 'modules.admin', permission: 'admin:settings' },
    },
    {
      path: '/:pathMatch(.*)*',
      name: 'not-found',
      component: () => import('@/views/NotFoundView.vue'),
      meta: { titleKey: 'notFound.title' },
    },
  ],
});

router.beforeEach(async (to) => {
  const auth = useAuthStore();

  if (to.meta.layout === 'blank') {
    return auth.isAuthenticated ? { name: 'home' } : true;
  }

  await auth.bootstrap();

  if (!auth.isAuthenticated) {
    return { name: 'login', query: { redirect: to.fullPath } };
  }

  const permission = to.meta.permission as string | undefined;
  if (permission && !auth.hasPermission(permission)) {
    return { name: 'home' };
  }

  return true;
});

router.afterEach((to) => {
  if (typeof document === 'undefined') return;
  const key = to.meta.titleKey as string | undefined;
  const appName = i18n.global.t('app.name');
  document.title = key ? `${i18n.global.t(key)} · ${appName}` : appName;
});

export default router;
