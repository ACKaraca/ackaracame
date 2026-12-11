import assert from 'node:assert/strict';
import test from 'node:test';
import { HttpsError } from 'firebase-functions/v2/https';
import {
  AUTOMATIC_DEBOUNCE_CEILING_MS,
  computeDebounceFenceSleepMs,
  computeWaitBackoffMs,
  runAutomaticRebuildDebounce,
  runSiteRebuildDispatchLoop
} from './rebuild-dispatcher.js';
import {
  advanceAcceptedRebuildTuple,
  beginRebuildDispatch,
  claimRebuildDispatcher,
  completeRebuildDispatch,
  enqueueRebuildOperation,
  failRebuildDispatch,
  inspectRebuildDispatchState
} from './rebuild-queue.js';

const LEASE_MS = 60_000;
const WAIT_TIMEOUT_MS = 100_000;
const MAX_DISPATCH_ATTEMPTS = 3;

const createVirtualClock = (initialMs = 0) => {
  let currentMs = initialMs;
  const sleeps = [];
  return {
    now: () => currentMs,
    advance: (ms) => {
      currentMs += ms;
    },
    sleep: async (ms) => {
      sleeps.push(ms);
      currentMs += ms;
    },
    sleeps
  };
};

const createInMemoryQueueHarness = ({
  initialState = {},
  clock,
  dispatcherId = 'dispatcher-a',
  targetRevision = 1,
  ownsDispatcher = false,
  sendWebhook = async () => ({ status: 204 }),
  random = () => 0.5,
  onSleep = null
}) => {
  let queueState = { ...initialState };
  const metrics = {
    reads: 0,
    enqueueTransactions: 0,
    claimTransactions: 0,
    beginTransactions: 0,
    failTransactions: 0,
    completeTransactions: 0,
    webhookCalls: []
  };

  const totalTransactions = () => (
    metrics.enqueueTransactions
    + metrics.claimTransactions
    + metrics.beginTransactions
    + metrics.failTransactions
    + metrics.completeTransactions
  );

  const run = async (overrides = {}) => runSiteRebuildDispatchLoop({
    targetRevision: overrides.targetRevision ?? targetRevision,
    dispatcherId: overrides.dispatcherId ?? dispatcherId,
    ownsDispatcher: overrides.ownsDispatcher ?? ownsDispatcher,
    deadlineMs: overrides.deadlineMs ?? (clock.now() + WAIT_TIMEOUT_MS),
    maxDispatchAttempts: overrides.maxDispatchAttempts ?? MAX_DISPATCH_ATTEMPTS,
    now: clock.now,
    sleep: async (ms) => {
      await clock.sleep(ms);
      if (onSleep) onSleep({ nowMs: clock.now(), queueState, setQueueState: (next) => { queueState = next; } });
    },
    random,
    readQueueState: async () => {
      metrics.reads += 1;
      return queueState ? { ...queueState } : null;
    },
    claimDispatcher: async ({ nowMs }) => {
      metrics.claimTransactions += 1;
      if (!queueState) return { outcome: 'waiting', state: {} };
      const next = claimRebuildDispatcher({
        current: queueState,
        dispatcherId: overrides.dispatcherId ?? dispatcherId,
        targetRevision: overrides.targetRevision ?? targetRevision,
        nowMs,
        leaseMs: LEASE_MS
      });
      if (next.outcome === 'owned') {
        queueState = { ...queueState, ...next.state };
      }
      return next;
    },
    beginDispatch: async ({ nowMs }) => {
      metrics.beginTransactions += 1;
      if (!queueState) return { outcome: 'lease-lost' };
      const begun = beginRebuildDispatch({
        current: queueState,
        dispatcherId: overrides.dispatcherId ?? dispatcherId,
        nowMs,
        leaseMs: LEASE_MS
      });
      if (!begun) {
        return inspectRebuildDispatchState({
          current: queueState,
          dispatcherId: overrides.dispatcherId ?? dispatcherId,
          nowMs
        });
      }
      queueState = { ...queueState, ...begun.state };
      return { outcome: 'dispatched', dispatch: begun.dispatch };
    },
    sendWebhook: async (dispatch) => {
      metrics.webhookCalls.push(dispatch);
      return sendWebhook(dispatch);
    },
    failDispatch: async ({ dispatch, failureCode }) => {
      metrics.failTransactions += 1;
      if (!queueState) return;
      const failed = failRebuildDispatch({
        current: queueState,
        dispatcherId: overrides.dispatcherId ?? dispatcherId,
        dispatch,
        failureCode
      });
      if (Object.keys(failed).length > 0) {
        queueState = { ...queueState, ...failed };
      }
    },
    completeDispatch: async ({ dispatch, nowMs }) => {
      metrics.completeTransactions += 1;
      if (!queueState) return { ownsDispatcher: false, state: {} };
      const completed = completeRebuildDispatch({
        current: queueState,
        dispatcherId: overrides.dispatcherId ?? dispatcherId,
        dispatchedRevision: dispatch.revision,
        nowMs,
        leaseMs: LEASE_MS
      });
      const acceptedTuple = advanceAcceptedRebuildTuple({
        currentRevision: queueState.lastDispatchedRevision,
        dispatchRevision: dispatch.revision,
        dispatchRequestId: dispatch.requestId
      });
      queueState = { ...queueState, ...completed.state, ...acceptedTuple };
      return completed;
    },
    createUnavailableError: (message) => new HttpsError('unavailable', message),
    createDeadlineExceededError: (message) => new HttpsError('deadline-exceeded', message)
  });

  return {
    run,
    metrics,
    totalTransactions,
    getState: () => queueState,
    setState: (next) => { queueState = next; }
  };
};

