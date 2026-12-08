import fs from 'node:fs';
import path from 'node:path';
import {
  Member,
  QuestionTask,
  StoredExam,
  Submission,
  FocusSession,
  GroupExamTimer,
  WakeUpConfig,
  CalendarSession,
} from '../src/types.ts';
import {
  INITIAL_MEMBERS,
  INITIAL_ADMIN_METADATA,
} from '../src/data/initialData.ts';
import {
  hashPasscode,
  verifyPasscode,
  isValidDocId,
  isValidIpv4,
  isSafeImageUrl,
  sanitizeImageUrls,
  BOOTSTRAPPED_ADMIN_EMAIL,
  FIREBASE_PROJECT_ID,
  FIRESTORE_DATABASE_ID,
} from './auth.ts';
import {
  fsGetDoc,
  fsListCollection,
  fsQueryIn,
  fsQueryIntRange,
  fsSetDoc,
  fsPatchDoc,
  fsDeleteDoc,
  isFirestoreQuotaBlocked,
  FirestoreQuotaError,
} from './firestoreRest.ts';

const MEMBER_IDS = INITIAL_MEMBERS.map((m) => m.id);
const SUBJECT_LIST = ['PHYSICS', 'CHEMISTRY', 'MATHS'];
const SUBMISSION_STATUSES = ['Pending Review', 'Reviewed'];

export const FIREBASE_CONSOLE_DATABASE_URL =
  `https://console.firebase.google.com/project/${FIREBASE_PROJECT_ID}/firestore/databases/${FIRESTORE_DATABASE_ID}/data`;

export interface PublicHubDatabaseState {
  members: Member[];
  questions: QuestionTask[];
  storedExams: StoredExam[];
  submissions: Submission[];
  focusSessions: FocusSession[];
  calendarSessions: CalendarSession[];
  groupExamTimer: GroupExamTimer | null;
  wakeUpConfig: WakeUpConfig;
  onlineMembers: Record<string, boolean>;
  firebaseConsoleUrl?: string;
}

export interface AdminDeviceRecord {
  deviceId: string;
  publicKeySpki: string;
  fingerprint: string;
  deviceName: string;
  enrolledByUid: string;
  enrolledAt: string;
  lastVerifiedAt?: string;
  lastSeenIp?: string;
}

interface InternalDiskDatabase {
  members: Member[];
  memberPasswordHashes?: Record<string, string>;
  adminMeta?: {
    id: string;
    username: string;
    passwordHash?: string;
    role: string;
    name?: string;
    UARC: string;
  };
  trustedAdminDevices?: AdminDeviceRecord[];
  UARC?: string;
  questions: QuestionTask[];
  questionAnswerKeys?: Record<string, Record<number, string>>;
  storedExams: StoredExam[];
  submissions: Submission[];
  focusSessions: FocusSession[];
  calendarSessions: CalendarSession[];
  groupExamTimer: GroupExamTimer | null;
  wakeUpConfig: WakeUpConfig;
  onlineMembers: Record<string, boolean>;
  rosterTeamsSeededVersion?: number;
}

const DB_DIR = path.resolve(process.cwd(), 'data');
const DB_FILE = path.join(DB_DIR, 'hub-database.json');

const DEFAULT_WAKE_UP_CONFIG: WakeUpConfig = {
  wakeUpTimeSLST: '05:30',
  wakeUpTimeUTC: '00:00',
  isPenaltyActive: false,
  deductionsPerMember: {},
  stoppedByAdmin: true,
  autoCheckEnabled: false,
};

function pickFields<T extends Record<string, any>>(obj: T, allowedKeys: string[]): Partial<T> {
  const out: Record<string, any> = {};
  for (const key of allowedKeys) {
    if (obj[key] !== undefined) {
      out[key] = obj[key];
    }
  }
  return out as Partial<T>;
}

const MEMBER_FIRESTORE_KEYS = [
  'id',
  'name',
  'username',
  'avatarColor',
  'avatarInitials',
  'avatarUrl',
  'favoriteTeam',
  'uiTheme',
  'showDriveHud',
  'streak',
  'streakDays',
  'totalPoints',
  'tasksCompleted',
  'reviewsGiven',
  'focusMinutes',
  'specialty',
  'roleTitle',
  'isOnline',
  'lastActive',
];

const QUESTION_FIRESTORE_KEYS = [
  'id',
  'title',
  'subject',
  'questionType',
  'category',
  'sourceExam',
  'timeLimitMinutes',
  'totalMarks',
  'difficulty',
  'authorId',
  'createdAt',
  'totalQuestionsCount',
  'problemStatement',
  'subQuestions',
  'keyFormulae',
  'markingScheme',
  'isAdminUpload',
  'isExpired',
  'isPaused',
  'expiresAtTimestamp',
  'pausedRemainingSeconds',
  'hasOverflowPages',
  'questionPhotoUrl',
  'questionPhotoUrls',
  'answerPhotoUrl',
  'answerPhotoUrls',
];

const SUBMISSION_FIRESTORE_KEYS = [
  'id',
  'taskId',
  'studentId',
  'ownerUid',
  'submittedAt',
  'answerContent',
  'finalAnswers',
  'durationMinutesSpent',
  'attachedNotesName',
  'status',
  'reviews',
  'mcqAnswers',
  'mcqScore',
  'mcqTotal',
  'memberAnswerPhotoUrl',
  'updatedAt',
];

const FOCUS_FIRESTORE_KEYS = [
  'id',
  'memberId',
  'ownerUid',
  'subject',
  'durationMinutes',
  'topicNotes',
  'completedAt',
];

const CALENDAR_FIRESTORE_KEYS = [
  'id',
  'title',
  'subject',
  'date',
  'startTime',
  'durationMinutes',
  'completed',
  'completedBy',
  'completedAt',
  'createdBy',
  'ownerUid',
  'createdAt',
  'notes',
];

class DatabaseManager {
  private state: InternalDiskDatabase;
  private memberPasswordHashes: Record<string, string> = {};
  private adminMeta: {
    id: string;
    username: string;
    passwordHash?: string;
    role: string;
    name?: string;
    UARC: string;
  } = {
    ...INITIAL_ADMIN_METADATA,
    UARC: '61.245.169.48',
  };
  private questionAnswerKeys: Record<string, Record<number, string>> = {};
  private lastFirestoreSyncAt = 0;
  private hasSyncedFromFirestore = false;
  private hasAdminSyncedFromFirestore = false;
  private inFlightSyncPromise: Promise<void> | null = null;
  private lastTrustedDevicesSyncAt = 0;
  private lastQuotaWarnAt = 0;
  private awardedTimerIds = new Set<string>();
  private firestoreAdminCache = new Map<string, { allowed: boolean; checkedAt: number }>();

  public async canAccessFirestoreAdmin(
    uid: string,
    email: string,
    idToken?: string
  ): Promise<boolean> {
    if (email === BOOTSTRAPPED_ADMIN_EMAIL) return true;
    if (!idToken || !isValidDocId(uid)) return false;

    const cached = this.firestoreAdminCache.get(uid);
    if (cached && Date.now() - cached.checkedAt < 60000) {
      return cached.allowed;
    }

    try {
      const adminDoc = await fsGetDoc(`admins/${uid}`, idToken);
      const allowed = Boolean(adminDoc);
      this.firestoreAdminCache.set(uid, { allowed, checkedAt: Date.now() });
      return allowed;
    } catch {
      this.firestoreAdminCache.set(uid, { allowed: false, checkedAt: Date.now() });
      return false;
    }
  }

  constructor() {
    this.state = this.loadInitialLocalState();
    this.setAllMembersOffline();
  }

  private sanitizeMember(raw: any): Member {
    const initM = INITIAL_MEMBERS.find((im) => im.id === raw?.id);
    const safePoints = raw?.totalPoints !== undefined ? Math.max(0, Number(raw.totalPoints) || 0) : 100;
    const rawAvatar = typeof raw?.avatarUrl === 'string' ? raw.avatarUrl : '';
    const validAvatar =
      rawAvatar && isSafeImageUrl(rawAvatar) && rawAvatar.length <= 950000
        ? rawAvatar
        : undefined;
    const allowedTeams = ['green', 'mercedes', 'ferrari', 'redbull', 'mclaren', 'racingbulls', 'alpine'];
    const favoriteTeam = allowedTeams.includes(raw?.favoriteTeam)
      ? raw.favoriteTeam
      : initM?.favoriteTeam || 'green';
    const uiTheme: 'dark' | 'light' = raw?.uiTheme === 'light' ? 'light' : 'dark';
    const showDriveHud: boolean = raw?.showDriveHud !== false;
    const base = {
      ...(initM || {}),
      ...raw,
      avatarUrl: validAvatar,
      favoriteTeam,
      uiTheme,
      showDriveHud,
      totalPoints: safePoints,
      streak: Math.max(0, Number(raw?.streak ?? initM?.streak ?? 0) || 0),
      streakDays: Math.max(0, Number(raw?.streakDays ?? raw?.streak ?? initM?.streakDays ?? 0) || 0),
      tasksCompleted: Math.max(0, Number(raw?.tasksCompleted ?? 0) || 0),
      reviewsGiven: Math.max(0, Number(raw?.reviewsGiven ?? 0) || 0),
      focusMinutes: Math.max(0, Number(raw?.focusMinutes ?? 0) || 0),
    } as Record<string, any>;
    // Never retain plaintext password fields on Member objects
    delete base.password;
    delete base.passwordHash;
    return base as Member;
  }

