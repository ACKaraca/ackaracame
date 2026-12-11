const PRODUCTION_ORIGINS = [
  'https://ackaraca.me',
  'https://www.ackaraca.me'
];

const FIREBASE_PROJECT_ID_PATTERN = /^[a-z0-9-]+$/u;
const LOCALHOST_EMULATOR_ORIGIN_PATTERN = /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/u;

export const buildCallableCorsOrigins = ({ projectId, isEmulator = false } = {}) => {
  const origins = [...PRODUCTION_ORIGINS];

  if (typeof projectId === 'string' && FIREBASE_PROJECT_ID_PATTERN.test(projectId)) {
    origins.push(
      `https://${projectId}.web.app`,
      `https://${projectId}.firebaseapp.com`
    );
  }

  if (isEmulator === true) {
    origins.push(LOCALHOST_EMULATOR_ORIGIN_PATTERN);
  }

  return origins;
};