test('single-edit 10-second automatic debounce executes exactly 2 signal reads', async () => {
  const clock = createVirtualClock(1_000);
  let reads = 0;
  const dispatched = [];

  const result = await runAutomaticRebuildDebounce({
    debounceDeadlineMs: clock.now() + AUTOMATIC_DEBOUNCE_CEILING_MS,
    now: clock.now,
    sleep: clock.sleep,
    readSignal: async () => {
      reads += 1;
      return {
        requestedRevision: 5,
        notBeforeAtMs: 11_000
      };
    },
    dispatch: async ({ targetRevision }) => {
      dispatched.push(targetRevision);
    }
  });

  assert.equal(result.status, 'dispatched');
  assert.equal(result.targetRevision, 5);
  assert.equal(reads, 2);
  assert.deepEqual(clock.sleeps, [10_000]);
  assert.deepEqual(dispatched, [5]);
});

test('extending notBeforeAt mid-debounce wakes once per extension and throws after 180s ceiling', async () => {
  const clock = createVirtualClock(0);
  let signal = { requestedRevision: 1, notBeforeAtMs: 10_000 };
  let reads = 0;
  const dispatched = [];

  // Two mid-debounce extensions before settling
  const settled = await runAutomaticRebuildDebounce({
    debounceDeadlineMs: clock.now() + AUTOMATIC_DEBOUNCE_CEILING_MS,
    now: clock.now,
    sleep: async (ms) => {
      await clock.sleep(ms);
      if (clock.now() === 10_000) {
        signal = { requestedRevision: 2, notBeforeAtMs: 16_000 };
      } else if (clock.now() === 16_000) {
        signal = { requestedRevision: 3, notBeforeAtMs: 21_000 };
      }
    },
    readSignal: async () => {
      reads += 1;
      return signal;
    },
    dispatch: async ({ targetRevision }) => {
      dispatched.push(targetRevision);
    }
  });

  assert.equal(settled.status, 'dispatched');
  assert.equal(settled.targetRevision, 3);
  assert.equal(reads, 4);
  assert.deepEqual(clock.sleeps, [10_000, 6_000, 5_000]);
  assert.deepEqual(dispatched, [3]);

  // Sustained 180-second edit burst never becomes quiet and throws at ceiling (~18-20 reads)
  const burstClock = createVirtualClock(0);
  let burstReads = 0;
  await assert.rejects(
    () => runAutomaticRebuildDebounce({
      debounceDeadlineMs: burstClock.now() + AUTOMATIC_DEBOUNCE_CEILING_MS,
      now: burstClock.now,
      sleep: burstClock.sleep,
      readSignal: async () => {
        burstReads += 1;
        return {
          requestedRevision: burstReads,
          notBeforeAtMs: burstClock.now() + 10_000
        };
      },
      dispatch: async () => {
        assert.fail('should not dispatch while edits keep pushing notBeforeAt');
      }
    }),
    /debounce window did not become quiet/u
  );
  assert.equal(burstClock.now(), AUTOMATIC_DEBOUNCE_CEILING_MS);
  assert.equal(burstReads, 18);
});

test('duplicate outbox re-kick with notBeforeAt === nowMs dispatches immediately with 1 read', async () => {
  const clock = createVirtualClock(50_000);
  let reads = 0;
  const dispatched = [];

  await runAutomaticRebuildDebounce({
    debounceDeadlineMs: clock.now() + AUTOMATIC_DEBOUNCE_CEILING_MS,
    now: clock.now,
    sleep: clock.sleep,
    readSignal: async () => {
      reads += 1;
      return { requestedRevision: 7, notBeforeAtMs: 50_000 };
    },
    dispatch: async ({ targetRevision }) => {
      dispatched.push(targetRevision);
    }
  });

  assert.equal(reads, 1);
  assert.deepEqual(clock.sleeps, []);
  assert.deepEqual(dispatched, [7]);
});

