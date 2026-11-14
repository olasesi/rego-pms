<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import { useI18n } from 'vue-i18n';
import { ElMessage, ElMessageBox } from 'element-plus';
import { Plus, Refresh, Search } from '@element-plus/icons-vue';

import api, { ApiError } from '@/api/client';
import StatusChip from '@/components/StatusChip.vue';
import type { FieldConfig, ModuleConfig } from '@/modules/registry';
import { useAuthStore } from '@/stores/auth';
import { useSettingsStore } from '@/stores/settings';
import { formatDateTime, formatShortDate } from '@/utils/format';

type Row = Record<string, unknown>;
type RemoteOption = { value: number | string; label: string };
type Tone = 'success' | 'error' | 'pending';

const props = defineProps<{ config: ModuleConfig }>();

const { t, te } = useI18n();
const auth = useAuthStore();
const settings = useSettingsStore();

const rows = ref<Row[]>([]);
const total = ref(0);
const page = ref(1);
const limit = ref(props.config.pageSize ?? 20);
const search = ref('');
const filterValues = ref<Record<string, string>>(
  Object.fromEntries((props.config.filters ?? []).map((filter) => [filter.key, ''])),
);
const loading = ref(false);
const loadError = ref('');

const dialogOpen = ref(false);
const editingId = ref<number | null>(null);
const saving = ref(false);
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const form = ref<Record<string, any>>({});
const remoteOptions = ref<Record<string, RemoteOption[]>>({});

const canCreate = computed(
  () =>
    props.config.create !== false &&
    Boolean(props.config.writePermission) &&
    auth.hasPermission(props.config.createPermission ?? props.config.writePermission ?? ''),
);
const canEdit = computed(
  () =>
    props.config.update !== false &&
    Boolean(props.config.writePermission) &&
    auth.hasPermission(props.config.updatePermission ?? props.config.writePermission ?? ''),
);
const canDelete = computed(
  () =>
    props.config.remove !== false &&
    Boolean(props.config.writePermission) &&
    auth.hasPermission(props.config.deletePermission ?? props.config.writePermission ?? ''),
);
const hasActions = computed(() => canEdit.value || canDelete.value);

const formFields = computed(() =>
  props.config.fields.filter(
    (item) => !item.hideInForm && !(item.createOnly && editingId.value !== null),
  ),
);

const getValue = (row: Row, key: string): unknown =>
  key
    .split('.')
    .reduce<unknown>(
      (acc, part) => (acc && typeof acc === 'object' ? (acc as Row)[part] : undefined),
      row,
    );

const asText = (value: unknown): string => {
  if (value === null || value === undefined || value === '') return '—';
  if (Array.isArray(value)) return value.join(', ');
  return String(value);
};

const userLabel = (value: unknown): string => {
  if (!value) return '—';
  if (typeof value === 'object') {
    const record = value as Row;
    if (record.firstName || record.lastName) {
      return `${record.firstName ?? ''} ${record.lastName ?? ''}`.trim() || '—';
    }
    if (record.name) return String(record.name);
    if (record.title) return String(record.title);
  }
  return String(value);
};

const translateValue = (value: unknown): string => {
  if (value === null || value === undefined || value === '') return '—';
  const key = `values.${String(value)}`;
  return te(key) ? t(key) : String(value);
};

const tone = (value: unknown): Tone => {
  const raw = String(value ?? '').toLowerCase();
  if (
    [
      'active',
      'completed',
      'approved',
      'signed_off',
      'achieved',
      'success',
      'acknowledged',
      'on_track',
      'public',
      'high_performer',
      'star',
      'high_impact',
      'annual',
      'monthly',
    ].includes(raw)
  ) {
    return 'success';
  }
  if (
    [
      'archived',
      'ended',
      'cancelled',
      'rejected',
      'terminated',
      'failed',
      'expired',
      'inactive',
      'at_risk',
      'needs_improvement',
      'low_impact',
      'risk',
    ].includes(raw)
  ) {
    return 'error';
  }
  return 'pending';
};

