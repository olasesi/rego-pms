/**
 * Declarative module registry. Each capability has exactly one canonical page,
 * endpoint and permission set so the UI can never grow duplicate features.
 */

export type FieldType =
  | 'text'
  | 'textarea'
  | 'number'
  | 'date'
  | 'datetime'
  | 'select'
  | 'boolean'
  | 'remote'
  | 'tags'
  | 'password';

export interface SelectOption {
  value: string | number | boolean;
  /** i18n key under `values.` used for the label. */
  valueKey?: string;
  label?: string;
}

export interface RemoteSource {
  url: string;
  valueKey?: string;
  labelKeys?: string[];
  params?: Record<string, unknown>;
}

export interface FieldConfig {
  key: string;
  labelKey?: string;
  type?: FieldType;
  required?: boolean;
  options?: SelectOption[];
  remote?: RemoteSource;
  multiple?: boolean;
  min?: number;
  max?: number;
  step?: number;
  placeholderKey?: string;
  /** Hide from the table but keep in the form. */
  hideInTable?: boolean;
  /** Hide from the form but keep in the table. */
  hideInForm?: boolean;
  /** Editable only while creating. */
  createOnly?: boolean;
  readonly?: boolean;
  width?: number;
  format?: 'date' | 'datetime' | 'boolean' | 'currency' | 'percent' | 'user' | 'status' | 'number' | 'tags';
  defaultValue?: unknown;
}

export interface ModuleConfig {
  key: string;
  endpoint: string;
  titleKey: string;
  descriptionKey: string;
  readPermission: string;
  writePermission?: string;
  createPermission?: string;
  updatePermission?: string;
  deletePermission?: string;
  searchable?: boolean;
  searchPlaceholderKey?: string;
  fields: FieldConfig[];
  columns: FieldConfig[];
  filters?: FieldConfig[];
  create?: boolean;
  update?: boolean;
  remove?: boolean;
  defaultSortBy?: string;
  pageSize?: number;
}

const values = (...items: string[]): SelectOption[] =>
  items.map((value) => ({ value, valueKey: `values.${value}` }));

type FieldOverrides = Partial<Omit<FieldConfig, 'key'>>;

const field = (key: string, overrides: FieldOverrides = {}): FieldConfig => ({
  key,
  labelKey: `fields.${key}`,
  type: 'text',
  ...overrides,
});

const statusField = (items: string[], overrides: FieldOverrides = {}): FieldConfig =>
  field('status', { type: 'select', options: values(...items), format: 'status', ...overrides });

const dateField = (key: string, overrides: FieldOverrides = {}): FieldConfig =>
  field(key, { type: 'date', format: 'date', ...overrides });

const remoteUser = (key: string, overrides: FieldOverrides = {}): FieldConfig =>
  field(key, {
    type: 'remote',
    format: 'user',
    remote: { url: '/users', valueKey: 'id', labelKeys: ['firstName', 'lastName'] },
    ...overrides,
  });

export const goalsConfig: ModuleConfig = {
  key: 'goals',
  endpoint: '/goals',
  titleKey: 'modules.goals',
  descriptionKey: 'moduleDescriptions.goals',
  readPermission: 'goals:read',
  writePermission: 'goals:create',
  searchable: true,
  defaultSortBy: 'createdAt',
  fields: [
    field('title', { required: true }),
    field('description', { type: 'textarea' }),
    field('alignmentType', {
      type: 'select',
      options: values('company', 'department', 'team', 'personal'),
      defaultValue: 'personal',
    }),
    statusField(['draft', 'active', 'paused', 'completed', 'archived'], { defaultValue: 'active' }),
    field('priority', {
      type: 'select',
      options: values('low', 'medium', 'high', 'critical'),
      defaultValue: 'medium',
    }),
    dateField('startDate'),
    dateField('endDate'),
    remoteUser('ownerId', { hideInTable: true }),
    field('parentId', {
      type: 'remote',
      hideInTable: true,
      remote: { url: '/goals', valueKey: 'id', labelKeys: ['title'] },
    }),
  ],
  columns: [
    field('title'),
    field('alignmentType', { format: 'status' }),
    field('priority', { format: 'status' }),
    field('progress', { format: 'percent', width: 120 }),
    field('status', { format: 'status' }),
    field('owner', { format: 'user' }),
    dateField('endDate'),
  ],
  filters: [
    {
      key: 'status',
      labelKey: 'fields.status',
      type: 'select',
      options: values('draft', 'active', 'paused', 'completed', 'archived'),
    },
    {
      key: 'alignmentType',
      labelKey: 'fields.alignmentType',
      type: 'select',
      options: values('company', 'department', 'team', 'personal'),
    },
  ],
};

