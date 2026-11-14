<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import { ElMessage, ElMessageBox } from 'element-plus';
import { Plus, Refresh } from '@element-plus/icons-vue';

import api, { ApiError } from '@/api/client';
import ModuleView from '@/components/ModuleView.vue';
import StatusChip from '@/components/StatusChip.vue';
import { holidaysConfig, leaveTypesConfig } from '@/modules/registry';
import { useAuthStore } from '@/stores/auth';
import { useSettingsStore } from '@/stores/settings';
import { formatShortDate } from '@/utils/format';

interface LeaveTypeRef {
  id: number;
  name: string;
  code?: string;
  color?: string | null;
}

interface LeaveRequest {
  id: number;
  startDate: string;
  endDate: string;
  days: number;
  status: string;
  reason?: string | null;
  leaveType?: LeaveTypeRef | null;
  user?: { id: number; firstName: string; lastName: string } | null;
}

interface Balance {
  id: number;
  entitledDays: number;
  usedDays: number;
  carriedOverDays: number;
  remainingDays: number;
  leaveType?: LeaveTypeRef | null;
}

type Tone = 'success' | 'error' | 'pending';

const { t, te } = useI18n();
const auth = useAuthStore();
const settings = useSettingsStore();

const activeTab = ref('requests');
const requests = ref<LeaveRequest[]>([]);
const pending = ref<LeaveRequest[]>([]);
const balances = ref<Balance[]>([]);
const loading = ref(false);
const error = ref('');
const saving = ref(false);
const dialogOpen = ref(false);
const form = ref<Record<string, unknown>>({
  leaveTypeId: null,
  startDate: '',
  endDate: '',
  reason: '',
});

const canRequest = computed(() => auth.hasPermission('time_off:request'));
const canApprove = computed(() => auth.hasPermission('time_off:approve'));
const canManage = computed(() => auth.hasPermission('time_off:manage'));

const messageFor = (err: unknown): string =>
  err instanceof ApiError ? (te(err.translationKey) ? t(err.translationKey) : err.message) : t('common.error');

const translateValue = (value: unknown): string => {
  const key = `values.${String(value ?? '')}`;
  return te(key) ? t(key) : String(value ?? '—');
};

const tone = (value: unknown): Tone => {
  const raw = String(value ?? '');
  if (raw === 'approved') return 'success';
  if (raw === 'rejected' || raw === 'cancelled') return 'error';
  return 'pending';
};

const leaveTypeOptions = computed(() =>
  balances.value
    .filter((balance) => balance.leaveType)
    .map((balance) => ({ value: balance.leaveType!.id, label: balance.leaveType!.name })),
);

const loadMine = async (): Promise<void> => {
  loading.value = true;
  error.value = '';
  try {
    const [requestRows, balanceRows] = await Promise.all([
      api.get<LeaveRequest[]>('/time-off/requests/mine'),
      api.get<Balance[]>('/time-off/balances/mine'),
    ]);
    requests.value = requestRows;
    balances.value = balanceRows;
  } catch (err) {
    error.value = messageFor(err);
  } finally {
    loading.value = false;
  }
};

const loadPending = async (): Promise<void> => {
  if (!canApprove.value) return;
  loading.value = true;
  error.value = '';
  try {
    pending.value = await api.get<LeaveRequest[]>('/time-off/requests/pending');
  } catch (err) {
    error.value = messageFor(err);
  } finally {
    loading.value = false;
  }
};

const loadTab = (): void => {
  if (activeTab.value === 'approvals') void loadPending();
  else if (activeTab.value === 'requests') void loadMine();
};

const openCreate = (): void => {
  form.value = { leaveTypeId: null, startDate: '', endDate: '', reason: '' };
  dialogOpen.value = true;
};

const submitRequest = async (): Promise<void> => {
  if (!form.value.leaveTypeId || !form.value.startDate || !form.value.endDate) {
    ElMessage.warning(t('common.requiredFields'));
    return;
  }
  saving.value = true;
  try {
    await api.post('/time-off/requests', {
      leaveTypeId: Number(form.value.leaveTypeId),
      startDate: form.value.startDate,
      endDate: form.value.endDate,
      reason: form.value.reason || undefined,
    });
    ElMessage.success(t('timeOff.requested'));
    dialogOpen.value = false;
    await loadMine();
  } catch (err) {
    ElMessage.error(messageFor(err));
  } finally {
    saving.value = false;
  }
};