  private loadInitialLocalState(): InternalDiskDatabase {
    try {
      if (!fs.existsSync(DB_DIR)) {
        fs.mkdirSync(DB_DIR, { recursive: true });
      }

      if (fs.existsSync(DB_FILE)) {
        const raw = fs.readFileSync(DB_FILE, 'utf-8');
        const parsed = JSON.parse(raw) as any;

        const hashes: Record<string, string> = { ...(parsed.memberPasswordHashes || {}) };
        const needsTeamSeed = Number(parsed.rosterTeamsSeededVersion || 0) < 2;
        const members: Member[] =
          Array.isArray(parsed.members) && parsed.members.length > 0
            ? parsed.members.map((m: any) => {
                // Migrate legacy plaintext password -> scrypt hash automatically
                if (typeof m.password === 'string' && m.password.trim() && !hashes[m.id]) {
                  hashes[m.id] = hashPasscode(m.password.trim());
                }
                const initMatch = needsTeamSeed ? INITIAL_MEMBERS.find((im) => im.id === m.id) : undefined;
                return this.sanitizeMember(
                  initMatch ? { ...m, favoriteTeam: initMatch.favoriteTeam } : m
                );
              })
            : INITIAL_MEMBERS.map((m) => this.sanitizeMember(m));

        this.memberPasswordHashes = hashes;

        // Migrate legacy plaintext adminCredentials -> scrypt hash
        const rawAdmin = parsed.adminMeta || parsed.adminCredentials;
        let adminHash = rawAdmin?.passwordHash;
        if (!adminHash && typeof rawAdmin?.password === 'string' && rawAdmin.password.trim()) {
          adminHash = hashPasscode(rawAdmin.password.trim());
        }
        const effectiveUARC =
          (isValidIpv4(rawAdmin?.UARC) ? rawAdmin.UARC.trim() : '') ||
          (isValidIpv4(parsed.UARC) ? parsed.UARC.trim() : '') ||
          '61.245.169.48';

        this.adminMeta = {
          id: 'admin',
          username: rawAdmin?.username || 'admin',
          passwordHash: adminHash,
          role: 'admin',
          name: 'Administrator',
          UARC: effectiveUARC,
        };

        // Extract question answer keys into isolated server map
        const keysMap: Record<string, Record<number, string>> = {
          ...(parsed.questionAnswerKeys || {}),
        };
        const cleanQuestions: QuestionTask[] = (parsed.questions || []).map((q: any) => {
          if (q.mcqAnswerKey && typeof q.mcqAnswerKey === 'object') {
            keysMap[q.id] = q.mcqAnswerKey;
          }
          const copy = { ...q };
          delete copy.mcqAnswerKey;
          return copy;
        });
        this.questionAnswerKeys = keysMap;

        const migrated: InternalDiskDatabase = {
          members,
          memberPasswordHashes: this.memberPasswordHashes,
          adminMeta: this.adminMeta,
          trustedAdminDevices: Array.isArray(parsed.trustedAdminDevices)
            ? parsed.trustedAdminDevices.filter(
                (d: any) => d && isValidDocId(d.deviceId) && typeof d.publicKeySpki === 'string'
              )
            : [],
          UARC: effectiveUARC,
          questions: cleanQuestions,
          questionAnswerKeys: this.questionAnswerKeys,
          storedExams: parsed.storedExams || [],
          submissions: parsed.submissions || [],
          focusSessions: parsed.focusSessions || [],
          calendarSessions: parsed.calendarSessions || [],
          groupExamTimer: parsed.groupExamTimer || null,
          wakeUpConfig: {
            ...DEFAULT_WAKE_UP_CONFIG,
            ...(parsed.wakeUpConfig || {}),
            wakeUpTimeSLST: parsed.wakeUpConfig?.wakeUpTimeSLST || '05:30',
            isPenaltyActive: false,
            stoppedByAdmin: true,
            deductionsPerMember: {},
          },
          onlineMembers: parsed.onlineMembers || {},
          rosterTeamsSeededVersion: 2,
        };

        // Rewrite sanitized file without plaintext passwords
        this.saveStateToDisk(migrated);
        return migrated;
      }
    } catch (err) {
      console.error('Error loading local state:', err);
    }

    const defaultState: InternalDiskDatabase = {
      members: INITIAL_MEMBERS.map((m) => this.sanitizeMember(m)),
      memberPasswordHashes: {},
      adminMeta: this.adminMeta,
      trustedAdminDevices: [],
      UARC: this.adminMeta.UARC,
      questions: [],
      questionAnswerKeys: {},
      storedExams: [],
      submissions: [],
      focusSessions: [],
      calendarSessions: [],
      groupExamTimer: null,
      wakeUpConfig: DEFAULT_WAKE_UP_CONFIG,
      onlineMembers: {},
      rosterTeamsSeededVersion: 2,
    };
    this.saveStateToDisk(defaultState);
    return defaultState;
  }

  private saveStateToDisk(stateToSave?: InternalDiskDatabase): void {
    try {
      if (!fs.existsSync(DB_DIR)) {
        fs.mkdirSync(DB_DIR, { recursive: true });
      }
      const target = stateToSave || this.state;
      target.memberPasswordHashes = { ...this.memberPasswordHashes };
      target.adminMeta = { ...this.adminMeta };
      target.trustedAdminDevices = [...(this.state?.trustedAdminDevices || target.trustedAdminDevices || [])];
      target.questionAnswerKeys = { ...this.questionAnswerKeys };
      target.UARC = this.adminMeta.UARC;

      const tmpFile = `${DB_FILE}.tmp`;
      fs.writeFileSync(tmpFile, JSON.stringify(target, null, 2), 'utf-8');
      fs.renameSync(tmpFile, DB_FILE);
    } catch (err) {
      console.error('Failed to persist state to disk:', err);
    }
  }

  /**
   * Synchronizes state from Cloud Firestore using the authenticated caller's Firebase ID Token.
   * Respects firestore.rules per-user identity; never makes unauthenticated Firestore calls.
   */
  public async syncFromFirestore(
    idToken: string,
    isAdminCaller: boolean,
    isBootstrappedAdminCaller = false,
    force = false
  ): Promise<void> {
    if (isFirestoreQuotaBlocked()) {
      return;
    }

    const now = Date.now();
    const alreadyHydratedForRole = isAdminCaller && isBootstrappedAdminCaller
      ? this.hasAdminSyncedFromFirestore
      : this.hasSyncedFromFirestore;
    const minIntervalMs = alreadyHydratedForRole ? 300_000 : 15_000;

    if (!force && now - this.lastFirestoreSyncAt < minIntervalMs) {
      return;
    }

    if (this.inFlightSyncPromise) {
      return this.inFlightSyncPromise;
    }

    this.lastFirestoreSyncAt = now;
    const run = (async () => {
    try {
      const membersDocs = await fsQueryIn<Member>('members', 'id', MEMBER_IDS, idToken);
      if (membersDocs.length === 0 && isBootstrappedAdminCaller) {
        // First-run seeding as authenticated primary administrator
        for (const m of this.state.members) {
          await fsSetDoc(
            `members/${m.id}`,
            pickFields(m, MEMBER_FIRESTORE_KEYS),
            idToken
          );
        }
        await fsSetDoc(
          'credentials/admin',
          {
            id: 'admin',
            username: this.adminMeta.username,
            ...(this.adminMeta.passwordHash ? { passwordHash: this.adminMeta.passwordHash } : {}),
            role: 'admin',
            name: 'Administrator',
            UARC: this.adminMeta.UARC,
            updatedAt: new Date().toISOString(),
          },
          idToken
        );
        await fsSetDoc(
          'config/hub_config',
          {
            ...this.state.wakeUpConfig,
            groupExamTimer: this.state.groupExamTimer,
            rosterTeamsSeededVersion: 2,
            updatedAt: new Date().toISOString(),
          },
          idToken
        );
      } else if (membersDocs.length > 0) {
        const loadedMembers = membersDocs.map((d) =>
          this.sanitizeMember({
            ...d.data,
            id: d.data.id || d.id,
            isOnline: this.state.onlineMembers[d.data.id || d.id] ?? false,
          })
        );
        loadedMembers.sort((a, b) => {
          const idxA = INITIAL_MEMBERS.findIndex((im) => im.id === a.id);
          const idxB = INITIAL_MEMBERS.findIndex((im) => im.id === b.id);
          return (idxA >= 0 ? idxA : 99) - (idxB >= 0 ? idxB : 99);
        });
        this.state.members = loadedMembers;
      }

      // Sync shared collections using query predicates provable by firestore.rules
      const [qDocs, subDocs, focusDocs, calDocs, cfgDoc] = await Promise.all([
        fsQueryIn<QuestionTask>('questions', 'subject', SUBJECT_LIST, idToken).catch(() => []),
        fsQueryIn<Submission>('submissions', 'status', SUBMISSION_STATUSES, idToken).catch(() => []),
        fsQueryIn<FocusSession>('focusSessions', 'subject', SUBJECT_LIST, idToken).catch(() => []),
        fsQueryIn<CalendarSession>('calendarSessions', 'subject', SUBJECT_LIST, idToken).catch(() => []),
        fsGetDoc<any>('config/hub_config', idToken).catch(() => null),
      ]);

      if (qDocs.length > 0) {
        const qs: QuestionTask[] = [];
        for (const d of qDocs) {
          const qData = { ...d.data, id: d.data.id || d.id };
          if ((qData as any).mcqAnswerKey) {
            this.questionAnswerKeys[qData.id] = (qData as any).mcqAnswerKey;
            delete (qData as any).mcqAnswerKey;
          }
          if (qData.hasOverflowPages) {
            const pagesDocs = await fsQueryIntRange<{ index: number; dataUrl: string }>(
              `questions/${qData.id}/pages`,
              'index',
              0,
              100,
              idToken
            ).catch(() => []);
            const pages = pagesDocs
              .map((p) => p.data)
              .sort((a, b) => a.index - b.index)
              .map((p) => p.dataUrl)
              .filter(isSafeImageUrl);
            if (pages.length > 0) {
              qData.questionPhotoUrls = pages;
              qData.questionPhotoUrl = pages[0];
            }
          }
          qs.push(qData);
        }
        this.state.questions = qs;
      }

      if (subDocs.length > 0) {
        this.state.submissions = subDocs.map((d) => ({ ...d.data, id: d.data.id || d.id }));
      }

      if (focusDocs.length > 0) {
        this.state.focusSessions = focusDocs.map((d) => ({ ...d.data, id: d.data.id || d.id }));
      }

      if (calDocs.length > 0) {
        this.state.calendarSessions = calDocs
          .map((d) => ({ ...d.data, id: d.data.id || d.id }))
          .sort((a, b) => `${a.date} ${a.startTime}`.localeCompare(`${b.date} ${b.startTime}`));
      }

      if (cfgDoc) {
        this.state.wakeUpConfig = {
          ...DEFAULT_WAKE_UP_CONFIG,
          ...cfgDoc,
          wakeUpTimeSLST: cfgDoc.wakeUpTimeSLST || '05:30',
          isPenaltyActive: false,
          stoppedByAdmin: true,
          deductionsPerMember: {},
        };
        if (cfgDoc.groupExamTimer !== undefined) {
          this.state.groupExamTimer = cfgDoc.groupExamTimer;
        }
      }

      // One-time roster team seed v2 (Sanuka->Red Bull, Kusal->Mercedes, Ishan->Racing Bulls, Shamila->Alpine, Methupa->McLaren, Pulasthi->Ferrari)
      const remoteSeedVersion = Number(cfgDoc?.rosterTeamsSeededVersion || 0);
      if (remoteSeedVersion < 2) {
        this.state.members = this.state.members.map((m) => {
          const initMatch = INITIAL_MEMBERS.find((im) => im.id === m.id);
          return initMatch ? this.sanitizeMember({ ...m, favoriteTeam: initMatch.favoriteTeam }) : m;
        });
        this.state.rosterTeamsSeededVersion = 2;

        if (isAdminCaller && isBootstrappedAdminCaller) {
          for (const initM of INITIAL_MEMBERS) {
            await fsPatchDoc(
              `members/${initM.id}`,
              { favoriteTeam: initM.favoriteTeam },
              ['favoriteTeam'],
              idToken
            ).catch(() => {});
          }
          await fsPatchDoc(
            'config/hub_config',
            { rosterTeamsSeededVersion: 2, updatedAt: new Date().toISOString() },
            ['rosterTeamsSeededVersion', 'updatedAt'],
            idToken
          ).catch(() => {});
        }
      }

      // Admin-only collections: credentials, questionKeys, storedExams, adminDevices
      if (isAdminCaller && isBootstrappedAdminCaller) {
        try {
          const adminDoc = await fsGetDoc<any>('credentials/admin', idToken);
          if (adminDoc) {
            const liveUarc = String(adminDoc.UARC || adminDoc.URAC || adminDoc.uarc || '').trim();
            if (isValidIpv4(liveUarc)) {
              this.adminMeta.UARC = liveUarc;
            }
            if (typeof adminDoc.passwordHash === 'string' && adminDoc.passwordHash.includes(':')) {
              this.adminMeta.passwordHash = adminDoc.passwordHash;
            } else if (typeof adminDoc.password === 'string' && adminDoc.password.trim()) {
              this.adminMeta.passwordHash = hashPasscode(adminDoc.password.trim());
            }
          }
        } catch {
          // ignore
        }

        try {
          const keyDocs = await fsListCollection<{ questionId: string; mcqAnswerKey: Record<number, string> }>(
            'questionKeys',
            idToken
          );
          for (const kd of keyDocs) {
            if (kd.data?.mcqAnswerKey) {
              this.questionAnswerKeys[kd.id] = kd.data.mcqAnswerKey;
            }
          }
        } catch {
          // ignore
        }

        try {
          const storedDocs = await fsListCollection<StoredExam>('storedExams', idToken);
          const drafts: StoredExam[] = [];
          for (const d of storedDocs) {
            const draft = { ...d.data, id: d.data.id || d.id };
            let pages = sanitizeImageUrls(draft.questionPhotoUrls);
            if (pages.length === 0) {
              const pDocs = await fsListCollection<{ index: number; dataUrl: string }>(
                `storedExams/${draft.id}/pages`,
                idToken
              ).catch(() => []);
              pages = pDocs
                .map((p) => p.data)
                .sort((a, b) => a.index - b.index)
                .map((p) => p.dataUrl)
                .filter(isSafeImageUrl);
            }
            drafts.push({ ...draft, questionPhotoUrls: pages });
          }
          drafts.sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
          this.state.storedExams = drafts;
        } catch {
          // ignore
        }

        try {
          const memberCredDocs = await fsListCollection<{ id: string; passwordHash: string }>(
            'memberCredentials',
            idToken
          );
          for (const mc of memberCredDocs) {
            if (mc.data?.passwordHash && mc.data.passwordHash.includes(':')) {
              this.memberPasswordHashes[mc.id] = mc.data.passwordHash;
            }
          }
        } catch {
          // ignore
        }

        await this.syncTrustedDevices(idToken, false, true);
      }

      this.hasSyncedFromFirestore = true;
      if (isAdminCaller && isBootstrappedAdminCaller) {
        this.hasAdminSyncedFromFirestore = true;
      }
      this.lastFirestoreSyncAt = Date.now();
      this.saveStateToDisk();
    } catch (err: any) {
      this.lastFirestoreSyncAt = Date.now();
      const msg = String(err?.message || err || '');
      if (err instanceof FirestoreQuotaError || msg.includes('429') || msg.includes('Quota')) {
        if (Date.now() - this.lastQuotaWarnAt > 300_000) {
          this.lastQuotaWarnAt = Date.now();
          console.warn('[Firestore] Daily quota reached; serving cleanly from local server cache.');
        }
      } else {
        console.warn('[Firestore] Authenticated sync note:', msg);
      }
    } finally {
      this.inFlightSyncPromise = null;
    }
    })();

    this.inFlightSyncPromise = run;
    return run;
  }

