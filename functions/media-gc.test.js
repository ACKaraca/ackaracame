import assert from 'node:assert/strict';
import test from 'node:test';
import {
  DEFAULT_MEDIA_GC_CONCURRENCY,
  MEDIA_DELETE_LEASE_RENEW_MARGIN_MS,
  createSlugReferenceCache,
  isMediaGcAgeEligible,
  parsePromotedMediaPath,
  runOrphanedMediaGc,
  shouldDeletePromotedMedia
} from './media-gc.js';

const BUCKET_NAME = 'ackaracame-test.appspot.com';
const NOW_MS = Date.parse('2026-06-01T00:00:00.000Z');
const STAGING_RETENTION_MS = 48 * 60 * 60 * 1000;
const INACTIVE_RETENTION_MS = 30 * 24 * 60 * 60 * 1000;
const MEDIA_DELETE_LEASE_MS = 60 * 1000;
const OLD_TIME_CREATED = '2026-01-01T00:00:00.000Z';
const YOUNG_TIME_CREATED = '2026-05-31T23:00:00.000Z';

const makePublicUrl = (storagePath) => (
  `https://firebasestorage.googleapis.com/v0/b/${encodeURIComponent(BUCKET_NAME)}`
  + `/o/${encodeURIComponent(storagePath)}?alt=media`
);

const makePromotedMetadata = ({ entity, slug, fileName, timeCreated = OLD_TIME_CREATED, generation = '101' }) => ({
  timeCreated,
  generation,
  contentType: 'image/webp',
  size: '4096',
  metadata: {
    stagingPath: `admin-media/admin-1/${fileName}`,
    uploadedBy: 'admin-1',
    entity,
    slug,
    sourceGeneration: '55'
  }
});

const makeMockFile = ({
  name,
  listMetadata,
  fetchedMetadata,
  onGetMetadata,
  onDelete
}) => ({
  name,
  metadata: listMetadata,
  async getMetadata() {
    if (onGetMetadata) await onGetMetadata(name);
    return [fetchedMetadata ?? listMetadata ?? {}];
  },
  async delete(options) {
    if (onDelete) await onDelete(name, options);
  }
});

const makePaginatedBucket = (filesByPrefix, { onGetFiles } = {}) => ({
  async getFiles({ prefix, maxResults = 250, startOffset, pageToken }) {
    if (onGetFiles) await onGetFiles({ prefix, maxResults, startOffset, pageToken });
    const all = filesByPrefix[prefix] || [];
    let startIndex = 0;
    if (pageToken !== undefined) {
      startIndex = Number(pageToken);
    } else if (startOffset) {
      startIndex = all.findIndex((file) => file.name >= startOffset);
      if (startIndex < 0) startIndex = all.length;
    }
    const slice = all.slice(startIndex, startIndex + maxResults);
    const nextIndex = startIndex + slice.length;
    const nextQuery = nextIndex < all.length ? { pageToken: String(nextIndex) } : null;
    return [slice, nextQuery];
  }
});

const makeContentDoc = (storagePaths) => ({
  exists: true,
  data: () => ({
    status: 'published',
    media: storagePaths.map((storagePath) => ({
      assetState: 'ready',
      src: makePublicUrl(storagePath)
    }))
  })
});

const makeInactivePublicationDoc = () => ({
  exists: false,
  data: () => undefined
});

const makeActivePublicationDoc = ({ entity, slug, files }) => ({
  exists: true,
  data: () => ({
    active: true,
    complete: true,
    entity,
    slug,
    files
  })
});

test('promoted GC accepts only canonical project and journal paths', () => {
  assert.deepEqual(parsePromotedMediaPath('media/projects/atlas/cover.webp'), {
    entity: 'project', collection: 'projects', slug: 'atlas', fileName: 'cover.webp'
  });
  assert.deepEqual(parsePromotedMediaPath('media/journal/release-note/hero.png'), {
    entity: 'journal', collection: 'journal', slug: 'release-note', fileName: 'hero.png'
  });
  assert.equal(parsePromotedMediaPath('media/projects/atlas/nested/cover.webp'), null);
  assert.equal(parsePromotedMediaPath('media/site/main/cover.webp'), null);
});

test('GC eligibility is fail-closed for active, referenced, young, or malformed objects', () => {
  assert.equal(isMediaGcAgeEligible({
    timeCreated: '2026-01-01T00:00:00.000Z',
    nowMs: Date.parse('2026-02-15T00:00:00.000Z'),
    retentionMs: 30 * 24 * 60 * 60 * 1000
  }), true);
  const baseline = {
    ageEligible: true,
    metadataValid: true,
    deploymentMembership: 'inactive',
    referenceScanComplete: true,
    referenced: false
  };
  assert.equal(shouldDeletePromotedMedia(baseline), true);
  assert.equal(shouldDeletePromotedMedia({ ...baseline, deploymentMembership: 'active' }), false);
  assert.equal(shouldDeletePromotedMedia({ ...baseline, deploymentMembership: 'invalid' }), false);
  assert.equal(shouldDeletePromotedMedia({ ...baseline, referenced: true }), false);
  assert.equal(shouldDeletePromotedMedia({ ...baseline, referenceScanComplete: false }), false);
  assert.equal(shouldDeletePromotedMedia({ ...baseline, metadataValid: false }), false);
  assert.equal(shouldDeletePromotedMedia({ ...baseline, ageEligible: false }), false);
});

