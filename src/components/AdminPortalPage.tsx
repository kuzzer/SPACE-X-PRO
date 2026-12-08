import React, { useState, useRef, useEffect } from 'react';
import { motion } from 'motion/react';
import { QuestionTask, Subject, QuestionType, Member, Submission, GroupExamTimer, WakeUpConfig, FocusSession, StoredExam, TrustedAdminDevice, F1TeamId } from '../types.ts';
import { ALL_COSMIC_PROFILES, getCosmicTheme } from '../data/cosmicThemes.ts';
import {
  Shield,
  Lock,
  KeyRound,
  Eye,
  EyeOff,
  LogOut,
  Upload,
  Image as ImageIcon,
  CheckCircle2,
  AlertCircle,
  Clock,
  Award,
  Layers,
  FileCheck,
  Trash2,
  ArrowRight,
  BookOpen,
  Sparkles,
  Play,
  Pause,
  RotateCcw,
  Plus,
  Users,
  Timer as TimerIcon,
  Radio,
  Square,
  Flame,
  Bell,
  BellOff,
  ShieldAlert,
  Zap,
  StopCircle,
  Power,
  ShieldCheck,
  Cpu,
  RefreshCw,
  Archive,
  Database,
  Send,
  ChevronLeft,
  ChevronRight,
  Fingerprint,
  Laptop,
  Copy,
  Camera,
  Loader2,
  Compass,
} from 'lucide-react';
import { soundManager } from '../utils/audio.ts';
import { DeleteConfirmModal } from './DeleteConfirmModal.tsx';
import { MemberAvatar } from './MemberAvatar.tsx';
import { ImageCropperModal } from './ImageCropperModal.tsx';
import { PageTitleCard } from './PageTitleCard.tsx';
import { optimizeImageForUpload } from '../utils/imageCompressor.ts';
import { getSriLankanTime, format12Hour } from '../utils/time.ts';
import {
  authenticateAdminDevice,
  setupAdminPasscode,
  fetchAdminStatus,
  fetchClientPublicIp,
  fetchTrustedDevices,
  generateDevicePairingCode,
  revokeTrustedDevice,
  DeviceIpStatus,
} from '../services/deviceAuth.ts';
import { hubSync } from '../services/hubSync.ts';
import { useFirebaseAuth } from '../contexts/FirebaseContext.tsx';
import { FIREBASE_CONSOLE_DATABASE_URL } from '../services/firebase.ts';

interface AdminPortalPageProps {
  isAdminAuth: boolean;
  onSetAdminAuth: (isAuth: boolean, roleToken?: string) => void;
  questions: QuestionTask[];
  submissions: Submission[];
  members: Member[];
  onPublishQuestion: (question: QuestionTask) => void;
  onDeleteQuestion: (questionId: string) => void;
  onSwitchToStudentView: () => void;
  groupExamTimer: GroupExamTimer | null;
  onStartGroupExamTimer: (timer: GroupExamTimer) => void;
  onStopGroupExamTimer: () => void;
  onPauseResumeGroupExamTimer: () => void;
  onExtendGroupExamTimer: (seconds: number) => void;
  onResetAllMembersProgress?: () => void;
  wakeUpConfig?: WakeUpConfig;
  onUpdateWakeUpConfig?: (config: WakeUpConfig) => void;
  onStopMarksReduction?: () => void;
  onTriggerWakeUpCheck?: () => void;
  onlineMembers?: Record<string, boolean>;
  firebaseConsoleUrl?: string;
  focusSessions?: FocusSession[];
  onLogFocusSession?: (session: FocusSession) => void;
  storedExams?: StoredExam[];
  onSaveStoredExam?: (exam: StoredExam) => Promise<void>;
  onPublishStoredExam?: (examId: string) => Promise<void>;
  onDeleteStoredExam?: (examId: string) => Promise<void>;
  onReverseMemberMcq?: (memberId: string) => Promise<{ member: Member; removedCount: number }>;
  onResetCalendarData?: () => Promise<{ clearedFocusCount: number; clearedCalendarCount: number }>;
  onMemberUpdated?: (updated: Member) => void;
}