  /**
   * Returns sanitized state safe for the caller's privilege level.
   * Never leaks credentials, hashes, UARC, storedExams, or unseen MCQ answer keys to students.
   */
  public getPublicState(callerRole: 'student' | 'admin' = 'student'): PublicHubDatabaseState {
    const isAdmin = callerRole === 'admin';
    const sanitizedMembers = this.state.members.map((m) => this.sanitizeMember(m));

    const sanitizedQuestions = this.state.questions.map((q) => {
      const answerKey = this.questionAnswerKeys[q.id];
      if (isAdmin) {
        return {
          ...q,
          ...(answerKey ? { mcqAnswerKey: answerKey } : {}),
        };
      }
      // Strip unpublished answer keys & model answers for MCQ from student responses
      const copy: QuestionTask = {
        ...q,
        mcqAnswerKey: undefined,
        answerPhotoUrl: q.questionType === 'MCQ' ? undefined : q.answerPhotoUrl,
        answerPhotoUrls: q.questionType === 'MCQ' ? undefined : q.answerPhotoUrls,
        markingScheme:
          q.questionType === 'MCQ'
            ? (q.markingScheme || []).map((ms) => ({
                ...ms,
                modelAnswerSnippet: 'Evaluated automatically upon submission.',
              }))
            : q.markingScheme,
      };
      return copy;
    });

    return {
      members: sanitizedMembers,
      questions: sanitizedQuestions,
      storedExams: isAdmin ? [...(this.state.storedExams || [])] : [],
      submissions: [...this.state.submissions],
      focusSessions: [...this.state.focusSessions],
      calendarSessions: [...(this.state.calendarSessions || [])],
      onlineMembers: { ...this.state.onlineMembers },
      wakeUpConfig: { ...this.state.wakeUpConfig },
      groupExamTimer: this.state.groupExamTimer ? { ...this.state.groupExamTimer } : null,
      firebaseConsoleUrl: isAdmin ? FIREBASE_CONSOLE_DATABASE_URL : undefined,
    };
  }

  public getRawTimerState(): GroupExamTimer | null {
    return this.state.groupExamTimer ? { ...this.state.groupExamTimer } : null;
  }

  public getRawWakeUpConfig(): WakeUpConfig {
    return { ...this.state.wakeUpConfig };
  }

  // --- ADMIN AUTHENTICATION & UARC ---
  public isAdminPasscodeConfigured(): boolean {
    return Boolean(
      (process.env.ADMIN_PASSCODE && process.env.ADMIN_PASSCODE.trim().length > 0) ||
        this.adminMeta.passwordHash
    );
  }

  public verifyAdminCredentials(username: string, passcode: string): boolean {
    const cleanUser = username.trim().toLowerCase();
    const expectedUser = (this.adminMeta.username || 'admin').toLowerCase();
    if (cleanUser !== expectedUser && cleanUser !== 'administrator' && cleanUser !== 'admin') {
      return false;
    }

    const envPass = process.env.ADMIN_PASSCODE?.trim();
    if (envPass) {
      const providedBuf = Buffer.from(passcode.trim(), 'utf-8');
      const expectedBuf = Buffer.from(envPass, 'utf-8');
      if (providedBuf.length === expectedBuf.length) {
        const cryptoTimingEqual =
          providedBuf.length > 0 &&
          verifyPasscode(passcode.trim(), hashPasscode(envPass));
        if (cryptoTimingEqual) return true;
      }
    }

    if (this.adminMeta.passwordHash) {
      return verifyPasscode(passcode.trim(), this.adminMeta.passwordHash);
    }

    return false;
  }

  public async configureAdminPasscode(newPasscode: string, idToken?: string): Promise<void> {
    const clean = newPasscode.trim();
    if (clean.length < 4 || clean.length > 128) {
      throw new Error('Admin passcode must be between 4 and 128 characters.');
    }
    const hash = hashPasscode(clean);
    this.adminMeta.passwordHash = hash;
    this.saveStateToDisk();

    if (idToken) {
      await fsSetDoc(
        'credentials/admin',
        {
          id: 'admin',
          username: this.adminMeta.username || 'admin',
          passwordHash: hash,
          role: 'admin',
          name: 'Administrator',
          UARC: this.adminMeta.UARC,
          updatedAt: new Date().toISOString(),
        },
        idToken
      ).catch((err) => console.warn('[Firestore] configureAdminPasscode sync note:', err?.message || err));
    }
  }

  public async ensureMemberHashLoaded(usernameOrId: string, idToken?: string): Promise<void> {
    const clean = usernameOrId.trim().toLowerCase();
    const member = this.state.members.find(
      (m) => m.id.toLowerCase() === clean || m.username.toLowerCase() === clean
    );
    if (!member || !idToken) return;
    try {
      const credDoc = await fsGetDoc<{ id: string; passwordHash: string }>(
        `memberCredentials/${member.id}`,
        idToken
      );
      if (credDoc?.passwordHash && credDoc.passwordHash.includes(':')) {
        this.memberPasswordHashes[member.id] = credDoc.passwordHash;
        this.saveStateToDisk();
      }
    } catch {
      // ignore transient Firestore lookup issues
    }
  }

  public verifyStudentCredentials(username: string, passcode: string): {
    matchedMember?: Member;
    needsInitialization?: boolean;
  } {
    const cleanUser = username.trim().toLowerCase();
    const cleanPass = passcode.trim();
    const member = this.state.members.find((m) => m.username.toLowerCase() === cleanUser);
    if (!member) return {};

    const storedHash = this.memberPasswordHashes[member.id];
    if (!storedHash) {
      return { matchedMember: member, needsInitialization: true };
    }
    if (verifyPasscode(cleanPass, storedHash)) {
      return { matchedMember: member, needsInitialization: false };
    }
    return {};
  }

  public async setMemberPasscode(
    memberId: string,
    passcode: string,
    idToken?: string,
    callerUid?: string
  ): Promise<void> {
    const clean = passcode.trim();
    if (clean.length < 3 || clean.length > 128) {
      throw new Error('Passcode must be between 3 and 128 characters.');
    }
    const hash = hashPasscode(clean);
    this.memberPasswordHashes[memberId] = hash;
    this.saveStateToDisk();

    if (idToken && isValidDocId(memberId)) {
      await fsSetDoc(
        `memberCredentials/${memberId}`,
        {
          id: memberId,
          passwordHash: hash,
          updatedAt: new Date().toISOString(),
          ...(callerUid && isValidDocId(callerUid) ? { updatedByUid: callerUid } : {}),
        },
        idToken
      ).catch((err) => console.warn('[Firestore] setMemberPasscode sync note:', err?.message || err));
    }
  }

  public async changeMemberPasscode(
    memberId: string,
    currentPasscode: string,
    newPasscode: string,
    options: { isAdmin?: boolean; idToken?: string; callerUid?: string } = {}
  ): Promise<void> {
    const member = this.state.members.find((m) => m.id === memberId);
    if (!member) {
      throw new Error('Member profile not found.');
    }
    const cleanNew = newPasscode.trim();
    if (cleanNew.length < 4 || cleanNew.length > 128) {
      throw new Error('New passcode must be between 4 and 128 characters.');
    }

    await this.ensureMemberHashLoaded(memberId, options.idToken);
    const storedHash = this.memberPasswordHashes[memberId];
    if (!options.isAdmin && storedHash) {
      if (!currentPasscode.trim() || !verifyPasscode(currentPasscode.trim(), storedHash)) {
        throw new Error('Current passcode does not match.');
      }
    }

    await this.setMemberPasscode(memberId, cleanNew, options.idToken, options.callerUid);
  }

