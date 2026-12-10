import type { Timestamp } from 'firebase/firestore';

export function timestampToDate(ts: Timestamp | null | undefined): Date | null {
  if (!ts) return null;
  if (typeof ts.toDate === 'function') {
    return ts.toDate();
  }
  return null;
}

export function timestampToMillis(ts: Timestamp | null | undefined): number {
  const date = timestampToDate(ts);
  return date ? date.getTime() : 0;
}

export function formatMessageTime(ts: Timestamp | null | undefined): string {
  const date = timestampToDate(ts);
  if (!date) return 'Sending…';
  return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

export function formatSidebarTime(ts: Timestamp | null | undefined): string {
  const date = timestampToDate(ts);
  if (!date) return '';
  const now = new Date();
  const isToday =
    date.getFullYear() === now.getFullYear() &&
    date.getMonth() === now.getMonth() &&
    date.getDate() === now.getDate();

  if (isToday) {
    return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  }

  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  const isYesterday =
    date.getFullYear() === yesterday.getFullYear() &&
    date.getMonth() === yesterday.getMonth() &&
    date.getDate() === yesterday.getDate();

  if (isYesterday) return 'Yesterday';

  return date.toLocaleDateString([], { month: 'short', day: 'numeric' });
}

export function formatDateDivider(ts: Timestamp | null | undefined): string {
  const date = timestampToDate(ts);
  if (!date) return 'Today';
  const now = new Date();
  const isToday =
    date.getFullYear() === now.getFullYear() &&
    date.getMonth() === now.getMonth() &&
    date.getDate() === now.getDate();

  if (isToday) return 'Today';

  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  const isYesterday =
    date.getFullYear() === yesterday.getFullYear() &&
    date.getMonth() === yesterday.getMonth() &&
    date.getDate() === yesterday.getDate();

  if (isYesterday) return 'Yesterday';

  return date.toLocaleDateString([], {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
    year: date.getFullYear() !== now.getFullYear() ? 'numeric' : undefined,
  });
}

export function getDayKey(ts: Timestamp | null | undefined): string {
  const date = timestampToDate(ts) || new Date();
  return `${date.getFullYear()}-${date.getMonth()}-${date.getDate()}`;
}