export const reviewsConfig: ModuleConfig = {
  key: 'reviews',
  endpoint: '/reviews',
  titleKey: 'modules.reviews',
  descriptionKey: 'moduleDescriptions.reviews',
  readPermission: 'reviews:read',
  writePermission: 'reviews:manage',
  createPermission: 'reviews:manage',
  deletePermission: 'reviews:manage',
  searchable: false,
  update: false,
  defaultSortBy: 'createdAt',
  fields: [
    field('cycleId', {
      labelKey: 'fields.cycle',
      type: 'remote',
      required: true,
      remote: { url: '/review-cycles', valueKey: 'id', labelKeys: ['name'] },
    }),
    field('userIds', {
      labelKey: 'fields.employees',
      type: 'remote',
      required: true,
      multiple: true,
      hideInTable: true,
      remote: { url: '/users', valueKey: 'id', labelKeys: ['firstName', 'lastName'] },
    }),
  ],
  columns: [
    field('reviewee', { labelKey: 'fields.employee', format: 'user' }),
    field('cycle', { labelKey: 'fields.cycle', format: 'user' }),
    field('status', { format: 'status' }),
    field('overallRating', { labelKey: 'fields.rating', format: 'number' }),
    dateField('createdAt', { labelKey: 'fields.createdAt', type: 'datetime', format: 'datetime' }),
  ],
  filters: [
    {
      key: 'status',
      labelKey: 'fields.status',
      type: 'select',
      options: values(
        'draft',
        'in_progress',
        'self_completed',
        'peer_reviewed',
        'manager_reviewed',
        'approved',
        'signed_off',
        'needs_improvement',
      ),
    },
  ],
};

export const feedbackConfig: ModuleConfig = {
  key: 'feedback',
  endpoint: '/feedback',
  titleKey: 'modules.feedback',
  descriptionKey: 'moduleDescriptions.feedback',
  readPermission: 'feedback:read',
  writePermission: 'feedback:create',
  searchable: false,
  update: false,
  remove: false,
  defaultSortBy: 'createdAt',
  fields: [
    remoteUser('receiverId', { labelKey: 'fields.receiver', required: true, hideInTable: true }),
    field('type', {
      type: 'select',
      options: values('praise', 'constructive', 'request', 'thanks'),
      defaultValue: 'praise',
      format: 'status',
    }),
    field('title'),
    field('message', { type: 'textarea', required: true }),
    field('visibility', {
      type: 'select',
      options: values('public', 'private'),
      defaultValue: 'public',
    }),
    field('recognizePoints', { type: 'number', hideInTable: true, min: 0 }),
  ],
  columns: [
    field('sender', { format: 'user' }),
    field('receiver', { format: 'user' }),
    field('type', { format: 'status' }),
    field('message'),
    field('visibility', { format: 'status' }),
    dateField('createdAt', { type: 'datetime', format: 'datetime' }),
  ],
};

export const oneOnOnesConfig: ModuleConfig = {
  key: 'oneOnOnes',
  endpoint: '/one-on-ones',
  titleKey: 'modules.oneOnOnes',
  descriptionKey: 'moduleDescriptions.oneOnOnes',
  readPermission: 'one_on_ones:read',
  writePermission: 'one_on_ones:manage',
  searchable: true,
  defaultSortBy: 'updatedAt',
  fields: [
    remoteUser('managerId', { labelKey: 'fields.manager', required: true }),
    remoteUser('employeeId', { labelKey: 'fields.employee', required: true }),
    field('title'),
    field('cadence', {
      type: 'select',
      options: values('weekly', 'biweekly', 'monthly', 'custom'),
      defaultValue: 'biweekly',
      format: 'status',
    }),
    field('nextMeetingAt', { type: 'datetime', format: 'datetime' }),
    statusField(['active', 'paused', 'ended'], { defaultValue: 'active' }),
  ],
  columns: [
    field('manager', { format: 'user' }),
    field('employee', { format: 'user' }),
    field('title'),
    field('cadence', { format: 'status' }),
    field('nextMeetingAt', { type: 'datetime', format: 'datetime' }),
    field('status', { format: 'status' }),
  ],
  filters: [
    {
      key: 'status',
      labelKey: 'fields.status',
      type: 'select',
      options: values('active', 'paused', 'ended'),
    },
  ],
};

