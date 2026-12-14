import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

test('the production Functions module loads with valid endpoint options', async () => {
  const endpoints = await import('./index.js');
  assert.deepEqual(Object.keys(endpoints).sort(), [
    'auditAdminMediaUploads',
    'auditInquiryWrites',
    'auditJournalWrites',
    'auditProjectWrites',
    'auditSiteSettingsWrites',
    'collectOrphanedMedia',
    'deletePromotedMedia',
    'dispatchAutomaticRebuilds',
    'getLatestSiteRebuildStatus',
    'getPublicLearningTrack',
    'getPublishedPafta',
    'getSiteRebuildStatus',
    'learningCheckPhotos',
    'learningSpeech',
    'promoteMedia',
    'requestSiteRebuild',
    'restrictUserCreation',
    'restrictUserSignIn',
    'seedContent',
    'submitInquiry'
  ]);
});

test('every admin callable awaits the owner-policy-backed admin check', () => {
  const source = fs.readFileSync(new URL('./index.js', import.meta.url), 'utf8');
  const calls = source.match(/assertVerifiedAdmin\(request\)/gu) || [];
  assert.equal(calls.length, 7);
  assert.equal((source.match(/await assertVerifiedAdmin\(request\)/gu) || []).length, calls.length);
  const start = source.indexOf('const assertVerifiedAdmin = async');
  assert(start >= 0);
  const check = source.slice(start, source.indexOf('\n};', start));
  assert.match(check, /db\.doc\(OWNER_POLICY_PATH\)\.get\(\)/u);
  assert.match(check, /!isOwnerSessionFresh\(token\?\.auth_time\)/u);
});

test('every function runs as the dedicated least-privilege service account', () => {
  const source = fs.readFileSync(new URL('./index.js', import.meta.url), 'utf8');
  const regions = (source.match(/region: FUNCTION_REGION,/gu) || []).length;
  assert(regions >= 13);
  assert.equal((source.match(/serviceAccount: FUNCTIONS_SERVICE_ACCOUNT,/gu) || []).length, regions);
});

