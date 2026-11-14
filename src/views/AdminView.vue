<script setup lang="ts">
import { onMounted, ref } from 'vue';
import { useI18n } from 'vue-i18n';
import { ElMessage } from 'element-plus';
import { Plus, Refresh } from '@element-plus/icons-vue';

import api, { ApiError } from '@/api/client';
import { useAuthStore } from '@/stores/auth';
import { useSettingsStore } from '@/stores/settings';
import { formatDateTime } from '@/utils/format';

interface SettingRow {
  orgId: number | null;
  key: string;
  value: unknown;
  category: string;
}

interface AuditRow {
  id: number;
  action: string;
  entity: string;
  entityId?: number | null;
  method: string;
  path: string;
  statusCode: number;
  ip?: string | null;
  createdAt: string;
  actor?: { id: number; firstName: string; lastName: string; email: string } | null;
}

const { t, te } = useI18n();
const auth = useAuthStore();
const settings = useSettingsStore();

const activeTab = ref('settings');
const settingsRows = ref<SettingRow[]>([]);
const taxonomies = ref<Record<string, unknown>>({});
const auditRows = ref<AuditRow[]>([]);
const auditTotal = ref(0);
const auditPage = ref(1);
const loading = ref(false);
const error = ref('');

const dialogOpen = ref(false);
const saving = ref(false);
const editingKey = ref<string | null>(null);
const form = ref<Record<string, unknown>>({ key: '', category: 'general', value: '{}' });

const canAudit = auth.hasPermission('admin:audit');

const messageFor = (err: unknown): string =>
  err instanceof ApiError ? (te(err.translationKey) ? t(err.translationKey) : err.message) : t('common.error');

const loadSettings = async (): Promise<void> => {
  loading.value = true;
  error.value = '';
  try {
    const [settingData, taxonomyData] = await Promise.all([
      api.get<SettingRow[]>('/admin/settings'),
      api.get<Record<string, unknown>>('/admin/taxonomies'),
    ]);
    settingsRows.value = settingData;
    taxonomies.value = taxonomyData;
  } catch (err) {
    error.value = messageFor(err);
  } finally {
    loading.value = false;
  }
};

const loadAudit = async (): Promise<void> => {
  if (!canAudit) return;
  loading.value = true;
  error.value = '';
  try {
    const result = await api.list<AuditRow>('/admin/audit-logs', { page: auditPage.value, limit: 20 });
    auditRows.value = result.items;
    auditTotal.value = result.total;
  } catch (err) {
    error.value = messageFor(err);
  } finally {
    loading.value = false;
  }
};

const loadTab = (): void => {
  if (activeTab.value === 'audit') void loadAudit();
  else void loadSettings();
};

const openCreateSetting = (): void => {
  editingKey.value = null;
  form.value = { key: '', category: 'general', value: '{}' };
  dialogOpen.value = true;
};

const openEditSetting = (row: SettingRow): void => {
  editingKey.value = row.key;
  form.value = {
    key: row.key,
    category: row.category,
    value: JSON.stringify(row.value ?? {}, null, 2),
  };
  dialogOpen.value = true;
};

const saveSetting = async (): Promise<void> => {
  if (!form.value.key) {
    ElMessage.warning(t('common.requiredField', { field: t('admin.settingKey') }));
    return;
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(String(form.value.value ?? 'null'));
  } catch {
    ElMessage.error(t('admin.invalidJson'));
    return;
  }
  saving.value = true;
  try {
    await api.put('/admin/settings', {
      key: form.value.key,
      value: parsed,
      category: form.value.category || 'general',
    });
    ElMessage.success(t('common.saved'));
    dialogOpen.value = false;
    await loadSettings();
  } catch (err) {
    ElMessage.error(messageFor(err));
  } finally {
    saving.value = false;
  }
};

const pretty = (value: unknown): string => JSON.stringify(value ?? {}, null, 2);

const actorName = (row: AuditRow): string =>
  row.actor ? `${row.actor.firstName} ${row.actor.lastName}`.trim() : t('admin.systemActor');

const onAuditPage = (value: number): void => {
  auditPage.value = value;
  void loadAudit();
};

onMounted(loadSettings);
</script>