const display = (row: Row, column: FieldConfig): string => {
  const value = getValue(row, column.key);
  if (column.format === 'user') return userLabel(value);
  if (column.format === 'status') return translateValue(value);
  if (column.format === 'boolean') return value ? t('common.yes') : t('common.no');
  if (column.format === 'percent') return `${Math.round(Number(value ?? 0))}%`;
  if (column.format === 'date') return formatShortDate(value as string, settings.locale);
  if (column.format === 'datetime') return formatDateTime(value as string, settings.locale);
  if (column.format === 'number') {
    const numeric = Number(value);
    return Number.isFinite(numeric) ? new Intl.NumberFormat(settings.locale).format(numeric) : '—';
  }
  if (column.format === 'tags') return Array.isArray(value) ? value.join(', ') : asText(value);
  return asText(value);
};

const messageFor = (error: unknown): string => {
  if (error instanceof ApiError) {
    return te(error.translationKey) ? t(error.translationKey) : error.message;
  }
  return t('common.error');
};

const load = async (): Promise<void> => {
  loading.value = true;
  loadError.value = '';
  try {
    const params: Record<string, unknown> = {
      page: page.value,
      limit: limit.value,
      sortBy: props.config.defaultSortBy,
    };
    if (search.value.trim()) params.search = search.value.trim();
    for (const [key, value] of Object.entries(filterValues.value)) {
      if (value !== '') params[key] = value;
    }
    const result = await api.list<Row>(props.config.endpoint, params);
    rows.value = result.items;
    total.value = result.total;
  } catch (error) {
    loadError.value = messageFor(error);
  } finally {
    loading.value = false;
  }
};

const loadRemote = async (): Promise<void> => {
  const fields = props.config.fields.filter((item) => item.type === 'remote' && item.remote);
  await Promise.all(
    fields.map(async (item) => {
      if (remoteOptions.value[item.key]) return;
      const remote = item.remote!;
      try {
        const result = await api.list<Row>(remote.url, { limit: 100, ...(remote.params ?? {}) });
        remoteOptions.value[item.key] = result.items.map((row) => {
          const value = row[remote.valueKey ?? 'id'] as number | string;
          const label = (remote.labelKeys ?? ['name'])
            .map((key) => row[key])
            .filter((part) => part !== null && part !== undefined && part !== '')
            .join(' ');
          return { value, label: label || String(value) };
        });
      } catch {
        remoteOptions.value[item.key] = [];
      }
    }),
  );
};

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const emptyForm = (): Record<string, any> => {
  const output: Record<string, unknown> = {};
  for (const item of props.config.fields) {
    if (item.defaultValue !== undefined) output[item.key] = item.defaultValue;
    else if (item.type === 'boolean') output[item.key] = false;
    else if (item.multiple) output[item.key] = [];
    else output[item.key] = '';
  }
  return output;
};

const openCreate = async (): Promise<void> => {
  editingId.value = null;
  form.value = emptyForm();
  await loadRemote();
  dialogOpen.value = true;
};

const openEdit = async (row: Row): Promise<void> => {
  editingId.value = Number(row.id);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const next: Record<string, any> = {};
  for (const item of props.config.fields) {
    const value = getValue(row, item.key);
    next[item.key] = value ?? (item.multiple ? [] : '');
  }
  form.value = next;
  await loadRemote();
  dialogOpen.value = true;
};

const submit = async (): Promise<void> => {
  for (const item of formFields.value) {
    if (item.required) {
      const value = form.value[item.key];
      if (value === '' || value === null || value === undefined || (Array.isArray(value) && value.length === 0)) {
        ElMessage.warning(t('common.requiredField', { field: t(item.labelKey ?? `fields.${item.key}`) }));
        return;
      }
    }
  }

  const payload: Row = {};
  for (const item of formFields.value) {
    const value = form.value[item.key];
    if (value === '' || value === null || value === undefined) continue;
    payload[item.key] = item.type === 'number' ? Number(value) : value;
  }

  saving.value = true;
  try {
    if (editingId.value !== null) {
      await api.patch(`${props.config.endpoint}/${editingId.value}`, payload);
      ElMessage.success(t('common.saved'));
    } else {
      await api.post(props.config.endpoint, payload);
      ElMessage.success(t('common.created'));
    }
    dialogOpen.value = false;
    await load();
  } catch (error) {
    ElMessage.error(messageFor(error));
  } finally {
    saving.value = false;
  }
};

