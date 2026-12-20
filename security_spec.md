# Security Specification & Payload-First TDD

## 1. Data Invariants
1. **Identity Ownership**: A `profiles/{uid}` document can only be created, read, or updated by the authenticated user whose `request.auth.uid == uid` and `request.resource.data.uid == uid`.
2. **Zero Password Storage**: Passwords are never written to Firestore (`profiles`, `usernames`, or `activity`). Only Firebase Authentication manages credentials and hashing.
3. **Unique Username Integrity**: A `usernames/{usernameLower}` document is immutable once created (`allow update: if false`), must reference a valid existing or simultaneously created `profiles/{uid}` via `existsAfter()`, and can only be deleted by its owner during an atomic rename.
4. **PII Isolation**: User email addresses reside exclusively inside `profiles/{uid}`, which denies `list` queries and restricts `get` to `isOwner(uid)`. `usernames/{usernameLower}` contains zero PII.
5. **Immutable Audit History**: `profiles/{uid}/activity/{eventId}` is append-only (`allow update, delete: if false`) and requires the parent profile to exist (`Master Gate`).
6. **Temporal Integrity**: `createdAt` and `updatedAt` fields must equal `request.time`; `createdAt`, `uid`, `email`, and `provider` are immutable on profile updates.
7. **Strict Key & Size Limits**: Every document write checks `hasAll` + `hasOnly` on create, `affectedKeys().hasOnly(...)` on update, and enforces exact regex and `.size()` limits matching `firebase-blueprint.json`.

## 2. The "Dirty Dozen" Rejected Payloads
1. **Spoofed UID**: `POST /profiles/alice` with `{ uid: "bob" }` -> `PERMISSION_DENIED`.
2. **Shadow Field Injection**: `POST /profiles/alice` adding `{ isAdmin: true }` -> `PERMISSION_DENIED`.
3. **Plaintext Password Leak**: `POST /profiles/alice` adding `{ password: "Secret123!" }` -> `PERMISSION_DENIED`.
4. **Cross-User Email Read**: `GET /profiles/alice` while authenticated as `bob` -> `PERMISSION_DENIED`.
5. **Collection Scraping**: `LIST /profiles` by any signed-in user -> `PERMISSION_DENIED`.
6. **Invalid ID Poisoning**: `POST /profiles/a..b` or >128-char ID -> `PERMISSION_DENIED`.
7. **Username Hijack**: `DELETE /usernames/kiriya` owned by `alice` while authenticated as `bob` -> `PERMISSION_DENIED`.
8. **Orphan Username Claim**: `POST /usernames/ghost` without creating `profiles/{uid}` -> `PERMISSION_DENIED`.
9. **Immutable Timestamp Tamper**: `PATCH /profiles/alice` changing `createdAt` -> `PERMISSION_DENIED`.
10. **Forged Client Timestamp**: `POST /profiles/alice/activity/ev1` with `createdAt: "2020-01-01T00:00:00Z"` -> `PERMISSION_DENIED`.
11. **Type/Size Poisoning**: `PATCH /profiles/alice` setting `fullName` to a 500-character string or boolean -> `PERMISSION_DENIED`.
12. **Activity Log Tampering**: `UPDATE` or `DELETE` on `/profiles/alice/activity/ev1` -> `PERMISSION_DENIED`.