test('uncontended manual rebuild with ownsDispatcher=true executes 0 claims and 3 total queue transactions', async () => {
  const clock = createVirtualClock(1_000);
  const enqueued = enqueueRebuildOperation({
    current: { requestedRevision: 0, lastDispatchedRevision: 0, pendingPaths: [], leaseExpiresAtMs: 0 },
    request: { reason: 'manual', paths: ['projects/alpha'] },
    requestId: 'manual-req-1',
    actorUid: 'admin-1',
    dispatcherId: 'manual-dispatcher',
    nowMs: clock.now(),
    leaseMs: LEASE_MS
  });
  assert.equal(enqueued.ownsDispatcher, true);

  const harness = createInMemoryQueueHarness({
    initialState: enqueued.state,
    clock,
    dispatcherId: 'manual-dispatcher',
    targetRevision: enqueued.revision,
    ownsDispatcher: enqueued.ownsDispatcher
  });
  harness.metrics.enqueueTransactions = 1;

  const result = await harness.run();
  assert.equal(result.acceptedRevision, 1);
  assert.equal(harness.metrics.reads, 0);
  assert.equal(harness.metrics.claimTransactions, 0);
  assert.equal(harness.metrics.beginTransactions, 1);
  assert.equal(harness.metrics.completeTransactions, 1);
  assert.equal(harness.totalTransactions(), 3);
  assert.deepEqual(clock.sleeps, []);
});

test('10-second dispatchNotBeforeAtMs fence retains ownership, sleeps once, and uses 2 dispatch transactions', async () => {
  const clock = createVirtualClock(5_000);
  const harness = createInMemoryQueueHarness({
    initialState: {
      status: 'dispatching',
      dispatcherId: 'dispatcher-a',
      requestedRevision: 3,
      lastDispatchedRevision: 2,
      latestRequestId: 'req-3',
      pendingReason: 'content-updated',
      pendingPaths: ['projects/alpha'],
      pendingRequestedBy: 'firestore-system',
      leaseExpiresAtMs: 65_000,
      dispatchNotBeforeAtMs: 15_000
    },
    clock,
    dispatcherId: 'dispatcher-a',
    targetRevision: 3,
    ownsDispatcher: true
  });

  const result = await harness.run();
  assert.equal(result.acceptedRevision, 3);
  assert.equal(harness.metrics.reads, 0);
  assert.equal(harness.metrics.claimTransactions, 0);
  assert.equal(harness.metrics.beginTransactions, 2);
  assert.equal(harness.metrics.completeTransactions, 1);
  assert.deepEqual(clock.sleeps, [10_000]);
  assert.equal(clock.now(), 15_000);
});

test('debounce fence longer than lease safety margin renews lease before expiry', async () => {
  const clock = createVirtualClock(0);
  const harness = createInMemoryQueueHarness({
    initialState: {
      status: 'dispatching',
      dispatcherId: 'dispatcher-a',
      requestedRevision: 2,
      lastDispatchedRevision: 1,
      latestRequestId: 'req-2',
      pendingReason: 'content-updated',
      pendingPaths: ['projects/long-debounce'],
      pendingRequestedBy: 'firestore-system',
      leaseExpiresAtMs: 60_000,
      dispatchNotBeforeAtMs: 70_000
    },
    clock,
    dispatcherId: 'dispatcher-a',
    targetRevision: 2,
    ownsDispatcher: true
  });

  const result = await harness.run();
  assert.equal(result.acceptedRevision, 2);
  // First sleep clamped to 60_000 - 5_000 = 55_000, then lease renewed, then remaining 15_000
  assert.deepEqual(clock.sleeps, [55_000, 15_000]);
  assert.equal(harness.metrics.claimTransactions, 1);
  assert.equal(harness.metrics.beginTransactions, 3);
  assert.equal(clock.now(), 70_000);
});

test('already-dispatched queue state exits beginDispatch immediately without sleeping', async () => {
  const clock = createVirtualClock(2_000);
  const harness = createInMemoryQueueHarness({
    initialState: {
      status: 'hook-accepted',
      dispatcherId: null,
      requestedRevision: 4,
      lastDispatchedRevision: 4,
      leaseExpiresAtMs: 0
    },
    clock,
    dispatcherId: 'dispatcher-a',
    targetRevision: 4,
    ownsDispatcher: true
  });

  const result = await harness.run();
  assert.equal(result.acceptedRevision, 4);
  assert.equal(harness.metrics.beginTransactions, 1);
  assert.equal(harness.metrics.claimTransactions, 0);
  assert.equal(harness.metrics.webhookCalls.length, 0);
  assert.deepEqual(clock.sleeps, []);
});

