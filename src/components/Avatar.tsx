import { useState } from 'react';
import type { PresenceStatus } from '../types/chat';

interface AvatarProps {
  name: string;
  photoURL?: string;
  size?: 'xs' | 'sm' | 'md' | 'lg';
  status?: PresenceStatus;
  showStatus?: boolean;
}

const SIZE_CLASSES: Record<NonNullable<AvatarProps['size']>, string> = {
  xs: 'w-6 h-6 text-[11px]',
  sm: 'w-8 h-8 text-xs',
  md: 'w-9 h-9 text-sm',
  lg: 'w-12 h-12 text-base',
};

const DOT_SIZES: Record<NonNullable<AvatarProps['size']>, string> = {
  xs: 'w-2 h-2',
  sm: 'w-2.5 h-2.5',
  md: 'w-2.5 h-2.5',
  lg: 'w-3 h-3',
};

const STATUS_DOT_COLOR: Record<PresenceStatus, string> = {
  online: 'bg-green-600 dark:bg-green-500',
  away: 'bg-amber-600 dark:bg-amber-500',
  busy: 'bg-red-600 dark:bg-red-500',
  offline: 'bg-slate-400 dark:bg-slate-600',
};

const STATUS_LABELS: Record<PresenceStatus, string> = {
  online: 'Online',
  away: 'Away',
  busy: 'Busy',
  offline: 'Offline',
};

const MONOGRAM_PALETTE = [
  'bg-blue-100 text-blue-800 dark:bg-blue-950 dark:text-blue-200',
  'bg-slate-200 text-slate-800 dark:bg-slate-800 dark:text-slate-200',
  'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200',
  'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-200',
  'bg-indigo-100 text-indigo-800 dark:bg-indigo-950 dark:text-indigo-200',
  'bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-200',
];

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '?';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

function getToneIndex(name: string): number {
  let hash = 0;
  for (let i = 0; i < name.length; i += 1) {
    hash = (hash * 31 + name.charCodeAt(i)) >>> 0;
  }
  return hash % MONOGRAM_PALETTE.length;
}

export function Avatar({
  name,
  photoURL,
  size = 'md',
  status,
  showStatus = false,
}: AvatarProps) {
  const [imgFailed, setImgFailed] = useState(false);
  const showImage = Boolean(photoURL && !imgFailed);
  const toneClass = MONOGRAM_PALETTE[getToneIndex(name || 'User')];

  return (
    <div className="relative inline-flex shrink-0">
      {showImage ? (
        <img
          src={photoURL}
          alt={name}
          referrerPolicy="no-referrer"
          onError={() => setImgFailed(true)}
          className={`${SIZE_CLASSES[size]} rounded-lg object-cover border border-slate-200/80 dark:border-slate-700/80 bg-slate-100 dark:bg-slate-800`}
        />
      ) : (
        <div
          aria-label={name}
          className={`${SIZE_CLASSES[size]} ${toneClass} rounded-lg font-medium flex items-center justify-center select-none border border-black/5 dark:border-white/5`}
        >
          {getInitials(name)}
        </div>
      )}

      {showStatus && status && (
        <span
          title={STATUS_LABELS[status]}
          aria-label={STATUS_LABELS[status]}
          className={`absolute -bottom-0.5 -right-0.5 ${DOT_SIZES[size]} ${STATUS_DOT_COLOR[status]} rounded-full ring-2 ring-white dark:ring-slate-900`}
        />
      )}
    </div>
  );
}

export function getPresenceLabel(status: PresenceStatus): string {
  return STATUS_LABELS[status];
}
