import { config } from '../config/env';
import { connectDatabase, sequelize } from '../config/database';
import { log } from '../config/logger';
import { listMigrationStatus, runMigrations } from './migrator';
import { migrations } from './migrations';

/**
 * Standalone migration entry point.
 *
 *   node dist/database/migrate-cli.js            # apply pending migrations
 *   node dist/database/migrate-cli.js --status   # show applied/pending
 *
 * The API also runs pending migrations automatically at boot in production.
 */
export async function runMigrationCli(argv: string[] = process.argv.slice(2)): Promise<void> {
  const statusOnly = argv.includes('--status');
  await connectDatabase();
  try {
    if (statusOnly) {
      const status = await listMigrationStatus(migrations);
      for (const entry of status) {
        const when = entry.appliedAt ? entry.appliedAt.toISOString() : '-';
        // eslint-disable-next-line no-console
        console.log(`${entry.applied ? 'applied' : 'pending'}  ${entry.name.padEnd(24)} ${when}`);
      }
      return;
    }

    log.info(`Migrating database '${config.DB_NAME}'...`);
    const applied = await runMigrations({ migrations });
    log.info(
      applied.length > 0
        ? `Applied ${applied.length} migration(s): ${applied.join(', ')}`
        : 'No pending migrations.',
    );
  } finally {
    await sequelize.close().catch(() => undefined);
  }
}

if (require.main === module) {
  runMigrationCli().catch((err) => {
    // eslint-disable-next-line no-console
    console.error('Database migration failed:', err);
    process.exit(1);
  });
}

export default runMigrationCli;