<template>
  <div class="admin">
    <header class="admin__header">
      <div>
        <h2 class="admin__title">{{ t('modules.admin') }}</h2>
        <p class="admin__description">{{ t('moduleDescriptions.admin') }}</p>
      </div>
      <div class="admin__actions">
        <el-button :icon="Refresh" :loading="loading" @click="loadTab">{{ t('common.refresh') }}</el-button>
        <el-button v-if="activeTab === 'settings'" type="primary" :icon="Plus" @click="openCreateSetting">
          {{ t('admin.newSetting') }}
        </el-button>
      </div>
    </header>

    <el-alert v-if="error" type="error" :title="error" show-icon :closable="false" />

    <el-tabs v-model="activeTab" @tab-change="loadTab">
      <el-tab-pane :label="t('admin.settings')" name="settings">
        <div v-loading="loading" class="pane">
          <el-table :data="settingsRows" stripe>
            <el-table-column :label="t('admin.settingKey')" prop="key" min-width="200" />
            <el-table-column :label="t('admin.category')" prop="category" width="150" />
            <el-table-column :label="t('admin.value')" min-width="260">
              <template #default="{ row }">
                <code class="value">{{ pretty(row.value) }}</code>
              </template>
            </el-table-column>
            <el-table-column :label="t('common.actions')" width="100">
              <template #default="{ row }">
                <el-button link type="primary" @click="openEditSetting(row)">{{ t('common.edit') }}</el-button>
              </template>
            </el-table-column>
            <template #empty>
              <div class="empty">{{ t('admin.noSettings') }}</div>
            </template>
          </el-table>

          <section class="panel">
            <h3>{{ t('admin.taxonomies') }}</h3>
            <pre class="json">{{ pretty(taxonomies) }}</pre>
          </section>
        </div>
      </el-tab-pane>

      <el-tab-pane v-if="canAudit" :label="t('admin.auditLog')" name="audit">
        <div v-loading="loading" class="pane">
          <el-table :data="auditRows" stripe>
            <el-table-column :label="t('admin.when')" width="170">
              <template #default="{ row }">{{ formatDateTime(row.createdAt, settings.locale) }}</template>
            </el-table-column>
            <el-table-column :label="t('admin.actor')" min-width="150">
              <template #default="{ row }">{{ actorName(row) }}</template>
            </el-table-column>
            <el-table-column :label="t('admin.action')" prop="action" min-width="160" />
            <el-table-column :label="t('admin.entity')" min-width="140">
              <template #default="{ row }">{{ row.entity }}<span v-if="row.entityId"> #{{ row.entityId }}</span></template>
            </el-table-column>
            <el-table-column :label="t('admin.request')" min-width="220">
              <template #default="{ row }">
                <code>{{ row.method }} {{ row.path }}</code>
              </template>
            </el-table-column>
            <el-table-column :label="t('admin.status')" prop="statusCode" width="90" />
            <template #empty>
              <div class="empty">{{ t('admin.noAudit') }}</div>
            </template>
          </el-table>

          <div v-if="auditTotal > 20" class="pagination">
            <el-pagination
              :current-page="auditPage"
              :page-size="20"
              :total="auditTotal"
              layout="prev, pager, next"
              background
              @current-change="onAuditPage"
            />
          </div>
        </div>
      </el-tab-pane>
    </el-tabs>

    <el-dialog
      v-model="dialogOpen"
      :title="editingKey ? t('common.edit') : t('admin.newSetting')"
      width="560px"
      destroy-on-close
    >
      <el-form label-position="top" @submit.prevent="saveSetting">
        <el-form-item :label="t('admin.settingKey')" required>
          <el-input v-model="form.key" :disabled="Boolean(editingKey)" maxlength="120" />
        </el-form-item>
        <el-form-item :label="t('admin.category')">
          <el-input v-model="form.category" maxlength="80" />
        </el-form-item>
        <el-form-item :label="t('admin.valueJson')">
          <el-input v-model="form.value" type="textarea" :rows="8" class="mono" />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="dialogOpen = false">{{ t('common.cancel') }}</el-button>
        <el-button type="primary" :loading="saving" @click="saveSetting">{{ t('common.save') }}</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<style scoped lang="scss">
.admin {
  display: flex;
  flex-direction: column;
  gap: 1rem;
}

.admin__header {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-start;
  justify-content: space-between;
  gap: 1rem;
}

.admin__title {
  margin: 0 0 0.25rem;
  font-size: 1.5rem;
  letter-spacing: -0.02em;
}

.admin__description {
  margin: 0;
  color: var(--pms-color-text-muted);
  font-size: 0.9rem;
}

.admin__actions {
  display: flex;
  gap: 0.5rem;
}

.pane {
  display: flex;
  flex-direction: column;
  gap: 1rem;
  padding-top: 0.5rem;
}

.panel {
  padding: 1rem;
  border: 1px solid var(--pms-color-border);
  border-radius: var(--pms-radius);
  background: var(--pms-color-surface);
}

.panel h3 {
  margin: 0 0 0.5rem;
  font-size: 1rem;
}

.value {
  display: inline-block;
  max-width: 100%;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-size: 0.78rem;
  color: var(--pms-color-text-muted);
}

.json {
  margin: 0;
  padding: 0.8rem;
  border-radius: 8px;
  background: var(--pms-color-surface-muted);
  font-size: 0.76rem;
  overflow: auto;
  max-height: 320px;
}

.mono :deep(textarea) {
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
}

.empty {
  padding: 1.5rem;
  text-align: center;
  color: var(--pms-color-text-muted);
}

.pagination {
  display: flex;
  justify-content: flex-end;
}
</style>