  public async updateMemberAvatar(
    memberId: string,
    avatarUrl: string,
    idToken?: string
  ): Promise<Member | null> {
    if (!isValidDocId(memberId)) return null;
    const clean = typeof avatarUrl === 'string' ? avatarUrl.trim() : '';
    if (clean !== '' && (!isSafeImageUrl(clean) || clean.length > 950000)) {
      throw new Error('Profile photo must be a valid JPEG, PNG, or WEBP image under 900 KB.');
    }

    let updatedMember: Member | null = null;
    this.state.members = this.state.members.map((m) => {
      if (m.id === memberId) {
        updatedMember = this.sanitizeMember({
          ...m,
          avatarUrl: clean || undefined,
        });
        return updatedMember;
      }
      return m;
    });

    if (!updatedMember) return null;
    this.saveStateToDisk();

    if (idToken) {
      await fsPatchDoc(
        `members/${memberId}`,
        { avatarUrl: clean },
        ['avatarUrl'],
        idToken
      ).catch((err) => console.warn('[Firestore] updateMemberAvatar sync note:', err?.message || err));
    }

    return updatedMember;
  }

  public async updateMemberTeam(
    memberId: string,
    favoriteTeam: string,
    idToken?: string
  ): Promise<Member | null> {
    if (!isValidDocId(memberId)) return null;
    const allowedTeams = ['green', 'mercedes', 'ferrari', 'redbull', 'mclaren', 'racingbulls', 'alpine'];
    const cleanTeam = allowedTeams.includes(favoriteTeam) ? favoriteTeam : '';
    if (!cleanTeam) {
      throw new Error('Selected F1 constructor team is invalid.');
    }

    let updatedMember: Member | null = null;
    this.state.members = this.state.members.map((m) => {
      if (m.id === memberId) {
        updatedMember = this.sanitizeMember({
          ...m,
          favoriteTeam: cleanTeam,
        });
        return updatedMember;
      }
      return m;
    });

    if (!updatedMember) return null;
    this.saveStateToDisk();

    if (idToken) {
      await fsPatchDoc(
        `members/${memberId}`,
        { favoriteTeam: cleanTeam },
        ['favoriteTeam'],
        idToken
      ).catch((err) => console.warn('[Firestore] updateMemberTeam sync note:', err?.message || err));
    }

    return updatedMember;
  }

  public async updateMemberUiTheme(
    memberId: string,
    uiTheme: string,
    idToken?: string
  ): Promise<Member | null> {
    if (!isValidDocId(memberId)) return null;
    const cleanTheme: 'dark' | 'light' =
      uiTheme === 'light' ? 'light' : uiTheme === 'dark' ? 'dark' : ('' as any);
    if (!cleanTheme) {
      throw new Error('Selected interface theme is invalid.');
    }

    let updatedMember: Member | null = null;
    this.state.members = this.state.members.map((m) => {
      if (m.id === memberId) {
        updatedMember = this.sanitizeMember({
          ...m,
          uiTheme: cleanTheme,
        });
        return updatedMember;
      }
      return m;
    });

    if (!updatedMember) return null;
    this.saveStateToDisk();

    if (idToken) {
      await fsPatchDoc(
        `members/${memberId}`,
        { uiTheme: cleanTheme },
        ['uiTheme'],
        idToken
      ).catch((err) => console.warn('[Firestore] updateMemberUiTheme sync note:', err?.message || err));
    }

    return updatedMember;
  }

  public async updateMemberDriveHud(
    memberId: string,
    showDriveHud: boolean,
    idToken?: string
  ): Promise<Member | null> {
    if (!isValidDocId(memberId)) return null;
    const cleanShow = Boolean(showDriveHud);

    let updatedMember: Member | null = null;
    this.state.members = this.state.members.map((m) => {
      if (m.id === memberId) {
        updatedMember = this.sanitizeMember({
          ...m,
          showDriveHud: cleanShow,
        });
        return updatedMember;
      }
      return m;
    });

    if (!updatedMember) return null;
    this.saveStateToDisk();

    if (idToken) {
      await fsPatchDoc(
        `members/${memberId}`,
        { showDriveHud: cleanShow },
        ['showDriveHud'],
        idToken
      ).catch((err) => console.warn('[Firestore] updateMemberDriveHud sync note:', err?.message || err));
    }

    return updatedMember;
  }

  public async updateMemberDetails(
    memberId: string,
    updates: { name?: string; roleTitle?: string; specialty?: string },
    idToken?: string
  ): Promise<Member | null> {
    if (!isValidDocId(memberId)) return null;

    const cleanName = typeof updates.name === 'string' ? updates.name.trim().slice(0, 64) : '';
    if (!cleanName) {
      throw new Error('Driver name must be between 1 and 64 characters.');
    }

    const words = cleanName.split(/\s+/).filter(Boolean);
    const derivedInitials =
      words.length >= 2
        ? `${words[0][0] || ''}${words[1][0] || ''}`.toUpperCase()
        : cleanName.slice(0, 2).toUpperCase();

    const hasRoleTitle = typeof updates.roleTitle === 'string';
    const hasSpecialty = typeof updates.specialty === 'string';
    const cleanRoleTitle = hasRoleTitle ? updates.roleTitle!.trim().slice(0, 100) : undefined;
    const cleanSpecialty = hasSpecialty ? updates.specialty!.trim().slice(0, 200) : undefined;

    const existing = this.state.members.find((m) => m.id === memberId);
    if (!existing) return null;

    const updatedMember: Member = this.sanitizeMember({
      ...existing,
      name: cleanName,
      avatarInitials: derivedInitials || existing.avatarInitials,
      ...(hasRoleTitle && cleanRoleTitle ? { roleTitle: cleanRoleTitle } : {}),
      ...(hasSpecialty && cleanSpecialty ? { specialty: cleanSpecialty } : {}),
    });

    this.state.members = this.state.members.map((m) => (m.id === memberId ? updatedMember : m));
    this.saveStateToDisk();

    if (idToken) {
      const firestorePayload: Record<string, any> = {
        name: updatedMember.name,
        avatarInitials: updatedMember.avatarInitials,
        roleTitle: updatedMember.roleTitle,
        specialty: updatedMember.specialty,
      };
      await fsPatchDoc(
        `members/${memberId}`,
        firestorePayload,
        ['name', 'avatarInitials', 'roleTitle', 'specialty'],
        idToken
      ).catch((err) => console.warn('[Firestore] updateMemberDetails sync note:', err?.message || err));
    }

    return updatedMember;
  }

  public async getLiveUARC(idToken?: string, isAdminCaller = false): Promise<string> {
    if (idToken && isAdminCaller) {
      try {
        const adminDoc = await fsGetDoc<any>('credentials/admin', idToken);
        if (adminDoc) {
          const liveUarc = String(adminDoc.UARC || adminDoc.URAC || adminDoc.uarc || '').trim();
          if (isValidIpv4(liveUarc)) {
            this.adminMeta.UARC = liveUarc;
            this.state.UARC = liveUarc;
            this.saveStateToDisk();
            return liveUarc;
          }
        }
      } catch (err: any) {
        console.warn('[Firestore] getLiveUARC fetch note:', err?.message || err);
      }
    }
    return this.adminMeta.UARC || this.state.UARC || '61.245.169.48';
  }

  public async setUARC(newIp: string, idToken?: string): Promise<string> {
    const cleanIp = newIp.trim();
    if (!isValidIpv4(cleanIp)) {
      throw new Error('Valid IPv4 address required for UARC.');
    }
    this.adminMeta.UARC = cleanIp;
    this.state.UARC = cleanIp;
    this.saveStateToDisk();

    if (idToken) {
      await fsSetDoc(
        'credentials/admin',
        {
          id: 'admin',
          username: this.adminMeta.username || 'admin',
          ...(this.adminMeta.passwordHash ? { passwordHash: this.adminMeta.passwordHash } : {}),
          role: 'admin',
          name: 'Administrator',
          UARC: cleanIp,
          updatedAt: new Date().toISOString(),
        },
        idToken
      ).catch((err) => console.warn('[Firestore] setUARC sync note:', err?.message || err));
    }

    return cleanIp;
  }

  // --- CRYPTOGRAPHIC TRUSTED ADMIN HARDWARE DEVICES ---
  public async syncTrustedDevices(
    idToken?: string,
    force = false,
    isBootstrappedAdminCaller = false
  ): Promise<AdminDeviceRecord[]> {
    const now = Date.now();
    if (
      !idToken ||
      !isBootstrappedAdminCaller ||
      isFirestoreQuotaBlocked() ||
      (!force && now - this.lastTrustedDevicesSyncAt < 120_000)
    ) {
      return [...(this.state.trustedAdminDevices || [])];
    }

    this.lastTrustedDevicesSyncAt = now;
    try {
      const docs = await fsListCollection<AdminDeviceRecord>('adminDevices', idToken);
      const valid = docs
        .map((d) => ({
          ...d.data,
          deviceId: d.data?.deviceId || d.id,
        }))
        .filter((d) => isValidDocId(d.deviceId) && typeof d.publicKeySpki === 'string');

      this.state.trustedAdminDevices = valid;
      this.saveStateToDisk();
      this.lastTrustedDevicesSyncAt = Date.now();
    } catch (err: any) {
      const msg = String(err?.message || err || '');
      if (!(err instanceof FirestoreQuotaError || msg.includes('429') || msg.includes('Quota'))) {
        console.warn('[Firestore] syncTrustedDevices note:', msg);
      }
    }

    return [...(this.state.trustedAdminDevices || [])];
  }

  public getTrustedDevices(): AdminDeviceRecord[] {
    return [...(this.state.trustedAdminDevices || [])];
  }

  public getTrustedDevice(deviceId: string): AdminDeviceRecord | undefined {
    return (this.state.trustedAdminDevices || []).find((d) => d.deviceId === deviceId);
  }

  public async enrollTrustedDevice(
    record: AdminDeviceRecord,
    idToken?: string
  ): Promise<AdminDeviceRecord> {
    const cleanRecord: AdminDeviceRecord = {
      deviceId: record.deviceId,
      publicKeySpki: record.publicKeySpki,
      fingerprint: String(record.fingerprint || '').slice(0, 64),
      deviceName: String(record.deviceName || 'Admin Browser').slice(0, 120),
      enrolledByUid: String(record.enrolledByUid || '').slice(0, 128),
      enrolledAt: record.enrolledAt || new Date().toISOString(),
      lastVerifiedAt: record.lastVerifiedAt || new Date().toISOString(),
      ...(record.lastSeenIp ? { lastSeenIp: String(record.lastSeenIp).slice(0, 64) } : {}),
    };

    const existing = this.state.trustedAdminDevices || [];
    this.state.trustedAdminDevices = [
      cleanRecord,
      ...existing.filter((d) => d.deviceId !== cleanRecord.deviceId),
    ];
    this.saveStateToDisk();

    if (idToken && isValidDocId(cleanRecord.deviceId)) {
      await fsSetDoc(`adminDevices/${cleanRecord.deviceId}`, cleanRecord, idToken).catch((err) =>
        console.warn('[Firestore] enrollTrustedDevice sync note:', err?.message || err)
      );
    }

    return cleanRecord;
  }