test('metadata reuse avoids file.getMetadata() when list metadata is populated and falls back when absent', async () => {
  const getMetadataCalls = [];
  const deleted = [];

  const stagingPopulated = makeMockFile({
    name: 'admin-media/admin-1/stale-populated.webp',
    listMetadata: { timeCreated: OLD_TIME_CREATED, generation: '11' },
    onGetMetadata: (name) => getMetadataCalls.push(name),
    onDelete: (name) => deleted.push(name)
  });
  const stagingMissing = makeMockFile({
    name: 'admin-media/admin-1/stale-missing.webp',
    listMetadata: {},
    fetchedMetadata: { timeCreated: OLD_TIME_CREATED, generation: '12' },
    onGetMetadata: (name) => getMetadataCalls.push(name),
    onDelete: (name) => deleted.push(name)
  });
  const promotedPopulated = makeMockFile({
    name: 'media/projects/atlas/orphan-populated.webp',
    listMetadata: makePromotedMetadata({
      entity: 'project',
      slug: 'atlas',
      fileName: 'orphan-populated.webp',
      generation: '21'
    }),
    onGetMetadata: (name) => getMetadataCalls.push(name),
    onDelete: (name) => deleted.push(name)
  });
  const promotedMissing = makeMockFile({
    name: 'media/projects/atlas/orphan-missing.webp',
    listMetadata: { timeCreated: OLD_TIME_CREATED, generation: '22' },
    fetchedMetadata: makePromotedMetadata({
      entity: 'project',
      slug: 'atlas',
      fileName: 'orphan-missing.webp',
      generation: '22'
    }),
    onGetMetadata: (name) => getMetadataCalls.push(name),
    onDelete: (name) => deleted.push(name)
  });
  const promotedYoungPartial = makeMockFile({
    name: 'media/projects/atlas/young-partial.webp',
    listMetadata: { timeCreated: YOUNG_TIME_CREATED },
    onGetMetadata: (name) => getMetadataCalls.push(name),
    onDelete: (name) => deleted.push(name)
  });

  const bucket = makePaginatedBucket({
    'admin-media/': [stagingPopulated, stagingMissing],
    'media/projects/': [promotedPopulated, promotedMissing, promotedYoungPartial],
    'media/journal/': []
  });

  const result = await runOrphanedMediaGc({
    bucket,
    bucketName: BUCKET_NAME,
    runId: 'run-metadata',
    now: () => NOW_MS,
    nowMs: NOW_MS,
    stagingRetentionMs: STAGING_RETENTION_MS,
    inactiveRetentionMs: INACTIVE_RETENTION_MS,
    mediaDeleteLeaseMs: MEDIA_DELETE_LEASE_MS,
    checkpointProgress: async () => undefined,
    readSlugDocuments: async () => ({
      contentSnapshot: { exists: false },
      publicationSnapshot: makeInactivePublicationDoc()
    }),
    claimMediaMutationLease: async () => ({ claimed: true, leaseRef: 'lease-ref', leaseExpiresAtMs: NOW_MS + MEDIA_DELETE_LEASE_MS }),
    renewMediaMutationLease: async () => NOW_MS + MEDIA_DELETE_LEASE_MS,
    releaseMediaMutationLease: async () => undefined,
    deleteGeneration: async ({ file, generation, beforeDelete }) => {
      if (beforeDelete) await beforeDelete();
      await file.delete({ ifGenerationMatch: String(generation) });
      return true;
    }
  });

  assert.deepEqual(getMetadataCalls.sort(), [
    'admin-media/admin-1/stale-missing.webp',
    'media/projects/atlas/orphan-missing.webp'
  ]);
  assert.deepEqual(deleted.sort(), [
    'admin-media/admin-1/stale-missing.webp',
    'admin-media/admin-1/stale-populated.webp',
    'media/projects/atlas/orphan-missing.webp',
    'media/projects/atlas/orphan-populated.webp'
  ]);
  assert.equal(result.stats.scanned, 5);
  assert.equal(result.stats.stagingDeleted, 2);
  assert.equal(result.stats.promotedDeleted, 2);
  assert.equal(result.stats.preserved, 1);
  assert.equal(result.stats.errors, 0);
});

