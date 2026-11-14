<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import { useI18n } from 'vue-i18n';
import { ElMessage, ElMessageBox } from 'element-plus';
import { Aim, Delete, Edit, Plus, Refresh, Search } from '@element-plus/icons-vue';

import api, { ApiError } from '@/api/client';
import StatusChip from '@/components/StatusChip.vue';
import type { Goal, GoalCheckIn, GoalKeyResult } from '@/api/types';
import { useAuthStore } from '@/stores/auth';
import { useSettingsStore } from '@/stores/settings';
import { formatShortDate } from '@/utils/format';

type Tone = 'success' | 'error' | 'pending';
type Option = { value: number; label: string };

const { t, te } = useI18n();
const auth = useAuthStore();
const settings = useSettingsStore();

const goals = ref<Goal[]>([]);
const total = ref(0);
const page = ref(1);
const limit = ref(12);
const search = ref('');
const statusFilter = ref('');
const alignmentFilter = ref('');
const loading = ref(false);
const loadError = ref('');

const canCreate = computed(() => auth.hasPermission('goals:create'));
const canEdit = computed(() => auth.hasPermission('goals:update'));
const canDelete = computed(() => auth.hasPermission('goals:delete'));

const statusOptions = ['draft', 'active', 'paused', 'completed', 'archived'];
const alignmentOptions = ['company', 'department', 'team', 'personal'];
const priorityOptions = ['low', 'medium', 'high', 'critical'];

const dialogOpen = ref(false);
const editingId = ref<number | null>(null);
const saving = ref(false);
const ownerOptions = ref<Option[]>([]);
const parentOptions = ref<Option[]>([]);
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const form = ref<Record<string, any>>({});

const drawerOpen = ref(false);
const detail = ref<Goal | null>(null);
const detailLoading = ref(false);

const krDialogOpen = ref(false);
const editingKrId = ref<number | null>(null);
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const krForm = ref<Record<string, any>>({});
const savingKr = ref(false);

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const checkInForm = ref<Record<string, any>>({ progress: 0, confidence: 3, note: '', blockers: '' });
const savingCheckIn = ref(false);

const translateValue = (value: unknown): string => {
  const key = `values.${String(value ?? '')}`;
  return te(key) ? t(key) : String(value ?? '—');
};

const tone = (value: unknown): Tone => {
  const raw = String(value ?? '').toLowerCase();
  if (['active', 'completed', 'achieved', 'on_track', 'high', 'critical'].includes(raw)) return 'success';
  if (['archived', 'paused', 'at_risk', 'low'].includes(raw)) return 'error';
  return 'pending';
};

const messageFor = (error: unknown): string => {
  if (error instanceof ApiError) {
    return te(error.translationKey) ? t(error.translationKey) : error.message;
  }
  return t('common.error');
};

const ownerLabel = (goal: Goal): string => {
  if (!goal.owner) return t('goals.unassigned');
  return `${goal.owner.firstName} ${goal.owner.lastName}`.trim();
};

const progressOf = (goal: Goal): number => Math.max(0, Math.min(100, Math.round(Number(goal.progress ?? 0))));

const krProgress = (kr: GoalKeyResult): number => {
  const span = Number(kr.targetValue) - Number(kr.initialValue);
  if (span === 0) return kr.status === 'achieved' ? 100 : 0;
  return Math.max(0, Math.min(100, Math.round(((Number(kr.currentValue) - Number(kr.initialValue)) / span) * 100)));
};

const load = async (): Promise<void> => {
  loading.value = true;
  loadError.value = '';
  try {
    const params: Record<string, unknown> = { page: page.value, limit: limit.value, sortBy: 'createdAt' };
    if (search.value.trim()) params.search = search.value.trim();
    if (statusFilter.value) params.status = statusFilter.value;
    if (alignmentFilter.value) params.alignmentType = alignmentFilter.value;
    const result = await api.list<Goal>('/goals', params);
    goals.value = result.items;
    total.value = result.total;
  } catch (error) {
    loadError.value = messageFor(error);
  } finally {
    loading.value = false;
  }
};

