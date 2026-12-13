import crypto from 'node:crypto';
import {
  classifyMediaDeploymentMembership,
  extractReferencedMediaFiles
} from './media-publication.js';
import { validatePromotedObjectMetadata } from './promoted-media.js';

const PROMOTED_PATH = /^media\/(projects|journal)\/([a-z0-9]+(?:-[a-z0-9]+)*)\/([a-zA-Z0-9_-]{1,128}\.(?:jpg|jpeg|png|webp|avif))$/u;
const POSITIVE_INTEGER_STRING = /^[1-9][0-9]*$/u;
const MAX_MANIFEST_FILES = 1000;

export const DEFAULT_MEDIA_GC_CONCURRENCY = 8;
export const DEFAULT_MEDIA_GC_PAGE_SIZE = 250;
export const DEFAULT_MEDIA_GC_CACHE_MAX_ENTRIES = 250;
export const MEDIA_DELETE_LEASE_RENEW_MARGIN_MS = 20 * 1000;

const isRecord = (value) => value !== null && typeof value === 'object' && !Array.isArray(value);

export const parsePromotedMediaPath = (value) => {
  if (typeof value !== 'string') return null;
  const match = PROMOTED_PATH.exec(value);
  if (!match) return null;
  return {
    entity: match[1] === 'projects' ? 'project' : 'journal',
    collection: match[1],
    slug: match[2],
    fileName: match[3]
  };
};

export const isMediaGcAgeEligible = ({ timeCreated, nowMs, retentionMs }) => {
  if (!Number.isFinite(nowMs) || !Number.isFinite(retentionMs) || retentionMs <= 0) return false;
  const createdAtMs = Date.parse(timeCreated);
  return Number.isFinite(createdAtMs) && createdAtMs <= nowMs - retentionMs;
};

export const shouldDeletePromotedMedia = ({
  ageEligible,
  metadataValid,
  deploymentMembership,
  referenceScanComplete,
  referenced
}) => ageEligible === true
  && metadataValid === true
  && deploymentMembership === 'inactive'
  && referenceScanComplete === true
  && referenced === false;

export const hasValidPromotedMediaMetadata = ({ objectMetadata, parsed }) => {
  try {
    validatePromotedObjectMetadata({
      storagePath: `media/${parsed.collection}/${parsed.slug}/${parsed.fileName}`,
      objectMetadata,
      entity: parsed.entity,
      slug: parsed.slug
    });
    return true;
  } catch {
    return false;
  }
};

export const hasRequiredStagingMetadata = (metadata) => (
  isRecord(metadata)
  && typeof metadata.timeCreated === 'string'
  && metadata.timeCreated.length > 0
  && metadata.generation !== undefined
  && metadata.generation !== null
  && String(metadata.generation).length > 0
);

export const hasRequiredPromotedMetadata = (metadata) => (
  hasRequiredStagingMetadata(metadata)
  && typeof metadata.contentType === 'string'
  && metadata.contentType.length > 0
  && metadata.size !== undefined
  && metadata.size !== null
  && isRecord(metadata.metadata)
);

export const resolveStagingFileMetadata = async (file) => {
  if (hasRequiredStagingMetadata(file?.metadata)) {
    return file.metadata;
  }
  const [metadata] = await file.getMetadata();
  return metadata || {};
};

export const resolvePromotedFileMetadata = async (file, { nowMs, retentionMs }) => {
  const listMetadata = file?.metadata;
  if (
    isRecord(listMetadata)
    && typeof listMetadata.timeCreated === 'string'
    && Number.isFinite(Date.parse(listMetadata.timeCreated))
    && !isMediaGcAgeEligible({
      timeCreated: listMetadata.timeCreated,
      nowMs,
      retentionMs
    })
  ) {
    return listMetadata;
  }
  if (hasRequiredPromotedMetadata(listMetadata)) {
    return listMetadata;
  }
  const [metadata] = await file.getMetadata();
  return metadata || {};
};

const projectPublicationManifest = (raw) => {
  if (raw === undefined || raw === null) return null;
  if (!isRecord(raw)) return raw;
  if (Array.isArray(raw.files) && raw.files.length > MAX_MANIFEST_FILES) {
    // Preserve fail-closed 'invalid' classification without retaining oversized arrays in memory.
    return { active: true, complete: false };
  }
  return {
    active: raw.active,
    complete: raw.complete,
    entity: raw.entity,
    slug: raw.slug,
    files: Array.isArray(raw.files) ? [...raw.files] : raw.files
  };
};