test('regression: zero file.getMetadata() calls when populated and at most one pre-lease db.getAll() per slug', async () => {
  const preLeaseReadsBySlug = new Map();
  let getMetadataCalls = 0;

  const projectFiles = Array.from({ length: 6 }, (_, index) => {
    const fileName = `img-${index}.webp`;
    return makeMockFile({
      name: `media/projects/atlas/${fileName}`,
      listMetadata: makePromotedMetadata({
        entity: 'project',
        slug: 'atlas',
        fileName,
        generation: String(100 + index)
      }),
      onGetMetadata: () => {
        getMetadataCalls += 1;
      }
    });
  });

  const journalFiles = Array.from({ length: 4 }, (_, index) => {
    const fileName = `hero-${index}.webp`;
    return makeMockFile({
      name: `media/journal/release-note/${fileName}`,
      listMetadata: makePromotedMetadata({
        entity: 'journal',
        slug: 'release-note',
        fileName,
        generation: String(200 + index)
      }),
      onGetMetadata: () => {
        getMetadataCalls += 1;
      }
    });
  });

  const bucket = makePaginatedBucket({
    'admin-media/': [],
    'media/projects/': projectFiles,
    'media/journal/': journalFiles
  });

  const result = await runOrphanedMediaGc({
    bucket,
    bucketName: BUCKET_NAME,
    runId: 'run-cache-regression',
    nowMs: NOW_MS,
    stagingRetentionMs: STAGING_RETENTION_MS,
    inactiveRetentionMs: INACTIVE_RETENTION_MS,
    mediaDeleteLeaseMs: MEDIA_DELETE_LEASE_MS,
    checkpointProgress: async () => undefined,
    readSlugDocuments: async ({ entity, collection, slug }) => {
      const key = `${entity}--${slug}`;
      preLeaseReadsBySlug.set(key, (preLeaseReadsBySlug.get(key) || 0) + 1);
      const allPaths = (collection === 'projects' ? projectFiles : journalFiles).map((file) => file.name);
      return {
        contentSnapshot: makeContentDoc(allPaths),
        publicationSnapshot: makeInactivePublicationDoc()
      };
    },
    claimMediaMutationLease: async () => {
      throw new Error('No lease should be claimed when all media is referenced.');
    },
    renewMediaMutationLease: async () => {
      throw new Error('No lease should be renewed.');
    },
    releaseMediaMutationLease: async () => undefined,
    deleteGeneration: async () => {
      throw new Error('No referenced object should be deleted.');
    }
  });

  assert.equal(getMetadataCalls, 0);
  assert.equal(preLeaseReadsBySlug.get('project--atlas'), 1);
  assert.equal(preLeaseReadsBySlug.get('journal--release-note'), 1);
  assert.equal(result.stats.scanned, 10);
  assert.equal(result.stats.preserved, 10);
  assert.equal(result.stats.promotedDeleted, 0);
});

test('createSlugReferenceCache bounds in-memory entries to maxEntries', async () => {
  let reads = 0;
  const cache = createSlugReferenceCache({
    maxEntries: 2,
    readSlugReferences: async ({ slug }) => {
      reads += 1;
      return { slug };
    }
  });
  await cache.get({ entity: 'project', collection: 'projects', slug: 'a' });
  await cache.get({ entity: 'project', collection: 'projects', slug: 'b' });
  await cache.get({ entity: 'project', collection: 'projects', slug: 'a' });
  assert.equal(reads, 2);
  assert.equal(cache.size(), 2);

  await cache.get({ entity: 'project', collection: 'projects', slug: 'c' });
  assert.equal(reads, 3);
  assert.equal(cache.size(), 2);

  cache.clear();
  assert.equal(cache.size(), 0);
});

test('slug-grouped leases claim once per slug, skip immediate renewal, and renew only within 20s margin', async () => {
  let currentNowMs = NOW_MS;
  let activeLeaseCount = 0;
  let maxConcurrentLeases = 0;
  let claimCalls = 0;
  let renewCalls = 0;
  let releaseCalls = 0;
  const postLeaseReads = [];

  const makeOrphans = (slug, count) => Array.from({ length: count }, (_, idx) => {
    const fileName = `orphan-${idx}.webp`;
    return makeMockFile({
      name: `media/projects/${slug}/${fileName}`,
      listMetadata: makePromotedMetadata({
        entity: 'project',
        slug,
        fileName,
        generation: String(300 + idx)
      })
    });
  });

  const bucket = makePaginatedBucket({
    'admin-media/': [],
    'media/projects/': [...makeOrphans('alpha', 3), ...makeOrphans('beta', 3)],
    'media/journal/': []
  });

  let isPostLease = false;
  const result = await runOrphanedMediaGc({
    bucket,
    bucketName: BUCKET_NAME,
    runId: 'run-lease-grouping',
    now: () => currentNowMs,
    nowMs: NOW_MS,
    concurrency: 1,
    stagingRetentionMs: STAGING_RETENTION_MS,
    inactiveRetentionMs: INACTIVE_RETENTION_MS,
    mediaDeleteLeaseMs: MEDIA_DELETE_LEASE_MS,
    leaseRenewMarginMs: MEDIA_DELETE_LEASE_RENEW_MARGIN_MS,
    checkpointProgress: async () => undefined,
    readSlugDocuments: async ({ slug }) => {
      if (isPostLease) postLeaseReads.push(slug);
      return {
        contentSnapshot: { exists: false },
        publicationSnapshot: makeInactivePublicationDoc()
      };
    },
    claimMediaMutationLease: async () => {
      claimCalls += 1;
      activeLeaseCount += 1;
      maxConcurrentLeases = Math.max(maxConcurrentLeases, activeLeaseCount);
      isPostLease = true;
      return {
        claimed: true,
        leaseRef: 'lease-ref',
        leaseExpiresAtMs: currentNowMs + MEDIA_DELETE_LEASE_MS
      };
    },
    renewMediaMutationLease: async () => {
      renewCalls += 1;
      return currentNowMs + MEDIA_DELETE_LEASE_MS;
    },
    releaseMediaMutationLease: async () => {
      releaseCalls += 1;
      activeLeaseCount -= 1;
      isPostLease = false;
    },
    deleteGeneration: async ({ file, beforeDelete }) => {
      // Simulate slow deletion on beta's second orphan so remaining lease drops below 20s.
      if (file.name === 'media/projects/beta/orphan-1.webp') {
        currentNowMs += 45 * 1000;
      }
      if (beforeDelete) await beforeDelete();
      return true;
    }
  });

  assert.equal(claimCalls, 2);
  assert.equal(releaseCalls, 2);
  assert.equal(maxConcurrentLeases, 1);
  assert.deepEqual(postLeaseReads, ['alpha', 'beta']);
  // Zero renewals for alpha (remaining time 60s >= 20s) and exactly one for beta when remaining dropped to 15s.
  assert.equal(renewCalls, 1);
  assert.equal(result.stats.promotedDeleted, 6);
  assert.equal(result.stats.errors, 0);
});