const loadOptions = async (): Promise<void> => {
  try {
    const users = await api.list<Record<string, unknown>>('/users', { limit: 100 });
    ownerOptions.value = users.items.map((user) => ({
      value: Number(user.id),
      label: `${user.firstName ?? ''} ${user.lastName ?? ''}`.trim(),
    }));
  } catch {
    ownerOptions.value = [];
  }
  try {
    const parents = await api.list<Goal>('/goals', { limit: 100 });
    parentOptions.value = parents.items
      .filter((goal) => goal.id !== editingId.value)
      .map((goal) => ({ value: goal.id, label: goal.title }));
  } catch {
    parentOptions.value = [];
  }
};

const emptyForm = (): Record<string, unknown> => ({
  title: '',
  description: '',
  alignmentType: 'personal',
  status: 'active',
  priority: 'medium',
  startDate: '',
  endDate: '',
  parentId: null,
  ownerId: null,
});

const openCreate = async (): Promise<void> => {
  editingId.value = null;
  form.value = emptyForm();
  await loadOptions();
  dialogOpen.value = true;
};

const openEdit = async (goal: Goal): Promise<void> => {
  editingId.value = goal.id;
  form.value = {
    title: goal.title,
    description: goal.description ?? '',
    alignmentType: goal.alignmentType,
    status: goal.status,
    priority: goal.priority,
    startDate: goal.startDate ? goal.startDate.slice(0, 10) : '',
    endDate: goal.endDate ? goal.endDate.slice(0, 10) : '',
    parentId: goal.parentId ?? null,
    ownerId: goal.ownerId ?? null,
  };
  await loadOptions();
  dialogOpen.value = true;
};

const saveGoal = async (): Promise<void> => {
  if (!form.value.title || !String(form.value.title).trim()) {
    ElMessage.warning(t('common.requiredField', { field: t('fields.title') }));
    return;
  }
  const payload: Record<string, unknown> = {
    title: String(form.value.title).trim(),
    description: form.value.description || undefined,
    alignmentType: form.value.alignmentType,
    status: form.value.status,
    priority: form.value.priority,
    parentId: form.value.parentId ?? null,
  };
  if (form.value.startDate) payload.startDate = form.value.startDate;
  if (form.value.endDate) payload.endDate = form.value.endDate;
  if (editingId.value === null) payload.ownerId = form.value.ownerId ?? null;

  saving.value = true;
  try {
    if (editingId.value === null) {
      await api.post('/goals', payload);
      ElMessage.success(t('common.created'));
    } else {
      await api.patch(`/goals/${editingId.value}`, payload);
      ElMessage.success(t('common.saved'));
    }
    dialogOpen.value = false;
    await load();
    if (detail.value && detail.value.id === editingId.value) await openDetail(detail.value.id);
  } catch (error) {
    ElMessage.error(messageFor(error));
  } finally {
    saving.value = false;
  }
};

const removeGoal = async (goal: Goal): Promise<void> => {
  try {
    await ElMessageBox.confirm(t('goals.deleteConfirm'), t('common.delete'), {
      confirmButtonText: t('common.delete'),
      cancelButtonText: t('common.cancel'),
      type: 'warning',
    });
  } catch {
    return;
  }
  try {
    await api.delete(`/goals/${goal.id}`);
    ElMessage.success(t('common.deleted'));
    if (detail.value?.id === goal.id) drawerOpen.value = false;
    await load();
  } catch (error) {
    ElMessage.error(messageFor(error));
  }
};

const openDetail = async (id: number): Promise<void> => {
  drawerOpen.value = true;
  detailLoading.value = true;
  try {
    detail.value = await api.get<Goal>(`/goals/${id}`);
    checkInForm.value.progress = progressOf(detail.value);
  } catch (error) {
    ElMessage.error(messageFor(error));
    drawerOpen.value = false;
  } finally {
    detailLoading.value = false;
  }
};

const openKrCreate = (): void => {
  editingKrId.value = null;
  krForm.value = {
    title: '',
    initialValue: 0,
    currentValue: 0,
    targetValue: 100,
    unit: '%',
    weight: 1,
  };
  krDialogOpen.value = true;
};

const openKrEdit = (kr: GoalKeyResult): void => {
  editingKrId.value = kr.id;
  krForm.value = {
    title: kr.title,
    initialValue: Number(kr.initialValue),
    currentValue: Number(kr.currentValue),
    targetValue: Number(kr.targetValue),
    unit: kr.unit ?? '',
    weight: Number(kr.weight ?? 1),
  };
  krDialogOpen.value = true;
};