export const surveysConfig: ModuleConfig = {
  key: 'surveys',
  endpoint: '/surveys',
  titleKey: 'modules.surveys',
  descriptionKey: 'moduleDescriptions.surveys',
  readPermission: 'surveys:read',
  writePermission: 'surveys:manage',
  searchable: true,
  defaultSortBy: 'createdAt',
  fields: [
    field('title', { required: true }),
    field('description', { type: 'textarea' }),
    field('type', {
      type: 'select',
      options: values('engagement', 'enps', 'pulse', 'custom'),
      defaultValue: 'engagement',
      format: 'status',
    }),
    field('isAnonymous', { type: 'boolean', format: 'boolean', defaultValue: false }),
    dateField('startDate'),
    dateField('endDate'),
    statusField(['draft', 'active', 'closed', 'archived'], { defaultValue: 'draft' }),
  ],
  columns: [
    field('title'),
    field('type', { format: 'status' }),
    field('status', { format: 'status' }),
    field('isAnonymous', { type: 'boolean', format: 'boolean' }),
    dateField('startDate'),
    dateField('endDate'),
  ],
  filters: [
    {
      key: 'status',
      labelKey: 'fields.status',
      type: 'select',
      options: values('draft', 'active', 'closed', 'archived'),
    },
    {
      key: 'type',
      labelKey: 'fields.type',
      type: 'select',
      options: values('engagement', 'enps', 'pulse', 'custom'),
    },
  ],
};

export const leaveTypesConfig: ModuleConfig = {
  key: 'leaveTypes',
  endpoint: '/time-off/types',
  titleKey: 'modules.leaveTypes',
  descriptionKey: 'moduleDescriptions.leaveTypes',
  readPermission: 'time_off:read',
  writePermission: 'time_off:manage',
  searchable: true,
  defaultSortBy: 'name',
  fields: [
    field('name', { required: true }),
    field('code', { required: true }),
    field('description', { type: 'textarea' }),
    field('isPaid', { type: 'boolean', format: 'boolean', defaultValue: true }),
    field('accrual', {
      type: 'select',
      options: values('annual', 'monthly', 'none'),
      defaultValue: 'annual',
    }),
    field('defaultDays', { type: 'number', min: 0, max: 366 }),
    field('requiresApproval', { type: 'boolean', format: 'boolean', defaultValue: true }),
    statusField(['active', 'archived'], { defaultValue: 'active' }),
  ],
  columns: [
    field('name'),
    field('code'),
    field('isPaid', { type: 'boolean', format: 'boolean' }),
    field('accrual', { format: 'status' }),
    field('defaultDays', { type: 'number' }),
    field('requiresApproval', { type: 'boolean', format: 'boolean' }),
    field('status', { format: 'status' }),
  ],
};

export const holidaysConfig: ModuleConfig = {
  key: 'holidays',
  endpoint: '/time-off/holidays',
  titleKey: 'modules.holidays',
  descriptionKey: 'moduleDescriptions.holidays',
  readPermission: 'time_off:read',
  writePermission: 'time_off:manage',
  searchable: true,
  defaultSortBy: 'date',
  fields: [
    field('name', { required: true }),
    dateField('date', { required: true }),
    field('isRecurring', { type: 'boolean', format: 'boolean', defaultValue: false }),
    field('region'),
  ],
  columns: [
    field('name'),
    dateField('date'),
    field('isRecurring', { type: 'boolean', format: 'boolean' }),
    field('region'),
  ],
};