const remove = async (row: Row): Promise<void> => {
  try {
    await ElMessageBox.confirm(t('common.confirmDelete'), t('common.delete'), {
      confirmButtonText: t('common.delete'),
      cancelButtonText: t('common.cancel'),
      type: 'warning',
    });
  } catch {
    return;
  }
  try {
    await api.delete(`${props.config.endpoint}/${row.id}`);
    ElMessage.success(t('common.deleted'));
    await load();
  } catch (error) {
    ElMessage.error(messageFor(error));
  }
};

const onSearch = (): void => {
  page.value = 1;
  void load();
};

const onFilterChange = (): void => {
  page.value = 1;
  void load();
};

const onPageChange = (value: number): void => {
  page.value = value;
  void load();
};

const onSizeChange = (value: number): void => {
  limit.value = value;
  page.value = 1;
  void load();
};

onMounted(() => {
  void loadRemote();
  void load();
});
</script>

<template>
  <div class="module">
    <header class="module__header">
      <div>
        <h2 class="module__title">{{ t(config.titleKey) }}</h2>
        <p class="module__description">{{ t(config.descriptionKey) }}</p>
      </div>
      <div class="module__actions">
        <el-button :icon="Refresh" :loading="loading" @click="load">{{ t('common.refresh') }}</el-button>
        <el-button v-if="canCreate" type="primary" :icon="Plus" @click="openCreate">
          {{ t('common.create') }}
        </el-button>
      </div>
    </header>

    <section class="toolbar">
      <el-input
        v-if="config.searchable"
        v-model="search"
        class="toolbar__search"
        :placeholder="t(config.searchPlaceholderKey ?? 'common.search')"
        clearable
        @keyup.enter="onSearch"
        @clear="onSearch"
      >
        <template #prefix>
          <el-icon><Search /></el-icon>
        </template>
      </el-input>
      <el-button v-if="config.searchable" @click="onSearch">{{ t('common.search') }}</el-button>

      <el-select
        v-for="filter in config.filters ?? []"
        :key="filter.key"
        v-model="filterValues[filter.key]"
        class="toolbar__filter"
        clearable
        :placeholder="t(filter.labelKey ?? `fields.${filter.key}`)"
        @change="onFilterChange"
      >
        <el-option
          v-for="option in filter.options ?? []"
          :key="String(option.value)"
          :value="option.value"
          :label="option.valueKey ? t(option.valueKey) : option.label"
        />
      </el-select>
    </section>

    <el-alert v-if="loadError" type="error" :title="loadError" show-icon :closable="false">
      <el-button size="small" @click="load">{{ t('common.retry') }}</el-button>
    </el-alert>

    <el-table v-loading="loading" :data="rows" stripe class="table" row-key="id">
      <el-table-column
        v-for="column in config.columns"
        :key="column.key"
        :label="t(column.labelKey ?? `fields.${column.key}`)"
        :min-width="column.width ?? 140"
        show-overflow-tooltip
      >
        <template #default="{ row }">
          <StatusChip
            v-if="column.format === 'status'"
            :status="tone(getValue(row, column.key))"
            :label="display(row, column)"
          />
          <span v-else>{{ display(row, column) }}</span>
        </template>
      </el-table-column>

      <el-table-column v-if="hasActions" :label="t('common.actions')" width="150" fixed="right">
        <template #default="{ row }">
          <el-button v-if="canEdit" link type="primary" @click="openEdit(row)">
            {{ t('common.edit') }}
          </el-button>
          <el-button v-if="canDelete" link type="danger" @click="remove(row)">
            {{ t('common.delete') }}
          </el-button>
        </template>
      </el-table-column>

      <template #empty>
        <div class="empty">
          <p>{{ t('common.noResults') }}</p>
          <el-button v-if="canCreate" type="primary" plain @click="openCreate">
            {{ t('common.createFirst') }}
          </el-button>
        </div>
      </template>
    </el-table>

    <div v-if="total > 0" class="pagination">
      <el-pagination
        :current-page="page"
        :page-size="limit"
        :total="total"
        :page-sizes="[10, 20, 50, 100]"
        layout="total, sizes, prev, pager, next"
        background
        @current-change="onPageChange"
        @size-change="onSizeChange"
      />
    </div>

    <el-dialog
      v-model="dialogOpen"
      :title="editingId === null ? t('common.create') : t('common.edit')"
      width="620px"
      destroy-on-close
    >
      <el-form label-position="top" @submit.prevent="submit">
        <el-form-item
          v-for="item in formFields"
          :key="item.key"
          :label="t(item.labelKey ?? `fields.${item.key}`)"
          :required="item.required"
        >
          <el-select
            v-if="item.type === 'remote'"
            v-model="form[item.key]"
            :multiple="item.multiple"
            filterable
            clearable
            :placeholder="t(item.labelKey ?? `fields.${item.key}`)"
            class="field"
          >
            <el-option
              v-for="option in remoteOptions[item.key] ?? []"
              :key="option.value"
              :value="option.value"
              :label="option.label"
            />
          </el-select>

          <el-select
            v-else-if="item.type === 'select'"
            v-model="form[item.key]"
            clearable
            class="field"
            :placeholder="t(item.labelKey ?? `fields.${item.key}`)"
          >
            <el-option
              v-for="option in item.options ?? []"
              :key="String(option.value)"
              :value="option.value"
              :label="option.valueKey ? t(option.valueKey) : option.label"
            />
          </el-select>

          <el-select
            v-else-if="item.type === 'tags'"
            v-model="form[item.key]"
            multiple
            filterable
            allow-create
            default-first-option
            class="field"
            :placeholder="t('common.pressEnter')"
          >
            <el-option
              v-for="event in ['goal.created', 'goal.completed', 'review.completed', 'feedback.created', 'timeoff.requested']"
              :key="event"
              :value="event"
              :label="event"
            />
          </el-select>

          <el-input
            v-else-if="item.type === 'textarea'"
            v-model="form[item.key]"
            type="textarea"
            :rows="4"
            :placeholder="t(item.labelKey ?? `fields.${item.key}`)"
          />

          <el-input
            v-else-if="item.type === 'password'"
            v-model="form[item.key]"
            type="password"
            show-password
            autocomplete="new-password"
            :placeholder="t('fields.passwordHint')"
          />

          <el-input-number
            v-else-if="item.type === 'number'"
            v-model="form[item.key]"
            :min="item.min"
            :max="item.max"
            :step="item.step ?? 1"
            class="field"
          />

          <el-switch v-else-if="item.type === 'boolean'" v-model="form[item.key]" />

          <el-date-picker
            v-else-if="item.type === 'date'"
            v-model="form[item.key]"
            type="date"
            value-format="YYYY-MM-DD"
            class="field"
          />

          <el-date-picker
            v-else-if="item.type === 'datetime'"
            v-model="form[item.key]"
            type="datetime"
            value-format="YYYY-MM-DDTHH:mm:ss[Z]"
            class="field"
          />

          <el-input
            v-else
            v-model="form[item.key]"
            :placeholder="t(item.labelKey ?? `fields.${item.key}`)"
          />
        </el-form-item>
      </el-form>

      <template #footer>
        <el-button @click="dialogOpen = false">{{ t('common.cancel') }}</el-button>
        <el-button type="primary" :loading="saving" @click="submit">{{ t('common.save') }}</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<style scoped lang="scss">
