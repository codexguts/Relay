import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  CornerUpLeft,
  Edit3,
  Hash,
  Lock,
  LogOut,
  Menu,
  MessageSquare,
  Plus,
  Search,
  SendHorizontal,
  SlidersHorizontal,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import { SCHEMA_LIMITS } from '../lib/validation';
import type { ChatMessage, Room, RoomMember, UserProfile } from '../types/chat';
import {
  formatDateDivider,
  formatMessageTime,
  getDayKey,
  timestampToMillis,
} from '../utils/formatTime';
import { Avatar, getPresenceLabel } from './Avatar';

interface MessageAreaProps {
  currentProfile: UserProfile;
  activeRoom: Room | null;
  peerProfile: UserProfile | null;
  isMember: boolean;
  checkingMembership: boolean;
  messages: ChatMessage[];
  loadingMessages: boolean;
  members: RoomMember[];
  profilesMap: Map<string, UserProfile>;
  showMembersPanel: boolean;
  hasAnyRooms: boolean;
  actionBusy: boolean;
  onOpenMobileSidebar: () => void;
  onToggleMembersPanel: () => void;
  onOpenEditChannel: () => void;
  onOpenCreateChannel: () => void;
  onOpenNewDm: () => void;
  onCreateStarterChannels: () => Promise<void>;
  onJoinChannel: () => Promise<void>;
  onLeaveChannel: () => Promise<void>;
  onSendMessage: (
    text: string,
    replyTo: { id: string; authorName: string; snippet: string } | null,
  ) => Promise<void>;
  onEditMessage: (messageId: string, newText: string) => Promise<void>;
  onDeleteMessage: (messageId: string) => Promise<void>;
  onTypingChange: (isTyping: boolean) => void;
}

