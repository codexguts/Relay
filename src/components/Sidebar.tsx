import { useMemo, useState } from 'react';
import {
  Hash,
  Lock,
  LogOut,
  MessageSquarePlus,
  Moon,
  Plus,
  Search,
  Settings,
  Sun,
  X,
} from 'lucide-react';
import type { Room, UserProfile } from '../types/chat';
import { formatSidebarTime, timestampToMillis } from '../utils/formatTime';
import { Avatar, getPresenceLabel } from './Avatar';

interface SidebarProps {
  currentProfile: UserProfile;
  channels: Room[];
  dmRooms: Room[];
  profilesMap: Map<string, UserProfile>;
  activeRoomId: string | null;
  lastReadMap: Record<string, number>;
  isDark: boolean;
  mobileOpen: boolean;
  onCloseMobile: () => void;
  onSelectRoom: (roomId: string) => void;
  onOpenCreateChannel: () => void;
  onOpenNewDm: () => void;
  onOpenSettings: () => void;
  onToggleTheme: () => void;
  onSignOut: () => void;
}

export function Sidebar({
  currentProfile,
  channels,
  dmRooms,
  profilesMap,
  activeRoomId,
  lastReadMap,
  isDark,
  mobileOpen,
  onCloseMobile,
  onSelectRoom,
  onOpenCreateChannel,
  onOpenNewDm,
  onOpenSettings,
  onToggleTheme,
  onSignOut,
}: SidebarProps) {
  const [filterText, setFilterText] = useState('');

  const normalizedFilter = filterText.trim().toLowerCase();

  const filteredChannels = useMemo(() => {
    if (!normalizedFilter) return channels;
    return channels.filter(
      (room) =>
        room.name.toLowerCase().includes(normalizedFilter) ||
        room.description.toLowerCase().includes(normalizedFilter),
    );
  }, [channels, normalizedFilter]);

  const filteredDms = useMemo(() => {
    return dmRooms
      .map((room) => {
        const peerUid =
          room.dmParticipantIds.find((id) => id !== currentProfile.uid) || '';
        const peerProfile = profilesMap.get(peerUid);
        const peerName = peerProfile?.displayName || 'Workspace Member';
        return { room, peerUid, peerProfile, peerName };
      })
      .filter(({ peerName, room }) => {
        if (!normalizedFilter) return true;
        return (
          peerName.toLowerCase().includes(normalizedFilter) ||
          room.lastMessageText.toLowerCase().includes(normalizedFilter)
        );
      });
  }, [dmRooms, currentProfile.uid, profilesMap, normalizedFilter]);

  const handleRoomClick = (roomId: string) => {
    onSelectRoom(roomId);
    onCloseMobile();
  };

  const sidebarBody = (
    <aside className="flex flex-col h-full w-[272px] bg-slate-50 dark:bg-slate-900 border-r border-slate-200 dark:border-slate-800 select-none">
      {/* Workspace top bar */}
      <div className="h-14 px-4 flex items-center justify-between border-b border-slate-200 dark:border-slate-800 shrink-0">
        <span
          className="text-base font-bold tracking-tight text-slate-900 dark:text-slate-100 whitespace-nowrap"
          style={{ fontFamily: 'var(--font-display)' }}
        >
          Relay
        </span>

        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={onToggleTheme}
            title={isDark ? 'Switch to light theme' : 'Switch to dark theme'}
            aria-label={isDark ? 'Switch to light theme' : 'Switch to dark theme'}
            className="p-1.5 rounded-md text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-200/70 dark:hover:bg-slate-800 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
          >
            {isDark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
          </button>

          <button
            type="button"
            onClick={onOpenNewDm}
            title="New direct message"
            aria-label="New direct message"
            className="p-1.5 rounded-md text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-200/70 dark:hover:bg-slate-800 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
          >
            <MessageSquarePlus className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={onCloseMobile}
            aria-label="Close navigation"
            className="lg:hidden p-1.5 rounded-md text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-200/70 dark:hover:bg-slate-800 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Filter input */}
      <div className="px-3 py-3 border-b border-slate-200/70 dark:border-slate-800/80 shrink-0">
        <div className="relative">
          <Search className="w-3.5 h-3.5 text-slate-400 dark:text-slate-500 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={filterText}
            onChange={(e) => setFilterText(e.target.value)}
            placeholder="Filter channels and people"
            aria-label="Filter channels and people"
            className="w-full pl-8 pr-7 py-1.5 text-xs rounded-md bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:border-blue-600 dark:focus:border-blue-500 transition-colors"
          />
          {filterText && (
            <button
              type="button"
              onClick={() => setFilterText('')}
              aria-label="Clear filter"
              className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Scrollable rooms list */}
      <div className="flex-1 overflow-y-auto px-2.5 py-3 space-y-6">
        {/* Channels section */}
        <section aria-label="Channels">
          <div className="flex items-center justify-between px-2 mb-1.5">
            <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
              Channels
            </span>
            <button
              type="button"
              onClick={onOpenCreateChannel}
              title="Create channel"
              aria-label="Create channel"
              className="p-1 rounded text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-200/70 dark:hover:bg-slate-800 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
            >
              <Plus className="w-3.5 h-3.5" />
            </button>
          </div>

          {filteredChannels.length === 0 ? (
            <div className="px-2 py-2 text-xs text-slate-500 dark:text-slate-400">
              {channels.length === 0 ? 'No channels yet.' : 'No matching channels.'}
            </div>
          ) : (
            <ul className="space-y-0.5">
              {filteredChannels.map((room) => {
                const isActive = room.id === activeRoomId;
                const lastMsgMs = timestampToMillis(room.lastMessageAt);
                const lastReadMs = lastReadMap[room.id] || 0;
                const hasUnread =
                  !isActive && Boolean(room.lastMessageText) && lastMsgMs > lastReadMs;

                return (
                  <li key={room.id}>
                    <button
                      type="button"
                      onClick={() => handleRoomClick(room.id)}
                      className={`w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 ${
                        isActive
                          ? 'bg-blue-600 text-white'
                          : 'text-slate-700 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-800/80'
                      }`}
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        {room.visibility === 'private' ? (
                          <Lock
                            className={`w-3.5 h-3.5 shrink-0 ${
                              isActive ? 'text-blue-100' : 'text-slate-400 dark:text-slate-500'
                            }`}
                          />
                        ) : (
                          <Hash
                            className={`w-3.5 h-3.5 shrink-0 ${
                              isActive ? 'text-blue-100' : 'text-slate-400 dark:text-slate-500'
                            }`}
                          />
                        )}
                        <span
                          className={`text-sm truncate ${
                            isActive || hasUnread ? 'font-semibold' : 'font-medium'
                          }`}
                        >
                          {room.name}
                        </span>
                      </div>

                      {room.lastMessageText && (
                        <span
                          className={`text-[11px] font-mono tabular-nums shrink-0 ${
                            isActive
                              ? 'text-blue-100'
                              : hasUnread
                                ? 'text-blue-600 dark:text-blue-400 font-medium'
                                : 'text-slate-400 dark:text-slate-500'
                          }`}
                        >
                          {formatSidebarTime(room.lastMessageAt)}
                        </span>
                      )}
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        {/* Direct Messages section */}
        <section aria-label="Direct messages">
          <div className="flex items-center justify-between px-2 mb-1.5">
            <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
              Direct Messages
            </span>
            <button
              type="button"
              onClick={onOpenNewDm}
              title="Start direct message"
              aria-label="Start direct message"
              className="p-1 rounded text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-200/70 dark:hover:bg-slate-800 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
            >
              <Plus className="w-3.5 h-3.5" />
            </button>
          </div>

          {filteredDms.length === 0 ? (
            <div className="px-2 py-2 text-xs text-slate-500 dark:text-slate-400">
              {dmRooms.length === 0
                ? 'Start a 1-on-1 message with a teammate.'
                : 'No matching conversations.'}
            </div>
          ) : (
            <ul className="space-y-0.5">
              {filteredDms.map(({ room, peerProfile, peerName }) => {
                const isActive = room.id === activeRoomId;
                const lastMsgMs = timestampToMillis(room.lastMessageAt);
                const lastReadMs = lastReadMap[room.id] || 0;
                const hasUnread =
                  !isActive && Boolean(room.lastMessageText) && lastMsgMs > lastReadMs;

                return (
                  <li key={room.id}>
                    <button
                      type="button"
                      onClick={() => handleRoomClick(room.id)}
                      className={`w-full flex items-center justify-between gap-2.5 px-2.5 py-2 rounded-lg text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 ${
                        isActive
                          ? 'bg-blue-600 text-white'
                          : 'text-slate-700 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-800/80'
                      }`}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <Avatar
                          name={peerName}
                          photoURL={peerProfile?.photoURL}
                          size="xs"
                          status={peerProfile?.status || 'offline'}
                          showStatus
                        />
                        <span
                          className={`text-sm truncate ${
                            isActive || hasUnread ? 'font-semibold' : 'font-medium'
                          }`}
                        >
                          {peerName}
                        </span>
                      </div>

                      {room.lastMessageText && (
                        <span
                          className={`text-[11px] font-mono tabular-nums shrink-0 ${
                            isActive
                              ? 'text-blue-100'
                              : hasUnread
                                ? 'text-blue-600 dark:text-blue-400 font-medium'
                                : 'text-slate-400 dark:text-slate-500'
                          }`}
                        >
                          {formatSidebarTime(room.lastMessageAt)}
                        </span>
                      )}
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      </div>

      {/* Bottom current user dock */}
      <div className="p-3 border-t border-slate-200 dark:border-slate-800 bg-white/80 dark:bg-slate-950/60 shrink-0">
        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={onOpenSettings}
            className="flex items-center gap-2.5 min-w-0 flex-1 p-1.5 -m-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
          >
            <Avatar
              name={currentProfile.displayName}
              photoURL={currentProfile.photoURL}
              size="sm"
              status={currentProfile.status}
              showStatus
            />
            <div className="min-w-0 flex-1">
              <div className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                {currentProfile.displayName}
              </div>
              <div className="text-xs text-slate-500 dark:text-slate-400 truncate">
                {getPresenceLabel(currentProfile.status)}
                {currentProfile.statusText ? ` · ${currentProfile.statusText}` : ''}
              </div>
            </div>
          </button>

          <div className="flex items-center gap-0.5 shrink-0">
            <button
              type="button"
              onClick={onOpenSettings}
              title="Profile & settings"
              aria-label="Profile & settings"
              className="p-1.5 rounded-md text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
            >
              <Settings className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={onSignOut}
              title="Sign out"
              aria-label="Sign out"
              className="p-1.5 rounded-md text-slate-500 dark:text-slate-400 hover:text-red-600 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-600"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>
    </aside>
  );

  return (
    <>
      {/* Desktop persistent sidebar */}
      <div className="hidden lg:block h-full shrink-0">{sidebarBody}</div>

      {/* Mobile slide-over drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-40 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-950/50 backdrop-blur-[1px]"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <div className="relative z-10 h-full">{sidebarBody}</div>
        </div>
      )}
    </>
  );
}