const saveKr = async (): Promise<void> => {
  if (!detail.value) return;
  if (!krForm.value.title || !String(krForm.value.title).trim()) {
    ElMessage.warning(t('common.requiredField', { field: t('fields.title') }));
    return;
  }
  const payload = {
    title: String(krForm.value.title).trim(),
    initialValue: Number(krForm.value.initialValue ?? 0),
    currentValue: Number(krForm.value.currentValue ?? 0),
    targetValue: Number(krForm.value.targetValue ?? 0),
    unit: krForm.value.unit || undefined,
    weight: Number(krForm.value.weight ?? 1),
  };
  savingKr.value = true;
  try {
    if (editingKrId.value === null) {
      await api.post(`/goals/${detail.value.id}/key-results`, payload);
      ElMessage.success(t('common.created'));
    } else {
      await api.patch(`/goals/${detail.value.id}/key-results/${editingKrId.value}`, payload);
      ElMessage.success(t('common.saved'));
    }
    krDialogOpen.value = false;
    await openDetail(detail.value.id);
    await load();
  } catch (error) {
    ElMessage.error(messageFor(error));
  } finally {
    savingKr.value = false;
  }
};

const removeKr = async (kr: GoalKeyResult): Promise<void> => {
  if (!detail.value) return;
  try {
    await ElMessageBox.confirm(t('goals.deleteKeyResultConfirm'), t('common.delete'), {
      confirmButtonText: t('common.delete'),
      cancelButtonText: t('common.cancel'),
      type: 'warning',
    });
  } catch {
    return;
  }
  try {
    await api.delete(`/goals/${detail.value.id}/key-results/${kr.id}`);
    ElMessage.success(t('common.deleted'));
    await openDetail(detail.value.id);
    await load();
  } catch (error) {
    ElMessage.error(messageFor(error));
  }
};

const submitCheckIn = async (): Promise<void> => {
  if (!detail.value) return;
  const payload: Record<string, unknown> = {
    progress: Number(checkInForm.value.progress ?? 0),
    confidence: Number(checkInForm.value.confidence ?? 3),
  };
  if (checkInForm.value.note) payload.note = checkInForm.value.note;
  if (checkInForm.value.blockers) payload.blockers = checkInForm.value.blockers;
  savingCheckIn.value = true;
  try {
    await api.post(`/goals/${detail.value.id}/check-ins`, payload);
    ElMessage.success(t('goals.checkInSaved'));
    checkInForm.value.note = '';
    checkInForm.value.blockers = '';
    await openDetail(detail.value.id);
    await load();
  } catch (error) {
    ElMessage.error(messageFor(error));
  } finally {
    savingCheckIn.value = false;
  }
};

const checkInLabel = (entry: GoalCheckIn): string =>
  entry.user ? `${entry.user.firstName} ${entry.user.lastName}`.trim() : t('goals.unknownUser');

const onSearch = (): void => {
  page.value = 1;
  void load();
};

const onPageChange = (value: number): void => {
  page.value = value;
  void load();
};

onMounted(() => {
  void load();
});
</script>