export const compensationConfig: ModuleConfig = {
  key: 'compensation',
  endpoint: '/compensation/bands',
  titleKey: 'modules.compensation',
  descriptionKey: 'moduleDescriptions.compensation',
  readPermission: 'compensation:read',
  writePermission: 'compensation:manage',
  searchable: true,
  defaultSortBy: 'name',
  fields: [
    field('name', { required: true }),
    field('level'),
    field('minSalary', { type: 'number', required: true, min: 0, format: 'number' }),
    field('midSalary', { type: 'number', required: true, min: 0, format: 'number' }),
    field('maxSalary', { type: 'number', required: true, min: 0, format: 'number' }),
    field('currency', { defaultValue: 'USD' }),
    field('country'),
  ],
  columns: [
    field('name'),
    field('level'),
    field('minSalary', { type: 'number', format: 'number' }),
    field('midSalary', { type: 'number', format: 'number' }),
    field('maxSalary', { type: 'number', format: 'number' }),
    field('currency'),
    field('country'),
  ],
};

export const onboardingConfig: ModuleConfig = {
  key: 'onboarding',
  endpoint: '/onboarding/templates',
  titleKey: 'modules.onboarding',
  descriptionKey: 'moduleDescriptions.onboarding',
  readPermission: 'onboarding:read',
  writePermission: 'onboarding:manage',
  searchable: true,
  defaultSortBy: 'createdAt',
  fields: [
    field('name', { required: true }),
    field('description', { type: 'textarea' }),
    field('type', {
      type: 'select',
      options: values('onboarding', 'offboarding'),
      defaultValue: 'onboarding',
      format: 'status',
    }),
    statusField(['active', 'archived'], { defaultValue: 'active' }),
  ],
  columns: [
    field('name'),
    field('type', { format: 'status' }),
    field('status', { format: 'status' }),
    dateField('createdAt', { type: 'datetime', format: 'datetime' }),
  ],
};

export const calibrationConfig: ModuleConfig = {
  key: 'calibration',
  endpoint: '/calibration',
  titleKey: 'modules.calibration',
  descriptionKey: 'moduleDescriptions.calibration',
  readPermission: 'calibration:read',
  writePermission: 'calibration:manage',
  searchable: true,
  defaultSortBy: 'createdAt',
  fields: [
    field('name', { required: true }),
    field('cycleId', {
      labelKey: 'fields.cycle',
      type: 'remote',
      remote: { url: '/review-cycles', valueKey: 'id', labelKeys: ['name'] },
    }),
    statusField(['draft', 'in_progress', 'completed'], { defaultValue: 'draft' }),
    field('scheduledAt', { type: 'datetime', format: 'datetime' }),
  ],
  columns: [
    field('name'),
    field('cycle', { labelKey: 'fields.cycle', format: 'user' }),
    field('status', { format: 'status' }),
    field('scheduledAt', { type: 'datetime', format: 'datetime' }),
  ],
};

export const documentsConfig: ModuleConfig = {
  key: 'documents',
  endpoint: '/documents/templates',
  titleKey: 'modules.documents',
  descriptionKey: 'moduleDescriptions.documents',
  readPermission: 'documents:read',
  writePermission: 'documents:manage',
  searchable: true,
  defaultSortBy: 'createdAt',
  fields: [
    field('name', { required: true }),
    field('category', { defaultValue: 'policy' }),
    field('description', { type: 'textarea' }),
    field('content', { type: 'textarea', required: true, hideInTable: true }),
    field('version', { type: 'number', min: 1, defaultValue: 1 }),
    field('requiresAcknowledgement', { type: 'boolean', format: 'boolean', defaultValue: true }),
    statusField(['active', 'archived'], { defaultValue: 'active' }),
  ],
  columns: [
    field('name'),
    field('category'),
    field('version', { type: 'number' }),
    field('requiresAcknowledgement', { type: 'boolean', format: 'boolean' }),
    field('status', { format: 'status' }),
    dateField('createdAt', { type: 'datetime', format: 'datetime' }),
  ],
};

