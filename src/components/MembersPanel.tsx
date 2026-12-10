import { useMemo, useState } from 'react';
import { MessageSquare, UserMinus, UserPlus, X } from 'lucide-react';
import type { Room, RoomMember, UserProfile } from '../types/chat';
import { Avatar, getPresenceLabel } from './Avatar';

interface MembersPanelProps {
  activeRoom: Room;
  currentProfile: UserProfile;
  members: RoomMember[];
  directoryProfiles: UserProfile[];
  profilesMap: Map<string, UserProfile>;
  onClose: () => void;
  onStartDm: (targetProfile: UserProfile) => Promise<void>;
  onInviteMember: (targetProfile: UserProfile) => Promise<void>;
  onRemoveMember: (targetUid: string) => Promise<void>;
}

export function MembersPanel({
  activeRoom,
  currentProfile,
  members,
  directoryProfiles,
  profilesMap,
  onClose,
  onStartDm,
  onInviteMember,
  onRemoveMember,
}: MembersPanelProps) {
  const [showInvitePicker, setShowInvitePicker] = useState(false);
  const [busyUid, setBusyUid] = useState<string | null>(null);

  const isOwner = activeRoom.ownerId === currentProfile.uid;
  const canManageMembers =
    activeRoom.type === 'channel' && activeRoom.visibility === 'private' && isOwner;

  const memberUidSet = useMemo(() => new Set(members.map((m) => m.uid)), [members]);

  const invitableUsers = useMemo(
    () =>
      directoryProfiles.filter(
        (profile) => profile.isDiscoverable && !memberUidSet.has(profile.uid),
      ),
    [directoryProfiles, memberUidSet],
  );

  const sortedMembers = useMemo(() => {
    const order = { online: 0, busy: 1, away: 2, offline: 3 };
    return [...members].sort((a, b) => {
      if (a.role !== b.role) return a.role === 'owner' ? -1 : 1;
      const statusA = profilesMap.get(a.uid)?.status || 'offline';
      const statusB = profilesMap.get(b.uid)?.status || 'offline';
      if (order[statusA] !== order[statusB]) return order[statusA] - order[statusB];
      return a.displayName.localeCompare(b.displayName);
    });
  }, [members, profilesMap]);

  return (
    <aside className="w-[280px] h-full border-l border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900 flex flex-col shrink-0">
      <div className="h-14 px-4 flex items-center justify-between border-b border-slate-200 dark:border-slate-800 shrink-0">
        <span className="text-sm font-semibold text-slate-900 dark:text-slate-100">
          Details
        </span>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close details panel"
          className="p-1.5 rounded-md text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-200/70 dark:hover:bg-slate-800 transition-colors"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto p-4 space-y-6">
        {/* Room summary */}
        <section className="space-y-1.5">
          <div className="text-xs font-semibold text-slate-500 dark:text-slate-400">
            About
          </div>
          <p className="text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
            {activeRoom.type === 'dm'
              ? 'Private 1-on-1 direct conversation.'
              : activeRoom.description || 'No channel description set.'}
          </p>
          <div className="text-xs text-slate-500 dark:text-slate-400 pt-1">
            {activeRoom.visibility === 'public'
              ? 'Public channel'
              : activeRoom.visibility === 'private'
                ? 'Private channel'
                : 'Direct message'}
            <span aria-hidden="true"> · </span>
            <span className="tabular-nums">
              {members.length} {members.length === 1 ? 'member' : 'members'}
            </span>
          </div>
        </section>

        {/* Private channel invite panel */}
        {canManageMembers && (
          <section className="border-t border-slate-200 dark:border-slate-800 pt-4 space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                Invite People
              </span>
              <button
                type="button"
                onClick={() => setShowInvitePicker((prev) => !prev)}
                className="inline-flex items-center gap-1 text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline whitespace-nowrap"
              >
                <UserPlus className="w-3.5 h-3.5" />
                {showInvitePicker ? 'Done' : 'Add'}
              </button>
            </div>

            {showInvitePicker && (
              <div className="space-y-1.5">
                {invitableUsers.length === 0 ? (
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    All discoverable workspace members are already in this channel.
                  </p>
                ) : (
                  invitableUsers.map((user) => (
                    <div
                      key={user.uid}
                      className="flex items-center justify-between gap-2 py-1.5 px-2 rounded-lg bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <Avatar
                          name={user.displayName}
                          photoURL={user.photoURL}
                          size="xs"
                          status={user.status}
                          showStatus
                        />
                        <span className="text-xs font-medium text-slate-800 dark:text-slate-200 truncate">
                          {user.displayName}
                        </span>
                      </div>
                      <button
                        type="button"
                        disabled={busyUid === user.uid}
                        onClick={async () => {
                          setBusyUid(user.uid);
                          try {
                            await onInviteMember(user);
                          } finally {
                            setBusyUid(null);
                          }
                        }}
                        className="px-2 py-1 text-xs font-medium rounded bg-blue-600 text-white hover:bg-blue-700 disabled:opacity-50 whitespace-nowrap shrink-0"
                      >
                        {busyUid === user.uid ? 'Adding…' : 'Invite'}
                      </button>
                    </div>
                  ))
                )}
              </div>
            )}
          </section>
        )}

        {/* Members roster */}
        <section className="border-t border-slate-200 dark:border-slate-800 pt-4 space-y-2.5">
          <div className="text-xs font-semibold text-slate-500 dark:text-slate-400">
            Members
          </div>

          <ul className="space-y-1">
            {sortedMembers.map((member) => {
              const liveProfile = profilesMap.get(member.uid);
              const name = liveProfile?.displayName || member.displayName;
              const photo = liveProfile?.photoURL ?? member.photoURL;
              const status = liveProfile?.status || 'offline';
              const isSelf = member.uid === currentProfile.uid;

              return (
                <li
                  key={member.uid}
                  className="group flex items-center justify-between gap-2 py-1.5 px-2 -mx-2 rounded-lg hover:bg-slate-200/50 dark:hover:bg-slate-800/60 transition-colors"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <Avatar
                      name={name}
                      photoURL={photo}
                      size="sm"
                      status={status}
                      showStatus
                    />
                    <div className="min-w-0">
                      <div className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate">
                        {name}
                        {isSelf && (
                          <span className="text-xs font-normal text-slate-500 dark:text-slate-400">
                            {' '}
                            (you)
                          </span>
                        )}
                      </div>
                      <div className="text-xs text-slate-500 dark:text-slate-400 truncate">
                        {getPresenceLabel(status)}
                        {member.role === 'owner' && activeRoom.type === 'channel' && (
                          <span> · Owner</span>
                        )}
                      </div>
                    </div>
                  </div>

                  {!isSelf && (
                    <div className="flex items-center gap-0.5 shrink-0 opacity-0 group-hover:opacity-100 focus-within:opacity-100 transition-opacity">
                      {liveProfile && liveProfile.isDiscoverable && activeRoom.type === 'channel' && (
                        <button
                          type="button"
                          onClick={() => void onStartDm(liveProfile)}
                          title={`Message ${name}`}
                          aria-label={`Message ${name}`}
                          className="p-1.5 rounded text-slate-500 dark:text-slate-400 hover:text-blue-600 dark:hover:text-blue-400 hover:bg-white dark:hover:bg-slate-900 transition-colors"
                        >
                          <MessageSquare className="w-3.5 h-3.5" />
                        </button>
                      )}
                      {isOwner && activeRoom.type === 'channel' && (
                        <button
                          type="button"
                          disabled={busyUid === member.uid}
                          onClick={async () => {
                            setBusyUid(member.uid);
                            try {
                              await onRemoveMember(member.uid);
                            } finally {
                              setBusyUid(null);
                            }
                          }}
                          title={`Remove ${name}`}
                          aria-label={`Remove ${name}`}
                          className="p-1.5 rounded text-slate-500 dark:text-slate-400 hover:text-red-600 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 transition-colors"
                        >
                          <UserMinus className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        </section>
      </div>
    </aside>
  );
}