test('lease-fencing preserves an object referenced between pre-lease screening and post-lease verification with no journal entry', async () => {
  const journalEntries = [];
  const deletedPaths = [];
  let adminSavedDocument = false;

  const fileA = makeMockFile({
    name: 'media/projects/atlas/newly-referenced.webp',
    listMetadata: makePromotedMetadata({
      entity: 'project',
      slug: 'atlas',
      fileName: 'newly-referenced.webp',
      generation: '401'
    }),
    onDelete: (name) => deletedPaths.push(name)
  });
  const fileB = makeMockFile({
    name: 'media/projects/atlas/still-orphan.webp',
    listMetadata: makePromotedMetadata({
      entity: 'project',
      slug: 'atlas',
      fileName: 'still-orphan.webp',
      generation: '402'
    }),
    onDelete: (name) => deletedPaths.push(name)
  });
  const fileContended = makeMockFile({
    name: 'media/projects/contended/orphan.webp',
    listMetadata: makePromotedMetadata({
      entity: 'project',
      slug: 'contended',
      fileName: 'orphan.webp',
      generation: '403'
    }),
    onDelete: (name) => deletedPaths.push(name)
  });

  const bucket = makePaginatedBucket({
    'admin-media/': [],
    'media/projects/': [fileA, fileB, fileContended],
    'media/journal/': []
  });

  let claimCount = 0;
  const result = await runOrphanedMediaGc({
    bucket,
    bucketName: BUCKET_NAME,
    runId: 'run-fencing',
    now: () => NOW_MS,
    nowMs: NOW_MS,
    stagingRetentionMs: STAGING_RETENTION_MS,
    inactiveRetentionMs: INACTIVE_RETENTION_MS,
    mediaDeleteLeaseMs: MEDIA_DELETE_LEASE_MS,
    checkpointProgress: async () => undefined,
    readSlugDocuments: async ({ slug }) => {
      if (slug === 'atlas' && adminSavedDocument) {
        return {
          contentSnapshot: makeContentDoc(['media/projects/atlas/newly-referenced.webp']),
          publicationSnapshot: makeInactivePublicationDoc()
        };
      }
      return {
        contentSnapshot: { exists: false },
        publicationSnapshot: makeInactivePublicationDoc()
      };
    },
    claimMediaMutationLease: async () => {
      claimCount += 1;
      if (claimCount === 1) {
        // Admin edit lands before the lease is acquired for atlas.
        adminSavedDocument = true;
        return { claimed: true, leaseRef: 'lease-ref', leaseExpiresAtMs: NOW_MS + MEDIA_DELETE_LEASE_MS };
      }
      // Second slug group encounters an active lease held by another process.
      return { claimed: false, leaseRef: 'lease-ref', leaseExpiresAtMs: null };
    },
    renewMediaMutationLease: async () => NOW_MS + MEDIA_DELETE_LEASE_MS,
    releaseMediaMutationLease: async () => undefined,
    deleteGeneration: async ({ file, generation, beforeDelete }) => {
      journalEntries.push(file.name);
      if (beforeDelete) await beforeDelete();
      await file.delete({ ifGenerationMatch: String(generation) });
      return true;
    }
  });

  assert.deepEqual(journalEntries, ['media/projects/atlas/still-orphan.webp']);
  assert.deepEqual(deletedPaths, ['media/projects/atlas/still-orphan.webp']);
  assert.equal(result.stats.promotedDeleted, 1);
  assert.equal(result.stats.preserved, 2);
  assert.equal(result.stats.errors, 0);
});