  public async touchTrustedDevice(
    deviceId: string,
    lastSeenIp?: string,
    idToken?: string
  ): Promise<void> {
    if (!isValidDocId(deviceId)) return;
    const nowIso = new Date().toISOString();
    const safeIp = lastSeenIp ? String(lastSeenIp).slice(0, 64) : undefined;
    let found = false;

    this.state.trustedAdminDevices = (this.state.trustedAdminDevices || []).map((d) => {
      if (d.deviceId === deviceId) {
        found = true;
        return {
          ...d,
          lastVerifiedAt: nowIso,
          ...(safeIp ? { lastSeenIp: safeIp } : {}),
        };
      }
      return d;
    });

    if (!found) return;
    this.saveStateToDisk();

    if (idToken) {
      const patchFields = safeIp ? ['lastVerifiedAt', 'lastSeenIp'] : ['lastVerifiedAt'];
      const patchBody = safeIp
        ? { lastVerifiedAt: nowIso, lastSeenIp: safeIp }
        : { lastVerifiedAt: nowIso };
      fsPatchDoc(`adminDevices/${deviceId}`, patchBody, patchFields, idToken).catch(() => {});
    }
  }

  public async revokeTrustedDevice(deviceId: string, idToken?: string): Promise<boolean> {
    if (!isValidDocId(deviceId)) return false;
    const prev = this.state.trustedAdminDevices || [];
    const next = prev.filter((d) => d.deviceId !== deviceId);
    const removed = next.length < prev.length;
    this.state.trustedAdminDevices = next;
    this.saveStateToDisk();

    if (idToken) {
      await fsDeleteDoc(`adminDevices/${deviceId}`, idToken).catch((err) =>
        console.warn('[Firestore] revokeTrustedDevice sync note:', err?.message || err)
      );
    }
    return removed;
  }

  // --- PRESENCE ---
  public setMemberOnline(
    memberId: string,
    isOnline: boolean,
    idToken?: string
  ): Record<string, boolean> {
    if (!isValidDocId(memberId)) return { ...this.state.onlineMembers };
    const prevOnline = Boolean(this.state.onlineMembers[memberId]);
    this.state.onlineMembers[memberId] = isOnline;
    const lastActive = isOnline ? 'Just now' : 'Recently';
    this.state.members = this.state.members.map((m) =>
      m.id === memberId ? { ...m, isOnline, lastActive } : m
    );
    this.saveStateToDisk();

    if (idToken && prevOnline !== isOnline && !isFirestoreQuotaBlocked()) {
      fsPatchDoc(
        `members/${memberId}`,
        { isOnline, lastActive },
        ['isOnline', 'lastActive'],
        idToken
      ).catch((err) => {
        const msg = String(err?.message || err || '');
        if (!(err instanceof FirestoreQuotaError || msg.includes('429') || msg.includes('Quota'))) {
          console.warn('[Firestore] setMemberOnline sync note:', msg);
        }
      });
    }

    return { ...this.state.onlineMembers };
  }

  public setAllMembersOffline(): void {
    const nextMap: Record<string, boolean> = {};
    for (const m of this.state.members) {
      nextMap[m.id] = false;
    }
    this.state.onlineMembers = nextMap;
    this.state.members = this.state.members.map((m) => ({ ...m, isOnline: false }));
    this.saveStateToDisk();
  }

  // --- QUESTIONS ---
  public async addQuestion(
    question: QuestionTask,
    timer: GroupExamTimer | null,
    idToken?: string
  ): Promise<{ question: QuestionTask; timer: GroupExamTimer | null }> {
    const safeQPhotos = sanitizeImageUrls(
      question.questionPhotoUrls || (question.questionPhotoUrl ? [question.questionPhotoUrl] : [])
    );
    const safeAPhotos = sanitizeImageUrls(
      question.answerPhotoUrls || (question.answerPhotoUrl ? [question.answerPhotoUrl] : [])
    );

    const sanitizedQ: QuestionTask = {
      ...question,
      title: String(question.title || '').trim().slice(0, 300),
      sourceExam: String(question.sourceExam || 'GCE A/L Official Examination Paper').trim().slice(0, 300),
      timeLimitMinutes: Math.max(1, Math.min(600, Number(question.timeLimitMinutes) || 45)),
      totalMarks: Math.max(1, Math.min(1000, Number(question.totalMarks) || 100)),
      totalQuestionsCount: Math.max(1, Math.min(100, Number(question.totalQuestionsCount) || 25)),
      questionPhotoUrl: safeQPhotos[0],
      questionPhotoUrls: safeQPhotos.length > 0 ? safeQPhotos : undefined,
      answerPhotoUrl: safeAPhotos[0],
      answerPhotoUrls: safeAPhotos.length > 0 ? safeAPhotos : undefined,
    };

    if (sanitizedQ.mcqAnswerKey) {
      this.questionAnswerKeys[sanitizedQ.id] = { ...sanitizedQ.mcqAnswerKey };
    }

    const storedLocally: QuestionTask = { ...sanitizedQ };
    delete storedLocally.mcqAnswerKey;

    this.state.questions = [storedLocally, ...this.state.questions.filter((q) => q.id !== storedLocally.id)];
    if (timer) {
      this.state.groupExamTimer = timer;
    }
    this.saveStateToDisk();

    if (idToken) {
      const estimatedPhotoBytes = safeQPhotos.reduce((sum, p) => sum + (p?.length || 0), 0);
      const docPayload = pickFields(
        {
          ...storedLocally,
          ...(estimatedPhotoBytes > 650000 && safeQPhotos.length > 0
            ? { questionPhotoUrl: undefined, questionPhotoUrls: undefined, hasOverflowPages: true }
            : {}),
        },
        QUESTION_FIRESTORE_KEYS
      );

      await fsSetDoc(`questions/${storedLocally.id}`, docPayload, idToken).catch((err) =>
        console.warn('[Firestore] addQuestion sync note:', err?.message || err)
      );

      if (estimatedPhotoBytes > 650000 && safeQPhotos.length > 0) {
        for (let i = 0; i < safeQPhotos.length; i++) {
          await fsSetDoc(
            `questions/${storedLocally.id}/pages/page_${i}`,
            { index: i, dataUrl: safeQPhotos[i] },
            idToken
          ).catch(() => {});
        }
      }

      if (sanitizedQ.mcqAnswerKey) {
        await fsSetDoc(
          `questionKeys/${storedLocally.id}`,
          {
            questionId: storedLocally.id,
            mcqAnswerKey: sanitizedQ.mcqAnswerKey,
            updatedAt: new Date().toISOString(),
          },
          idToken
        ).catch((err) => console.warn('[Firestore] questionKeys sync note:', err?.message || err));
      }

      if (timer) {
        await fsPatchDoc(
          'config/hub_config',
          { groupExamTimer: timer },
          ['groupExamTimer'],
          idToken
        ).catch(() => {});
      }
    }

    return { question: sanitizedQ, timer: this.state.groupExamTimer };
  }

  public async deleteQuestion(questionId: string, idToken?: string): Promise<void> {
    this.state.questions = this.state.questions.filter((q) => q.id !== questionId);
    delete this.questionAnswerKeys[questionId];
    this.state.submissions = this.state.submissions.filter((s) => s.taskId !== questionId);
    if (this.state.groupExamTimer && this.state.groupExamTimer.taskId === questionId) {
      this.state.groupExamTimer = null;
    }
    this.saveStateToDisk();

    if (idToken && isValidDocId(questionId)) {
      const pages = await fsQueryIntRange(`questions/${questionId}/pages`, 'index', 0, 100, idToken).catch(
        () => []
      );
      await Promise.all(
        pages.map((p) => fsDeleteDoc(`questions/${questionId}/pages/${p.id}`, idToken).catch(() => {}))
      );
      await fsDeleteDoc(`questions/${questionId}`, idToken).catch(() => {});
      await fsDeleteDoc(`questionKeys/${questionId}`, idToken).catch(() => {});
      await fsPatchDoc(
        'config/hub_config',
        { groupExamTimer: this.state.groupExamTimer },
        ['groupExamTimer'],
        idToken
      ).catch(() => {});
    }
  }

  // --- STORED MCQ EXAMS VAULT ---
  public getStoredExams(): StoredExam[] {
    return [...(this.state.storedExams || [])];
  }

  public async addStoredExam(exam: StoredExam, idToken?: string): Promise<StoredExam> {
    const safePhotos = sanitizeImageUrls(exam.questionPhotoUrls);
    const cleanExam: StoredExam = {
      ...exam,
      title: String(exam.title || '').trim().slice(0, 300),
      questionType: 'MCQ',
      sourceExam: String(exam.sourceExam || 'GCE A/L Official Examination Paper').trim().slice(0, 300),
      totalQuestionsCount: Math.max(1, Math.min(50, Number(exam.totalQuestionsCount) || 25)),
      timeLimitMinutes: Math.max(1, Math.min(600, Number(exam.timeLimitMinutes) || 45)),
      totalMarks: Math.max(1, Math.min(1000, Number(exam.totalMarks) || 100)),
      questionPhotoUrls: safePhotos,
      pageCount: safePhotos.length,
      createdAt: exam.createdAt || new Date().toISOString(),
    };

    this.state.storedExams = [
      cleanExam,
      ...(this.state.storedExams || []).filter((e) => e.id !== cleanExam.id),
    ];
    this.saveStateToDisk();

    if (idToken) {
      const meta = {
        id: cleanExam.id,
        title: cleanExam.title,
        subject: cleanExam.subject,
        questionType: 'MCQ',
        sourceExam: cleanExam.sourceExam,
        timeLimitMinutes: cleanExam.timeLimitMinutes,
        totalMarks: cleanExam.totalMarks,
        totalQuestionsCount: cleanExam.totalQuestionsCount,
        mcqAnswerKey: cleanExam.mcqAnswerKey || {},
        pageCount: cleanExam.questionPhotoUrls.length,
        createdAt: cleanExam.createdAt,
      };
      await fsSetDoc(`storedExams/${cleanExam.id}`, meta, idToken).catch((err) =>
        console.warn('[Firestore] addStoredExam sync note:', err?.message || err)
      );
      const oldPages = await fsListCollection(`storedExams/${cleanExam.id}/pages`, idToken).catch(() => []);
      await Promise.all(
        oldPages.map((p) => fsDeleteDoc(`storedExams/${cleanExam.id}/pages/${p.id}`, idToken).catch(() => {}))
      );
      for (let i = 0; i < cleanExam.questionPhotoUrls.length; i++) {
        await fsSetDoc(
          `storedExams/${cleanExam.id}/pages/page_${i}`,
          { index: i, dataUrl: cleanExam.questionPhotoUrls[i] },
          idToken
        ).catch(() => {});
      }
    }

    return cleanExam;
  }

