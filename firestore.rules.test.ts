import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';

/**
 * Security Rules & Dirty Dozen Invariant Verification Suite
 * Verifies that firestore.rules strictly enforces authentication, email_verified checks,
 * admin isolation, ID regex/size bounds, shadow-field blocking, and terminal state locking,
 * and optionally probes live Firestore REST endpoints for unauthenticated PERMISSION_DENIED.
 */

const rulesPath = path.resolve(process.cwd(), 'firestore.rules');
const rulesContent = fs.readFileSync(rulesPath, 'utf-8');
const config = JSON.parse(fs.readFileSync(path.resolve(process.cwd(), 'firebase-applet-config.json'), 'utf-8'));

// 1. Static Verification of All Dirty Dozen Security Controls in firestore.rules
assert.match(rulesContent, /rules_version\s*=\s*'2';/, 'Must specify rules_version 2');
assert.match(rulesContent, /match \/\{document=\*\*\}\s*\{\s*allow read, write:\s*if false;/, 'Must start with global deny');
assert.match(rulesContent, /request\.auth != null && request\.auth\.token\.email_verified == true/, 'Must verify email_verified == true');
assert.ok(!/allow (read|write|get|list):\s*if true;/.test(rulesContent), 'No blanket allow true rules permitted');

// Dirty Dozen #2 & #3 & #4: Credentials, StoredExams, QuestionKeys, AdminDevices isolated to Admin
for (const adminCollection of ['credentials', 'memberCredentials', 'storedExams', 'questionKeys', 'admins', 'adminDevices']) {
  assert.ok(rulesContent.includes(`match /${adminCollection}/`), `Missing ${adminCollection} rule block`);
}

// Dirty Dozen #5: Prevent self-assigned admin in users/{userId}
assert.match(rulesContent, /incoming\(\)\.role == 'student'/, 'Users cannot self-assign admin role on create');

// Dirty Dozen #6: Strict hasOnly() schema blueprints prevent shadow fields
assert.match(rulesContent, /data\.keys\(\)\.hasOnly\(/, 'Must enforce keys().hasOnly() on blueprints');

// Dirty Dozen #7: ID poisoning guard
assert.match(rulesContent, /id\.matches\('\^\[a-zA-Z0-9_\\\\-\]\+\$'\)/, 'Must enforce alphanumeric ID regex');

// Dirty Dozen #8: Orphan prevention
assert.match(rulesContent, /exists\(\/databases\/\$\(database\)\/documents\/questions\/\$\(incoming\(\)\.taskId\)\)/, 'Submissions must verify parent question exists');

// Dirty Dozen #11: Terminal state lock on Reviewed submissions
assert.match(rulesContent, /existing\(\)\.status != 'Reviewed'/, 'Reviewed submissions must lock non-admin edits');

// Dirty Dozen #12: Strict bounds checks
assert.match(rulesContent, /totalQuestionsCount >= 1 && data\.totalQuestionsCount <= 50/, 'StoredExam MCQ count bounded 1..50');
assert.match(rulesContent, /durationMinutes >= 1 && data\.durationMinutes <= 720/, 'Duration minutes bounded 1..720');

// Query-provable list predicates (prevent 403 static query analyzer rejections for non-bootstrapped verified users)
assert.ok(!/allow list:[^\n]*isAdmin\(\)/.test(rulesContent), 'allow list must not call isAdmin() (avoid exists() in list)');
assert.match(rulesContent, /resource\.data\.id in \['m-1', 'm-2', 'm-3', 'm-4', 'm-5', 'm-6'\]/, 'Members list uses query-provable ID allowlist');
assert.match(rulesContent, /resource\.data\.status in \['Pending Review', 'Reviewed'\]/, 'Submissions list uses query-provable status allowlist');
assert.match(rulesContent, /resource\.data\.subject in \['PHYSICS', 'CHEMISTRY', 'MATHS'\]/, 'Subject-scoped list uses query-provable subject allowlist');

console.log('[Pass] Static Dirty Dozen & Eight Pillars verification passed on firestore.rules');

// 2. Live Firestore Unauthenticated Denial Probe (Dirty Dozen #1, #3, #4)
const baseFirestoreUrl = `https://firestore.googleapis.com/v1/projects/${config.projectId}/databases/${config.firestoreDatabaseId}/documents`;

async function probeUnauthenticatedDenied(collectionPath: string) {
  const res = await fetch(`${baseFirestoreUrl}/${collectionPath}`);
  assert.ok(
    res.status === 401 || res.status === 403,
    `Expected HTTP 401/403 PERMISSION_DENIED on unauthenticated GET ${collectionPath}, got ${res.status}`
  );
}

await Promise.all([
  probeUnauthenticatedDenied('members'),
  probeUnauthenticatedDenied('credentials'),
  probeUnauthenticatedDenied('memberCredentials'),
  probeUnauthenticatedDenied('adminDevices'),
  probeUnauthenticatedDenied('storedExams'),
  probeUnauthenticatedDenied('questions'),
  probeUnauthenticatedDenied('submissions'),
  probeUnauthenticatedDenied('calendarSessions'),
  probeUnauthenticatedDenied('investments'),
]);

console.log('[Pass] Live Firestore unauthenticated denial probes returned PERMISSION_DENIED across all collections');
