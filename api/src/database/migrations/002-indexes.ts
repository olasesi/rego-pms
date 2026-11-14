import type { IndexesOptions, QueryInterface } from 'sequelize';
import { log } from '../../config/logger';
import { buildIndexName, type Migration } from '../migrator';

interface RawIndex {
  name?: string;
  unique?: boolean;
  fields?: unknown[];
}

interface ExistingIndex {
  name: string;
  unique: boolean;
  fields: string[];
}

const normaliseField = (field: unknown): string | null => {
  if (typeof field === 'string') return field;
  if (field && typeof field === 'object') {
    const candidate = field as { attribute?: unknown; name?: unknown };
    if (typeof candidate.attribute === 'string') return candidate.attribute;
    if (typeof candidate.name === 'string') return candidate.name;
  }
  return null;
};

const sameFields = (left: string[], right: string[]): boolean =>
  left.length === right.length && left.every((field, index) => field === right[index]);

async function existingIndexes(
  queryInterface: QueryInterface,
  tableName: string,
): Promise<ExistingIndex[]> {
  const raw = (await queryInterface.showIndex(tableName)) as unknown as RawIndex[];
  return raw
    .map((index) => ({
      name: index.name ?? '',
      unique: Boolean(index.unique),
      fields: (index.fields ?? []).map(normaliseField).filter((field): field is string => field != null),
    }))
    .filter((index) => index.fields.length > 0);
}

/**
 * Ensure every index declared on a model exists. Model `sync` normally creates
 * them, but this migration makes the guarantee explicit for databases that
 * predate a model index and repairs partially provisioned environments.
 */
export const indexes: Migration = {
  name: '002-indexes',
  up: async ({ sequelize, queryInterface }) => {
    let added = 0;
    for (const model of Object.values(sequelize.models)) {
      const table = model.getTableName();
      const tableName = typeof table === 'string' ? table : table.tableName;
      const declared = (model.options.indexes ?? []) as IndexesOptions[];
      if (declared.length === 0) continue;

      const current = await existingIndexes(queryInterface, tableName);
      for (const index of declared) {
        const fields = (index.fields ?? [])
          .map(normaliseField)
          .filter((field): field is string => field != null);
        if (fields.length === 0) continue;

        const unique = Boolean(index.unique);
        const alreadyPresent = current.some(
          (candidate) => candidate.unique === unique && sameFields(candidate.fields, fields),
        );
        if (alreadyPresent) continue;

        const name = index.name ?? buildIndexName(tableName, fields, unique);
        await queryInterface.addIndex(tableName, fields, { name, unique });
        current.push({ name, unique, fields });
        added += 1;
        log.info(`[migrate] added index ${name} on ${tableName}`);
      }
    }
    log.info(`[migrate] index check complete (${added} added)`);
  },
};

export default indexes;
