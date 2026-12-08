import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import { Shield, ChevronUp, ChevronDown, ArrowUp, Trophy, BookOpen } from 'lucide-react';
import { motion, MotionConfig, useScroll, useTransform } from 'motion/react';
import Lenis from 'lenis';
import { FuturisticBackdrop } from './components/FuturisticBackdrop.tsx';
import { BlackHoleStage } from './components/cosmic/BlackHoleStage.tsx';
import {
  Member,
  QuestionTask,
  StoredExam,
  Submission,
  FocusSession,
  CalendarSession,
  PeerReview,
  GroupExamTimer,
  WakeUpConfig,
  F1TeamId,
  HubTab,
} from './types.ts';
import {
  loadStoredData,
  saveMembers,
  saveQuestions,
  saveSubmissions,
  saveFocusSessions,
  saveActiveMemberId,
  saveAuthSession,
  saveOnlineMembers,
  saveGroupExamTimer,
  saveWakeUpConfig,
  DEFAULT_WAKE_UP_CONFIG,
  AuthSession,
} from './utils/storage.ts';
import { LoginPage } from './components/LoginPage.tsx';
import { INITIAL_MEMBERS } from './data/initialData.ts';
import { Navbar } from './components/Navbar.tsx';
import { QuestionsView } from './components/QuestionsView.tsx';
import { ReviewsView } from './components/ReviewsView.tsx';
import { LeaderboardView } from './components/LeaderboardView.tsx';
import { DriversView } from './components/DriversView.tsx';
import { CalendarView } from './components/CalendarView.tsx';
import { InvestingView } from './components/InvestingView.tsx';
import { AdminPortalPage } from './components/AdminPortalPage.tsx';
import { QuestionDetailModal } from './components/QuestionDetailModal.tsx';
import { MemberSubmissionPortalModal } from './components/MemberSubmissionPortalModal.tsx';
import { PeerReviewModal } from './components/PeerReviewModal.tsx';
import { MemberIndividualProgressModal } from './components/MemberIndividualProgressModal.tsx';
import { ProfileSettingsModal } from './components/ProfileSettingsModal.tsx';
import { WinningStreakModal } from './components/WinningStreakModal.tsx';
import { soundManager } from './utils/audio.ts';
import { audioEngine } from './utils/audioEngine.ts';
import { apexVoiceEngine } from './utils/apexVoice.ts';
import { getSriLankanTime } from './utils/time.ts';
import { hubSync } from './services/hubSync.ts';
import { setAdminRoleToken } from './services/deviceAuth.ts';
import { useFirebaseAuth } from './contexts/FirebaseContext.tsx';
import { collection, onSnapshot, query, where } from 'firebase/firestore';
import {
  firestoreDb,
  handleFirestoreError,
  OperationType,
  FIREBASE_CONSOLE_DATABASE_URL,
} from './services/firebase.ts';
import { applyCosmicCssVariables, getCosmicTheme } from './data/cosmicThemes.ts';
import { ApexCompanionOrb } from './components/ApexCompanionOrb.tsx';
import { CosmicCursor } from './components/CosmicCursor.tsx';
import { CosmicTelemetryHud, CosmicChapterMeta } from './components/CosmicTelemetryHud.tsx';

const TAB_LABELS: Record<HubTab, string> = {
  questions: 'Official Exams',
  reviews: 'Peer Reviews',
  leaderboard: 'Leaderboard',
  drivers: 'Cohort Explorers',
  calendar: 'Calendar',
  investing: 'Money Investing',
  timer: 'Focus Room',
  admin: 'Admin Control',
};

const SCENE_CHAPTERS: Array<CosmicChapterMeta & { tab: HubTab }> = [
  { id: 'scene-questions', index: '01', label: 'Exams', distanceLabel: '1.0×10⁶ Rs', scaleReadout: '10⁻⁶ m', tab: 'questions' },
  { id: 'scene-reviews', index: '02', label: 'Reviews', distanceLabel: '2.4×10⁵ Rs', scaleReadout: '10⁻⁵ m', tab: 'reviews' },
  { id: 'scene-leaderboard', index: '03', label: 'Leaderboard', distanceLabel: '6.8×10⁴ Rs', scaleReadout: '10⁻⁴ m', tab: 'leaderboard' },
  { id: 'scene-drivers', index: '04', label: 'Explorers', distanceLabel: '1.2×10⁴ Rs', scaleReadout: '10⁻³ m', tab: 'drivers' },
  { id: 'scene-calendar', index: '05', label: 'Calendar', distanceLabel: '3.1×10³ Rs', scaleReadout: '10⁻² m', tab: 'calendar' },
  { id: 'scene-investing', index: '06', label: 'Investing', distanceLabel: '4.5×10² Rs', scaleReadout: '10⁻¹ m', tab: 'investing' },
  { id: 'scene-admin', index: '07', label: 'Control', distanceLabel: '1.0×10⁰ Rs', scaleReadout: '0.0 m', tab: 'admin' },
];

/**
 * Bidirectional scroll-driven inward Z-depth zoom transition wrapper for each storytelling scene.
 * Outer <section> remains untransformed so Lenis scrollTo targets and scroll-spy coordinates stay exact,
 * while inner compositor layer zooms smoothly from deeper space (0.80 -> 1.0) during entry, holds crisp
 * during interactive reading, and zooms inward past the viewer (1.0 -> 1.20) into the next chapter.
 */
const CosmicSceneChapter: React.FC<{
  id: string;
  chapterNum: string;
  chapterTitle: string;
  isLight: boolean;
  children: React.ReactNode;
}> = ({ id, chapterNum, chapterTitle, isLight, children }) => {
  const sectionRef = useRef<HTMLElement | null>(null);
  const { scrollYProgress } = useScroll({
    target: sectionRef,
    offset: ['start end', 'end start'],
  });

  const depthScale = useTransform(scrollYProgress, [0, 0.16, 0.82, 1], [0.80, 1, 1, 1.20]);
  const depthOpacity = useTransform(scrollYProgress, [0, 0.14, 0.84, 1], [0.12, 1, 1, 0.08]);
  const depthY = useTransform(scrollYProgress, [0, 0.16, 0.82, 1], [-24, 0, 0, 28]);

  return (
    <section
      ref={sectionRef}
      id={id}
      data-cosmic-scene={id}
      className="scroll-mt-24 pt-4 pb-16 min-h-[70vh] relative overflow-x-clip"
    >
      <motion.div
        style={{ scale: depthScale, opacity: depthOpacity, y: depthY }}
        className="will-change-transform origin-center"
      >
        {/* Subtle Scene Horizon Marker */}
        <div
          className={`mb-5 pb-2.5 border-b flex items-center justify-between text-[10px] font-mono uppercase tracking-[0.24em] ${
            isLight ? 'border-black/15 text-zinc-600' : 'border-white/12 text-zinc-500'
          }`}
        >
          <span className="flex items-center gap-2">
            <span
              className={`w-1.5 h-1.5 rounded-full ${isLight ? 'bg-black' : 'bg-white'}`}
            />
            <span>
              SCENE {chapterNum} // {chapterTitle}
            </span>
          </span>
          <span>INWARD DEPTH ORBIT</span>
        </div>

        {children}
      </motion.div>
    </section>
  );
};

