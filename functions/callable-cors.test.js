import assert from 'node:assert/strict';
import test from 'node:test';
import { buildCallableCorsOrigins } from './callable-cors.js';

const matchesCorsOrigins = (origins, candidate) => origins.some((entry) => (
  typeof entry === 'string' ? entry === candidate : entry.test(candidate)
));

test('production CORS allowlist permits custom domain and pinned project hosting origins only', () => {
  const origins = buildCallableCorsOrigins({
    projectId: 'ackaraca-prod',
    isEmulator: false
  });

  assert.deepEqual(origins, [
    'https://ackaraca.me',
    'https://www.ackaraca.me',
    'https://ackaraca-prod.web.app',
    'https://ackaraca-prod.firebaseapp.com'
  ]);

  assert.equal(matchesCorsOrigins(origins, 'https://ackaraca.me'), true);
  assert.equal(matchesCorsOrigins(origins, 'https://www.ackaraca.me'), true);
  assert.equal(matchesCorsOrigins(origins, 'https://ackaraca-prod.web.app'), true);
  assert.equal(matchesCorsOrigins(origins, 'https://ackaraca-prod.firebaseapp.com'), true);

  assert.equal(matchesCorsOrigins(origins, 'https://unrelated-project-example.web.app'), false);
  assert.equal(matchesCorsOrigins(origins, 'https://unrelated-project-example.firebaseapp.com'), false);
  assert.equal(matchesCorsOrigins(origins, 'https://ackaraca-prod--preview-1.web.app'), false);
  assert.equal(matchesCorsOrigins(origins, 'https://evil.ackaraca.me'), false);
  assert.equal(matchesCorsOrigins(origins, 'http://ackaraca.me'), false);
  assert.equal(matchesCorsOrigins(origins, 'http://localhost'), false);
  assert.equal(matchesCorsOrigins(origins, 'http://localhost:5173'), false);
  assert.equal(matchesCorsOrigins(origins, 'http://localhost:9999'), false);
  assert.equal(matchesCorsOrigins(origins, 'http://127.0.0.1:5173'), false);
});

test('emulator mode permits localhost and 127.0.0.1 origins without loosening third-party hosting', () => {
  const origins = buildCallableCorsOrigins({
    projectId: 'ackaraca-prod',
    isEmulator: true
  });

  assert.equal(matchesCorsOrigins(origins, 'http://localhost'), true);
  assert.equal(matchesCorsOrigins(origins, 'http://localhost:5173'), true);
  assert.equal(matchesCorsOrigins(origins, 'http://127.0.0.1'), true);
  assert.equal(matchesCorsOrigins(origins, 'http://127.0.0.1:5173'), true);
  assert.equal(matchesCorsOrigins(origins, 'https://ackaraca.me'), true);
  assert.equal(matchesCorsOrigins(origins, 'https://ackaraca-prod.web.app'), true);

  assert.equal(matchesCorsOrigins(origins, 'https://unrelated-project-example.web.app'), false);
  assert.equal(matchesCorsOrigins(origins, 'https://unrelated-project-example.firebaseapp.com'), false);
  assert.equal(matchesCorsOrigins(origins, 'http://localhost.evil.com'), false);
  assert.equal(matchesCorsOrigins(origins, 'http://127.0.0.1.evil.com'), false);
  assert.equal(matchesCorsOrigins(origins, 'https://localhost:5173'), false);
});

test('unset or invalid projectId fails closed without adding wildcard Firebase Hosting origins', () => {
  const invalidProjectIds = [
    undefined,
    null,
    '',
    ' ',
    'Ackaraca-Prod',
    'ackaraca_prod',
    'ackaraca.prod',
    'ackaraca-prod/evil',
    'ackaraca-prod.*',
    ' ackaraca-prod '
  ];

  for (const projectId of invalidProjectIds) {
    const origins = buildCallableCorsOrigins({ projectId, isEmulator: false });
    assert.deepEqual(origins, [
      'https://ackaraca.me',
      'https://www.ackaraca.me'
    ]);
    assert.equal(matchesCorsOrigins(origins, 'https://ackaraca-prod.web.app'), false);
    assert.equal(matchesCorsOrigins(origins, 'https://unrelated-project-example.web.app'), false);
    assert.equal(matchesCorsOrigins(origins, 'https://unrelated-project-example.firebaseapp.com'), false);
  }

  assert.deepEqual(buildCallableCorsOrigins(), [
    'https://ackaraca.me',
    'https://www.ackaraca.me'
  ]);
});

test('non-boolean truthy isEmulator values do not enable localhost origins', () => {
  for (const isEmulator of ['true', 'false', 1, {}, []]) {
    const origins = buildCallableCorsOrigins({
      projectId: 'ackaraca-prod',
      isEmulator
    });
    assert.equal(matchesCorsOrigins(origins, 'http://localhost:5173'), false);
    assert.equal(matchesCorsOrigins(origins, 'http://127.0.0.1:5173'), false);
  }
});
