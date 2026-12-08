import {
  Member,
  QuestionTask,
  StoredExam,
  Submission,
  FocusSession,
  GroupExamTimer,
  WakeUpConfig,
  CalendarSession,
} from '../types.ts';

export interface FullHubState {
  members: Member[];
  questions: QuestionTask[];
  storedExams?: StoredExam[];
  submissions: Submission[];
  focusSessions: FocusSession[];
  calendarSessions?: CalendarSession[];
  groupExamTimer: GroupExamTimer | null;
  wakeUpConfig: WakeUpConfig;
  onlineMembers: Record<string, boolean>;
  firebaseConsoleUrl?: string;
  firestoreQuotaBlocked?: boolean;
}

type SyncListener = (event: { type: string; payload: any }) => void;

class HubSyncService {
  private ws: WebSocket | null = null;
  private listeners: Set<SyncListener> = new Set();
  private reconnectTimer: any = null;
  private currentMemberId: string | null = null;
  private currentRole: 'student' | 'admin' | null = null;
  private firebaseToken: string | null = null;
  private roleToken: string | null = null;
  private pingInterval: any = null;
  private isConnecting = false;

  constructor() {
    if (typeof window !== 'undefined') {
      // Lightweight fallback poll ONLY when WebSocket is disconnected (prevents Firestore quota burn)
      setInterval(async () => {
        if (!this.firebaseToken) return;
        if (this.ws && this.ws.readyState === WebSocket.OPEN) return;
        try {
          const state = await this.fetchState();
          if (this.currentMemberId) {
            state.onlineMembers = {
              ...(state.onlineMembers || {}),
              [this.currentMemberId]: true,
            };
          }
          this.notify({ type: 'state:init', payload: state });
        } catch {
          // ignore transient sync failure
        }
      }, 45000);
    }
  }

  public setFirebaseToken(token: string | null) {
    const changed = this.firebaseToken !== token;
    this.firebaseToken = token;

    if (!token) {
      this.disconnect();
      return;
    }

    if (changed) {
      this.reconnectSocket();
    } else if (!this.ws || this.ws.readyState === WebSocket.CLOSED) {
      this.connect();
    }
  }

  public setRoleToken(token: string | null) {
    const changed = this.roleToken !== token;
    this.roleToken = token;
    if (changed && this.firebaseToken) {
      this.reconnectSocket();
    }
  }

  public getAuthHeaders(extraHeaders?: Record<string, string>): Record<string, string> {
    const headers: Record<string, string> = { ...(extraHeaders || {}) };
    if (this.firebaseToken) {
      headers['Authorization'] = `Bearer ${this.firebaseToken}`;
    }
    if (this.roleToken) {
      headers['X-Hub-Role-Token'] = this.roleToken;
    }
    return headers;
  }

  public subscribe(listener: SyncListener): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private notify(event: { type: string; payload: any }) {
    for (const listener of this.listeners) {
      try {
        listener(event);
      } catch (err) {
        console.error('Error in sync listener:', err);
      }
    }
  }

  private disconnect() {
    clearTimeout(this.reconnectTimer);
    clearInterval(this.pingInterval);
    this.isConnecting = false;
    if (this.ws) {
      try {
        this.ws.onclose = null;
        this.ws.close(1000, 'Signed out');
      } catch {
        // ignore
      }
      this.ws = null;
    }
  }

  private reconnectSocket() {
    this.disconnect();
    if (this.firebaseToken) {
      this.connect();
    }
  }

  private connect() {
    if (typeof window === 'undefined' || !this.firebaseToken) {
      return;
    }
    if (
      this.isConnecting ||
      (this.ws && (this.ws.readyState === WebSocket.OPEN || this.ws.readyState === WebSocket.CONNECTING))
    ) {
      return;
    }

    this.isConnecting = true;
    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const query = new URLSearchParams({ token: this.firebaseToken });
    if (this.roleToken) query.set('roleToken', this.roleToken);
    const wsUrl = `${protocol}//${window.location.host}/api/hub/ws?${query.toString()}`;

    try {
      this.ws = new WebSocket(wsUrl);

      this.ws.onopen = () => {
        this.isConnecting = false;

        if (this.currentMemberId) {
          this.sendPresence(this.currentMemberId, true, this.currentRole || 'student');
        }

        clearInterval(this.pingInterval);
        this.pingInterval = setInterval(() => {
          if (this.ws && this.ws.readyState === WebSocket.OPEN) {
            this.ws.send(JSON.stringify({ type: 'ping' }));
          }
        }, 10000);
      };

      this.ws.onmessage = (event) => {
        try {
          const data = JSON.parse(event.data);
          this.notify(data);
        } catch (err) {
          console.error('[HubSync] Failed to parse incoming WebSocket message:', err);
        }
      };

      this.ws.onclose = () => {
        this.isConnecting = false;
        clearInterval(this.pingInterval);
        clearTimeout(this.reconnectTimer);
        if (this.firebaseToken) {
          this.reconnectTimer = setTimeout(() => this.connect(), 2500);
        }
      };

      this.ws.onerror = (err) => {
        this.isConnecting = false;
        console.warn('[HubSync] WebSocket status note:', err);
      };
    } catch {
      this.isConnecting = false;
      clearTimeout(this.reconnectTimer);
      if (this.firebaseToken) {
        this.reconnectTimer = setTimeout(() => this.connect(), 2500);
      }
    }
  }