test('bounded parallel execution respects concurrency limit and preserves journal -> delete -> complete order', async () => {
  let inFlight = 0;
  let maxObservedConcurrency = 0;
  const perObjectEvents = new Map();

  const stagingFiles = Array.from({ length: 16 }, (_, idx) => makeMockFile({
    name: `admin-media/admin-1/stale-${String(idx).padStart(2, '0')}.webp`,
    listMetadata: { timeCreated: OLD_TIME_CREATED, generation: String(500 + idx) },
    onDelete: async (name, options) => {
      assert.equal(options.ifGenerationMatch, String(500 + idx));
      perObjectEvents.get(name).push('storage:delete');
    }
  }));
  const promotedFiles = Array.from({ length: 16 }, (_, idx) => {
    const fileName = `orphan-${String(idx).padStart(2, '0')}.webp`;
    return makeMockFile({
      name: `media/projects/atlas/${fileName}`,
      listMetadata: makePromotedMetadata({
        entity: 'project',
        slug: 'atlas',
        fileName,
        generation: String(600 + idx)
      }),
      onDelete: async (name, options) => {
        assert.equal(options.ifGenerationMatch, String(600 + idx));
        perObjectEvents.get(name).push('storage:delete');
      }
    });
  });

  const bucket = makePaginatedBucket({
    'admin-media/': stagingFiles,
    'media/projects/': promotedFiles,
    'media/journal/': []
  });

  const result = await runOrphanedMediaGc({
    bucket,
    bucketName: BUCKET_NAME,
    runId: 'run-parallel',
    now: () => NOW_MS,
    nowMs: NOW_MS,
    concurrency: DEFAULT_MEDIA_GC_CONCURRENCY,
    stagingRetentionMs: STAGING_RETENTION_MS,
    inactiveRetentionMs: INACTIVE_RETENTION_MS,
    mediaDeleteLeaseMs: MEDIA_DELETE_LEASE_MS,
    checkpointProgress: async () => undefined,
    readSlugDocuments: async () => ({
      contentSnapshot: { exists: false },
      publicationSnapshot: makeInactivePublicationDoc()
    }),
    claimMediaMutationLease: async () => ({
      claimed: true,
      leaseRef: 'lease-ref',
      leaseExpiresAtMs: NOW_MS + MEDIA_DELETE_LEASE_MS
    }),
    renewMediaMutationLease: async () => NOW_MS + MEDIA_DELETE_LEASE_MS,
    releaseMediaMutationLease: async () => undefined,
    deleteGeneration: async ({ file, generation, beforeDelete }) => {
      inFlight += 1;
      maxObservedConcurrency = Math.max(maxObservedConcurrency, inFlight);
      perObjectEvents.set(file.name, ['journal:begin']);
      try {
        await new Promise((resolve) => setTimeout(resolve, 2));
        if (beforeDelete) await beforeDelete();
        await file.delete({ ifGenerationMatch: String(generation) });
        perObjectEvents.get(file.name).push('journal:complete');
        return true;
      } finally {
        inFlight -= 1;
      }
    }
  });

  assert.ok(maxObservedConcurrency > 1, 'Expected parallel execution across workers');
  assert.ok(
    maxObservedConcurrency <= DEFAULT_MEDIA_GC_CONCURRENCY,
    `Expected concurrency <= ${DEFAULT_MEDIA_GC_CONCURRENCY}, got ${maxObservedConcurrency}`
  );
  assert.equal(result.stats.stagingDeleted, 16);
  assert.equal(result.stats.promotedDeleted, 16);
  for (const events of perObjectEvents.values()) {
    assert.deepEqual(events, ['journal:begin', 'storage:delete', 'journal:complete']);
  }
});

