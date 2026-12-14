import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildEnabledTotpConfig,
  hasExpectedTotpConfig,
  isOwnerSessionFresh,
  OWNER_SESSION_MAX_AGE_S
} from './auth-config.js';

test('TOTP project config enables global MFA and the provider', () => {
  const config = buildEnabledTotpConfig(undefined);
  assert.deepEqual(config, {
    state: 'ENABLED',
    providerConfigs: [{
      state: 'ENABLED',
      totpProviderConfig: { adjacentIntervals: 1 }
    }]
  });
  assert.equal(hasExpectedTotpConfig(config), true);
});

test('TOTP project config preserves other factors and replaces stale TOTP config', () => {
  const otherProvider = { state: 'ENABLED', futureProviderConfig: { mode: 'existing' } };
  const config = buildEnabledTotpConfig({
    state: 'DISABLED',
    factorIds: ['phone'],
    providerConfigs: [
      otherProvider,
      { state: 'DISABLED', totpProviderConfig: { adjacentIntervals: 5 } },
      { state: 'ENABLED', totpProviderConfig: { adjacentIntervals: 2 } }
    ]
  });

  assert.deepEqual(config.factorIds, ['phone']);
  assert.deepEqual(config.providerConfigs, [
    otherProvider,
    { state: 'ENABLED', totpProviderConfig: { adjacentIntervals: 1 } }
  ]);
  assert.notEqual(config.providerConfigs[0], otherProvider);
  assert.equal(hasExpectedTotpConfig(config), true);
});

test('TOTP verification fails when global or provider state drifts', () => {
  assert.equal(hasExpectedTotpConfig({
    state: 'DISABLED',
    providerConfigs: [{
      state: 'ENABLED',
      totpProviderConfig: { adjacentIntervals: 1 }
    }]
  }), false);
  assert.equal(hasExpectedTotpConfig({
    state: 'ENABLED',
    providerConfigs: [{
      state: 'DISABLED',
      totpProviderConfig: { adjacentIntervals: 1 }
    }]
  }), false);
});

test('an owner session older than the remembered-device limit is not fresh', () => {
  const nowMs = 1_800_000_000_000;
  const now = nowMs / 1000;
  assert.equal(isOwnerSessionFresh(now - 60, nowMs), true);
  assert.equal(isOwnerSessionFresh(now - OWNER_SESSION_MAX_AGE_S, nowMs), true);
  assert.equal(isOwnerSessionFresh(now - OWNER_SESSION_MAX_AGE_S - 1, nowMs), false);
  assert.equal(isOwnerSessionFresh(undefined, nowMs), false);
  assert.equal(isOwnerSessionFresh(String(now), nowMs), false);
});
