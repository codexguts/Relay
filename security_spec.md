# Relay Chat — Firestore Security Specification (Phase 0)

## 1. Data Invariants

1. **PII Isolation**: User email addresses reside exclusively in `/users/{userId}` and are readable and writable only by the verified owner (`userId == request.auth.uid`). Listing `/users` is strictly forbidden.
2. **Verified Identity**: All read and write operations require an authenticated user with `request.auth.token.email_verified == true`.
3. **Master Gate on Subcollections**: Access to `/rooms/{roomId}/messages/{messageId}` and `/rooms/{roomId}/members/{memberId}` is strictly gated on existing membership at `/rooms/{roomId}/members/{request.auth.uid}`. Revoking membership immediately terminates subcollection read/write access.
4. **Atomic Room & Message Integrity**:
   - Creating a room requires atomically creating the creator's membership record (`existsAfter`).
   - Creating a message requires atomically updating the parent room's `lastMessageAt == request.time` (`getAfter`).
5. **Bounded Arrays**: Unbounded membership lists are stored in subcollections, never arrays. Only `dmParticipantIds` uses an array, strictly bounded to `size() == 0` for channels and `size() == 2` distinct valid UIDs for 1-on-1 DMs.
6. **Temporal Integrity & Immutability**: All `createdAt`, `joinedAt`, `updatedAt`, and `lastMessageAt` timestamps must match `request.time` on write; `createdAt`, `joinedAt`, `ownerId`, `authorId`, `roomId`, and `uid` are immutable after creation.
7. **Strict Validation Synchronicity**: Every write validates exact key sets (`hasAll` + `hasOnly` on create; `affectedKeys().hasOnly(...)` on update) and enforces exact string lengths and ID patterns from `firebase-blueprint.json`.

## 2. The "Dirty Dozen" Adversarial Payloads

| # | Attack Vector | Target Path | Adversarial Payload / Condition | Expected Result |
|---|---------------|-------------|----------------------------------|-----------------|
| 1 | **PII Exfiltration (Cross-User Read)** | `GET /users/victim_uid` | Authenticated attacker reads another user's private PII doc | `PERMISSION_DENIED` |
| 2 | **Unverified Email Spoofing** | `CREATE /profiles/attacker_uid` | Auth token has `email_verified: false` | `PERMISSION_DENIED` |
| 3 | **Shadow Field Injection** | `CREATE /profiles/user_a` | Valid profile + ghost field `{ "isAdmin": true }` | `PERMISSION_DENIED` |
| 4 | **ID Poisoning** | `CREATE /rooms/bad$id..1500chars` | Document ID fails `^[a-zA-Z0-9_\-]+$` or exceeds 128 chars | `PERMISSION_DENIED` |
| 5 | **Self-Assigned Owner Escalation** | `CREATE /rooms/pub_1/members/user_b` | Non-owner joins public room with `{ "role": "owner" }` | `PERMISSION_DENIED` |
| 6 | **Non-Member Message Read** | `LIST /rooms/priv_1/messages` | Authenticated user without `/members/{uid}` doc reads private room messages | `PERMISSION_DENIED` |
| 7 | **Author Identity Spoofing** | `CREATE /rooms/pub_1/messages/m1` | Member sets `{ "authorId": "victim_uid" }` | `PERMISSION_DENIED` |
| 8 | **Unbounded Array Injection** | `CREATE /rooms/dm_bad` | DM with `dmParticipantIds: ["u1", "u2", "u3"]` (size 3 > 2) | `PERMISSION_DENIED` |
| 9 | **Client Timestamp Forgery** | `CREATE /rooms/pub_1/messages/m2` | Valid message with backdated client timestamp `createdAt != request.time` | `PERMISSION_DENIED` |
| 10 | **Value Poisoning on Update** | `UPDATE /rooms/pub_1/messages/m1` | Author updates `text` with a 5000-char string (exceeds `maxLength: 2000`) or number | `PERMISSION_DENIED` |
| 11 | **Immutable Field Tampering** | `UPDATE /rooms/pub_1` | Member tries to change `ownerId` or `createdAt` during last-message update | `PERMISSION_DENIED` |
| 12 | **Orphaned Non-Atomic Message Write** | `CREATE /rooms/pub_1/messages/m3` | Member creates message without atomically updating parent room `lastMessageAt` | `PERMISSION_DENIED` |
