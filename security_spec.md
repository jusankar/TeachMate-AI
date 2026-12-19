# TeachMate AI Security Specification (Phase 0 TDD)

## 1. Data Invariants
1. **Strict Ownership**: Every user profile (`/users/{userId}`), program (`/programs/{programId}`), course (`/courses/{courseId}`), and nested course subcollection document (`/courses/{courseId}/...`) belongs exclusively to an authenticated, email-verified user (`request.auth.uid == ownerId`).
2. **Parent Existence & Ownership (Master Gate)**: No meeting, topic, session state, project context, reference doc, copilot log, assessment, or summary may be created unless the parent `/courses/{courseId}` exists and has `ownerId == request.auth.uid`.
3. **Immutable Audit & Ownership Fields**: `ownerId`, `courseId`, and `createdAt` cannot be altered after document creation.
4. **Server Timestamps**: `createdAt` and `updatedAt` must match `request.time`.
5. **Path Hardening**: All document IDs must match `^[a-zA-Z0-9_\-]+$` and be at most 128 characters.
6. **Separation of Content and Live State**: Approved teaching content (`/topics/{topicId}`) is strictly separated from live session progress (`/sessionStates/{meetingId}`).

## 2. The "Dirty Dozen" Adversarial Payloads
1. **Unauthenticated Write**: Creating a course with `request.auth == null`. -> `PERMISSION_DENIED`.
2. **Unverified Email Write**: Creating a course when `request.auth.token.email_verified == false`. -> `PERMISSION_DENIED`.
3. **Identity Spoofing**: Creating a course with `ownerId: "victim-uid"` while authenticated as `"attacker-uid"`. -> `PERMISSION_DENIED`.
4. **Cross-Tenant Subcollection Read**: Reading `/courses/victimCourse/topics/t1` as `"attacker-uid"`. -> `PERMISSION_DENIED`.
5. **Orphaned Subcollection Write**: Creating `/courses/nonExistentCourse/meetings/m1` where parent course does not exist. -> `PERMISSION_DENIED`.
6. **Shadow Field Injection**: Updating a course with an undocumented key `{ isAdmin: true }`. -> `PERMISSION_DENIED`.
7. **Owner Transfer Attack**: Updating `/courses/c1` to change `ownerId` to another UID. -> `PERMISSION_DENIED`.
8. **Timestamp Forgery**: Creating a course with client-fabricated `createdAt` != `request.time`. -> `PERMISSION_DENIED`.
9. **ID Poisoning**: Creating `/courses/` with a 500-character or slash-containing `courseId`. -> `PERMISSION_DENIED`.
10. **Blanket List Scraping**: Listing `/courses` without scoping `resource.data.ownerId == request.auth.uid`. -> `PERMISSION_DENIED`.
11. **PII Cross-Read**: Reading `/users/victimUid` as another signed-in user. -> `PERMISSION_DENIED`.
12. **Terminal State Bypass / Type Poisoning**: Writing `durationMinutes: "not-a-number"` or `meetingCount: 99999` or oversized strings (`> maxLength`). -> `PERMISSION_DENIED`.