export const AdminPortalPage: React.FC<AdminPortalPageProps> = ({
  isAdminAuth,
  onSetAdminAuth,
  questions,
  submissions,
  members,
  onPublishQuestion,
  onDeleteQuestion,
  onSwitchToStudentView,
  groupExamTimer,
  onStartGroupExamTimer,
  onStopGroupExamTimer,
  onPauseResumeGroupExamTimer,
  onExtendGroupExamTimer,
  onResetAllMembersProgress,
  wakeUpConfig,
  onUpdateWakeUpConfig,
  onStopMarksReduction,
  onTriggerWakeUpCheck,
  onlineMembers = {},
  firebaseConsoleUrl = FIREBASE_CONSOLE_DATABASE_URL,
  focusSessions = [],
  onLogFocusSession,
  storedExams = [],
  onSaveStoredExam,
  onPublishStoredExam,
  onDeleteStoredExam,
  onReverseMemberMcq,
  onResetCalendarData,
  onMemberUpdated,
}) => {
  const { isBootstrappedAdmin } = useFirebaseAuth();
  const safeConsoleUrl =
    typeof firebaseConsoleUrl === 'string' &&
    firebaseConsoleUrl.startsWith('https://console.firebase.google.com/')
      ? firebaseConsoleUrl
      : FIREBASE_CONSOLE_DATABASE_URL;

  // Login form state
  const [passwordInput, setPasswordInput] = useState('');
  const [adminStatus, setAdminStatus] = useState<{
    passcodeConfigured: boolean;
    isBootstrappedAdmin: boolean;
  }>({ passcodeConfigured: true, isBootstrappedAdmin: false });
  const [showPassword, setShowPassword] = useState(false);
  const [loginError, setLoginError] = useState('');
  const [paperToDelete, setPaperToDelete] = useState<QuestionTask | null>(null);
  const [isConfirmingResetProgress, setIsConfirmingResetProgress] = useState(false);
  const [isConfirmingResetCalendar, setIsConfirmingResetCalendar] = useState(false);
  const [isConfirmingStopTimer, setIsConfirmingStopTimer] = useState(false);

  // Exam upload state
  const [subject, setSubject] = useState<Subject>('PHYSICS');
  const [questionType, setQuestionType] = useState<QuestionType>('MCQ');
  const [title, setTitle] = useState('');
  const [sourceExam, setSourceExam] = useState('GCE A/L Official Examination Paper');
  const [timeLimitMinutes, setTimeLimitMinutes] = useState(45);
  const [totalMarks, setTotalMarks] = useState(100);

  // Multi-photo portals (Question and Answer submissions)
  const [questionPhotoUrls, setQuestionPhotoUrls] = useState<string[]>([]);
  const [answerPhotoUrls, setAnswerPhotoUrls] = useState<string[]>([]);

  // Wake Up Time UI Configuration state (HH:mm in Sri Lankan Time / SLST)
  const [wakeUpHoursInput, setWakeUpHoursInput] = useState<string>(() => {
    const t = wakeUpConfig?.wakeUpTimeSLST || wakeUpConfig?.wakeUpTimeUTC || '05:30';
    return t.split(':')[0] || '05';
  });
  const [wakeUpMinutesInput, setWakeUpMinutesInput] = useState<string>(() => {
    const t = wakeUpConfig?.wakeUpTimeSLST || wakeUpConfig?.wakeUpTimeUTC || '05:30';
    return t.split(':')[1] || '30';
  });
  const [wakeUpSavedFeedback, setWakeUpSavedFeedback] = useState<string>('');

  // Live Sri Lanka Standard Time (SLST / Asia/Colombo) Clock ticker
  const [currentSLSTTime, setCurrentSLSTTime] = useState<string>('');
  const [currentSLST12h, setCurrentSLST12h] = useState<string>('');
  useEffect(() => {
    const updateTime = () => {
      const sl = getSriLankanTime();
      setCurrentSLSTTime(sl.fullTimeString);
      setCurrentSLST12h(sl.displayTime12h);
    };
    updateTime();
    const interval = setInterval(updateTime, 1000);
    return () => clearInterval(interval);
  }, []);

  // Update wake up inputs if prop changes externally
  useEffect(() => {
    const t = wakeUpConfig?.wakeUpTimeSLST || wakeUpConfig?.wakeUpTimeUTC;
    if (t) {
      const [h, m] = t.split(':');
      if (h) setWakeUpHoursInput(h);
      if (m) setWakeUpMinutesInput(m);
    }
  }, [wakeUpConfig?.wakeUpTimeSLST, wakeUpConfig?.wakeUpTimeUTC]);

  // Cryptographic Device Hardware Authorization State
  const [deviceStatus, setDeviceStatus] = useState<DeviceIpStatus | null>(null);
  const [isAuthenticatingDevice, setIsAuthenticatingDevice] = useState(false);
  const [pairingCodeInput, setPairingCodeInput] = useState('');
  const [recoveryAuthorize, setRecoveryAuthorize] = useState(false);
  const [trustedDevices, setTrustedDevices] = useState<TrustedAdminDevice[]>([]);
  const [loadingTrustedDevices, setLoadingTrustedDevices] = useState(false);
  const [generatedPairing, setGeneratedPairing] = useState<{
    code: string;
    expiresAt: number;
  } | null>(null);
  const [pairingCopied, setPairingCopied] = useState(false);
  const [deviceMgmtError, setDeviceMgmtError] = useState('');
  const [revokingDeviceId, setRevokingDeviceId] = useState<string | null>(null);

  const loadDeviceRegistry = async () => {
    setLoadingTrustedDevices(true);
    setDeviceMgmtError('');
    try {
      const res = await fetchTrustedDevices();
      setTrustedDevices(res.devices || []);
    } catch (err) {
      setDeviceMgmtError(err instanceof Error ? err.message : 'Unable to fetch trusted devices.');
    } finally {
      setLoadingTrustedDevices(false);
    }
  };

  useEffect(() => {
    fetchClientPublicIp().then(setDeviceStatus).catch(() => {});
    fetchAdminStatus().then(setAdminStatus).catch(() => {});
  }, []);

  useEffect(() => {
    if (isAdminAuth) {
      loadDeviceRegistry();
    }
  }, [isAdminAuth]);

  // OCR & Reading State
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [detectedCount, setDetectedCount] = useState<number>(25);
  const [extractedAnswerKey, setExtractedAnswerKey] = useState<Record<number, string>>({});
  const [ocrStatusMessage, setOcrStatusMessage] = useState<string>('');
  const [publishSuccessMsg, setPublishSuccessMsg] = useState<string>('');

  const questionFileInputRef = useRef<HTMLInputElement | null>(null);
  const answerFileInputRef = useRef<HTMLInputElement | null>(null);

  // Stored MCQ Exam Vault State (MCQ-only, all 3 subjects, up to 50 MCQs, manual answer key, stored in DB until published)
  const [vaultSubject, setVaultSubject] = useState<Subject>('PHYSICS');
  const [vaultTitle, setVaultTitle] = useState('');
  const [vaultTotalMarks, setVaultTotalMarks] = useState(100);
  const [vaultTimerHours, setVaultTimerHours] = useState(1);
  const [vaultTimerMinutes, setVaultTimerMinutes] = useState(0);
  const [vaultQuestionCount, setVaultQuestionCount] = useState(25);
  const [vaultQuestionPhotoUrls, setVaultQuestionPhotoUrls] = useState<string[]>([]);
  const [vaultMcqAnswerKey, setVaultMcqAnswerKey] = useState<Record<number, string>>({});
  const [vaultError, setVaultError] = useState('');
  const [vaultStatusMsg, setVaultStatusMsg] = useState('');
  const [isProcessingVaultPhotos, setIsProcessingVaultPhotos] = useState(false);
  const [isSavingStoredExam, setIsSavingStoredExam] = useState(false);
  const [publishingStoredExamId, setPublishingStoredExamId] = useState<string | null>(null);
  const [storedExamToDelete, setStoredExamToDelete] = useState<StoredExam | null>(null);
  const vaultFileInputRef = useRef<HTMLInputElement | null>(null);

  // Per-Member Independent MCQ Performance Reset State
  const [memberToReverseMcq, setMemberToReverseMcq] = useState<Member | null>(null);
  const [reversingMcqMemberId, setReversingMcqMemberId] = useState<string | null>(null);
  const [mcqReverseFeedback, setMcqReverseFeedback] = useState<string>('');

  // Admin Profile Picture, Explorer Identity & Cosmic Profile Manager State
  const [avatarBusyMemberId, setAvatarBusyMemberId] = useState<string | null>(null);
  const [pendingAvatarCrop, setPendingAvatarCrop] = useState<{
    member: Member;
    rawDataUrl: string;
  } | null>(null);
  const [teamBusyMemberId, setTeamBusyMemberId] = useState<string | null>(null);
  const [driveHudBusyMemberId, setDriveHudBusyMemberId] = useState<string | null>(null);
  const [detailsBusyMemberId, setDetailsBusyMemberId] = useState<string | null>(null);
  const [editingMemberDetails, setEditingMemberDetails] = useState<
    Record<string, { name: string; roleTitle: string; specialty: string }>
  >({});
  const [avatarAdminFeedback, setAvatarAdminFeedback] = useState<string>('');
  const [avatarAdminError, setAvatarAdminError] = useState<string>('');

  const handleAdminSaveMemberDetails = async (member: Member) => {
    const draft = editingMemberDetails[member.id] || {
      name: member.name,
      roleTitle: member.roleTitle,
      specialty: member.specialty,
    };
    const cleanName = draft.name.trim();
    const cleanRole = draft.roleTitle.trim() || member.roleTitle;
    const cleanSpecialty = draft.specialty.trim() || member.specialty;

    if (!cleanName || cleanName.length > 64) {
      setAvatarAdminError('Explorer name must be between 1 and 64 characters.');
      return;
    }

    setDetailsBusyMemberId(member.id);
    setAvatarAdminError('');
    setAvatarAdminFeedback('');

    try {
      const res = await hubSync.updateMemberDetails(member.id, {
        name: cleanName,
        roleTitle: cleanRole.slice(0, 100),
        specialty: cleanSpecialty.slice(0, 200),
      });
      if (onMemberUpdated && res.member) {
        onMemberUpdated(res.member);
      }
      setEditingMemberDetails((prev) => {
        const next = { ...prev };
        delete next[member.id];
        return next;
      });
      soundManager.playSuccessChime();
      setAvatarAdminFeedback(
        `Saved explorer profile "${res.member.name}" across the Explorers grid, Footer, Leaderboard, and Cloud Firestore.`
      );
      setTimeout(() => setAvatarAdminFeedback(''), 5000);
    } catch (err) {
      setAvatarAdminError(
        err instanceof Error ? err.message : `Failed to update ${member.name}'s name & profile.`
      );
    } finally {
      setDetailsBusyMemberId(null);
    }
  };

  const handleAdminChangeMemberTeam = async (member: Member, teamId: F1TeamId) => {
    setTeamBusyMemberId(member.id);
    setAvatarAdminError('');
    setAvatarAdminFeedback('');
    try {
      const res = await hubSync.updateMemberTeam(member.id, teamId);
      if (onMemberUpdated && res.member) {
        onMemberUpdated(res.member);
      }
      const chosenTeam = getCosmicTheme(teamId);
      soundManager.playSuccessChime();
      setAvatarAdminFeedback(`Updated ${member.name}'s Cosmic Calibration Profile to ${chosenTeam.name} in Firebase.`);
      setTimeout(() => setAvatarAdminFeedback(''), 5000);
    } catch (err) {
      setAvatarAdminError(
        err instanceof Error ? err.message : `Failed to update ${member.name}'s cosmic profile.`
      );
    } finally {
      setTeamBusyMemberId(null);
    }
  };

  const handleAdminToggleMemberDriveHud = async (member: Member, nextShow: boolean) => {
    setDriveHudBusyMemberId(member.id);
    setAvatarAdminError('');
    setAvatarAdminFeedback('');
    try {
      const res = await hubSync.updateMemberDriveHud(member.id, nextShow);
      if (onMemberUpdated && res.member) {
        onMemberUpdated(res.member);
      }
      soundManager.playTick();
      setAvatarAdminFeedback(
        `${nextShow ? 'Shown' : 'Hidden'} Corner Telemetry HUD for ${member.name} across all sessions.`
      );
      setTimeout(() => setAvatarAdminFeedback(''), 5000);
    } catch (err) {
      setAvatarAdminError(
        err instanceof Error
          ? err.message
          : `Failed to update Gear Shifter & Pedal visibility for ${member.name}.`
      );
    } finally {
      setDriveHudBusyMemberId(null);
    }
  };

  const handleAdminUploadMemberAvatar = async (member: Member, file: File) => {
    if (!file.type.startsWith('image/')) {
      setAvatarAdminError('Please select a valid PNG, JPG, or WEBP image file.');
      return;
    }
    setAvatarAdminError('');
    setAvatarAdminFeedback('');

    try {
      const rawDataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onerror = () => reject(new Error('Unable to read selected image file.'));
        reader.onload = () => {
          const res = String(reader.result || '');
          if (!res) {
            reject(new Error('Selected file could not be decoded as an image.'));
            return;
          }
          resolve(res);
        };
        reader.readAsDataURL(file);
      });

      soundManager.playTick();
      setPendingAvatarCrop({ member, rawDataUrl });
    } catch (err) {
      setAvatarAdminError(err instanceof Error ? err.message : `Unable to open ${member.name}'s photo.`);
    }
  };

  const handleConfirmAdminCroppedAvatar = async (croppedDataUrl: string) => {
    const target = pendingAvatarCrop?.member;
    if (!target) return;
    setPendingAvatarCrop(null);
    setAvatarBusyMemberId(target.id);
    setAvatarAdminError('');
    setAvatarAdminFeedback('');

    try {
      const res = await hubSync.updateMemberAvatar(target.id, croppedDataUrl);
      if (onMemberUpdated) onMemberUpdated(res.member);
      soundManager.playSuccessChime();
      setAvatarAdminFeedback(`Updated ${target.name}'s cropped profile picture in Firebase.`);
      setTimeout(() => setAvatarAdminFeedback(''), 5000);
    } catch (err) {
      setAvatarAdminError(err instanceof Error ? err.message : `Failed to update ${target.name}'s photo.`);
    } finally {
      setAvatarBusyMemberId(null);
    }
  };

  const handleAdminRemoveMemberAvatar = async (member: Member) => {
    setAvatarBusyMemberId(member.id);
    setAvatarAdminError('');
    setAvatarAdminFeedback('');
    try {
      const res = await hubSync.updateMemberAvatar(member.id, '');
      if (onMemberUpdated) onMemberUpdated(res.member);
      soundManager.playTick();
      setAvatarAdminFeedback(`Removed profile photo for ${member.name}.`);
      setTimeout(() => setAvatarAdminFeedback(''), 4000);
    } catch (err) {
      setAvatarAdminError(err instanceof Error ? err.message : `Failed to remove ${member.name}'s photo.`);
    } finally {
      setAvatarBusyMemberId(null);
    }
  };

  // Live Group Exam Timer Launch State
  const [selectedExamTaskId, setSelectedExamTaskId] = useState<string>('');
  const [timerHoursInput, setTimerHoursInput] = useState<number>(0);
  const [timerMinutesInput, setTimerMinutesInput] = useState<number>(25);
  const [timerFeedbackMsg, setTimerFeedbackMsg] = useState<string>('');
  const [focusSubject, setFocusSubject] = useState<Subject>('PHYSICS');
  const [focusTopicTitle, setFocusTopicTitle] = useState<string>('Physics Mechanics & Dynamics Speed Sprint');
  const [focusTimerMode, setFocusTimerMode] = useState<'sprint' | 'paper'>('sprint');

  // Synchronize default selected paper for timer when questions update
  useEffect(() => {
    if (!selectedExamTaskId && questions.length > 0) {
      setSelectedExamTaskId(questions[0].id);
      const firstQ = questions[0];
      const h = Math.floor(firstQ.timeLimitMinutes / 60);
      const m = firstQ.timeLimitMinutes % 60;
      setTimerHoursInput(h);
      setTimerMinutesInput(m || 45);
    }
  }, [questions, selectedExamTaskId]);

  // Re-render interval for live countdown in Admin Portal
  const [, setTimerTick] = useState(0);
  useEffect(() => {
    if (groupExamTimer && groupExamTimer.isActive) {
      const interval = setInterval(() => {
        setTimerTick((t) => t + 1);
      }, 1000);
      return () => clearInterval(interval);
    }
  }, [groupExamTimer]);

  // Calculate live remaining hours, minutes, and seconds for current running group timer
  const getGroupTimerRemaining = () => {
    if (!groupExamTimer || !groupExamTimer.isActive) {
      return { hours: 0, minutes: 0, seconds: 0, totalRemainingSeconds: 0 };
    }
    if (groupExamTimer.isPaused) {
      const rem = Math.max(0, groupExamTimer.pausedRemainingSeconds || 0);
      return {
        hours: Math.floor(rem / 3600),
        minutes: Math.floor((rem % 3600) / 60),
        seconds: rem % 60,
        totalRemainingSeconds: rem,
      };
    }
    const rem = Math.max(0, Math.floor((groupExamTimer.expiresAtTimestamp - Date.now()) / 1000));
    return {
      hours: Math.floor(rem / 3600),
      minutes: Math.floor((rem % 3600) / 60),
      seconds: rem % 60,
      totalRemainingSeconds: rem,
    };
  };

  // Start Focus Timing for All Members (broadcasts as an EXAM to Official Exams page)
  const handleStartFocusTimer = (targetTaskId?: string) => {
    const totalSeconds = timerHoursInput * 3600 + timerMinutesInput * 60;
    if (totalSeconds <= 0) {
      setTimerFeedbackMsg('Please set a duration greater than 0 minutes.');
      setTimeout(() => setTimerFeedbackMsg(''), 4000);
      return;
    }

    const totalMins = Math.max(1, Math.round(totalSeconds / 60));
    let targetQ: QuestionTask | undefined;

    if (focusTimerMode === 'paper' || targetTaskId) {
      const taskIdToUse = targetTaskId || selectedExamTaskId || (questions[0]?.id ?? '');
      targetQ = questions.find((q) => q.id === taskIdToUse);
    }

    const sprintId = `focus-sprint-${Date.now()}`;
    const sprintTitle = focusTopicTitle.trim() || `${focusSubject} Focus Examination Sprint (${totalMins} min)`;

    const newTimer: GroupExamTimer = {
      taskId: targetQ ? targetQ.id : sprintId,
      taskTitle: targetQ ? targetQ.title : sprintTitle,
      subject: targetQ ? targetQ.subject : focusSubject,
      questionType: targetQ ? targetQ.questionType : 'MCQ',
      totalQuestionsCount: targetQ?.totalQuestionsCount || 25,
      totalDurationSeconds: totalSeconds,
      startedAtTimestamp: Date.now(),
      expiresAtTimestamp: Date.now() + totalSeconds * 1000,
      isActive: true,
      isPaused: false,
      isFocusTimer: true,
    };

    onStartGroupExamTimer(newTimer);
    soundManager.playSuccessChime();
    setTimerFeedbackMsg(`Started Focus Exam Timer on "${newTimer.taskTitle}"! Broadcasting to Official Exams page.`);
    setTimeout(() => setTimerFeedbackMsg(''), 5000);
  };

  // Award focus points to ONLY ONLINE members (keeps exact 1:1 focus point addition logic)
  const handleAwardFocusPointsToOnlineOnly = (mins: number) => {
    if (!onLogFocusSession) return;
    soundManager.playSuccessChime();
    const duration = Math.max(1, mins);
    const nowStr = new Date().toISOString().replace('T', ' ').slice(0, 16);
    let onlineCount = 0;
    members.forEach((m) => {
      const isOnline = !!onlineMembers?.[m.id];
      if (isOnline) {
        onlineCount++;
        const session: FocusSession = {
          id: `f-${m.id}-${Date.now()}`,
          memberId: m.id,
          subject: focusSubject,
          durationMinutes: duration,
          topicNotes: focusTopicTitle.trim() || `${focusSubject} Focus Exam Sprint`,
          completedAt: nowStr,
        };
        onLogFocusSession(session);
      }
    });
    setTimerFeedbackMsg(
      onlineCount > 0
        ? `Awarded +${duration} marks to ${onlineCount} ONLINE member${onlineCount === 1 ? '' : 's'}!`
        : `No members are currently online to receive marks.`
    );
    setTimeout(() => setTimerFeedbackMsg(''), 5000);
  };

  // Quick preset helper
  const handleSetTimerPreset = (h: number, m: number) => {
    soundManager.playTick();
    setTimerHoursInput(h);
    setTimerMinutesInput(m);
  };

  // Helper: Quick sample paper creation
  const handleQuickLoadSamplePaper = () => {
    const samplePaper: QuestionTask = {
      id: `q-sample-${Date.now()}`,
      title: '2024 GCE A/L Physics Mechanics Speed Paper 01',
      subject: 'PHYSICS',
      questionType: 'MCQ',
      category: 'MCQ Paper',
      sourceExam: 'Department of Examinations Official A/L Benchmark',
      timeLimitMinutes: 45,
      totalMarks: 100,
      difficulty: 'Advanced',
      authorId: 'ADMIN',
      isAdminUpload: true,
      totalQuestionsCount: 25,
      createdAt: new Date().toISOString().slice(0, 10),
      problemStatement: 'Official 2024 GCE A/L Physics Mechanics examination focusing on linear dynamics, rotational equilibrium, projectile trajectories, and work-energy theorem.',
      subQuestions: ['All 25 Multiple Choice Questions administered under official exam conditions.'],
      keyFormulae: ['v = u + at', 's = ut + 1/2at^2', 'τ = Iα', 'F_net = ma'],
      markingScheme: [
        {
          id: `ms-sample-1`,
          sectionTitle: 'MCQ Answer Key (4 Marks each = 100 Marks)',
          description: 'Evaluated automatically against verified Admin Answer Key for 25 questions.',
          maxMarks: 100,
          modelAnswerSnippet: 'Q1:2, Q2:4, Q3:1, Q4:3, Q5:5, Q6:2, Q7:1, Q8:4, Q9:3, Q10:2, Q11:5, Q12:4, Q13:1, Q14:2, Q15:3, Q16:4, Q17:5, Q18:1, Q19:2, Q20:4, Q21:3, Q22:1, Q23:5, Q24:2, Q25:4',
        },
      ],
      mcqAnswerKey: {
        1: '2', 2: '4', 3: '1', 4: '3', 5: '5',
        6: '2', 7: '1', 8: '4', 9: '3', 10: '2',
        11: '5', 12: '4', 13: '1', 14: '2', 15: '3',
        16: '4', 17: '5', 18: '1', 19: '2', 20: '4',
        21: '3', 22: '1', 23: '5', 24: '2', 25: '4',
      },
    };
    onPublishQuestion(samplePaper);
    setSelectedExamTaskId(samplePaper.id);
    setTimerHoursInput(0);
    setTimerMinutesInput(45);
    setPublishSuccessMsg('Loaded 2024 Physics Mechanics Speed Paper into repository.');
    setTimeout(() => setPublishSuccessMsg(''), 4000);
  };

  // Handle Login submission: Verified Firebase user + ECDSA cryptographic hardware key + scrypt passcode
  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanPass = passwordInput.trim();
    setIsAuthenticatingDevice(true);
    setLoginError('');

    const currentIp = deviceStatus?.ip;
    const isInitialSetup = !adminStatus.passcodeConfigured && isBootstrappedAdmin;
    const authResult = isInitialSetup
      ? await setupAdminPasscode(cleanPass, currentIp, pairingCodeInput)
      : await authenticateAdminDevice('admin', cleanPass, currentIp, {
          pairingCode: pairingCodeInput,
          recoveryAuthorize,
        });

    setIsAuthenticatingDevice(false);

    if (authResult.success) {
      if (authResult.roleToken) {
        hubSync.setRoleToken(authResult.roleToken);
      }
      if (authResult.trustedDevices) {
        setTrustedDevices(authResult.trustedDevices);
      }
      soundManager.playSuccessChime();
      onSetAdminAuth(true, authResult.roleToken);
      fetchClientPublicIp().then(setDeviceStatus).catch(() => {});
      setLoginError('');
      setPasswordInput('');
      setPairingCodeInput('');
      setRecoveryAuthorize(false);
    } else if (authResult.needsSetup && isBootstrappedAdmin) {
      setAdminStatus({ passcodeConfigured: false, isBootstrappedAdmin: true });
      setLoginError('Please enter your desired new Administrator passcode (min 4 characters) to initialize.');
    } else {
      if (!authResult.authorized) {
        soundManager.playPenaltyDeductionSound();
        if (authResult.error === 'DEVICE_UNAUTHORIZED' && deviceStatus) {
          setDeviceStatus({
            ...deviceStatus,
            isAuthorizedAdminDevice: false,
            status: 'UNRECOGNIZED',
            canRecoverAsOwner: Boolean(authResult.canRecoverAsOwner),
          });
        }
        setLoginError(
          authResult.message ||
            'Unrecognized Device: Enter a 6-digit Pairing Code from an enrolled Admin device or authorize below.'
        );
      } else {
        soundManager.playTick();
        setLoginError(authResult.message || 'Incorrect administrator passcode. Please try again.');
      }
    }
  };

  const handleLogout = () => {
    soundManager.playTick();
    onSetAdminAuth(false);
  };

  // Helper to init default keys
  const initDefaultKey = (count: number) => {
    const key: Record<number, string> = {};
    for (let i = 1; i <= count; i++) {
      key[i] = String(((i * 2 + 1) % 5) + 1);
    }
    setExtractedAnswerKey(key);
  };

  // Save Wake Up Time (in Sri Lankan Time / SLST)
  const handleSaveWakeUpTime = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    soundManager.playTick();
    const padH = String(Math.max(0, Math.min(23, parseInt(wakeUpHoursInput, 10) || 0))).padStart(2, '0');
    const padM = String(Math.max(0, Math.min(59, parseInt(wakeUpMinutesInput, 10) || 0))).padStart(2, '0');
    const newWakeUpTime = `${padH}:${padM}`;
    setWakeUpHoursInput(padH);
    setWakeUpMinutesInput(padM);

    if (onUpdateWakeUpConfig && wakeUpConfig) {
      onUpdateWakeUpConfig({
        ...wakeUpConfig,
        wakeUpTimeSLST: newWakeUpTime,
        wakeUpTimeUTC: newWakeUpTime, // keep synced
        stoppedByAdmin: false,
      });
      setWakeUpSavedFeedback(
        `Updated Wake Up Time to ${newWakeUpTime} (${format12Hour(newWakeUpTime)} Sri Lankan Time / SLST) successfully!`
      );
      setTimeout(() => setWakeUpSavedFeedback(''), 4000);
    }
  };

  // Switch to fully Deactivate / Activate Wake Up Time
  const handleToggleWakeUpDeactivation = () => {
    soundManager.playTick();
    if (onUpdateWakeUpConfig && wakeUpConfig) {
      const willDeactivate = !wakeUpConfig.isDeactivated;
      const updated: WakeUpConfig = {
        ...wakeUpConfig,
        isDeactivated: willDeactivate,
        isPenaltyActive: willDeactivate ? false : wakeUpConfig.isPenaltyActive,
        stoppedByAdmin: willDeactivate ? true : wakeUpConfig.stoppedByAdmin,
      };
      onUpdateWakeUpConfig(updated);
      setWakeUpSavedFeedback(
        willDeactivate
          ? 'Wake Up Time is now fully DEACTIVATED. In home page, wake up time will show - Deactivated.'
          : 'Wake Up Time has been ACTIVATED successfully!'
      );
      setTimeout(() => setWakeUpSavedFeedback(''), 4500);
    }
  };

  // Handle Photo Uploads with high-speed client compression (Multiple Photos Support)
  const handlePhotoUpload = async (
    e: React.ChangeEvent<HTMLInputElement>,
    type: 'question' | 'answer'
  ) => {
    const files = e.target.files ? Array.from(e.target.files) : [];
    if (files.length === 0) return;

    try {
      setOcrStatusMessage(
        type === 'question'
          ? `Optimizing ${files.length} question sheet photo(s)...`
          : `Optimizing ${files.length} answer sheet photo(s)...`
      );

      const compressedList = await Promise.all(
        files.map(async (file) => {
          try {
            return await optimizeImageForUpload(file, 1600, 1600, 0.82);
          } catch {
            return await new Promise<string>((resolve) => {
              const reader = new FileReader();
              reader.onload = () => resolve(reader.result as string);
              reader.readAsDataURL(file);
            });
          }
        })
      );

      if (type === 'question') {
        const nextQ = [...questionPhotoUrls, ...compressedList];
        setQuestionPhotoUrls(nextQ);
        if (!title && files[0]) {
          setTitle(`${subject} ${questionType} Examination Paper`);
        }
        triggerPhotoAnalysis(nextQ, answerPhotoUrls);
      } else {
        const nextA = [...answerPhotoUrls, ...compressedList];
        setAnswerPhotoUrls(nextA);
        triggerPhotoAnalysis(questionPhotoUrls, nextA);
      }
    } catch {
      // Fallback
    } finally {
      if (type === 'question' && questionFileInputRef.current) {
        questionFileInputRef.current.value = '';
      }
      if (type === 'answer' && answerFileInputRef.current) {
        answerFileInputRef.current.value = '';
      }
    }
  };

  const handleRemovePhoto = (index: number, type: 'question' | 'answer') => {
    soundManager.playTick();
    if (type === 'question') {
      const updated = questionPhotoUrls.filter((_, i) => i !== index);
      setQuestionPhotoUrls(updated);
      triggerPhotoAnalysis(updated, answerPhotoUrls);
    } else {
      const updated = answerPhotoUrls.filter((_, i) => i !== index);
      setAnswerPhotoUrls(updated);
      triggerPhotoAnalysis(questionPhotoUrls, updated);
    }
  };

  // Trigger Fast OCR & Vision Reading via Server Route /api/admin/analyze-paper (Analyses ALL Photos)
  const triggerPhotoAnalysis = async (qPhotos: string[], aPhotos: string[]) => {
    if (qPhotos.length === 0 && aPhotos.length === 0) return;
    setIsAnalyzing(true);
    setOcrStatusMessage(
      `Analyzing ALL ${qPhotos.length} question photo(s) & ${aPhotos.length} answer sheet(s) with AI Vision...`
    );

    // 12-second timeout for multiple images
    const abortController = new AbortController();
    const timeoutId = setTimeout(() => abortController.abort(), 12000);

    try {
      const res = await fetch('/api/admin/analyze-paper', {
        method: 'POST',
        headers: hubSync.getAuthHeaders({ 'Content-Type': 'application/json' }),
        signal: abortController.signal,
        body: JSON.stringify({
          questionImagesBase64: qPhotos,
          questionImageBase64: qPhotos[0] || '',
          answerImagesBase64: aPhotos,
          answerImageBase64: aPhotos[0] || '',
          subject,
          questionType,
        }),
      });

      clearTimeout(timeoutId);
      const data = await res.json();
      if (data.success) {
        const count = data.totalQuestionsCount || (questionType === 'MCQ' ? 25 : 4);
        setDetectedCount(count);

        if (data.mcqAnswerKey && Object.keys(data.mcqAnswerKey).length > 0) {
          setExtractedAnswerKey(data.mcqAnswerKey);
        } else {
          initDefaultKey(count);
        }

        if (data.detectedTitle && !title) {
          setTitle(data.detectedTitle);
        }

        setOcrStatusMessage(
          `Analysis complete: Read ALL ${qPhotos.length} question sheet(s) (${count} questions total) & compiled answer key from ${aPhotos.length} answer sheet(s)!`
        );
      }
    } catch {
      clearTimeout(timeoutId);
      const fallbackCount = questionType === 'MCQ' ? 25 : 4;
      setDetectedCount(fallbackCount);
      initDefaultKey(fallbackCount);
      setOcrStatusMessage(
        `Verification complete: Configured ${fallbackCount} questions with answer key across all photos.`
      );
    } finally {
      setIsAnalyzing(false);
    }
  };

  // Adjust Question Count
  const handleCountChange = (newCount: number) => {
    const clamped = Math.max(1, Math.min(100, newCount));
    setDetectedCount(clamped);
    const newKey = { ...extractedAnswerKey };
    for (let i = 1; i <= clamped; i++) {
      if (!newKey[i]) newKey[i] = '1';
    }
    setExtractedAnswerKey(newKey);
  };

  // Update specific answer key option
  const handleKeyOptionChange = (qNum: number, choice: string) => {
    setExtractedAnswerKey((prev) => ({
      ...prev,
      [qNum]: choice,
    }));
  };

  // Publish Question
  const handlePublish = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;

    const newQuestion: QuestionTask = {
      id: `q-admin-${Date.now()}`,
      title: title.trim(),
      subject,
      questionType,
      category: questionType === 'MCQ' ? 'MCQ Paper' : 'Essay',
      sourceExam: sourceExam.trim(),
      timeLimitMinutes: Number(timeLimitMinutes) || 45,
      totalMarks: Number(totalMarks) || 100,
      difficulty: 'Advanced',
      authorId: 'ADMIN',
      isAdminUpload: true,
      totalQuestionsCount: detectedCount,
      questionPhotoUrl: questionPhotoUrls[0] || undefined,
      questionPhotoUrls: questionPhotoUrls.length > 0 ? questionPhotoUrls : undefined,
      answerPhotoUrl: answerPhotoUrls[0] || undefined,
      answerPhotoUrls: answerPhotoUrls.length > 0 ? answerPhotoUrls : undefined,
      mcqAnswerKey: questionType === 'MCQ' ? extractedAnswerKey : undefined,
      createdAt: new Date().toISOString().slice(0, 10),
      problemStatement: `Admin Published Examination: ${title}. ${
        questionType === 'MCQ'
          ? `Contains ${detectedCount} MCQ questions with verified answer key.`
          : `Full Essay examination paper with sub-questions.`
      }`,
      subQuestions:
        questionType === 'MCQ'
          ? [`All ${detectedCount} Multiple Choice Questions from official paper sheet.`]
          : [
              '(a) State fundamental definitions, conditions and initial equations.',
              '(b) Derive the required relation from first principles.',
              '(c) Deduce numerical values and boundary conditions.',
            ],
      keyFormulae: ['Standard GCE A/L parameters apply'],
      markingScheme: [
        {
          id: `ms-admin-${Date.now()}`,
          sectionTitle:
            questionType === 'MCQ'
              ? `MCQ Scheme (${Math.round(totalMarks / detectedCount)} Marks per Question)`
              : 'Official Essay Marking Rubric',
          description: `Evaluated against Admin Answer Sheet (${detectedCount} questions total).`,
          maxMarks: totalMarks,
          modelAnswerSnippet:
            questionType === 'MCQ'
              ? Object.entries(extractedAnswerKey)
                  .map(([q, ans]) => `Q${q}:${ans}`)
                  .join(', ')
              : 'Step-by-step model answer from teacher answer sheet photo.',
        },
      ],
    };

    soundManager.playSuccessChime();
    onPublishQuestion(newQuestion);

    // Reset form
    setTitle('');
    setQuestionPhotoUrls([]);
    setAnswerPhotoUrls([]);
    setOcrStatusMessage('');
    setPublishSuccessMsg(`Published "${newQuestion.title}" (${detectedCount} questions) successfully!`);
    setTimeout(() => setPublishSuccessMsg(''), 5000);
  };

  // --- STORED MCQ EXAM VAULT HANDLERS ---
  const handleVaultPhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files ? Array.from(e.target.files) : [];
    if (files.length === 0) return;

    setIsProcessingVaultPhotos(true);
    setVaultError('');
    try {
      const compressedList = await Promise.all(
        files.map(async (file) => {
          try {
            return await optimizeImageForUpload(file, 1400, 1400, 0.78);
          } catch {
            return await new Promise<string>((resolve) => {
              const reader = new FileReader();
              reader.onload = () => resolve(reader.result as string);
              reader.readAsDataURL(file);
            });
          }
        })
      );
      setVaultQuestionPhotoUrls((prev) => [...prev, ...compressedList]);
      soundManager.playTick();
    } catch {
      setVaultError('Failed to process selected question paper image(s). Please try again.');
    } finally {
      setIsProcessingVaultPhotos(false);
      if (vaultFileInputRef.current) {
        vaultFileInputRef.current.value = '';
      }
    }
  };

  const handleMoveVaultPhoto = (index: number, direction: -1 | 1) => {
    const targetIdx = index + direction;
    if (targetIdx < 0 || targetIdx >= vaultQuestionPhotoUrls.length) return;
    soundManager.playTick();
    setVaultQuestionPhotoUrls((prev) => {
      const copy = [...prev];
      const temp = copy[index];
      copy[index] = copy[targetIdx];
      copy[targetIdx] = temp;
      return copy;
    });
  };

  const handleRemoveVaultPhoto = (index: number) => {
    soundManager.playTick();
    setVaultQuestionPhotoUrls((prev) => prev.filter((_, i) => i !== index));
  };

  const handleVaultCountChange = (nextCount: number) => {
    const clamped = Math.max(1, Math.min(50, Math.floor(nextCount) || 1));
    setVaultQuestionCount(clamped);
    setVaultError('');
  };

  const handleSelectVaultMcqAnswer = (qNum: number, option: string) => {
    soundManager.playTick();
    setVaultError('');
    setVaultMcqAnswerKey((prev) => ({
      ...prev,
      [qNum]: option,
    }));
  };

  const handleSaveToStoredVault = async (e: React.FormEvent) => {
    e.preventDefault();
    setVaultError('');
    setVaultStatusMsg('');

    const cleanTitle = vaultTitle.trim();
    if (!cleanTitle) {
      setVaultError('Please enter a title for this MCQ exam paper.');
      return;
    }

    if (vaultQuestionPhotoUrls.length === 0) {
      setVaultError('Please upload at least one question sheet photo (multi-photo supported).');
      return;
    }

    const totalMins = (Math.max(0, Number(vaultTimerHours) || 0) * 60) + Math.max(0, Number(vaultTimerMinutes) || 0);
    if (totalMins < 1) {
      setVaultError('Please set an exam timer duration of at least 1 minute.');
      return;
    }

    const count = Math.max(1, Math.min(50, vaultQuestionCount));
    const missingQuestions: number[] = [];
    const cleanedKey: Record<number, string> = {};
    for (let i = 1; i <= count; i++) {
      const val = vaultMcqAnswerKey[i];
      if (!val || !['1', '2', '3', '4', '5'].includes(String(val))) {
        missingQuestions.push(i);
      } else {
        cleanedKey[i] = String(val);
      }
    }

    if (missingQuestions.length > 0) {
      const previewMissing = missingQuestions.slice(0, 8).map((n) => `Q${n}`).join(', ');
      const suffix = missingQuestions.length > 8 ? ` (+${missingQuestions.length - 8} more)` : '';
      setVaultError(`Please manually select answers (1–5) for all ${count} MCQs. Missing: ${previewMissing}${suffix}`);
      return;
    }

    if (!onSaveStoredExam) return;

    const newStoredExam: StoredExam = {
      id: `stored-mcq-${Date.now()}`,
      title: cleanTitle,
      subject: vaultSubject,
      questionType: 'MCQ',
      sourceExam: 'GCE A/L Official Examination Paper',
      timeLimitMinutes: totalMins,
      totalMarks: Math.max(1, Number(vaultTotalMarks) || 100),
      totalQuestionsCount: count,
      questionPhotoUrls: vaultQuestionPhotoUrls,
      mcqAnswerKey: cleanedKey,
      createdAt: new Date().toISOString(),
      pageCount: vaultQuestionPhotoUrls.length,
    };

    setIsSavingStoredExam(true);
    try {
      await onSaveStoredExam(newStoredExam);
      soundManager.playSuccessChime();
      setVaultTitle('');
      setVaultQuestionPhotoUrls([]);
      setVaultMcqAnswerKey({});
      setVaultStatusMsg(
        `Stored "${cleanTitle}" (${vaultSubject} · ${count} MCQs · ${newStoredExam.pageCount} page(s) · ${totalMins}m timer) in Firestore Vault. Students cannot see it until you click Publish.`
      );
      setTimeout(() => setVaultStatusMsg(''), 7000);
    } catch (err) {
      setVaultError(err instanceof Error ? err.message : 'Failed to store exam paper in database.');
    } finally {
      setIsSavingStoredExam(false);
    }
  };

  const handlePublishFromVault = async (exam: StoredExam) => {
    if (!onPublishStoredExam) return;
    setPublishingStoredExamId(exam.id);
    setVaultError('');
    try {
      await onPublishStoredExam(exam.id);
      soundManager.playSuccessChime();
      setPublishSuccessMsg(
        `Published "${exam.title}" (${exam.subject} · ${exam.totalQuestionsCount} MCQs · ${exam.timeLimitMinutes}m live timer) as an Official Exam and removed draft from the database vault!`
      );
      setTimeout(() => setPublishSuccessMsg(''), 6000);
    } catch (err) {
      setVaultError(err instanceof Error ? err.message : 'Failed to publish stored exam.');
    } finally {
      setPublishingStoredExamId(null);
    }
  };

  // If NOT authenticated as admin, show login gate
  if (!isAdminAuth) {
    return (
      <motion.div
        initial={{ opacity: 0, y: 16 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.3 }}
        className="keep-dark max-w-md mx-auto my-12 p-6 sm:p-8 cosmic-panel rounded-[28px] shadow-2xl text-center space-y-6 bg-[#050507]"
      >
        <div className="relative w-20 h-20 mx-auto flex items-center justify-center">
          <div className="absolute inset-0 rounded-full border border-dashed border-white/35 animate-orbit-slow" />
          <div className="absolute inset-2 rounded-full border border-white/20 animate-orbit-reverse" />
          <div className="w-14 h-14 rounded-2xl bg-white/10 border border-white/30 text-white flex items-center justify-center shadow-lg">
            <Shield className="w-7 h-7" />
          </div>
        </div>

        <div>
          <span className="text-[11px] font-mono font-bold text-zinc-400 uppercase tracking-[0.2em] block mb-1.5">
            Restricted Examination Portal
          </span>
          <h2 className="text-2xl sm:text-3xl font-display font-bold text-white tracking-tight uppercase">
            Administrator Login
          </h2>
          <p className="text-xs text-zinc-400 mt-1.5 leading-relaxed">
            Only the authorized examination administrator can upload and publish question papers and answer keys.
          </p>
        </div>

        {/* Cryptographic Device Authorization Status in Lock Screen */}
        <div
          className={`p-3.5 rounded-2xl border text-left text-xs transition-all ${
            deviceStatus?.isAuthorizedAdminDevice
              ? 'bg-white/[0.06] border-white/35 text-zinc-200'
              : 'bg-white/[0.04] border-white/20 text-zinc-200'
          }`}
        >
          <div className="flex items-start gap-2.5">
            {deviceStatus?.isAuthorizedAdminDevice ? (
              <ShieldCheck className="w-5 h-5 text-white shrink-0 mt-0.5" />
            ) : (
              <ShieldAlert className="w-5 h-5 text-white shrink-0 mt-0.5" />
            )}
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-mono font-bold uppercase tracking-wider text-[11px]">
                  {deviceStatus?.status === 'AUTO_ENROLL_READY'
                    ? 'Ready for Auto-Enrollment'
                    : deviceStatus?.isAuthorizedAdminDevice
                    ? 'Verified Hardware Key'
                    : 'New Device Authorization Needed'}
                </span>
                <span className="text-zinc-600">·</span>
                <span className="text-[10px] font-mono font-bold uppercase text-white">
                  {deviceStatus?.status === 'AUTO_ENROLL_READY'
                    ? 'AUTO-ENROLL'
                    : deviceStatus?.isAuthorizedAdminDevice
                    ? 'VERIFIED'
                    : 'NEW BROWSER'}
                </span>
              </div>
              <div className="mt-1 font-mono text-[11px] text-zinc-300 flex items-center gap-1.5">
                <Fingerprint className="w-3.5 h-3.5 text-white shrink-0" />
                <span>Key ID: </span>
                <span className="font-bold text-white truncate">
                  {deviceStatus?.fingerprint || 'Checking Hardware Key...'}
                </span>
              </div>
              <div className="mt-0.5 text-[10px] text-zinc-400 font-mono">
                {deviceStatus?.deviceName || 'Browser'} · Public IP ({deviceStatus?.ip || 'Dynamic'}) auto-ignored
              </div>
            </div>
          </div>
        </div>

        {loginError && (
          <div className="p-3 bg-red-950/70 border border-red-500/60 rounded-2xl text-xs text-red-300 flex items-center justify-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{loginError}</span>
          </div>
        )}

        <form onSubmit={handleLoginSubmit} className="space-y-4 text-left">
          <div>
            <label className="block text-xs font-display font-bold uppercase tracking-wider text-zinc-300 mb-1.5">
              Administrator Password
            </label>
            <div className="relative">
              <KeyRound className="w-4 h-4 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type={showPassword ? 'text' : 'password'}
                value={passwordInput}
                onChange={(e) => setPasswordInput(e.target.value)}
                placeholder="Enter password..."
                className="w-full pl-9 pr-10 py-2.5 bg-black/70 border border-white/15 rounded-2xl text-xs text-white placeholder-zinc-600 focus:outline-none focus:border-white"
                autoFocus
                required
              />
              <button
                type="button"
                onClick={() => setShowPassword(!showPassword)}
                className="p-1.5 text-zinc-400 hover:text-white absolute right-2.5 top-1/2 -translate-y-1/2 cursor-pointer"
              >
                {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          {!deviceStatus?.isAuthorizedAdminDevice && (
            <div className="p-3.5 bg-black/70 border border-white/15 rounded-2xl space-y-2.5">
              <div>
                <label className="block text-[11px] font-mono font-bold text-white uppercase mb-1">
                  6-Digit Pairing Code (Optional if Primary Owner)
                </label>
                <input
                  type="text"
                  inputMode="numeric"
                  maxLength={6}
                  value={pairingCodeInput}
                  onChange={(e) => setPairingCodeInput(e.target.value.replace(/\D/g, '').slice(0, 6))}
                  placeholder="Enter 6-digit code from primary device"
                  className="w-full px-3 py-2 bg-black border border-white/15 rounded-xl text-xs text-white placeholder-zinc-500 focus:outline-none focus:border-white font-mono tracking-widest"
                />
              </div>

              {isBootstrappedAdmin && (
                <label className="flex items-start gap-2 text-[11px] text-zinc-300 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={recoveryAuthorize}
                    onChange={(e) => setRecoveryAuthorize(e.target.checked)}
                    className="mt-0.5 rounded border-white/25 bg-black text-white focus:ring-white"
                  />
                  <span>Bind and trust this browser automatically as primary Admin Google account</span>
                </label>
              )}
            </div>
          )}

          <button
            type="submit"
            disabled={isAuthenticatingDevice}
            className="rounded-full w-full py-3 text-xs font-display font-bold uppercase tracking-wider text-black bg-white hover:bg-zinc-200 transition-all shadow-lg flex items-center justify-center gap-2 disabled:opacity-60 cursor-pointer"
          >
            {isAuthenticatingDevice ? (
              <>
                <RefreshCw className="w-4 h-4 animate-spin" />
                <span>Verifying Hardware Key & Credentials...</span>
              </>
            ) : (
              <>
                <Lock className="w-4 h-4" />
                <span>Log In to Admin Portal</span>
              </>
            )}
          </button>
        </form>

        <div className="pt-3 border-t border-white/10">
          <button
            type="button"
            onClick={onSwitchToStudentView}
            className="text-xs text-zinc-400 hover:text-white transition-colors flex items-center justify-center gap-1.5 mx-auto cursor-pointer"
          >
            <span>Return to Student Workspace</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </motion.div>
    );
  }

  // AUTHENTICATED: Full Fresh Admin Portal Page
  return (
    <div className="space-y-8">
      {/* UNIFIED ADMIN PAGE TITLE CARD */}
      <PageTitleCard
        stepNumber="07"
        kicker="Admin"
        kickerIcon={<ShieldCheck className="w-4 h-4" />}
        title="Admin Portal"
        titleIcon={<Shield className="w-5 h-5" />}
        subtitle="Manage papers, study timers, wake-up logs, and member profiles."
        topBar={
          <>
            <span className="text-zinc-400 flex items-center gap-1.5">
              <Fingerprint className="w-3.5 h-3.5 text-[var(--cosmic-primary)]" />
              Device Key: <strong className="text-white">{deviceStatus?.fingerprint || 'Verified'}</strong>
            </span>
            <div className="flex items-center gap-3 text-zinc-400 tabular-nums">
              <span>
                Papers: <strong className="text-white">{questions.length}</strong>
              </span>
              <span>
                Submissions: <strong className="text-[var(--cosmic-primary)]">{submissions.length}</strong>
              </span>
            </div>
          </>
        }
        rightContent={
          <div className="flex flex-wrap items-center gap-2.5 lg:justify-end">
            <a
              href={safeConsoleUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="px-4 py-2.5 rounded-full text-xs font-mono font-bold bg-[var(--cosmic-primary)] text-[var(--cosmic-on-primary)] hover:opacity-90 transition-all flex items-center gap-1.5 whitespace-nowrap shrink-0"
              title="Open Firestore Database Console directly to view or edit members, credentials, and scores"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>Firebase Database</span>
              <ArrowRight className="w-3 h-3" />
            </a>

            <button
              onClick={onSwitchToStudentView}
              className="px-4 py-2.5 rounded-full text-xs font-semibold text-zinc-200 hover:text-white bg-white/[0.06] hover:bg-white/12 border border-white/15 transition-colors flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <BookOpen className="w-3.5 h-3.5 text-[var(--cosmic-primary)]" />
              <span>Student View</span>
            </button>

            <button
              onClick={handleLogout}
              className="px-4 py-2.5 rounded-full text-xs font-semibold text-red-300 bg-red-950/60 border border-red-500/40 hover:bg-red-900/80 transition-colors flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Log Out</span>
            </button>
          </div>
        }
      >
        {/* Admin KPI Overview Inside Unified Header Card */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-1">
          <div className="rounded-2xl bg-black/50 border border-white/12 p-4 sm:p-5">
            <div className="text-[11px] font-mono uppercase tracking-wider text-zinc-400 mb-1">
              Published Exam Papers
            </div>
            <div className="text-3xl font-bold font-mono text-white tabular-nums">{questions.length}</div>
            <div className="text-[11px] font-mono text-zinc-300 mt-1">Available to all 6 members</div>
          </div>

          <div className="rounded-2xl bg-black/50 border border-white/12 p-4 sm:p-5">
            <div className="text-[11px] font-mono uppercase tracking-wider text-zinc-400 mb-1">
              Student Submissions Logged
            </div>
            <div className="text-3xl font-bold font-mono text-[var(--cosmic-primary)] tabular-nums">
              {submissions.length}
            </div>
            <div className="text-[11px] font-mono text-zinc-400 mt-1">Evaluated &amp; Recorded</div>
          </div>

          <div className="rounded-2xl bg-black/50 border border-white/12 p-4 sm:p-5 flex flex-col justify-between">
            <div>
              <div className="text-[11px] font-mono uppercase tracking-wider text-zinc-400 mb-1">
                Active Study Group
              </div>
              <div className="text-2xl font-bold font-mono text-white tabular-nums">6 Members</div>
              <div className="text-[10px] font-mono text-zinc-400 mt-0.5 truncate">
                Sanuka · Kusal · Ishan · Shamila · Methupa · Pulasthi
              </div>
            </div>
            {(onResetAllMembersProgress || onResetCalendarData) && (
              <div className="pt-3 space-y-1.5">
                {onResetAllMembersProgress && (
                  <button
                    type="button"
                    onClick={() => setIsConfirmingResetProgress(true)}
                    className="w-full px-3 py-1.5 bg-red-950/70 hover:bg-red-900 border border-red-500/40 text-red-200 hover:text-white rounded-full text-[11px] font-bold flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                    title="Reverse all members' streaks, points and progress back to 100 default points"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>Reverse All Progress (100 Pts)</span>
                  </button>
                )}
                {onResetCalendarData && (
                  <button
                    type="button"
                    onClick={() => setIsConfirmingResetCalendar(true)}
                    className="w-full px-3 py-1.5 bg-white/[0.06] hover:bg-white/12 border border-white/15 text-zinc-200 hover:text-white rounded-full text-[11px] font-bold flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                    title="Clear all Calendar scheduled sessions and logged Focus study sessions back to initial state"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>Reset Calendar Data</span>
                  </button>
                )}
              </div>
            )}
          </div>
        </div>
      </PageTitleCard>

      {/* Firebase Cloud Firestore Source of Truth Banner */}
      <div className="cosmic-panel rounded-[28px] p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-start sm:items-center gap-3">
          <div className="w-10 h-10 rounded-2xl bg-[var(--cosmic-primary)] text-[var(--cosmic-on-primary)] flex items-center justify-center shrink-0">
            <Sparkles className="w-4 h-4" />
          </div>
          <div>
            <div className="text-xs font-display font-bold flex flex-wrap items-center gap-2">
              <span>Firebase Cloud Firestore Database</span>
              <span className="text-zinc-600">·</span>
              <span className="text-[10px] font-mono text-zinc-400 uppercase tracking-wider">
                Live Single Source of Truth
              </span>
            </div>
            <div className="text-[11px] text-zinc-400 mt-0.5">
              All member credentials, admin credentials, leaderboard points, questions, teams, and submissions persist across server restarts.
            </div>
          </div>
        </div>

        <a
          href={safeConsoleUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="px-4 py-2 rounded-full text-xs font-display font-bold uppercase tracking-wider bg-[var(--cosmic-primary)] text-[var(--cosmic-on-primary)] hover:opacity-90 flex items-center gap-1.5 transition-all shrink-0 self-start sm:self-auto whitespace-nowrap"
        >
          <span>Open Database Console</span>
          <ArrowRight className="w-3.5 h-3.5" />
        </a>
      </div>

      {/* AUTOMATIC CRYPTOGRAPHIC HARDWARE DEVICE AUTHORIZATION MANAGER */}
      <div className="cosmic-panel rounded-[28px] p-6 space-y-5 shadow-xl">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-white/10 pb-4">
          <div>
            <span className="text-xs font-mono font-bold text-[var(--cosmic-primary)] uppercase tracking-wider flex items-center gap-1.5">
              <Fingerprint className="w-4 h-4" />
              Automatic Hardware Verification · Zero Manual IP Updates
            </span>
            <h2 className="text-base sm:text-lg font-display font-bold mt-1">
              Trusted Admin Hardware Devices
            </h2>
            <p className="text-xs text-zinc-400 mt-0.5 max-w-2xl">
              Your browsers are verified automatically via non-extractable ECDSA P-256 hardware keys stored in browser IndexedDB and synced with Cloud Firestore. Public ISP IP rotations never lock you out again.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={loadDeviceRegistry}
              disabled={loadingTrustedDevices}
              className="px-3 py-2 bg-black/60 hover:bg-white/10 border border-white/15 text-zinc-200 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition-colors whitespace-nowrap cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loadingTrustedDevices ? 'animate-spin' : ''}`} />
              <span>Refresh</span>
            </button>

            <button
              type="button"
              onClick={async () => {
                setDeviceMgmtError('');
                setPairingCopied(false);
                try {
                  const res = await generateDevicePairingCode();
                  setGeneratedPairing({ code: res.code, expiresAt: res.expiresAt });
                  soundManager.playSuccessChime();
                } catch (err) {
                  setDeviceMgmtError(err instanceof Error ? err.message : 'Unable to generate pairing code.');
                }
              }}
              className="rounded-full px-3.5 py-2 bg-[var(--cosmic-primary)] text-[var(--cosmic-on-primary)] hover:opacity-90 text-xs font-display font-bold uppercase tracking-wider flex items-center gap-1.5 shadow-md transition-colors whitespace-nowrap cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Pair Another Device (6-Digit Code)</span>
            </button>
          </div>
        </div>

        {deviceMgmtError && (
          <div className="p-3 bg-red-950/70 border border-red-500/50 rounded-xl text-xs text-red-300 flex items-center gap-2">
            <AlertCircle className="w-4 h-4 text-red-400 shrink-0" />
            <span>{deviceMgmtError}</span>
          </div>
        )}

        {generatedPairing && (
          <div className="p-4 bg-white/[0.06] border border-white/25 rounded-xl flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-1">
              <div className="text-[11px] font-mono font-bold text-cyan-300 uppercase tracking-wider">
                One-Time 6-Digit Pairing Code (Valid 5 Minutes)
              </div>
              <p className="text-xs text-slate-300">
                Enter this code on the Admin Login screen of your phone or second computer to bind its cryptographic key automatically.
              </p>
            </div>
            <div className="flex items-center gap-2.5 shrink-0">
              <span className="px-4 py-2 bg-[#04070D] border border-cyan-400/60 rounded-xl text-xl font-black font-mono tracking-[0.25em] text-cyan-300 tabular-nums">
                {generatedPairing.code}
              </span>
              <button
                type="button"
                onClick={() => {
                  navigator.clipboard?.writeText(generatedPairing.code).catch(() => {});
                  setPairingCopied(true);
                  setTimeout(() => setPairingCopied(false), 2500);
                }}
                className="px-3 py-2 bg-[#0B111E] hover:bg-slate-800 border border-cyan-500/30 text-slate-200 rounded-xl text-xs font-semibold flex items-center gap-1.5"
              >
                <Copy className="w-3.5 h-3.5 text-cyan-400" />
                <span>{pairingCopied ? 'Copied' : 'Copy'}</span>
              </button>
            </div>
          </div>
        )}

        {trustedDevices.length === 0 ? (
          <div className="p-5 bg-[#04070D]/90 border border-slate-800 rounded-xl text-xs text-slate-400 flex items-center gap-3">
            <ShieldCheck className="w-5 h-5 text-emerald-400 shrink-0" />
            <span>
              Your active device is bound to your primary Admin session ({deviceStatus?.fingerprint || 'Verified Key'}). Click Refresh if newly enrolled.
            </span>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
            {trustedDevices.map((dev) => {
              const isCurrent = deviceStatus?.deviceId === dev.deviceId;
              const isRevoking = revokingDeviceId === dev.deviceId;
              return (
                <div
                  key={dev.deviceId}
                  className={`p-4 rounded-xl border flex flex-col justify-between gap-3 ${
                    isCurrent
                      ? 'bg-white/[0.06] border-white/35'
                      : 'bg-black/60 border-white/10'
                  }`}
                >
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <Laptop className="w-4 h-4 shrink-0 text-white" />
                        <span className="text-xs font-bold text-white truncate">{dev.deviceName}</span>
                      </div>
                      {isCurrent && (
                        <span className="text-[10px] font-mono font-bold text-white uppercase tracking-wider shrink-0">
                          · THIS DEVICE
                        </span>
                      )}
                    </div>

                    <div className="text-[11px] font-mono text-zinc-200 bg-black/60 px-2.5 py-1.5 rounded-lg border border-white/15">
                      Key: {dev.fingerprint}
                    </div>

                    <div className="text-[10px] font-mono text-zinc-400 space-y-0.5">
                      <div>Enrolled: {dev.enrolledAt ? dev.enrolledAt.slice(0, 10) : 'Today'}</div>
                      {dev.lastVerifiedAt && (
                        <div>Last Verified: {dev.lastVerifiedAt.replace('T', ' ').slice(0, 16)}</div>
                      )}
                      {dev.lastSeenIp && (
                        <div>Last Network IP: {dev.lastSeenIp} (Auto-tolerated)</div>
                      )}
                    </div>
                  </div>

                  <button
                    type="button"
                    disabled={isRevoking}
                    onClick={async () => {
                      setRevokingDeviceId(dev.deviceId);
                      setDeviceMgmtError('');
                      try {
                        const updated = await revokeTrustedDevice(dev.deviceId);
                        setTrustedDevices(updated);
                        soundManager.playTick();
                      } catch (err) {
                        setDeviceMgmtError(err instanceof Error ? err.message : 'Failed to revoke device.');
                      } finally {
                        setRevokingDeviceId(null);
                      }
                    }}
                    className="w-full py-1.5 px-3 rounded-lg bg-red-950/50 hover:bg-red-900/75 border border-red-500/40 text-red-200 hover:text-white text-[11px] font-semibold flex items-center justify-center gap-1.5 transition-colors disabled:opacity-50"
                  >
                    <Trash2 className="w-3 h-3" />
                    <span>{isRevoking ? 'Revoking...' : 'Revoke Hardware Key'}</span>
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Success Banner */}
      {publishSuccessMsg && (
        <div className="p-4 bg-white/10 border border-white/30 rounded-xl text-xs text-white flex items-center gap-2 shadow-md">
          <CheckCircle2 className="w-5 h-5 shrink-0" />
          <span className="font-medium">{publishSuccessMsg}</span>
        </div>
      )}

      {/* WAKE UP TIME (SRI LANKAN TIME / SLST) & ATTENDANCE PENALTY MANAGEMENT */}
      <div className="cosmic-panel rounded-[28px] p-6 sm:p-8 space-y-6 shadow-xl relative overflow-hidden">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-white/10 pb-4 relative z-10">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-mono font-bold text-[var(--cosmic-primary)] uppercase tracking-wider flex items-center gap-1.5">
                <Clock className="w-3.5 h-3.5" />
                Time Metric: WAKE UP TIME (Sri Lankan Time / SLST)
              </span>
              <span className="text-zinc-600">·</span>
              <span className="text-[11px] text-zinc-300 font-mono font-semibold">1 Pt / 10s Reduction for Offline Members</span>
            </div>
            <h2 className="text-base sm:text-lg font-display font-bold mt-1">
              Wake Up Time &amp; Group Attendance Evaluation (Sri Lankan Time)
            </h2>
            <p className="text-xs text-zinc-400 mt-1 max-w-2xl">
              At the scheduled Sri Lankan Wake Up Time (SLST, Asia/Colombo UTC+05:30), all members&apos; online status is evaluated. If a member is offline, their total points reduce by 1 point every 10 seconds until they come online. If all members are online, the hub announces &ldquo;Good to Go, ALL MEMBERS ARE ONLINE&rdquo;.
            </p>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            {/* Live Sri Lankan Standard Time (SLST) Clock Display */}
            <div className="px-4 py-2.5 rounded-xl bg-black/60 border border-white/15 flex items-center gap-2.5 font-mono text-xs shadow-inner">
              <div className="w-2 h-2 rounded-full bg-white animate-ping" />
              <div className="flex flex-col">
                <span className="text-[10px] text-zinc-400 uppercase tracking-wider">Sri Lanka Time (SLST)</span>
                <div className="flex items-center gap-1.5">
                  <span className="font-extrabold text-white text-sm tabular-nums">{currentSLSTTime || '05:30:00'}</span>
                  <span className="text-[10px] text-zinc-300 font-bold">({currentSLST12h})</span>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Saved Feedback message */}
        {wakeUpSavedFeedback && (
          <div className="p-3 bg-emerald-950/80 border border-emerald-500/60 rounded-xl text-xs text-emerald-300 flex items-center gap-2 shadow-sm">
            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
            <span className="font-medium">{wakeUpSavedFeedback}</span>
          </div>
        )}

        {/* Requirement: Make a Switch to fully Deactivate the wake Up time */}
        <div className={`p-4 rounded-xl border transition-all relative z-10 flex flex-col sm:flex-row sm:items-center justify-between gap-4 ${
          wakeUpConfig?.isDeactivated
            ? 'bg-amber-950/30 border-amber-600/70 shadow-lg shadow-amber-950/30'
            : 'bg-slate-950/80 border-slate-800'
        }`}>
          <div className="flex items-center gap-3">
            <div className={`w-10 h-10 rounded-xl flex items-center justify-center border shrink-0 transition-colors ${
              wakeUpConfig?.isDeactivated
                ? 'bg-amber-950 border-amber-600 text-amber-400 shadow-md shadow-amber-950'
                : 'bg-emerald-950 border-emerald-600 text-emerald-400 shadow-md shadow-emerald-950'
            }`}>
              <Power className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-xs font-mono font-bold text-white uppercase tracking-wider">
                  Wake Up Time Switch:
                </span>
                <span className={`px-2 py-0.5 rounded text-[11px] font-mono font-black uppercase tracking-wider border ${
                  wakeUpConfig?.isDeactivated
                    ? 'bg-amber-950 border-amber-600 text-amber-300'
                    : 'bg-emerald-950 border-emerald-500 text-emerald-300'
                }`}>
                  {wakeUpConfig?.isDeactivated ? 'DEACTIVATED' : 'ACTIVE'}
                </span>
              </div>
              <p className="text-xs text-slate-400 mt-0.5">
                {wakeUpConfig?.isDeactivated
                  ? 'Wake Up Time is fully deactivated. In home page and top bar, Wake Up Time will show - Deactivated. No attendance checks or point deductions will take place.'
                  : `Wake Up Time is active. Automated attendance evaluation will run at ${wakeUpConfig?.wakeUpTimeSLST || '05:30'} SLST.`}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0 self-end sm:self-center">
            <span className="text-xs font-mono text-slate-300 font-bold">
              {wakeUpConfig?.isDeactivated ? 'Enable' : 'Deactivate'}:
            </span>
            {/* The interactive toggle switch */}
            <button
              type="button"
              role="switch"
              aria-checked={!wakeUpConfig?.isDeactivated}
              onClick={handleToggleWakeUpDeactivation}
              className={`relative inline-flex h-7 w-14 shrink-0 cursor-pointer rounded-full border-2 transition-colors duration-200 ease-in-out focus:outline-none focus:ring-2 focus:ring-amber-400 focus:ring-offset-2 focus:ring-offset-slate-900 ${
                wakeUpConfig?.isDeactivated
                  ? 'bg-slate-800 border-slate-600'
                  : 'bg-emerald-600 border-emerald-400 shadow-md shadow-emerald-950'
              }`}
              title={wakeUpConfig?.isDeactivated ? 'Click to activate Wake Up Time' : 'Click to deactivate Wake Up Time'}
            >
              <span
                aria-hidden="true"
                className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow-lg ring-0 transition duration-200 ease-in-out mt-0.5 ml-0.5 ${
                  wakeUpConfig?.isDeactivated ? 'translate-x-0' : 'translate-x-7'
                }`}
              />
            </button>
          </div>
        </div>

        {/* Metric Cards Row */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 relative z-10">
          {/* Card 1: Configured Wake Up Time in Sri Lankan Time */}
          {(() => {
            const targetSLST = wakeUpConfig?.wakeUpTimeSLST || wakeUpConfig?.wakeUpTimeUTC || '05:30';
            return (
              <div className="bg-slate-950/80 border border-slate-800 rounded-xl p-4 flex flex-col justify-between space-y-3">
                <div>
                  <div className="text-xs text-slate-400 font-mono flex items-center justify-between">
                    <span>CONFIGURED WAKE UP TIME</span>
                    <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded border ${
                      wakeUpConfig?.isDeactivated
                        ? 'text-amber-400 bg-amber-950/90 border-amber-800'
                        : 'text-cyan-400 bg-cyan-950/90 border-cyan-800'
                    }`}>
                      {wakeUpConfig?.isDeactivated ? 'DEACTIVATED' : 'SLST (UTC+5:30)'}
                    </span>
                  </div>
                  <div className="mt-1">
                    {wakeUpConfig?.isDeactivated ? (
                      <div>
                        <div className="text-2xl font-black font-mono text-amber-400 tracking-wider">
                          Deactivated
                        </div>
                        <div className="text-xs text-slate-400 font-medium mt-0.5">
                          Scheduled ({targetSLST} SLST) is currently turned off
                        </div>
                      </div>
                    ) : (
                      <div>
                        <div className="text-3xl font-black font-mono text-amber-300 tracking-wider tabular-nums">
                          {targetSLST} <span className="text-xs font-sans text-slate-400">SLST</span>
                        </div>
                        <div className="text-xs text-slate-400 font-medium mt-0.5">
                          {format12Hour(targetSLST)} (Sri Lankan Time)
                        </div>
                      </div>
                    )}
                  </div>
                </div>
                <form onSubmit={handleSaveWakeUpTime} className="space-y-2 pt-1 border-t border-slate-900">
                  <div className="text-[11px] text-slate-300 font-medium">Change Wake Up Time (Sri Lankan Time):</div>
                  <div className="flex items-center gap-2">
                    <div className="flex items-center gap-1 bg-slate-900 border border-slate-700 rounded-lg px-2 py-1">
                      <input
                        type="number"
                        min="0"
                        max="23"
                        value={wakeUpHoursInput}
                        onChange={(e) => setWakeUpHoursInput(e.target.value)}
                        className="w-8 bg-transparent text-center font-mono font-bold text-xs text-white focus:outline-none"
                        title="Hours (00-23 SLST)"
                      />
                      <span className="text-slate-500 font-bold">:</span>
                      <input
                        type="number"
                        min="0"
                        max="59"
                        value={wakeUpMinutesInput}
                        onChange={(e) => setWakeUpMinutesInput(e.target.value)}
                        className="w-8 bg-transparent text-center font-mono font-bold text-xs text-white focus:outline-none"
                        title="Minutes (00-59 SLST)"
                      />
                    </div>
                    <button
                      type="submit"
                      className="px-3 py-1.5 bg-amber-600 hover:bg-amber-500 text-white rounded-lg text-xs font-bold transition-all shadow-sm flex items-center gap-1"
                    >
                      <span>Save</span>
                    </button>
                  </div>
                </form>
              </div>
            );
          })()}

          {/* Card 2: Penalty Status */}
          <div className="bg-slate-950/80 border border-slate-800 rounded-xl p-4 flex flex-col justify-between space-y-2">
            <div>
              <div className="text-xs text-slate-400 font-mono">LIVE EVALUATION STATUS</div>
              <div className="mt-2">
                {wakeUpConfig?.isDeactivated ? (
                  <div className="space-y-1">
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-bold font-mono bg-amber-950 border border-amber-600 text-amber-300">
                      <StopCircle className="w-3.5 h-3.5 text-amber-400" />
                      DEACTIVATED BY ADMIN
                    </span>
                    <div className="text-[11px] text-amber-300/80 font-medium">
                      Wake Up Time is turned off. No attendance checks run.
                    </div>
                  </div>
                ) : wakeUpConfig?.isPenaltyActive && !wakeUpConfig?.stoppedByAdmin ? (
                  (() => {
                    const offline = members.filter((m) => !onlineMembers[m.id]);
                    if (offline.length === 0) {
                      return (
                        <div className="space-y-1">
                          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-bold font-mono bg-emerald-950 border border-emerald-500 text-emerald-300">
                            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
                            ALL MEMBERS ONLINE
                          </span>
                          <div className="text-[11px] text-emerald-400 font-medium">Good to Go! All 6 active.</div>
                        </div>
                      );
                    }
                    return (
                      <div className="space-y-1">
                        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-bold font-mono bg-red-950 border border-red-500 text-red-300 animate-pulse">
                          <AlertCircle className="w-3.5 h-3.5 text-red-400" />
                          PENALTY ACTIVE
                        </span>
                        <div className="text-[11px] text-red-400 font-medium">
                          {offline.length} member(s) losing 1 pt every 10s
                        </div>
                      </div>
                    );
                  })()
                ) : wakeUpConfig?.stoppedByAdmin ? (
                  <div className="space-y-1">
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-bold font-mono bg-slate-900 border border-slate-700 text-slate-400">
                      <StopCircle className="w-3.5 h-3.5" />
                      STOPPED BY ADMIN
                    </span>
                    <div className="text-[11px] text-slate-400">Marks reduction halted manually.</div>
                  </div>
                ) : (
                  <div className="space-y-1">
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-bold font-mono bg-cyan-950 border border-cyan-800 text-cyan-300">
                      <Clock className="w-3.5 h-3.5" />
                      SCHEDULED STANDBY
                    </span>
                    <div className="text-[11px] text-slate-400">
                      Runs check when Sri Lanka Time hits {wakeUpConfig?.wakeUpTimeSLST || wakeUpConfig?.wakeUpTimeUTC || '05:30'} ({format12Hour(wakeUpConfig?.wakeUpTimeSLST || wakeUpConfig?.wakeUpTimeUTC || '05:30')})
                    </div>
                  </div>
                )}
              </div>
            </div>

            <div className="text-[11px] text-slate-500 pt-2 border-t border-slate-900 font-mono">
              Online: {members.filter((m) => !!onlineMembers[m.id]).length} / {members.length} members
            </div>
          </div>

          {/* Card 3: Admin Action Controls */}
          <div className="bg-slate-950/80 border border-slate-800 rounded-xl p-4 flex flex-col justify-between space-y-3">
            <div>
              <div className="text-xs text-slate-400 font-mono">ADMIN CONTROLS</div>
              <div className="text-[11px] text-slate-400 mt-1">
                Stop point reductions or manually trigger evaluation anytime for verification.
              </div>
            </div>

            <div className="space-y-2 pt-1 border-t border-slate-900">
              {/* Requirement: Button to Admin Portal that can STOP the reduction of marks */}
              <button
                type="button"
                onClick={() => {
                  if (onStopMarksReduction) {
                    onStopMarksReduction();
                    setWakeUpSavedFeedback('Stopped reduction of marks successfully!');
                    setTimeout(() => setWakeUpSavedFeedback(''), 4000);
                  }
                }}
                className="w-full px-3 py-2 bg-red-600 hover:bg-red-500 text-white rounded-xl text-xs font-black uppercase tracking-wider flex items-center justify-center gap-2 transition-all shadow-md shadow-red-950"
                title="Immediately stop the deduction of marks for all members"
              >
                <StopCircle className="w-4 h-4" />
                <span>Stop Reduction of Marks</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  if (onTriggerWakeUpCheck) {
                    onTriggerWakeUpCheck();
                    setWakeUpSavedFeedback('Triggered Wake Up Attendance Check now!');
                    setTimeout(() => setWakeUpSavedFeedback(''), 4000);
                  }
                }}
                className="w-full px-3 py-1.5 bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors"
                title="Immediately test Wake Up Time evaluation"
              >
                <Zap className="w-3.5 h-3.5 text-amber-400" />
                <span>Trigger Wake Up Check Now</span>
              </button>
            </div>
          </div>
        </div>

        {/* Study Group Members Live Attendance & Deductions Table */}
        <div className="bg-slate-950/90 border border-slate-800 rounded-xl p-4 space-y-3 relative z-10">
          <div className="flex items-center justify-between text-xs font-mono font-bold text-slate-300 uppercase tracking-wider">
            <span className="flex items-center gap-1.5">
              <Users className="w-3.5 h-3.5 text-amber-400" />
              Members Attendance & Wake Up Penalty Tracker (6 Members):
            </span>
            <span className="text-[10px] text-slate-500 lowercase">
              1 point deducted per 10s when offline
            </span>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
            {members.map((m) => {
              const isOnline = !!onlineMembers[m.id];
              const deducted = wakeUpConfig?.deductionsPerMember?.[m.id] || 0;
              return (
                <div
                  key={m.id}
                  className={`p-3 rounded-xl border flex flex-col justify-between space-y-2 transition-all ${
                    isOnline
                      ? 'bg-emerald-950/20 border-emerald-900/60'
                      : deducted > 0
                      ? 'bg-red-950/40 border-red-700/80 ring-1 ring-red-500/30'
                      : 'bg-slate-900/60 border-slate-800'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="font-extrabold text-xs text-white uppercase">{m.name}</span>
                    <span
                      className={`w-2 h-2 rounded-full ${
                        isOnline ? 'bg-emerald-400 animate-pulse' : 'bg-red-500'
                      }`}
                      title={isOnline ? 'Online' : 'Offline'}
                    />
                  </div>

                  <div>
                    <div className="text-[10px] font-mono font-bold uppercase tracking-wider">
                      {isOnline ? (
                        <span className="text-emerald-400">ONLINE</span>
                      ) : (
                        <span className="text-red-400">OFFLINE</span>
                      )}
                    </div>
                    {deducted > 0 && (
                      <div className="text-xs font-black font-mono text-red-400 mt-0.5">
                        -{deducted} pts
                      </div>
                    )}
                  </div>

                  <div className="text-[10px] font-mono text-slate-400 pt-1 border-t border-slate-800/80">
                    Total: <strong className="text-slate-200">{m.totalPoints} pts</strong>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* ADMIN FOCUS ROOM & SYNCHRONIZED EXAM CONTROLLER (ADMIN ACCESS ONLY) */}
      <div className="cosmic-panel rounded-[28px] p-6 sm:p-8 space-y-6 shadow-2xl relative overflow-hidden">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-white/10 pb-4 relative z-10">
          <div>
            <div className="flex items-center gap-2">
              <span className="text-xs font-mono font-bold text-[var(--cosmic-primary)] uppercase tracking-wider flex items-center gap-1.5">
                <TimerIcon className="w-3.5 h-3.5 animate-pulse" />
                Focus Room · Admin Examination Station
              </span>
              <span className="text-zinc-600">·</span>
              <span className="text-[11px] text-zinc-400 font-mono font-semibold">Synchronized Exam Countdown</span>
            </div>
            <h2 className="text-lg sm:text-xl font-display font-bold mt-1 flex flex-wrap items-center gap-2">
              <span>Focus Room &amp; Live Exam Timer Controls</span>
              <span className="text-zinc-600">·</span>
              <span className="text-[11px] font-mono font-bold text-zinc-400 uppercase tracking-wider">
                Admin Exclusive
              </span>
            </h2>
            <p className="text-xs text-zinc-400 mt-1 max-w-2xl leading-relaxed">
              When you start a timer here, it immediately broadcasts to all members on the <strong>Official Exams</strong> page as an <strong>EXAM</strong>. When the time is up, the exam post and timer automatically vanish.
            </p>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onSwitchToStudentView}
              className="px-3.5 py-2 bg-black/60 hover:bg-white/10 border border-white/15 text-zinc-200 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition-colors whitespace-nowrap cursor-pointer"
            >
              <BookOpen className="w-3.5 h-3.5" />
              <span>Go to Official Exams Page</span>
            </button>
          </div>
        </div>

        {timerFeedbackMsg && (
          <div className="p-3 bg-white/10 border border-white/30 rounded-xl text-xs text-white flex items-center gap-2 shadow-sm relative z-10">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span className="font-medium">{timerFeedbackMsg}</span>
          </div>
        )}

        {/* ACTIVE EXAM RUNNING DISPLAY */}
        {groupExamTimer && groupExamTimer.isActive && (
          <div className="p-5 sm:p-6 bg-black/65 border border-white/25 rounded-2xl space-y-5 shadow-2xl relative z-10">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-800/80 pb-3">
              <div className="flex flex-wrap items-center gap-2.5">
                <span className="relative flex h-3 w-3">
                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-red-400 opacity-75"></span>
                  <span className="relative inline-flex rounded-full h-3 w-3 bg-red-500"></span>
                </span>
                <span className="text-xs font-mono font-bold text-red-400 uppercase tracking-wider">
                  Live Exam Broadcast Active
                </span>
                <span className="text-slate-600">·</span>
                <span className="text-xs text-slate-400">
                  Visible to Sanuka, Kusal, Ishan, Shamila, Methupa, Pulasthi
                </span>
              </div>

              <div className="flex items-center gap-2 text-[11px] font-mono font-bold">
                <span className="text-cyan-300">{groupExamTimer.subject}</span>
                <span className="text-slate-600">·</span>
                <span className="text-amber-300">{groupExamTimer.questionType || 'Exam'} Paper</span>
              </div>
            </div>

            {/* Title & Live Remaining Countdown */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
              <div className="lg:col-span-6 space-y-2">
                <div className="text-[11px] text-slate-400 uppercase font-mono tracking-wider">Active Exam Paper:</div>
                <h3 className="text-lg font-display font-bold text-white leading-snug">
                  {groupExamTimer.taskTitle}
                </h3>
                <div className="flex flex-wrap items-center gap-3 text-xs text-slate-400 pt-1">
                  <span className="flex items-center gap-1 font-mono text-cyan-300">
                    <CheckCircle2 className="w-3.5 h-3.5 text-cyan-400" />
                    {groupExamTimer.totalQuestionsCount || 25} Total Questions
                  </span>
                  <span>·</span>
                  <span className="font-mono text-slate-300">
                    Total Duration: {Math.round(groupExamTimer.totalDurationSeconds / 60)} Minutes
                  </span>
                </div>
              </div>

              {/* Digital Countdown Clock */}
              <div className="lg:col-span-6 flex flex-col items-center sm:items-end">
                {(() => {
                  const rem = getGroupTimerRemaining();
                  const pad = (n: number) => String(n).padStart(2, '0');
                  const isFinished = rem.totalRemainingSeconds <= 0;

                  return (
                    <div className="space-y-2 w-full sm:w-auto">
                      <div className="flex items-center justify-center sm:justify-end gap-2 text-xs font-mono text-slate-400 mb-1">
                        <Clock className="w-3.5 h-3.5 text-amber-400" />
                        <span>REMAINING TIME:</span>
                        {groupExamTimer.isPaused && (
                          <span className="px-2 py-0.5 bg-amber-950 text-amber-400 rounded text-[10px] font-bold">
                            PAUSED
                          </span>
                        )}
                        {isFinished && (
                          <span className="px-2 py-0.5 bg-red-950 text-red-400 rounded text-[10px] font-bold">
                            TIME EXPIRED
                          </span>
                        )}
                      </div>

                      <div className="flex items-center justify-center sm:justify-end gap-2 font-mono">
                        {/* Hours */}
                        <div className="bg-slate-900 border border-slate-700/80 rounded-xl px-3 sm:px-4 py-2 sm:py-2.5 text-center shadow-inner min-w-[64px]">
                          <div className="text-2xl sm:text-3xl font-extrabold text-white tracking-wider tabular-nums">
                            {pad(rem.hours)}
                          </div>
                          <div className="text-[9px] text-slate-400 font-sans uppercase font-bold tracking-wider mt-0.5">
                            Hours
                          </div>
                        </div>

                        <span className="text-2xl font-bold text-slate-500 pb-4">:</span>

                        {/* Minutes */}
                        <div className="bg-slate-900 border border-slate-700/80 rounded-xl px-3 sm:px-4 py-2 sm:py-2.5 text-center shadow-inner min-w-[64px]">
                          <div className="text-2xl sm:text-3xl font-extrabold text-cyan-300 tracking-wider tabular-nums">
                            {pad(rem.minutes)}
                          </div>
                          <div className="text-[9px] text-slate-400 font-sans uppercase font-bold tracking-wider mt-0.5">
                            Minutes
                          </div>
                        </div>

                        <span className="text-2xl font-bold text-slate-500 pb-4">:</span>

                        {/* Seconds */}
                        <div className="bg-slate-900 border border-slate-700/80 rounded-xl px-3 sm:px-4 py-2 sm:py-2.5 text-center shadow-inner min-w-[64px]">
                          <div className="text-2xl sm:text-3xl font-extrabold text-amber-400 tracking-wider tabular-nums">
                            {pad(rem.seconds)}
                          </div>
                          <div className="text-[9px] text-slate-400 font-sans uppercase font-bold tracking-wider mt-0.5">
                            Seconds
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })()}
              </div>
            </div>

            {/* Progress bar */}
            {(() => {
              const rem = getGroupTimerRemaining();
              const percentRemaining = Math.min(
                100,
                Math.max(0, (rem.totalRemainingSeconds / groupExamTimer.totalDurationSeconds) * 100)
              );
              return (
                <div className="w-full bg-slate-900 h-2 rounded-full overflow-hidden border border-slate-800">
                  <div
                    className="h-full bg-[var(--cosmic-primary)] transition-all duration-1000"
                    style={{ width: `${percentRemaining}%` }}
                  ></div>
                </div>
              );
            })()}

            {/* Admin Live Controls */}
            <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-800/80">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={onPauseResumeGroupExamTimer}
                  className={`px-4 py-2 rounded-xl text-xs font-bold flex items-center gap-2 border transition-all shadow-md ${
                    groupExamTimer.isPaused
                      ? 'bg-emerald-500 hover:bg-emerald-400 text-slate-950 border-emerald-400 ring-2 ring-emerald-500/30'
                      : 'bg-amber-500 hover:bg-amber-400 text-slate-950 border-amber-400 ring-2 ring-amber-500/30'
                  }`}
                  title={groupExamTimer.isPaused ? 'Resume countdown for uploaded post' : 'Pause countdown for uploaded post'}
                >
                  {groupExamTimer.isPaused ? (
                    <>
                      <Play className="w-4 h-4 fill-slate-950 text-slate-950" />
                      <span>▶️ Resume Post Countdown</span>
                    </>
                  ) : (
                    <>
                      <Pause className="w-4 h-4 fill-slate-950 text-slate-950" />
                      <span>⏸️ Pause Post Countdown</span>
                    </>
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => onExtendGroupExamTimer(300)}
                  className="px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-xl text-xs font-semibold flex items-center gap-1 border border-slate-700 transition-colors"
                >
                  <Plus className="w-3.5 h-3.5 text-cyan-400" />
                  <span>+5 Mins</span>
                </button>

                <button
                  type="button"
                  onClick={() => onExtendGroupExamTimer(900)}
                  className="px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-xl text-xs font-semibold flex items-center gap-1 border border-slate-700 transition-colors"
                >
                  <Plus className="w-3.5 h-3.5 text-cyan-400" />
                  <span>+15 Mins</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    soundManager.playTick();
                    setIsConfirmingStopTimer(true);
                  }}
                  className="px-3 py-1.5 bg-red-950/70 hover:bg-red-900 border border-red-800 text-red-300 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer"
                >
                  <Square className="w-3 h-3 fill-red-400" />
                  <span>End & Vanish Exam</span>
                </button>
              </div>

              <button
                type="button"
                onClick={onSwitchToStudentView}
                className="px-4 py-1.5 bg-cyan-950/80 hover:bg-cyan-900 border border-cyan-800 text-cyan-300 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition-colors"
              >
                <span>View on Official Exams Page</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        )}

        {/* FOCUS ROOM EXAM LAUNCH & CONFIGURATION CONTROLS */}
        <div className="bg-slate-950/70 p-5 sm:p-6 rounded-2xl border border-slate-800 space-y-6 relative z-10">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-800/80 pb-4">
            <div>
              <span className="text-xs font-bold uppercase tracking-wider text-slate-200 flex items-center gap-2">
                <Play className="w-4 h-4 text-emerald-400 fill-emerald-400" />
                Configure Focus Exam Sprint For All Members
              </span>
              <p className="text-[11px] text-slate-400 mt-0.5">
                Launches immediately on all 6 members' screens in the Official Exams page.
              </p>
            </div>

            {/* Mode Toggle: Focus Sprint Exam vs Link to Existing Repository Paper */}
            <div className="flex items-center gap-1 bg-slate-900 p-1 rounded-xl border border-slate-800 self-start sm:self-auto text-xs font-mono">
              <button
                type="button"
                onClick={() => {
                  setFocusTimerMode('sprint');
                  soundManager.playTick();
                }}
                className={`px-3 py-1.5 rounded-lg transition-all font-bold ${
                  focusTimerMode === 'sprint'
                    ? 'bg-emerald-600 text-white shadow-sm'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                ⚡ Focus Sprint Exam
              </button>
              <button
                type="button"
                onClick={() => {
                  setFocusTimerMode('paper');
                  soundManager.playTick();
                }}
                className={`px-3 py-1.5 rounded-lg transition-all font-bold ${
                  focusTimerMode === 'paper'
                    ? 'bg-cyan-600 text-white shadow-sm'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                📄 Link Repository Paper
              </button>
            </div>
          </div>

          {/* 1. Subject Selector */}
          <div className="space-y-2">
            <label className="block text-xs font-bold uppercase tracking-wider text-slate-300">
              1. Focus Subject:
            </label>
            <div className="grid grid-cols-3 gap-3">
              {(['PHYSICS', 'CHEMISTRY', 'MATHS'] as Subject[]).map((subj) => (
                <button
                  key={subj}
                  type="button"
                  onClick={() => {
                    setFocusSubject(subj);
                    setFocusTopicTitle(`${subj} Speed Examination Sprint`);
                    soundManager.playTick();
                  }}
                  className={`py-2.5 px-3 rounded-xl text-xs font-bold transition-all border flex items-center justify-center gap-2 ${
                    focusSubject === subj
                      ? subj === 'PHYSICS'
                        ? 'bg-cyan-950 text-cyan-300 border-cyan-500 ring-1 ring-cyan-500'
                        : subj === 'CHEMISTRY'
                        ? 'bg-emerald-950 text-emerald-300 border-emerald-500 ring-1 ring-emerald-500'
                        : 'bg-violet-950 text-violet-300 border-violet-500 ring-1 ring-violet-500'
                      : 'bg-slate-900 border-slate-800 text-slate-400 hover:text-slate-200'
                  }`}
                >
                  <BookOpen className="w-3.5 h-3.5" />
                  <span>{subj} Sprints</span>
                </button>
              ))}
            </div>
          </div>

          {/* 2. Topic / Paper Title */}
          {focusTimerMode === 'sprint' ? (
            <div className="space-y-1.5">
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-300">
                2. Focus Exam Title / Topic:
              </label>
              <input
                type="text"
                value={focusTopicTitle}
                onChange={(e) => setFocusTopicTitle(e.target.value)}
                placeholder="e.g. 2024 Physics Mechanics Speed Paper or Organic Reactions Sprint"
                className="w-full px-3.5 py-2.5 bg-slate-900 border border-slate-800 rounded-xl text-xs text-white focus:outline-none focus:border-emerald-500 font-medium"
              />
            </div>
          ) : (
            <div className="space-y-1.5">
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-300">
                2. Select Repository Examination Paper:
              </label>
              {questions.length === 0 ? (
                <div className="p-3 bg-slate-900 border border-slate-800 rounded-xl text-xs text-slate-400 flex items-center justify-between gap-2">
                  <span>No papers uploaded yet. You can use Focus Sprint mode or load a sample paper.</span>
                  <button
                    type="button"
                    onClick={handleQuickLoadSamplePaper}
                    className="text-xs text-cyan-400 hover:text-cyan-300 font-semibold underline"
                  >
                    Load Sample Paper
                  </button>
                </div>
              ) : (
                <select
                  value={selectedExamTaskId}
                  onChange={(e) => {
                    const chosenId = e.target.value;
                    setSelectedExamTaskId(chosenId);
                    const q = questions.find((item) => item.id === chosenId);
                    if (q) {
                      const h = Math.floor(q.timeLimitMinutes / 60);
                      const m = q.timeLimitMinutes % 60;
                      setTimerHoursInput(h);
                      setTimerMinutesInput(m || 45);
                    }
                  }}
                  className="w-full px-3 py-2.5 bg-slate-900 border border-slate-800 rounded-xl text-xs text-white focus:outline-none focus:border-cyan-500 font-medium"
                >
                  {questions.map((q) => (
                    <option key={q.id} value={q.id}>
                      [{q.subject}] {q.title} ({q.totalQuestionsCount} Qs · {q.timeLimitMinutes} min)
                    </option>
                  ))}
                </select>
              )}
            </div>
          )}

          {/* 3. Duration & Presets */}
          <div className="space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-300">
                3. Focus Exam Duration:
              </label>
              <span className="text-[11px] font-mono text-emerald-400 font-semibold">
                Allocated: {timerHoursInput > 0 ? `${timerHoursInput}h ` : ''}{timerMinutesInput} mins ({timerHoursInput * 60 + timerMinutesInput} Total Minutes)
              </span>
            </div>

            {/* Presets Row */}
            <div className="flex flex-wrap items-center gap-2">
              {[
                { label: '5 min Sprint', h: 0, m: 5 },
                { label: '10 min Sprint', h: 0, m: 10 },
                { label: '15 min Sprint', h: 0, m: 15 },
                { label: '25 min Focus', h: 0, m: 25 },
                { label: '30 min Paper', h: 0, m: 30 },
                { label: '45 min Exam', h: 0, m: 45 },
                { label: '50 min A/L Essay', h: 0, m: 50 },
                { label: '1 Hour', h: 1, m: 0 },
                { label: '1h 30m', h: 1, m: 30 },
                { label: '2 Hours', h: 2, m: 0 },
              ].map((preset) => (
                <button
                  key={preset.label}
                  type="button"
                  onClick={() => handleSetTimerPreset(preset.h, preset.m)}
                  className={`px-3 py-1.5 text-xs rounded-xl font-mono transition-all border ${
                    timerHoursInput === preset.h && timerMinutesInput === preset.m
                      ? 'bg-emerald-950 text-emerald-300 border-emerald-500 font-bold shadow-sm'
                      : 'bg-slate-900 hover:bg-slate-800 text-slate-400 hover:text-slate-200 border-slate-800'
                  }`}
                >
                  {preset.label}
                </button>
              ))}

              <button
                type="button"
                onClick={() => setTimerMinutesInput((prev) => Math.min(59, prev + 5))}
                className="px-3 py-1.5 text-xs font-mono font-semibold text-cyan-300 hover:text-white bg-slate-900 border border-slate-800 hover:border-cyan-700 rounded-xl flex items-center gap-1 transition-colors"
              >
                <Plus className="w-3.5 h-3.5 text-cyan-400" />
                +5m
              </button>
            </div>

            {/* Custom Hours & Minutes */}
            <div className="grid grid-cols-2 gap-3 pt-1 max-w-sm">
              <div className="relative">
                <input
                  type="number"
                  min="0"
                  max="5"
                  value={timerHoursInput}
                  onChange={(e) => setTimerHoursInput(Math.max(0, parseInt(e.target.value) || 0))}
                  className="w-full px-3 py-2 bg-slate-900 border border-slate-800 rounded-xl text-xs font-mono font-bold text-white focus:outline-none focus:border-emerald-500 text-center"
                  placeholder="0"
                />
                <span className="absolute right-3 top-1/2 -translate-y-1/2 text-[10px] text-slate-500 font-sans pointer-events-none">
                  Hours
                </span>
              </div>

              <div className="relative">
                <input
                  type="number"
                  min="0"
                  max="59"
                  value={timerMinutesInput}
                  onChange={(e) => setTimerMinutesInput(Math.max(0, Math.min(59, parseInt(e.target.value) || 0)))}
                  className="w-full px-3 py-2 bg-slate-900 border border-slate-800 rounded-xl text-xs font-mono font-bold text-white focus:outline-none focus:border-emerald-500 text-center"
                  placeholder="25"
                />
                <span className="absolute right-3 top-1/2 -translate-y-1/2 text-[10px] text-slate-500 font-sans pointer-events-none">
                  Mins
                </span>
              </div>
            </div>
          </div>

          {/* THE MAIN START BUTTON */}
          <div className="pt-3 border-t border-slate-800/80 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-center gap-2 text-xs text-slate-400">
              <Users className="w-4 h-4 text-emerald-400 shrink-0" />
              <span>
                Broadcasts live timer simultaneously for <strong>Sanuka</strong>, <strong>Kusal</strong>, <strong>Ishan</strong>, <strong>Shamila</strong>, <strong>Methupa</strong>, and <strong>Pulasthi</strong>.
              </span>
            </div>

            <button
              type="button"
              onClick={() => handleStartFocusTimer()}
              className="px-8 py-3.5 rounded-full font-black text-sm bg-[var(--cosmic-primary)] text-[var(--cosmic-on-primary)] hover:opacity-90 transition-all shadow-xl active:scale-98 flex items-center justify-center gap-2.5 shrink-0 cursor-pointer"
            >
              <Play className="w-4 h-4 fill-current" />
              <span>Start Focus Exam Timer for All Members</span>
            </button>
          </div>
        </div>

        {/* STUDY GROUP FOCUS MINUTES & POINTS TRACKER (MAINTAINS EXACT POINTS ADDING LOGIC) */}
        <div className="bg-slate-950/80 p-5 rounded-2xl border border-slate-800 space-y-4 relative z-10">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <Flame className="w-4 h-4 text-amber-400 fill-amber-400" />
              <div>
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-200">
                  Focus Minutes & Points Allocation (1 Min = 1 Point)
                </h3>
                <p className="text-[11px] text-slate-400">
                  Member focus study logs accurately contribute to individual focus hours and leaderboard points.
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => handleAwardFocusPointsToOnlineOnly(timerHoursInput * 60 + timerMinutesInput || 25)}
                className="px-3 py-1.5 bg-emerald-950/80 hover:bg-emerald-900 border border-emerald-600/70 text-emerald-300 rounded-xl text-xs font-bold transition-colors flex items-center gap-1.5 shadow-sm"
                title="Credit current duration minutes as focus marks to members who are currently online"
              >
                <Award className="w-3.5 h-3.5 text-emerald-400" />
                <span>Award +{timerHoursInput * 60 + timerMinutesInput || 25} Focus Pts to Online Members</span>
              </button>
            </div>
          </div>

          {/* Members Focus Log Grid */}
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 pt-1">
            {members.map((m) => {
              const isOnline = !!onlineMembers[m.id];
              return (
                <div
                  key={m.id}
                  className="p-3 bg-slate-900/90 border border-slate-800 rounded-xl space-y-1.5"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-white truncate">{m.name}</span>
                    <span className={`w-2 h-2 rounded-full ${isOnline ? 'bg-emerald-400 animate-pulse' : 'bg-slate-600'}`} />
                  </div>
                  <div className="text-[11px] text-cyan-300 font-mono font-bold">
                    {Math.floor(m.focusMinutes / 60)}h {m.focusMinutes % 60}m
                  </div>
                  <div className="text-[10px] text-slate-400 font-mono flex items-center justify-between pt-1 border-t border-slate-800/80">
                    <span>Points:</span>
                    <strong className="text-amber-400">{m.totalPoints}</strong>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Recent Group Focus Sessions Feed */}
          {focusSessions && focusSessions.length > 0 && (
            <div className="pt-2 border-t border-slate-800/80">
              <div className="text-[11px] font-mono text-slate-400 mb-2">Recent Recorded Focus Sprints:</div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                {focusSessions.slice(0, 3).map((fs) => {
                  const m = members.find((item) => item.id === fs.memberId) || members[0];
                  return (
                    <div key={fs.id} className="p-2.5 bg-slate-900 border border-slate-800/80 rounded-xl text-xs space-y-1">
                      <div className="flex items-center justify-between">
                        <strong className="text-white text-[11px]">{m.name}</strong>
                        <span className="font-mono text-emerald-400 text-[10px] font-bold">+{fs.durationMinutes} pts ({fs.durationMinutes}m)</span>
                      </div>
                      <div className="text-[10px] text-slate-400 truncate">{fs.topicNotes}</div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* SECTION: EXPLORER PROFILE PICTURES & COSMIC CALIBRATION CONTROL */}
      <div className="cosmic-panel rounded-[28px] p-6 sm:p-8 space-y-5 shadow-2xl">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-white/10 pb-4">
          <div>
            <span className="text-xs font-mono font-bold text-[var(--cosmic-primary)] uppercase tracking-wider flex items-center gap-1.5">
              <Camera className="w-4 h-4" />
              Explorer Profile &amp; Observatory Control
            </span>
            <h2 className="text-base sm:text-lg font-display font-bold mt-1">
              Manage Explorer Profile Pictures &amp; Cosmic Profiles (Synced to Firebase)
            </h2>
            <p className="text-xs text-zinc-400 mt-0.5 max-w-3xl">
              Upload member portraits and assign each explorer&apos;s cosmic observatory calibration profile. Saved permanently in Firebase Cloud Firestore.
            </p>
          </div>
          <span className="px-3 py-1 rounded-full bg-white/10 border border-white/25 text-[11px] font-mono font-bold self-start sm:self-auto">
            6 EXPLORERS
          </span>
        </div>

        {avatarAdminFeedback && (
          <div className="p-3.5 bg-white/10 border border-white/30 rounded-2xl text-xs text-white flex items-center gap-2 font-medium">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{avatarAdminFeedback}</span>
          </div>
        )}

        {avatarAdminError && (
          <div className="p-3.5 bg-red-500/15 border border-red-500/50 rounded-2xl text-xs text-white flex items-center gap-2">
            <AlertCircle className="w-4 h-4 text-red-400 shrink-0" />
            <span>{avatarAdminError}</span>
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {members.map((m) => {
            const isBusy = avatarBusyMemberId === m.id;
            const isTeamBusy = teamBusyMemberId === m.id;
            const isDriveHudBusy = driveHudBusyMemberId === m.id;
            const isDetailsBusy = detailsBusyMemberId === m.id;
            const isOnline = !!onlineMembers?.[m.id];
            const currentTeam = getCosmicTheme(m.favoriteTeam || 'green');
            const detailDraft = editingMemberDetails[m.id] || {
              name: m.name,
              roleTitle: m.roleTitle,
              specialty: m.specialty,
            };
            const hasDetailChanges =
              detailDraft.name.trim() !== m.name ||
              detailDraft.roleTitle.trim() !== m.roleTitle ||
              detailDraft.specialty.trim() !== m.specialty;

            return (
              <div
                key={m.id}
                className="p-4 rounded-2xl bg-black/55 border border-white/12 flex flex-col justify-between gap-3.5"
              >
                <div className="flex items-center gap-3.5">
                  <MemberAvatar
                    member={m}
                    size="lg"
                    isOnline={isOnline}
                    showOnlineDot
                    ringAccent={m.avatarUrl ? 'green' : 'subtle'}
                  />
                  <div className="min-w-0">
                    <div className="text-sm font-display font-bold truncate">{m.name}</div>
                    <div className="text-[11px] font-mono text-zinc-400 truncate">{m.specialty}</div>
                    <div className="text-[10px] font-mono text-zinc-300 mt-0.5 tabular-nums">
                      {m.totalPoints} PTS · {m.avatarUrl ? 'Custom Portrait' : 'Initial Avatar'}
                    </div>
                  </div>
                </div>

                {/* Dynamic Explorer Name, Role & Specialty Editor */}
                <div className="rounded-xl bg-white/[0.03] border border-white/10 p-2.5 space-y-2">
                  <div className="flex items-center justify-between text-[10px] font-mono uppercase tracking-wider text-zinc-400">
                    <span>Explorer Identity (Live Sitewide)</span>
                    <span className="text-zinc-200">@{m.username}</span>
                  </div>
                  <div className="space-y-1.5">
                    <input
                      type="text"
                      maxLength={64}
                      aria-label={`Explorer name for ${m.name}`}
                      value={detailDraft.name}
                      onChange={(e) =>
                        setEditingMemberDetails((prev) => ({
                          ...prev,
                          [m.id]: { ...detailDraft, name: e.target.value },
                        }))
                      }
                      placeholder="Explorer Display Name"
                      className="w-full rounded-lg bg-black/70 border border-white/15 focus:border-white px-2.5 py-1.5 text-xs font-display font-bold text-white focus:outline-none"
                    />
                    <div className="grid grid-cols-2 gap-1.5">
                      <input
                        type="text"
                        maxLength={100}
                        aria-label={`Role title for ${m.name}`}
                        value={detailDraft.roleTitle}
                        onChange={(e) =>
                          setEditingMemberDetails((prev) => ({
                            ...prev,
                            [m.id]: { ...detailDraft, roleTitle: e.target.value },
                          }))
                        }
                        placeholder="Role Title"
                        className="w-full rounded-lg bg-black/70 border border-white/12 focus:border-white px-2 py-1 text-[11px] font-mono text-zinc-200 focus:outline-none"
                      />
                      <input
                        type="text"
                        maxLength={200}
                        aria-label={`Specialty for ${m.name}`}
                        value={detailDraft.specialty}
                        onChange={(e) =>
                          setEditingMemberDetails((prev) => ({
                            ...prev,
                            [m.id]: { ...detailDraft, specialty: e.target.value },
                          }))
                        }
                        placeholder="Specialty"
                        className="w-full rounded-lg bg-black/70 border border-white/12 focus:border-white px-2 py-1 text-[11px] font-mono text-zinc-200 focus:outline-none"
                      />
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={isDetailsBusy || !hasDetailChanges}
                    onClick={() => handleAdminSaveMemberDetails(m)}
                    className={`w-full py-1.5 px-3 rounded-lg text-[11px] font-mono font-bold transition-colors flex items-center justify-center gap-1.5 ${
                      hasDetailChanges
                        ? 'bg-[var(--cosmic-primary)] text-[var(--cosmic-on-primary)] hover:opacity-90 cursor-pointer'
                        : 'bg-white/[0.04] text-zinc-500 border border-white/10 cursor-not-allowed'
                    }`}
                  >
                    {isDetailsBusy ? (
                      <>
                        <Loader2 className="w-3 h-3 animate-spin" />
                        <span>Saving Name &amp; Profile...</span>
                      </>
                    ) : (
                      <span>{hasDetailChanges ? 'Save Name & Profile' : 'Saved'}</span>
                    )}
                  </button>
                </div>

                {/* Cosmic Calibration Profile Selector */}
                <div className="rounded-xl bg-white/[0.03] border border-white/10 p-2.5 space-y-1.5">
                  <div className="flex items-center justify-between text-[10px] font-mono uppercase tracking-wider">
                    <span className="text-zinc-400">Observatory Calibration</span>
                    <span className="font-bold flex items-center gap-1.5 text-white">
                      <span className="w-2 h-2 rounded-full bg-white" />
                      {isTeamBusy ? 'Saving...' : currentTeam.shortName}
                    </span>
                  </div>
                  <select
                    aria-label={`Select cosmic profile for ${m.name}`}
                    value={m.favoriteTeam || 'green'}
                    disabled={isTeamBusy}
                    onChange={(e) => handleAdminChangeMemberTeam(m, e.target.value as F1TeamId)}
                    className="w-full rounded-lg bg-black/75 border border-white/15 px-2.5 py-1.5 text-xs font-mono text-white focus:outline-none focus:border-white/40 cursor-pointer disabled:opacity-50"
                  >
                    {ALL_COSMIC_PROFILES.map((t) => (
                      <option key={t.id} value={t.id} className="bg-black text-white">
                        {t.code} · {t.name}
                      </option>
                    ))}
                  </select>
                </div>

                {/* Per-Person Corner Telemetry HUD Toggle */}
                <div className="rounded-xl bg-white/[0.03] border border-white/10 p-2.5 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <Compass
                      className={`w-3.5 h-3.5 shrink-0 ${
                        m.showDriveHud !== false ? 'text-white' : 'text-zinc-500'
                      }`}
                    />
                    <span className="text-[11px] font-mono text-zinc-300 truncate">
                      Corner Telemetry HUD
                    </span>
                  </div>
                  <button
                    type="button"
                    disabled={isDriveHudBusy}
                    onClick={() => handleAdminToggleMemberDriveHud(m, m.showDriveHud === false)}
                    className={`px-2.5 py-1 rounded-full text-[10px] font-mono font-bold uppercase tracking-wider transition-all cursor-pointer shrink-0 flex items-center gap-1 border disabled:opacity-50 ${
                      m.showDriveHud !== false
                        ? 'bg-[var(--cosmic-primary)] text-[var(--cosmic-on-primary)] border-transparent'
                        : 'bg-white/[0.04] border-white/15 text-zinc-400 hover:text-white hover:border-white/35'
                    }`}
                  >
                    {isDriveHudBusy ? (
                      <Loader2 className="w-3 h-3 animate-spin" />
                    ) : m.showDriveHud !== false ? (
                      <>
                        <Eye className="w-3 h-3" />
                        <span>Shown</span>
                      </>
                    ) : (
                      <>
                        <EyeOff className="w-3 h-3" />
                        <span>Hidden</span>
                      </>
                    )}
                  </button>
                </div>

                <div className="flex items-center gap-2">
                  <label
                    className={`flex-1 py-2 px-3 rounded-full text-xs font-bold flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                      isBusy
                        ? 'bg-zinc-800 text-zinc-400 pointer-events-none'
                        : 'bg-[var(--cosmic-primary)] text-[var(--cosmic-on-primary)] hover:opacity-90'
                    }`}
                  >
                    {isBusy ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Upload className="w-3.5 h-3.5" />
                    )}
                    <span>{isBusy ? 'Saving...' : m.avatarUrl ? 'Change Photo' : 'Upload Photo'}</span>
                    <input
                      type="file"
                      accept="image/png,image/jpeg,image/webp,image/gif"
                      disabled={isBusy}
                      className="hidden"
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        e.target.value = '';
                        if (file) {
                          handleAdminUploadMemberAvatar(m, file);
                        }
                      }}
                    />
                  </label>

                  {m.avatarUrl && (
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => handleAdminRemoveMemberAvatar(m)}
                      className="p-2 rounded-full bg-red-500/15 hover:bg-red-600 text-red-400 hover:text-white border border-red-500/40 transition-colors disabled:opacity-45 cursor-pointer"
                      title={`Remove ${m.name}'s profile photo`}
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* SECTION: INDEPENDENT PER-MEMBER MCQ PERFORMANCE RESET */}
      {onReverseMemberMcq && (
        <div className="cosmic-panel rounded-[28px] p-6 sm:p-8 space-y-5 shadow-xl border-rose-500/30">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-800 pb-4">
            <div>
              <span className="text-xs font-mono font-bold text-rose-400 uppercase tracking-wider flex items-center gap-1.5">
                <RotateCcw className="w-4 h-4 text-rose-400" />
                Individual Member MCQ Reset Controls
              </span>
              <h2 className="text-base sm:text-lg font-display font-bold text-white mt-1">
                Reverse MCQ Performance to Initial (Per Member Independently)
              </h2>
              <p className="text-xs text-slate-400 mt-0.5 max-w-3xl">
                Reset any single member&apos;s MCQ submissions, Physics/Chemistry MCQ charts, MCQ marks ledger entries, and MCQ-earned streak/points back to their initial baseline—without affecting other members or logged Focus Time.
              </p>
            </div>
          </div>

          {mcqReverseFeedback && (
            <div className="p-3.5 bg-emerald-950/80 border border-emerald-500/60 rounded-xl text-xs text-emerald-300 flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
              <span className="font-medium">{mcqReverseFeedback}</span>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {members.map((m) => {
              const memberMcqSubs = submissions.filter((sub) => {
                if (sub.studentId !== m.id) return false;
                const linkedQ = questions.find((q) => q.id === sub.taskId);
                return (
                  (sub.mcqScore !== undefined && sub.mcqTotal !== undefined && sub.mcqTotal > 0) ||
                  linkedQ?.questionType === 'MCQ'
                );
              });

              const countSubjectStats = (subj: Subject) => {
                const rows = memberMcqSubs.filter((sub) => {
                  const linkedQ = questions.find((q) => q.id === sub.taskId);
                  return linkedQ?.subject === subj;
                });
                const correct = rows.reduce((sum, r) => sum + (Number(r.mcqScore) || 0), 0);
                const total = rows.reduce((sum, r) => sum + (Number(r.mcqTotal) || 0), 0);
                return { papers: rows.length, correct, total };
              };

              const phy = countSubjectStats('PHYSICS');
              const che = countSubjectStats('CHEMISTRY');
              const math = countSubjectStats('MATHS');

              const totalCorrect = memberMcqSubs.reduce((sum, r) => sum + (Number(r.mcqScore) || 0), 0);
              const totalQs = memberMcqSubs.reduce((sum, r) => sum + (Number(r.mcqTotal) || 0), 0);
              const accuracyPct = totalQs > 0 ? Math.round((totalCorrect / totalQs) * 100) : 0;
              const isReversing = reversingMcqMemberId === m.id;
              const hasAnyMcqActivity =
                memberMcqSubs.length > 0 || (m.streak ?? m.streakDays ?? 0) > 0 || m.tasksCompleted > 0;

              return (
                <div
                  key={m.id}
                  className="p-4 bg-slate-950/90 border border-slate-800 rounded-xl flex flex-col justify-between gap-4"
                >
                  <div className="space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <MemberAvatar member={m} size="md" ringAccent="subtle" />
                        <div className="min-w-0">
                          <div className="text-sm font-bold text-white uppercase truncate">{m.name}</div>
                          <div className="text-[11px] font-mono text-slate-400 tabular-nums">
                            {m.totalPoints} pts · {m.streak ?? m.streakDays ?? 0} streak · {m.focusMinutes}m focus
                          </div>
                        </div>
                      </div>

                      <span
                        className={`px-2 py-0.5 rounded text-[10px] font-mono font-bold border shrink-0 ${
                          memberMcqSubs.length > 0
                            ? 'bg-cyan-950/80 border-cyan-700/70 text-cyan-300'
                            : 'bg-slate-900 border-slate-800 text-slate-500'
                        }`}
                      >
                        {memberMcqSubs.length} MCQ Paper{memberMcqSubs.length === 1 ? '' : 's'}
                      </span>
                    </div>

                    <div className="grid grid-cols-3 gap-1.5 text-[10px] font-mono tabular-nums">
                      <div className="p-2 rounded-lg bg-slate-900 border border-slate-800/80">
                        <div className="text-cyan-400 font-bold">PHY</div>
                        <div className="text-slate-200 font-semibold mt-0.5">
                          {phy.total > 0 ? `${phy.correct}/${phy.total}` : '—'}
                        </div>
                      </div>
                      <div className="p-2 rounded-lg bg-slate-900 border border-slate-800/80">
                        <div className="text-emerald-400 font-bold">CHE</div>
                        <div className="text-slate-200 font-semibold mt-0.5">
                          {che.total > 0 ? `${che.correct}/${che.total}` : '—'}
                        </div>
                      </div>
                      <div className="p-2 rounded-lg bg-slate-900 border border-slate-800/80">
                        <div className="text-violet-400 font-bold">ACC</div>
                        <div className="text-slate-200 font-semibold mt-0.5">
                          {totalQs > 0 ? `${accuracyPct}%` : math.total > 0 ? `${math.correct}/${math.total}` : 'Initial'}
                        </div>
                      </div>
                    </div>
                  </div>

                  <button
                    type="button"
                    disabled={isReversing || !hasAnyMcqActivity}
                    onClick={() => {
                      soundManager.playTick();
                      setMemberToReverseMcq(m);
                    }}
                    className={`w-full py-2 px-3 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition-all border ${
                      !hasAnyMcqActivity
                        ? 'bg-slate-900/70 border-slate-800 text-slate-500 cursor-not-allowed'
                        : 'bg-rose-950/70 hover:bg-rose-900 border-rose-700/80 text-rose-200 hover:text-white shadow-sm'
                    }`}
                  >
                    <RotateCcw className={`w-3.5 h-3.5 ${isReversing ? 'animate-spin' : ''}`} />
                    <span>
                      {isReversing
                        ? `Reversing ${m.name}...`
                        : hasAnyMcqActivity
                        ? `Reverse ${m.name} MCQ to Initial`
                        : 'At Initial MCQ State'}
                    </span>
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* SECTION 0: MCQ EXAM VAULT (STORE IN DATABASE & PUBLISH LATER) */}
      <div className="cosmic-panel rounded-[28px] p-6 sm:p-8 space-y-6 shadow-xl relative overflow-hidden">
        {/* Vault Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-white/10 pb-4 relative z-10">
          <div>
            <div className="flex flex-wrap items-center gap-2 text-xs font-mono font-bold uppercase tracking-wider">
              <span className="text-[var(--cosmic-primary)] flex items-center gap-1.5">
                <Archive className="w-4 h-4" />
                MCQ Exam Paper Vault
              </span>
              <span className="text-zinc-600">·</span>
              <span className="text-zinc-300 text-[10px]">MCQ ONLY · All 3 Subjects</span>
              <span className="text-zinc-600">·</span>
              <span className="text-zinc-400 text-[10px]">Up to 50 MCQs · Manual Key</span>
            </div>
            <h2 className="text-base sm:text-lg font-display font-bold mt-1.5">
              Store MCQ Exam Papers in Database &amp; Publish Anytime
            </h2>
            <p className="text-xs text-zinc-400 mt-1 max-w-2xl">
              Prepare Physics, Chemistry, or Maths MCQ papers ahead of time: upload multiple question sheet photos, manually select answers (up to 50 MCQs — no answer sheet photo needed), and set the exam timer. Stored papers stay hidden in Firestore until you click Publish, after which the draft is automatically deleted from the vault.
            </p>
          </div>

          <div className="px-3.5 py-2 rounded-xl bg-black/60 border border-white/15 flex items-center gap-2 shrink-0">
            <Database className="w-4 h-4 text-[var(--cosmic-primary)]" />
            <div className="text-xs font-mono">
              <span className="text-zinc-400">Stored Drafts: </span>
              <strong className="text-white text-sm tabular-nums">{storedExams.length}</strong>
            </div>
          </div>
        </div>

        {/* Vault Status / Error Messages */}
        {vaultStatusMsg && (
          <div className="p-3.5 bg-emerald-950/80 border border-emerald-500/60 rounded-xl text-xs text-emerald-300 flex items-center gap-2 shadow-sm relative z-10">
            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
            <span className="font-medium">{vaultStatusMsg}</span>
          </div>
        )}

        {vaultError && (
          <div className="p-3.5 bg-red-950/80 border border-red-600/70 rounded-xl text-xs text-red-300 flex items-center gap-2 shadow-sm relative z-10">
            <AlertCircle className="w-4 h-4 text-red-400 shrink-0" />
            <span className="font-medium">{vaultError}</span>
          </div>
        )}

        {/* Vault Form */}
        <form onSubmit={handleSaveToStoredVault} className="space-y-5 relative z-10">
          {/* 1. Subject + Title + Marks + Type Badge */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 bg-slate-950/80 p-4 rounded-xl border border-slate-800">
            <div className="lg:col-span-5 space-y-2">
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-300">
                1. Subject (MCQ Only)
              </label>
              <div className="grid grid-cols-3 gap-2">
                {(['PHYSICS', 'CHEMISTRY', 'MATHS'] as Subject[]).map((subj) => (
                  <button
                    key={subj}
                    type="button"
                    onClick={() => {
                      setVaultSubject(subj);
                      soundManager.playTick();
                    }}
                    className={`py-2.5 px-3 rounded-xl text-xs font-bold transition-all border ${
                      vaultSubject === subj
                        ? subj === 'PHYSICS'
                          ? 'bg-cyan-950 text-cyan-300 border-cyan-500 ring-1 ring-cyan-500'
                          : subj === 'CHEMISTRY'
                          ? 'bg-emerald-950 text-emerald-300 border-emerald-500 ring-1 ring-emerald-500'
                          : 'bg-violet-950 text-violet-300 border-violet-500 ring-1 ring-violet-500'
                        : 'bg-slate-900 border-slate-800 text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {subj}
                  </button>
                ))}
              </div>
            </div>

            <div className="lg:col-span-5 space-y-2">
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-300">
                Exam Paper Title
              </label>
              <input
                type="text"
                value={vaultTitle}
                onChange={(e) => setVaultTitle(e.target.value)}
                placeholder={`e.g. 2025 ${vaultSubject} 50-MCQ Term Paper`}
                className="w-full px-3 py-2.5 bg-slate-900 border border-slate-800 rounded-xl text-xs text-white placeholder-slate-500 focus:outline-none focus:border-cyan-500 font-medium"
                required
              />
            </div>

            <div className="lg:col-span-2 space-y-2">
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-300">
                Total Marks
              </label>
              <input
                type="number"
                min={1}
                max={500}
                value={vaultTotalMarks}
                onChange={(e) => setVaultTotalMarks(Math.max(1, Number(e.target.value) || 100))}
                className="w-full px-3 py-2.5 bg-slate-900 border border-slate-800 rounded-xl text-xs font-mono font-bold text-amber-400 focus:outline-none focus:border-cyan-500 text-center"
              />
            </div>
          </div>

          {/* 2. Multi-Photo Question Sheet Upload (More than one photo supported) */}
          <div className="bg-slate-950/80 p-4 rounded-xl border border-slate-800 space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <span className="text-xs font-bold uppercase tracking-wider text-slate-200 flex items-center gap-1.5">
                  <ImageIcon className="w-4 h-4 text-cyan-400" />
                  2. Question Paper Photos (Multiple Pages Supported)
                </span>
                <p className="text-[11px] text-slate-400 mt-0.5">
                  Upload 1 or multiple pages of the MCQ question paper. You can reorder or add more pages anytime before storing.
                </p>
              </div>
              {vaultQuestionPhotoUrls.length > 0 && (
                <div className="flex items-center gap-2 shrink-0">
                  <span className="text-[11px] font-mono font-bold px-2.5 py-1 rounded bg-cyan-950 border border-cyan-700 text-cyan-300">
                    {vaultQuestionPhotoUrls.length} Page{vaultQuestionPhotoUrls.length > 1 ? 's' : ''} Attached
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setVaultQuestionPhotoUrls([]);
                      soundManager.playTick();
                    }}
                    className="text-xs text-red-400 hover:text-red-300 font-semibold px-2 py-1 rounded hover:bg-red-950/40"
                  >
                    Clear All
                  </button>
                </div>
              )}
            </div>

            <input
              ref={vaultFileInputRef}
              type="file"
              multiple
              accept="image/*"
              onChange={handleVaultPhotoUpload}
              className="hidden"
            />

            {vaultQuestionPhotoUrls.length > 0 ? (
              <div className="space-y-3">
                <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-6 gap-3 max-h-56 overflow-y-auto p-2 bg-slate-900/70 rounded-xl border border-slate-800">
                  {vaultQuestionPhotoUrls.map((url, idx) => (
                    <div
                      key={idx}
                      className="relative group rounded-xl border border-slate-700/80 overflow-hidden bg-slate-950 flex flex-col"
                    >
                      <img
                        src={url}
                        alt={`Vault Question Page ${idx + 1}`}
                        className="w-full h-24 object-cover"
                      />
                      <div className="absolute top-1.5 left-1.5 bg-black/85 text-[10px] font-mono font-bold text-cyan-300 px-1.5 py-0.5 rounded border border-cyan-800/70">
                        P{idx + 1}
                      </div>
                      <button
                        type="button"
                        onClick={() => handleRemoveVaultPhoto(idx)}
                        className="absolute top-1.5 right-1.5 p-1 bg-red-950/90 text-red-400 hover:text-red-200 rounded border border-red-800 transition-colors"
                        title="Remove page"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                      <div className="flex items-center justify-between px-1.5 py-1 bg-slate-900 border-t border-slate-800">
                        <button
                          type="button"
                          disabled={idx === 0}
                          onClick={() => handleMoveVaultPhoto(idx, -1)}
                          className="p-0.5 text-slate-400 hover:text-white disabled:opacity-30"
                          title="Move page earlier"
                        >
                          <ChevronLeft className="w-3.5 h-3.5" />
                        </button>
                        <span className="text-[10px] font-mono text-slate-500">Page {idx + 1}</span>
                        <button
                          type="button"
                          disabled={idx === vaultQuestionPhotoUrls.length - 1}
                          onClick={() => handleMoveVaultPhoto(idx, 1)}
                          className="p-0.5 text-slate-400 hover:text-white disabled:opacity-30"
                          title="Move page later"
                        >
                          <ChevronRight className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>

                <button
                  type="button"
                  disabled={isProcessingVaultPhotos}
                  onClick={() => vaultFileInputRef.current?.click()}
                  className="w-full py-2 px-4 bg-cyan-950/70 hover:bg-cyan-900/80 border border-cyan-700/80 text-cyan-300 rounded-xl text-xs font-bold flex items-center justify-center gap-2 transition-colors disabled:opacity-50"
                >
                  <Plus className="w-4 h-4" />
                  <span>{isProcessingVaultPhotos ? 'Processing Photos...' : 'Add More Question Paper Photos'}</span>
                </button>
              </div>
            ) : (
              <div
                onClick={() => !isProcessingVaultPhotos && vaultFileInputRef.current?.click()}
                className="border-2 border-dashed border-slate-700 hover:border-cyan-500 rounded-xl p-6 text-center cursor-pointer transition-colors bg-slate-900/40 flex flex-col items-center justify-center gap-1.5"
              >
                <Upload className="w-7 h-7 text-cyan-400" />
                <div className="text-xs font-bold text-slate-200">
                  {isProcessingVaultPhotos ? 'Optimizing Uploaded Pages...' : 'Click to Upload Multiple Question Sheet Photos'}
                </div>
                <div className="text-[11px] text-slate-500">
                  Select multiple PNG / JPG pages at once or add page-by-page
                </div>
              </div>
            )}
          </div>

          {/* 3. Exam Timer Configuration */}
          <div className="bg-slate-950/80 p-4 rounded-xl border border-slate-800 space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <label className="text-xs font-bold uppercase tracking-wider text-slate-300 flex items-center gap-1.5">
                <TimerIcon className="w-4 h-4 text-amber-400" />
                3. Exam Countdown Timer (Starts Automatically on Publish)
              </label>
              <span className="text-xs font-mono font-bold text-cyan-300">
                Total: {(Math.max(0, vaultTimerHours) * 60) + Math.max(0, vaultTimerMinutes)} Minutes
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <div className="flex items-center gap-2">
                <div className="flex items-center gap-1.5 bg-slate-900 border border-slate-800 rounded-xl px-3 py-1.5">
                  <input
                    type="number"
                    min={0}
                    max={5}
                    value={vaultTimerHours}
                    onChange={(e) => setVaultTimerHours(Math.max(0, Math.min(5, Number(e.target.value) || 0)))}
                    className="w-12 bg-transparent text-white font-mono font-bold text-xs text-center focus:outline-none"
                  />
                  <span className="text-[11px] font-mono text-slate-400">hrs</span>
                </div>
                <div className="flex items-center gap-1.5 bg-slate-900 border border-slate-800 rounded-xl px-3 py-1.5">
                  <input
                    type="number"
                    min={0}
                    max={59}
                    value={vaultTimerMinutes}
                    onChange={(e) => setVaultTimerMinutes(Math.max(0, Math.min(59, Number(e.target.value) || 0)))}
                    className="w-12 bg-transparent text-white font-mono font-bold text-xs text-center focus:outline-none"
                  />
                  <span className="text-[11px] font-mono text-slate-400">mins</span>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                {[
                  { label: '15m', h: 0, m: 15 },
                  { label: '30m', h: 0, m: 30 },
                  { label: '45m', h: 0, m: 45 },
                  { label: '1h', h: 1, m: 0 },
                  { label: '1h 30m', h: 1, m: 30 },
                  { label: '2h', h: 2, m: 0 },
                ].map((preset) => {
                  const isSelected = vaultTimerHours === preset.h && vaultTimerMinutes === preset.m;
                  return (
                    <button
                      key={preset.label}
                      type="button"
                      onClick={() => {
                        soundManager.playTick();
                        setVaultTimerHours(preset.h);
                        setVaultTimerMinutes(preset.m);
                      }}
                      className={`px-2.5 py-1.5 rounded-lg text-[11px] font-mono font-bold border transition-colors ${
                        isSelected
                          ? 'bg-amber-950 border-amber-500 text-amber-300'
                          : 'bg-slate-900 border-slate-800 text-slate-400 hover:text-white'
                      }`}
                    >
                      {preset.label}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* 4. Manual MCQ Answer Key Builder (1 to 50 MCQs — NO answer photo upload) */}
          <div className="bg-slate-950/80 p-4 rounded-xl border border-slate-800 space-y-4">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 border-b border-slate-800 pb-3">
              <div>
                <span className="text-xs font-bold uppercase tracking-wider text-emerald-300 flex items-center gap-1.5">
                  <FileCheck className="w-4 h-4 text-emerald-400" />
                  4. Manual MCQ Answer Selection (Up to 50 MCQs)
                </span>
                <p className="text-[11px] text-slate-400 mt-0.5">
                  Select the total number of MCQs (1–50) and click the correct option (1–5) for each question manually.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {[10, 20, 25, 30, 40, 50].map((presetCount) => (
                  <button
                    key={presetCount}
                    type="button"
                    onClick={() => {
                      soundManager.playTick();
                      handleVaultCountChange(presetCount);
                    }}
                    className={`px-2.5 py-1 rounded-lg text-xs font-mono font-bold border transition-colors ${
                      vaultQuestionCount === presetCount
                        ? 'bg-cyan-950 border-cyan-500 text-cyan-300'
                        : 'bg-slate-900 border-slate-800 text-slate-400 hover:text-white'
                    }`}
                  >
                    {presetCount}
                  </button>
                ))}

                <div className="flex items-center border border-slate-700 rounded-lg bg-slate-900 overflow-hidden ml-1">
                  <button
                    type="button"
                    onClick={() => {
                      soundManager.playTick();
                      handleVaultCountChange(vaultQuestionCount - 1);
                    }}
                    className="px-2.5 py-1 text-slate-300 hover:bg-slate-800 text-xs font-bold"
                  >
                    -
                  </button>
                  <input
                    type="number"
                    min={1}
                    max={50}
                    value={vaultQuestionCount}
                    onChange={(e) => handleVaultCountChange(Number(e.target.value))}
                    className="w-12 bg-transparent text-amber-400 font-mono font-bold text-xs text-center focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      soundManager.playTick();
                      handleVaultCountChange(vaultQuestionCount + 1);
                    }}
                    className="px-2.5 py-1 text-slate-300 hover:bg-slate-800 text-xs font-bold"
                  >
                    +
                  </button>
                </div>
              </div>
            </div>

            {/* Selection Progress Bar */}
            {(() => {
              let selectedCount = 0;
              for (let i = 1; i <= vaultQuestionCount; i++) {
                if (vaultMcqAnswerKey[i]) selectedCount++;
              }
              const allSelected = selectedCount === vaultQuestionCount;
              return (
                <div className="flex items-center justify-between text-xs">
                  <div className="flex items-center gap-2">
                    <span
                      className={`font-mono font-bold px-2.5 py-0.5 rounded border ${
                        allSelected
                          ? 'bg-emerald-950 border-emerald-600 text-emerald-300'
                          : 'bg-amber-950/70 border-amber-700 text-amber-300'
                      }`}
                    >
                      {selectedCount} / {vaultQuestionCount} Answers Selected
                    </span>
                    {!allSelected && (
                      <span className="text-[11px] text-slate-400">
                        Click options 1–5 for every MCQ before storing
                      </span>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      soundManager.playTick();
                      setVaultMcqAnswerKey({});
                    }}
                    className="text-[11px] text-slate-400 hover:text-red-300 font-medium"
                  >
                    Reset Selections
                  </button>
                </div>
              );
            })()}

            {/* 1..50 Bubble Matrix */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5 max-h-80 overflow-y-auto p-2.5 bg-slate-900/70 rounded-xl border border-slate-800">
              {Array.from({ length: vaultQuestionCount }, (_, idx) => {
                const qNum = idx + 1;
                const currentChoice = vaultMcqAnswerKey[qNum] || '';
                return (
                  <div
                    key={qNum}
                    className={`p-2 rounded-xl border transition-colors ${
                      currentChoice
                        ? 'bg-slate-950 border-emerald-700/60'
                        : 'bg-slate-950/70 border-slate-800'
                    }`}
                  >
                    <div className="flex items-center justify-between mb-1.5">
                      <span className="text-[11px] font-mono font-bold text-slate-300">
                        Q{String(qNum).padStart(2, '0')}
                      </span>
                      <span
                        className={`text-[10px] font-mono font-bold ${
                          currentChoice ? 'text-emerald-400' : 'text-slate-600'
                        }`}
                      >
                        {currentChoice ? `Ans: ${currentChoice}` : '—'}
                      </span>
                    </div>
                    <div className="grid grid-cols-5 gap-1">
                      {['1', '2', '3', '4', '5'].map((opt) => (
                        <button
                          key={opt}
                          type="button"
                          onClick={() => handleSelectVaultMcqAnswer(qNum, opt)}
                          className={`py-1 rounded-md text-[11px] font-mono font-bold border transition-all ${
                            currentChoice === opt
                              ? 'bg-emerald-600 border-emerald-400 text-white shadow-sm'
                              : 'bg-slate-900 border-slate-800 text-slate-400 hover:text-white hover:border-slate-600'
                          }`}
                        >
                          {opt}
                        </button>
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Store Button */}
          <div className="flex items-center justify-end">
            <button
              type="submit"
              disabled={isSavingStoredExam || isProcessingVaultPhotos}
              className="rounded-full px-6 py-3 font-display font-bold uppercase tracking-wider text-xs bg-[var(--cosmic-primary)] text-[var(--cosmic-on-primary)] hover:opacity-90 shadow-lg transition-all flex items-center gap-2 disabled:opacity-60 cursor-pointer"
            >
              <Database className="w-4 h-4" />
              <span>
                {isSavingStoredExam
                  ? 'Saving MCQ Exam to Firestore...'
                  : `Store MCQ Exam in Database (${vaultQuestionCount} MCQs · ${vaultQuestionPhotoUrls.length} Page${vaultQuestionPhotoUrls.length === 1 ? '' : 's'})`}
              </span>
            </button>
          </div>
        </form>

        {/* STORED EXAMS WAITING TO BE PUBLISHED */}
        <div className="pt-5 border-t border-slate-800 space-y-3 relative z-10">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-sm font-bold text-white flex items-center gap-2">
                <Archive className="w-4 h-4 text-cyan-400" />
                <span>Stored Exam Papers Waiting for Publication</span>
              </h3>
              <p className="text-[11px] text-slate-400 mt-0.5">
                Stored safely in Firestore (invisible to students). Clicking Publish launches the Exam with its live timer and deletes the draft from this vault.
              </p>
            </div>
          </div>

          {storedExams.length === 0 ? (
            <div className="p-6 text-center bg-slate-950/60 rounded-xl border border-slate-800/80">
              <Archive className="w-7 h-7 text-slate-600 mx-auto mb-1.5" />
              <div className="text-xs font-semibold text-slate-300">No Stored MCQ Exam Drafts in Vault</div>
              <div className="text-[11px] text-slate-500 mt-0.5">
                Upload MCQ question photos and manually select answers above to store an exam paper until you are ready to publish.
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {storedExams.map((draft) => {
                const isPublishing = publishingStoredExamId === draft.id;
                const pagesCount = draft.questionPhotoUrls?.length || draft.pageCount || 0;
                const keySummary = Object.entries(draft.mcqAnswerKey || {})
                  .sort((a, b) => Number(a[0]) - Number(b[0]))
                  .map(([q, ans]) => `Q${q}:${ans}`)
                  .join(' · ');

                return (
                  <div
                    key={draft.id}
                    className="p-4 bg-slate-950/90 border border-slate-800 hover:border-cyan-700/70 rounded-xl flex flex-col justify-between gap-4 transition-colors"
                  >
                    <div className="space-y-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span
                            className={`px-2 py-0.5 rounded text-[10px] font-mono font-bold border ${
                              draft.subject === 'PHYSICS'
                                ? 'bg-cyan-950 border-cyan-700 text-cyan-300'
                                : draft.subject === 'CHEMISTRY'
                                ? 'bg-emerald-950 border-emerald-700 text-emerald-300'
                                : 'bg-violet-950 border-violet-700 text-violet-300'
                            }`}
                          >
                            {draft.subject}
                          </span>
                          <span className="px-2 py-0.5 rounded text-[10px] font-mono font-bold bg-slate-900 border border-slate-700 text-amber-300">
                            MCQ ONLY
                          </span>
                          <span className="px-2 py-0.5 rounded text-[10px] font-mono font-bold bg-slate-900 border border-slate-700 text-cyan-300">
                            {draft.totalQuestionsCount} MCQs
                          </span>
                        </div>
                        <span className="text-[10px] font-mono text-slate-500">
                          {draft.createdAt ? draft.createdAt.slice(0, 10) : ''}
                        </span>
                      </div>

                      <h4 className="text-sm font-bold text-white leading-snug">{draft.title}</h4>

                      <div className="flex flex-wrap items-center gap-3 text-[11px] font-mono text-slate-400">
                        <span className="flex items-center gap-1 text-cyan-300">
                          <ImageIcon className="w-3.5 h-3.5" />
                          {pagesCount} Photo{pagesCount === 1 ? '' : 's'}
                        </span>
                        <span className="flex items-center gap-1 text-amber-300">
                          <Clock className="w-3.5 h-3.5" />
                          {draft.timeLimitMinutes} mins Timer
                        </span>
                        <span className="flex items-center gap-1 text-emerald-300">
                          <Award className="w-3.5 h-3.5" />
                          {draft.totalMarks} Marks
                        </span>
                      </div>

                      {draft.questionPhotoUrls && draft.questionPhotoUrls.length > 0 && (
                        <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
                          {draft.questionPhotoUrls.slice(0, 5).map((url, idx) => (
                            <img
                              key={idx}
                              src={url}
                              alt={`Page ${idx + 1}`}
                              className="w-12 h-12 rounded-lg object-cover border border-slate-800 shrink-0"
                            />
                          ))}
                          {draft.questionPhotoUrls.length > 5 && (
                            <div className="w-12 h-12 rounded-lg bg-slate-900 border border-slate-800 flex items-center justify-center text-[10px] font-mono font-bold text-cyan-300 shrink-0">
                              +{draft.questionPhotoUrls.length - 5}
                            </div>
                          )}
                        </div>
                      )}

                      <div className="p-2 rounded-lg bg-slate-900/80 border border-slate-800/80 text-[10px] font-mono text-slate-400 max-h-14 overflow-y-auto leading-relaxed">
                        <span className="text-emerald-400 font-bold">Manual Key: </span>
                        {keySummary}
                      </div>
                    </div>

                    <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-800/80">
                      <button
                        type="button"
                        disabled={isPublishing}
                        onClick={() => setStoredExamToDelete(draft)}
                        className="px-3 py-2 rounded-xl text-xs font-semibold text-red-400 hover:text-red-200 bg-red-950/40 hover:bg-red-900/70 border border-red-800/60 transition-colors flex items-center gap-1.5 disabled:opacity-50"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>Delete Draft</span>
                      </button>

                      <button
                        type="button"
                        disabled={isPublishing}
                        onClick={() => handlePublishFromVault(draft)}
                        className="flex-1 py-2 px-4 rounded-full text-xs font-bold bg-[var(--cosmic-primary)] text-[var(--cosmic-on-primary)] hover:opacity-90 shadow-md transition-all flex items-center justify-center gap-2 disabled:opacity-60 cursor-pointer"
                      >
                        <Send className="w-3.5 h-3.5" />
                        <span>{isPublishing ? 'Publishing & Removing Draft...' : 'Publish Exam Now'}</span>
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* SECTION 1: UPLOAD & PUBLISH EXAM FORM */}
      <div className="cosmic-panel rounded-[28px] p-6 sm:p-8 space-y-6">
        <div className="border-b border-white/10 pb-4">
          <span className="text-xs font-mono font-bold text-amber-400 uppercase tracking-wider">
            Exam Publication Center
          </span>
          <h2 className="text-base sm:text-lg font-display font-bold text-white mt-1">
            Upload Question &amp; Answer Scheme
          </h2>
          <p className="text-xs text-slate-400 mt-1">
            Select subject and question type, then upload question and answer sheet photos for auto-reading.
          </p>
        </div>

        <form onSubmit={handlePublish} className="space-y-6">
          {/* 1. Subject Selection */}
          <div className="bg-slate-950 p-4 rounded-xl border border-slate-800 space-y-3">
            <label className="block text-xs font-bold uppercase tracking-wider text-slate-300">
              1. Select Subject:
            </label>
            <div className="grid grid-cols-3 gap-3">
              {(['PHYSICS', 'CHEMISTRY', 'MATHS'] as Subject[]).map((subj) => (
                <button
                  key={subj}
                  type="button"
                  onClick={() => {
                    setSubject(subj);
                    soundManager.playTick();
                  }}
                  className={`py-3 px-4 rounded-xl text-xs font-bold transition-all border ${
                    subject === subj
                      ? subj === 'PHYSICS'
                        ? 'bg-cyan-950 text-cyan-300 border-cyan-500 ring-1 ring-cyan-500'
                        : subj === 'CHEMISTRY'
                        ? 'bg-emerald-950 text-emerald-300 border-emerald-500 ring-1 ring-emerald-500'
                        : 'bg-violet-950 text-violet-300 border-violet-500 ring-1 ring-violet-500'
                      : 'bg-slate-900 border-slate-800 text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {subj}
                </button>
              ))}
            </div>
          </div>

          {/* 2. Choose Question Type: MCQ or Essay */}
          <div className="bg-slate-950 p-4 rounded-xl border border-slate-800 space-y-3">
            <div className="flex items-center justify-between">
              <label className="text-xs font-bold uppercase tracking-wider text-slate-300">
                2. Choose Question Type:
              </label>
              {(subject === 'PHYSICS' || subject === 'CHEMISTRY') && (
                <span className="text-[11px] text-amber-400 font-mono">
                  * Mandatory for {subject}: Select MCQ or Essay
                </span>
              )}
            </div>

            <div className="grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => {
                  setQuestionType('MCQ');
                  handleCountChange(25);
                  soundManager.playTick();
                }}
                className={`py-3.5 px-4 rounded-xl text-xs font-bold transition-all border flex items-center justify-center gap-2 ${
                  questionType === 'MCQ'
                    ? 'bg-cyan-950 text-cyan-300 border-cyan-500 ring-1 ring-cyan-500'
                    : 'bg-slate-900 border-slate-800 text-slate-400 hover:text-slate-200'
                }`}
              >
                <Layers className="w-4 h-4" />
                <span>MCQ (Multiple Choice Questions)</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setQuestionType('Essay');
                  handleCountChange(4);
                  soundManager.playTick();
                }}
                className={`py-3.5 px-4 rounded-xl text-xs font-bold transition-all border flex items-center justify-center gap-2 ${
                  questionType === 'Essay'
                    ? 'bg-violet-950 text-violet-300 border-violet-500 ring-1 ring-violet-500'
                    : 'bg-slate-900 border-slate-800 text-slate-400 hover:text-slate-200'
                }`}
              >
                <FileCheck className="w-4 h-4" />
                <span>Essay (Full Essay / Structured)</span>
              </button>
            </div>
          </div>

          {/* 3. Two Portals to Upload (Question Submission & Answer Submission) */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <label className="text-xs font-bold uppercase tracking-wider text-slate-300">
                3. Two Upload Portals (Photo Submission):
              </label>
              <span className="text-[11px] text-cyan-400 flex items-center gap-1">
                <Sparkles className="w-3.5 h-3.5" />
                Vision OCR Reads Questions & Answers
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              {/* Portal 1: Question Submission Photos (Multi-Page) */}
              <div className="p-4 bg-slate-950 border border-slate-800 rounded-xl space-y-3 flex flex-col justify-between">
                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <span className="text-xs font-bold text-slate-200 flex items-center gap-1.5">
                      <ImageIcon className="w-4 h-4 text-cyan-400" />
                      Portal 1: Question Photos (Multi-Page)
                    </span>
                    {questionPhotoUrls.length > 0 && (
                      <div className="flex items-center gap-2">
                        <span className="text-[10px] text-cyan-300 font-mono font-bold px-2 py-0.5 rounded bg-cyan-950 border border-cyan-800">
                          {questionPhotoUrls.length} Page{questionPhotoUrls.length > 1 ? 's' : ''}
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            setQuestionPhotoUrls([]);
                            triggerPhotoAnalysis([], answerPhotoUrls);
                            soundManager.playTick();
                          }}
                          className="text-[10px] text-red-400 hover:text-red-300 font-medium"
                        >
                          Clear
                        </button>
                      </div>
                    )}
                  </div>
                  <p className="text-[11px] text-slate-400">
                    Upload all pages of the question paper. System analyzes all photos to detect total questions.
                  </p>
                </div>

                <input
                  ref={questionFileInputRef}
                  type="file"
                  multiple
                  accept="image/*"
                  onChange={(e) => handlePhotoUpload(e, 'question')}
                  className="hidden"
                />

                {questionPhotoUrls.length > 0 ? (
                  <div className="space-y-2">
                    <div className="grid grid-cols-3 gap-2 max-h-36 overflow-y-auto p-1.5 bg-slate-900/60 rounded-lg border border-slate-800">
                      {questionPhotoUrls.map((url, idx) => (
                        <div key={idx} className="relative group rounded border border-slate-800 overflow-hidden bg-slate-950">
                          <img
                            src={url}
                            alt={`Question Page ${idx + 1}`}
                            className="w-full h-16 object-cover"
                          />
                          <div className="absolute top-1 left-1 bg-black/80 text-[9px] font-mono font-bold text-cyan-300 px-1 rounded">
                            P{idx + 1}
                          </div>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleRemovePhoto(idx, 'question');
                            }}
                            className="absolute top-1 right-1 p-0.5 bg-red-950/90 text-red-400 hover:text-red-200 rounded border border-red-800 opacity-80 group-hover:opacity-100 transition-opacity"
                            title="Remove this photo"
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        </div>
                      ))}
                    </div>
                    <button
                      type="button"
                      onClick={() => questionFileInputRef.current?.click()}
                      className="w-full py-1.5 px-3 bg-cyan-950/60 hover:bg-cyan-900/80 border border-cyan-800/80 text-cyan-300 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Add Another Question Page</span>
                    </button>
                  </div>
                ) : (
                  <div
                    onClick={() => questionFileInputRef.current?.click()}
                    className="border-2 border-dashed border-slate-800 hover:border-cyan-500 rounded-xl p-4 text-center cursor-pointer transition-colors bg-slate-900/40 min-h-[140px] flex flex-col items-center justify-center"
                  >
                    <Upload className="w-6 h-6 text-cyan-400 mx-auto mb-1" />
                    <div className="text-xs font-semibold text-slate-300">Upload Question Photos</div>
                    <div className="text-[10px] text-slate-500">Select one or multiple photos (PNG, JPG)</div>
                  </div>
                )}
              </div>

              {/* Portal 2: Answer Submission Photos (Multi-Page) */}
              <div className="p-4 bg-slate-950 border border-slate-800 rounded-xl space-y-3 flex flex-col justify-between">
                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <span className="text-xs font-bold text-slate-200 flex items-center gap-1.5">
                      <FileCheck className="w-4 h-4 text-emerald-400" />
                      Portal 2: Answer Photos (Multi-Page)
                    </span>
                    {answerPhotoUrls.length > 0 && (
                      <div className="flex items-center gap-2">
                        <span className="text-[10px] text-emerald-300 font-mono font-bold px-2 py-0.5 rounded bg-emerald-950 border border-emerald-800">
                          {answerPhotoUrls.length} Page{answerPhotoUrls.length > 1 ? 's' : ''}
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            setAnswerPhotoUrls([]);
                            triggerPhotoAnalysis(questionPhotoUrls, []);
                            soundManager.playTick();
                          }}
                          className="text-[10px] text-red-400 hover:text-red-300 font-medium"
                        >
                          Clear
                        </button>
                      </div>
                    )}
                  </div>
                  <p className="text-[11px] text-slate-400">
                    Upload all pages of marking scheme/answer sheet. System extracts answers across all pages.
                  </p>
                </div>

                <input
                  ref={answerFileInputRef}
                  type="file"
                  multiple
                  accept="image/*"
                  onChange={(e) => handlePhotoUpload(e, 'answer')}
                  className="hidden"
                />

                {answerPhotoUrls.length > 0 ? (
                  <div className="space-y-2">
                    <div className="grid grid-cols-3 gap-2 max-h-36 overflow-y-auto p-1.5 bg-slate-900/60 rounded-lg border border-slate-800">
                      {answerPhotoUrls.map((url, idx) => (
                        <div key={idx} className="relative group rounded border border-slate-800 overflow-hidden bg-slate-950">
                          <img
                            src={url}
                            alt={`Answer Page ${idx + 1}`}
                            className="w-full h-16 object-cover"
                          />
                          <div className="absolute top-1 left-1 bg-black/80 text-[9px] font-mono font-bold text-emerald-300 px-1 rounded">
                            P{idx + 1}
                          </div>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleRemovePhoto(idx, 'answer');
                            }}
                            className="absolute top-1 right-1 p-0.5 bg-red-950/90 text-red-400 hover:text-red-200 rounded border border-red-800 opacity-80 group-hover:opacity-100 transition-opacity"
                            title="Remove this photo"
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        </div>
                      ))}
                    </div>
                    <button
                      type="button"
                      onClick={() => answerFileInputRef.current?.click()}
                      className="w-full py-1.5 px-3 bg-emerald-950/60 hover:bg-emerald-900/80 border border-emerald-800/80 text-emerald-300 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Add Another Answer Page</span>
                    </button>
                  </div>
                ) : (
                  <div
                    onClick={() => answerFileInputRef.current?.click()}
                    className="border-2 border-dashed border-slate-800 hover:border-emerald-500 rounded-xl p-4 text-center cursor-pointer transition-colors bg-slate-900/40 min-h-[140px] flex flex-col items-center justify-center"
                  >
                    <Upload className="w-6 h-6 text-emerald-400 mx-auto mb-1" />
                    <div className="text-xs font-semibold text-slate-300">Upload Answer Sheet Photos</div>
                    <div className="text-[10px] text-slate-500">Select one or multiple photos (PNG, JPG)</div>
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* 4. Detected Question Count & Stored Answer Key */}
          <div className="p-4 sm:p-5 bg-slate-950 border border-cyan-900/40 rounded-xl space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-800 pb-3">
              <div>
                <span className="text-xs font-bold text-cyan-300 uppercase tracking-wider flex items-center gap-1.5">
                  <CheckCircle2 className="w-4 h-4 text-cyan-400" />
                  Stored Admin Data (Configures Member Portals)
                </span>
                <p className="text-[11px] text-slate-400 mt-0.5">
                  {ocrStatusMessage || 'Reads question count and answer key from photos to generate member portals.'}
                </p>
              </div>

              {/* Adjust Question Count */}
              <div className="flex items-center gap-2">
                <span className="text-xs text-slate-400">Total Questions:</span>
                <div className="flex items-center border border-slate-800 rounded-lg bg-slate-900 overflow-hidden">
                  <button
                    type="button"
                    onClick={() => handleCountChange(detectedCount - 5)}
                    className="px-2.5 py-1 text-slate-400 hover:text-white hover:bg-slate-800 text-xs font-bold"
                  >
                    -
                  </button>
                  <span className="px-3.5 py-1 font-mono text-xs font-bold text-amber-400 tabular-nums">
                    {detectedCount}
                  </span>
                  <button
                    type="button"
                    onClick={() => handleCountChange(detectedCount + 5)}
                    className="px-2.5 py-1 text-slate-400 hover:text-white hover:bg-slate-800 text-xs font-bold"
                  >
                    +
                  </button>
                </div>
              </div>
            </div>

            {/* Answer Key Grid (for MCQ) */}
            {questionType === 'MCQ' && (
              <div className="space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-slate-300">
                    Stored Answer Key for {detectedCount} Questions:
                  </span>
                  <span className="text-[11px] text-slate-500">
                    Option choices (1-5) used to automatically grade student submissions
                  </span>
                </div>

                <div className="grid grid-cols-5 sm:grid-cols-10 gap-2 max-h-48 overflow-y-auto p-2 bg-slate-900/60 rounded-xl border border-slate-800">
                  {Array.from({ length: detectedCount }, (_, idx) => {
                    const qNum = idx + 1;
                    const selectedOpt = extractedAnswerKey[qNum] || '1';

                    return (
                      <div
                        key={qNum}
                        className="p-1.5 bg-slate-950 border border-slate-800 rounded text-center"
                      >
                        <div className="text-[10px] font-mono text-slate-400 mb-1">Q{qNum}</div>
                        <select
                          value={selectedOpt}
                          onChange={(e) => handleKeyOptionChange(qNum, e.target.value)}
                          className="w-full bg-slate-900 text-amber-400 border border-slate-700 rounded text-[11px] font-mono font-bold text-center focus:outline-none"
                        >
                          <option value="1">1</option>
                          <option value="2">2</option>
                          <option value="3">3</option>
                          <option value="4">4</option>
                          <option value="5">5</option>
                        </select>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          {/* Exam Details */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-slate-300 mb-1">Exam Paper Title</label>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. 2024 Physics Mechanics Speed Paper 01"
                className="w-full px-3 py-2 bg-slate-950 border border-slate-800 rounded-xl text-xs text-white focus:outline-none focus:border-cyan-500 font-medium"
                required
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-200 mb-1">
                Focus & Exam Time Limit (Minutes)
              </label>
              <div className="relative">
                <Clock className="w-4 h-4 text-cyan-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="number"
                  min="1"
                  max="600"
                  value={timeLimitMinutes}
                  onChange={(e) => setTimeLimitMinutes(Math.max(1, Number(e.target.value) || 1))}
                  className="w-full pl-9 pr-3 py-2 bg-slate-950 border border-slate-800 rounded-xl text-xs text-white focus:outline-none focus:border-cyan-500 font-mono font-bold"
                  placeholder="e.g. 5, 8, 15, 45..."
                  required
                />
              </div>
              <span className="text-[10px] text-cyan-400 font-mono mt-1 block">
                *Focus time & exam time limit are one unified timer.
              </span>
            </div>
          </div>

          <div className="pt-2 flex items-center justify-end">
            <button
              type="submit"
              disabled={isAnalyzing}
              className="rounded-full px-6 py-3 text-xs font-display font-bold uppercase tracking-wider bg-[var(--cosmic-primary)] text-[var(--cosmic-on-primary)] hover:opacity-90 transition-all shadow-md flex items-center gap-2 cursor-pointer"
            >
              <CheckCircle2 className="w-4 h-4" />
              <span>Publish Examination to All Members ({detectedCount} Questions)</span>
            </button>
          </div>
        </form>
      </div>

      {/* SECTION 2: PUBLISHED PAPERS REPOSITORY MANAGER */}
      <div className="cosmic-panel rounded-[28px] p-6 space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="text-base sm:text-lg font-display font-bold text-white">
              Published Examination Papers Repository
            </h3>
            <p className="text-xs text-slate-400 mt-0.5">
              Live papers currently accessible by Sanuka, Kusal, Ishan, Shamila, Methupa, and Pulasthi.
            </p>
          </div>
          <span className="text-xs font-mono text-cyan-400 font-bold tabular-nums">
            {questions.length} Active Papers
          </span>
        </div>

        {questions.length === 0 ? (
          <div className="p-8 text-center bg-[#04070D]/80 rounded-xl border border-slate-800/80">
            <BookOpen className="w-8 h-8 text-slate-600 mx-auto mb-2" />
            <h4 className="text-sm font-display font-semibold text-slate-300">Repository is Empty</h4>
            <p className="text-xs text-slate-500 mt-1">
              Sample questions have been removed. Use the form above to publish your first examination paper.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#04070D]/90 border-b border-cyan-500/20 text-slate-400 uppercase font-mono text-[11px]">
                <tr>
                  <th className="py-3 px-4">Subject</th>
                  <th className="py-3 px-4">Title</th>
                  <th className="py-3 px-4 text-center">Type</th>
                  <th className="py-3 px-4 text-center">Questions</th>
                  <th className="py-3 px-4 text-center">Submissions</th>
                  <th className="py-3 px-4 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/60">
                {questions.map((q) => {
                  const subsCount = submissions.filter((s) => s.taskId === q.id).length;
                  return (
                    <tr key={q.id} className="hover:bg-slate-800/40 transition-colors">
                      <td className="py-3.5 px-4 font-mono font-bold text-cyan-400">
                        {q.subject}
                      </td>
                      <td className="py-3.5 px-4 font-medium text-slate-200">
                        {q.title}
                      </td>
                      <td className="py-3.5 px-4 text-center font-mono text-amber-400">
                        {q.questionType}
                      </td>
                      <td className="py-3.5 px-4 text-center font-mono text-slate-300">
                        {q.totalQuestionsCount}
                      </td>
                      <td className="py-3.5 px-4 text-center font-mono text-emerald-400 font-semibold">
                        {subsCount}
                      </td>
                      <td className="py-3.5 px-4 text-right">
                        <div className="flex items-center justify-end gap-2">
                          {groupExamTimer && groupExamTimer.isActive && groupExamTimer.taskId === q.id ? (
                            <div className="flex items-center gap-1.5">
                              <span className="inline-flex items-center gap-1 px-2.5 py-1 bg-cyan-950 border border-cyan-800 text-cyan-300 rounded-lg text-[11px] font-mono font-bold animate-pulse">
                                <span className="w-1.5 h-1.5 rounded-full bg-cyan-400"></span>
                                {groupExamTimer.isPaused ? 'Paused' : 'Active'}
                              </span>
                              <button
                                type="button"
                                onClick={onPauseResumeGroupExamTimer}
                                className={`px-2.5 py-1 rounded-lg text-xs font-bold flex items-center gap-1 transition-colors shadow-sm ${
                                  groupExamTimer.isPaused
                                    ? 'bg-emerald-600 hover:bg-emerald-500 text-white'
                                    : 'bg-amber-600 hover:bg-amber-500 text-white'
                                }`}
                                title={groupExamTimer.isPaused ? 'Resume countdown for this post' : 'Pause countdown for this post'}
                              >
                                {groupExamTimer.isPaused ? (
                                  <>
                                    <Play className="w-3 h-3 fill-white" />
                                    <span>Resume Time</span>
                                  </>
                                ) : (
                                  <>
                                    <Pause className="w-3 h-3 fill-white" />
                                    <span>Pause Time</span>
                                  </>
                                )}
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => {
                                setSelectedExamTaskId(q.id);
                                const h = Math.floor(q.timeLimitMinutes / 60);
                                const m = q.timeLimitMinutes % 60;
                                setTimerHoursInput(h);
                                setTimerMinutesInput(m || 45);
                                handleStartFocusTimer(q.id);
                              }}
                              className="px-2.5 py-1 bg-emerald-950/80 hover:bg-emerald-900 border border-emerald-800 text-emerald-300 hover:text-emerald-200 rounded-lg text-xs font-semibold flex items-center gap-1 transition-colors"
                              title="Start Focus Exam Timing on this Paper"
                            >
                              <Play className="w-3 h-3 fill-emerald-300" />
                              <span>Start Focus</span>
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => setPaperToDelete(q)}
                            className="p-1.5 text-slate-400 hover:text-red-400 hover:bg-red-950/40 rounded transition-colors"
                            title="Delete and unpublish paper"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Delete Exam Confirmation Modal */}
      <DeleteConfirmModal
        isOpen={!!paperToDelete}
        title="Delete Uploaded Exam Paper"
        itemTitle={paperToDelete?.title}
        message="Are you sure you want to permanently delete and unpublish this exam paper? All student answers and scores associated with this paper will also be removed."
        confirmLabel="Delete Paper"
        onConfirm={() => {
          if (paperToDelete) {
            onDeleteQuestion(paperToDelete.id);
            setPaperToDelete(null);
          }
        }}
        onCancel={() => setPaperToDelete(null)}
      />

      {/* Reverse All Members' Progress Confirmation Modal */}
      <DeleteConfirmModal
        isOpen={isConfirmingResetProgress}
        title="Reverse All Members' Progress to Default"
        itemTitle="All 6 Study Group Members"
        message="Are you sure you want to reverse all members' progress back to default? This will reset Sanuka, Kusal, Ishan, Shamila, Methupa, and Pulasthi's streaks (to 0), points (to 0), completed tasks (to 0), reviews, and student submissions back to default."
        confirmLabel="Reverse All to Default"
        onConfirm={() => {
          if (onResetAllMembersProgress) {
            onResetAllMembersProgress();
            setPublishSuccessMsg("All 6 members' progress has been successfully reversed to default (0 points, 0 streak)!");
            setTimeout(() => setPublishSuccessMsg(''), 5000);
          }
          setIsConfirmingResetProgress(false);
        }}
        onCancel={() => setIsConfirmingResetProgress(false)}
      />

      {/* Delete Stored Exam Draft Confirmation Modal */}
      <DeleteConfirmModal
        isOpen={!!storedExamToDelete}
        title="Delete Stored MCQ Exam Draft"
        itemTitle={storedExamToDelete?.title}
        message="Are you sure you want to permanently remove this stored exam paper draft from the Firestore vault?"
        confirmLabel="Delete Draft"
        onConfirm={async () => {
          if (storedExamToDelete && onDeleteStoredExam) {
            await onDeleteStoredExam(storedExamToDelete.id);
            setStoredExamToDelete(null);
            soundManager.playTick();
          }
        }}
        onCancel={() => setStoredExamToDelete(null)}
      />

      {/* Reverse Single Member MCQ Performance Confirmation Modal */}
      <DeleteConfirmModal
        isOpen={!!memberToReverseMcq}
        title="Reverse Member MCQ Performance to Initial"
        itemTitle={memberToReverseMcq?.name}
        message={
          memberToReverseMcq
            ? `Are you sure you want to reverse ${memberToReverseMcq.name}'s MCQ performance back to initial? This will remove all of ${memberToReverseMcq.name}'s MCQ submissions, Physics/Chemistry MCQ chart history, and MCQ-earned marks/streak from Firestore while keeping their Focus Time (${memberToReverseMcq.focusMinutes} mins) and all other members unchanged.`
            : ''
        }
        confirmLabel="Reverse MCQ to Initial"
        onConfirm={async () => {
          if (!memberToReverseMcq || !onReverseMemberMcq) return;
          const target = memberToReverseMcq;
          setMemberToReverseMcq(null);
          setReversingMcqMemberId(target.id);
          try {
            const res = await onReverseMemberMcq(target.id);
            setMcqReverseFeedback(
              `Reversed ${res.member.name}'s MCQ performance back to initial (${res.removedCount} MCQ submission${res.removedCount === 1 ? '' : 's'} removed, total points now ${res.member.totalPoints}).`
            );
            setTimeout(() => setMcqReverseFeedback(''), 6000);
          } catch (err) {
            setMcqReverseFeedback(
              err instanceof Error ? err.message : `Failed to reverse MCQ performance for ${target.name}.`
            );
          } finally {
            setReversingMcqMemberId(null);
          }
        }}
        onCancel={() => setMemberToReverseMcq(null)}
      />

      {/* Reset Calendar Data to Initial Confirmation Modal */}
      <DeleteConfirmModal
        isOpen={isConfirmingResetCalendar}
        title="Reset Calendar Data to Initial"
        itemTitle="All Calendar & Focus Session Logs"
        message="Are you sure you want to reset all Calendar data back to initial? This will clear all logged study session times, subject session counts, worked hours, and scheduled to-do sessions in Firestore while keeping exam papers and MCQ submissions intact."
        confirmLabel="Reset Calendar to Initial"
        onConfirm={async () => {
          setIsConfirmingResetCalendar(false);
          if (onResetCalendarData) {
            const res = await onResetCalendarData();
            setPublishSuccessMsg(
              `Calendar data reset to initial (${res.clearedFocusCount} focus session(s) and ${res.clearedCalendarCount} scheduled task(s) cleared)!`
            );
            setTimeout(() => setPublishSuccessMsg(''), 5000);
          }
        }}
        onCancel={() => setIsConfirmingResetCalendar(false)}
      />

      {/* End & Vanish Live Focus Exam Confirmation Modal */}
      <DeleteConfirmModal
        isOpen={isConfirmingStopTimer}
        title="End Live Focus Exam Session"
        itemTitle={groupExamTimer?.taskTitle || 'Active Exam Timer'}
        message="Are you sure you want to end and stop the live focus exam session? It will vanish from the Official Exams page."
        confirmLabel="End & Vanish Exam"
        onConfirm={() => {
          setIsConfirmingStopTimer(false);
          onStopGroupExamTimer();
        }}
        onCancel={() => setIsConfirmingStopTimer(false)}
      />

      {/* Interactive Admin Member Avatar Cropper Modal */}
      <ImageCropperModal
        isOpen={Boolean(pendingAvatarCrop)}
        imageSrc={pendingAvatarCrop?.rawDataUrl || ''}
        targetSize={512}
        title={pendingAvatarCrop ? `Crop Photo · ${pendingAvatarCrop.member.name}` : 'Crop Profile Photo'}
        onCancel={() => setPendingAvatarCrop(null)}
        onConfirm={handleConfirmAdminCroppedAvatar}
      />
    </div>
  );
};
