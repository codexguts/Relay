import type { User } from 'firebase/auth';
import {
  deleteDoc,
  doc,
  getDoc,
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import {
  buildDmRoomId,
  generateSafeId,
  isValidId,
  sanitizeChannelName,
  SCHEMA_LIMITS,
  truncateSafe,
} from '../lib/validation';
import type { PresenceStatus, UserPrivate, UserProfile } from '../types/chat';

export async function syncUserAccountAndProfile(user: User): Promise<{
  privateRecord: UserPrivate;
  profile: UserProfile;
}> {
  const uid = user.uid;
  const email = truncateSafe(user.email || 'user@example.com', SCHEMA_LIMITS.EMAIL_MAX);
  const fallbackName = truncateSafe(
    user.displayName || email.split('@')[0] || 'Workspace Member',
    SCHEMA_LIMITS.DISPLAY_NAME_MAX,
  );
  const safePhoto = truncateSafe(user.photoURL || '', SCHEMA_LIMITS.PHOTO_URL_MAX);

  // 1. Private PII record at /users/{uid}
  const userPath = `users/${uid}`;
  let privateRecord: UserPrivate;
  try {
    const userRef = doc(db, 'users', uid);
    const snap = await getDoc(userRef);
    if (!snap.exists()) {
      await setDoc(userRef, {
        uid,
        email,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      privateRecord = { uid, email, createdAt: null, updatedAt: null };
    } else {
      const existing = snap.data() as UserPrivate;
      if (existing.email !== email) {
        await updateDoc(userRef, {
          email,
          updatedAt: serverTimestamp(),
        });
      }
      privateRecord = { ...existing, email };
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, userPath);
  }

  // 2. Public non-PII directory profile at /profiles/{uid}
  const profilePath = `profiles/${uid}`;
  let profile: UserProfile;
  try {
    const profileRef = doc(db, 'profiles', uid);
    const snap = await getDoc(profileRef);
    if (!snap.exists()) {
      await setDoc(profileRef, {
        uid,
        displayName: fallbackName,
        photoURL: safePhoto,
        status: 'online' as PresenceStatus,
        statusText: '',
        isDiscoverable: true,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      profile = {
        uid,
        displayName: fallbackName,
        photoURL: safePhoto,
        status: 'online',
        statusText: '',
        isDiscoverable: true,
        createdAt: null,
        updatedAt: null,
      };
    } else {
      const existing = snap.data() as UserProfile;
      if (existing.status === 'offline') {
        await updateDoc(profileRef, {
          status: 'online',
          updatedAt: serverTimestamp(),
        });
        profile = { ...existing, status: 'online' };
      } else {
        profile = existing;
      }
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, profilePath);
  }

  return { privateRecord, profile };
}

export async function updatePresenceStatus(
  uid: string,
  status: PresenceStatus,
): Promise<void> {
  const path = `profiles/${uid}`;
  try {
    await updateDoc(doc(db, 'profiles', uid), {
      status,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updateUserProfile(
  uid: string,
  updates: {
    displayName: string;
    photoURL: string;
    status: PresenceStatus;
    statusText: string;
    isDiscoverable: boolean;
  },
): Promise<void> {
  const path = `profiles/${uid}`;
  const safeName = truncateSafe(updates.displayName, SCHEMA_LIMITS.DISPLAY_NAME_MAX);
  if (!safeName) {
    throw new Error('Display name cannot be empty.');
  }
  try {
    await updateDoc(doc(db, 'profiles', uid), {
      displayName: safeName,
      photoURL: truncateSafe(updates.photoURL, SCHEMA_LIMITS.PHOTO_URL_MAX),
      status: updates.status,
      statusText: truncateSafe(updates.statusText, SCHEMA_LIMITS.STATUS_TEXT_MAX),
      isDiscoverable: Boolean(updates.isDiscoverable),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function createChannel(params: {
  name: string;
  description: string;
  visibility: 'public' | 'private';
  creatorProfile: UserProfile;
}): Promise<string> {
  const cleanName = sanitizeChannelName(params.name);
  if (!cleanName) {
    throw new Error('Please enter a valid channel name using letters or numbers.');
  }
  const roomId = generateSafeId('ch');
  const path = `rooms/${roomId}`;
  const description = truncateSafe(params.description, SCHEMA_LIMITS.ROOM_DESCRIPTION_MAX);

  try {
    const batch = writeBatch(db);
    const roomRef = doc(db, 'rooms', roomId);
    const memberRef = doc(db, 'rooms', roomId, 'members', params.creatorProfile.uid);

    batch.set(roomRef, {
      id: roomId,
      name: cleanName,
      description,
      type: 'channel',
      visibility: params.visibility,
      ownerId: params.creatorProfile.uid,
      dmParticipantIds: [],
      lastMessageText: '',
      lastMessageAuthorName: '',
      lastMessageAt: serverTimestamp(),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    batch.set(memberRef, {
      uid: params.creatorProfile.uid,
      roomId,
      displayName: truncateSafe(params.creatorProfile.displayName, SCHEMA_LIMITS.DISPLAY_NAME_MAX),
      photoURL: truncateSafe(params.creatorProfile.photoURL, SCHEMA_LIMITS.PHOTO_URL_MAX),
      role: 'owner',
      isTyping: false,
      joinedAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    await batch.commit();
    return roomId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function createStarterChannels(creatorProfile: UserProfile): Promise<string> {
  const starters: Array<{ name: string; description: string }> = [
    {
      name: 'general',
      description: 'Workspace-wide announcements, introductions, and everyday team updates.',
    },
    {
      name: 'product-design',
      description: 'Design critiques, interface decisions, and user research notes.',
    },
    {
      name: 'engineering',
      description: 'Architecture discussions, release coordination, and code reviews.',
    },
  ];

  let firstId = '';
  for (const starter of starters) {
    const id = await createChannel({
      name: starter.name,
      description: starter.description,
      visibility: 'public',
      creatorProfile,
    });
    if (!firstId) firstId = id;
  }
  return firstId;
}

export async function updateChannelDetails(
  roomId: string,
  updates: {
    name: string;
    description: string;
    visibility: 'public' | 'private';
  },
): Promise<void> {
  const cleanName = sanitizeChannelName(updates.name);
  if (!cleanName) {
    throw new Error('Channel name cannot be empty.');
  }
  const path = `rooms/${roomId}`;
  try {
    await updateDoc(doc(db, 'rooms', roomId), {
      name: cleanName,
      description: truncateSafe(updates.description, SCHEMA_LIMITS.ROOM_DESCRIPTION_MAX),
      visibility: updates.visibility,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteChannel(roomId: string): Promise<void> {
  const path = `rooms/${roomId}`;
  try {
    await deleteDoc(doc(db, 'rooms', roomId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function joinPublicChannel(roomId: string, profile: UserProfile): Promise<void> {
  const path = `rooms/${roomId}/members/${profile.uid}`;
  try {
    await setDoc(doc(db, 'rooms', roomId, 'members', profile.uid), {
      uid: profile.uid,
      roomId,
      displayName: truncateSafe(profile.displayName, SCHEMA_LIMITS.DISPLAY_NAME_MAX),
      photoURL: truncateSafe(profile.photoURL, SCHEMA_LIMITS.PHOTO_URL_MAX),
      role: 'member',
      isTyping: false,
      joinedAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function leaveChannel(roomId: string, uid: string): Promise<void> {
  const path = `rooms/${roomId}/members/${uid}`;
  try {
    const batch = writeBatch(db);
    batch.delete(doc(db, 'rooms', roomId, 'members', uid));
    batch.delete(doc(db, 'users', uid, 'memberships', roomId));
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function inviteMemberToPrivateChannel(
  roomId: string,
  targetProfile: UserProfile,
  ownerUid: string,
): Promise<void> {
  const path = `rooms/${roomId}/members/${targetProfile.uid}`;
  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'rooms', roomId, 'members', targetProfile.uid), {
      uid: targetProfile.uid,
      roomId,
      displayName: truncateSafe(targetProfile.displayName, SCHEMA_LIMITS.DISPLAY_NAME_MAX),
      photoURL: truncateSafe(targetProfile.photoURL, SCHEMA_LIMITS.PHOTO_URL_MAX),
      role: 'member',
      isTyping: false,
      joinedAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    batch.set(doc(db, 'users', targetProfile.uid, 'memberships', roomId), {
      userId: targetProfile.uid,
      roomId,
      addedBy: ownerUid,
      createdAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function removeMemberFromChannel(
  roomId: string,
  targetUid: string,
): Promise<void> {
  const path = `rooms/${roomId}/members/${targetUid}`;
  try {
    const batch = writeBatch(db);
    batch.delete(doc(db, 'rooms', roomId, 'members', targetUid));
    batch.delete(doc(db, 'users', targetUid, 'memberships', roomId));
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function openOrCreateDirectMessage(
  currentProfile: UserProfile,
  targetProfile: UserProfile,
  existingRoomIds: Set<string>,
): Promise<string> {
  if (currentProfile.uid === targetProfile.uid) {
    throw new Error('Select another teammate to start a direct message.');
  }
  const dmRoomId = buildDmRoomId(currentProfile.uid, targetProfile.uid);
  if (!isValidId(dmRoomId)) {
    throw new Error('Invalid conversation identifier.');
  }
  if (existingRoomIds.has(dmRoomId)) {
    return dmRoomId;
  }

  const path = `rooms/${dmRoomId}`;
  try {
    const existingSnap = await getDoc(doc(db, 'rooms', dmRoomId));
    if (existingSnap.exists()) {
      return dmRoomId;
    }

    const participants = [currentProfile.uid, targetProfile.uid].sort();
    const batch = writeBatch(db);
    batch.set(doc(db, 'rooms', dmRoomId), {
      id: dmRoomId,
      name: 'Direct Message',
      description: '',
      type: 'dm',
      visibility: 'dm',
      ownerId: currentProfile.uid,
      dmParticipantIds: participants,
      lastMessageText: '',
      lastMessageAuthorName: '',
      lastMessageAt: serverTimestamp(),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    batch.set(doc(db, 'rooms', dmRoomId, 'members', currentProfile.uid), {
      uid: currentProfile.uid,
      roomId: dmRoomId,
      displayName: truncateSafe(currentProfile.displayName, SCHEMA_LIMITS.DISPLAY_NAME_MAX),
      photoURL: truncateSafe(currentProfile.photoURL, SCHEMA_LIMITS.PHOTO_URL_MAX),
      role: 'owner',
      isTyping: false,
      joinedAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    batch.set(doc(db, 'rooms', dmRoomId, 'members', targetProfile.uid), {
      uid: targetProfile.uid,
      roomId: dmRoomId,
      displayName: truncateSafe(targetProfile.displayName, SCHEMA_LIMITS.DISPLAY_NAME_MAX),
      photoURL: truncateSafe(targetProfile.photoURL, SCHEMA_LIMITS.PHOTO_URL_MAX),
      role: 'member',
      isTyping: false,
      joinedAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    await batch.commit();
    return dmRoomId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function sendMessage(params: {
  roomId: string;
  authorProfile: UserProfile;
  text: string;
  replyTo?: { id: string; authorName: string; snippet: string } | null;
}): Promise<string> {
  const safeText = truncateSafe(params.text, SCHEMA_LIMITS.MESSAGE_TEXT_MAX);
  if (!safeText) {
    throw new Error('Message cannot be empty.');
  }

  const messageId = generateSafeId('msg');
  const path = `rooms/${params.roomId}/messages/${messageId}`;
  const authorName = truncateSafe(params.authorProfile.displayName, SCHEMA_LIMITS.DISPLAY_NAME_MAX);
  const authorPhotoURL = truncateSafe(params.authorProfile.photoURL, SCHEMA_LIMITS.PHOTO_URL_MAX);
  const lastMessagePreview = truncateSafe(safeText, SCHEMA_LIMITS.LAST_MESSAGE_TEXT_MAX);

  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'rooms', params.roomId, 'messages', messageId), {
      id: messageId,
      roomId: params.roomId,
      authorId: params.authorProfile.uid,
      authorName,
      authorPhotoURL,
      text: safeText,
      replyToId: params.replyTo ? truncateSafe(params.replyTo.id, SCHEMA_LIMITS.ID_MAX) : '',
      replyToAuthorName: params.replyTo
        ? truncateSafe(params.replyTo.authorName, SCHEMA_LIMITS.DISPLAY_NAME_MAX)
        : '',
      replyToSnippet: params.replyTo
        ? truncateSafe(params.replyTo.snippet, SCHEMA_LIMITS.REPLY_SNIPPET_MAX)
        : '',
      edited: false,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    batch.update(doc(db, 'rooms', params.roomId), {
      lastMessageText: lastMessagePreview,
      lastMessageAuthorName: authorName,
      lastMessageAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    await batch.commit();
    return messageId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function editMessage(
  roomId: string,
  messageId: string,
  newText: string,
): Promise<void> {
  const safeText = truncateSafe(newText, SCHEMA_LIMITS.MESSAGE_TEXT_MAX);
  if (!safeText) {
    throw new Error('Message cannot be empty.');
  }
  const path = `rooms/${roomId}/messages/${messageId}`;
  try {
    await updateDoc(doc(db, 'rooms', roomId, 'messages', messageId), {
      text: safeText,
      edited: true,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteMessage(roomId: string, messageId: string): Promise<void> {
  const path = `rooms/${roomId}/messages/${messageId}`;
  try {
    await deleteDoc(doc(db, 'rooms', roomId, 'messages', messageId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function setTypingState(
  roomId: string,
  uid: string,
  isTyping: boolean,
): Promise<void> {
  const path = `rooms/${roomId}/members/${uid}`;
  try {
    await updateDoc(doc(db, 'rooms', roomId, 'members', uid), {
      isTyping,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    // Non-fatal if membership was concurrently removed; still log structured context
    if (error instanceof Error && error.message.includes('No document to update')) {
      return;
    }
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function syncMemberProfileInRoom(
  roomId: string,
  profile: UserProfile,
): Promise<void> {
  const path = `rooms/${roomId}/members/${profile.uid}`;
  try {
    await updateDoc(doc(db, 'rooms', roomId, 'members', profile.uid), {
      displayName: truncateSafe(profile.displayName, SCHEMA_LIMITS.DISPLAY_NAME_MAX),
      photoURL: truncateSafe(profile.photoURL, SCHEMA_LIMITS.PHOTO_URL_MAX),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    if (error instanceof Error && error.message.includes('No document to update')) {
      return;
    }
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}
