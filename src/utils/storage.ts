import { Member, QuestionTask, Submission, FocusSession, GroupExamTimer, WakeUpConfig } from '../types.ts';
import { INITIAL_MEMBERS, INITIAL_QUESTIONS, INITIAL_SUBMISSIONS, INITIAL_FOCUS_SESSIONS } from '../data/initialData.ts';

const STORAGE_KEYS = {
  ACTIVE_MEMBER_ID: 'apexal_active_member_v8',
  WAKE_UP_CONFIG: 'apexal_wake_up_config_v8',
  LEGACY_KEYS: [
    'apexal_members_v7',
    'apexal_questions_v7',
    'apexal_submissions_v7',
    'apexal_focus_sessions_v7',
    'apexal_active_member_v7',
    'apexal_auth_session_v7',
    'apexal_online_members_v7',
    'apexal_group_timer_v7',
    'apexal_wake_up_config_v7',
  ],
};

export const DEFAULT_WAKE_UP_CONFIG: WakeUpConfig = {
  wakeUpTimeSLST: '05:30',
  wakeUpTimeUTC: '00:00',
  isPenaltyActive: false,
  deductionsPerMember: {},
  stoppedByAdmin: false,
  autoCheckEnabled: true,
  isDeactivated: false,
};

export interface AuthSession {
  role: 'student' | 'admin';
  memberId?: string;
  loggedInAt: string;
}

/**
 * Purges legacy localStorage caches that previously persisted passwords or auth roles client-side.
 */
function purgeLegacySensitiveStorage() {
  if (typeof window === 'undefined') return;
  try {
    for (const key of STORAGE_KEYS.LEGACY_KEYS) {
      localStorage.removeItem(key);
    }
  } catch {
    // ignore storage errors
  }
}

export const loadStoredData = () => {
  purgeLegacySensitiveStorage();

  if (typeof window === 'undefined') {
    return {
      members: INITIAL_MEMBERS,
      questions: INITIAL_QUESTIONS,
      submissions: INITIAL_SUBMISSIONS,
      focusSessions: INITIAL_FOCUS_SESSIONS,
      activeMemberId: INITIAL_MEMBERS[0].id,
      authSession: null as AuthSession | null,
      onlineMembers: {} as Record<string, boolean>,
      groupExamTimer: null as GroupExamTimer | null,
      wakeUpConfig: DEFAULT_WAKE_UP_CONFIG,
    };
  }

  try {
    const rawActive = localStorage.getItem(STORAGE_KEYS.ACTIVE_MEMBER_ID);
    const rawWakeUp = localStorage.getItem(STORAGE_KEYS.WAKE_UP_CONFIG);

    let wakeUpConfig: WakeUpConfig = DEFAULT_WAKE_UP_CONFIG;
    if (rawWakeUp) {
      try {
        const parsed = JSON.parse(rawWakeUp);
        wakeUpConfig = {
          ...DEFAULT_WAKE_UP_CONFIG,
          ...parsed,
          wakeUpTimeSLST: parsed.wakeUpTimeSLST || '05:30',
        };
      } catch {
        // ignore parse errors
      }
    }

    return {
      members: INITIAL_MEMBERS,
      questions: INITIAL_QUESTIONS,
      submissions: INITIAL_SUBMISSIONS,
      focusSessions: INITIAL_FOCUS_SESSIONS,
      activeMemberId: rawActive || INITIAL_MEMBERS[0].id,
      authSession: null as AuthSession | null, // Never hydrate privilege roles from localStorage
      onlineMembers: {} as Record<string, boolean>,
      groupExamTimer: null as GroupExamTimer | null,
      wakeUpConfig,
    };
  } catch {
    return {
      members: INITIAL_MEMBERS,
      questions: INITIAL_QUESTIONS,
      submissions: INITIAL_SUBMISSIONS,
      focusSessions: INITIAL_FOCUS_SESSIONS,
      activeMemberId: INITIAL_MEMBERS[0].id,
      authSession: null as AuthSession | null,
      onlineMembers: {} as Record<string, boolean>,
      groupExamTimer: null as GroupExamTimer | null,
      wakeUpConfig: DEFAULT_WAKE_UP_CONFIG,
    };
  }
};

export const saveMembers = (_members: Member[]) => {
  // Members and leaderboard state stay strictly in memory / authenticated server sync
};

export const saveQuestions = (_questions: QuestionTask[]) => {
  // Questions stay strictly in memory / authenticated server sync
};

export const saveSubmissions = (_submissions: Submission[]) => {
  // Submissions stay strictly in memory / authenticated server sync
};

export const saveFocusSessions = (_sessions: FocusSession[]) => {
  // Focus sessions stay strictly in memory / authenticated server sync
};

export const saveActiveMemberId = (id: string) => {
  try {
    if (typeof window !== 'undefined') {
      localStorage.setItem(STORAGE_KEYS.ACTIVE_MEMBER_ID, id);
    }
  } catch {
    // ignore
  }
};

export const saveAuthSession = (_auth: AuthSession | null) => {
  // Auth role sessions are held strictly in React memory; never persisted in localStorage
};

export const saveOnlineMembers = (_onlineMap: Record<string, boolean>) => {
  // Presence stays strictly in memory / WebSocket state
};

export const saveGroupExamTimer = (_timer: GroupExamTimer | null) => {
  // Timer stays strictly in memory / server sync
};

export const saveWakeUpConfig = (config: WakeUpConfig) => {
  try {
    if (typeof window !== 'undefined') {
      localStorage.setItem(STORAGE_KEYS.WAKE_UP_CONFIG, JSON.stringify(config));
    }
  } catch {
    // ignore
  }
};