  public setLocalAuth(memberId: string | null, role: 'student' | 'admin' | null) {
    const previousMemberId = this.currentMemberId;
    this.currentMemberId = memberId;
    this.currentRole = role;

    if (!this.firebaseToken) return;

    if (memberId) {
      this.sendPresence(memberId, true, role || 'student');
    } else if (previousMemberId) {
      this.sendPresence(previousMemberId, false, role || 'student');
    }
  }

  private sendPresence(memberId: string, isOnline: boolean, role: 'student' | 'admin') {
    if (!this.firebaseToken) return;

    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      try {
        this.ws.send(
          JSON.stringify({
            type: isOnline ? 'presence:login' : 'presence:logout',
            memberId,
            role,
          })
        );
      } catch {
        // ignore
      }
    }

    fetch('/api/hub/presence', {
      method: 'POST',
      headers: this.getAuthHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({ memberId, isOnline, role }),
    }).catch((err) => console.warn('[HubSync] REST presence note:', err));
  }

  // --- REST MUTATION METHODS (AUTHENTICATED BACKEND SINGLE SOURCE OF TRUTH) ---

  public async fetchState(): Promise<FullHubState> {
    if (!this.firebaseToken) {
      throw new Error('Authentication required before fetching hub state');
    }
    const res = await fetch('/api/hub/state', {
      headers: this.getAuthHeaders(),
    });
    if (!res.ok) throw new Error('Failed to fetch shared backend state');
    return res.json();
  }

  public async publishQuestion(question: QuestionTask, timer: GroupExamTimer | null): Promise<void> {
    const res = await fetch('/api/hub/questions', {
      method: 'POST',
      headers: this.getAuthHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({ question, timer }),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error || 'Failed to publish question');
    }
  }

  public async deleteQuestion(questionId: string): Promise<void> {
    const res = await fetch(`/api/hub/questions/${encodeURIComponent(questionId)}`, {
      method: 'DELETE',
      headers: this.getAuthHeaders(),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error || 'Failed to delete question');
    }
  }

  public async saveStoredExam(storedExam: StoredExam): Promise<{ storedExam: StoredExam; storedExams: StoredExam[] }> {
    const res = await fetch('/api/hub/stored-exams', {
      method: 'POST',
      headers: this.getAuthHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({ storedExam }),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error || 'Failed to save stored exam in database');
    }
    return res.json();
  }

  public async publishStoredExam(examId: string): Promise<{
    question: QuestionTask;
    timer: GroupExamTimer;
    deletedStoredExamId: string;
    storedExams: StoredExam[];
  }> {
    const res = await fetch(`/api/hub/stored-exams/${encodeURIComponent(examId)}/publish`, {
      method: 'POST',
      headers: this.getAuthHeaders(),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error || 'Failed to publish stored exam');
    }
    return res.json();
  }

  public async deleteStoredExam(examId: string): Promise<void> {
    const res = await fetch(`/api/hub/stored-exams/${encodeURIComponent(examId)}`, {
      method: 'DELETE',
      headers: this.getAuthHeaders(),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error || 'Failed to delete stored exam');
    }
  }

  public async submitAnswers(submission: Submission): Promise<{
    submission: Submission;
    updatedMember?: Member;
    mcqAnswerKey?: Record<number, string>;
  }> {
    const res = await fetch('/api/hub/submissions', {
      method: 'POST',
      headers: this.getAuthHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({ submission }),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error || 'Failed to submit exam answers');
    }
    return res.json();
  }

  public async deleteSubmission(submissionId: string): Promise<void> {
    const res = await fetch(`/api/hub/submissions/${encodeURIComponent(submissionId)}`, {
      method: 'DELETE',
      headers: this.getAuthHeaders(),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error || 'Failed to delete submission');
    }
  }

  public async submitReview(submissionId: string, review: any): Promise<void> {
    const res = await fetch('/api/hub/reviews', {
      method: 'POST',
      headers: this.getAuthHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({ submissionId, review }),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error || 'Failed to submit review');
    }
  }

  public async logFocusSession(session: FocusSession): Promise<void> {
    const res = await fetch('/api/hub/focus-sessions', {
      method: 'POST',
      headers: this.getAuthHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({ session }),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error || 'Failed to log focus session');
    }
  }

  public async createCalendarSession(session: CalendarSession): Promise<{ session: CalendarSession; calendarSessions: CalendarSession[] }> {
    const res = await fetch('/api/hub/calendar-sessions', {
      method: 'POST',
      headers: this.getAuthHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({ session }),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error || 'Failed to schedule session');
    }
    return res.json();
  }

  public async toggleCalendarSession(sessionId: string, completed: boolean, completedBy?: string): Promise<void> {
    await fetch(`/api/hub/calendar-sessions/${encodeURIComponent(sessionId)}`, {
      method: 'PATCH',
      headers: this.getAuthHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({ completed, completedBy }),
    });
  }

  public async deleteCalendarSession(sessionId: string): Promise<void> {
    await fetch(`/api/hub/calendar-sessions/${encodeURIComponent(sessionId)}`, {
      method: 'DELETE',
      headers: this.getAuthHeaders(),
    });
  }

  public async resetCalendarData(): Promise<{
    members: Member[];
    focusSessions: FocusSession[];
    calendarSessions: CalendarSession[];
    clearedFocusCount: number;
    clearedCalendarCount: number;
  }> {
    const res = await fetch('/api/hub/calendar/reset', {
      method: 'POST',
      headers: this.getAuthHeaders(),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error || 'Failed to reset calendar data');
    }
    return res.json();
  }

  public async updateGroupTimer(timer: GroupExamTimer | null): Promise<void> {
    await fetch('/api/hub/timer', {
      method: 'POST',
      headers: this.getAuthHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({ timer }),
    });
  }

  public async updateWakeUpConfig(config: WakeUpConfig): Promise<void> {
    await fetch('/api/hub/wakeup', {
      method: 'POST',
      headers: this.getAuthHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({ config }),
    });
  }

  public async applyWakeUpPenalty(_deductedMembersList: { id: string; deductedPoints: number }[]): Promise<void> {
    // Disabled: Member points must never be automatically reduced
  }

  public async restoreMarks(): Promise<void> {
    await fetch('/api/hub/restore-marks', {
      method: 'POST',
      headers: this.getAuthHeaders(),
    });
  }

  public async updateMemberMarks(memberId: string, totalPoints: number, focusMinutes?: number): Promise<void> {
    await fetch(`/api/hub/members/${encodeURIComponent(memberId)}/marks`, {
      method: 'POST',
      headers: this.getAuthHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({ totalPoints, focusMinutes }),
    });
  }

  public async resetAllProgress(): Promise<void> {
    await fetch('/api/hub/reset-progress', {
      method: 'POST',
      headers: this.getAuthHeaders(),
    });
  }

  public async reverseMemberMcq(memberId: string): Promise<{
    member: Member;
    members: Member[];
    submissions: Submission[];
    removedCount: number;
  }> {
    const res = await fetch(`/api/hub/members/${encodeURIComponent(memberId)}/reverse-mcq`, {
      method: 'POST',
      headers: this.getAuthHeaders(),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error || 'Failed to reverse member MCQ performance');
    }
    return res.json();
  }

  public async updateMemberAvatar(memberId: string, avatarUrl: string): Promise<{ member: Member }> {
    const res = await fetch('/api/hub/profile/avatar', {
      method: 'POST',
      headers: this.getAuthHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({ memberId, avatarUrl }),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error || 'Failed to save profile photo');
    }
    return res.json();
  }

  public async updateMemberTeam(memberId: string, favoriteTeam: string): Promise<{ member: Member; members?: Member[] }> {
    const res = await fetch('/api/hub/profile/team', {
      method: 'POST',
      headers: this.getAuthHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({ memberId, favoriteTeam }),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error || 'Failed to save favorite F1 team');
    }
    return res.json();
  }

  public async updateMemberUiTheme(memberId: string, uiTheme: 'dark' | 'light'): Promise<{ member: Member; members?: Member[] }> {
    const res = await fetch('/api/hub/profile/theme', {
      method: 'POST',
      headers: this.getAuthHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({ memberId, uiTheme }),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error || 'Failed to save interface theme');
    }
    return res.json();
  }

  public async updateMemberDriveHud(
    memberId: string,
    showDriveHud: boolean
  ): Promise<{ member: Member; members?: Member[] }> {
    const res = await fetch('/api/hub/profile/drive-hud', {
      method: 'POST',
      headers: this.getAuthHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({ memberId, showDriveHud }),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error || 'Failed to save gear shifter and pedal visibility');
    }
    return res.json();
  }

  public async updateMemberDetails(
    memberId: string,
    details: { name: string; roleTitle?: string; specialty?: string }
  ): Promise<{ member: Member; members?: Member[] }> {
    const res = await fetch(`/api/hub/members/${encodeURIComponent(memberId)}/details`, {
      method: 'POST',
      headers: this.getAuthHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify(details),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error || 'Failed to save driver details');
    }
    return res.json();
  }

  public async changeMemberPasscode(
    memberId: string,
    currentPasscode: string,
    newPasscode: string
  ): Promise<{ success: boolean }> {
    const res = await fetch('/api/hub/profile/passcode', {
      method: 'POST',
      headers: this.getAuthHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({ memberId, currentPasscode, newPasscode }),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error || 'Failed to update passcode');
    }
    return res.json();
  }

  public async changeAdminPasscode(
    currentPasscode: string,
    newPasscode: string
  ): Promise<{ success: boolean }> {
    const res = await fetch('/api/hub/profile/admin-passcode', {
      method: 'POST',
      headers: this.getAuthHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({ currentPasscode, newPasscode }),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error || 'Failed to update administrator passcode');
    }
    return res.json();
  }
}

export const hubSync = new HubSyncService();