const cancelRequest = async (request: LeaveRequest): Promise<void> => {
  try {
    await ElMessageBox.confirm(t('timeOff.cancelConfirm'), t('timeOff.cancelRequest'), {
      confirmButtonText: t('timeOff.cancelRequest'),
      cancelButtonText: t('common.cancel'),
      type: 'warning',
    });
  } catch {
    return;
  }
  try {
    await api.patch(`/time-off/requests/${request.id}/cancel`);
    ElMessage.success(t('timeOff.cancelled'));
    await loadMine();
  } catch (err) {
    ElMessage.error(messageFor(err));
  }
};

const decide = async (request: LeaveRequest, approve: boolean): Promise<void> => {
  let note = '';
  try {
    const result = await ElMessageBox.prompt(t('timeOff.decisionNote'), approve ? t('timeOff.approve') : t('timeOff.reject'), {
      confirmButtonText: approve ? t('timeOff.approve') : t('timeOff.reject'),
      cancelButtonText: t('common.cancel'),
      inputPlaceholder: t('common.optional'),
    });
    note = result.value ?? '';
  } catch {
    return;
  }
  try {
    await api.patch(`/time-off/requests/${request.id}/${approve ? 'approve' : 'reject'}`, { note: note || null });
    ElMessage.success(approve ? t('timeOff.approved') : t('timeOff.rejected'));
    await loadPending();
  } catch (err) {
    ElMessage.error(messageFor(err));
  }
};

const userName = (request: LeaveRequest): string =>
  request.user ? `${request.user.firstName} ${request.user.lastName}`.trim() : '—';

watch(activeTab, loadTab);

onMounted(loadMine);
</script>

