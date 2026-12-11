export const AUTOMATIC_DEBOUNCE_CEILING_MS = 180 * 1000;
export const WAIT_BACKOFF_INITIAL_MS = 500;
export const WAIT_BACKOFF_MAX_MS = 5_000;
export const WAIT_BACKOFF_JITTER_RATIO = 0.2;
export const LEASE_RENEWAL_SAFETY_MARGIN_MS = 5_000;

const safeRevision = (value) => (
  Number.isSafeInteger(value) && value >= 0 ? value : 0
);

export const computeWaitBackoffMs = ({
  attempt,
  nowMs,
  deadlineMs,
  leaseExpiresAtMs = null,
  random = Math.random
}) => {
  const clampedAttempt = Math.max(0, Math.min(attempt, 10));
  const baseMs = Math.min(WAIT_BACKOFF_MAX_MS, WAIT_BACKOFF_INITIAL_MS * (2 ** clampedAttempt));
  const jitterMultiplier = (1 - WAIT_BACKOFF_JITTER_RATIO)
    + (random() * WAIT_BACKOFF_JITTER_RATIO * 2);
  let sleepMs = Math.round(baseMs * jitterMultiplier);
  const remainingDeadlineMs = Math.max(0, deadlineMs - nowMs);
  sleepMs = Math.min(sleepMs, remainingDeadlineMs);
  if (Number.isFinite(leaseExpiresAtMs) && leaseExpiresAtMs > nowMs) {
    sleepMs = Math.min(sleepMs, leaseExpiresAtMs - nowMs);
  }
  return Math.max(0, sleepMs);
};

export const computeDebounceFenceSleepMs = ({
  nowMs,
  dispatchNotBeforeAtMs,
  deadlineMs,
  leaseExpiresAtMs,
  leaseRenewalMarginMs = LEASE_RENEWAL_SAFETY_MARGIN_MS
}) => {
  const untilFenceMs = Math.max(0, dispatchNotBeforeAtMs - nowMs);
  const untilDeadlineMs = Math.max(0, deadlineMs - nowMs);
  const hasLease = Number.isFinite(leaseExpiresAtMs) && leaseExpiresAtMs > 0;
  const untilLeaseMarginMs = hasLease
    ? Math.max(0, leaseExpiresAtMs - nowMs - leaseRenewalMarginMs)
    : Number.POSITIVE_INFINITY;
  const sleepMs = Math.max(0, Math.min(untilFenceMs, untilDeadlineMs, untilLeaseMarginMs));
  const needsLeaseRenewal = hasLease
    && untilLeaseMarginMs < untilFenceMs
    && untilLeaseMarginMs <= untilDeadlineMs;
  return { sleepMs, needsLeaseRenewal };
};

export const runAutomaticRebuildDebounce = async ({
  readSignal,
  dispatch,
  debounceDeadlineMs,
  now = Date.now,
  sleep
}) => {
  let targetRevision = 0;
  while (now() < debounceDeadlineMs) {
    const state = await readSignal();
    if (!state) return { status: 'missing', targetRevision };
    const { requestedRevision, notBeforeAtMs } = state;
    if (
      !Number.isSafeInteger(requestedRevision)
      || requestedRevision < 1
      || !Number.isFinite(notBeforeAtMs)
    ) {
      throw new Error('The automatic rebuild dispatch signal is malformed.');
    }
    targetRevision = Math.max(targetRevision, requestedRevision);
    const nowMs = now();
    const remainingDebounceMs = notBeforeAtMs - nowMs;
    if (remainingDebounceMs > 0) {
      const sleepMs = Math.min(remainingDebounceMs, Math.max(0, debounceDeadlineMs - nowMs));
      if (sleepMs > 0) await sleep(sleepMs);
      continue;
    }
    await dispatch({ targetRevision });
    return { status: 'dispatched', targetRevision };
  }
  throw new Error('The automatic rebuild debounce window did not become quiet.');
};