<template>
  <div class="goals">
    <header class="goals__header">
      <div>
        <h2 class="goals__title">{{ t('modules.goals') }}</h2>
        <p class="goals__description">{{ t('moduleDescriptions.goals') }}</p>
      </div>
      <div class="goals__actions">
        <el-button :icon="Refresh" :loading="loading" @click="load">{{ t('common.refresh') }}</el-button>
        <el-button v-if="canCreate" type="primary" :icon="Plus" @click="openCreate">
          {{ t('goals.newGoal') }}
        </el-button>
      </div>
    </header>

    <section class="toolbar">
      <el-input
        v-model="search"
        class="toolbar__search"
        :placeholder="t('goals.searchPlaceholder')"
        clearable
        @keyup.enter="onSearch"
        @clear="onSearch"
      >
        <template #prefix>
          <el-icon><Search /></el-icon>
        </template>
      </el-input>
      <el-select v-model="statusFilter" clearable :placeholder="t('fields.status')" @change="onSearch">
        <el-option v-for="value in statusOptions" :key="value" :value="value" :label="translateValue(value)" />
      </el-select>
      <el-select v-model="alignmentFilter" clearable :placeholder="t('fields.alignmentType')" @change="onSearch">
        <el-option v-for="value in alignmentOptions" :key="value" :value="value" :label="translateValue(value)" />
      </el-select>
    </section>

    <el-alert v-if="loadError" type="error" :title="loadError" show-icon :closable="false">
      <el-button size="small" @click="load">{{ t('common.retry') }}</el-button>
    </el-alert>

    <section v-loading="loading" class="grid">
      <article
        v-for="goal in goals"
        :key="goal.id"
        class="goal-card"
        tabindex="0"
        role="button"
        @click="openDetail(goal.id)"
        @keyup.enter="openDetail(goal.id)"
      >
        <div class="goal-card__top">
          <StatusChip :status="tone(goal.status)" :label="translateValue(goal.status)" />
          <span class="goal-card__priority" :class="`goal-card__priority--${goal.priority}`">
            {{ translateValue(goal.priority) }}
          </span>
        </div>

        <h3 class="goal-card__title">{{ goal.title }}</h3>
        <p class="goal-card__description">{{ goal.description || t('goals.noDescription') }}</p>

        <el-progress
          :percentage="progressOf(goal)"
          :stroke-width="8"
          :show-text="false"
          class="goal-card__progress"
        />
        <div class="goal-card__meta">
          <span>{{ progressOf(goal) }}%</span>
          <span>{{ goal.owner ? ownerLabel(goal) : t('goals.unassigned') }}</span>
          <span v-if="goal.endDate">{{ formatShortDate(goal.endDate, settings.locale) }}</span>
        </div>

        <div class="goal-card__footer">
          <span class="goal-card__count">
            <el-icon><Aim /></el-icon>
            {{ t('goals.keyResultCount', { count: goal.keyResults?.length ?? 0 }) }}
          </span>
          <span v-if="canEdit || canDelete" class="goal-card__buttons" @click.stop>
            <el-button v-if="canEdit" link type="primary" :icon="Edit" @click="openEdit(goal)">
              {{ t('common.edit') }}
            </el-button>
            <el-button v-if="canDelete" link type="danger" :icon="Delete" @click="removeGoal(goal)">
              {{ t('common.delete') }}
            </el-button>
          </span>
        </div>
      </article>
    </section>

    <div v-if="!loading && goals.length === 0" class="empty">
      <el-icon class="empty__icon"><Aim /></el-icon>
      <h3>{{ t('goals.noGoals') }}</h3>
      <p>{{ t('goals.noGoalsHint') }}</p>
      <el-button v-if="canCreate" type="primary" :icon="Plus" @click="openCreate">
        {{ t('goals.newGoal') }}
      </el-button>
    </div>

    <div v-if="total > limit" class="pagination">
      <el-pagination
        :current-page="page"
        :page-size="limit"
        :total="total"
        layout="prev, pager, next"
        background
        @current-change="onPageChange"
      />
    </div>

    <el-dialog
      v-model="dialogOpen"
      :title="editingId === null ? t('goals.newGoal') : t('goals.editGoal')"
      width="640px"
      destroy-on-close
    >
      <el-form label-position="top" @submit.prevent="saveGoal">
        <el-form-item :label="t('fields.title')" required>
          <el-input v-model="form.title" maxlength="255" show-word-limit />
        </el-form-item>
        <el-form-item :label="t('fields.description')">
          <el-input v-model="form.description" type="textarea" :rows="3" maxlength="3000" show-word-limit />
        </el-form-item>
        <div class="form-row">
          <el-form-item :label="t('fields.alignmentType')">
            <el-select v-model="form.alignmentType">
              <el-option v-for="value in alignmentOptions" :key="value" :value="value" :label="translateValue(value)" />
            </el-select>
          </el-form-item>
          <el-form-item :label="t('fields.status')">
            <el-select v-model="form.status">
              <el-option v-for="value in statusOptions" :key="value" :value="value" :label="translateValue(value)" />
            </el-select>
          </el-form-item>
          <el-form-item :label="t('fields.priority')">
            <el-select v-model="form.priority">
              <el-option v-for="value in priorityOptions" :key="value" :value="value" :label="translateValue(value)" />
            </el-select>
          </el-form-item>
        </div>
        <div class="form-row">
          <el-form-item :label="t('fields.owner')">
            <el-select v-model="form.ownerId" clearable filterable :disabled="editingId !== null">
              <el-option v-for="option in ownerOptions" :key="option.value" :value="option.value" :label="option.label" />
            </el-select>
          </el-form-item>
          <el-form-item :label="t('goals.parentGoal')">
            <el-select v-model="form.parentId" clearable filterable>
              <el-option v-for="option in parentOptions" :key="option.value" :value="option.value" :label="option.label" />
            </el-select>
          </el-form-item>
        </div>
        <div class="form-row">
          <el-form-item :label="t('fields.startDate')">
            <el-date-picker v-model="form.startDate" type="date" value-format="YYYY-MM-DD" />
          </el-form-item>
          <el-form-item :label="t('fields.endDate')">
            <el-date-picker v-model="form.endDate" type="date" value-format="YYYY-MM-DD" />
          </el-form-item>
        </div>
      </el-form>
      <template #footer>
        <el-button @click="dialogOpen = false">{{ t('common.cancel') }}</el-button>
        <el-button type="primary" :loading="saving" @click="saveGoal">{{ t('common.save') }}</el-button>
      </template>
    </el-dialog>

    <el-drawer v-model="drawerOpen" size="620px" :with-header="false" destroy-on-close>
      <div v-loading="detailLoading" class="detail">
        <template v-if="detail">
          <header class="detail__header">
            <div>
              <StatusChip :status="tone(detail.status)" :label="translateValue(detail.status)" />
              <h2 class="detail__title">{{ detail.title }}</h2>
              <p class="detail__meta">
                {{ ownerLabel(detail) }}
                <span v-if="detail.endDate">· {{ formatShortDate(detail.endDate, settings.locale) }}</span>
                <span>· {{ translateValue(detail.alignmentType) }}</span>
              </p>
            </div>
            <el-button v-if="canEdit" :icon="Edit" @click="openEdit(detail)">{{ t('common.edit') }}</el-button>
          </header>

          <p v-if="detail.description" class="detail__description">{{ detail.description }}</p>

          <div class="detail__progress">
            <div class="detail__progress-label">
              <span>{{ t('fields.progress') }}</span>
              <strong>{{ progressOf(detail) }}%</strong>
            </div>
            <el-progress :percentage="progressOf(detail)" :stroke-width="10" :show-text="false" />
          </div>

          <section class="section">
            <div class="section__header">
              <h3>{{ t('goals.keyResults') }}</h3>
              <el-button v-if="canEdit" size="small" :icon="Plus" @click="openKrCreate">
                {{ t('goals.addKeyResult') }}
              </el-button>
            </div>

            <div v-if="!detail.keyResults || detail.keyResults.length === 0" class="section__empty">
              {{ t('goals.noKeyResults') }}
            </div>

            <ul v-else class="kr-list">
              <li v-for="kr in detail.keyResults" :key="kr.id" class="kr">
                <div class="kr__head">
                  <strong>{{ kr.title }}</strong>
                  <span class="kr__value">
                    {{ kr.currentValue }} / {{ kr.targetValue }} {{ kr.unit ?? '' }}
                  </span>
                </div>
                <el-progress :percentage="krProgress(kr)" :stroke-width="6" :show-text="false" />
                <div v-if="canEdit" class="kr__actions">
                  <el-button link type="primary" @click="openKrEdit(kr)">{{ t('common.edit') }}</el-button>
                  <el-button link type="danger" @click="removeKr(kr)">{{ t('common.delete') }}</el-button>
                </div>
              </li>
            </ul>
          </section>

          <section class="section">
            <h3>{{ t('goals.checkIn') }}</h3>
            <el-form label-position="top" class="checkin-form" @submit.prevent="submitCheckIn">
              <div class="form-row">
                <el-form-item :label="t('fields.progress')">
                  <el-input-number v-model="checkInForm.progress" :min="0" :max="100" />
                </el-form-item>
                <el-form-item :label="t('goals.confidence')">
                  <el-rate v-model="checkInForm.confidence" :max="5" />
                </el-form-item>
              </div>
              <el-form-item :label="t('goals.note')">
                <el-input v-model="checkInForm.note" type="textarea" :rows="2" maxlength="3000" />
              </el-form-item>
              <el-form-item :label="t('goals.blockers')">
                <el-input v-model="checkInForm.blockers" type="textarea" :rows="2" maxlength="2000" />
              </el-form-item>
              <el-button v-if="canEdit" type="primary" :loading="savingCheckIn" @click="submitCheckIn">
                {{ t('goals.saveCheckIn') }}
              </el-button>
            </el-form>
          </section>

          <section class="section">
            <h3>{{ t('goals.checkInHistory') }}</h3>
            <div v-if="!detail.checkIns || detail.checkIns.length === 0" class="section__empty">
              {{ t('goals.noCheckIns') }}
            </div>
            <ul v-else class="timeline">
              <li v-for="entry in detail.checkIns" :key="entry.id" class="timeline__item">
                <div class="timeline__head">
                  <strong>{{ checkInLabel(entry) }}</strong>
                  <span v-if="entry.progress !== null && entry.progress !== undefined">{{ entry.progress }}%</span>
                  <span v-if="entry.confidence">· {{ t('goals.confidenceValue', { value: entry.confidence }) }}</span>
                </div>
                <p v-if="entry.note">{{ entry.note }}</p>
                <p v-if="entry.blockers" class="timeline__blockers">
                  {{ t('goals.blockers') }}: {{ entry.blockers }}
                </p>
                <small v-if="entry.createdAt">{{ formatShortDate(entry.createdAt, settings.locale) }}</small>
              </li>
            </ul>
          </section>
        </template>
      </div>
    </el-drawer>

    <el-dialog
      v-model="krDialogOpen"
      :title="editingKrId === null ? t('goals.addKeyResult') : t('goals.editKeyResult')"
      width="520px"
      destroy-on-close
    >
      <el-form label-position="top" @submit.prevent="saveKr">
        <el-form-item :label="t('fields.title')" required>
          <el-input v-model="krForm.title" maxlength="255" />
        </el-form-item>
        <div class="form-row">
          <el-form-item :label="t('goals.initialValue')">
            <el-input-number v-model="krForm.initialValue" />
          </el-form-item>
          <el-form-item :label="t('goals.currentValue')">
            <el-input-number v-model="krForm.currentValue" />
          </el-form-item>
          <el-form-item :label="t('goals.targetValue')">
            <el-input-number v-model="krForm.targetValue" />
          </el-form-item>
        </div>
        <div class="form-row">
          <el-form-item :label="t('goals.unit')">
            <el-input v-model="krForm.unit" maxlength="40" />
          </el-form-item>
          <el-form-item :label="t('goals.weight')">
            <el-input-number v-model="krForm.weight" :min="0.1" :step="0.1" />
          </el-form-item>
        </div>
      </el-form>
      <template #footer>
        <el-button @click="krDialogOpen = false">{{ t('common.cancel') }}</el-button>
        <el-button type="primary" :loading="savingKr" @click="saveKr">{{ t('common.save') }}</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<style scoped lang="scss">
