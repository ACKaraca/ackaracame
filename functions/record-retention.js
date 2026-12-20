// Contact messages and audit records are deleted one year after they were written.
// The privacy text in src/data/siteLegalPolicies.ts states the same period.
export const RECORD_RETENTION_MS = 365 * 24 * 60 * 60 * 1000;
const PURGE_BATCH = 400;

// One batch per collection per run: the nightly job drains any backlog over the following nights.
export const purgeExpiredRecords = async ({ db, toTimestamp, nowMs = Date.now() }) => {
  const cutoff = toTimestamp(nowMs - RECORD_RETENTION_MS);
  const purged = {};
  for (const name of ['inquiries', 'auditLogs']) {
    const expired = await db.collection(name).where('createdAt', '<', cutoff).limit(PURGE_BATCH).get();
    if (!expired.empty) {
      const batch = db.batch();
      expired.docs.forEach((doc) => batch.delete(doc.ref));
      await batch.commit();
    }
    purged[name] = expired.size;
  }
  return purged;
};
