<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import { useI18n } from 'vue-i18n';
import { ElMessage } from 'element-plus';
import { Download, Refresh } from '@element-plus/icons-vue';

import http from '@/api/http';
import api, { ApiError } from '@/api/client';
import StatusChip from '@/components/StatusChip.vue';
import { useAuthStore } from '@/stores/auth';

interface Summary {
  users: number;
  activeUsers: number;
  goals: number;
  activeGoals: number;
  goalProgress: number;
  kpis: number;
  kpiAttainment: number;
  reviews: number;
  completedReviews: number;
  avgScore: number | null;
}

interface DistributionRow {
  status: string;
  count: number;
}

interface DepartmentRow {
  id: number;
  name: string;
  reviewCount: number;
  avgScore: number | null;
}

const { t, te } = useI18n();
const auth = useAuthStore();

const summary = ref<Summary | null>(null);
const distribution = ref<DistributionRow[]>([]);
const departments = ref<DepartmentRow[]>([]);
const loading = ref(false);
const error = ref('');
const exporting = ref('');

const canExport = computed(() => auth.hasPermission('reports:export'));

const messageFor = (err: unknown): string =>
  err instanceof ApiError ? (te(err.translationKey) ? t(err.translationKey) : err.message) : t('common.error');

const translateValue = (value: unknown): string => {
  const key = `values.${String(value ?? '')}`;
  return te(key) ? t(key) : String(value ?? '—');
};

const tone = (value: unknown): 'success' | 'error' | 'pending' => {
  const raw = String(value ?? '');
  if (['approved', 'signed_off', 'completed'].includes(raw)) return 'success';
  if (['needs_improvement'].includes(raw)) return 'error';
  return 'pending';
};

const load = async (): Promise<void> => {
  loading.value = true;
  error.value = '';
  try {
    const [summaryData, distributionData, departmentData] = await Promise.all([
      api.get<Summary>('/reports/summary'),
      api.get<DistributionRow[]>('/reports/performance-distribution'),
      api.get<DepartmentRow[]>('/reports/department-scores'),
    ]);
    summary.value = summaryData;
    distribution.value = distributionData;
    departments.value = departmentData;
  } catch (err) {
    error.value = messageFor(err);
  } finally {
    loading.value = false;
  }
};

const distributionMax = computed(() =>
  distribution.value.reduce((max, row) => Math.max(max, row.count), 0),
);

const share = (count: number): number =>
  distributionMax.value === 0 ? 0 : Math.round((count / distributionMax.value) * 100);

const onExportCommand = (command: string): void => {
  const [type, format] = command.split(':');
  if (!type || !format) return;
  void exportReport(type as 'users' | 'goals' | 'reviews', format as 'csv' | 'pdf');
};