.goals {
  display: flex;
  flex-direction: column;
  gap: 1rem;
}

.goals__header {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-start;
  justify-content: space-between;
  gap: 1rem;
}

.goals__title {
  margin: 0 0 0.25rem;
  font-size: 1.5rem;
  letter-spacing: -0.02em;
}

.goals__description {
  margin: 0;
  max-width: 70ch;
  color: var(--pms-color-text-muted);
  font-size: 0.9rem;
}

.goals__actions {
  display: flex;
  gap: 0.5rem;
}

.toolbar {
  display: flex;
  flex-wrap: wrap;
  gap: 0.6rem;
  padding: 0.85rem;
  border: 1px solid var(--pms-color-border);
  border-radius: var(--pms-radius);
  background: var(--pms-color-surface);
}

.toolbar__search {
  width: min(340px, 100%);
}

.grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(280px, 1fr));
  gap: 0.9rem;
  min-height: 120px;
}

.goal-card {
  display: flex;
  flex-direction: column;
  gap: 0.55rem;
  padding: 1rem;
  border: 1px solid var(--pms-color-border);
  border-radius: var(--pms-radius);
  background: var(--pms-color-surface);
  cursor: pointer;
  transition:
    border-color 140ms ease,
    box-shadow 140ms ease,
    transform 140ms ease;
}