test('crash-recovery advances nextCursors only after contiguous page completion and never skips objects on resume', async () => {
  const projectFiles = Array.from({ length: 10 }, (_, idx) => {
    const fileName = `img-${String(idx).padStart(2, '0')}.webp`;
    return makeMockFile({
      name: `media/projects/atlas/${fileName}`,
      listMetadata: makePromotedMetadata({
        entity: 'project',
        slug: 'atlas',
        fileName,
        generation: String(700 + idx)
      })
    });
  });

  const checkpoints = [];
  const nextCursorsRun1 = { staging: null, projects: null, journal: null };
  let pageFetches = 0;

  const bucketRun1 = makePaginatedBucket(
    {
      'admin-media/': [],
      'media/projects/': projectFiles,
      'media/journal/': []
    },
    {
      onGetFiles: ({ prefix }) => {
        if (prefix === 'media/projects/') {
          pageFetches += 1;
          // Simulate a crash when fetching the 2nd page (after page 1 completed and checkpointed).
          if (pageFetches === 2) {
            throw new Error('Simulated crash on page 2');
          }
        }
      }
    }
  );

  const deletedInRun1 = [];
  await assert.rejects(
    () => runOrphanedMediaGc({
      bucket: bucketRun1,
      bucketName: BUCKET_NAME,
      runId: 'run-crash-1',
      now: () => NOW_MS,
      nowMs: NOW_MS,
      pageSize: 4,
      stagingRetentionMs: STAGING_RETENTION_MS,
      inactiveRetentionMs: INACTIVE_RETENTION_MS,
      mediaDeleteLeaseMs: MEDIA_DELETE_LEASE_MS,
      initialCursors: { staging: null, projects: null, journal: null },
      nextCursors: nextCursorsRun1,
      checkpointProgress: async ({ cursors }) => {
        checkpoints.push({ ...cursors });
      },
      readSlugDocuments: async () => ({
        contentSnapshot: { exists: false },
        publicationSnapshot: makeInactivePublicationDoc()
      }),
      claimMediaMutationLease: async () => ({
        claimed: true,
        leaseRef: 'lease-ref',
        leaseExpiresAtMs: NOW_MS + MEDIA_DELETE_LEASE_MS
      }),
      renewMediaMutationLease: async () => NOW_MS + MEDIA_DELETE_LEASE_MS,
      releaseMediaMutationLease: async () => undefined,
      deleteGeneration: async ({ file }) => {
        deletedInRun1.push(file.name);
        return true;
      }
    }),
    /Simulated crash on page 2/u
  );

  assert.equal(nextCursorsRun1.projects, 'media/projects/atlas/img-03.webp');
  assert.deepEqual(deletedInRun1.sort(), [
    'media/projects/atlas/img-00.webp',
    'media/projects/atlas/img-01.webp',
    'media/projects/atlas/img-02.webp',
    'media/projects/atlas/img-03.webp'
  ]);

  // Resume from the checkpointed cursor and verify img-04..img-09 are all processed with zero skips.
  const deletedInRun2 = [];
  const bucketRun2 = makePaginatedBucket({
    'admin-media/': [],
    'media/projects/': projectFiles,
    'media/journal/': []
  });
  const resultRun2 = await runOrphanedMediaGc({
    bucket: bucketRun2,
    bucketName: BUCKET_NAME,
    runId: 'run-crash-2',
    now: () => NOW_MS,
    nowMs: NOW_MS,
    pageSize: 4,
    stagingRetentionMs: STAGING_RETENTION_MS,
    inactiveRetentionMs: INACTIVE_RETENTION_MS,
    mediaDeleteLeaseMs: MEDIA_DELETE_LEASE_MS,
    initialCursors: { ...nextCursorsRun1 },
    checkpointProgress: async () => undefined,
    readSlugDocuments: async () => ({
      contentSnapshot: { exists: false },
      publicationSnapshot: makeInactivePublicationDoc()
    }),
    claimMediaMutationLease: async () => ({
      claimed: true,
      leaseRef: 'lease-ref',
      leaseExpiresAtMs: NOW_MS + MEDIA_DELETE_LEASE_MS
    }),
    renewMediaMutationLease: async () => NOW_MS + MEDIA_DELETE_LEASE_MS,
    releaseMediaMutationLease: async () => undefined,
    deleteGeneration: async ({ file }) => {
      deletedInRun2.push(file.name);
      return true;
    }
  });

  assert.equal(resultRun2.cursors.projects, null);
  assert.deepEqual(deletedInRun2.sort(), [
    'media/projects/atlas/img-04.webp',
    'media/projects/atlas/img-05.webp',
    'media/projects/atlas/img-06.webp',
    'media/projects/atlas/img-07.webp',
    'media/projects/atlas/img-08.webp',
    'media/projects/atlas/img-09.webp'
  ]);
  assert.deepEqual(
    [...deletedInRun1, ...deletedInRun2].sort(),
    projectFiles.map((file) => file.name)
  );
});