const exportReport = async (type: 'users' | 'goals' | 'reviews', format: 'csv' | 'pdf'): Promise<void> => {
  exporting.value = `${type}-${format}`;
  try {
    const response = await http.get('/reports/export', {
      params: { type, format },
      responseType: 'blob',
    });
    const url = URL.createObjectURL(response.data as Blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${type}-${Date.now()}.${format}`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
    ElMessage.success(t('insights.exported'));
  } catch (err) {
    ElMessage.error(messageFor(err));
  } finally {
    exporting.value = '';
  }
};

onMounted(load);
</script>

<template>
  <div class="insights">
    <header class="insights__header">
      <div>
        <h2 class="insights__title">{{ t('modules.insights') }}</h2>
        <p class="insights__description">{{ t('moduleDescriptions.insights') }}</p>
      </div>
      <div class="insights__actions">
        <el-button :icon="Refresh" :loading="loading" @click="load">{{ t('common.refresh') }}</el-button>
        <el-dropdown v-if="canExport" trigger="click" @command="onExportCommand">
          <el-button type="primary" :icon="Download" :loading="Boolean(exporting)">
            {{ t('insights.export') }}
          </el-button>
          <template #dropdown>
            <el-dropdown-menu>
              <el-dropdown-item command="users:csv">CSV · {{ t('insights.users') }}</el-dropdown-item>
              <el-dropdown-item command="goals:csv">CSV · {{ t('insights.goals') }}</el-dropdown-item>
              <el-dropdown-item command="reviews:csv">CSV · {{ t('insights.reviews') }}</el-dropdown-item>
              <el-dropdown-item command="users:pdf">PDF · {{ t('insights.users') }}</el-dropdown-item>
            </el-dropdown-menu>
          </template>
        </el-dropdown>
      </div>
    </header>

    <el-alert v-if="error" type="error" :title="error" show-icon :closable="false" />

    <div v-loading="loading" class="content">
      <section v-if="summary" class="stats">
        <article class="stat">
          <span class="stat__label">{{ t('insights.headcount') }}</span>
          <strong class="stat__value">{{ summary.users }}</strong>
          <small>{{ t('insights.activeUsers', { count: summary.activeUsers }) }}</small>
        </article>
        <article class="stat">
          <span class="stat__label">{{ t('insights.activeGoals') }}</span>
          <strong class="stat__value">{{ summary.activeGoals }}</strong>
          <small>{{ t('insights.totalGoals', { count: summary.goals }) }}</small>
        </article>
        <article class="stat">
          <span class="stat__label">{{ t('insights.goalProgress') }}</span>
          <strong class="stat__value">{{ summary.goalProgress }}%</strong>
          <el-progress :percentage="Math.round(summary.goalProgress)" :show-text="false" :stroke-width="6" />
        </article>
        <article class="stat">
          <span class="stat__label">{{ t('insights.kpiAttainment') }}</span>
          <strong class="stat__value">{{ summary.kpiAttainment }}%</strong>
          <small>{{ t('insights.totalKpis', { count: summary.kpis }) }}</small>
        </article>
        <article class="stat">
          <span class="stat__label">{{ t('insights.reviews') }}</span>
          <strong class="stat__value">{{ summary.completedReviews }}</strong>
          <small>{{ t('insights.totalReviews', { count: summary.reviews }) }}</small>
        </article>
        <article class="stat">
          <span class="stat__label">{{ t('insights.averageScore') }}</span>
          <strong class="stat__value">{{ summary.avgScore ?? '—' }}</strong>
          <small>{{ t('insights.outOfTen') }}</small>
        </article>
      </section>

      <div class="columns">
        <section class="panel">
          <h3>{{ t('insights.reviewDistribution') }}</h3>
          <div v-if="distribution.length === 0" class="empty">{{ t('insights.noData') }}</div>
          <ul v-else class="bars">
            <li v-for="row in distribution" :key="row.status" class="bar">
              <div class="bar__head">
                <StatusChip :status="tone(row.status)" :label="translateValue(row.status)" />
                <span>{{ row.count }}</span>
              </div>
              <div class="bar__track">
                <div class="bar__fill" :style="{ width: `${share(row.count)}%` }" />
              </div>
            </li>
          </ul>
        </section>

        <section class="panel">
          <h3>{{ t('insights.departmentScores') }}</h3>
          <div v-if="departments.length === 0" class="empty">{{ t('insights.noData') }}</div>
          <el-table v-else :data="departments" size="small">
            <el-table-column :label="t('fields.department')" prop="name" min-width="140" />
            <el-table-column :label="t('insights.reviews')" prop="reviewCount" width="100" />
            <el-table-column :label="t('insights.averageScore')" width="130">
              <template #default="{ row }">{{ row.avgScore ?? '—' }}</template>
            </el-table-column>
          </el-table>
        </section>
      </div>
    </div>
  </div>
</template>

<style scoped lang="scss">
.insights {
  display: flex;
  flex-direction: column;
  gap: 1rem;
}

.insights__header {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-start;
  justify-content: space-between;
  gap: 1rem;
}

.insights__title {
  margin: 0 0 0.25rem;
  font-size: 1.5rem;
  letter-spacing: -0.02em;
}

.insights__description {
  margin: 0;
  color: var(--pms-color-text-muted);
  font-size: 0.9rem;
}

.insights__actions {
  display: flex;
  gap: 0.5rem;
}

.content {
  display: flex;
  flex-direction: column;
  gap: 1rem;
  min-height: 120px;
}

.stats {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(160px, 1fr));
  gap: 0.75rem;
}

.stat {
  display: flex;
  flex-direction: column;
  gap: 0.2rem;
  padding: 1rem;
  border: 1px solid var(--pms-color-border);
  border-radius: var(--pms-radius);
  background: var(--pms-color-surface);
}

.stat__label {
  font-size: 0.78rem;
  color: var(--pms-color-text-muted);
}

.stat__value {
  font-size: 1.7rem;
  line-height: 1.1;
}

.stat small {
  font-size: 0.72rem;
  color: var(--pms-color-text-muted);
}

.columns {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(320px, 1fr));
  gap: 1rem;
}

.panel {
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
  padding: 1rem;
  border: 1px solid var(--pms-color-border);
  border-radius: var(--pms-radius);
  background: var(--pms-color-surface);
}

.panel h3 {
  margin: 0;
  font-size: 1rem;
}

.bars {
  display: flex;
  flex-direction: column;
  gap: 0.65rem;
  margin: 0;
  padding: 0;
  list-style: none;
}

.bar__head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.5rem;
  font-size: 0.82rem;
}

.bar__track {
  height: 6px;
  margin-top: 0.3rem;
  border-radius: 999px;
  background: var(--pms-color-surface-muted);
  overflow: hidden;
}

.bar__fill {
  height: 100%;
  border-radius: 999px;
  background: var(--pms-color-primary);
}

.empty {
  padding: 1.25rem;
  text-align: center;
  color: var(--pms-color-text-muted);
  font-size: 0.85rem;
}
</style>
