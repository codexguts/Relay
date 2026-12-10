/**
 * Validation constants synchronized verbatim with firebase-blueprint.json
 * and firestore.rules to guarantee defensive client-side payload integrity.
 */

export const ID_PATTERN = /^[a-zA-Z0-9_-]+$/;

export const SCHEMA_LIMITS = {
  ID_MIN: 1,
  ID_MAX: 128,
  EMAIL_MIN: 3,
  EMAIL_MAX: 320,
  DISPLAY_NAME_MIN: 1,
  DISPLAY_NAME_MAX: 60,
  PHOTO_URL_MAX: 500,
  STATUS_TEXT_MAX: 100,
  ROOM_NAME_MIN: 1,
  ROOM_NAME_MAX: 60,
  ROOM_DESCRIPTION_MAX: 200,
  LAST_MESSAGE_TEXT_MAX: 200,
  MESSAGE_TEXT_MIN: 1,
  MESSAGE_TEXT_MAX: 2000,
  REPLY_SNIPPET_MAX: 160,
} as const;

export function isValidId(value: string): boolean {
  return (
    value.length >= SCHEMA_LIMITS.ID_MIN &&
    value.length <= SCHEMA_LIMITS.ID_MAX &&
    ID_PATTERN.test(value)
  );
}

export function truncateSafe(value: string, maxLength: number): string {
  const trimmed = value.trim();
  if (trimmed.length <= maxLength) return trimmed;
  return trimmed.slice(0, maxLength).trimEnd();
}

export function sanitizeChannelName(raw: string): string {
  const cleaned = raw
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9\s_-]/g, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^[-_]+|[-_]+$/g, '');
  return cleaned.slice(0, SCHEMA_LIMITS.ROOM_NAME_MAX);
}

export function generateSafeId(prefix: string): string {
  const randomPart =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID().replace(/-/g, '').slice(0, 16)
      : `${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
  const candidate = `${prefix}_${randomPart}`.replace(/[^a-zA-Z0-9_-]/g, '');
  return candidate.slice(0, SCHEMA_LIMITS.ID_MAX);
}

export function buildDmRoomId(uidA: string, uidB: string): string {
  const sorted = [uidA, uidB].sort();
  return `dm_${sorted[0]}_${sorted[1]}`.slice(0, SCHEMA_LIMITS.ID_MAX);
}
