# Security Summary

**Reviewed Files**: 19
**Issues Resolved**: 10

### Issues Resolved
| Area | File | Line | What Was Happening | Impact | Status | How It Was Fixed |
|---|---|---|---|---|---|---|
| Open Firestore Rules | `firestore.rules` | 1–278 | Collection rules allowed unauthenticated or spoofed client reads and writes without verifying user identity or roles. | Critical | Fixed | Deployed authenticated Firestore rules requiring verified Google sign-in (`email_verified == true`), admin isolation on sensitive collections, owner checks, and strict schema validation. |
| Unauthenticated REST & WebSocket APIs | `server.ts` | 91–156, 285–627 | API routes (`/api/hub/*`, `/api/admin/*`, `/api/auth/uarc`) and WebSocket handshakes lacked token verification and role enforcement. | Critical | Fixed | Added RS256 Firebase ID token verification (`requireFirebaseUser`), HMAC role enforcement (`requireAdmin`), and authenticated WebSocket handshakes. |
| Plaintext Credentials in Source & Storage | `src/data/initialData.ts`, `src/utils/storage.ts`, `server/database.ts` | — | Member and admin passwords were stored in plaintext in client data, local storage, and JSON files, with password hints in UI copy. | High | Fixed | Removed plaintext credentials from client code/storage, migrated stored passcodes to salted `scrypt` hashes with timing-safe verification, and removed UI password hints. |
| Client-Side Privilege Bypass | `src/components/LoginPage.tsx`, `src/utils/storage.ts` | 106–111 | Privilege role (`student` vs `admin`) was validated in browser code and restored from `localStorage`. | High | Fixed | Moved credential verification to `/api/auth/student-login` and `/api/auth/admin-login`, issuing ephemeral UID-bound HMAC role tokens stored only in React memory. |
| Spoofable Hardware Authorization Check | `server.ts` | 57–70, 398–405 | Client-supplied IP fields could override the server's observed public IPv4 address during admin login. | High | Fixed | Server-observed public IPv4 takes strict precedence over any client-reported IP, and non-admin callers never receive the trusted `UARC` IP. |
| Leaked Admin Vault & Answer Keys | `server/database.ts`, `server.ts` | 549–590, 179–196 | Public state endpoints and WebSocket broadcasts returned unpublished `storedExams` drafts, admin console URLs, and unseen MCQ answer keys to students. | High | Fixed | Scoped `db.getPublicState(role)` and WebSocket broadcasts by caller privilege so drafts, answer keys, and admin links remain hidden from students. |
| Client-Trusted Exam Grading | `server/database.ts`, `src/components/MemberSubmissionPortalModal.tsx` | 1054–1217 | MCQ scores and leaderboard point awards were computed in browser code before submission. | Medium | Fixed | Moved MCQ grading, answer-key verification, and streak/point updates onto the server inside `db.addSubmission`. |
| Missing Path / ID Validation | `server.ts`, `server/auth.ts` | 226–264 | Route parameters and uploaded image strings were accepted without ID format or MIME URI validation. | Medium | Fixed | Enforced `isValidDocId` on route parameters and `sanitizeImageUrls` on question/submission images. |
| Missing Browser Security Headers | `server.ts` | 73–78 | HTTP responses omitted standard defensive headers (`nosniff`, `Referrer-Policy`, `Permissions-Policy`). | Low | Fixed | Added defensive security headers middleware while keeping framing compatible with the preview container. |
| Express Dependency Vulnerability | `package.json`, `bun.lock` | — | `express` (`body-parser`) carried a known denial-of-service advisory in its older transitive release. | Medium | Fixed | Upgraded `express` to `4.22.3` (`body-parser` `1.20.9`). |