.goal-card:hover,
.goal-card:focus-visible {
  border-color: var(--pms-color-primary);
  box-shadow: var(--pms-shadow-sm);
  transform: translateY(-1px);
  outline: none;
}

.goal-card__top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.5rem;
}

.goal-card__priority {
  font-size: 0.7rem;
  font-weight: 600;
  text-transform: uppercase;
  letter-spacing: 0.05em;
  color: var(--pms-color-text-muted);
}

.goal-card__priority--critical,
.goal-card__priority--high {
  color: var(--pms-color-danger-text);
}

.goal-card__title {
  margin: 0;
  font-size: 1.02rem;
  line-height: 1.3;
}

.goal-card__description {
  margin: 0;
  color: var(--pms-color-text-muted);
  font-size: 0.84rem;
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
}

.goal-card__progress {
  margin-top: auto;
}

.goal-card__meta {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  gap: 0.4rem;
  color: var(--pms-color-text-muted);
  font-size: 0.76rem;
}

.goal-card__footer {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding-top: 0.45rem;
  border-top: 1px solid var(--pms-color-border);
  font-size: 0.78rem;
  color: var(--pms-color-text-muted);
}

.goal-card__count {
  display: inline-flex;
  align-items: center;
  gap: 0.3rem;
}

.goal-card__buttons {
  display: inline-flex;
  gap: 0.2rem;
}

