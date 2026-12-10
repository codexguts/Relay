import { useCallback, useEffect, useMemo, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, type User } from 'firebase/auth';
import {
  collection,
  doc,
  getDoc,
  limit,
  onSnapshot,
  orderBy,
  query,
  where,
} from 'firebase/firestore';
import { AuthScreen } from './components/AuthScreen';
import { MembersPanel } from './components/MembersPanel';
import { MessageArea } from './components/MessageArea';
import {
  ChannelModal,
  DirectMessageModal,
  ProfileSettingsModal,
} from './components/Modals';
import { Sidebar } from './components/Sidebar';
import {
  auth,
  db,
  googleProvider,
  handleFirestoreError,
  OperationType,
} from './lib/firebase';
import {
  createChannel,
  createStarterChannels,
  deleteChannel,
  deleteMessage,
  editMessage,
  inviteMemberToPrivateChannel,
  joinPublicChannel,
  leaveChannel,
  openOrCreateDirectMessage,
  removeMemberFromChannel,
  sendMessage,
  setTypingState,
  syncMemberProfileInRoom,
  syncUserAccountAndProfile,
  updateChannelDetails,
  updatePresenceStatus,
  updateUserProfile,
} from './services/chatService';
import type {
  ChatMessage,
  MembershipIndex,
  Room,
  RoomMember,
  UserPrivate,
  UserProfile,
} from './types/chat';
import { timestampToMillis } from './utils/formatTime';

function getRoomIdFromHash(): string | null {
  const hash = window.location.hash;
  if (!hash.startsWith('#room=')) return null;
  const candidate = decodeURIComponent(hash.slice('#room='.length)).trim();
  return candidate || null;
}

function getInitialTheme(): boolean {
  try {
    const saved = window.localStorage.getItem('relay_theme');
    if (saved === 'dark') return true;
    if (saved === 'light') return false;
  } catch {
    // Ignore storage access errors
  }
  return false;
}