test('the automatic dispatcher does not retry when the rebuild hook is unconfigured', () => {
  const source = fs.readFileSync(new URL('./index.js', import.meta.url), 'utf8');
  const start = source.indexOf('export const dispatchAutomaticRebuilds');
  const end = source.indexOf('export const auditAdminMediaUploads', start);
  assert(start >= 0 && end > start);
  const handler = source.slice(start, end);
  assert.match(handler, /error\.code === 'failed-precondition'/u);
  assert.match(handler, /console\.warn\('Automatic rebuild skipped/u);
});

test('the manual rebuild callable delegates to the shared dispatcher', () => {
  const source = fs.readFileSync(new URL('./index.js', import.meta.url), 'utf8');
  const start = source.indexOf('export const requestSiteRebuild');
  const end = source.indexOf('const readSiteRebuildStatus', start);
  assert(start >= 0 && end > start);
  const callableSource = source.slice(start, end);
  assert.match(callableSource, /await dispatchSiteRebuildQueue\(/u);
  assert.doesNotMatch(callableSource, /buildRebuildWebhookRequest|fetch\(/u);
  assert.equal((source.match(/const deadlineMs = Date\.now\(\) \+ REBUILD_WAIT_TIMEOUT_MS/gu) || []).length, 1);
});

test('public rate limits do not trust rawRequest.ip directly', () => {
  const source = fs.readFileSync(new URL('./index.js', import.meta.url), 'utf8');
  assert.match(source, /import \{ getRequestIp, rateLimitSubject \} from '\.\/request-ip\.js';/u);
  assert.doesNotMatch(source, /rawRequest\??\.ip\b/u);
  assert.doesNotMatch(source, /[^(]getRequestIp\(request\)/u);
});

const CALLABLE_EXPORT_NAMES = [
  'deletePromotedMedia',
  'getLatestSiteRebuildStatus',
  'getPublicLearningTrack',
  'getPublishedPafta',
  'getSiteRebuildStatus',
  'learningCheckPhotos',
  'learningSpeech',
  'promoteMedia',
  'requestSiteRebuild',
  'seedContent',
  'submitInquiry'
];

const probeCallableCorsInChild = ({ env, origins }) => {
  const indexModulePath = fileURLToPath(new URL('./index.js', import.meta.url));
  const script = `
    import http from 'node:http';
    import { pathToFileURL } from 'node:url';

    const mod = await import(pathToFileURL(process.env.TARGET_INDEX_MODULE).href);
    const names = JSON.parse(process.env.TARGET_CALLABLES);
    const origins = JSON.parse(process.env.TARGET_ORIGINS);
    const results = {};

    for (const name of names) {
      const handler = mod[name];
      if (typeof handler !== 'function') {
        throw new Error(\`Expected callable handler export: \${name}\`);
      }
      const server = http.createServer((req, res) => handler(req, res));
      await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
      const { port } = server.address();
      results[name] = {};
      try {
        for (const origin of origins) {
          const response = await fetch(\`http://127.0.0.1:\${port}/\`, {
            method: 'OPTIONS',
            headers: {
              Origin: origin,
              'Access-Control-Request-Method': 'POST'
            }
          });
          results[name][origin] = response.headers.get('access-control-allow-origin');
        }
      } finally {
        await new Promise((resolve) => server.close(resolve));
      }
    }

    process.stdout.write(JSON.stringify(results));
  `;

  const childEnv = {
    ...process.env,
    TARGET_INDEX_MODULE: indexModulePath,
    TARGET_CALLABLES: JSON.stringify(CALLABLE_EXPORT_NAMES),
    TARGET_ORIGINS: JSON.stringify(origins),
    ...env
  };
  if (env.FUNCTIONS_EMULATOR === undefined) {
    delete childEnv.FUNCTIONS_EMULATOR;
  }

  const stdout = execFileSync(process.execPath, ['--input-type=module', '-e', script], {
    env: childEnv,
    encoding: 'utf8'
  });
  return JSON.parse(stdout);
};

test('every callable function uses the shared callableCors allowlist', () => {
  const source = fs.readFileSync(new URL('./index.js', import.meta.url), 'utf8');
  const onCallMatches = source.match(/onCall\(\{/gu) || [];
  const corsMatches = source.match(/cors: callableCors,/gu) || [];
  assert.equal(onCallMatches.length, CALLABLE_EXPORT_NAMES.length);
  assert.equal(corsMatches.length, onCallMatches.length);
});

test('all exported callable endpoints enforce pinned CORS origins in production and emulator modes', () => {
  const productionResults = probeCallableCorsInChild({
    env: { GCLOUD_PROJECT: 'ackaraca-prod', FUNCTIONS_EMULATOR: undefined },
    origins: [
      'https://unrelated-project-example.web.app',
      'https://unrelated-project-example.firebaseapp.com',
      'http://localhost:9999',
      'http://localhost:5173',
      'http://127.0.0.1:5173',
      'https://ackaraca.me',
      'https://www.ackaraca.me',
      'https://ackaraca-prod.web.app',
      'https://ackaraca-prod.firebaseapp.com'
    ]
  });

  for (const name of CALLABLE_EXPORT_NAMES) {
    assert.equal(productionResults[name]['https://unrelated-project-example.web.app'], null, name);
    assert.equal(productionResults[name]['https://unrelated-project-example.firebaseapp.com'], null, name);
    assert.equal(productionResults[name]['http://localhost:9999'], null, name);
    assert.equal(productionResults[name]['http://localhost:5173'], null, name);
    assert.equal(productionResults[name]['http://127.0.0.1:5173'], null, name);
    assert.equal(productionResults[name]['https://ackaraca.me'], 'https://ackaraca.me', name);
    assert.equal(productionResults[name]['https://www.ackaraca.me'], 'https://www.ackaraca.me', name);
    assert.equal(productionResults[name]['https://ackaraca-prod.web.app'], 'https://ackaraca-prod.web.app', name);
    assert.equal(
      productionResults[name]['https://ackaraca-prod.firebaseapp.com'],
      'https://ackaraca-prod.firebaseapp.com',
      name
    );
  }

  const emulatorResults = probeCallableCorsInChild({
    env: { GCLOUD_PROJECT: 'ackaraca-prod', FUNCTIONS_EMULATOR: 'true' },
    origins: [
      'http://localhost:5173',
      'http://127.0.0.1:5173',
      'https://unrelated-project-example.web.app',
      'https://ackaraca.me'
    ]
  });

  for (const name of CALLABLE_EXPORT_NAMES) {
    assert.equal(emulatorResults[name]['http://localhost:5173'], 'http://localhost:5173', name);
    assert.equal(emulatorResults[name]['http://127.0.0.1:5173'], 'http://127.0.0.1:5173', name);
    assert.equal(emulatorResults[name]['https://unrelated-project-example.web.app'], null, name);
    assert.equal(emulatorResults[name]['https://ackaraca.me'], 'https://ackaraca.me', name);
  }
});