.empty {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 0.5rem;
  padding: 3rem 1rem;
  border: 1px dashed var(--pms-color-border);
  border-radius: var(--pms-radius);
  text-align: center;
  color: var(--pms-color-text-muted);
}

.empty__icon {
  font-size: 2rem;
  color: var(--pms-color-primary);
}

.empty h3 {
  margin: 0;
  color: var(--pms-color-text);
}

.empty p {
  margin: 0;
  max-width: 46ch;
}

.pagination {
  display: flex;
  justify-content: center;
}

.form-row {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(150px, 1fr));
  gap: 0.75rem;
}

.detail {
  display: flex;
  flex-direction: column;
  gap: 1.25rem;
}

.detail__header {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 1rem;
}

.detail__title {
  margin: 0.5rem 0 0.25rem;
  font-size: 1.4rem;
  line-height: 1.25;
}

.detail__meta {
  margin: 0;
  color: var(--pms-color-text-muted);
  font-size: 0.85rem;
}

.detail__description {
  margin: 0;
  color: var(--pms-color-text-muted);
  white-space: pre-wrap;
}

.detail__progress {
  display: flex;
  flex-direction: column;
  gap: 0.4rem;
  padding: 0.9rem;
  border: 1px solid var(--pms-color-border);
  border-radius: var(--pms-radius);
  background: var(--pms-color-surface-muted);
}

.detail__progress-label {
  display: flex;
  justify-content: space-between;
  font-size: 0.85rem;
}

.section {
  display: flex;
  flex-direction: column;
  gap: 0.6rem;
}

.section h3 {
  margin: 0;
  font-size: 1rem;
}

.section__header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.5rem;
}

.section__empty {
  padding: 0.75rem;
  border: 1px dashed var(--pms-color-border);
  border-radius: 8px;
  color: var(--pms-color-text-muted);
  font-size: 0.84rem;
}

.kr-list,
.timeline {
  display: flex;
  flex-direction: column;
  gap: 0.65rem;
  margin: 0;
  padding: 0;
  list-style: none;
}

.kr {
  display: flex;
  flex-direction: column;
  gap: 0.35rem;
  padding: 0.7rem 0.8rem;
  border: 1px solid var(--pms-color-border);
  border-radius: 8px;
}

.kr__head {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 0.5rem;
  font-size: 0.88rem;
}

.kr__value {
  color: var(--pms-color-text-muted);
  font-size: 0.78rem;
}

.kr__actions {
  display: flex;
  gap: 0.4rem;
}

.checkin-form {
  padding: 0.9rem;
  border: 1px solid var(--pms-color-border);
  border-radius: var(--pms-radius);
  background: var(--pms-color-surface-muted);
}

.timeline__item {
  padding: 0.7rem 0.8rem;
  border-inline-start: 3px solid var(--pms-color-primary);
  background: var(--pms-color-surface-muted);
  border-radius: 6px;
  font-size: 0.85rem;
}

.timeline__item p {
  margin: 0.3rem 0 0;
}

.timeline__head {
  display: flex;
  flex-wrap: wrap;
  gap: 0.4rem;
  align-items: baseline;
}

.timeline__head span {
  color: var(--pms-color-text-muted);
  font-size: 0.78rem;
}

.timeline__blockers {
  color: var(--pms-color-danger-text);
}

.timeline__item small {
  display: block;
  margin-top: 0.3rem;
  color: var(--pms-color-text-muted);
}

@media (max-width: 640px) {
  .goals__actions {
    width: 100%;
  }

  .toolbar__search {
    width: 100%;
  }
}
</style>