  public async deleteStoredExam(examId: string, idToken?: string): Promise<void> {
    this.state.storedExams = (this.state.storedExams || []).filter((e) => e.id !== examId);
    this.saveStateToDisk();

    if (idToken && isValidDocId(examId)) {
      const pages = await fsListCollection(`storedExams/${examId}/pages`, idToken).catch(() => []);
      await Promise.all(
        pages.map((p) => fsDeleteDoc(`storedExams/${examId}/pages/${p.id}`, idToken).catch(() => {}))
      );
      await fsDeleteDoc(`storedExams/${examId}`, idToken).catch(() => {});
    }
  }

  public async publishStoredExam(
    examId: string,
    idToken?: string
  ): Promise<{
    question: QuestionTask;
    timer: GroupExamTimer;
    deletedStoredExamId: string;
  } | null> {
    let draft = (this.state.storedExams || []).find((e) => e.id === examId);

    if (!draft && idToken && isValidDocId(examId)) {
      const raw = await fsGetDoc<StoredExam>(`storedExams/${examId}`, idToken).catch(() => null);
      if (raw) {
        const pageDocs = await fsListCollection<{ index: number; dataUrl: string }>(
          `storedExams/${examId}/pages`,
          idToken
        ).catch(() => []);
        const pages = pageDocs
          .map((p) => p.data)
          .sort((a, b) => a.index - b.index)
          .map((p) => p.dataUrl)
          .filter(isSafeImageUrl);
        draft = {
          ...raw,
          questionPhotoUrls: pages.length > 0 ? pages : sanitizeImageUrls(raw.questionPhotoUrls),
        };
      }
    }

    if (!draft) return null;

    const totalDurationSeconds = (draft.timeLimitMinutes || 45) * 60;
    const now = Date.now();
    const expiresAt = now + totalDurationSeconds * 1000;
    const count = Math.max(1, Math.min(50, Number(draft.totalQuestionsCount) || 25));
    const totalMarks = Math.max(1, Math.min(1000, Number(draft.totalMarks) || 100));

    const newQuestion: QuestionTask = {
      id: `q-admin-${now}`,
      title: draft.title.trim(),
      subject: draft.subject,
      questionType: 'MCQ',
      category: 'MCQ Paper',
      sourceExam: draft.sourceExam || 'GCE A/L Official Examination Paper',
      timeLimitMinutes: draft.timeLimitMinutes || 45,
      totalMarks,
      difficulty: 'Advanced',
      authorId: 'ADMIN',
      isAdminUpload: true,
      totalQuestionsCount: count,
      questionPhotoUrl: draft.questionPhotoUrls[0] || undefined,
      questionPhotoUrls: draft.questionPhotoUrls.length > 0 ? draft.questionPhotoUrls : undefined,
      mcqAnswerKey: draft.mcqAnswerKey || {},
      createdAt: new Date().toISOString().slice(0, 10),
      expiresAtTimestamp: expiresAt,
      isExpired: false,
      isPaused: false,
      problemStatement: `Admin Published Examination: ${draft.title}. Contains ${count} MCQ questions with verified answer key.`,
      subQuestions: [`All ${count} Multiple Choice Questions from official paper sheet.`],
      keyFormulae: ['Standard GCE A/L parameters apply'],
      markingScheme: [
        {
          id: `ms-admin-${now}`,
          sectionTitle: `MCQ Scheme (${Math.max(1, Math.round(totalMarks / count))} Marks per Question)`,
          description: `Evaluated against Admin Answer Key (${count} questions total).`,
          maxMarks: totalMarks,
          modelAnswerSnippet: 'Evaluated automatically upon submission.',
        },
      ],
    };

    const newTimer: GroupExamTimer = {
      taskId: newQuestion.id,
      taskTitle: newQuestion.title,
      subject: newQuestion.subject,
      questionType: 'MCQ',
      totalQuestionsCount: newQuestion.totalQuestionsCount,
      totalDurationSeconds,
      startedAtTimestamp: now,
      expiresAtTimestamp: expiresAt,
      isActive: true,
      isPaused: false,
    };

    await this.addQuestion(newQuestion, newTimer, idToken);
    await this.deleteStoredExam(examId, idToken);

    return {
      question: newQuestion,
      timer: newTimer,
      deletedStoredExamId: examId,
    };
  }

  // --- SUBMISSIONS (AUTHORITATIVE SERVER GRADING) ---
  public addSubmission(
    rawSubmission: Submission,
    callerUid: string,
    idToken?: string
  ): {
    submission: Submission;
    updatedMember?: Member;
    mcqAnswerKey?: Record<number, string>;
  } {
    const task = this.state.questions.find((q) => q.id === rawSubmission.taskId);
    if (!task) {
      throw new Error('Target examination question not found');
    }
    const targetMember = this.state.members.find((m) => m.id === rawSubmission.studentId);
    if (!targetMember) {
      throw new Error('Student member profile not found');
    }

    const safeMemberPhoto = isSafeImageUrl(rawSubmission.memberAnswerPhotoUrl)
      ? rawSubmission.memberAnswerPhotoUrl
      : undefined;

    let authoritativeSub: Submission;
    let mcqAnswerKey: Record<number, string> | undefined;
    let awardedMarks = 0;
    let bonus = 0;
    let isAllCorrect = false;

    if (task.questionType === 'MCQ') {
      const answerKey = this.questionAnswerKeys[task.id] || {};
      mcqAnswerKey = { ...answerKey };
      const totalQ = Math.max(1, Math.min(100, Number(task.totalQuestionsCount) || 25));
      const cleanAnswers: Record<number, string> = {};
      let correct = 0;

      for (let i = 1; i <= totalQ; i++) {
        const chosen = rawSubmission.mcqAnswers?.[i];
        if (chosen && ['1', '2', '3', '4', '5'].includes(String(chosen))) {
          cleanAnswers[i] = String(chosen);
          if (answerKey[i] && String(chosen) === String(answerKey[i])) {
            correct++;
          }
        }
      }

      isAllCorrect = correct === totalQ && totalQ > 0;
      const scorePercent = Math.round((correct / totalQ) * 100);
      awardedMarks = Math.round((correct / totalQ) * (task.totalMarks || 100));
      bonus = isAllCorrect ? 10 : 0;

      authoritativeSub = {
        id: isValidDocId(rawSubmission.id) ? rawSubmission.id : `sub-${Date.now()}`,
        taskId: task.id,
        studentId: targetMember.id,
        ownerUid: callerUid,
        submittedAt:
          typeof rawSubmission.submittedAt === 'string' && rawSubmission.submittedAt.length <= 64
            ? rawSubmission.submittedAt
            : new Date().toISOString().replace('T', ' ').slice(0, 16),
        answerContent: `${targetMember.name} answered ${Object.keys(cleanAnswers).length} of ${totalQ} MCQs. Score: ${correct}/${totalQ}.`,
        finalAnswers: `${correct}/${totalQ} Correct (${scorePercent}%)${isAllCorrect ? ' STREAK!' : ''}`,
        durationMinutesSpent: Math.max(
          1,
          Math.min(1440, Number(rawSubmission.durationMinutesSpent) || 1)
        ),
        status: 'Reviewed',
        mcqAnswers: cleanAnswers,
        mcqScore: correct,
        mcqTotal: totalQ,
        memberAnswerPhotoUrl: safeMemberPhoto,
        reviews: [
          {
            id: `rev-auto-${Date.now()}`,
            submissionId: isValidDocId(rawSubmission.id) ? rawSubmission.id : `sub-${Date.now()}`,
            reviewerId: 'ADMIN',
            reviewedAt: new Date().toISOString().replace('T', ' ').slice(0, 16),
            totalScore: awardedMarks,
            overallFeedback: isAllCorrect
              ? `PERFECT SCORE! Machine Grading verified: ${correct}/${totalQ} correct (${scorePercent}%). Streak Unlocked (+10 Bonus Points)!`
              : `Machine Grading verified against Admin Answer Key: ${correct}/${totalQ} correct (${scorePercent}%).`,
            improvementTip: isAllCorrect
              ? 'Flawless execution! Streak recorded.'
              : 'Review incorrect question numbers below.',
            sectionMarks: [
              {
                sectionId: task.markingScheme[0]?.id || 'ms-mcq',
                awardedMarks,
                comment: `${correct} out of ${totalQ} questions answered accurately.`,
              },
            ],
          },
        ],
      };
    } else {
      authoritativeSub = {
        id: isValidDocId(rawSubmission.id) ? rawSubmission.id : `sub-${Date.now()}`,
        taskId: task.id,
        studentId: targetMember.id,
        ownerUid: callerUid,
        submittedAt:
          typeof rawSubmission.submittedAt === 'string' && rawSubmission.submittedAt.length <= 64
            ? rawSubmission.submittedAt
            : new Date().toISOString().replace('T', ' ').slice(0, 16),
        answerContent: String(rawSubmission.answerContent || '').slice(0, 10000),
        finalAnswers: String(rawSubmission.finalAnswers || '').slice(0, 2000),
        durationMinutesSpent: Math.max(
          1,
          Math.min(1440, Number(rawSubmission.durationMinutesSpent) || 1)
        ),
        status: 'Pending Review',
        memberAnswerPhotoUrl: safeMemberPhoto,
        reviews: [],
      };
    }

    const existingIndex = this.state.submissions.findIndex(
      (s) => s.taskId === authoritativeSub.taskId && s.studentId === authoritativeSub.studentId
    );
    const hadPrevious = existingIndex >= 0;
    if (existingIndex >= 0) {
      this.state.submissions[existingIndex] = authoritativeSub;
    } else {
      this.state.submissions = [authoritativeSub, ...this.state.submissions];
    }

    let updatedMember: Member | undefined;
    if (!hadPrevious) {
      this.state.members = this.state.members.map((m) => {
        if (m.id === authoritativeSub.studentId) {
          const nextStreak = isAllCorrect ? (m.streak || 0) + 1 : m.streak || 0;
          updatedMember = {
            ...m,
            tasksCompleted: m.tasksCompleted + 1,
            totalPoints: m.totalPoints + awardedMarks + bonus,
            streak: nextStreak,
            streakDays: nextStreak,
          };
          return updatedMember;
        }
        return m;
      });
    }

    this.saveStateToDisk();

    if (idToken) {
      fsSetDoc(
        `submissions/${authoritativeSub.id}`,
        pickFields(authoritativeSub, SUBMISSION_FIRESTORE_KEYS),
        idToken
      ).catch((err) => console.warn('[Firestore] addSubmission sync note:', err?.message || err));

      if (updatedMember) {
        fsPatchDoc(
          `members/${updatedMember.id}`,
          pickFields(updatedMember, ['tasksCompleted', 'totalPoints', 'streak', 'streakDays']),
          ['tasksCompleted', 'totalPoints', 'streak', 'streakDays'],
          idToken
        ).catch((err) => console.warn('[Firestore] member marks sync note:', err?.message || err));
      }
    }

    return { submission: authoritativeSub, updatedMember, mcqAnswerKey };
  }

