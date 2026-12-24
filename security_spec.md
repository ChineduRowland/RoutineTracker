# RoutineTracker Security Specification

## Phase 0: Data Invariants

1. **Strict Tenant Isolation**: Every document lives under `/users/{userId}`. Only the authenticated user with `request.auth.uid == userId` may read, list, create, update, or delete their preferences, routines, or session logs.
2. **Verified Write Access**: All write operations require `request.auth != null && request.auth.token.email_verified == true`.
3. **Immutable Ownership & Timestamps**: `ownerId`, `userId`, `id`, `routineId`, and `createdAt` can never be mutated after creation. `createdAt`, `updatedAt`, and `completedAt` must equal `request.time`.
4. **Master Gate Relational Sync**: A `SessionLog` under `/users/{userId}/routines/{routineId}/logs/{logId}` cannot be created, read (single `get`), updated, or deleted unless the parent routine document exists and belongs to `request.auth.uid`.
5. **Bounded Types & No Shadow Fields**: Every string enforces `.size()` bounds, every array enforces `.size() <= 7`, and every `create` enforces `hasAll` + `hasOnly`. Every `update` validates the full incoming schema via `isValid[Entity]` and restricts mutations to explicit action allowlists via `affectedKeys().hasOnly(...)`.
6. **Terminal State Lock**: Routines with `status == 'completed'` cannot be modified (except explicitly reopening via `status` change or unlinking `calendarEventId`/`calendarEventLink`? Actually, once completed, edits to core schedule fields are locked unless explicitly re-activated or archived/deleted). Wait: for RoutineTracker, let's lock core edits when `status == 'completed'` while allowing explicit `reopen` (`status: 'active'`) or `calendar` link cleanup.
7. **Zero Client Delegation on List**: All `allow list` rules explicitly assert `resource.data.ownerId == request.auth.uid` (or `userId == request.auth.uid`).

## The "Dirty Dozen" Adversarial Payloads

1. **Cross-Tenant Routine Read**: User B attempts `get /users/userA/routines/routine_1`. Expected: `PERMISSION_DENIED`.
2. **Owner Spoofing on Create**: User A attempts `create /users/userA/routines/r1` with `ownerId: "userB"`. Expected: `PERMISSION_DENIED`.
3. **Shadow Field Injection on Routine Create**: User A sends a valid routine payload plus `isAdmin: true`. Expected: `PERMISSION_DENIED` (blocked by `hasOnly`).
4. **Shadow Field Injection on Routine Update**: User A sends a valid update plus `ghostField: "pwned"`. Expected: `PERMISSION_DENIED` (blocked by `affectedKeys().hasOnly`).
5. **Timestamp Forgery on Create**: User A sends `createdAt: "2020-01-01T00:00:00Z"` instead of `serverTimestamp()`. Expected: `PERMISSION_DENIED`.
6. **Path ID Poisoning**: User A writes to `/users/userA/routines/${'a'.repeat(200)}`. Expected: `PERMISSION_DENIED` (blocked by `isValidId`).
7. **Oversized Title / Denial of Wallet**: User A sets `title` to a 5,000-character string. Expected: `PERMISSION_DENIED` (`title.size() <= 80`).
8. **Unbounded Weekdays Array**: User A submits `weekdays: [0, 1, 2, 3, 4, 5, 6, 0]`. Expected: `PERMISSION_DENIED` (`weekdays.size() <= 7`).
9. **Value Poisoning on Update**: User A updates `completedCount` to `"lots"` or `99999`. Expected: `PERMISSION_DENIED` (blocked by `isValidRoutine`).
10. **Orphaned Session Log**: User A creates `/users/userA/routines/nonexistent/logs/2026-12-24`. Expected: `PERMISSION_DENIED` (Master Gate `exists`/`get`).
11. **Unverified Email Write**: User A with `email_verified: false` tries to create a routine. Expected: `PERMISSION_DENIED`.
12. **Mutating Immutable `ownerId` / `createdAt`**: User A updates an existing routine changing `ownerId` or `createdAt`. Expected: `PERMISSION_DENIED`.
