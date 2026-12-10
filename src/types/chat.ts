import type { Timestamp } from 'firebase/firestore';

export type PresenceStatus = 'online' | 'away' | 'busy' | 'offline';
export type RoomType = 'channel' | 'dm';
export type RoomVisibility = 'public' | 'private' | 'dm';
export type MemberRole = 'owner' | 'member';

export interface UserPrivate {
  uid: string;
  email: string;
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

export interface UserProfile {
  uid: string;
  displayName: string;
  photoURL: string;
  status: PresenceStatus;
  statusText: string;
  isDiscoverable: boolean;
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

export interface Room {
  id: string;
  name: string;
  description: string;
  type: RoomType;
  visibility: RoomVisibility;
  ownerId: string;
  dmParticipantIds: string[];
  lastMessageText: string;
  lastMessageAuthorName: string;
  lastMessageAt: Timestamp | null;
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

export interface RoomMember {
  uid: string;
  roomId: string;
  displayName: string;
  photoURL: string;
  role: MemberRole;
  isTyping: boolean;
  joinedAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

export interface ChatMessage {
  id: string;
  roomId: string;
  authorId: string;
  authorName: string;
  authorPhotoURL: string;
  text: string;
  replyToId: string;
  replyToAuthorName: string;
  replyToSnippet: string;
  edited: boolean;
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

export interface MembershipIndex {
  userId: string;
  roomId: string;
  addedBy: string;
  createdAt: Timestamp | null;
}
