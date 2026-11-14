import type { Migration } from '../migrator';
import { baseline } from './001-baseline';
import { indexes } from './002-indexes';

/**
 * Ordered migration list. Append new migrations; never reorder or rename an
 * entry that has shipped, because `sequelize_meta` records names.
 */
export const migrations: Migration[] = [baseline, indexes];

export default migrations;
