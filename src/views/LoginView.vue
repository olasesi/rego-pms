<script setup lang="ts">
import { computed, ref } from 'vue';
import { useI18n } from 'vue-i18n';
import { useRoute, useRouter } from 'vue-router';
import { ElMessage } from 'element-plus';
import { ArrowDown, Lock, Message } from '@element-plus/icons-vue';

import { ApiError } from '@/api/client';
import { LOCALE_LABELS, SUPPORTED_LOCALES } from '@/i18n';
import { useAuthStore } from '@/stores/auth';
import { useSettingsStore } from '@/stores/settings';

const { t, te } = useI18n();
const auth = useAuthStore();
const settings = useSettingsStore();
const route = useRoute();
const router = useRouter();

const email = ref('');
const password = ref('');
const error = ref('');

const submitting = computed(() => auth.loading);

const localeOptions = SUPPORTED_LOCALES.map((locale) => ({
  value: locale,
  label: LOCALE_LABELS[locale],
}));

const onLocaleCommand = (command: string | number | object): void => {
  settings.setLocale(String(command));
};

const submit = async (): Promise<void> => {
  error.value = '';
  if (!email.value.trim() || !password.value) {
    error.value = t('login.missingCredentials');
    return;
  }
  try {
    await auth.login(email.value.trim(), password.value);
    ElMessage.success(t('login.welcome', { name: auth.fullName || email.value }));
    const redirect = typeof route.query.redirect === 'string' ? route.query.redirect : '/';
    await router.replace(redirect);
  } catch (err) {
    if (err instanceof ApiError) {
      error.value = te(err.translationKey) ? t(err.translationKey) : err.message;
    } else {
      error.value = t('common.error');
    }
  }
};
</script>

<template>
  <div class="login">
    <section class="login__aside">
      <div class="brand">
        <span class="brand__mark" aria-hidden="true">P</span>
        <span class="brand__text">
          <strong>{{ t('app.shortName') }}</strong>
          <small>{{ t('app.tagline') }}</small>
        </span>
      </div>
      <h1 class="login__headline">{{ t('login.headline') }}</h1>
      <p class="login__lead">{{ t('login.lead') }}</p>
      <ul class="login__points">
        <li>{{ t('login.pointGoals') }}</li>
        <li>{{ t('login.pointReviews') }}</li>
        <li>{{ t('login.pointPeople') }}</li>
      </ul>
      <p class="login__foot">{{ t('login.foot') }}</p>
    </section>

    <section class="login__main">
      <div class="login__locale">
        <el-dropdown trigger="click" @command="onLocaleCommand">
          <el-button text>
            {{ LOCALE_LABELS[settings.locale] }}
            <el-icon class="login__caret"><ArrowDown /></el-icon>
          </el-button>
          <template #dropdown>
            <el-dropdown-menu>
              <el-dropdown-item
                v-for="option in localeOptions"
                :key="option.value"
                :command="option.value"
                :disabled="option.value === settings.locale"
              >
                {{ option.label }}
              </el-dropdown-item>
            </el-dropdown-menu>
          </template>
        </el-dropdown>
      </div>

      <div class="card">
        <h2 class="card__title">{{ t('login.title') }}</h2>
        <p class="card__subtitle">{{ t('login.subtitle') }}</p>

        <el-alert v-if="error" type="error" :title="error" show-icon :closable="false" class="card__error" />

        <el-form label-position="top" @submit.prevent="submit">
          <el-form-item :label="t('login.email')">
            <el-input
              v-model="email"
              type="email"
              autocomplete="username"
              size="large"
              :placeholder="t('login.emailPlaceholder')"
              @keyup.enter="submit"
            >
              <template #prefix>
                <el-icon><Message /></el-icon>
              </template>
            </el-input>
          </el-form-item>
          <el-form-item :label="t('login.password')">
            <el-input
              v-model="password"
              type="password"
              autocomplete="current-password"
              show-password
              size="large"
              :placeholder="t('login.passwordPlaceholder')"
              @keyup.enter="submit"
            >
              <template #prefix>
                <el-icon><Lock /></el-icon>
              </template>
            </el-input>
          </el-form-item>

          <el-button type="primary" size="large" class="card__submit" :loading="submitting" @click="submit">
            {{ t('login.submit') }}
          </el-button>
        </el-form>

        <p class="card__hint">
          {{ t('login.demoHint') }}
          <code>admin@pms.local</code>
        </p>
      </div>

      <p class="login__copyright">{{ t('login.copyright', { year: new Date().getFullYear() }) }}</p>
    </section>
  </div>
