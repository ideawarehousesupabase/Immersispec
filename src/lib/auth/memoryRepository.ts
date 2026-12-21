import type { UserRecord, UserRepository } from './types';

/** In-memory repository used by unit tests. */
export function createMemoryUserRepository(): UserRepository {
  const rows = new Map<string, UserRecord>();
  let seq = 0;
  return {
    async findByEmail(emailLower) {
      return [...rows.values()].find((r) => r.emailLower === emailLower) ?? null;
    },
    async getById(id) {
      return rows.get(id) ?? null;
    },
    async create(data) {
      const record = { ...data, id: `mem-${++seq}` };
      rows.set(record.id, record);
      return record;
    },
    async update(id, patch) {
      const current = rows.get(id);
      if (current) rows.set(id, { ...current, ...patch });
    },
    async remove(id) {
      rows.delete(id);
    },
  };
}
