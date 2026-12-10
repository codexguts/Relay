import React, { useMemo, useState } from 'react';
import { Hash, Lock, Moon, Search, Sun, Trash2, X } from 'lucide-react';
import { sanitizeChannelName, SCHEMA_LIMITS } from '../lib/validation';
import type { PresenceStatus, Room, UserPrivate, UserProfile } from '../types/chat';
import { Avatar, getPresenceLabel } from './Avatar';

interface ModalShellProps {
  title: string;
  subtitle?: string;
  onClose: () => void;
  children: React.ReactNode;
}

function ModalShell({ title, subtitle, onClose, children }: ModalShellProps) {
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/55 backdrop-blur-[1px]"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className="w-full max-w-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl shadow-lg overflow-hidden"
      >
        <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-start justify-between gap-4">
          <div className="min-w-0">
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              {title}
            </h2>
            {subtitle && (
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                {subtitle}
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="p-1 rounded-md text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6">{children}</div>
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* Create / Edit Channel Modal                                                */
/* -------------------------------------------------------------------------- */

interface ChannelModalProps {
  mode: 'create' | 'edit';
  initialRoom?: Room | null;
  onClose: () => void;
  onSubmit: (values: {
    name: string;
    description: string;
    visibility: 'public' | 'private';
  }) => Promise<void>;
  onDelete?: () => Promise<void>;
}

export function ChannelModal({
  mode,
  initialRoom,
  onClose,
  onSubmit,
  onDelete,
}: ChannelModalProps) {
  const [name, setName] = useState(initialRoom?.name || '');
  const [description, setDescription] = useState(initialRoom?.description || '');
  const [visibility, setVisibility] = useState<'public' | 'private'>(
    initialRoom?.visibility === 'private' ? 'private' : 'public',
  );
  const [submitting, setSubmitting] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const previewSlug = sanitizeChannelName(name);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!previewSlug) {
      setError('Enter a channel name using letters or numbers.');
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      await onSubmit({ name: previewSlug, description, visibility });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save channel.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <ModalShell
      title={mode === 'create' ? 'Create Channel' : `Edit #${initialRoom?.name || ''}`}
      subtitle={
        mode === 'create'
          ? 'Channels organize team conversations by topic or project.'
          : 'Update channel details or visibility.'
      }
      onClose={onClose}
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="space-y-1.5">
          <label
            htmlFor="channel-name"
            className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
          >
            Channel name
          </label>
          <input
            id="channel-name"
            type="text"
            value={name}
            onChange={(e) => {
              setName(e.target.value);
              if (error) setError(null);
            }}
            placeholder="e.g. design-reviews"
            maxLength={SCHEMA_LIMITS.ROOM_NAME_MAX}
            autoFocus
            className="w-full px-3 py-2 text-sm rounded-lg bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:border-blue-600"
          />
          {name.trim() && (
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Channel handle:{' '}
              <span className="font-mono text-slate-700 dark:text-slate-300">
                #{previewSlug || 'invalid'}
              </span>
            </p>
          )}
        </div>

        <div className="space-y-1.5">
          <label
            htmlFor="channel-description"
            className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
          >
            Description
          </label>
          <textarea
            id="channel-description"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="What is this channel about?"
            rows={2}
            maxLength={SCHEMA_LIMITS.ROOM_DESCRIPTION_MAX}
            className="w-full px-3 py-2 text-sm rounded-lg bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:border-blue-600 resize-none"
          />
        </div>

        <div className="space-y-1.5">
          <span className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
            Visibility
          </span>
          <div className="grid grid-cols-2 gap-1 p-1 bg-slate-100 dark:bg-slate-950 rounded-lg border border-slate-200 dark:border-slate-800">
            <button
              type="button"
              onClick={() => setVisibility('public')}
              className={`inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                visibility === 'public'
                  ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-sm'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              <Hash className="w-3.5 h-3.5" />
              Public
            </button>
            <button
              type="button"
              onClick={() => setVisibility('private')}
              className={`inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                visibility === 'private'
                  ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-sm'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              <Lock className="w-3.5 h-3.5" />
              Private
            </button>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {visibility === 'public'
              ? 'Any signed-in teammate can find and join this channel.'
              : 'Only members invited by you can view or message in this channel.'}
          </p>
        </div>

        {error && (
          <p role="alert" className="text-xs text-red-600 dark:text-red-400">
            {error}
          </p>
        )}

        <div className="flex items-center justify-between gap-3 pt-2 border-t border-slate-200 dark:border-slate-800">
          {mode === 'edit' && onDelete ? (
            confirmDelete ? (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={submitting}
                  onClick={async () => {
                    setSubmitting(true);
                    try {
                      await onDelete();
                      onClose();
                    } finally {
                      setSubmitting(false);
                    }
                  }}
                  className="px-3 py-1.5 text-xs font-medium rounded-md bg-red-600 text-white hover:bg-red-700 whitespace-nowrap"
                >
                  Confirm Delete
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmDelete(false)}
                  className="text-xs text-slate-500 hover:text-slate-800 dark:hover:text-slate-200"
                >
                  Cancel
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmDelete(true)}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-red-600 dark:text-red-400 hover:underline whitespace-nowrap"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Delete channel
              </button>
            )
          ) : (
            <div />
          )}

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-medium rounded-lg text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors whitespace-nowrap"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting || !previewSlug}
              className="px-4 py-2 text-xs font-semibold rounded-lg bg-blue-600 text-white hover:bg-blue-700 disabled:opacity-50 transition-colors whitespace-nowrap"
            >
              {submitting
                ? 'Saving…'
                : mode === 'create'
                  ? 'Create Channel'
                  : 'Save Changes'}
            </button>
          </div>
        </div>
      </form>
    </ModalShell>
  );
}

/* -------------------------------------------------------------------------- */
/* New Direct Message Modal                                                   */
/* -------------------------------------------------------------------------- */

interface DirectMessageModalProps {
  currentProfile: UserProfile;
  directoryProfiles: UserProfile[];
  onClose: () => void;
  onSelectUser: (target: UserProfile) => Promise<void>;
}

export function DirectMessageModal({
  currentProfile,
  directoryProfiles,
  onClose,
  onSelectUser,
}: DirectMessageModalProps) {
  const [queryText, setQueryText] = useState('');
  const [openingUid, setOpeningUid] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const candidates = useMemo(() => {
    const q = queryText.trim().toLowerCase();
    return directoryProfiles
      .filter((p) => p.uid !== currentProfile.uid && p.isDiscoverable)
      .filter((p) => {
        if (!q) return true;
        return (
          p.displayName.toLowerCase().includes(q) ||
          p.statusText.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => a.displayName.localeCompare(b.displayName));
  }, [directoryProfiles, currentProfile.uid, queryText]);

  return (
    <ModalShell
      title="New Direct Message"
      subtitle="Select a discoverable teammate to start a real-time 1-on-1 chat."
      onClose={onClose}
    >
      <div className="space-y-4">
        <div className="relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={queryText}
            onChange={(e) => setQueryText(e.target.value)}
            placeholder="Search teammates by name"
            autoFocus
            className="w-full pl-9 pr-3 py-2 text-sm rounded-lg bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:border-blue-600"
          />
        </div>

        {error && (
          <p role="alert" className="text-xs text-red-600 dark:text-red-400">
            {error}
          </p>
        )}

        <div className="max-h-72 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800/80 border border-slate-200 dark:border-slate-800 rounded-lg">
          {candidates.length === 0 ? (
            <div className="p-6 text-center space-y-1.5">
              <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
                {queryText.trim()
                  ? 'No matching teammates found'
                  : 'No other teammates signed in yet'}
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                {queryText.trim()
                  ? 'Try a different name.'
                  : 'Share the app URL so another person can sign in with Google, and they will appear here immediately.'}
              </p>
            </div>
          ) : (
            candidates.map((person) => (
              <button
                key={person.uid}
                type="button"
                disabled={openingUid !== null}
                onClick={async () => {
                  setOpeningUid(person.uid);
                  setError(null);
                  try {
                    await onSelectUser(person);
                    onClose();
                  } catch (err) {
                    setError(
                      err instanceof Error
                        ? err.message
                        : 'Unable to open direct message.',
                    );
                  } finally {
                    setOpeningUid(null);
                  }
                }}
                className="w-full flex items-center justify-between gap-3 px-3.5 py-3 text-left hover:bg-slate-50 dark:hover:bg-slate-800/60 transition-colors disabled:opacity-60"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <Avatar
                    name={person.displayName}
                    photoURL={person.photoURL}
                    size="sm"
                    status={person.status}
                    showStatus
                  />
                  <div className="min-w-0">
                    <div className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate">
                      {person.displayName}
                    </div>
                    <div className="text-xs text-slate-500 dark:text-slate-400 truncate">
                      {getPresenceLabel(person.status)}
                      {person.statusText ? ` · ${person.statusText}` : ''}
                    </div>
                  </div>
                </div>
                <span className="text-xs font-medium text-blue-600 dark:text-blue-400 whitespace-nowrap shrink-0">
                  {openingUid === person.uid ? 'Opening…' : 'Message'}
                </span>
              </button>
            ))
          )}
        </div>
      </div>
    </ModalShell>
  );
}

/* -------------------------------------------------------------------------- */
/* Profile & Preferences Modal                                                */
/* -------------------------------------------------------------------------- */

interface ProfileSettingsModalProps {
  currentProfile: UserProfile;
  privateRecord: UserPrivate | null;
  isDark: boolean;
  onToggleTheme: () => void;
  onClose: () => void;
  onSave: (updates: {
    displayName: string;
    photoURL: string;
    status: PresenceStatus;
    statusText: string;
    isDiscoverable: boolean;
  }) => Promise<void>;
}

const PRESENCE_OPTIONS: Array<{ value: PresenceStatus; label: string }> = [
  { value: 'online', label: 'Online' },
  { value: 'away', label: 'Away' },
  { value: 'busy', label: 'Busy' },
];

export function ProfileSettingsModal({
  currentProfile,
  privateRecord,
  isDark,
  onToggleTheme,
  onClose,
  onSave,
}: ProfileSettingsModalProps) {
  const [displayName, setDisplayName] = useState(currentProfile.displayName);
  const [status, setStatus] = useState<PresenceStatus>(
    currentProfile.status === 'offline' ? 'online' : currentProfile.status,
  );
  const [statusText, setStatusText] = useState(currentProfile.statusText);
  const [isDiscoverable, setIsDiscoverable] = useState(currentProfile.isDiscoverable);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!displayName.trim()) {
      setError('Display name is required.');
      return;
    }
    setSaving(true);
    setError(null);
    try {
      await onSave({
        displayName: displayName.trim(),
        photoURL: currentProfile.photoURL,
        status,
        statusText: statusText.trim(),
        isDiscoverable,
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save profile.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <ModalShell
      title="Profile & Preferences"
      subtitle="Manage how you appear across channels and direct messages."
      onClose={onClose}
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="flex items-center gap-3 pb-3 border-b border-slate-200 dark:border-slate-800">
          <Avatar
            name={displayName || currentProfile.displayName}
            photoURL={currentProfile.photoURL}
            size="lg"
            status={status}
            showStatus
          />
          <div className="min-w-0">
            <div className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
              {displayName || currentProfile.displayName}
            </div>
            {privateRecord?.email && (
              <div className="text-xs text-slate-500 dark:text-slate-400 truncate">
                {privateRecord.email} · Private account
              </div>
            )}
          </div>
        </div>

        <div className="space-y-1.5">
          <label
            htmlFor="profile-display-name"
            className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
          >
            Display name
          </label>
          <input
            id="profile-display-name"
            type="text"
            value={displayName}
            onChange={(e) => setDisplayName(e.target.value)}
            maxLength={SCHEMA_LIMITS.DISPLAY_NAME_MAX}
            className="w-full px-3 py-2 text-sm rounded-lg bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 focus:outline-none focus:border-blue-600"
          />
        </div>

        <div className="space-y-1.5">
          <span className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
            Presence status
          </span>
          <div className="grid grid-cols-3 gap-1 p-1 bg-slate-100 dark:bg-slate-950 rounded-lg border border-slate-200 dark:border-slate-800">
            {PRESENCE_OPTIONS.map((opt) => (
              <button
                key={opt.value}
                type="button"
                onClick={() => setStatus(opt.value)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                  status === opt.value
                    ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-sm'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        <div className="space-y-1.5">
          <label
            htmlFor="profile-status-text"
            className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
          >
            Status note
          </label>
          <input
            id="profile-status-text"
            type="text"
            value={statusText}
            onChange={(e) => setStatusText(e.target.value)}
            placeholder="e.g. Reviewing Q4 specs"
            maxLength={SCHEMA_LIMITS.STATUS_TEXT_MAX}
            className="w-full px-3 py-2 text-sm rounded-lg bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:border-blue-600"
          />
        </div>

        <div className="flex items-center justify-between gap-4 py-2 border-t border-slate-200 dark:border-slate-800">
          <div>
            <div className="text-xs font-semibold text-slate-800 dark:text-slate-200">
              Directory visibility
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Allow teammates to find you for DMs and private channel invites.
            </p>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={isDiscoverable}
            onClick={() => setIsDiscoverable((prev) => !prev)}
            className={`relative inline-flex h-6 w-11 shrink-0 rounded-full transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 ${
              isDiscoverable ? 'bg-blue-600' : 'bg-slate-300 dark:bg-slate-700'
            }`}
          >
            <span
              className={`inline-block h-5 w-5 transform rounded-full bg-white shadow transition-transform mt-0.5 ${
                isDiscoverable ? 'translate-x-5.5' : 'translate-x-0.5'
              }`}
            />
          </button>
        </div>

        <div className="flex items-center justify-between gap-4 py-2 border-t border-slate-200 dark:border-slate-800">
          <div>
            <div className="text-xs font-semibold text-slate-800 dark:text-slate-200">
              Appearance
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Switch between light and dark workspace surfaces.
            </p>
          </div>
          <button
            type="button"
            onClick={onToggleTheme}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0"
          >
            {isDark ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
            {isDark ? 'Light mode' : 'Dark mode'}
          </button>
        </div>

        {error && (
          <p role="alert" className="text-xs text-red-600 dark:text-red-400">
            {error}
          </p>
        )}

        <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-200 dark:border-slate-800">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-xs font-medium rounded-lg text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={saving}
            className="px-4 py-2 text-xs font-semibold rounded-lg bg-blue-600 text-white hover:bg-blue-700 disabled:opacity-50 whitespace-nowrap"
          >
            {saving ? 'Saving…' : 'Save Changes'}
          </button>
        </div>
      </form>
    </ModalShell>
  );
}
