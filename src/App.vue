<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { ElConfigProvider } from 'element-plus';
import ar from 'element-plus/es/locale/lang/ar';
import de from 'element-plus/es/locale/lang/de';
import en from 'element-plus/es/locale/lang/en';
import es from 'element-plus/es/locale/lang/es';
import fr from 'element-plus/es/locale/lang/fr';
import hi from 'element-plus/es/locale/lang/hi';
import zhCn from 'element-plus/es/locale/lang/zh-cn';

import AppShell from '@/layouts/AppShell.vue';
import { useAuthStore } from '@/stores/auth';
import { useSettingsStore } from '@/stores/settings';

const settings = useSettingsStore();
const auth = useAuthStore();
const route = useRoute();
const router = useRouter();

const elementLocales = { en, fr, es, de, hi, zh: zhCn, ar };

const elementLocale = computed(() => elementLocales[settings.locale] ?? en);
const isBlankLayout = computed(() => route.meta.layout === 'blank');

const onUnauthorized = (): void => {
  auth.clearSession();
  if (route.name !== 'login') {
    void router.replace({ name: 'login', query: { redirect: route.fullPath } });
  }
};

onMounted(() => {
  window.addEventListener('pms:unauthorized', onUnauthorized);
});

onBeforeUnmount(() => {
  window.removeEventListener('pms:unauthorized', onUnauthorized);
});
</script>

<template>
  <el-config-provider :locale="elementLocale">
    <router-view v-if="isBlankLayout" />
    <AppShell v-else>
      <router-view />
    </AppShell>
  </el-config-provider>
</template>
