import '../../models';
import type { Migration } from '../migrator';

/**
 * Baseline schema. The models are the single source of truth, so the first
 * migration materialises them with a non-destructive `sync`. On an existing
 * database this is a no-op; on a fresh database it creates every table.
 */
export const baseline: Migration = {
  name: '001-baseline',
  up: async ({ sequelize }) => {
    await sequelize.sync({ alter: false });
  },
};

export default baseline;