  public deleteSubmission(submissionId: string, idToken?: string): void {
    this.state.submissions = this.state.submissions.filter((s) => s.id !== submissionId);
    this.saveStateToDisk();

    if (idToken && isValidDocId(submissionId)) {
      fsDeleteDoc(`submissions/${submissionId}`, idToken).catch((err) =>
        console.warn('[Firestore] deleteSubmission sync note:', err?.message || err)
      );
    }
  }

  // --- REVIEWS ---
  public addReview(
    submissionId: string,
    review: any,
    idToken?: string
  ): { submission: Submission; reviewer?: Member; student?: Member } {
    const existingSub = this.state.submissions.find((s) => s.id === submissionId);
    if (!existingSub) {
      throw new Error('Submission not found');
    }
    if (existingSub.status === 'Reviewed') {
      throw new Error('Submission has already been reviewed');
    }

    const clampedScore = Math.max(0, Math.min(100, Number(review.totalScore) || 0));
    const safeReview = {
      id: isValidDocId(review.id) ? review.id : `rev-${Date.now()}`,
      submissionId,
      reviewerId: String(review.reviewerId || '').slice(0, 64),
      reviewedAt:
        typeof review.reviewedAt === 'string' && review.reviewedAt.length <= 64
          ? review.reviewedAt
          : new Date().toISOString().replace('T', ' ').slice(0, 16),
      sectionMarks: Array.isArray(review.sectionMarks) ? review.sectionMarks.slice(0, 20) : [],
      totalScore: clampedScore,
      overallFeedback: String(review.overallFeedback || '').slice(0, 2000),
      improvementTip: String(review.improvementTip || '').slice(0, 1000),
    };

    let targetSub: Submission | undefined;
    this.state.submissions = this.state.submissions.map((s) => {
      if (s.id === submissionId) {
        targetSub = {
          ...s,
          status: 'Reviewed',
          reviews: [safeReview, ...(s.reviews || [])],
        };
        return targetSub;
      }
      return s;
    });

    let reviewer: Member | undefined;
    let student: Member | undefined;

    if (targetSub) {
      this.state.members = this.state.members.map((m) => {
        if (m.id === safeReview.reviewerId) {
          reviewer = {
            ...m,
            reviewsGiven: m.reviewsGiven + 1,
            totalPoints: m.totalPoints + 40,
          };
          return reviewer;
        }
        if (targetSub && m.id === targetSub.studentId) {
          student = {
            ...m,
            totalPoints: m.totalPoints + Math.round(clampedScore * 0.5),
          };
          return student;
        }
        return m;
      });
    }

    this.saveStateToDisk();

    if (idToken && targetSub) {
      fsPatchDoc(
        `submissions/${submissionId}`,
        { status: 'Reviewed', reviews: targetSub.reviews },
        ['status', 'reviews'],
        idToken
      ).catch((err) => console.warn('[Firestore] addReview sync note:', err?.message || err));

      if (reviewer) {
        fsPatchDoc(
          `members/${reviewer.id}`,
          pickFields(reviewer, ['reviewsGiven', 'totalPoints']),
          ['reviewsGiven', 'totalPoints'],
          idToken
        ).catch(() => {});
      }
      if (student) {
        fsPatchDoc(
          `members/${student.id}`,
          pickFields(student, ['totalPoints']),
          ['totalPoints'],
          idToken
        ).catch(() => {});
      }
    }

    return { submission: targetSub!, reviewer, student };
  }

  // --- FOCUS SESSIONS ---
  public addFocusSession(
    rawSession: FocusSession,
    callerUid: string,
    idToken?: string
  ): { session: FocusSession; member?: Member } {
    const duration = Math.max(1, Math.min(360, Number(rawSession.durationMinutes) || 1));
    const subject = ['PHYSICS', 'CHEMISTRY', 'MATHS'].includes(rawSession.subject)
      ? rawSession.subject
      : 'PHYSICS';
    const session: FocusSession = {
      id: isValidDocId(rawSession.id) ? rawSession.id : `f-${Date.now()}`,
      memberId: rawSession.memberId,
      ownerUid: callerUid,
      subject,
      durationMinutes: duration,
      topicNotes: String(rawSession.topicNotes || '').slice(0, 400),
      completedAt:
        typeof rawSession.completedAt === 'string' && rawSession.completedAt.length <= 64
          ? rawSession.completedAt
          : new Date().toISOString().replace('T', ' ').slice(0, 16),
    };

    this.state.focusSessions = [session, ...this.state.focusSessions];
    let updatedMember: Member | undefined;

    this.state.members = this.state.members.map((m) => {
      if (m.id === session.memberId) {
        updatedMember = {
          ...m,
          focusMinutes: m.focusMinutes + duration,
          totalPoints: m.totalPoints + duration,
        };
        return updatedMember;
      }
      return m;
    });

    this.saveStateToDisk();

    if (idToken) {
      fsSetDoc(
        `focusSessions/${session.id}`,
        pickFields(session, FOCUS_FIRESTORE_KEYS),
        idToken
      ).catch((err) => console.warn('[Firestore] addFocusSession sync note:', err?.message || err));

      if (updatedMember) {
        fsPatchDoc(
          `members/${updatedMember.id}`,
          pickFields(updatedMember, ['focusMinutes', 'totalPoints']),
          ['focusMinutes', 'totalPoints'],
          idToken
        ).catch(() => {});
      }
    }

    return { session, member: updatedMember };
  }

  // --- CALENDAR STUDY SESSIONS ---
  public getCalendarSessions(): CalendarSession[] {
    return [...(this.state.calendarSessions || [])];
  }

  public async addCalendarSession(
    session: CalendarSession,
    callerUid: string,
    idToken?: string
  ): Promise<CalendarSession> {
    const clean: CalendarSession = {
      id: isValidDocId(session.id) ? session.id : `cal-${Date.now()}`,
      title: String(session.title || '').trim().slice(0, 200),
      subject: ['PHYSICS', 'CHEMISTRY', 'MATHS'].includes(session.subject)
        ? session.subject
        : 'PHYSICS',
      date: String(session.date || '').slice(0, 10),
      startTime: String(session.startTime || '19:00').slice(0, 16),
      durationMinutes: Math.max(1, Math.min(720, Number(session.durationMinutes) || 60)),
      completed: !!session.completed,
      createdBy: String(session.createdBy || 'SANUKA').trim().slice(0, 64),
      ownerUid: callerUid,
      createdAt: session.createdAt || new Date().toISOString(),
      ...(session.completedBy ? { completedBy: String(session.completedBy).slice(0, 64) } : {}),
      ...(session.completedAt ? { completedAt: String(session.completedAt).slice(0, 64) } : {}),
      ...(session.notes ? { notes: String(session.notes).trim().slice(0, 400) } : {}),
    };

    const nextList = [clean, ...(this.state.calendarSessions || []).filter((c) => c.id !== clean.id)];
    nextList.sort((a, b) => `${a.date} ${a.startTime}`.localeCompare(`${b.date} ${b.startTime}`));
    this.state.calendarSessions = nextList;
    this.saveStateToDisk();

    if (idToken) {
      await fsSetDoc(
        `calendarSessions/${clean.id}`,
        pickFields(clean, CALENDAR_FIRESTORE_KEYS),
        idToken
      ).catch((err) => console.warn('[Firestore] addCalendarSession sync note:', err?.message || err));
    }

    return clean;
  }

  public async toggleCalendarSession(
    sessionId: string,
    completed: boolean,
    completedBy?: string,
    idToken?: string
  ): Promise<CalendarSession | null> {
    let updated: CalendarSession | null = null;
    this.state.calendarSessions = (this.state.calendarSessions || []).map((item) => {
      if (item.id === sessionId) {
        const next: CalendarSession = {
          ...item,
          completed,
          completedBy: completed ? String(completedBy || item.completedBy || 'Member').slice(0, 64) : undefined,
          completedAt: completed ? new Date().toISOString() : undefined,
        };
        updated = next;
        return next;
      }
      return item;
    });

    if (updated) {
      this.saveStateToDisk();
      if (idToken && isValidDocId(sessionId)) {
        await fsSetDoc(
          `calendarSessions/${sessionId}`,
          pickFields(updated, CALENDAR_FIRESTORE_KEYS),
          idToken
        ).catch((err) => console.warn('[Firestore] toggleCalendarSession sync note:', err?.message || err));
      }
    }

    return updated;
  }

  public async deleteCalendarSession(sessionId: string, idToken?: string): Promise<void> {
    this.state.calendarSessions = (this.state.calendarSessions || []).filter((c) => c.id !== sessionId);
    this.saveStateToDisk();

    if (idToken && isValidDocId(sessionId)) {
      await fsDeleteDoc(`calendarSessions/${sessionId}`, idToken).catch((err) =>
        console.warn('[Firestore] deleteCalendarSession sync note:', err?.message || err)
      );
    }
  }

  // --- GROUP EXAM TIMER ---
  public updateGroupExamTimer(timer: GroupExamTimer | null, idToken?: string): GroupExamTimer | null {
    this.state.groupExamTimer = timer;
    this.saveStateToDisk();

    if (idToken) {
      fsPatchDoc(
        'config/hub_config',
        { groupExamTimer: timer },
        ['groupExamTimer'],
        idToken
      ).catch(() => {});
    }

    return this.state.groupExamTimer;
  }

  public awardFocusTimerMarksToOnlineMembers(timer: GroupExamTimer): {
    updatedMembers: Member[];
    awardedMinutes: number;
    sessions: FocusSession[];
    onlineMemberNames: string[];
  } {
    const timerKey = `${timer.taskId || 'timer'}-${timer.startedAtTimestamp || timer.totalDurationSeconds}`;
    if (this.awardedTimerIds.has(timerKey)) {
      return { updatedMembers: [], awardedMinutes: 0, sessions: [], onlineMemberNames: [] };
    }
    this.awardedTimerIds.add(timerKey);

    const durationMinutes = Math.max(1, Math.min(360, Math.round(timer.totalDurationSeconds / 60)));
    const nowStr = new Date().toISOString().replace('T', ' ').slice(0, 16);

    const updatedMembers: Member[] = [];
    const sessions: FocusSession[] = [];
    const onlineMemberNames: string[] = [];

    this.state.members = this.state.members.map((m) => {
      const isOnline = !!this.state.onlineMembers[m.id];
      if (isOnline) {
        const updated: Member = {
          ...m,
          totalPoints: (m.totalPoints || 0) + durationMinutes,
          focusMinutes: (m.focusMinutes || 0) + durationMinutes,
        };
        updatedMembers.push(updated);
        onlineMemberNames.push(m.name);

        sessions.push({
          id: `f-${m.id}-${Date.now()}`,
          memberId: m.id,
          subject: timer.subject,
          durationMinutes,
          topicNotes: timer.taskTitle || `${timer.subject} Focus Examination Sprint`,
          completedAt: nowStr,
        });
        return updated;
      }
      return m;
    });

    if (sessions.length > 0) {
      this.state.focusSessions = [...sessions, ...this.state.focusSessions];
    }
    this.saveStateToDisk();

    return { updatedMembers, awardedMinutes: durationMinutes, sessions, onlineMemberNames };
  }

