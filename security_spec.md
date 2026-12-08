# Security Specification — ApexAL Study Hub

## 1. Data Invariants
- **Verified Authentication Gate**: Every Firestore read and write requires an authenticated Firebase user with a verified email (`request.auth != null && request.auth.token.email_verified == true`). Unauthenticated access is completely denied (`allow read, write: if false`).
- **Administrator Privilege Isolation**: Only the verified bootstrapped administrator (`rmkusalprabashwarakeerthirathn@gmail.com` with `email_verified == true`) or a verified UID present in `/admins/{uid}` is recognized as an administrator (`isAdmin()`).
- **Credential & Draft Isolation**: `/credentials/{credentialId}` (including `UARC` device IP and `passwordHash`) and `/storedExams/{examId}` (including unpublished MCQ answer keys and photo pages) are strictly readable and writable by `isAdmin()` only. Plaintext passwords are never stored in `/members/{memberId}` or transmitted to clients.
- **Identity & Ownership Integrity**:
  - User profiles (`/users/{uid}`) bind `uid == request.auth.uid`, enforce `role == 'student'` on self-registration, and block self-elevation to `'admin'`.
  - User-owned records (`/submissions/{submissionId}`, `/focusSessions/{sessionId}`, `/calendarSessions/{sessionId}`) enforce `ownerUid == request.auth.uid` on creation and immutability on updates.
- **Relational & Terminal State Invariants**:
  - Every submission (`/submissions/{submissionId}`) must reference an existing parent question (`/questions/{taskId}`).
  - Every focus session (`/focusSessions/{sessionId}`) must reference an existing member (`/members/{memberId}`).
  - Reviewed submissions (`status == 'Reviewed'`) are locked against non-admin re-grading or tampering.
  - All document IDs match `^[a-zA-Z0-9_\-]+$` (max 128 chars) and all strings/arrays enforce strict upper size bounds.

## 2. The "Dirty Dozen" Payloads (Adversarial Test Cases)
1. **Unauthenticated Member Read/Write**: Anonymous client attempts `get` / `list` / `set` on `/members/m-1` -> MUST return `PERMISSION_DENIED`.
2. **Unverified Email Spoofing Admin**: Authenticated user with `email: 'rmkusalprabashwarakeerthirathn@gmail.com'` and `email_verified: false` attempts to read `/credentials/admin` -> MUST return `PERMISSION_DENIED`.
3. **Student Reading Admin Credentials / UARC**: Verified student (`student@example.com`, `email_verified: true`) attempts `get` on `/credentials/admin` -> MUST return `PERMISSION_DENIED`.
4. **Student Reading Unpublished Stored Exam Keys**: Verified student attempts `get` or `list` on `/storedExams/stored-1` -> MUST return `PERMISSION_DENIED`.
5. **Self-Assigned Admin Escalation in `/users/{uid}`**: Verified student creates `/users/uid-student` with `{ uid: 'uid-student', role: 'admin' }` -> MUST return `PERMISSION_DENIED`.
6. **Shadow Field Injection on `/calendarSessions/{id}`**: Verified student creates a calendar session with all valid fields plus an unexpected ghost field `{ ..., isVerifiedAdmin: true }` -> MUST return `PERMISSION_DENIED`.
7. **ID Poisoning on Single-Doc Create**: Verified student attempts to create `/calendarSessions/${'x'.repeat(200)}` or `/calendarSessions/invalid..id` -> MUST return `PERMISSION_DENIED`.
8. **Orphaned Submission Creation**: Verified student creates `/submissions/sub-orphan` referencing nonexistent `taskId: 'q-does-not-exist'` -> MUST return `PERMISSION_DENIED`.
9. **Identity Spoofing on Submission Create**: Verified student (`uid-1`) creates `/submissions/sub-spoof` with `ownerUid: 'uid-2'` -> MUST return `PERMISSION_DENIED`.
10. **Score Inflation / Tampering on `/members/m-1`**: Verified student updates `/members/m-1` setting `{ totalPoints: 999999 }` directly -> MUST return `PERMISSION_DENIED`.
11. **Terminal State Mutation on Reviewed Submission**: Verified non-admin student updates `/submissions/sub-1` when `existing.status == 'Reviewed'` -> MUST return `PERMISSION_DENIED`.
12. **Type / Boundary Poisoning on `/storedExams` or `/questions`**: Admin or student submits `durationMinutes: -5` or `totalQuestionsCount: 999` or string exceeding `maxLength` -> MUST return `PERMISSION_DENIED`.