</template>

<style scoped lang="scss">
.login {
  display: grid;
  grid-template-columns: minmax(0, 1.1fr) minmax(0, 1fr);
  min-height: 100vh;
  background: var(--pms-color-bg);
}

.login__aside {
  display: flex;
  flex-direction: column;
  gap: 1.2rem;
  padding: clamp(2rem, 5vw, 4.5rem);
  background:
    radial-gradient(circle at 15% 15%, rgba(37, 99, 235, 0.32), transparent 55%),
    linear-gradient(150deg, #0b1220 0%, #101a30 55%, #0a1628 100%);
  color: #e2e8f0;
}

.brand {
  display: flex;
  align-items: center;
  gap: 0.75rem;
}

.brand__mark {
  display: grid;
  place-items: center;
  width: 44px;
  height: 44px;
  border-radius: 12px;
  background: var(--pms-color-primary);
  color: #fff;
  font-weight: 800;
  font-size: 1.3rem;
}

.brand__text {
  display: flex;
  flex-direction: column;
  line-height: 1.25;
}

.brand__text small {
  color: #94a3b8;
  font-size: 0.75rem;
}

.login__headline {
  margin: clamp(1rem, 6vh, 3rem) 0 0;
  font-size: clamp(1.9rem, 3.2vw, 2.9rem);
  line-height: 1.1;
  letter-spacing: -0.03em;
}

.login__lead {
  margin: 0;
  max-width: 46ch;
  color: #cbd5e1;
  font-size: 1.02rem;
}

.login__points {
  display: flex;
  flex-direction: column;
  gap: 0.6rem;
  margin: 0.5rem 0 0;
  padding: 0;
  list-style: none;
}

.login__points li {
  position: relative;
  padding-inline-start: 1.6rem;
  color: #cbd5e1;
  font-size: 0.92rem;
}

.login__points li::before {
  content: '';
  position: absolute;
  inset-inline-start: 0;
  top: 0.4rem;
  width: 0.6rem;
  height: 0.6rem;
  border-radius: 50%;
  background: var(--pms-color-primary);
  box-shadow: 0 0 0 4px rgba(37, 99, 235, 0.18);
}

.login__foot {
  margin: auto 0 0;
  color: #64748b;
  font-size: 0.78rem;
}

.login__main {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 1rem;
  padding: 2rem 1.5rem;
  position: relative;
}

.login__locale {
  position: absolute;
  top: 1.25rem;
  inset-inline-end: 1.5rem;
}

.login__caret {
  margin-inline-start: 0.3rem;
  font-size: 0.7rem;
}

.card {
  width: min(420px, 100%);
  padding: 2rem;
  border: 1px solid var(--pms-color-border);
  border-radius: var(--pms-radius);
  background: var(--pms-color-surface);
  box-shadow: var(--pms-shadow-sm);
}

.card__title {
  margin: 0 0 0.3rem;
  font-size: 1.5rem;
  letter-spacing: -0.02em;
}

.card__subtitle {
  margin: 0 0 1.25rem;
  color: var(--pms-color-text-muted);
  font-size: 0.9rem;
}

.card__error {
  margin-bottom: 1rem;
}

.card__submit {
  width: 100%;
  margin-top: 0.35rem;
}

.card__hint {
  margin: 1.25rem 0 0;
  color: var(--pms-color-text-muted);
  font-size: 0.78rem;
  text-align: center;
}

.card__hint code {
  padding: 0.1rem 0.35rem;
  border-radius: 5px;
  background: var(--pms-color-surface-muted);
}

.login__copyright {
  margin: 0;
  color: var(--pms-color-text-muted);
  font-size: 0.74rem;
}

@media (max-width: 900px) {
  .login {
    grid-template-columns: 1fr;
  }

  .login__aside {
    display: none;
  }
}
</style>