export function MessageArea({
  currentProfile,
  activeRoom,
  peerProfile,
  isMember,
  checkingMembership,
  messages,
  loadingMessages,
  members,
  profilesMap,
  showMembersPanel,
  hasAnyRooms,
  actionBusy,
  onOpenMobileSidebar,
  onToggleMembersPanel,
  onOpenEditChannel,
  onOpenCreateChannel,
  onOpenNewDm,
  onCreateStarterChannels,
  onJoinChannel,
  onLeaveChannel,
  onSendMessage,
  onEditMessage,
  onDeleteMessage,
  onTypingChange,
}: MessageAreaProps) {
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const [sendError, setSendError] = useState<string | null>(null);
  const [replyTarget, setReplyTarget] = useState<ChatMessage | null>(null);
  const [editingMessageId, setEditingMessageId] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState('');
  const [savingEdit, setSavingEdit] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [confirmLeave, setConfirmLeave] = useState(false);

  const bottomAnchorRef = useRef<HTMLDivElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const isTypingRef = useRef(false);
  const typingIdleTimerRef = useRef<number | null>(null);

  // Reset transient composer state on room switch
  useEffect(() => {
    setDraft('');
    setReplyTarget(null);
    setEditingMessageId(null);
    setConfirmDeleteId(null);
    setSearchQuery('');
    setSearchOpen(false);
    setSendError(null);
    setConfirmLeave(false);

    if (typingIdleTimerRef.current) {
      window.clearTimeout(typingIdleTimerRef.current);
      typingIdleTimerRef.current = null;
    }
    if (isTypingRef.current) {
      isTypingRef.current = false;
      onTypingChange(false);
    }
  }, [activeRoom?.id, onTypingChange]);

  // Clear typing timer on unmount
  useEffect(() => {
    return () => {
      if (typingIdleTimerRef.current) {
        window.clearTimeout(typingIdleTimerRef.current);
      }
      if (isTypingRef.current) {
        isTypingRef.current = false;
        onTypingChange(false);
      }
    };
  }, [onTypingChange]);

  const filteredMessages = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return messages;
    return messages.filter(
      (m) =>
        m.text.toLowerCase().includes(q) ||
        m.authorName.toLowerCase().includes(q),
    );
  }, [messages, searchQuery]);

  // Auto-scroll to latest message when not searching
  useEffect(() => {
    if (!searchQuery.trim() && bottomAnchorRef.current) {
      bottomAnchorRef.current.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages.length, activeRoom?.id, searchQuery]);

  // Active typing teammates (filter out stale typing flags older than 15s)
  const typingNames = useMemo(() => {
    const now = Date.now();
    return members
      .filter((m) => {
        if (m.uid === currentProfile.uid || !m.isTyping) return false;
        const updatedMs = timestampToMillis(m.updatedAt);
        return updatedMs === 0 || now - updatedMs < 15_000;
      })
      .map((m) => profilesMap.get(m.uid)?.displayName || m.displayName);
  }, [members, currentProfile.uid, profilesMap]);

  const handleDraftChange = (value: string) => {
    setDraft(value);
    if (sendError) setSendError(null);

    if (!isMember || !activeRoom) return;

    const hasText = value.trim().length > 0;
    if (hasText && !isTypingRef.current) {
      isTypingRef.current = true;
      onTypingChange(true);
    }

    if (typingIdleTimerRef.current) {
      window.clearTimeout(typingIdleTimerRef.current);
    }

    if (hasText) {
      typingIdleTimerRef.current = window.setTimeout(() => {
        if (isTypingRef.current) {
          isTypingRef.current = false;
          onTypingChange(false);
        }
      }, 3000);
    } else if (isTypingRef.current) {
      isTypingRef.current = false;
      onTypingChange(false);
    }
  };

  const handleSubmit = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const trimmed = draft.trim();
    if (!trimmed || sending || !isMember || !activeRoom) return;

    if (trimmed.length > SCHEMA_LIMITS.MESSAGE_TEXT_MAX) {
      setSendError(`Messages must be ${SCHEMA_LIMITS.MESSAGE_TEXT_MAX} characters or fewer.`);
      return;
    }

    setSending(true);
    setSendError(null);
    if (typingIdleTimerRef.current) {
      window.clearTimeout(typingIdleTimerRef.current);
      typingIdleTimerRef.current = null;
    }
    if (isTypingRef.current) {
      isTypingRef.current = false;
      onTypingChange(false);
    }

    const replyPayload = replyTarget
      ? {
          id: replyTarget.id,
          authorName:
            profilesMap.get(replyTarget.authorId)?.displayName || replyTarget.authorName,
          snippet: replyTarget.text.slice(0, SCHEMA_LIMITS.REPLY_SNIPPET_MAX),
        }
      : null;

    setDraft('');
    setReplyTarget(null);

    try {
      await onSendMessage(trimmed, replyPayload);
      textareaRef.current?.focus();
    } catch (error) {
      setDraft(trimmed);
      setSendError(error instanceof Error ? error.message : 'Unable to send message.');
    } finally {
      setSending(false);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      void handleSubmit();
    }
  };

  const startEdit = (msg: ChatMessage) => {
    setEditingMessageId(msg.id);
    setEditDraft(msg.text);
    setConfirmDeleteId(null);
  };

  const commitEdit = async (messageId: string) => {
    const trimmed = editDraft.trim();
    if (!trimmed || savingEdit) return;
    setSavingEdit(true);
    try {
      await onEditMessage(messageId, trimmed);
      setEditingMessageId(null);
      setEditDraft('');
    } finally {
      setSavingEdit(false);
    }
  };

  const scrollToMessage = (messageId: string) => {
    const el = document.getElementById(`msg-${messageId}`);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  };

  // Empty workspace state (no room selected yet)
  if (!activeRoom) {
    return (
      <div className="flex-1 flex flex-col min-w-0 bg-white dark:bg-slate-950">
        <header className="h-14 px-4 lg:px-6 flex items-center justify-between border-b border-slate-200 dark:border-slate-800 shrink-0">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={onOpenMobileSidebar}
              aria-label="Open navigation"
              className="lg:hidden p-1.5 rounded-md text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              <Menu className="w-5 h-5" />
            </button>
            <span className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Workspace
            </span>
          </div>
        </header>

        <div className="flex-1 flex items-center justify-center p-8">
          <div className="max-w-md w-full space-y-6 text-center">
            <div className="w-12 h-12 rounded-xl bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex items-center justify-center mx-auto text-slate-700 dark:text-slate-300">
              <MessageSquare className="w-5 h-5" />
            </div>

            <div className="space-y-2">
              <h1 className="text-xl font-semibold text-slate-900 dark:text-slate-100 text-balance">
                {hasAnyRooms ? 'Select a conversation to begin' : 'Set up your first chat channels'}
              </h1>
              <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                {hasAnyRooms
                  ? 'Choose a channel or direct message from the sidebar, or create a new room.'
                  : 'Create a custom channel, add a set of starter channels, or message a teammate directly.'}
              </p>
            </div>

            <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
              {!hasAnyRooms && (
                <button
                  type="button"
                  disabled={actionBusy}
                  onClick={onCreateStarterChannels}
                  className="px-4 py-2 text-sm font-medium rounded-lg bg-blue-600 text-white hover:bg-blue-700 disabled:opacity-60 transition-colors whitespace-nowrap shrink-0"
                >
                  {actionBusy ? 'Creating channels…' : 'Create Starter Channels'}
                </button>
              )}
              <button
                type="button"
                onClick={onOpenCreateChannel}
                className={`inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 ${
                  hasAnyRooms
                    ? 'bg-blue-600 text-white hover:bg-blue-700'
                    : 'bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200 border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800'
                }`}
              >
                <Plus className="w-4 h-4" />
                Create Channel
              </button>
              <button
                type="button"
                onClick={onOpenNewDm}
                className="px-4 py-2 text-sm font-medium rounded-lg bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200 border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0"
              >
                New Direct Message
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  const isChannel = activeRoom.type === 'channel';
  const isOwner = activeRoom.ownerId === currentProfile.uid;
  const headerTitle = isChannel
    ? activeRoom.name
    : peerProfile?.displayName || 'Direct Message';

  return (
    <div className="flex-1 flex flex-col min-w-0 h-full bg-white dark:bg-slate-950">
      {/* Room header */}
      <header className="h-14 px-4 lg:px-6 flex items-center justify-between gap-4 border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 shrink-0">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={onOpenMobileSidebar}
            aria-label="Open navigation"
            className="lg:hidden p-1.5 -ml-1.5 rounded-md text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <Menu className="w-5 h-5" />
          </button>

          {isChannel ? (
            <div className="w-7 h-7 rounded-md bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex items-center justify-center text-slate-600 dark:text-slate-400 shrink-0">
              {activeRoom.visibility === 'private' ? (
                <Lock className="w-3.5 h-3.5" />
              ) : (
                <Hash className="w-3.5 h-3.5" />
              )}
            </div>
          ) : (
            <Avatar
              name={headerTitle}
              photoURL={peerProfile?.photoURL}
              size="sm"
              status={peerProfile?.status || 'offline'}
              showStatus
            />
          )}

          <div className="min-w-0">
            <div className="flex items-center gap-2 min-w-0">
              <h1 className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                {headerTitle}
              </h1>
              <span className="hidden sm:inline text-xs text-slate-500 dark:text-slate-400 truncate">
                {isChannel ? (
                  <>
                    <span aria-hidden="true">· </span>
                    {activeRoom.visibility === 'private' ? 'Private channel' : 'Public channel'}
                    {isMember && (
                      <>
                        <span aria-hidden="true"> · </span>
                        <span className="tabular-nums">
                          {members.length} {members.length === 1 ? 'member' : 'members'}
                        </span>
                      </>
                    )}
                  </>
                ) : (
                  <>
                    <span aria-hidden="true">· </span>
                    {getPresenceLabel(peerProfile?.status || 'offline')}
                    {peerProfile?.statusText ? ` · ${peerProfile.statusText}` : ''}
                  </>
                )}
              </span>
            </div>
            {isChannel && activeRoom.description && (
              <p className="text-xs text-slate-500 dark:text-slate-400 truncate max-w-xl">
                {activeRoom.description}
              </p>
            )}
          </div>
        </div>

        {/* Right header actions */}
        <div className="flex items-center gap-1.5 shrink-0">
          {isMember && (
            <>
              {searchOpen ? (
                <div className="relative flex items-center">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 pointer-events-none" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search messages"
                    aria-label="Search messages in room"
                    autoFocus
                    className="w-40 sm:w-52 pl-8 pr-7 py-1.5 text-xs rounded-md bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:border-blue-600"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      setSearchQuery('');
                      setSearchOpen(false);
                    }}
                    aria-label="Close message search"
                    className="absolute right-2 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setSearchOpen(true)}
                  title="Search messages"
                  aria-label="Search messages"
                  className="p-2 rounded-md text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
                >
                  <Search className="w-4 h-4" />
                </button>
              )}

              {isChannel && isOwner && (
                <button
                  type="button"
                  onClick={onOpenEditChannel}
                  title="Channel settings"
                  aria-label="Channel settings"
                  className="p-2 rounded-md text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
                >
                  <SlidersHorizontal className="w-4 h-4" />
                </button>
              )}

              {isChannel && !isOwner && (
                confirmLeave ? (
                  <div className="flex items-center gap-1 bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-md px-2 py-1">
                    <span className="text-xs text-slate-700 dark:text-slate-300 whitespace-nowrap">
                      Leave?
                    </span>
                    <button
                      type="button"
                      onClick={async () => {
                        setConfirmLeave(false);
                        await onLeaveChannel();
                      }}
                      className="text-xs font-medium text-red-600 dark:text-red-400 hover:underline px-1 whitespace-nowrap"
                    >
                      Yes
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmLeave(false)}
                      className="text-xs text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 px-1 whitespace-nowrap"
                    >
                      No
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmLeave(true)}
                    title="Leave channel"
                    aria-label="Leave channel"
                    className="p-2 rounded-md text-slate-500 dark:text-slate-400 hover:text-red-600 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-600"
                  >
                    <LogOut className="w-4 h-4" />
                  </button>
                )
              )}

              <button
                type="button"
                onClick={onToggleMembersPanel}
                title={showMembersPanel ? 'Hide room details' : 'Show room details'}
                aria-label={showMembersPanel ? 'Hide room details' : 'Show room details'}
                className={`p-2 rounded-md transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 ${
                  showMembersPanel
                    ? 'bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-slate-100'
                    : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                <Users className="w-4 h-4" />
              </button>
            </>
          )}
        </div>
      </header>

      {/* Main viewport: Checking membership / Join gate / Messages */}
      {checkingMembership ? (
        <div className="flex-1 p-6 space-y-5 overflow-hidden">
          {[0, 1, 2, 3].map((idx) => (
            <div key={idx} className="flex items-start gap-3 animate-pulse">
              <div className="w-9 h-9 rounded-lg bg-slate-200 dark:bg-slate-800 shrink-0" />
              <div className="space-y-2 flex-1 max-w-lg">
                <div className="h-3.5 w-32 bg-slate-200 dark:bg-slate-800 rounded" />
                <div className="h-4 w-full bg-slate-100 dark:bg-slate-900 rounded" />
              </div>
            </div>
          ))}
        </div>
      ) : !isMember ? (
        <div className="flex-1 flex items-center justify-center p-8">
          <div className="max-w-md w-full border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4 bg-slate-50/60 dark:bg-slate-900/50">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex items-center justify-center text-slate-700 dark:text-slate-300">
                <Hash className="w-4 h-4" />
              </div>
              <div>
                <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                  #{activeRoom.name}
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Public channel · Membership required to read and post
                </p>
              </div>
            </div>

            {activeRoom.description && (
              <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                {activeRoom.description}
              </p>
            )}

            <div className="pt-1">
              <button
                type="button"
                disabled={actionBusy}
                onClick={onJoinChannel}
                className="px-4 py-2 text-sm font-medium rounded-lg bg-blue-600 text-white hover:bg-blue-700 disabled:opacity-60 transition-colors whitespace-nowrap"
              >
                {actionBusy ? 'Joining channel…' : `Join #${activeRoom.name}`}
              </button>
            </div>
          </div>
        </div>
      ) : (
        <>
          {/* Message feed */}
          <div className="flex-1 overflow-y-auto px-4 lg:px-8 py-6">
            {loadingMessages ? (
              <div className="space-y-5">
                {[0, 1, 2, 3, 4].map((idx) => (
                  <div key={idx} className="flex items-start gap-3 animate-pulse">
                    <div className="w-9 h-9 rounded-lg bg-slate-200 dark:bg-slate-800 shrink-0" />
                    <div className="space-y-2 flex-1 max-w-xl">
                      <div className="h-3.5 w-36 bg-slate-200 dark:bg-slate-800 rounded" />
                      <div className="h-4 w-full bg-slate-100 dark:bg-slate-900 rounded" />
                    </div>
                  </div>
                ))}
              </div>
            ) : filteredMessages.length === 0 ? (
              <div className="h-full flex flex-col justify-end pb-6 max-w-xl">
                <div className="space-y-2">
                  <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
                    {searchQuery.trim()
                      ? `No messages matching "${searchQuery.trim()}"`
                      : isChannel
                        ? `Welcome to #${activeRoom.name}`
                        : `Start a conversation with ${headerTitle}`}
                  </h2>
                  <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                    {searchQuery.trim()
                      ? 'Try another keyword or clear the search bar to see the full conversation.'
                      : isChannel
                        ? activeRoom.description ||
                          'This is the beginning of the channel. Send the first message below.'
                        : 'Messages here are private between you and this teammate and sync in real time.'}
                  </p>
                </div>
              </div>
            ) : (
              <div className="max-w-4xl space-y-1">
                {filteredMessages.map((msg, index) => {
                  const prevMsg = index > 0 ? filteredMessages[index - 1] : null;
                  const currentDay = getDayKey(msg.createdAt);
                  const prevDay = prevMsg ? getDayKey(prevMsg.createdAt) : null;
                  const showDateDivider = currentDay !== prevDay;

                  const timeDiffMs =
                    prevMsg && !showDateDivider
                      ? Math.abs(
                          timestampToMillis(msg.createdAt) -
                            timestampToMillis(prevMsg.createdAt),
                        )
                      : Number.POSITIVE_INFINITY;
                  const isGrouped =
                    Boolean(prevMsg) &&
                    !showDateDivider &&
                    !msg.replyToId &&
                    prevMsg?.authorId === msg.authorId &&
                    timeDiffMs < 5 * 60 * 1000;

                  const liveAuthor = profilesMap.get(msg.authorId);
                  const displayAuthorName = liveAuthor?.displayName || msg.authorName;
                  const displayAuthorPhoto = liveAuthor?.photoURL ?? msg.authorPhotoURL;
                  const isOwnMessage = msg.authorId === currentProfile.uid;
                  const canDelete = isOwnMessage || (isChannel && isOwner);
                  const isEditing = editingMessageId === msg.id;
                  const isConfirmingDelete = confirmDeleteId === msg.id;

                  return (
                    <React.Fragment key={msg.id}>
                      {showDateDivider && (
                        <div className="flex items-center gap-4 py-4">
                          <div className="flex-1 h-px bg-slate-200 dark:bg-slate-800" />
                          <span className="text-xs font-medium text-slate-500 dark:text-slate-400 whitespace-nowrap">
                            {formatDateDivider(msg.createdAt)}
                          </span>
                          <div className="flex-1 h-px bg-slate-200 dark:bg-slate-800" />
                        </div>
                      )}

                      <article
                        id={`msg-${msg.id}`}
                        className={`group relative flex items-start gap-3 px-3 -mx-3 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-900/60 transition-colors ${
                          isGrouped ? 'py-0.5' : 'pt-2.5 pb-1'
                        }`}
                      >
                        {/* Avatar column */}
                        <div className="w-9 shrink-0 flex justify-center">
                          {!isGrouped ? (
                            <Avatar
                              name={displayAuthorName}
                              photoURL={displayAuthorPhoto}
                              size="md"
                              status={liveAuthor?.status}
                              showStatus={Boolean(liveAuthor)}
                            />
                          ) : (
                            <span className="text-[11px] font-mono tabular-nums text-slate-400 dark:text-slate-600 opacity-0 group-hover:opacity-100 transition-opacity pt-1">
                              {formatMessageTime(msg.createdAt)}
                            </span>
                          )}
                        </div>

                        {/* Content column */}
                        <div className="min-w-0 flex-1">
                          {!isGrouped && (
                            <div className="flex items-baseline gap-2 mb-0.5">
                              <span className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                                {displayAuthorName}
                              </span>
                              <span className="text-xs font-mono tabular-nums text-slate-400 dark:text-slate-500 whitespace-nowrap">
                                {formatMessageTime(msg.createdAt)}
                              </span>
                              {msg.edited && (
                                <span className="text-xs text-slate-400 dark:text-slate-500">
                                  · edited
                                </span>
                              )}
                            </div>
                          )}

                          {/* Quoted reply reference */}
                          {msg.replyToId && (
                            <button
                              type="button"
                              onClick={() => scrollToMessage(msg.replyToId)}
                              className="mb-1.5 w-full max-w-xl text-left flex items-center gap-2 px-2.5 py-1.5 rounded-md bg-slate-100/80 dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700 transition-colors"
                            >
                              <CornerUpLeft className="w-3 h-3 text-slate-400 shrink-0" />
                              <span className="text-xs font-medium text-slate-700 dark:text-slate-300 whitespace-nowrap shrink-0">
                                {msg.replyToAuthorName}
                              </span>
                              <span className="text-xs text-slate-500 dark:text-slate-400 truncate">
                                {msg.replyToSnippet}
                              </span>
                            </button>
                          )}

                          {/* Message body or inline editor */}
                          {isEditing ? (
                            <div className="mt-1 space-y-2 max-w-2xl">
                              <textarea
                                value={editDraft}
                                onChange={(e) => setEditDraft(e.target.value)}
                                onKeyDown={(e) => {
                                  if (e.key === 'Enter' && !e.shiftKey) {
                                    e.preventDefault();
                                    void commitEdit(msg.id);
                                  } else if (e.key === 'Escape') {
                                    setEditingMessageId(null);
                                  }
                                }}
                                rows={2}
                                maxLength={SCHEMA_LIMITS.MESSAGE_TEXT_MAX}
                                autoFocus
                                className="w-full px-3 py-2 text-sm rounded-lg bg-white dark:bg-slate-900 border border-blue-600 text-slate-900 dark:text-slate-100 focus:outline-none resize-none"
                              />
                              <div className="flex items-center gap-2">
                                <button
                                  type="button"
                                  disabled={savingEdit || !editDraft.trim()}
                                  onClick={() => void commitEdit(msg.id)}
                                  className="inline-flex items-center gap-1 px-3 py-1 text-xs font-medium rounded-md bg-blue-600 text-white hover:bg-blue-700 disabled:opacity-50 whitespace-nowrap"
                                >
                                  <Check className="w-3.5 h-3.5" />
                                  {savingEdit ? 'Saving…' : 'Save'}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setEditingMessageId(null)}
                                  className="px-3 py-1 text-xs font-medium rounded-md text-slate-600 dark:text-slate-400 hover:bg-slate-200/70 dark:hover:bg-slate-800 whitespace-nowrap"
                                >
                                  Cancel
                                </button>
                              </div>
                            </div>
                          ) : (
                            <p className="text-[15px] leading-relaxed text-slate-800 dark:text-slate-200 whitespace-pre-wrap break-words max-w-[72ch]">
                              {msg.text}
                              {isGrouped && msg.edited && (
                                <span className="ml-1.5 text-xs text-slate-400 dark:text-slate-500">
                                  (edited)
                                </span>
                              )}
                            </p>
                          )}

                          {/* Inline delete confirmation */}
                          {isConfirmingDelete && (
                            <div className="mt-2 inline-flex items-center gap-2 px-3 py-1.5 rounded-md bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-900 text-xs">
                              <span className="text-red-700 dark:text-red-300">
                                Delete this message?
                              </span>
                              <button
                                type="button"
                                onClick={async () => {
                                  setConfirmDeleteId(null);
                                  await onDeleteMessage(msg.id);
                                }}
                                className="font-semibold text-red-700 dark:text-red-300 hover:underline whitespace-nowrap"
                              >
                                Delete
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(null)}
                                className="text-slate-600 dark:text-slate-400 hover:underline whitespace-nowrap"
                              >
                                Cancel
                              </button>
                            </div>
                          )}
                        </div>

                        {/* Hover action toolbar */}
                        {!isEditing && !isConfirmingDelete && (
                          <div className="opacity-0 group-hover:opacity-100 focus-within:opacity-100 transition-opacity flex items-center gap-0.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-md p-0.5 shadow-sm shrink-0">
                            <button
                              type="button"
                              onClick={() => {
                                setReplyTarget(msg);
                                textareaRef.current?.focus();
                              }}
                              title="Reply"
                              aria-label="Reply to message"
                              className="p-1.5 rounded text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                            >
                              <CornerUpLeft className="w-3.5 h-3.5" />
                            </button>
                            {isOwnMessage && (
                              <button
                                type="button"
                                onClick={() => startEdit(msg)}
                                title="Edit"
                                aria-label="Edit message"
                                className="p-1.5 rounded text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                              >
                                <Edit3 className="w-3.5 h-3.5" />
                              </button>
                            )}
                            {canDelete && (
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(msg.id)}
                                title="Delete"
                                aria-label="Delete message"
                                className="p-1.5 rounded text-slate-500 dark:text-slate-400 hover:text-red-600 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 transition-colors"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        )}
                      </article>
                    </React.Fragment>
                  );
                })}
                <div ref={bottomAnchorRef} />
              </div>
            )}
          </div>

          {/* Live typing indicator + Composer */}
          <div className="px-4 lg:px-8 pb-4 pt-1 shrink-0 bg-white dark:bg-slate-950">
            <div className="max-w-4xl">
              {/* Real-time typing indicator */}
              <div className="h-5 flex items-center text-xs text-slate-500 dark:text-slate-400 px-1">
                {typingNames.length > 0 && (
                  <span>
                    {typingNames.length === 1
                      ? `${typingNames[0]} is typing…`
                      : typingNames.length === 2
                        ? `${typingNames[0]} and ${typingNames[1]} are typing…`
                        : `${typingNames[0]} and ${typingNames.length - 1} others are typing…`}
                  </span>
                )}
              </div>

              {/* Active reply banner */}
              {replyTarget && (
                <div className="mb-2 flex items-center justify-between gap-3 px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xs">
                  <div className="flex items-center gap-2 min-w-0">
                    <CornerUpLeft className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400 shrink-0" />
                    <span className="font-medium text-slate-700 dark:text-slate-300 whitespace-nowrap">
                      Replying to{' '}
                      {profilesMap.get(replyTarget.authorId)?.displayName ||
                        replyTarget.authorName}
                    </span>
                    <span className="text-slate-500 dark:text-slate-400 truncate">
                      {replyTarget.text}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setReplyTarget(null)}
                    aria-label="Cancel reply"
                    className="p-0.5 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 shrink-0"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}

              {sendError && (
                <div className="mb-2 text-xs text-red-600 dark:text-red-400 px-1">
                  {sendError}
                </div>
              )}

              <form
                onSubmit={handleSubmit}
                className="flex items-end gap-2 p-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900 focus-within:border-blue-600 dark:focus-within:border-blue-500 focus-within:bg-white dark:focus-within:bg-slate-950 transition-colors"
              >
                <textarea
                  ref={textareaRef}
                  value={draft}
                  onChange={(e) => handleDraftChange(e.target.value)}
                  onKeyDown={handleKeyDown}
                  placeholder={
                    isChannel ? `Message #${activeRoom.name}` : `Message ${headerTitle}`
                  }
                  rows={1}
                  maxLength={SCHEMA_LIMITS.MESSAGE_TEXT_MAX}
                  aria-label="Message input"
                  className="flex-1 max-h-40 min-h-[38px] px-2 py-1.5 text-sm bg-transparent text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none resize-none leading-relaxed"
                />

                <div className="flex items-center gap-2 shrink-0 pb-0.5">
                  {draft.length > SCHEMA_LIMITS.MESSAGE_TEXT_MAX - 250 && (
                    <span
                      className={`text-[11px] font-mono tabular-nums ${
                        draft.length >= SCHEMA_LIMITS.MESSAGE_TEXT_MAX
                          ? 'text-red-600 dark:text-red-400'
                          : 'text-slate-400 dark:text-slate-500'
                      }`}
                    >
                      {draft.length}/{SCHEMA_LIMITS.MESSAGE_TEXT_MAX}
                    </span>
                  )}

                  <button
                    type="submit"
                    disabled={!draft.trim() || sending}
                    aria-label="Send message"
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg bg-blue-600 text-white hover:bg-blue-700 disabled:opacity-40 disabled:cursor-not-allowed transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
                  >
                    <SendHorizontal className="w-3.5 h-3.5" />
                    Send
                  </button>
                </div>
              </form>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