export const runSiteRebuildDispatchLoop = async ({
  targetRevision,
  dispatcherId,
  ownsDispatcher: initialOwnsDispatcher = false,
  deadlineMs,
  maxDispatchAttempts = 3,
  leaseRenewalMarginMs = LEASE_RENEWAL_SAFETY_MARGIN_MS,
  readQueueState,
  claimDispatcher,
  beginDispatch,
  sendWebhook,
  failDispatch,
  completeDispatch,
  onDispatchFailed = () => {},
  onDispatchCompleted = async () => {},
  createUnavailableError = (message) => new Error(message),
  createDeadlineExceededError = (message) => new Error(message),
  now = Date.now,
  sleep,
  random = Math.random
}) => {
  let ownsDispatcher = Boolean(initialOwnsDispatcher);
  let acceptedRevision = 0;
  let dispatchAttempts = 0;
  let waitAttempt = 0;

  while (now() < deadlineMs) {
    if (!ownsDispatcher) {
      const current = await readQueueState();
      const readNowMs = now();
      if (!current) {
        const sleepMs = computeWaitBackoffMs({
          attempt: waitAttempt,
          nowMs: readNowMs,
          deadlineMs,
          random
        });
        waitAttempt += 1;
        if (sleepMs > 0) await sleep(sleepMs);
        continue;
      }
      const lastDispatchedRevision = safeRevision(current.lastDispatchedRevision);
      if (lastDispatchedRevision >= targetRevision) {
        acceptedRevision = Math.max(acceptedRevision, lastDispatchedRevision);
        break;
      }
      const activeOtherDispatcher = current.status === 'dispatching'
        && typeof current.dispatcherId === 'string'
        && current.dispatcherId.length > 0
        && current.dispatcherId !== dispatcherId
        && current.leaseExpiresAtMs > readNowMs;
      if (activeOtherDispatcher) {
        const sleepMs = computeWaitBackoffMs({
          attempt: waitAttempt,
          nowMs: readNowMs,
          deadlineMs,
          leaseExpiresAtMs: current.leaseExpiresAtMs,
          random
        });
        waitAttempt += 1;
        if (sleepMs > 0) await sleep(sleepMs);
        continue;
      }

      const claim = await claimDispatcher({ nowMs: now() });
      if (claim.outcome === 'hook-accepted') {
        acceptedRevision = Math.max(acceptedRevision, claim.acceptedRevision);
        break;
      }
      if (claim.outcome === 'waiting') {
        const sleepMs = computeWaitBackoffMs({
          attempt: waitAttempt,
          nowMs: now(),
          deadlineMs,
          leaseExpiresAtMs: claim.leaseExpiresAtMs,
          random
        });
        waitAttempt += 1;
        if (sleepMs > 0) await sleep(sleepMs);
        continue;
      }
      ownsDispatcher = true;
      waitAttempt = 0;
    }

    const beginResult = await beginDispatch({ nowMs: now() });
    if (beginResult.outcome === 'already-dispatched') {
      acceptedRevision = Math.max(acceptedRevision, beginResult.acceptedRevision);
      break;
    }
    if (beginResult.outcome === 'debounced') {
      const { sleepMs, needsLeaseRenewal } = computeDebounceFenceSleepMs({
        nowMs: now(),
        dispatchNotBeforeAtMs: beginResult.dispatchNotBeforeAtMs,
        deadlineMs,
        leaseExpiresAtMs: beginResult.leaseExpiresAtMs,
        leaseRenewalMarginMs
      });
      if (sleepMs > 0) await sleep(sleepMs);
      if (needsLeaseRenewal) {
        ownsDispatcher = false;
      }
      continue;
    }
    if (beginResult.outcome !== 'dispatched') {
      ownsDispatcher = false;
      continue;
    }

    const { dispatch } = beginResult;
    let response;
    try {
      response = await sendWebhook(dispatch);
    } catch (error) {
      const failureCode = error?.failureCode
        || (error?.name === 'TimeoutError' ? 'timeout' : 'network-error');
      await failDispatch({ dispatch, failureCode }).catch(() => undefined);
      onDispatchFailed({ failureCode, dispatch });
      dispatchAttempts += 1;
      ownsDispatcher = false;
      if (dispatchAttempts >= maxDispatchAttempts) {
        const latest = await readQueueState().catch(() => null);
        if (latest) {
          acceptedRevision = Math.max(acceptedRevision, safeRevision(latest.lastDispatchedRevision));
          if (acceptedRevision >= targetRevision) break;
        }
        throw createUnavailableError(
          'The rebuild hook failed after bounded automatic retries.'
        );
      }
      const retrySleepMs = Math.min(
        400 * (2 ** (dispatchAttempts - 1)),
        Math.max(0, deadlineMs - now())
      );
      if (retrySleepMs > 0) await sleep(retrySleepMs);
      continue;
    }

    const completion = await completeDispatch({
      dispatch,
      responseStatus: response.status,
      nowMs: now()
    });
    acceptedRevision = Math.max(acceptedRevision, dispatch.revision);
    await onDispatchCompleted({ dispatch, responseStatus: response.status });
    ownsDispatcher = Boolean(completion.ownsDispatcher);
    if (!ownsDispatcher && acceptedRevision >= targetRevision) break;
  }

  if (acceptedRevision < targetRevision) {
    throw createDeadlineExceededError(
      'The rebuild request was preserved but hook acceptance was not confirmed in time.'
    );
  }
  return { acceptedRevision };
};
