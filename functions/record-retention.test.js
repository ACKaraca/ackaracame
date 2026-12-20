import assert from 'node:assert/strict';
import test from 'node:test';
import { purgeExpiredRecords, RECORD_RETENTION_MS } from './record-retention.js';

const fakeDb = (collections) => {
  const deleted = [];
  return {
    deleted,
    collection: (name) => ({
      where: (field, op, cutoff) => {
        assert.equal(field, 'createdAt');
        assert.equal(op, '<');
        return {
          limit: (max) => ({
            get: async () => {
              const docs = (collections[name] || [])
                .filter((doc) => doc.createdAt < cutoff)
                .slice(0, max)
                .map((doc) => ({ ref: `${name}/${doc.id}` }));
              return { empty: docs.length === 0, size: docs.length, docs };
            }
          })
        };
      }
    }),
    batch: () => {
      const refs = [];
      return { delete: (ref) => refs.push(ref), commit: async () => deleted.push(...refs) };
    }
  };
};

test('only messages and audit records older than the retention period are deleted', async () => {
  const nowMs = 1_800_000_000_000;
  const db = fakeDb({
    inquiries: [
      { id: 'old', createdAt: nowMs - RECORD_RETENTION_MS - 1 },
      { id: 'recent', createdAt: nowMs - RECORD_RETENTION_MS + 1 }
    ],
    auditLogs: [{ id: 'recent', createdAt: nowMs - 1000 }],
    projects: [{ id: 'ancient', createdAt: 0 }]
  });
  const purged = await purgeExpiredRecords({ db, toTimestamp: (ms) => ms, nowMs });
  assert.deepEqual(purged, { inquiries: 1, auditLogs: 0 });
  assert.deepEqual(db.deleted, ['inquiries/old']);
});