export const extractSlugReferenceState = ({
  contentSnapshot,
  publicationSnapshot,
  bucketName,
  entity,
  slug
}) => {
  const references = contentSnapshot?.exists
    ? extractReferencedMediaFiles({
        data: contentSnapshot.data(),
        bucketName,
        entity,
        slug
      })
    : { complete: true, files: [] };
  const publicationManifest = publicationSnapshot?.exists
    ? projectPublicationManifest(publicationSnapshot.data())
    : null;
  return {
    referenceScanComplete: references.complete,
    referencedFiles: new Set(references.files),
    publicationManifest
  };
};

export const createSlugReferenceCache = ({
  maxEntries = DEFAULT_MEDIA_GC_CACHE_MAX_ENTRIES,
  readSlugReferences
}) => {
  if (!Number.isSafeInteger(maxEntries) || maxEntries < 1) {
    throw new Error('The media GC slug cache maxEntries must be a positive integer.');
  }
  const cache = new Map();
  const inFlight = new Map();

  const get = async ({ entity, collection, slug }) => {
    const key = `${entity}--${slug}`;
    if (cache.has(key)) {
      return cache.get(key);
    }
    if (inFlight.has(key)) {
      return inFlight.get(key);
    }
    const pending = Promise.resolve()
      .then(() => readSlugReferences({ entity, collection, slug }))
      .then((value) => {
        if (cache.size >= maxEntries) {
          const oldestKey = cache.keys().next().value;
          if (oldestKey !== undefined) cache.delete(oldestKey);
        }
        cache.set(key, value);
        return value;
      });
    inFlight.set(key, pending);
    try {
      return await pending;
    } finally {
      inFlight.delete(key);
    }
  };

  return {
    get,
    clear: () => {
      cache.clear();
      inFlight.clear();
    },
    size: () => cache.size
  };
};

export const evaluatePromotedMediaCandidate = ({
  parsed,
  ageEligible,
  metadataValid,
  slugState
}) => {
  const deploymentMembership = classifyMediaDeploymentMembership({
    manifest: slugState.publicationManifest,
    entity: parsed.entity,
    slug: parsed.slug,
    fileName: parsed.fileName
  });
  return shouldDeletePromotedMedia({
    ageEligible,
    metadataValid,
    deploymentMembership,
    referenceScanComplete: slugState.referenceScanComplete,
    referenced: slugState.referencedFiles.has(parsed.fileName)
  });
};

export const runWithConcurrency = async ({
  items,
  concurrency = DEFAULT_MEDIA_GC_CONCURRENCY,
  worker
}) => {
  if (!Number.isSafeInteger(concurrency) || concurrency < 1 || concurrency > 32) {
    throw new Error('The media GC worker concurrency is invalid.');
  }
  if (items.length === 0) return;
  let cursor = 0;
  const runners = Array.from(
    { length: Math.min(concurrency, items.length) },
    async () => {
      while (cursor < items.length) {
        const index = cursor;
        cursor += 1;
        await worker(items[index], index);
      }
    }
  );
  await Promise.all(runners);
};