export default function App() {
  // Theme state synced to <html class="dark">
  const [isDark, setIsDark] = useState<boolean>(getInitialTheme);
  useEffect(() => {
    const root = document.documentElement;
    if (isDark) {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    try {
      window.localStorage.setItem('relay_theme', isDark ? 'dark' : 'light');
    } catch {
      // Ignore storage access errors
    }
  }, [isDark]);

  // Surface asynchronous listener errors to ErrorBoundary
  const [fatalError, setFatalError] = useState<Error | null>(null);
  if (fatalError) {
    throw fatalError;
  }

  // Auth readiness state
  const [authReady, setAuthReady] = useState(false);
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [currentProfile, setCurrentProfile] = useState<UserProfile | null>(null);
  const [privateRecord, setPrivateRecord] = useState<UserPrivate | null>(null);
  const [signingIn, setSigningIn] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [bootstrappingProfile, setBootstrappingProfile] = useState(false);

  // Workspace live data
  const [publicChannels, setPublicChannels] = useState<Room[]>([]);
  const [ownedRooms, setOwnedRooms] = useState<Room[]>([]);
  const [invitedPrivateRooms, setInvitedPrivateRooms] = useState<Room[]>([]);
  const [dmRooms, setDmRooms] = useState<Room[]>([]);
  const [directoryProfiles, setDirectoryProfiles] = useState<UserProfile[]>([]);

  // Active room state
  const [activeRoomId, setActiveRoomId] = useState<string | null>(getRoomIdFromHash);
  const [isMember, setIsMember] = useState(false);
  const [checkingMembership, setCheckingMembership] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [loadingMessages, setLoadingMessages] = useState(false);
  const [roomMembers, setRoomMembers] = useState<RoomMember[]>([]);

  // UI controls & modals
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  const [showMembersPanel, setShowMembersPanel] = useState(true);
  const [channelModalMode, setChannelModalMode] = useState<'create' | 'edit' | null>(null);
  const [showDmModal, setShowDmModal] = useState(false);
  const [showSettingsModal, setShowSettingsModal] = useState(false);
  const [actionBusy, setActionBusy] = useState(false);
  const [lastReadMap, setLastReadMap] = useState<Record<string, number>>({});

  const uid = firebaseUser?.uid ?? null;

  // Load persisted unread timestamps when user changes
  useEffect(() => {
    if (!uid) {
      setLastReadMap({});
      return;
    }
    try {
      const raw = window.localStorage.getItem(`relay_last_read_${uid}`);
      if (raw) {
        setLastReadMap(JSON.parse(raw) as Record<string, number>);
      }
    } catch {
      setLastReadMap({});
    }
  }, [uid]);

  const markRoomRead = useCallback(
    (roomId: string) => {
      if (!uid) return;
      const now = Date.now();
      setLastReadMap((prev) => {
        const next = { ...prev, [roomId]: now };
        try {
          window.localStorage.setItem(`relay_last_read_${uid}`, JSON.stringify(next));
        } catch {
          // Ignore storage errors
        }
        return next;
      });
    },
    [uid],
  );

  // 1. Auth readiness subscription
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      setFirebaseUser(user);
      setAuthReady(true);

      if (!user) {
        setCurrentProfile(null);
        setPrivateRecord(null);
        setPublicChannels([]);
        setOwnedRooms([]);
        setInvitedPrivateRooms([]);
        setDmRooms([]);
        setDirectoryProfiles([]);
        setMessages([]);
        setRoomMembers([]);
        setIsMember(false);
        return;
      }

      setBootstrappingProfile(true);
      try {
        const synced = await syncUserAccountAndProfile(user);
        setPrivateRecord(synced.privateRecord);
        setCurrentProfile(synced.profile);
      } catch (error) {
        setFatalError(error instanceof Error ? error : new Error(String(error)));
      } finally {
        setBootstrappingProfile(false);
      }
    });

    return unsubscribe;
  }, []);

  const isAuthenticatedReady = authReady && Boolean(uid) && Boolean(currentProfile);

  // 2. Own profile live sync
  useEffect(() => {
    if (!isAuthenticatedReady || !uid) return;
    const path = `profiles/${uid}`;
    const unsubscribe = onSnapshot(
      doc(db, 'profiles', uid),
      (snap) => {
        if (snap.exists()) {
          setCurrentProfile(snap.data() as UserProfile);
        }
      },
      (error) => {
        try {
          handleFirestoreError(error, OperationType.GET, path);
        } catch (wrapped) {
          setFatalError(wrapped as Error);
        }
      },
    );
    return unsubscribe;
  }, [isAuthenticatedReady, uid]);

  // 3. Public channels live sync
  useEffect(() => {
    if (!isAuthenticatedReady || !uid) return;
    const path = 'rooms';
    const q = query(
      collection(db, path),
      where('visibility', '==', 'public'),
      limit(40),
    );
    const unsubscribe = onSnapshot(
      q,
      (snapshot) => {
        const list = snapshot.docs.map((d) => d.data() as Room);
        setPublicChannels(list);
      },
      (error) => {
        try {
          handleFirestoreError(error, OperationType.LIST, path);
        } catch (wrapped) {
          setFatalError(wrapped as Error);
        }
      },
    );
    return unsubscribe;
  }, [isAuthenticatedReady, uid]);

  // 4. Owned rooms (includes owned private channels)
  useEffect(() => {
    if (!isAuthenticatedReady || !uid) return;
    const path = 'rooms';
    const q = query(collection(db, path), where('ownerId', '==', uid), limit(40));
    const unsubscribe = onSnapshot(
      q,
      (snapshot) => {
        const list = snapshot.docs
          .map((d) => d.data() as Room)
          .filter((r) => r.type === 'channel');
        setOwnedRooms(list);
      },
      (error) => {
        try {
          handleFirestoreError(error, OperationType.LIST, path);
        } catch (wrapped) {
          setFatalError(wrapped as Error);
        }
      },
    );
    return unsubscribe;
  }, [isAuthenticatedReady, uid]);

  // 5. Direct messages live sync
  useEffect(() => {
    if (!isAuthenticatedReady || !uid) return;
    const path = 'rooms';
    const q = query(
      collection(db, path),
      where('dmParticipantIds', 'array-contains', uid),
      limit(40),
    );
    const unsubscribe = onSnapshot(
      q,
      (snapshot) => {
        const list = snapshot.docs
          .map((d) => d.data() as Room)
          .sort(
            (a, b) =>
              timestampToMillis(b.lastMessageAt) - timestampToMillis(a.lastMessageAt),
          );
        setDmRooms(list);
      },
      (error) => {
        try {
          handleFirestoreError(error, OperationType.LIST, path);
        } catch (wrapped) {
          setFatalError(wrapped as Error);
        }
      },
    );
    return unsubscribe;
  }, [isAuthenticatedReady, uid]);

  // 6. Invited private channel memberships index
  useEffect(() => {
    if (!isAuthenticatedReady || !uid) return;
    const path = `users/${uid}/memberships`;
    const q = query(collection(db, 'users', uid, 'memberships'), limit(40));
    let cancelled = false;

    const unsubscribe = onSnapshot(
      q,
      async (snapshot) => {
        const indices = snapshot.docs.map((d) => d.data() as MembershipIndex);
        if (indices.length === 0) {
          if (!cancelled) setInvitedPrivateRooms([]);
          return;
        }
        const fetched: Room[] = [];
        for (const item of indices) {
          try {
            const roomSnap = await getDoc(doc(db, 'rooms', item.roomId));
            if (roomSnap.exists()) {
              fetched.push(roomSnap.data() as Room);
            }
          } catch {
            // Room may have been deleted or membership revoked concurrently
          }
        }
        if (!cancelled) {
          setInvitedPrivateRooms(fetched);
        }
      },
      (error) => {
        try {
          handleFirestoreError(error, OperationType.LIST, path);
        } catch (wrapped) {
          setFatalError(wrapped as Error);
        }
      },
    );

    return () => {
      cancelled = true;
      unsubscribe();
    };
  }, [isAuthenticatedReady, uid]);

  // 7. Workspace discoverable profiles directory
  useEffect(() => {
    if (!isAuthenticatedReady || !uid) return;
    const path = 'profiles';
    const q = query(
      collection(db, path),
      where('isDiscoverable', '==', true),
      limit(50),
    );
    const unsubscribe = onSnapshot(
      q,
      (snapshot) => {
        setDirectoryProfiles(snapshot.docs.map((d) => d.data() as UserProfile));
      },
      (error) => {
        try {
          handleFirestoreError(error, OperationType.LIST, path);
        } catch (wrapped) {
          setFatalError(wrapped as Error);
        }
      },
    );
    return unsubscribe;
  }, [isAuthenticatedReady, uid]);

  // Combine deduplicated channels sorted by activity / name
  const allChannels = useMemo(() => {
    const byId = new Map<string, Room>();
    for (const room of [...publicChannels, ...ownedRooms, ...invitedPrivateRooms]) {
      if (room.type === 'channel') {
        byId.set(room.id, room);
      }
    }
    return Array.from(byId.values()).sort((a, b) => {
      const diff =
        timestampToMillis(b.lastMessageAt) - timestampToMillis(a.lastMessageAt);
      if (diff !== 0) return diff;
      return a.name.localeCompare(b.name);
    });
  }, [publicChannels, ownedRooms, invitedPrivateRooms]);

  const allRoomsMap = useMemo(() => {
    const map = new Map<string, Room>();
    for (const room of allChannels) map.set(room.id, room);
    for (const dm of dmRooms) map.set(dm.id, dm);
    return map;
  }, [allChannels, dmRooms]);

  const profilesMap = useMemo(() => {
    const map = new Map<string, UserProfile>();
    for (const p of directoryProfiles) {
      map.set(p.uid, p);
    }
    if (currentProfile) {
      map.set(currentProfile.uid, currentProfile);
    }
    return map;
  }, [directoryProfiles, currentProfile]);

  const activeRoom = activeRoomId ? allRoomsMap.get(activeRoomId) ?? null : null;

  // Auto-select first channel if none selected and channels exist
  useEffect(() => {
    if (!isAuthenticatedReady) return;
    if (activeRoomId && allRoomsMap.has(activeRoomId)) return;
    if (allChannels.length > 0) {
      const firstId = allChannels[0].id;
      setActiveRoomId(firstId);
      window.history.replaceState(null, '', `#room=${encodeURIComponent(firstId)}`);
    } else if (dmRooms.length > 0) {
      const firstDm = dmRooms[0].id;
      setActiveRoomId(firstDm);
      window.history.replaceState(null, '', `#room=${encodeURIComponent(firstDm)}`);
    } else if (activeRoomId && !allRoomsMap.has(activeRoomId)) {
      setActiveRoomId(null);
    }
  }, [isAuthenticatedReady, activeRoomId, allRoomsMap, allChannels, dmRooms]);

  // 8. Active room membership gate subscription
  useEffect(() => {
    if (!isAuthenticatedReady || !uid || !activeRoomId) {
      setIsMember(false);
      setCheckingMembership(false);
      return;
    }

    setCheckingMembership(true);
    const path = `rooms/${activeRoomId}/members/${uid}`;
    const unsubscribe = onSnapshot(
      doc(db, 'rooms', activeRoomId, 'members', uid),
      (snap) => {
        setIsMember(snap.exists());
        setCheckingMembership(false);
      },
      (error) => {
        setCheckingMembership(false);
        try {
          handleFirestoreError(error, OperationType.GET, path);
        } catch (wrapped) {
          setFatalError(wrapped as Error);
        }
      },
    );
    return unsubscribe;
  }, [isAuthenticatedReady, uid, activeRoomId]);

  // 9. Active room real-time messages (only when verified member)
  useEffect(() => {
    if (!isAuthenticatedReady || !uid || !activeRoomId || !isMember) {
      setMessages([]);
      setLoadingMessages(false);
      return;
    }

    setLoadingMessages(true);
    const path = `rooms/${activeRoomId}/messages`;
    const q = query(
      collection(db, 'rooms', activeRoomId, 'messages'),
      orderBy('createdAt', 'desc'),
      limit(80),
    );
    const unsubscribe = onSnapshot(
      q,
      (snapshot) => {
        const list = snapshot.docs.map((d) => d.data() as ChatMessage).reverse();
        setMessages(list);
        setLoadingMessages(false);
        markRoomRead(activeRoomId);
      },
      (error) => {
        setLoadingMessages(false);
        try {
          handleFirestoreError(error, OperationType.LIST, path);
        } catch (wrapped) {
          setFatalError(wrapped as Error);
        }
      },
    );
    return unsubscribe;
  }, [isAuthenticatedReady, uid, activeRoomId, isMember, markRoomRead]);

  // 10. Active room members & typing status (only when verified member)
  useEffect(() => {
    if (!isAuthenticatedReady || !uid || !activeRoomId || !isMember) {
      setRoomMembers([]);
      return;
    }

    const path = `rooms/${activeRoomId}/members`;
    const q = query(collection(db, 'rooms', activeRoomId, 'members'), limit(60));
    const unsubscribe = onSnapshot(
      q,
      (snapshot) => {
        setRoomMembers(snapshot.docs.map((d) => d.data() as RoomMember));
      },
      (error) => {
        try {
          handleFirestoreError(error, OperationType.LIST, path);
        } catch (wrapped) {
          setFatalError(wrapped as Error);
        }
      },
    );
    return unsubscribe;
  }, [isAuthenticatedReady, uid, activeRoomId, isMember]);

  // Resolve peer profile for DM conversations
  const activePeerProfile = useMemo(() => {
    if (!activeRoom || activeRoom.type !== 'dm' || !uid) return null;
    const peerUid = activeRoom.dmParticipantIds.find((id) => id !== uid);
    if (!peerUid) return null;
    const fromDirectory = profilesMap.get(peerUid);
    if (fromDirectory) return fromDirectory;
    const fromMembers = roomMembers.find((m) => m.uid === peerUid);
    if (fromMembers) {
      return {
        uid: fromMembers.uid,
        displayName: fromMembers.displayName,
        photoURL: fromMembers.photoURL,
        status: 'offline',
        statusText: '',
        isDiscoverable: true,
        createdAt: null,
        updatedAt: null,
      } satisfies UserProfile;
    }
    return null;
  }, [activeRoom, uid, profilesMap, roomMembers]);

  // Handlers
  const handleSelectRoom = useCallback(
    (roomId: string) => {
      setActiveRoomId(roomId);
      markRoomRead(roomId);
      window.history.replaceState(null, '', `#room=${encodeURIComponent(roomId)}`);
    },
    [markRoomRead],
  );

  const handleSignIn = async () => {
    setSigningIn(true);
    setAuthError(null);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (error) {
      const message =
        error instanceof Error ? error.message : 'Unable to sign in with Google.';
      if (message.includes('popup-closed-by-user')) {
        setAuthError('Sign-in was canceled before completing.');
      } else if (message.includes('popup-blocked')) {
        setAuthError('Please allow popups for this site to sign in with Google.');
      } else {
        setAuthError(message);
      }
    } finally {
      setSigningIn(false);
    }
  };

  const handleSignOut = async () => {
    if (uid) {
      try {
        await updatePresenceStatus(uid, 'offline');
      } catch {
        // Proceed with sign-out even if presence update fails
      }
    }
    await signOut(auth);
  };

  const handleTypingChange = useCallback(
    (typing: boolean) => {
      if (!activeRoomId || !uid || !isMember) return;
      void setTypingState(activeRoomId, uid, typing);
    },
    [activeRoomId, uid, isMember],
  );

  const handleCreateStarterChannels = async () => {
    if (!currentProfile) return;
    setActionBusy(true);
    try {
      const firstId = await createStarterChannels(currentProfile);
      if (firstId) handleSelectRoom(firstId);
    } finally {
      setActionBusy(false);
    }
  };

  const handleJoinActiveChannel = async () => {
    if (!activeRoomId || !currentProfile) return;
    setActionBusy(true);
    try {
      await joinPublicChannel(activeRoomId, currentProfile);
    } finally {
      setActionBusy(false);
    }
  };

  const handleLeaveActiveChannel = async () => {
    if (!activeRoomId || !uid) return;
    await leaveChannel(activeRoomId, uid);
    const nextChannel = allChannels.find((c) => c.id !== activeRoomId);
    setActiveRoomId(nextChannel?.id ?? null);
  };

  const handleStartDm = async (targetProfile: UserProfile) => {
    if (!currentProfile) return;
    const existingIds = new Set(dmRooms.map((r) => r.id));
    const roomId = await openOrCreateDirectMessage(
      currentProfile,
      targetProfile,
      existingIds,
    );
    handleSelectRoom(roomId);
  };

  // Auth loading state
  if (!authReady || (firebaseUser && bootstrappingProfile && !currentProfile)) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-white dark:bg-slate-950 text-slate-600 dark:text-slate-400">
        <div className="flex items-center gap-3 text-sm font-medium">
          <span className="w-4 h-4 rounded-full border-2 border-blue-600 border-t-transparent animate-spin" />
          Loading workspace…
        </div>
      </div>
    );
  }

  // Signed-out state
  if (!firebaseUser || !currentProfile) {
    return (
      <AuthScreen
        onSignIn={handleSignIn}
        signingIn={signingIn}
        authError={authError}
        isDark={isDark}
        onToggleTheme={() => setIsDark((prev) => !prev)}
      />
    );
  }

  return (
    <div className="h-screen w-screen overflow-hidden flex bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100">
      {/* Left Navigation Sidebar */}
      <Sidebar
        currentProfile={currentProfile}
        channels={allChannels}
        dmRooms={dmRooms}
        profilesMap={profilesMap}
        activeRoomId={activeRoomId}
        lastReadMap={lastReadMap}
        isDark={isDark}
        mobileOpen={mobileSidebarOpen}
        onCloseMobile={() => setMobileSidebarOpen(false)}
        onSelectRoom={handleSelectRoom}
        onOpenCreateChannel={() => setChannelModalMode('create')}
        onOpenNewDm={() => setShowDmModal(true)}
        onOpenSettings={() => setShowSettingsModal(true)}
        onToggleTheme={() => setIsDark((prev) => !prev)}
        onSignOut={() => void handleSignOut()}
      />

      {/* Center Live Messaging Viewport */}
      <MessageArea
        currentProfile={currentProfile}
        activeRoom={activeRoom}
        peerProfile={activePeerProfile}
        isMember={isMember}
        checkingMembership={checkingMembership}
        messages={messages}
        loadingMessages={loadingMessages}
        members={roomMembers}
        profilesMap={profilesMap}
        showMembersPanel={showMembersPanel}
        hasAnyRooms={allChannels.length > 0 || dmRooms.length > 0}
        actionBusy={actionBusy}
        onOpenMobileSidebar={() => setMobileSidebarOpen(true)}
        onToggleMembersPanel={() => setShowMembersPanel((prev) => !prev)}
        onOpenEditChannel={() => setChannelModalMode('edit')}
        onOpenCreateChannel={() => setChannelModalMode('create')}
        onOpenNewDm={() => setShowDmModal(true)}
        onCreateStarterChannels={handleCreateStarterChannels}
        onJoinChannel={handleJoinActiveChannel}
        onLeaveChannel={handleLeaveActiveChannel}
        onSendMessage={async (text, replyTo) => {
          if (!activeRoomId) return;
          await sendMessage({
            roomId: activeRoomId,
            authorProfile: currentProfile,
            text,
            replyTo,
          });
        }}
        onEditMessage={async (messageId, newText) => {
          if (!activeRoomId) return;
          await editMessage(activeRoomId, messageId, newText);
        }}
        onDeleteMessage={async (messageId) => {
          if (!activeRoomId) return;
          await deleteMessage(activeRoomId, messageId);
        }}
        onTypingChange={handleTypingChange}
      />

      {/* Right Details & Members Roster */}
      {showMembersPanel && activeRoom && isMember && (
        <div className="hidden xl:block h-full shrink-0">
          <MembersPanel
            activeRoom={activeRoom}
            currentProfile={currentProfile}
            members={roomMembers}
            directoryProfiles={directoryProfiles}
            profilesMap={profilesMap}
            onClose={() => setShowMembersPanel(false)}
            onStartDm={handleStartDm}
            onInviteMember={async (target) => {
              await inviteMemberToPrivateChannel(
                activeRoom.id,
                target,
                currentProfile.uid,
              );
            }}
            onRemoveMember={async (targetUid) => {
              await removeMemberFromChannel(activeRoom.id, targetUid);
            }}
          />
        </div>
      )}

      {/* Responsive mobile/tablet overlay for MembersPanel */}
      {showMembersPanel && activeRoom && isMember && (
        <div className="fixed inset-0 z-40 xl:hidden flex justify-end">
          <div
            className="fixed inset-0 bg-slate-950/50 backdrop-blur-[1px]"
            onClick={() => setShowMembersPanel(false)}
            aria-hidden="true"
          />
          <div className="relative z-10 h-full">
            <MembersPanel
              activeRoom={activeRoom}
              currentProfile={currentProfile}
              members={roomMembers}
              directoryProfiles={directoryProfiles}
              profilesMap={profilesMap}
              onClose={() => setShowMembersPanel(false)}
              onStartDm={async (target) => {
                setShowMembersPanel(false);
                await handleStartDm(target);
              }}
              onInviteMember={async (target) => {
                await inviteMemberToPrivateChannel(
                  activeRoom.id,
                  target,
                  currentProfile.uid,
                );
              }}
              onRemoveMember={async (targetUid) => {
                await removeMemberFromChannel(activeRoom.id, targetUid);
              }}
            />
          </div>
        </div>
      )}

      {/* Modals */}
      {channelModalMode && (
        <ChannelModal
          mode={channelModalMode}
          initialRoom={channelModalMode === 'edit' ? activeRoom : null}
          onClose={() => setChannelModalMode(null)}
          onSubmit={async (values) => {
            if (channelModalMode === 'create') {
              const roomId = await createChannel({
                name: values.name,
                description: values.description,
                visibility: values.visibility,
                creatorProfile: currentProfile,
              });
              handleSelectRoom(roomId);
            } else if (activeRoom) {
              await updateChannelDetails(activeRoom.id, values);
            }
          }}
          onDelete={
            channelModalMode === 'edit' && activeRoom
              ? async () => {
                  const deletedId = activeRoom.id;
                  await deleteChannel(deletedId);
                  const next = allChannels.find((c) => c.id !== deletedId);
                  setActiveRoomId(next?.id ?? null);
                }
              : undefined
          }
        />
      )}

      {showDmModal && (
        <DirectMessageModal
          currentProfile={currentProfile}
          directoryProfiles={directoryProfiles}
          onClose={() => setShowDmModal(false)}
          onSelectUser={handleStartDm}
        />
      )}

      {showSettingsModal && (
        <ProfileSettingsModal
          currentProfile={currentProfile}
          privateRecord={privateRecord}
          isDark={isDark}
          onToggleTheme={() => setIsDark((prev) => !prev)}
          onClose={() => setShowSettingsModal(false)}
          onSave={async (updates) => {
            await updateUserProfile(currentProfile.uid, updates);
            if (activeRoomId && isMember) {
              await syncMemberProfileInRoom(activeRoomId, {
                ...currentProfile,
                ...updates,
              });
            }
          }}
        />
      )}
    </div>
  );
}
