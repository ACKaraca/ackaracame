import { ValidationError } from './validation.js';

export const ERROR_CATEGORIES = [
  'artikel',
  'hal',
  'fiil-yeri',
  'cekim',
  'edat',
  'yazim',
  'kelime',
  'diger'
];

const IMAGE_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);
const BASE64 = /^[A-Za-z0-9+/]+={0,2}$/u;
// eslint-disable-next-line no-control-regex
const CONTROL_CHARS = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F-\u009F‎‏‪-‮⁦-⁩]/u;
const MAX_IMAGES = 6;
const MAX_IMAGE_CHARS = 2_500_000;
// Callable bodies are capped at 10 MB; leave room for the JSON envelope.
const MAX_TOTAL_IMAGE_CHARS = 9_000_000;
const MAX_AUDIO_CHARS = 4_500_000;

const assertObject = (value, field) => {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new ValidationError(`${field} must be an object.`, field);
  }
};

const text = (value, field, max, { required = true } = {}) => {
  if (value === undefined || value === null || value === '') {
    if (required) throw new ValidationError(`${field} is required.`, field);
    return '';
  }
  if (typeof value !== 'string') throw new ValidationError(`${field} must be a string.`, field);
  const cleaned = value.replace(/\r\n?/gu, '\n').normalize('NFC').trim();
  if (CONTROL_CHARS.test(cleaned)) {
    throw new ValidationError(`${field} contains unsupported control characters.`, field);
  }
  if (cleaned.length > max || (required && cleaned.length === 0)) {
    throw new ValidationError(`${field} must be between 1 and ${max} characters.`, field);
  }
  return cleaned;
};

const base64 = (value, field, max) => {
  if (typeof value !== 'string' || value.length === 0 || value.length > max || !BASE64.test(value)) {
    throw new ValidationError(`${field} must be base64 data within the size limit.`, field);
  }
  return value;
};

export const validatePhotoCheck = (data) => {
  assertObject(data, 'request');
  if (!Array.isArray(data.images) || data.images.length < 1 || data.images.length > MAX_IMAGES) {
    throw new ValidationError(`images must hold 1 to ${MAX_IMAGES} photos.`, 'images');
  }
  let total = 0;
  const images = data.images.map((image, index) => {
    assertObject(image, `images[${index}]`);
    if (!IMAGE_TYPES.has(image.mediaType)) {
      throw new ValidationError(`images[${index}].mediaType is not supported.`, `images[${index}].mediaType`);
    }
    const encoded = base64(image.data, `images[${index}].data`, MAX_IMAGE_CHARS);
    total += encoded.length;
    return { mediaType: image.mediaType, data: encoded };
  });
  if (total > MAX_TOTAL_IMAGE_CHARS) {
    throw new ValidationError('images exceed the total size limit.', 'images');
  }
  return {
    unitTitle: text(data.unitTitle, 'unitTitle', 200),
    code: text(data.code, 'code', 40),
    prompt: text(data.prompt, 'prompt', 4000),
    answer: text(data.answer, 'answer', 8000, { required: false }),
    images
  };
};

export const validateSpeech = (data) => {
  assertObject(data, 'request');
  if (data.action === 'tts') {
    return { action: 'tts', text: text(data.text, 'text', 1500) };
  }
  if (data.action === 'feedback') {
    return {
      action: 'feedback',
      task: text(data.task, 'task', 1500),
      audioBase64: base64(data.audioBase64, 'audioBase64', MAX_AUDIO_CHARS)
    };
  }
  throw new ValidationError('action has an unsupported value.', 'action');
};

const str = (value, max) => (typeof value === 'string' ? value.slice(0, max) : '');
const DATE = /^\d{4}-\d{2}-\d{2}$/u;
const UNIT_ID = /^c[1-4]-u\d{2}$/u;

/**
 * Allow-listed view for visitors. Everything not named here stays private:
 * unit contents, cards, the error notebook and every check that is not
 * explicitly published (their existence and count included).
 */
export const projectPublicLearning = ({ units = [], days = [], checks = [] }) => ({
  units: units
    .filter((unit) => unit && UNIT_ID.test(unit.id) && (unit.startedAt || unit.completedAt))
    .map((unit) => ({ id: unit.id, done: Boolean(unit.completedAt) })),
  days: days
    .filter((day) => day && DATE.test(day.date) && Number.isInteger(day.minutes) && day.minutes > 0)
    .map((day) => ({ date: day.date, minutes: Math.min(day.minutes, 1440) })),
  writings: checks
    .filter((check) => check && check.isPublic === true)
    .map((check) => ({
      id: str(check.id, 100),
      unitId: str(check.unitId, 20),
      prompt: str(check.prompt, 4000),
      transcript: str(check.transcript, 20000),
      corrections: (Array.isArray(check.corrections) ? check.corrections : []).slice(0, 100).map((item) => ({
        wrong: str(item?.wrong, 600),
        correct: str(item?.correct, 600),
        category: ERROR_CATEGORIES.includes(item?.category) ? item.category : 'diger',
        note: str(item?.note, 600)
      })),
      createdAt: str(check.createdAt, 40)
    }))
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
});
