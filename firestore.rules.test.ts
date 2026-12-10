/**
 * Phase 0: Security Test Specification for Relay Chat Firestore Rules
 * Verifies the "Dirty Dozen" adversarial payloads are rejected with PERMISSION_DENIED.
 *
 * Run against Firebase Emulator Suite when @firebase/rules-unit-testing is configured.
 */

export interface DirtyDozenCase {
  id: number;
  name: string;
  operation: 'get' | 'list' | 'create' | 'update' | 'delete';
  path: string;
  actor: {
    uid: string;
    emailVerified: boolean;
  };
  payload?: Record<string, unknown>;
  expectedOutcome: 'PERMISSION_DENIED';
  enforcedByRule: string;
}

export const DIRTY_DOZEN_CASES: DirtyDozenCase[] = [
  {
    id: 1,
    name: 'PII Exfiltration (Cross-User Read)',
    operation: 'get',
    path: '/users/victim_uid',
    actor: { uid: 'attacker_uid', emailVerified: true },
    expectedOutcome: 'PERMISSION_DENIED',
    enforcedByRule: 'users/{userId} allow get requires userId == request.auth.uid',
  },
  {
    id: 2,
    name: 'Unverified Email Spoofing',
    operation: 'create',
    path: '/profiles/attacker_uid',
    actor: { uid: 'attacker_uid', emailVerified: false },
    payload: {
      uid: 'attacker_uid',
      displayName: 'Unverified',
      photoURL: '',
      status: 'online',
      statusText: '',
      isDiscoverable: true,
    },
    expectedOutcome: 'PERMISSION_DENIED',
    enforcedByRule: 'isVerifiedUser() requires request.auth.token.email_verified == true',
  },
  {
    id: 3,
    name: 'Shadow Field Injection',
    operation: 'create',
    path: '/profiles/user_a',
    actor: { uid: 'user_a', emailVerified: true },
    payload: {
      uid: 'user_a',
      displayName: 'Alice',
      photoURL: '',
      status: 'online',
      statusText: '',
      isDiscoverable: true,
      isAdmin: true,
    },
    expectedOutcome: 'PERMISSION_DENIED',
    enforcedByRule: 'isValidProfile() enforces data.keys().hasOnly([...]) rejecting ghost fields',
  },
  {
    id: 4,
    name: 'ID Poisoning',
    operation: 'create',
    path: '/rooms/bad$room..id',
    actor: { uid: 'user_a', emailVerified: true },
    payload: {
      id: 'bad$room..id',
      name: 'general',
      description: '',
      type: 'channel',
      visibility: 'public',
      ownerId: 'user_a',
      dmParticipantIds: [],
      lastMessageText: '',
      lastMessageAuthorName: '',
    },
    expectedOutcome: 'PERMISSION_DENIED',
    enforcedByRule: 'isValidId(roomId) requires ^[a-zA-Z0-9_\\-]+$ and size() <= 128',
  },
  {
    id: 5,
    name: 'Self-Assigned Owner Escalation',
    operation: 'create',
    path: '/rooms/pub_1/members/user_b',
    actor: { uid: 'user_b', emailVerified: true },
    payload: {
      uid: 'user_b',
      roomId: 'pub_1',
      displayName: 'Bob',
      photoURL: '',
      role: 'owner',
      isTyping: false,
    },
    expectedOutcome: 'PERMISSION_DENIED',
    enforcedByRule: 'role == "owner" requires getAfter(room).data.ownerId == request.auth.uid',
  },
  {
    id: 6,
    name: 'Non-Member Message Read',
    operation: 'list',
    path: '/rooms/priv_1/messages',
    actor: { uid: 'outsider_uid', emailVerified: true },
    expectedOutcome: 'PERMISSION_DENIED',
    enforcedByRule: 'messages allow list enforces Master Gate isRoomMember(roomId)',
  },
  {
    id: 7,
    name: 'Author Identity Spoofing',
    operation: 'create',
    path: '/rooms/pub_1/messages/msg_1',
    actor: { uid: 'attacker_uid', emailVerified: true },
    payload: {
      id: 'msg_1',
      roomId: 'pub_1',
      authorId: 'victim_uid',
      authorName: 'Victim',
      authorPhotoURL: '',
      text: 'Spoofed message',
      replyToId: '',
      replyToAuthorName: '',
      replyToSnippet: '',
      edited: false,
    },
    expectedOutcome: 'PERMISSION_DENIED',
    enforcedByRule: 'isValidMessage() enforces data.authorId == request.auth.uid',
  },
  {
    id: 8,
    name: 'Unbounded Array Injection',
    operation: 'create',
    path: '/rooms/dm_bad',
    actor: { uid: 'user_a', emailVerified: true },
    payload: {
      id: 'dm_bad',
      name: 'Direct Message',
      description: '',
      type: 'dm',
      visibility: 'dm',
      ownerId: 'user_a',
      dmParticipantIds: ['user_a', 'user_b', 'user_c'],
      lastMessageText: '',
      lastMessageAuthorName: '',
    },
    expectedOutcome: 'PERMISSION_DENIED',
    enforcedByRule: 'isValidRoom() strictly enforces dmParticipantIds.size() == 2 for DMs',
  },
  {
    id: 9,
    name: 'Client Timestamp Forgery',
    operation: 'create',
    path: '/rooms/pub_1/messages/msg_2',
    actor: { uid: 'user_a', emailVerified: true },
    payload: {
      id: 'msg_2',
      roomId: 'pub_1',
      authorId: 'user_a',
      authorName: 'Alice',
      authorPhotoURL: '',
      text: 'Backdated message',
      replyToId: '',
      replyToAuthorName: '',
      replyToSnippet: '',
      edited: false,
      createdAt: '2020-01-01T00:00:00Z',
      updatedAt: '2020-01-01T00:00:00Z',
    },
    expectedOutcome: 'PERMISSION_DENIED',
    enforcedByRule: 'Temporal Integrity mandates incoming().createdAt == request.time',
  },
  {
    id: 10,
    name: 'Value Poisoning on Update',
    operation: 'update',
    path: '/rooms/pub_1/messages/msg_1',
    actor: { uid: 'user_a', emailVerified: true },
    payload: {
      text: 'x'.repeat(2001),
      edited: true,
    },
    expectedOutcome: 'PERMISSION_DENIED',
    enforcedByRule: 'allow update starts with isValidMessage(incoming()) enforcing text.size() <= 2000',
  },
  {
    id: 11,
    name: 'Immutable Field Tampering',
    operation: 'update',
    path: '/rooms/pub_1',
    actor: { uid: 'member_b', emailVerified: true },
    payload: {
      ownerId: 'member_b',
      lastMessageText: 'Hijack',
    },
    expectedOutcome: 'PERMISSION_DENIED',
    enforcedByRule: 'rooms allow update enforces incoming().ownerId == existing().ownerId and affectedKeys().hasOnly(...)',
  },
  {
    id: 12,
    name: 'Orphaned Non-Atomic Message Write',
    operation: 'create',
    path: '/rooms/pub_1/messages/msg_3',
    actor: { uid: 'user_a', emailVerified: true },
    payload: {
      id: 'msg_3',
      roomId: 'pub_1',
      authorId: 'user_a',
      authorName: 'Alice',
      authorPhotoURL: '',
      text: 'Standalone write without updating room preview',
      replyToId: '',
      replyToAuthorName: '',
      replyToSnippet: '',
      edited: false,
    },
    expectedOutcome: 'PERMISSION_DENIED',
    enforcedByRule: 'messages allow create enforces getAfter(room).data.lastMessageAt == request.time',
  },
];