test('waiting caller uses jittered exponential backoff with read-only checks and exits when accepted', async () => {
  const clock = createVirtualClock(0);
  const harness = createInMemoryQueueHarness({
    initialState: {
      status: 'dispatching',
      dispatcherId: 'other-dispatcher',
      requestedRevision: 5,
      lastDispatchedRevision: 4,
      leaseExpiresAtMs: 60_000
    },
    clock,
    dispatcherId: 'waiting-dispatcher',
    targetRevision: 5,
    ownsDispatcher: false,
    random: () => 0.5, // 1.0x multiplier (midpoint of +/-20% jitter)
    onSleep: ({ nowMs, queueState, setQueueState }) => {
      if (nowMs >= 7_500) {
        setQueueState({
          ...queueState,
          status: 'hook-accepted',
          dispatcherId: null,
          lastDispatchedRevision: 5,
          leaseExpiresAtMs: 0
        });
      }
    }
  });

  const result = await harness.run();
  assert.equal(result.acceptedRevision, 5);
  // 500 + 1000 + 2000 + 4000 = 7500ms -> next read sees lastDispatchedRevision === 5 and exits
  assert.deepEqual(clock.sleeps, [500, 1000, 2000, 4000]);
  assert.equal(harness.metrics.reads, 5);
  assert.equal(harness.metrics.claimTransactions, 0);
  assert.equal(harness.metrics.beginTransactions, 0);
});

test('100s lease contention stays around 23 read-only checks and 0 claim transactions', async () => {
  const clock = createVirtualClock(0);
  const harness = createInMemoryQueueHarness({
    initialState: {
      status: 'dispatching',
      dispatcherId: 'other-dispatcher',
      requestedRevision: 5,
      lastDispatchedRevision: 4,
      leaseExpiresAtMs: 120_000
    },
    clock,
    dispatcherId: 'waiting-dispatcher',
    targetRevision: 5,
    ownsDispatcher: false,
    random: () => 0.5
  });

  await assert.rejects(
    () => harness.run(),
    (error) => error instanceof HttpsError && error.code === 'deadline-exceeded'
  );
  assert.equal(harness.metrics.claimTransactions, 0);
  assert.equal(harness.metrics.reads, 23);
  assert.equal(clock.now(), WAIT_TIMEOUT_MS);
});

test('waiting caller clamps sleep to leaseExpiresAtMs and reclaims atomically on expiry or failure', async () => {
  const clock = createVirtualClock(0);
  const harness = createInMemoryQueueHarness({
    initialState: {
      status: 'dispatching',
      dispatcherId: 'other-dispatcher',
      requestedRevision: 6,
      lastDispatchedRevision: 5,
      latestRequestId: 'req-6',
      pendingReason: 'manual',
      pendingPaths: ['projects/takeover'],
      pendingRequestedBy: 'admin-1',
      leaseExpiresAtMs: 2_200
    },
    clock,
    dispatcherId: 'takeover-dispatcher',
    targetRevision: 6,
    ownsDispatcher: false,
    random: () => 0.5
  });

  const result = await harness.run();
  assert.equal(result.acceptedRevision, 6);
  // 500ms (t=500), 1000ms (t=1500), then 2000ms clamped to leaseExpiresAtMs - 1500 = 700ms (t=2200)
  assert.deepEqual(clock.sleeps, [500, 1000, 700]);
  assert.equal(clock.now(), 2_200);
  assert.equal(harness.metrics.reads, 4);
  assert.equal(harness.metrics.claimTransactions, 1);
  assert.equal(harness.metrics.beginTransactions, 1);
  assert.equal(harness.metrics.completeTransactions, 1);
  assert.equal(harness.metrics.webhookCalls.length, 1);
});