.module {
  display: flex;
  flex-direction: column;
  gap: 1rem;
}

.module__header {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-start;
  justify-content: space-between;
  gap: 1rem;
}

.module__title {
  margin: 0 0 0.25rem;
  font-size: 1.5rem;
  letter-spacing: -0.02em;
}

.module__description {
  margin: 0;
  max-width: 70ch;
  color: var(--pms-color-text-muted);
  font-size: 0.9rem;
}

.module__actions {
  display: flex;
  gap: 0.5rem;
}

.toolbar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.6rem;
  padding: 0.85rem;
  border: 1px solid var(--pms-color-border);
  border-radius: var(--pms-radius);
  background: var(--pms-color-surface);
}

.toolbar__search {
  width: min(320px, 100%);
}

.toolbar__filter {
  width: 190px;
}

.table {
  width: 100%;
  border: 1px solid var(--pms-color-border);
  border-radius: var(--pms-radius);
  overflow: hidden;
}

.pagination {
  display: flex;
  justify-content: flex-end;
}

.empty {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 0.75rem;
  padding: 1.5rem 0;
  color: var(--pms-color-text-muted);
}

.field {
  width: 100%;
}

@media (max-width: 640px) {
  .module__actions {
    width: 100%;
  }

  .toolbar__search,
  .toolbar__filter {
    width: 100%;
  }
}
</style>