export const integrationsConfig: ModuleConfig = {
  key: 'integrations',
  endpoint: '/integrations/webhooks',
  titleKey: 'modules.integrations',
  descriptionKey: 'moduleDescriptions.integrations',
  readPermission: 'integrations:read',
  writePermission: 'integrations:manage',
  searchable: true,
  defaultSortBy: 'createdAt',
  fields: [
    field('name', { required: true }),
    field('url', { required: true }),
    field('events', { type: 'tags', required: true, format: 'tags' }),
    field('description', { type: 'textarea' }),
    field('isActive', { type: 'boolean', format: 'boolean', defaultValue: true }),
  ],
  columns: [
    field('name'),
    field('url'),
    field('events', { format: 'tags' }),
    field('isActive', { type: 'boolean', format: 'boolean' }),
    dateField('createdAt', { type: 'datetime', format: 'datetime' }),
  ],
};

export const peopleConfig: ModuleConfig = {
  key: 'people',
  endpoint: '/users',
  titleKey: 'modules.people',
  descriptionKey: 'moduleDescriptions.people',
  readPermission: 'users:read',
  writePermission: 'users:update',
  createPermission: 'users:create',
  updatePermission: 'users:update',
  deletePermission: 'users:delete',
  searchable: true,
  defaultSortBy: 'firstName',
  fields: [
    field('firstName', { required: true }),
    field('lastName', { required: true }),
    field('email', { required: true, createOnly: true }),
    field('password', { type: 'password', createOnly: true, hideInTable: true }),
    field('title'),
    field('departmentId', {
      labelKey: 'fields.department',
      type: 'remote',
      hideInTable: true,
      remote: { url: '/departments', valueKey: 'id', labelKeys: ['name'] },
    }),
    field('managerId', {
      labelKey: 'fields.manager',
      type: 'remote',
      hideInTable: true,
      remote: { url: '/users', valueKey: 'id', labelKeys: ['firstName', 'lastName'] },
    }),
    field('employmentType', {
      type: 'select',
      options: values('full_time', 'part_time', 'contract', 'intern', 'other'),
      hideInTable: true,
    }),
    field('status', {
      type: 'select',
      options: values('active', 'invited', 'inactive', 'terminated'),
      format: 'status',
      defaultValue: 'active',
    }),
  ],
  columns: [
    field('firstName'),
    field('lastName'),
    field('email'),
    field('title'),
    field('department', { format: 'user' }),
    field('status', { format: 'status' }),
  ],
  filters: [
    {
      key: 'status',
      labelKey: 'fields.status',
      type: 'select',
      options: values('active', 'invited', 'inactive', 'terminated'),
    },
  ],
};

export const MODULES: Record<string, ModuleConfig> = {
  goals: goalsConfig,
  reviews: reviewsConfig,
  feedback: feedbackConfig,
  oneOnOnes: oneOnOnesConfig,
  surveys: surveysConfig,
  compensation: compensationConfig,
  onboarding: onboardingConfig,
  calibration: calibrationConfig,
  documents: documentsConfig,
  integrations: integrationsConfig,
  people: peopleConfig,
};

export interface NavItemConfig {
  key: string;
  to: string;
  permission?: string;
}

/** Canonical navigation order. The shell renders these links. */
export const NAV_ITEMS: NavItemConfig[] = [
  { key: 'home', to: '/' },
  { key: 'goals', to: '/goals', permission: 'goals:read' },
  { key: 'reviews', to: '/reviews', permission: 'reviews:read' },
  { key: 'feedback', to: '/feedback', permission: 'feedback:read' },
  { key: 'oneOnOnes', to: '/one-on-ones', permission: 'one_on_ones:read' },
  { key: 'surveys', to: '/surveys', permission: 'surveys:read' },
  { key: 'timeOff', to: '/time-off', permission: 'time_off:read' },
  { key: 'people', to: '/people', permission: 'users:read' },
  { key: 'compensation', to: '/compensation', permission: 'compensation:read' },
  { key: 'onboarding', to: '/onboarding', permission: 'onboarding:read' },
  { key: 'calibration', to: '/calibration', permission: 'calibration:read' },
  { key: 'documents', to: '/documents', permission: 'documents:read' },
  { key: 'insights', to: '/insights', permission: 'reports:read' },
  { key: 'integrations', to: '/integrations', permission: 'integrations:read' },
  { key: 'admin', to: '/admin', permission: 'admin:settings' },
];
