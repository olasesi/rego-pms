import { runMigrationCli } from '../src/database/migrate-cli';

runMigrationCli().catch((err) => {
  console.error('Database migration failed:', err);
  process.exit(1);
});