  // --- WAKE UP CONFIG ---
  public updateWakeUpConfig(config: WakeUpConfig, idToken?: string): WakeUpConfig {
    this.state.wakeUpConfig = {
      ...this.state.wakeUpConfig,
      ...config,
      isPenaltyActive: false, // Automatic deductions never active
      deductionsPerMember: {},
    };
    this.saveStateToDisk();

    if (idToken) {
      fsSetDoc(
        'config/hub_config',
        {
          ...this.state.wakeUpConfig,
          groupExamTimer: this.state.groupExamTimer,
          updatedAt: new Date().toISOString(),
        },
        idToken
      ).catch(() => {});
    }

    return { ...this.state.wakeUpConfig };
  }

  public applyWakeUpPenalty(_deductedMembersList: { id: string; deductedPoints: number }[]): {
    members: Member[];
    wakeUpConfig: WakeUpConfig;
  } {
    this.state.wakeUpConfig = {
      ...this.state.wakeUpConfig,
      isPenaltyActive: false,
      stoppedByAdmin: true,
      deductionsPerMember: {},
    };
    this.saveStateToDisk();
    return {
      members: this.state.members.map((m) => this.sanitizeMember(m)),
      wakeUpConfig: { ...this.state.wakeUpConfig },
    };
  }

  public restoreMemberMarks(idToken?: string): {
    members: Member[];
    wakeUpConfig: WakeUpConfig;
  } {
    this.state.wakeUpConfig = {
      ...this.state.wakeUpConfig,
      isPenaltyActive: false,
      stoppedByAdmin: true,
      deductionsPerMember: {},
    };
    this.saveStateToDisk();

    if (idToken) {
      fsPatchDoc(
        'config/hub_config',
        { isPenaltyActive: false, stoppedByAdmin: true, deductionsPerMember: {} },
        ['isPenaltyActive', 'stoppedByAdmin', 'deductionsPerMember'],
        idToken
      ).catch(() => {});
    }

    return {
      members: this.state.members.map((m) => this.sanitizeMember(m)),
      wakeUpConfig: { ...this.state.wakeUpConfig },
    };
  }

  public updateMemberMarks(
    memberId: string,
    totalPoints: number,
    focusMinutes?: number,
    idToken?: string
  ): Member | null {
    let updatedMember: Member | null = null;
    const safePoints = Math.max(0, Math.min(1000000, Number(totalPoints)));
    const safeFocus =
      focusMinutes !== undefined ? Math.max(0, Math.min(1000000, Number(focusMinutes))) : undefined;

    this.state.members = this.state.members.map((m) => {
      if (m.id === memberId) {
        updatedMember = {
          ...m,
          totalPoints: safePoints,
          ...(safeFocus !== undefined ? { focusMinutes: safeFocus } : {}),
        };
        return updatedMember;
      }
      return m;
    });

    if (updatedMember) {
      this.saveStateToDisk();
      if (idToken && isValidDocId(memberId)) {
        const fields = safeFocus !== undefined ? ['totalPoints', 'focusMinutes'] : ['totalPoints'];
        fsPatchDoc(`members/${memberId}`, updatedMember, fields, idToken).catch(() => {});
      }
    }

    return updatedMember;
  }

  public resetAllProgress(idToken?: string): {
    members: Member[];
    submissions: Submission[];
    focusSessions: FocusSession[];
  } {
    const resetMembers: Member[] = INITIAL_MEMBERS.map((im) => ({
      ...im,
      streak: 0,
      streakDays: 0,
      totalPoints: 100,
      tasksCompleted: 0,
      reviewsGiven: 0,
      focusMinutes: 0,
      isOnline: this.state.onlineMembers[im.id] ?? false,
    }));

    const prevSubmissions = [...this.state.submissions];
    const prevSessions = [...this.state.focusSessions];

    this.state.members = resetMembers;
    this.state.submissions = [];
    this.state.focusSessions = [];
    this.state.wakeUpConfig = {
      ...this.state.wakeUpConfig,
      deductionsPerMember: {},
      isPenaltyActive: false,
    };
    this.saveStateToDisk();

    if (idToken) {
      for (const m of resetMembers) {
        fsSetDoc(`members/${m.id}`, pickFields(m, MEMBER_FIRESTORE_KEYS), idToken).catch(() => {});
      }
      for (const s of prevSubmissions) {
        if (isValidDocId(s.id)) fsDeleteDoc(`submissions/${s.id}`, idToken).catch(() => {});
      }
      for (const fsItem of prevSessions) {
        if (isValidDocId(fsItem.id)) fsDeleteDoc(`focusSessions/${fsItem.id}`, idToken).catch(() => {});
      }
      fsPatchDoc(
        'config/hub_config',
        { deductionsPerMember: {}, isPenaltyActive: false },
        ['deductionsPerMember', 'isPenaltyActive'],
        idToken
      ).catch(() => {});
    }

    return {
      members: [...this.state.members],
      submissions: [],
      focusSessions: [],
    };
  }

  public async reverseMemberMcqPerformance(
    memberId: string,
    idToken?: string
  ): Promise<{
    member: Member;
    members: Member[];
    submissions: Submission[];
    removedCount: number;
  } | null> {
    const targetMember = this.state.members.find((m) => m.id === memberId);
    if (!targetMember) return null;

    const mcqQuestionIds = new Set(
      this.state.questions.filter((q) => q.questionType === 'MCQ').map((q) => q.id)
    );

    const isMcqSubmission = (s: Submission): boolean =>
      (s.mcqScore !== undefined && s.mcqTotal !== undefined && s.mcqTotal > 0) ||
      mcqQuestionIds.has(s.taskId);

    const removedMcqSubs: Submission[] = [];
    const remainingSubs: Submission[] = [];

    for (const sub of this.state.submissions) {
      if (sub.studentId === memberId && isMcqSubmission(sub)) {
        removedMcqSubs.push(sub);
      } else {
        remainingSubs.push(sub);
      }
    }

    const remainingMemberNonMcqSubs = remainingSubs.filter((s) => s.studentId === memberId);
    let mcqPointsEarned = 0;
    let mcqStreaksEarned = 0;

    for (const sub of removedMcqSubs) {
      const isAllCorrect =
        sub.mcqScore !== undefined &&
        sub.mcqTotal !== undefined &&
        sub.mcqScore === sub.mcqTotal &&
        sub.mcqTotal > 0;
      const awardedMarks =
        sub.reviews?.[0]?.totalScore !== undefined
          ? Number(sub.reviews[0].totalScore) || 0
          : sub.mcqScore !== undefined && sub.mcqTotal
          ? Math.round((sub.mcqScore / sub.mcqTotal) * 100)
          : 0;
      const bonus = isAllCorrect ? 10 : 0;
      mcqPointsEarned += awardedMarks + bonus;
      if (isAllCorrect) mcqStreaksEarned += 1;
    }

    const initialTemplate = INITIAL_MEMBERS.find((im) => im.id === memberId);
    const focusBaselinePoints =
      (initialTemplate?.totalPoints ?? 100) + (Number(targetMember.focusMinutes) || 0);

    let updatedMember: Member = targetMember;
    this.state.submissions = remainingSubs;
    this.state.members = this.state.members.map((m) => {
      if (m.id !== memberId) return m;
      const hasOnlyMcqActivity =
        remainingMemberNonMcqSubs.length === 0 && (Number(m.reviewsGiven) || 0) === 0;
      const nextStreak = hasOnlyMcqActivity
        ? 0
        : Math.max(0, (m.streak ?? m.streakDays ?? 0) - mcqStreaksEarned);
      const nextTasksCompleted = hasOnlyMcqActivity
        ? 0
        : Math.max(remainingMemberNonMcqSubs.length, (m.tasksCompleted || 0) - removedMcqSubs.length);
      const nextTotalPoints = hasOnlyMcqActivity
        ? focusBaselinePoints
        : Math.max(focusBaselinePoints, (m.totalPoints || 100) - mcqPointsEarned);

      updatedMember = {
        ...m,
        streak: nextStreak,
        streakDays: nextStreak,
        tasksCompleted: nextTasksCompleted,
        totalPoints: nextTotalPoints,
      };
      return updatedMember;
    });

    this.saveStateToDisk();

    if (idToken) {
      await Promise.all(
        removedMcqSubs
          .filter((s) => isValidDocId(s.id))
          .map((s) => fsDeleteDoc(`submissions/${s.id}`, idToken).catch(() => {}))
      );
      await fsSetDoc(
        `members/${memberId}`,
        pickFields(updatedMember, MEMBER_FIRESTORE_KEYS),
        idToken
      ).catch(() => {});
    }

    return {
      member: updatedMember,
      members: [...this.state.members],
      submissions: [...this.state.submissions],
      removedCount: removedMcqSubs.length,
    };
  }

  public async resetCalendarDataToInitial(idToken?: string): Promise<{
    members: Member[];
    focusSessions: FocusSession[];
    calendarSessions: CalendarSession[];
    clearedFocusCount: number;
    clearedCalendarCount: number;
  }> {
    const prevFocus = [...this.state.focusSessions];
    const prevCalendar = [...(this.state.calendarSessions || [])];

    const updatedMembers: Member[] = this.state.members.map((m) => {
      const focusMins = Number(m.focusMinutes) || 0;
      const nextPoints = Math.max(100, (Number(m.totalPoints) || 100) - focusMins);
      return {
        ...m,
        focusMinutes: 0,
        totalPoints: nextPoints,
      };
    });

    this.state.members = updatedMembers;
    this.state.focusSessions = [];
    this.state.calendarSessions = [];
    this.saveStateToDisk();

    if (idToken) {
      const [focusDocs, calDocs] = await Promise.all([
        fsQueryIn('focusSessions', 'subject', SUBJECT_LIST, idToken).catch(() => []),
        fsQueryIn('calendarSessions', 'subject', SUBJECT_LIST, idToken).catch(() => []),
      ]);
      await Promise.all([
        ...focusDocs.map((d) => fsDeleteDoc(`focusSessions/${d.id}`, idToken).catch(() => {})),
        ...calDocs.map((d) => fsDeleteDoc(`calendarSessions/${d.id}`, idToken).catch(() => {})),
        ...updatedMembers.map((m) =>
          fsSetDoc(`members/${m.id}`, pickFields(m, MEMBER_FIRESTORE_KEYS), idToken).catch(() => {})
        ),
      ]);
    }

    return {
      members: [...this.state.members],
      focusSessions: [],
      calendarSessions: [],
      clearedFocusCount: prevFocus.length,
      clearedCalendarCount: prevCalendar.length,
    };
  }
}

export const db = new DatabaseManager();