<template>
  <div class="timeoff">
    <header class="timeoff__header">
      <div>
        <h2 class="timeoff__title">{{ t('modules.timeOff') }}</h2>
        <p class="timeoff__description">{{ t('moduleDescriptions.timeOff') }}</p>
      </div>
      <div class="timeoff__actions">
        <el-button :icon="Refresh" :loading="loading" @click="loadTab">{{ t('common.refresh') }}</el-button>
        <el-button v-if="canRequest" type="primary" :icon="Plus" @click="openCreate">
          {{ t('timeOff.requestTimeOff') }}
        </el-button>
      </div>
    </header>

    <el-alert v-if="error" type="error" :title="error" show-icon :closable="false" />

    <el-tabs v-model="activeTab">
      <el-tab-pane :label="t('timeOff.myRequests')" name="requests">
        <div v-loading="loading" class="pane">
          <div v-if="balances.length" class="balances">
            <article v-for="balance in balances" :key="balance.id" class="balance">
              <span class="balance__name">{{ balance.leaveType?.name ?? '—' }}</span>
              <strong class="balance__value">{{ balance.remainingDays }}</strong>
              <span class="balance__unit">{{ t('timeOff.daysLeft') }}</span>
              <small>
                {{ t('timeOff.entitled') }} {{ balance.entitledDays }} · {{ t('timeOff.used') }} {{ balance.usedDays }}
              </small>
            </article>
          </div>

          <el-table :data="requests" stripe>
            <el-table-column :label="t('fields.type')" min-width="140">
              <template #default="{ row }">{{ row.leaveType?.name ?? '—' }}</template>
            </el-table-column>
            <el-table-column :label="t('timeOff.period')" min-width="200">
              <template #default="{ row }">
                {{ formatShortDate(row.startDate, settings.locale) }} → {{ formatShortDate(row.endDate, settings.locale) }}
              </template>
            </el-table-column>
            <el-table-column :label="t('timeOff.days')" prop="days" width="90" />
            <el-table-column :label="t('fields.status')" width="130">
              <template #default="{ row }">
                <StatusChip :status="tone(row.status)" :label="translateValue(row.status)" />
              </template>
            </el-table-column>
            <el-table-column :label="t('fields.reason')" min-width="180" show-overflow-tooltip>
              <template #default="{ row }">{{ row.reason || '—' }}</template>
            </el-table-column>
            <el-table-column v-if="canRequest" :label="t('common.actions')" width="120">
              <template #default="{ row }">
                <el-button v-if="row.status === 'pending'" link type="danger" @click="cancelRequest(row)">
                  {{ t('timeOff.cancelRequest') }}
                </el-button>
              </template>
            </el-table-column>
            <template #empty>
              <div class="empty">{{ t('timeOff.noRequests') }}</div>
            </template>
          </el-table>
        </div>
      </el-tab-pane>

      <el-tab-pane v-if="canApprove" :label="t('timeOff.approvals')" name="approvals">
        <div v-loading="loading" class="pane">
          <el-table :data="pending" stripe>
            <el-table-column :label="t('fields.employee')" min-width="160">
              <template #default="{ row }">{{ userName(row) }}</template>
            </el-table-column>
            <el-table-column :label="t('fields.type')" min-width="140">
              <template #default="{ row }">{{ row.leaveType?.name ?? '—' }}</template>
            </el-table-column>
            <el-table-column :label="t('timeOff.period')" min-width="200">
              <template #default="{ row }">
                {{ formatShortDate(row.startDate, settings.locale) }} → {{ formatShortDate(row.endDate, settings.locale) }}
              </template>
            </el-table-column>
            <el-table-column :label="t('timeOff.days')" prop="days" width="90" />
            <el-table-column :label="t('common.actions')" width="180">
              <template #default="{ row }">
                <el-button link type="success" @click="decide(row, true)">{{ t('timeOff.approve') }}</el-button>
                <el-button link type="danger" @click="decide(row, false)">{{ t('timeOff.reject') }}</el-button>
              </template>
            </el-table-column>
            <template #empty>
              <div class="empty">{{ t('timeOff.noPending') }}</div>
            </template>
          </el-table>
        </div>
      </el-tab-pane>

      <el-tab-pane v-if="canManage" :label="t('modules.leaveTypes')" name="types">
        <ModuleView :config="leaveTypesConfig" />
      </el-tab-pane>

      <el-tab-pane :label="t('modules.holidays')" name="holidays">
        <ModuleView :config="holidaysConfig" />
      </el-tab-pane>
    </el-tabs>

    <el-dialog v-model="dialogOpen" :title="t('timeOff.requestTimeOff')" width="520px" destroy-on-close>
      <el-form label-position="top" @submit.prevent="submitRequest">
        <el-form-item :label="t('fields.type')" required>
          <el-select v-model="form.leaveTypeId" class="field">
            <el-option
              v-for="option in leaveTypeOptions"
              :key="option.value"
              :value="option.value"
              :label="option.label"
            />
          </el-select>
        </el-form-item>
        <div class="form-row">
          <el-form-item :label="t('fields.startDate')" required>
            <el-date-picker v-model="form.startDate" type="date" value-format="YYYY-MM-DD" />
          </el-form-item>
          <el-form-item :label="t('fields.endDate')" required>
            <el-date-picker v-model="form.endDate" type="date" value-format="YYYY-MM-DD" />
          </el-form-item>
        </div>
        <el-form-item :label="t('fields.reason')">
          <el-input v-model="form.reason" type="textarea" :rows="3" maxlength="3000" />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="dialogOpen = false">{{ t('common.cancel') }}</el-button>
        <el-button type="primary" :loading="saving" @click="submitRequest">{{ t('common.submit') }}</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<style scoped lang="scss">
.timeoff {
  display: flex;
  flex-direction: column;
  gap: 1rem;
}

.timeoff__header {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-start;
  justify-content: space-between;
  gap: 1rem;
}

.timeoff__title {
  margin: 0 0 0.25rem;
  font-size: 1.5rem;
  letter-spacing: -0.02em;
}

.timeoff__description {
  margin: 0;
  color: var(--pms-color-text-muted);
  font-size: 0.9rem;
}

.timeoff__actions {
  display: flex;
  gap: 0.5rem;
}

.pane {
  display: flex;
  flex-direction: column;
  gap: 1rem;
  padding-top: 0.5rem;
}

.balances {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(170px, 1fr));
  gap: 0.75rem;
}

.balance {
  display: flex;
  flex-direction: column;
  gap: 0.15rem;
  padding: 0.85rem;
  border: 1px solid var(--pms-color-border);
  border-radius: var(--pms-radius);
  background: var(--pms-color-surface);
}

.balance__name {
  font-size: 0.8rem;
  color: var(--pms-color-text-muted);
}

.balance__value {
  font-size: 1.6rem;
  line-height: 1.1;
}

.balance__unit,
.balance small {
  font-size: 0.72rem;
  color: var(--pms-color-text-muted);
}

.empty {
  padding: 1.5rem;
  text-align: center;
  color: var(--pms-color-text-muted);
}

.form-row {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(180px, 1fr));
  gap: 0.75rem;
}

.field {
  width: 100%;
}
</style>