test('waiting caller reclaims immediately when active owner transitions to failed', async () => {
  const clock = createVirtualClock(0);
  const harness = createInMemoryQueueHarness({
    initialState: {
      status: 'dispatching',
      dispatcherId: 'other-dispatcher',
      requestedRevision: 6,
      lastDispatchedRevision: 5,
      latestRequestId: 'req-6',
      pendingReason: 'manual',
      pendingPaths: ['projects/failed-owner'],
      pendingRequestedBy: 'admin-1',
      leaseExpiresAtMs: 60_000
    },
    clock,
    dispatcherId: 'recovery-dispatcher',
    targetRevision: 6,
    ownsDispatcher: false,
    random: () => 0.5,
    onSleep: ({ nowMs, queueState, setQueueState }) => {
      if (nowMs >= 500) {
        setQueueState({
          ...queueState,
          status: 'failed',
          dispatcherId: null,
          leaseExpiresAtMs: 0
        });
      }
    }
  });

  const result = await harness.run();
  assert.equal(result.acceptedRevision, 6);
  assert.deepEqual(clock.sleeps, [500]);
  assert.equal(harness.metrics.claimTransactions, 1);
  assert.equal(harness.metrics.beginTransactions, 1);
  assert.equal(harness.metrics.completeTransactions, 1);
});

test('computeWaitBackoffMs enforces +/-20% jitter, 5000ms cap, and deadline/lease clamping', () => {
  assert.equal(computeWaitBackoffMs({
    attempt: 0,
    nowMs: 0,
    deadlineMs: 100_000,
    random: () => 0
  }), 400);
  assert.equal(computeWaitBackoffMs({
    attempt: 0,
    nowMs: 0,
    deadlineMs: 100_000,
    random: () => 1
  }), 600);
  assert.equal(computeWaitBackoffMs({
    attempt: 5,
    nowMs: 0,
    deadlineMs: 100_000,
    random: () => 0.5
  }), 5_000);
  assert.equal(computeWaitBackoffMs({
    attempt: 5,
    nowMs: 99_200,
    deadlineMs: 100_000,
    random: () => 0.5
  }), 800);
  assert.equal(computeWaitBackoffMs({
    attempt: 5,
    nowMs: 10_000,
    deadlineMs: 100_000,
    leaseExpiresAtMs: 10_350,
    random: () => 0.5
  }), 350);
});

test('computeDebounceFenceSleepMs clamps to deadline and lease renewal safety margin', () => {
  assert.deepEqual(computeDebounceFenceSleepMs({
    nowMs: 0,
    dispatchNotBeforeAtMs: 10_000,
    deadlineMs: 100_000,
    leaseExpiresAtMs: 60_000
  }), { sleepMs: 10_000, needsLeaseRenewal: false });

  assert.deepEqual(computeDebounceFenceSleepMs({
    nowMs: 0,
    dispatchNotBeforeAtMs: 70_000,
    deadlineMs: 100_000,
    leaseExpiresAtMs: 60_000
  }), { sleepMs: 55_000, needsLeaseRenewal: true });

  assert.deepEqual(computeDebounceFenceSleepMs({
    nowMs: 96_000,
    dispatchNotBeforeAtMs: 110_000,
    deadlineMs: 100_000,
    leaseExpiresAtMs: 150_000
  }), { sleepMs: 4_000, needsLeaseRenewal: false });
});

test('webhook failures invoke failRebuildDispatch, preserve pendingPaths, retry 3 times, and throw unavailable', async () => {
  const clock = createVirtualClock(1_000);
  const harness = createInMemoryQueueHarness({
    initialState: {
      status: 'dispatching',
      dispatcherId: 'dispatcher-a',
      requestedRevision: 2,
      lastDispatchedRevision: 1,
      latestRequestId: 'req-2',
      pendingReason: 'content-updated',
      pendingPaths: ['journal/beta', 'projects/alpha'],
      pendingRequestedBy: 'admin-1',
      leaseExpiresAtMs: 61_000
    },
    clock,
    dispatcherId: 'dispatcher-a',
    targetRevision: 2,
    ownsDispatcher: true,
    sendWebhook: async () => {
      const error = new Error('The site rebuild hook returned a non-success response.');
      error.failureCode = 'http-503';
      throw error;
    }
  });

  await assert.rejects(
    () => harness.run(),
    (error) => error instanceof HttpsError
      && error.code === 'unavailable'
      && /bounded automatic retries/u.test(error.message)
  );

  assert.equal(harness.metrics.webhookCalls.length, MAX_DISPATCH_ATTEMPTS);
  assert.equal(harness.metrics.failTransactions, MAX_DISPATCH_ATTEMPTS);
  // Every retry still received the preserved pendingPaths
  for (const call of harness.metrics.webhookCalls) {
    assert.deepEqual(call.paths, ['journal/beta', 'projects/alpha']);
  }
  assert.equal(harness.getState().status, 'failed');
  assert.equal(harness.getState().failureCode, 'http-503');
  assert.deepEqual(harness.getState().pendingPaths, ['journal/beta', 'projects/alpha']);
  assert.deepEqual(clock.sleeps, [400, 800]);
});