test('benchmark: 1,998-object synthetic fixture reduces Storage/Firestore RPCs by >70% and finishes well below 540s', async () => {
  const RPC_DELAY_MS = 1;
  const delay = () => new Promise((resolve) => setTimeout(resolve, RPC_DELAY_MS));

  const buildFixture = () => {
    const staging = [];
    for (let i = 0; i < 666; i += 1) {
      const stale = i % 5 === 0;
      staging.push({
        name: `admin-media/admin-1/staging-${String(i).padStart(4, '0')}.webp`,
        metadata: {
          timeCreated: stale ? OLD_TIME_CREATED : YOUNG_TIME_CREATED,
          generation: String(1000 + i)
        }
      });
    }

    const buildPromoted = (entity, collection) => {
      const files = [];
      const referencedBySlug = new Map();
      const publishedBySlug = new Map();
      for (let i = 0; i < 666; i += 1) {
        const slugIndex = Math.floor(i / 10);
        const slug = `${entity}-${String(slugIndex).padStart(3, '0')}`;
        const fileName = `asset-${String(i).padStart(4, '0')}.webp`;
        const storagePath = `media/${collection}/${slug}/${fileName}`;
        const isOrphan = i % 5 === 0;
        if (!referencedBySlug.has(slug)) referencedBySlug.set(slug, []);
        if (!publishedBySlug.has(slug)) publishedBySlug.set(slug, []);
        if (!isOrphan) {
          referencedBySlug.get(slug).push(storagePath);
          publishedBySlug.get(slug).push(fileName);
        }
        files.push({
          name: storagePath,
          metadata: makePromotedMetadata({
            entity,
            slug,
            fileName,
            generation: String(2000 + i)
          })
        });
      }
      return { files, referencedBySlug, publishedBySlug };
    };

    const projects = buildPromoted('project', 'projects');
    const journal = buildPromoted('journal', 'journal');
    return { staging, projects, journal };
  };

  const fixture = buildFixture();

  const createHarness = () => {
    const rpc = {
      storageList: 0,
      storageGetMetadata: 0,
      storageDelete: 0,
      firestoreGetAll: 0,
      firestoreLeaseClaim: 0,
      firestoreLeaseRenew: 0,
      firestoreLeaseRelease: 0,
      firestoreJournalWrite: 0,
      firestoreCheckpoint: 0
    };

    const wrapFiles = (specs) => specs.map((spec) => makeMockFile({
      name: spec.name,
      listMetadata: spec.metadata,
      onGetMetadata: async () => {
        rpc.storageGetMetadata += 1;
        await delay();
      },
      onDelete: async () => {
        rpc.storageDelete += 1;
        await delay();
      }
    }));

    const bucket = makePaginatedBucket(
      {
        'admin-media/': wrapFiles(fixture.staging),
        'media/projects/': wrapFiles(fixture.projects.files),
        'media/journal/': wrapFiles(fixture.journal.files)
      },
      {
        onGetFiles: async () => {
          rpc.storageList += 1;
          await delay();
        }
      }
    );

    const readSlugDocuments = async ({ entity, collection, slug }) => {
      rpc.firestoreGetAll += 1;
      await delay();
      const source = collection === 'projects' ? fixture.projects : fixture.journal;
      const refs = source.referencedBySlug.get(slug) || [];
      const pubFiles = source.publishedBySlug.get(slug) || [];
      return {
        contentSnapshot: makeContentDoc(refs),
        publicationSnapshot: makeActivePublicationDoc({ entity, slug, files: pubFiles })
      };
    };

    const checkpointProgress = async () => {
      rpc.firestoreCheckpoint += 1;
      await delay();
    };

    const claimMediaMutationLease = async () => {
      rpc.firestoreLeaseClaim += 1;
      await delay();
      return { claimed: true, leaseRef: 'lease-ref', leaseExpiresAtMs: NOW_MS + MEDIA_DELETE_LEASE_MS };
    };

    const renewMediaMutationLease = async () => {
      rpc.firestoreLeaseRenew += 1;
      await delay();
      return NOW_MS + MEDIA_DELETE_LEASE_MS;
    };

    const releaseMediaMutationLease = async () => {
      rpc.firestoreLeaseRelease += 1;
      await delay();
    };

    const deleteGeneration = async ({ file, generation, beforeDelete }) => {
      rpc.firestoreJournalWrite += 1;
      await delay();
      if (beforeDelete) await beforeDelete();
      await file.delete({ ifGenerationMatch: String(generation) });
      rpc.firestoreJournalWrite += 1;
      await delay();
      return true;
    };

    const totals = () => {
      const storageRpcs = rpc.storageList + rpc.storageGetMetadata + rpc.storageDelete;
      const firestoreRpcs = rpc.firestoreGetAll
        + rpc.firestoreLeaseClaim
        + rpc.firestoreLeaseRenew
        + rpc.firestoreLeaseRelease
        + rpc.firestoreJournalWrite
        + rpc.firestoreCheckpoint;
      return { storageRpcs, firestoreRpcs, totalRpcs: storageRpcs + firestoreRpcs, breakdown: { ...rpc } };
    };

    return {
      bucket,
      readSlugDocuments,
      checkpointProgress,
      claimMediaMutationLease,
      renewMediaMutationLease,
      releaseMediaMutationLease,
      deleteGeneration,
      totals
    };
  };

  // Baseline serial waterfall matching pre-optimization collectOrphanedMedia.
  const baselineHarness = createHarness();
  const baselineStats = { scanned: 0, stagingDeleted: 0, promotedDeleted: 0, preserved: 0, errors: 0 };
  const baselineStart = performance.now();
  {
    const visitSerial = async (prefix, visitor) => {
      let pageToken;
      let prefixScanned = 0;
      const prefixLimit = 666;
      while (prefixScanned < prefixLimit) {
        const [files, nextQuery] = await baselineHarness.bucket.getFiles({
          prefix,
          autoPaginate: false,
          maxResults: Math.min(250, prefixLimit - prefixScanned),
          ...(pageToken ? { pageToken } : {})
        });
        for (const file of files) {
          if (prefixScanned >= prefixLimit) break;
          prefixScanned += 1;
          baselineStats.scanned += 1;
          await visitor(file);
          if (prefixScanned % 25 === 0) await baselineHarness.checkpointProgress();
        }
        pageToken = nextQuery?.pageToken;
        if (!pageToken || files.length === 0) break;
        await baselineHarness.checkpointProgress();
      }
      await baselineHarness.checkpointProgress();
    };

    await visitSerial('admin-media/', async (file) => {
      const [metadata] = await file.getMetadata();
      const ageEligible = isMediaGcAgeEligible({
        timeCreated: metadata.timeCreated,
        nowMs: NOW_MS,
        retentionMs: STAGING_RETENTION_MS
      });
      if (!ageEligible) {
        baselineStats.preserved += 1;
        return;
      }
      if (await baselineHarness.deleteGeneration({ file, generation: metadata.generation })) {
        baselineStats.stagingDeleted += 1;
      }
    });

    for (const prefix of ['media/projects/', 'media/journal/']) {
      await visitSerial(prefix, async (file) => {
        const parsed = parsePromotedMediaPath(file.name);
        const [metadata] = await file.getMetadata();
        const ageEligible = isMediaGcAgeEligible({
          timeCreated: metadata.timeCreated,
          nowMs: NOW_MS,
          retentionMs: INACTIVE_RETENTION_MS
        });
        if (!ageEligible) {
          baselineStats.preserved += 1;
          return;
        }
        const inspect = async () => {
          const { contentSnapshot, publicationSnapshot } = await baselineHarness.readSlugDocuments(parsed);
          const manifest = publicationSnapshot.data();
          const active = manifest.files.includes(parsed.fileName);
          const referenced = contentSnapshot.data().media.some((item) => item.src.endsWith(encodeURIComponent(file.name) + '?alt=media'));
          return !active && !referenced;
        };
        if (!await inspect()) {
          baselineStats.preserved += 1;
          return;
        }
        await baselineHarness.claimMediaMutationLease();
        try {
          await baselineHarness.renewMediaMutationLease();
          if (!await inspect()) {
            baselineStats.preserved += 1;
            return;
          }
          if (await baselineHarness.deleteGeneration({
            file,
            generation: metadata.generation,
            beforeDelete: () => baselineHarness.renewMediaMutationLease()
          })) {
            baselineStats.promotedDeleted += 1;
          }
        } finally {
          await baselineHarness.releaseMediaMutationLease();
        }
      });
    }
  }
  const baselineElapsedMs = performance.now() - baselineStart;
  const baselineTotals = baselineHarness.totals();

  // Optimized runOrphanedMediaGc.
  const optimizedHarness = createHarness();
  const optimizedStart = performance.now();
  const optimizedResult = await runOrphanedMediaGc({
    bucket: optimizedHarness.bucket,
    bucketName: BUCKET_NAME,
    runId: 'benchmark-optimized',
    now: () => NOW_MS,
    nowMs: NOW_MS,
    maxObjects: 2000,
    concurrency: DEFAULT_MEDIA_GC_CONCURRENCY,
    stagingRetentionMs: STAGING_RETENTION_MS,
    inactiveRetentionMs: INACTIVE_RETENTION_MS,
    mediaDeleteLeaseMs: MEDIA_DELETE_LEASE_MS,
    leaseRenewMarginMs: MEDIA_DELETE_LEASE_RENEW_MARGIN_MS,
    checkpointProgress: optimizedHarness.checkpointProgress,
    readSlugDocuments: optimizedHarness.readSlugDocuments,
    claimMediaMutationLease: optimizedHarness.claimMediaMutationLease,
    renewMediaMutationLease: optimizedHarness.renewMediaMutationLease,
    releaseMediaMutationLease: optimizedHarness.releaseMediaMutationLease,
    deleteGeneration: optimizedHarness.deleteGeneration
  });
  const optimizedElapsedMs = performance.now() - optimizedStart;
  const optimizedTotals = optimizedHarness.totals();

  const totalReductionPct = ((baselineTotals.totalRpcs - optimizedTotals.totalRpcs) / baselineTotals.totalRpcs) * 100;
  console.log(
    `[media-gc benchmark 1998 objects] `
    + `baseline: storageRpcs=${baselineTotals.storageRpcs} firestoreRpcs=${baselineTotals.firestoreRpcs} totalRpcs=${baselineTotals.totalRpcs} elapsedMs=${baselineElapsedMs.toFixed(1)} | `
    + `optimized: storageRpcs=${optimizedTotals.storageRpcs} firestoreRpcs=${optimizedTotals.firestoreRpcs} totalRpcs=${optimizedTotals.totalRpcs} elapsedMs=${optimizedElapsedMs.toFixed(1)} | `
    + `rpcReduction=${totalReductionPct.toFixed(1)}%`
  );

  assert.deepEqual(optimizedResult.stats, baselineStats);
  assert.equal(optimizedResult.stats.scanned, 1998);
  assert.equal(optimizedTotals.breakdown.storageGetMetadata, 0);
  assert.equal(optimizedTotals.breakdown.firestoreLeaseRenew, 0);
  assert.ok(totalReductionPct > 70, `Expected >70% RPC reduction, got ${totalReductionPct.toFixed(1)}%`);
  assert.ok(optimizedTotals.storageRpcs < baselineTotals.storageRpcs * 0.3);
  assert.ok(optimizedTotals.firestoreRpcs < baselineTotals.firestoreRpcs * 0.45);
  assert.ok(optimizedElapsedMs < baselineElapsedMs * 0.25);
  assert.ok(optimizedElapsedMs < 540_000);
});