export default function App() {
  const { authReady, isEmailVerified, idToken } = useFirebaseAuth();
  const initial = loadStoredData();

  const [members, setMembers] = useState<Member[]>(initial.members);
  const [questions, setQuestions] = useState<QuestionTask[]>(initial.questions);
  const [storedExams, setStoredExams] = useState<StoredExam[]>([]);
  const [submissions, setSubmissions] = useState<Submission[]>(initial.submissions);
  const [focusSessions, setFocusSessions] = useState<FocusSession[]>(initial.focusSessions);
  const [calendarSessions, setCalendarSessions] = useState<CalendarSession[]>([]);
  const [activeMemberId, setActiveMemberId] = useState<string>(initial.activeMemberId);
  const [authSession, setAuthSession] = useState<AuthSession | null>(initial.authSession);
  const authSessionRef = useRef<AuthSession | null>(authSession);
  authSessionRef.current = authSession;
  const [onlineMembers, setOnlineMembers] = useState<Record<string, boolean>>(initial.onlineMembers);
  const [groupExamTimer, setGroupExamTimer] = useState<GroupExamTimer | null>(initial.groupExamTimer);
  const [wakeUpConfig, setWakeUpConfig] = useState<WakeUpConfig>(
    initial.wakeUpConfig || DEFAULT_WAKE_UP_CONFIG
  );

  const [activeTab, setActiveTab] = useState<HubTab>('questions');
  const activeTabRef = useRef<HubTab>('questions');
  activeTabRef.current = activeTab;

  const [focusedDriverId, setFocusedDriverId] = useState<string | null>(null);
  const [isMuted, setIsMuted] = useState<boolean>(() => audioEngine.getMuted());
  const [scrollDepth, setScrollDepth] = useState<number>(0);

  // Modals state
  const [detailQuestion, setDetailQuestion] = useState<QuestionTask | null>(null);
  const [memberPortalQuestion, setMemberPortalQuestion] = useState<QuestionTask | null>(null);
  const [reviewingItem, setReviewingItem] = useState<{
    submission: Submission;
    task: QuestionTask;
  } | null>(null);
  const [selectedProgressMember, setSelectedProgressMember] = useState<Member | null>(null);
  const [profileModalOpen, setProfileModalOpen] = useState<boolean>(false);
  const [previewTeamId, setPreviewTeamId] = useState<F1TeamId>('green');
  const [adminUiTheme, setAdminUiTheme] = useState<'dark' | 'light'>(() => {
    try {
      return localStorage.getItem('apex_admin_ui_theme_2027') === 'light' ? 'light' : 'dark';
    } catch {
      return 'dark';
    }
  });
  const [winningStreakInfo, setWinningStreakInfo] = useState<{
    member: Member;
    postTitle: string;
    totalQuestions: number;
    newStreak: number;
    bonusPoints: number;
  } | null>(null);

  const [firebaseConsoleUrl, setFirebaseConsoleUrl] = useState<string>(FIREBASE_CONSOLE_DATABASE_URL);

  const activeMember = members.find((m) => m.id === activeMemberId) || members[0];

  const activeUiTheme: 'dark' | 'light' =
    authSession?.role === 'student'
      ? activeMember.uiTheme === 'light'
        ? 'light'
        : 'dark'
      : adminUiTheme;

  const resolvedTeamId: F1TeamId =
    authSession?.role === 'student'
      ? activeMember.favoriteTeam || 'green'
      : previewTeamId || 'green';
  const activeTeamTheme = getCosmicTheme(resolvedTeamId, activeUiTheme);

  useEffect(() => {
    applyCosmicCssVariables(activeTeamTheme, activeUiTheme);
  }, [activeTeamTheme, activeUiTheme]);

  useEffect(() => {
    if (typeof document === 'undefined') return;
    const loggedIn = Boolean(authReady && isEmailVerified && authSession);
    document.documentElement.dataset.theme = loggedIn ? activeUiTheme : adminUiTheme;
  }, [authReady, isEmailVerified, authSession, activeUiTheme, adminUiTheme]);

  useEffect(() => {
    try {
      localStorage.setItem('apex_admin_ui_theme_2027', adminUiTheme);
    } catch {
      // ignore storage errors
    }
  }, [adminUiTheme]);

  // Sync mute state across audioEngine and soundManager
  useEffect(() => {
    return audioEngine.subscribeMute((muted) => {
      setIsMuted(muted);
    });
  }, []);

  const handleToggleUiTheme = useCallback(async () => {
    audioEngine.unlockAudio();
    soundManager.playChapterPulse();
    const nextTheme: 'dark' | 'light' = activeUiTheme === 'light' ? 'dark' : 'light';
    if (authSession?.role === 'student') {
      setMembers((prev) =>
        prev.map((m) => (m.id === activeMember.id ? { ...m, uiTheme: nextTheme } : m))
      );
      try {
        const res = await hubSync.updateMemberUiTheme(activeMember.id, nextTheme);
        if (res?.member) {
          setMembers((prev) => prev.map((m) => (m.id === res.member.id ? res.member : m)));
        }
      } catch (err) {
        console.warn('Failed to persist Studio theme preference:', err);
      }
    } else {
      setAdminUiTheme(nextTheme);
    }
  }, [activeUiTheme, authSession?.role, activeMember.id]);

  const lenisRef = useRef<Lenis | null>(null);
  const lastScrollYRef = useRef<number>(0);
  const programmaticScrollUntilRef = useRef<number>(0);

  // Ensure gentle atmospheric background audio unlocks on first user gesture when unmuted
  useEffect(() => {
    audioEngine.installAutoUnlockOnce();
  }, []);

  // Smooth inertia scrolling with Lenis
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    const lenis = reducedMotion
      ? null
      : new Lenis({
          lerp: 0.075,
          smoothWheel: true,
          syncTouch: false,
          wheelMultiplier: 0.92,
          touchMultiplier: 1.0,
          autoResize: true,
          autoRaf: true,
          allowNestedScroll: true,
          anchors: { offset: -92 },
          prevent: (node) =>
            Boolean(node.closest('[data-lenis-prevent], [role="dialog"]')),
        });

    lenisRef.current = lenis;

    const smoothEase = (t: number) => 1 - Math.pow(1 - t, 4);

    const scrollToTarget = (
      target: string | number | HTMLElement,
      immediate = false,
      offset = -92
    ) => {
      programmaticScrollUntilRef.current = performance.now() + 900;
      if (lenis) {
        if (typeof target === 'string' && target.startsWith('#')) {
          const el = document.getElementById(target.slice(1));
          if (el) {
            lenis.scrollTo(el, {
              offset,
              duration: immediate ? 0 : 0.85,
              easing: smoothEase,
              immediate,
            });
          }
          return;
        }
        lenis.scrollTo(target, {
          offset: typeof target === 'number' ? 0 : offset,
          duration: immediate ? 0 : 0.85,
          easing: smoothEase,
          immediate,
        });
        return;
      }
      if (typeof target === 'number') {
        window.scrollTo({ top: target, behavior: immediate ? 'auto' : 'smooth' });
      } else if (typeof target === 'string' && target.startsWith('#')) {
        document
          .getElementById(target.slice(1))
          ?.scrollIntoView({ behavior: immediate ? 'auto' : 'smooth', block: 'start' });
      } else if (target instanceof HTMLElement) {
        target.scrollIntoView({ behavior: immediate ? 'auto' : 'smooth', block: 'start' });
      }
    };

    const onApexScroll = (e: Event) => {
      const custom = e as CustomEvent<{
        target?: string | number | HTMLElement;
        immediate?: boolean;
        offset?: number;
      }>;
      if (custom.detail?.target !== undefined) {
        scrollToTarget(
          custom.detail.target,
          Boolean(custom.detail.immediate),
          custom.detail.offset ?? -92
        );
      }
    };

    const onHashAnchorClick = (e: MouseEvent) => {
      const anchor = (e.target as HTMLElement | null)?.closest(
        'a[href^="#"]'
      ) as HTMLAnchorElement | null;
      if (!anchor) return;
      const hash = anchor.getAttribute('href');
      if (!hash || hash.length < 2) return;
      if (document.getElementById(hash.slice(1))) {
        e.preventDefault();
        scrollToTarget(hash);
      }
    };

    window.addEventListener('apex:scroll-to', onApexScroll);
    document.addEventListener('click', onHashAnchorClick);

    return () => {
      window.removeEventListener('apex:scroll-to', onApexScroll);
      document.removeEventListener('click', onHashAnchorClick);
      lenisRef.current = null;
      lenis?.destroy();
    };
  }, []);

  useEffect(() => {
    const id1 = window.setTimeout(() => lenisRef.current?.resize(), 90);
    const id2 = window.setTimeout(() => lenisRef.current?.resize(), 320);
    return () => {
      window.clearTimeout(id1);
      window.clearTimeout(id2);
    };
  }, [authSession, isEmailVerified, authReady, questions.length, submissions.length]);

  const isLoggedIn = Boolean(authReady && isEmailVerified && authSession);
  useEffect(() => {
    if (lenisRef.current) {
      lenisRef.current.scrollTo(0, { immediate: true });
    } else {
      window.scrollTo(0, 0);
    }
  }, [isLoggedIn]);

  // Continuous scroll depth telemetry + ambient audio filter modulation
  useEffect(() => {
    if (!authReady || !isEmailVerified || !authSession) return;
    const onScroll = () => {
      const maxScroll = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
      const ratio = Math.min(1, Math.max(0, window.scrollY / maxScroll));
      setScrollDepth(ratio);
      const curTab = activeTabRef.current;
      const curScene = curTab === 'timer' || curTab === 'admin' ? 'scene-admin' : `scene-${curTab}`;
      const chIdx = Math.max(0, SCENE_CHAPTERS.findIndex((c) => c.id === curScene));
      audioEngine.setScrollDepth(chIdx, ratio);
      lastScrollYRef.current = window.scrollY;
    };
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, [authReady, isEmailVerified, authSession]);

  // Deterministic Bidirectional Sequential Scroll-Spy for Single Continuous Storytelling Flow
  useEffect(() => {
    if (!authReady || !isEmailVerified || !authSession) return;

    let rafPending = 0;
    let lastScrollY = window.scrollY;

    const evaluateActiveScene = () => {
      rafPending = 0;
      if (performance.now() < programmaticScrollUntilRef.current) {
        lastScrollY = window.scrollY;
        return;
      }

      const curY = window.scrollY;
      const direction: 'down' | 'up' = curY >= lastScrollY ? 'down' : 'up';
      lastScrollY = curY;

      const anchorY = window.innerHeight * 0.36;
      const atBottom =
        curY + window.innerHeight >= document.documentElement.scrollHeight - 48;

      let chosenIdx = 0;
      if (atBottom) {
        chosenIdx = SCENE_CHAPTERS.length - 1;
      } else {
        for (let i = 0; i < SCENE_CHAPTERS.length; i++) {
          const el = document.getElementById(SCENE_CHAPTERS[i].id);
          if (!el) continue;
          const rect = el.getBoundingClientRect();
          if (rect.top <= anchorY) {
            chosenIdx = i;
          }
        }
      }

      const matched = SCENE_CHAPTERS[chosenIdx];
      if (!matched) return;

      const targetTab: HubTab =
        matched.id === 'scene-admin' && authSession.role !== 'admin' ? 'timer' : matched.tab;

      if (targetTab !== activeTabRef.current) {
        setActiveTab(targetTab);
        audioEngine.transitionWhoosh(direction);
        audioEngine.chapterPulse(chosenIdx);
      }
    };

    const onScrollSpy = () => {
      if (!rafPending) {
        rafPending = requestAnimationFrame(evaluateActiveScene);
      }
    };

    window.addEventListener('scroll', onScrollSpy, { passive: true });
    return () => {
      window.removeEventListener('scroll', onScrollSpy);
      if (rafPending) cancelAnimationFrame(rafPending);
    };
  }, [authReady, isEmailVerified, authSession]);

  // Save to localStorage when state changes
  useEffect(() => {
    saveMembers(members);
  }, [members]);

  useEffect(() => {
    saveQuestions(questions);
  }, [questions]);

  useEffect(() => {
    saveSubmissions(submissions);
  }, [submissions]);

  useEffect(() => {
    saveFocusSessions(focusSessions);
  }, [focusSessions]);

  useEffect(() => {
    saveActiveMemberId(activeMemberId);
  }, [activeMemberId]);

  useEffect(() => {
    saveAuthSession(authSession);
  }, [authSession]);

  useEffect(() => {
    saveOnlineMembers(onlineMembers);
  }, [onlineMembers]);

  useEffect(() => {
    saveGroupExamTimer(groupExamTimer);
  }, [groupExamTimer]);

  useEffect(() => {
    saveWakeUpConfig(wakeUpConfig);
  }, [wakeUpConfig]);

  useEffect(() => {
    if (authReady && !isEmailVerified) {
      setAuthSession(null);
      setStoredExams([]);
      hubSync.setRoleToken(null);
      setAdminRoleToken(null);
    }
  }, [authReady, isEmailVerified]);

  // 1. Initial Load & Authenticated Firestore Listeners
  useEffect(() => {
    if (!authReady || !isEmailVerified || !idToken) return;

    hubSync
      .fetchState()
      .then((state) => {
        if (state.members && state.members.length > 0) setMembers(state.members);
        if (state.firebaseConsoleUrl) setFirebaseConsoleUrl(state.firebaseConsoleUrl);
        if (state.questions) setQuestions(state.questions);
        if (state.storedExams) setStoredExams(state.storedExams);
        if (state.submissions) setSubmissions(state.submissions);
        if (state.focusSessions) setFocusSessions(state.focusSessions);
        if (state.calendarSessions) setCalendarSessions(state.calendarSessions);
        if (state.groupExamTimer !== undefined) setGroupExamTimer(state.groupExamTimer);
        if (state.wakeUpConfig) setWakeUpConfig(state.wakeUpConfig);
        if (state.onlineMembers) {
          setOnlineMembers({
            ...state.onlineMembers,
            ...(authSessionRef.current?.role === 'student' && authSessionRef.current.memberId
              ? { [authSessionRef.current.memberId]: true }
              : {}),
          });
        }
      })
      .catch((err) => console.warn('[App] Backend initial fetch note:', err));

    const membersQuery = query(
      collection(firestoreDb, 'members'),
      where('id', 'in', ['m-1', 'm-2', 'm-3', 'm-4', 'm-5', 'm-6'])
    );

    const unsubMembers = onSnapshot(
      membersQuery,
      (snap) => {
        if (!snap.empty) {
          setMembers((prev) =>
            prev.map((m) => {
              const docSnap = snap.docs.find((d) => d.id === m.id);
              return docSnap ? { ...m, ...(docSnap.data() as Partial<Member>) } : m;
            })
          );
        }
      },
      (err) => {
        try {
          handleFirestoreError(err, OperationType.LIST, 'members');
        } catch {
          // logged
        }
      }
    );

    const calendarQuery = query(
      collection(firestoreDb, 'calendarSessions'),
      where('subject', 'in', ['PHYSICS', 'CHEMISTRY', 'MATHS'])
    );

    const unsubCal = onSnapshot(
      calendarQuery,
      (snap) => {
        if (!snap.empty) {
          const next = snap.docs
            .map((d) => ({ ...(d.data() as CalendarSession), id: d.id }))
            .sort((a, b) => `${a.date} ${a.startTime}`.localeCompare(`${b.date} ${b.startTime}`));
          setCalendarSessions(next);
        }
      },
      (err) => {
        try {
          handleFirestoreError(err, OperationType.LIST, 'calendarSessions');
        } catch {
          // logged
        }
      }
    );

    return () => {
      unsubMembers();
      unsubCal();
    };
  }, [authReady, isEmailVerified, idToken]);

  // 2. Real-time Multi-User WebSocket Subscription
  useEffect(() => {
    const unsubscribe = hubSync.subscribe((event) => {
      switch (event.type) {
        case 'state:init':
          if (event.payload.members && event.payload.members.length > 0)
            setMembers(event.payload.members);
          if (event.payload.firebaseConsoleUrl)
            setFirebaseConsoleUrl(event.payload.firebaseConsoleUrl);
          if (event.payload.questions) setQuestions(event.payload.questions);
          if (event.payload.storedExams) setStoredExams(event.payload.storedExams);
          if (event.payload.submissions) setSubmissions(event.payload.submissions);
          if (event.payload.focusSessions) setFocusSessions(event.payload.focusSessions);
          if (event.payload.calendarSessions) setCalendarSessions(event.payload.calendarSessions);
          if (event.payload.groupExamTimer !== undefined)
            setGroupExamTimer(event.payload.groupExamTimer);
          if (event.payload.wakeUpConfig) setWakeUpConfig(event.payload.wakeUpConfig);
          if (event.payload.onlineMembers) {
            setOnlineMembers({
              ...event.payload.onlineMembers,
              ...(authSessionRef.current?.role === 'student' && authSessionRef.current.memberId
                ? { [authSessionRef.current.memberId]: true }
                : {}),
            });
          }
          break;

        case 'presence:updated':
          if (event.payload.onlineMembers) {
            setOnlineMembers({
              ...event.payload.onlineMembers,
              ...(authSessionRef.current?.role === 'student' && authSessionRef.current.memberId
                ? { [authSessionRef.current.memberId]: true }
                : {}),
            });
          }
          if (event.payload.members) setMembers(event.payload.members);
          break;

        case 'question:published':
          setQuestions((prev) => [
            event.payload.question,
            ...prev.filter((q) => q.id !== event.payload.question.id),
          ]);
          if (event.payload.timer !== undefined) {
            setGroupExamTimer(event.payload.timer);
          }
          break;

        case 'question:deleted':
          setQuestions((prev) => prev.filter((q) => q.id !== event.payload.questionId));
          setSubmissions((prev) => prev.filter((s) => s.taskId !== event.payload.questionId));
          if (event.payload.groupExamTimer !== undefined) {
            setGroupExamTimer(event.payload.groupExamTimer);
          }
          break;

        case 'stored-exam:created':
          if (event.payload.storedExams) {
            setStoredExams(event.payload.storedExams);
          } else if (event.payload.storedExam) {
            setStoredExams((prev) => [
              event.payload.storedExam,
              ...prev.filter((e) => e.id !== event.payload.storedExam.id),
            ]);
          }
          break;

        case 'stored-exam:deleted':
          if (event.payload.storedExams) {
            setStoredExams(event.payload.storedExams);
          } else if (event.payload.storedExamId) {
            setStoredExams((prev) => prev.filter((e) => e.id !== event.payload.storedExamId));
          }
          break;

        case 'submission:created':
          setSubmissions((prev) => {
            const sub = event.payload.submission;
            const filtered = prev.filter(
              (s) => !(s.taskId === sub.taskId && s.studentId === sub.studentId)
            );
            return [sub, ...filtered];
          });
          if (event.payload.members) {
            setMembers(event.payload.members);
          } else if (event.payload.updatedMember) {
            setMembers((prev) =>
              prev.map((m) => (m.id === event.payload.updatedMember.id ? event.payload.updatedMember : m))
            );
          }
          break;

        case 'submission:deleted':
          setSubmissions((prev) => prev.filter((s) => s.id !== event.payload.submissionId));
          break;

        case 'review:submitted':
          setSubmissions((prev) =>
            prev.map((s) => (s.id === event.payload.submission.id ? event.payload.submission : s))
          );
          if (event.payload.members) {
            setMembers(event.payload.members);
          }
          break;

        case 'focus:created':
          setFocusSessions((prev) => [
            event.payload.session,
            ...prev.filter((f) => f.id !== event.payload.session.id),
          ]);
          if (event.payload.members) {
            setMembers(event.payload.members);
          }
          break;

        case 'focus:awarded_to_online':
          if (event.payload.members) setMembers(event.payload.members);
          if (event.payload.focusSessions) setFocusSessions(event.payload.focusSessions);
          soundManager.playSuccessChime();
          break;

        case 'calendar:updated':
          if (event.payload.calendarSessions) {
            setCalendarSessions(event.payload.calendarSessions);
          }
          break;

        case 'timer:updated':
          setGroupExamTimer(event.payload.groupExamTimer);
          break;

        case 'wakeup:updated':
          setWakeUpConfig(event.payload.wakeUpConfig);
          break;

        case 'wakeup:penalty':
          if (event.payload.members) setMembers(event.payload.members);
          if (event.payload.wakeUpConfig) setWakeUpConfig(event.payload.wakeUpConfig);
          break;

        case 'progress:reset':
          setMembers(event.payload.members);
          setSubmissions([]);
          setFocusSessions([]);
          break;

        case 'member:mcq_reversed':
          if (event.payload.members) setMembers(event.payload.members);
          if (event.payload.submissions) setSubmissions(event.payload.submissions);
          break;

        case 'calendar:reset':
          if (event.payload.members) setMembers(event.payload.members);
          setFocusSessions([]);
          setCalendarSessions([]);
          break;
      }
    });

    return unsubscribe;
  }, []);

  // 3. Keep local user auth presence in sync with server
  useEffect(() => {
    if (authSession?.role === 'student' && authSession.memberId) {
      hubSync.setLocalAuth(authSession.memberId, 'student');
    } else if (authSession?.role === 'admin') {
      hubSync.setLocalAuth(null, 'admin');
    } else {
      hubSync.setLocalAuth(null, null);
    }
  }, [authSession]);

  // Wake Up Time (SLST) Evaluator
  useEffect(() => {
    if (!isEmailVerified || authSession?.role !== 'admin') return;

    const interval = setInterval(() => {
      const slTime = getSriLankanTime();
      const currentSLST = slTime.timeString;
      const currentDateSLST = slTime.dateStr;
      const targetWakeUpTime = wakeUpConfig.wakeUpTimeSLST || wakeUpConfig.wakeUpTimeUTC || '05:30';

      if (
        !wakeUpConfig.isDeactivated &&
        wakeUpConfig.autoCheckEnabled &&
        currentSLST === targetWakeUpTime &&
        wakeUpConfig.lastEvaluatedDate !== currentDateSLST &&
        !wakeUpConfig.stoppedByAdmin
      ) {
        const allOnline = members.every((m) => !!onlineMembers[m.id]);
        if (allOnline) {
          soundManager.playSuccessChime();
        } else {
          soundManager.playPenaltyDeductionSound();
        }

        const newWakeUp = {
          ...wakeUpConfig,
          isPenaltyActive: false,
          stoppedByAdmin: true,
          sessionStartedAt: Date.now(),
          lastDeductionTimestamp: Date.now(),
          lastEvaluatedDate: currentDateSLST,
          deductionsPerMember: {},
        };
        setWakeUpConfig(newWakeUp);
        hubSync.updateWakeUpConfig(newWakeUp);
      }
    }, 1000);

    return () => clearInterval(interval);
  }, [wakeUpConfig, members, onlineMembers, authSession?.role, isEmailVerified]);

  const handleStopMarksReduction = () => {
    soundManager.playTick();
    const updated = {
      ...wakeUpConfig,
      isPenaltyActive: false,
      stoppedByAdmin: true,
      deductionsPerMember: {},
    };
    setWakeUpConfig(updated);
    hubSync.updateWakeUpConfig(updated);
    hubSync.restoreMarks();
  };

  const handleUpdateWakeUpConfig = (newConfig: WakeUpConfig) => {
    setWakeUpConfig(newConfig);
    hubSync.updateWakeUpConfig(newConfig);
  };

  const handleTriggerWakeUpCheck = () => {
    soundManager.playTick();
    const allOnline = members.every((m) => !!onlineMembers[m.id]);
    if (allOnline) {
      soundManager.playSuccessChime();
    } else {
      soundManager.playPenaltyDeductionSound();
    }
    const updated = {
      ...wakeUpConfig,
      isPenaltyActive: false,
      stoppedByAdmin: true,
      sessionStartedAt: Date.now(),
      lastDeductionTimestamp: Date.now(),
      deductionsPerMember: {},
    };
    setWakeUpConfig(updated);
    hubSync.updateWakeUpConfig(updated);
  };

  // Unified Audio Mute Toggle
  const handleToggleMute = () => {
    audioEngine.unlockAudio();
    const nextMuted = !isMuted;
    setIsMuted(nextMuted);
    soundManager.setMuted(nextMuted);
    audioEngine.setMuted(nextMuted);
    apexVoiceEngine.setMuted(nextMuted);
    window.dispatchEvent(new CustomEvent('apex:mute-sync', { detail: { muted: nextMuted } }));
  };

  const handleStartGroupExamTimer = (timer: GroupExamTimer) => {
    setGroupExamTimer(timer);
    hubSync.updateGroupTimer(timer);
    soundManager.playSuccessChime();
  };

  const handleStopGroupExamTimer = () => {
    soundManager.playTick();
    setGroupExamTimer(null);
    hubSync.updateGroupTimer(null);
  };

  const handlePauseResumeGroupExamTimer = () => {
    if (!groupExamTimer) return;
    soundManager.playTick();
    const now = Date.now();
    let updatedTimer: GroupExamTimer;
    if (groupExamTimer.isPaused) {
      const rem = groupExamTimer.pausedRemainingSeconds || 0;
      updatedTimer = {
        ...groupExamTimer,
        isPaused: false,
        pausedRemainingSeconds: undefined,
        expiresAtTimestamp: now + rem * 1000,
      };
    } else {
      const rem = Math.max(0, Math.floor((groupExamTimer.expiresAtTimestamp - now) / 1000));
      updatedTimer = {
        ...groupExamTimer,
        isPaused: true,
        pausedRemainingSeconds: rem,
      };
    }
    setGroupExamTimer(updatedTimer);
    hubSync.updateGroupTimer(updatedTimer);
  };

  const handleExtendGroupExamTimer = (seconds: number) => {
    if (!groupExamTimer) return;
    soundManager.playTick();
    const now = Date.now();
    let updatedTimer: GroupExamTimer;
    if (groupExamTimer.isPaused) {
      updatedTimer = {
        ...groupExamTimer,
        pausedRemainingSeconds: (groupExamTimer.pausedRemainingSeconds || 0) + seconds,
        totalDurationSeconds: groupExamTimer.totalDurationSeconds + seconds,
      };
    } else {
      const newExpires = Math.max(now, groupExamTimer.expiresAtTimestamp) + seconds * 1000;
      updatedTimer = {
        ...groupExamTimer,
        expiresAtTimestamp: newExpires,
        totalDurationSeconds: groupExamTimer.totalDurationSeconds + seconds,
      };
    }
    setGroupExamTimer(updatedTimer);
    hubSync.updateGroupTimer(updatedTimer);
  };

  const handleLoginStudent = (member: Member, roleToken?: string) => {
    audioEngine.unlockAudio();
    setActiveMemberId(member.id);
    if (roleToken) {
      hubSync.setRoleToken(roleToken);
      setAdminRoleToken(roleToken);
    }
    const newSession: AuthSession = {
      role: 'student',
      memberId: member.id,
      loggedInAt: new Date().toISOString(),
    };
    setAuthSession(newSession);
    hubSync.setLocalAuth(member.id, 'student');
    setOnlineMembers((prev) => ({ ...prev, [member.id]: true }));
    setActiveTab('questions');
  };

  const handleLoginAdmin = (roleToken?: string) => {
    audioEngine.unlockAudio();
    if (roleToken) {
      hubSync.setRoleToken(roleToken);
      setAdminRoleToken(roleToken);
    }
    const newSession: AuthSession = {
      role: 'admin',
      loggedInAt: new Date().toISOString(),
    };
    setAuthSession(newSession);
    hubSync.setLocalAuth(null, 'admin');
    setActiveTab('admin');
    hubSync
      .fetchState()
      .then((state) => {
        if (state.storedExams) setStoredExams(state.storedExams);
        if (state.questions) setQuestions(state.questions);
        if (state.firebaseConsoleUrl) setFirebaseConsoleUrl(state.firebaseConsoleUrl);
      })
      .catch(() => {});
  };

  const handleLogout = () => {
    soundManager.playTick();
    const oldId = authSession?.memberId;
    hubSync.setLocalAuth(null, null);
    hubSync.setRoleToken(null);
    setAdminRoleToken(null);
    setAuthSession(null);
    setStoredExams([]);
    if (oldId) {
      setOnlineMembers((prev) => ({ ...prev, [oldId]: false }));
    }
  };

  const handleSelectMember = (memberId: string) => {
    setActiveMemberId(memberId);
  };

  const handleSelectTeamTheme = async (teamId: F1TeamId) => {
    setPreviewTeamId(teamId);
    if (authSession?.role === 'student' && isEmailVerified) {
      const targetId = activeMember.id;
      setMembers((prev) =>
        prev.map((m) => (m.id === targetId ? { ...m, favoriteTeam: teamId } : m))
      );
      try {
        const res = await hubSync.updateMemberTeam(targetId, teamId);
        if (res.member) {
          setMembers((prev) => prev.map((m) => (m.id === res.member.id ? res.member : m)));
        }
      } catch (err) {
        console.error('Failed to sync cosmic calibration profile to Firebase:', err);
      }
    }
  };

  const handleAdminPublishQuestion = async (newQuestion: QuestionTask) => {
    const totalDurationSeconds = (newQuestion.timeLimitMinutes || 45) * 60;
    const expiresAt = Date.now() + totalDurationSeconds * 1000;
    const questionWithTimer: QuestionTask = {
      ...newQuestion,
      expiresAtTimestamp: expiresAt,
      isExpired: false,
    };

    const newTimer: GroupExamTimer = {
      taskId: questionWithTimer.id,
      taskTitle: questionWithTimer.title,
      subject: questionWithTimer.subject,
      questionType: questionWithTimer.questionType,
      totalQuestionsCount: questionWithTimer.totalQuestionsCount,
      totalDurationSeconds,
      startedAtTimestamp: Date.now(),
      expiresAtTimestamp: expiresAt,
      isActive: true,
      isPaused: false,
    };

    setQuestions((prev) => [
      questionWithTimer,
      ...prev.filter((q) => q.id !== questionWithTimer.id),
    ]);
    setGroupExamTimer(newTimer);
    soundManager.playSuccessChime();

    try {
      await hubSync.publishQuestion(questionWithTimer, newTimer);
    } catch (err) {
      console.error('Failed to sync published question with backend:', err);
    }
  };

  const handleResetAllMembersProgress = async () => {
    const defaultMembers: Member[] = INITIAL_MEMBERS.map((m) => ({
      ...m,
      streak: 0,
      streakDays: 0,
      totalPoints: 100,
      tasksCompleted: 0,
      reviewsGiven: 0,
      focusMinutes: 0,
      isOnline: onlineMembers[m.id] ?? false,
    }));

    setMembers(defaultMembers);
    setSubmissions([]);
    setFocusSessions([]);
    soundManager.playSuccessChime();

    try {
      await hubSync.resetAllProgress();
    } catch (err) {
      console.error('Failed to reset all progress on backend:', err);
    }
  };

  const handleReverseMemberMcq = async (memberId: string) => {
    const res = await hubSync.reverseMemberMcq(memberId);
    if (res.members) setMembers(res.members);
    if (res.submissions) setSubmissions(res.submissions);
    soundManager.playSuccessChime();
    return {
      member: res.member,
      removedCount: res.removedCount,
    };
  };

  const handleResetCalendarData = async () => {
    const res = await hubSync.resetCalendarData();
    if (res.members) setMembers(res.members);
    setFocusSessions([]);
    setCalendarSessions([]);
    soundManager.playSuccessChime();
    return {
      clearedFocusCount: res.clearedFocusCount,
      clearedCalendarCount: res.clearedCalendarCount,
    };
  };

  const handleDeleteQuestion = async (questionId: string) => {
    setQuestions((prev) => prev.filter((q) => q.id !== questionId));
    setSubmissions((prev) => prev.filter((s) => s.taskId !== questionId));
    if (groupExamTimer && groupExamTimer.taskId === questionId) {
      setGroupExamTimer(null);
    }
    soundManager.playTick();

    try {
      await hubSync.deleteQuestion(questionId);
    } catch (err) {
      console.error('Failed to sync question deletion with backend:', err);
    }
  };

  const handleSaveStoredExam = async (exam: StoredExam) => {
    const res = await hubSync.saveStoredExam(exam);
    if (res.storedExams) {
      setStoredExams(res.storedExams);
    } else {
      setStoredExams((prev) => [res.storedExam, ...prev.filter((e) => e.id !== res.storedExam.id)]);
    }
    soundManager.playSuccessChime();
  };

  const handlePublishStoredExam = async (examId: string) => {
    const res = await hubSync.publishStoredExam(examId);
    setQuestions((prev) => [res.question, ...prev.filter((q) => q.id !== res.question.id)]);
    setGroupExamTimer(res.timer);
    if (res.storedExams) {
      setStoredExams(res.storedExams);
    } else {
      setStoredExams((prev) => prev.filter((e) => e.id !== examId));
    }
    soundManager.playSuccessChime();
  };

  const handleDeleteStoredExam = async (examId: string) => {
    setStoredExams((prev) => prev.filter((e) => e.id !== examId));
    soundManager.playTick();
    try {
      await hubSync.deleteStoredExam(examId);
    } catch (err) {
      console.error('Failed to delete stored exam draft from backend:', err);
    }
  };

  const handleDeleteSubmission = async (submissionId: string) => {
    setSubmissions((prev) => prev.filter((s) => s.id !== submissionId));
    soundManager.playTick();
    try {
      await hubSync.deleteSubmission(submissionId);
    } catch (err) {
      console.error('Failed to sync submission deletion with backend:', err);
    }
  };

  const handleMemberSubmission = async (
    newSub: Submission
  ): Promise<{ submission?: Submission; mcqAnswerKey?: Record<number, string> }> => {
    const result = await hubSync.submitAnswers(newSub);
    const authoritativeSub = result.submission || newSub;

    setSubmissions((prev) => {
      const exists = prev.some(
        (s) => s.taskId === authoritativeSub.taskId && s.studentId === authoritativeSub.studentId
      );
      if (exists) {
        return prev.map((s) =>
          s.taskId === authoritativeSub.taskId && s.studentId === authoritativeSub.studentId
            ? authoritativeSub
            : s
        );
      }
      return [authoritativeSub, ...prev];
    });

    if (result.updatedMember) {
      setMembers((prev) =>
        prev.map((m) => (m.id === result.updatedMember!.id ? result.updatedMember! : m))
      );
    }

    const isAllCorrect =
      authoritativeSub.mcqScore !== undefined &&
      authoritativeSub.mcqTotal !== undefined &&
      authoritativeSub.mcqScore === authoritativeSub.mcqTotal &&
      authoritativeSub.mcqTotal > 0;

    if (isAllCorrect) {
      const task = questions.find((q) => q.id === authoritativeSub.taskId);
      const student =
        result.updatedMember ||
        members.find((m) => m.id === authoritativeSub.studentId) ||
        activeMember;
      const newStreak = student.streak ?? student.streakDays ?? 1;
      setWinningStreakInfo({
        member: student,
        postTitle: task?.title || 'Examination Paper',
        totalQuestions: authoritativeSub.mcqTotal || 25,
        newStreak,
        bonusPoints: 10,
      });
    }

    return {
      submission: authoritativeSub,
      mcqAnswerKey: result.mcqAnswerKey,
    };
  };

  const handleSubmitReview = async (review: PeerReview) => {
    setSubmissions((prev) =>
      prev.map((sub) => {
        if (sub.id === review.submissionId) {
          return {
            ...sub,
            status: 'Reviewed',
            reviews: [review, ...sub.reviews],
          };
        }
        return sub;
      })
    );

    const reviewedSub = submissions.find((s) => s.id === review.submissionId);

    setMembers((prev) =>
      prev.map((m) => {
        if (m.id === review.reviewerId) {
          return {
            ...m,
            reviewsGiven: m.reviewsGiven + 1,
            totalPoints: m.totalPoints + 40,
          };
        }
        if (reviewedSub && m.id === reviewedSub.studentId) {
          return {
            ...m,
            totalPoints: m.totalPoints + Math.round(review.totalScore * 0.5),
          };
        }
        return m;
      })
    );

    try {
      await hubSync.submitReview(review.submissionId, review);
    } catch (err) {
      console.error('Failed to sync peer review with backend:', err);
    }
  };

  const handleLogFocusSession = async (session: FocusSession) => {
    setFocusSessions((prev) => [session, ...prev]);
    setMembers((prev) =>
      prev.map((m) =>
        m.id === session.memberId
          ? {
              ...m,
              focusMinutes: m.focusMinutes + session.durationMinutes,
              totalPoints: m.totalPoints + session.durationMinutes,
            }
          : m
      )
    );
    try {
      await hubSync.logFocusSession(session);
    } catch (err) {
      console.error('Failed to sync focus session with backend:', err);
    }
  };

  const handleCreateCalendarSession = async (session: CalendarSession) => {
    setCalendarSessions((prev) =>
      [...prev.filter((s) => s.id !== session.id), session].sort((a, b) =>
        `${a.date} ${a.startTime}`.localeCompare(`${b.date} ${b.startTime}`)
      )
    );
    soundManager.playSuccessChime();
    try {
      await hubSync.createCalendarSession(session);
    } catch (err) {
      console.error('Failed to save calendar session:', err);
      throw err;
    }
  };

  const handleToggleCalendarSession = async (sessionId: string, completed: boolean) => {
    const completedBy =
      authSession?.role === 'admin' ? 'ADMIN' : activeMember?.name || 'Member';
    setCalendarSessions((prev) =>
      prev.map((s) => (s.id === sessionId ? { ...s, completed, completedBy } : s))
    );
    soundManager.playTick();
    try {
      await hubSync.toggleCalendarSession(sessionId, completed, completedBy);
    } catch (err) {
      console.error('Failed to update calendar session status:', err);
    }
  };

  const handleDeleteCalendarSession = async (sessionId: string) => {
    setCalendarSessions((prev) => prev.filter((s) => s.id !== sessionId));
    soundManager.playTick();
    try {
      await hubSync.deleteCalendarSession(sessionId);
    } catch (err) {
      console.error('Failed to delete calendar session:', err);
    }
  };

  const pendingReviewsCount = submissions.filter((s) => s.status === 'Pending Review').length;

  const tabSequence: HubTab[] = useMemo(
    () =>
      authSession?.role === 'admin'
        ? ['questions', 'reviews', 'leaderboard', 'drivers', 'calendar', 'investing', 'admin']
        : ['questions', 'reviews', 'leaderboard', 'drivers', 'calendar', 'investing', 'timer'],
    [authSession?.role]
  );

  const activeSequenceIdx = Math.max(0, tabSequence.indexOf(activeTab));
  const prevTab = activeSequenceIdx > 0 ? tabSequence[activeSequenceIdx - 1] : null;
  const nextTab =
    activeSequenceIdx < tabSequence.length - 1 ? tabSequence[activeSequenceIdx + 1] : null;

  // Smoothly scroll to the target chapter inside the continuous storytelling journey
  const scrollToChapter = useCallback(
    (target: HubTab) => {
      audioEngine.unlockAudio();
      const targetIdx = tabSequence.indexOf(target);
      const curIdx = tabSequence.indexOf(activeTabRef.current);
      const direction: 'down' | 'up' = targetIdx >= curIdx ? 'down' : 'up';

      soundManager.playTransitionWhoosh(direction);
      soundManager.playChapterPulse(Math.max(0, targetIdx));
      setActiveTab(target);

      const sceneId = target === 'timer' || target === 'admin' ? 'scene-admin' : `scene-${target}`;
      requestAnimationFrame(() => {
        window.dispatchEvent(new CustomEvent('apex:scroll-to', { detail: { target: `#${sceneId}` } }));
      });
    },
    [tabSequence]
  );

  // If logged in, scroll into Admin / Focus chapter automatically on initial admin sign-in if activeTab is 'admin'
  useEffect(() => {
    if (authReady && isEmailVerified && authSession?.role === 'admin' && activeTab === 'admin') {
      const id = window.setTimeout(() => {
        window.dispatchEvent(
          new CustomEvent('apex:scroll-to', { detail: { target: '#scene-admin' } })
        );
      }, 220);
      return () => window.clearTimeout(id);
    }
  }, [authReady, isEmailVerified, authSession?.role]);

  // 1. LOGOUT / PRE-LOGIN STORYTELLING COSMIC PORTAL
  if (!authReady || !isEmailVerified || !authSession) {
    return (
      <MotionConfig reducedMotion="user">
        <LoginPage
          members={members}
          onlineMembers={onlineMembers}
          activeTeamTheme={activeTeamTheme}
          uiTheme={adminUiTheme}
          onToggleUiTheme={handleToggleUiTheme}
          onPreviewTeam={(teamId) => setPreviewTeamId(teamId)}
          onLoginStudent={handleLoginStudent}
          onLoginAdmin={handleLoginAdmin}
        />
        <ApexCompanionOrb
          activeTeamTheme={activeTeamTheme}
          isLoggedIn={false}
          currentUser={null}
          members={members}
          onlineMembers={onlineMembers}
          questionsCount={questions.length}
          onScrollToSection={(target) =>
            window.dispatchEvent(new CustomEvent('apex:scroll-to', { detail: { target } }))
          }
          onSelectTeam={handleSelectTeamTheme}
        />
      </MotionConfig>
    );
  }

  const isLight = activeUiTheme === 'light';
  const currentSceneId =
    activeTab === 'timer' || activeTab === 'admin' ? 'scene-admin' : `scene-${activeTab}`;
  const currentSceneIndex = Math.max(
    0,
    SCENE_CHAPTERS.findIndex((c) => c.id === currentSceneId)
  );

  // 2. LOGGED IN SINGLE CONTINUOUS STORYTELLING WORKSPACE
  return (
    <MotionConfig reducedMotion="user">
      <div
        className={`min-h-screen hub-shell-root flex flex-col font-sans relative overflow-x-clip transition-colors duration-500 ${
          isLight
            ? 'bg-[#F2F2F0] text-black selection:bg-black selection:text-white'
            : 'bg-[#000000] text-white selection:bg-white selection:text-black'
        }`}
      >
        <CosmicCursor />
        <FuturisticBackdrop team={activeTeamTheme} uiTheme={activeUiTheme} />

        {/* Live Telemetry Scroll Ruler, Distance HUD & Chapter Progress Bar */}
        <CosmicTelemetryHud
          chapters={SCENE_CHAPTERS}
          activeIndex={currentSceneIndex}
          scrollProgress={scrollDepth}
          uiTheme={activeUiTheme}
          onJumpToChapter={(sceneId: string) => {
            const found = SCENE_CHAPTERS.find((c) => c.id === sceneId);
            if (found) {
              scrollToChapter(
                found.id === 'scene-admin' && authSession.role !== 'admin' ? 'timer' : found.tab
              );
            }
          }}
        />

        {/* Minimalist Cosmic 3-Zone Navigation Bar */}
        <Navbar
          activeTab={activeTab}
          setActiveTab={scrollToChapter}
          members={members}
          activeMember={activeMember}
          onSelectMember={handleSelectMember}
          onOpenMemberProgress={(m) => setSelectedProgressMember(m)}
          onOpenProfileSettings={() => setProfileModalOpen(true)}
          activeTeamTheme={activeTeamTheme}
          pendingReviewsCount={pendingReviewsCount}
          isMuted={isMuted}
          onToggleMute={handleToggleMute}
          uiTheme={activeUiTheme}
          onToggleUiTheme={handleToggleUiTheme}
          isAdminAuth={authSession.role === 'admin'}
          onlineMembers={onlineMembers}
          onLogout={handleLogout}
          groupExamTimer={groupExamTimer}
          wakeUpConfig={wakeUpConfig}
        />

        {/* Single Continuous Storytelling Flow Across Horizon Intro + All 7 Chapters */}
        <main className="relative z-10 flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-12">
          {/* COMPACT EVENT HORIZON INTRO STAGE */}
          <section
            aria-label="Observatory Event Horizon"
            className={`relative rounded-[28px] border overflow-hidden min-h-[300px] sm:min-h-[340px] flex flex-col justify-between ${
              isLight ? 'border-black/15 bg-black text-white' : 'border-white/15 bg-black text-white'
            }`}
          >
            <div className="absolute inset-0 z-0">
              <BlackHoleStage
                intensity="ambient"
                diveProgress={Math.min(1, scrollDepth * 3.2)}
                offsetX={0.28}
                showCometGalaxy={true}
              />
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0"
                style={{
                  background:
                    'linear-gradient(90deg, rgba(0,0,0,0.88) 0%, rgba(0,0,0,0.45) 55%, rgba(0,0,0,0.2) 100%)',
                }}
              />
            </div>

            <div className="relative z-10 p-6 sm:p-8 flex items-center justify-between text-[10px] font-mono uppercase tracking-[0.22em] text-zinc-400">
              <span>00 // APEX AL SPACE EDITION · {authSession.role === 'admin' ? 'ADMINISTRATOR' : activeMember.name}</span>
              <span className="tabular-nums">DEPTH {Math.round(scrollDepth * 100)}%</span>
            </div>

            <div className="relative z-10 p-6 sm:p-10 flex flex-col lg:flex-row lg:items-end justify-between gap-6">
              <div className="space-y-2 max-w-xl">
                <h1
                  className="font-display font-extrabold tracking-[-0.045em] leading-[0.94] text-white"
                  style={{ fontSize: 'clamp(2rem, 4.4vw, 3.4rem)' }}
                >
                  APEX AL SPACE EDITION
                </h1>
                <p className="text-xs sm:text-sm text-zinc-300 leading-relaxed">
                  Scroll inward through every module—live exams, peer reviews, kinetic standings, explorers, calendar, investing, and control—zooming cleanly from chapter to chapter.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                <button
                  type="button"
                  onClick={() => scrollToChapter('questions')}
                  className="px-5 py-2.5 rounded-full bg-white text-black hover:bg-zinc-200 font-mono text-[10px] font-bold uppercase tracking-[0.14em] inline-flex items-center gap-1.5 cursor-pointer transition-colors"
                >
                  <BookOpen className="w-3.5 h-3.5" />
                  <span>01 Exams</span>
                </button>
                <button
                  type="button"
                  onClick={() => scrollToChapter('leaderboard')}
                  className="px-5 py-2.5 rounded-full border border-white/25 hover:border-white text-white font-mono text-[10px] font-bold uppercase tracking-[0.14em] inline-flex items-center gap-1.5 cursor-pointer transition-colors"
                >
                  <Trophy className="w-3.5 h-3.5" />
                  <span>03 Leaderboard</span>
                </button>
              </div>
            </div>
          </section>

          {/* SCENE 01: OFFICIAL EXAMS */}
          <CosmicSceneChapter
            id="scene-questions"
            chapterNum="01"
            chapterTitle="Official Exams"
            isLight={isLight}
          >
            <QuestionsView
              questions={questions}
              submissions={submissions}
              members={members}
              activeMember={activeMember}
              onOpenQuestionDetail={(q) => setDetailQuestion(q)}
              onOpenMemberSubmissionPortal={(q) => setMemberPortalQuestion(q)}
              onOpenAdminUploadModal={() => scrollToChapter('admin')}
              groupExamTimer={groupExamTimer}
              onlineMembers={onlineMembers}
              onDeleteQuestion={handleDeleteQuestion}
              isAdminAuth={authSession.role === 'admin'}
              onOpenMemberProgress={(m) => setSelectedProgressMember(m)}
              wakeUpConfig={wakeUpConfig}
              onStopMarksReduction={handleStopMarksReduction}
              onSelectMember={handleSelectMember}
              onPauseResumeGroupExamTimer={handlePauseResumeGroupExamTimer}
              onExtendGroupExamTimer={handleExtendGroupExamTimer}
              onStopGroupExamTimer={handleStopGroupExamTimer}
            />
          </CosmicSceneChapter>

          {/* SCENE 02: PEER REVIEWS */}
          <CosmicSceneChapter
            id="scene-reviews"
            chapterNum="02"
            chapterTitle="Peer Reviews"
            isLight={isLight}
          >
            <ReviewsView
              submissions={submissions}
              questions={questions}
              members={members}
              activeMember={activeMember}
              onOpenReviewModal={(submission, task) => setReviewingItem({ submission, task })}
              onDeleteSubmission={handleDeleteSubmission}
              isAdminAuth={authSession.role === 'admin'}
            />
          </CosmicSceneChapter>

          {/* SCENE 03: LEADERBOARD & STANDINGS */}
          <CosmicSceneChapter
            id="scene-leaderboard"
            chapterNum="03"
            chapterTitle="Leaderboard & Standings"
            isLight={isLight}
          >
            <LeaderboardView
              members={members}
              submissions={submissions}
              questions={questions}
              focusSessions={focusSessions}
              activeMember={activeMember}
              onSelectMember={handleSelectMember}
              onOpenMemberProgress={(m) => setSelectedProgressMember(m)}
              onSelectTeam={handleSelectTeamTheme}
              activeTeamTheme={activeTeamTheme}
              onlineMembers={onlineMembers}
            />
          </CosmicSceneChapter>

          {/* SCENE 04: COHORT EXPLORERS */}
          <CosmicSceneChapter
            id="scene-drivers"
            chapterNum="04"
            chapterTitle="Cohort Explorers"
            isLight={isLight}
          >
            <DriversView
              members={members}
              activeMember={activeMember}
              submissions={submissions}
              onlineMembers={onlineMembers}
              activeTeamTheme={activeTeamTheme}
              selectedDriverId={focusedDriverId}
              onSelectDriverId={(id) => setFocusedDriverId(id)}
              onOpenMemberProgress={(m) => setSelectedProgressMember(m)}
              isAdminAuth={authSession.role === 'admin'}
              onNavigateAdmin={() => scrollToChapter('admin')}
            />
          </CosmicSceneChapter>

          {/* SCENE 05: STUDY CALENDAR */}
          <CosmicSceneChapter
            id="scene-calendar"
            chapterNum="05"
            chapterTitle="Study Calendar"
            isLight={isLight}
          >
            <CalendarView
              members={members}
              focusSessions={focusSessions}
              calendarSessions={calendarSessions}
              activeMember={activeMember}
              isAdminAuth={authSession.role === 'admin'}
              onCreateCalendarSession={handleCreateCalendarSession}
              onToggleCalendarSession={handleToggleCalendarSession}
              onDeleteCalendarSession={handleDeleteCalendarSession}
            />
          </CosmicSceneChapter>

          {/* SCENE 06: MONEY INVESTING */}
          <CosmicSceneChapter
            id="scene-investing"
            chapterNum="06"
            chapterTitle="Money Investing"
            isLight={isLight}
          >
            <InvestingView
              activeMember={activeMember}
              activeTeamTheme={activeTeamTheme}
            />
          </CosmicSceneChapter>

          {/* SCENE 07: FOCUS ROOM & ADMIN CONTROL */}
          <CosmicSceneChapter
            id="scene-admin"
            chapterNum="07"
            chapterTitle={authSession.role === 'admin' ? 'Admin Control Center' : 'Focus Room'}
            isLight={isLight}
          >
            {authSession.role === 'admin' ? (
              <AdminPortalPage
                isAdminAuth={true}
                onSetAdminAuth={(isAuth, roleToken) => {
                  if (!isAuth) {
                    handleLogout();
                  } else if (roleToken) {
                    hubSync.setRoleToken(roleToken);
                    setAdminRoleToken(roleToken);
                  }
                }}
                questions={questions}
                submissions={submissions}
                members={members}
                onPublishQuestion={handleAdminPublishQuestion}
                onDeleteQuestion={handleDeleteQuestion}
                onSwitchToStudentView={() => scrollToChapter('questions')}
                groupExamTimer={groupExamTimer}
                onStartGroupExamTimer={handleStartGroupExamTimer}
                onStopGroupExamTimer={handleStopGroupExamTimer}
                onPauseResumeGroupExamTimer={handlePauseResumeGroupExamTimer}
                onExtendGroupExamTimer={handleExtendGroupExamTimer}
                onResetAllMembersProgress={handleResetAllMembersProgress}
                onReverseMemberMcq={handleReverseMemberMcq}
                onResetCalendarData={handleResetCalendarData}
                wakeUpConfig={wakeUpConfig}
                onUpdateWakeUpConfig={handleUpdateWakeUpConfig}
                onStopMarksReduction={handleStopMarksReduction}
                onTriggerWakeUpCheck={handleTriggerWakeUpCheck}
                onlineMembers={onlineMembers}
                firebaseConsoleUrl={firebaseConsoleUrl}
                focusSessions={focusSessions}
                onLogFocusSession={handleLogFocusSession}
                storedExams={storedExams}
                onSaveStoredExam={handleSaveStoredExam}
                onPublishStoredExam={handlePublishStoredExam}
                onDeleteStoredExam={handleDeleteStoredExam}
                onMemberUpdated={(updated) =>
                  setMembers((prev) => prev.map((m) => (m.id === updated.id ? updated : m)))
                }
              />
            ) : (
              <div className="p-8 text-center cosmic-panel rounded-[26px] max-w-lg mx-auto space-y-4">
                <div
                  className={`w-12 h-12 rounded-2xl border flex items-center justify-center mx-auto ${
                    isLight ? 'border-black/20 bg-black/5' : 'border-white/20 bg-white/5'
                  }`}
                >
                  <Shield className="w-6 h-6" />
                </div>
                <h2 className="text-lg font-display font-bold">Focus Room Admin Access</h2>
                <p className="text-xs opacity-70 leading-relaxed">
                  Group focus timers and exam publishing are managed by the Administrator. Active focus countdowns sync automatically at the top of Chapter 01.
                </p>
                <button
                  type="button"
                  onClick={() => scrollToChapter('questions')}
                  className={`px-6 py-2.5 rounded-full text-xs font-mono font-bold uppercase tracking-wider transition-colors cursor-pointer ${
                    isLight
                      ? 'bg-black text-white hover:bg-zinc-800'
                      : 'bg-white text-black hover:bg-zinc-200'
                  }`}
                >
                  Return to 01 · Official Exams
                </button>
              </div>
            )}
          </CosmicSceneChapter>

          {/* Bottom Storytelling Chapter Stepper */}
          <div
            className={`rounded-[24px] border px-5 py-4 flex flex-col sm:flex-row items-center justify-between gap-4 ${
              isLight ? 'bg-white/85 border-black/15' : 'bg-[#07070A] border-white/15'
            }`}
          >
            <button
              type="button"
              disabled={!prevTab}
              onClick={() => prevTab && scrollToChapter(prevTab)}
              className={`px-4 py-2 rounded-full border text-xs font-mono font-bold flex items-center gap-2 transition-colors ${
                prevTab
                  ? isLight
                    ? 'border-black/20 hover:bg-black hover:text-white cursor-pointer'
                    : 'border-white/20 hover:bg-white hover:text-black cursor-pointer'
                  : 'opacity-30 cursor-not-allowed border-current/10'
              }`}
            >
              <ChevronUp className="w-3.5 h-3.5" />
              <span>{prevTab ? `Prev: ${TAB_LABELS[prevTab]}` : 'Origin Horizon'}</span>
            </button>

            <div className="flex items-center gap-1.5 flex-wrap justify-center">
              {tabSequence.map((t) => {
                const isSelected = activeTab === t;
                return (
                  <button
                    key={t}
                    type="button"
                    onClick={() => scrollToChapter(t)}
                    className={`px-3 py-1 rounded-full text-[10px] font-mono font-bold transition-colors cursor-pointer ${
                      isSelected
                        ? isLight
                          ? 'bg-black text-white'
                          : 'bg-white text-black'
                        : isLight
                        ? 'bg-black/[0.05] text-zinc-600 hover:text-black'
                        : 'bg-white/[0.06] text-zinc-400 hover:text-white'
                    }`}
                  >
                    {TAB_LABELS[t]}
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              disabled={!nextTab}
              onClick={() => nextTab && scrollToChapter(nextTab)}
              className={`px-4 py-2 rounded-full border text-xs font-mono font-bold flex items-center gap-2 transition-colors ${
                nextTab
                  ? isLight
                    ? 'bg-black text-white border-black hover:bg-zinc-800 cursor-pointer'
                    : 'bg-white text-black border-white hover:bg-zinc-200 cursor-pointer'
                  : 'opacity-30 cursor-not-allowed border-current/10'
              }`}
            >
              <span>{nextTab ? `Next: ${TAB_LABELS[nextTab]}` : 'Deep Field End'}</span>
              <ChevronDown className="w-3.5 h-3.5" />
            </button>
          </div>
        </main>

        {/* Minimalist Cosmic Observatory Footer */}
        <footer
          className={`relative z-10 mt-8 border-t py-6 px-4 sm:px-8 text-[11px] font-mono uppercase tracking-[0.18em] ${
            isLight ? 'border-black/15 text-zinc-600' : 'border-white/12 text-zinc-400'
          }`}
        >
          <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-4">
            <span>APEX AL SPACE EDITION · Continuous Space Scroll · 2027</span>
            <button
              type="button"
              onClick={() =>
                window.dispatchEvent(new CustomEvent('apex:scroll-to', { detail: { target: 0 } }))
              }
              className="inline-flex items-center gap-1.5 hover:opacity-100 opacity-80 cursor-pointer"
            >
              <ArrowUp className="w-3.5 h-3.5" />
              <span>Return to Top</span>
            </button>
          </div>
        </footer>

        {/* Modals */}
        <QuestionDetailModal
          question={detailQuestion}
          onClose={() => setDetailQuestion(null)}
          members={members}
          submissions={submissions}
          onOpenSubmitModal={(q) => {
            setDetailQuestion(null);
            setMemberPortalQuestion(q);
          }}
          onOpenReviewModal={(sub) => {
            const task = questions.find((q) => q.id === sub.taskId);
            if (task) {
              setDetailQuestion(null);
              setReviewingItem({ submission: sub, task });
            }
          }}
          activeMember={activeMember}
          isAdminAuth={authSession.role === 'admin'}
          onDeleteQuestion={handleDeleteQuestion}
          onDeleteSubmission={handleDeleteSubmission}
          groupExamTimer={groupExamTimer}
        />

        {memberPortalQuestion && (
          <MemberSubmissionPortalModal
            question={memberPortalQuestion}
            activeMember={activeMember}
            onClose={() => setMemberPortalQuestion(null)}
            onSubmit={handleMemberSubmission}
            groupExamTimer={groupExamTimer}
            onStreakAchieved={setWinningStreakInfo}
          />
        )}

        {reviewingItem && (
          <PeerReviewModal
            submission={reviewingItem.submission}
            task={reviewingItem.task}
            activeMember={activeMember}
            members={members}
            onClose={() => setReviewingItem(null)}
            onSubmitReview={handleSubmitReview}
          />
        )}

        <MemberIndividualProgressModal
          member={selectedProgressMember}
          members={members}
          activeMember={activeMember}
          onClose={() => setSelectedProgressMember(null)}
          onOpenProfileSettings={() => {
            setSelectedProgressMember(null);
            setProfileModalOpen(true);
          }}
          submissions={submissions}
          questions={questions}
          focusSessions={focusSessions}
          onlineMembers={onlineMembers}
        />

        <ProfileSettingsModal
          isOpen={profileModalOpen}
          onClose={() => setProfileModalOpen(false)}
          members={members}
          activeMember={activeMember}
          isAdminAuth={authSession.role === 'admin'}
          onMemberUpdated={(updatedMember) => {
            setMembers((prev) =>
              prev.map((m) => (m.id === updatedMember.id ? updatedMember : m))
            );
          }}
          onUiThemeApplied={(nextTheme) => {
            if (authSession.role === 'admin') {
              setAdminUiTheme(nextTheme);
            }
          }}
        />

        {winningStreakInfo && (
          <WinningStreakModal
            isOpen={!!winningStreakInfo}
            member={winningStreakInfo.member}
            postTitle={winningStreakInfo.postTitle}
            totalQuestions={winningStreakInfo.totalQuestions}
            newStreak={winningStreakInfo.newStreak}
            bonusPoints={winningStreakInfo.bonusPoints}
            onClose={() => setWinningStreakInfo(null)}
          />
        )}
      </div>

      <ApexCompanionOrb
        activeTeamTheme={activeTeamTheme}
        isLoggedIn={true}
        currentUser={authSession.role === 'student' ? activeMember : null}
        activeTab={activeTab}
        members={members}
        onlineMembers={onlineMembers}
        questionsCount={questions.length}
        onNavigateTab={scrollToChapter}
        onScrollToSection={(target) =>
          window.dispatchEvent(new CustomEvent('apex:scroll-to', { detail: { target } }))
        }
        onSelectTeam={handleSelectTeamTheme}
      />
    </MotionConfig>
  );
}