### Safeguards Verified
| Area | File | How It's Protected |
|---|---|---|
| Firebase Identity Verification | `server/auth.ts` | Verifies Firebase ID tokens cryptographically using Google's RS256 JWKS (`aud`, `iss`, `sub`, `exp`, `iat`, and `email_verified === true`). |
| Firestore Access Control | `firestore.rules` | Denies all unauthenticated traffic by default and enforces role/ownership rules plus document field and size limits. |
| Authenticated Firestore Server Sync | `server/firestoreRest.ts` | Forwards the caller's verified Firebase Bearer ID token via the Firestore REST API so server-synced operations remain bound by `firestore.rules`. |
| Passcode Hashing & Role Tokens | `server/auth.ts` | Hashes passcodes with per-user random 16-byte salts via `scryptSync`, verifies via `timingSafeEqual`, and signs short-lived role tokens with HMAC-SHA256. |
| Environment Secrets & Keys | `.env.example` | Keeps `GEMINI_API_KEY` and `ADMIN_PASSCODE` exclusively in server-side environment configuration, never exposed to client bundles. |

---

## PoC Verification

### 1. Unauthenticated Direct Firestore Read / Write Attempt
#### Summary
| Field | Value |
|---|---|
| Issue Type | Open Database Access |
| Impact | Critical |
| Affected File | `firestore.rules:1–278` |
| Test Scenario | Direct unauthenticated REST `GET` / `PATCH` against `/projects/giga-webbing-jn2tx/databases/.../documents/members` and `/credentials/admin` |

#### How It Was Fixed
Replaced permissive database rules with a default-deny policy requiring `request.auth != null && request.auth.token.email_verified == true` and strict role checks (`isAdmin()`, `isSelf()`).

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | Caller sends unauthenticated `GET` to `/credentials/admin` or `/members` | Request reaches Firestore security rules evaluator (`firestore.rules`). |
| 2 | `isAuthenticated()` evaluates `request.auth != null && request.auth.token.email_verified == true` | Returns `false`. |
| 3 | Firestore rejects the read/write before returning any document | HTTP `403 PERMISSION_DENIED` returned; zero data leaked. |

---

### 2. Unauthenticated Access to Hub State, Stored Exams, and Reset Endpoints
#### Summary
| Field | Value |
|---|---|
| Issue Type | Missing Authentication & Role Authorization |
| Impact | Critical |
| Affected File | `server.ts:91–145, 297–615` |
| Test Scenario | Unauthenticated requests to `/api/hub/state`, `/api/hub/stored-exams`, `/api/auth/uarc`, `/api/hub/reset-progress`, and WebSocket `/api/hub/ws` without `Authorization: Bearer <token>` |

#### How It Was Fixed
Added `requireFirebaseUser` and `requireAdmin` middleware on REST routes and RS256 token verification in WebSocket `connection`.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | Unauthenticated client calls `GET /api/hub/stored-exams` or `POST /api/hub/reset-progress` | Express invokes `requireAdmin` -> `requireFirebaseUser` (`server.ts`). |
| 2 | `extractBearerToken(req)` finds no Bearer token | Middleware immediately halts and responds with HTTP `401`. |
| 3 | Unauthenticated WS connects to `/api/hub/ws` without `?token=...` | `wss.on('connection')` closes socket with code `4401` before transmitting state. |

---

### 3. Hardware IP Spoofing & Plaintext Credentials Removal
#### Summary
| Field | Value |
|---|---|
| Issue Type | Hardware Check Bypass / Hardcoded Credentials |
| Impact | High |
| Affected File | `server.ts:57–70, 398–432`, `src/data/initialData.ts` |
| Test Scenario | Attacker sends `{ clientReportedIpv4: "<trusted-ip>" }` to `/api/auth/admin-login` from another public IPv4 address |

#### How It Was Fixed
`resolveHardwareCandidateIp` uses the server's observed public IPv4 exclusively whenever available, ignoring attacker-controlled body parameters, while credentials are verified with `scrypt` hashes after Google verification.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | Request reaches `POST /api/auth/admin-login` from public IP `203.0.113.50` with spoofed `clientReportedIpv4` | `requireFirebaseUser` verifies Google ID token first. |
| 2 | `getEffectiveClientIp(req)` extracts `203.0.113.50` and `resolveHardwareCandidateIp` ignores `clientReportedIpv4` | `effectiveIp` evaluates to `203.0.113.50`. |
| 3 | `effectiveIp !== uarcFromDb` check triggers | Request fails with HTTP `403 DEVICE_UNAUTHORIZED`. |
