import crypto from 'crypto';
import { DataTypes, QueryTypes, Sequelize, type QueryInterface } from 'sequelize';
import { sequelize as defaultSequelize } from '../config/database';
import { log } from '../config/logger';

/** Table that records which migrations have already been applied. */
export const META_TABLE = 'sequelize_meta';

/** MySQL advisory lock so several API replicas cannot migrate concurrently. */
const MIGRATION_LOCK = 'pms:schema-migrations';
const LOCK_TIMEOUT_SECONDS = 60;

export interface MigrationContext {
  sequelize: Sequelize;
  queryInterface: QueryInterface;
}

export interface Migration {
  /** Stable, sortable identifier (for example `001-baseline`). */
  name: string;
  /** Apply the migration. Must be safe to re-run after a partial failure. */
  up: (context: MigrationContext) => Promise<void>;
}

export interface RunMigrationsOptions {
  migrations: Migration[];
  /** Sequelize instance to migrate. Defaults to the shared connection. */
  sequelize?: Sequelize;
  /** Acquire a MySQL advisory lock (disable for SQLite or single-node tests). */
  lock?: boolean;
}

export interface MigrationStatus {
  name: string;
  applied: boolean;
  appliedAt: Date | null;
}

/** Deterministic index name that always fits MySQL's 64-character limit. */
export const buildIndexName = (tableName: string, fields: string[], unique: boolean): string => {
  const suffix = unique ? '_unique' : '';
  const base = `${tableName}_${fields.join('_')}${suffix}`;
  if (base.length <= 60) return base;
  const digest = crypto.createHash('sha1').update(base).digest('hex').slice(0, 8);
  return `${tableName.slice(0, 40)}_${digest}${suffix}`;
};

async function ensureMetaTable(queryInterface: QueryInterface): Promise<void> {
  if (await queryInterface.tableExists(META_TABLE)) return;
  await queryInterface.createTable(META_TABLE, {
    name: { type: DataTypes.STRING(255), allowNull: false, primaryKey: true },
    applied_at: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW },
  });
}

async function acquireLock(db: Sequelize): Promise<void> {
  const [row] = await db.query<{ acquired: number | null }>('SELECT GET_LOCK(?, ?) AS acquired', {
    replacements: [MIGRATION_LOCK, LOCK_TIMEOUT_SECONDS],
    type: QueryTypes.SELECT,
  });
  if (!row || Number(row.acquired) !== 1) {
    throw new Error('Could not acquire the database migration lock; another instance is migrating.');
  }
}

async function releaseLock(db: Sequelize): Promise<void> {
  try {
    await db.query('SELECT RELEASE_LOCK(?)', {
      replacements: [MIGRATION_LOCK],
      type: QueryTypes.SELECT,
    });
  } catch (err) {
    log.warn('[migrate] failed to release migration lock', { error: (err as Error).message });
  }
}

/** Names of migrations recorded in the meta table (empty when it does not exist yet). */
export async function appliedMigrationNames(db: Sequelize = defaultSequelize): Promise<string[]> {
  const queryInterface = db.getQueryInterface();
  if (!(await queryInterface.tableExists(META_TABLE))) return [];
  const rows = await db.query<{ name: string }>(`SELECT name FROM \`${META_TABLE}\` ORDER BY name`, {
    type: QueryTypes.SELECT,
  });
  return rows.map((row) => row.name);
}

/** Status of every known migration, used by `db:migrate:status` and health checks. */
export async function listMigrationStatus(
  migrations: Migration[],
  db: Sequelize = defaultSequelize,
): Promise<MigrationStatus[]> {
  const queryInterface = db.getQueryInterface();
  const applied = new Map<string, Date>();
  if (await queryInterface.tableExists(META_TABLE)) {
    const rows = await db.query<{ name: string; applied_at: Date }>(
      `SELECT name, applied_at FROM \`${META_TABLE}\``,
      { type: QueryTypes.SELECT },
    );
    for (const row of rows) applied.set(row.name, new Date(row.applied_at));
  }
  return migrations.map((migration) => ({
    name: migration.name,
    applied: applied.has(migration.name),
    appliedAt: applied.get(migration.name) ?? null,
  }));
}

/**
 * Apply every pending migration in order and record it in `sequelize_meta`.
 * Returns the names that were applied by this call.
 */
export async function runMigrations(options: RunMigrationsOptions): Promise<string[]> {
  const db = options.sequelize ?? defaultSequelize;
  const useLock = options.lock ?? db.getDialect() === 'mysql';
  const queryInterface = db.getQueryInterface();

  if (useLock) await acquireLock(db);
  try {
    await ensureMetaTable(queryInterface);
    const applied = new Set(await appliedMigrationNames(db));
    const appliedNow: string[] = [];

    for (const migration of options.migrations) {
      if (applied.has(migration.name)) {
        log.debug(`[migrate] ${migration.name} already applied`);
        continue;
      }
      log.info(`[migrate] applying ${migration.name}`);
      const startedAt = Date.now();
      await migration.up({ sequelize: db, queryInterface });
      await queryInterface.bulkInsert(META_TABLE, [
        { name: migration.name, applied_at: new Date() },
      ]);
      appliedNow.push(migration.name);
      log.info(`[migrate] applied ${migration.name} in ${Date.now() - startedAt}ms`);
    }

    if (appliedNow.length === 0) log.info('[migrate] database is up to date');
    return appliedNow;
  } finally {
    if (useLock) await releaseLock(db);
  }
}

export default runMigrations;