export const runOrphanedMediaGc = async ({
  bucket,
  bucketName,
  runId,
  now = () => Date.now(),
  nowMs = now(),
  maxObjects = 2000,
  pageSize = DEFAULT_MEDIA_GC_PAGE_SIZE,
  concurrency = DEFAULT_MEDIA_GC_CONCURRENCY,
  cacheMaxEntries = DEFAULT_MEDIA_GC_CACHE_MAX_ENTRIES,
  stagingRetentionMs,
  inactiveRetentionMs,
  mediaDeleteLeaseMs,
  leaseRenewMarginMs = MEDIA_DELETE_LEASE_RENEW_MARGIN_MS,
  initialCursors = {},
  stats = {
    scanned: 0,
    stagingDeleted: 0,
    promotedDeleted: 0,
    preserved: 0,
    errors: 0
  },
  nextCursors = { ...initialCursors },
  checkpointProgress,
  readSlugDocuments,
  validatePromotedMetadata = hasValidPromotedMediaMetadata,
  claimMediaMutationLease,
  renewMediaMutationLease,
  releaseMediaMutationLease,
  deleteGeneration,
  createOwnerId = () => `scheduled-gc:${runId}:${crypto.randomUUID()}`,
  onError = () => undefined
}) => {
  const prefixLimit = Math.floor(maxObjects / 3);

  const readSlugReferences = async ({ entity, collection, slug }) => {
    const { contentSnapshot, publicationSnapshot } = await readSlugDocuments({
      entity,
      collection,
      slug
    });
    return extractSlugReferenceState({
      contentSnapshot,
      publicationSnapshot,
      bucketName,
      entity,
      slug
    });
  };

  const visitPrefixPages = async (cursorKey, prefix, processPage) => {
    let pageToken;
    let prefixScanned = 0;
    const storedStartOffset = initialCursors[cursorKey];
    const startOffset = typeof storedStartOffset === 'string'
      && storedStartOffset.startsWith(prefix)
      ? storedStartOffset
      : null;
    let lastScannedName = null;
    let reachedEnd = false;

    while (prefixScanned < prefixLimit) {
      const [files, nextQuery] = await bucket.getFiles({
        prefix,
        autoPaginate: false,
        maxResults: Math.min(pageSize, prefixLimit - prefixScanned),
        ...(!pageToken && startOffset ? { startOffset } : {}),
        ...(pageToken ? { pageToken } : {})
      });
      const pageFiles = [];
      for (const file of files) {
        if (prefixScanned + pageFiles.length >= prefixLimit) break;
        if (!pageToken && startOffset && file.name === startOffset) continue;
        pageFiles.push(file);
      }

      if (pageFiles.length > 0) {
        await processPage(pageFiles);
        prefixScanned += pageFiles.length;
        lastScannedName = pageFiles[pageFiles.length - 1].name;
        nextCursors[cursorKey] = lastScannedName;
      }

      pageToken = nextQuery?.pageToken;
      if (!pageToken || files.length === 0) {
        reachedEnd = true;
        break;
      }
      if (prefixScanned < prefixLimit) {
        await checkpointProgress({ stats, cursors: nextCursors });
      }
    }

    nextCursors[cursorKey] = reachedEnd ? null : lastScannedName || startOffset || null;
    await checkpointProgress({ stats, cursors: nextCursors });
  };

  await visitPrefixPages('staging', 'admin-media/', async (pageFiles) => {
    await runWithConcurrency({
      items: pageFiles,
      concurrency,
      worker: async (file) => {
        stats.scanned += 1;
        try {
          const metadata = await resolveStagingFileMetadata(file);
          const ageEligible = isMediaGcAgeEligible({
            timeCreated: metadata.timeCreated,
            nowMs,
            retentionMs: stagingRetentionMs
          });
          if (!ageEligible || !POSITIVE_INTEGER_STRING.test(String(metadata.generation || ''))) {
            stats.preserved += 1;
            return;
          }
          if (await deleteGeneration({
            file,
            generation: metadata.generation,
            source: 'scheduled-staging-gc'
          })) {
            stats.stagingDeleted += 1;
          }
        } catch (error) {
          stats.errors += 1;
          onError({ path: file.name, error });
        }
      }
    });
  });

  for (const [cursorKey, prefix] of [
    ['projects', 'media/projects/'],
    ['journal', 'media/journal/']
  ]) {
    const slugCache = createSlugReferenceCache({
      maxEntries: cacheMaxEntries,
      readSlugReferences
    });
    try {
      await visitPrefixPages(cursorKey, prefix, async (pageFiles) => {
        const orphanGroups = new Map();

        await runWithConcurrency({
          items: pageFiles,
          concurrency,
          worker: async (file) => {
            stats.scanned += 1;
            try {
              const parsed = parsePromotedMediaPath(file.name);
              if (!parsed) {
                stats.preserved += 1;
                return;
              }
              const metadata = await resolvePromotedFileMetadata(file, {
                nowMs,
                retentionMs: inactiveRetentionMs
              });
              const ageEligible = isMediaGcAgeEligible({
                timeCreated: metadata.timeCreated,
                nowMs,
                retentionMs: inactiveRetentionMs
              });
              const metadataValid = ageEligible && validatePromotedMetadata({
                objectMetadata: metadata,
                parsed
              });
              if (!ageEligible || !metadataValid) {
                stats.preserved += 1;
                return;
              }
              const slugState = await slugCache.get(parsed);
              if (!evaluatePromotedMediaCandidate({
                parsed,
                ageEligible,
                metadataValid,
                slugState
              })) {
                stats.preserved += 1;
                return;
              }
              const groupKey = `${parsed.entity}--${parsed.slug}`;
              let group = orphanGroups.get(groupKey);
              if (!group) {
                group = {
                  entity: parsed.entity,
                  collection: parsed.collection,
                  slug: parsed.slug,
                  candidates: []
                };
                orphanGroups.set(groupKey, group);
              }
              group.candidates.push({
                file,
                parsed,
                generation: String(metadata.generation),
                ageEligible,
                metadataValid
              });
            } catch (error) {
              stats.errors += 1;
              onError({ path: file.name, error });
            }
          }
        });

        for (const group of orphanGroups.values()) {
          const mutationOwnerId = createOwnerId();
          const claimStartedAtMs = now();
          let mutationLease;
          try {
            mutationLease = await claimMediaMutationLease({
              ownerType: 'scheduled-gc',
              ownerId: mutationOwnerId,
              leaseMs: mediaDeleteLeaseMs
            });
          } catch (error) {
            for (const candidate of group.candidates) {
              stats.errors += 1;
              onError({ path: candidate.file.name, error });
            }
            continue;
          }

          if (!mutationLease?.claimed) {
            stats.preserved += group.candidates.length;
            continue;
          }

          try {
            let leaseExpiresAtMs = Number.isFinite(mutationLease.leaseExpiresAtMs)
              ? mutationLease.leaseExpiresAtMs
              : claimStartedAtMs + mediaDeleteLeaseMs;
            let renewInFlight = null;
            let leaseAborted = false;

            const ensureLeaseFresh = async () => {
              if (leaseAborted) {
                const error = new Error('The media mutation lease expired or was superseded.');
                error.code = 'aborted';
                throw error;
              }
              if (leaseExpiresAtMs - now() >= leaseRenewMarginMs) {
                return;
              }
              if (!renewInFlight) {
                const renewStartedAtMs = now();
                renewInFlight = Promise.resolve()
                  .then(() => renewMediaMutationLease({
                    leaseRef: mutationLease.leaseRef,
                    ownerId: mutationOwnerId,
                    leaseMs: mediaDeleteLeaseMs
                  }))
                  .then((renewedExpiresAtMs) => {
                    leaseExpiresAtMs = Number.isFinite(renewedExpiresAtMs)
                      ? renewedExpiresAtMs
                      : renewStartedAtMs + mediaDeleteLeaseMs;
                  })
                  .catch((error) => {
                    leaseAborted = true;
                    throw error;
                  })
                  .finally(() => {
                    renewInFlight = null;
                  });
              }
              await renewInFlight;
            };

            let freshSlugState;
            try {
              // Admin content writes and publisher manifest mutations are fenced by
              // the same lease while this final reference scan and delete execute.
              freshSlugState = await readSlugReferences({
                entity: group.entity,
                collection: group.collection,
                slug: group.slug
              });
            } catch (error) {
              for (const candidate of group.candidates) {
                stats.errors += 1;
                onError({ path: candidate.file.name, error });
              }
              continue;
            }

            const confirmedCandidates = [];
            for (const candidate of group.candidates) {
              if (evaluatePromotedMediaCandidate({
                parsed: candidate.parsed,
                ageEligible: candidate.ageEligible,
                metadataValid: candidate.metadataValid,
                slugState: freshSlugState
              })) {
                confirmedCandidates.push(candidate);
              } else {
                stats.preserved += 1;
              }
            }

            if (confirmedCandidates.length === 0) {
              continue;
            }

            await runWithConcurrency({
              items: confirmedCandidates,
              concurrency,
              worker: async (candidate) => {
                if (leaseAborted) {
                  stats.preserved += 1;
                  return;
                }
                try {
                  if (await deleteGeneration({
                    file: candidate.file,
                    generation: candidate.generation,
                    source: 'scheduled-promoted-gc',
                    beforeDelete: ensureLeaseFresh
                  })) {
                    stats.promotedDeleted += 1;
                  }
                } catch (error) {
                  stats.errors += 1;
                  onError({ path: candidate.file.name, error });
                }
              }
            });
          } finally {
            await releaseMediaMutationLease({
              leaseRef: mutationLease.leaseRef,
              ownerId: mutationOwnerId
            });
          }
        }
      });
    } finally {
      slugCache.clear();
    }
  }

  return { stats, cursors: nextCursors };
};

