import { sequelize, connectDatabase } from './config/database';
import { initI18n } from './config/i18n';
import { seedDatabase } from './seed';
import { config } from './config/env';
import { log } from './config/logger';
import { runMigrations } from './database/migrator';
import { migrations } from './database/migrations';

export interface InitDatabaseOptions {
  /** Force (`true`) or skip (`false`) `sequelize.sync`. Defaults to non-production. */
  sync?: boolean;
  /** Use `sync({ alter })`; only honoured in development. */
  alter?: boolean;
  /** Force (`true`) or skip (`false`) migrations. Defaults to production. */
  migrate?: boolean;
}

/**
 * Prepare the database before the API starts listening.
 *
 * Production runs versioned migrations (with an advisory lock so replicas
 * cannot race); development and test keep the fast `sync` path. Seeding is
 * idempotent and always runs afterwards.
 */
export async function initDatabase(options: InitDatabaseOptions = {}): Promise<void> {
  await initI18n();
  await connectDatabase();

  const shouldMigrate = options.migrate ?? config.isProduction;
  if (shouldMigrate) {
    const applied = await runMigrations({ migrations });
    log.info(
      applied.length > 0
        ? `[db] applied ${applied.length} migration(s): ${applied.join(', ')}`
        : '[db] migrations up to date',
    );
  } else if (options.sync ?? true) {
    const alter = options.alter === true && config.isDevelopment;
    await sequelize.sync({ alter });
    log.info('[db] schema synchronized');
  }
  await seedDatabase();
}

export async function syncDatabase(): Promise<void> {
  await connectDatabase();
  await sequelize.sync({ alter: config.isDevelopment });
  log.info('[db] schema synchronized');
}

export default { initDatabase, syncDatabase };