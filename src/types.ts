export type MemberName = string;

export type HubTab =
  | 'questions'
  | 'reviews'
  | 'leaderboard'
  | 'drivers'
  | 'calendar'
  | 'investing'
  | 'timer'
  | 'admin';

export type F1TeamId =
  | 'green'
  | 'mercedes'
  | 'ferrari'
  | 'redbull'
  | 'mclaren'
  | 'racingbulls'
  | 'alpine';

export type Subject = 'PHYSICS' | 'CHEMISTRY' | 'MATHS';

export type QuestionType = 'MCQ' | 'Essay';

export type QuestionCategory = 'MCQ Paper' | 'Essay' | 'Structured Essay' | 'Past Paper Practice';

export interface Member {
  id: string;
  name: MemberName;
  username: string;
  avatarColor: string;
  avatarInitials: string;
  avatarUrl?: string;
  favoriteTeam?: F1TeamId;
  uiTheme?: 'dark' | 'light';
  showDriveHud?: boolean;
  streak: number; // Stored as a pure number (NOT days)
  streakDays?: number; // Kept for backwards compatibility
  totalPoints: number;
  tasksCompleted: number;
  reviewsGiven: number;
  focusMinutes: number;
  specialty: string;
  roleTitle: string;
  isOnline?: boolean;
  lastActive?: string;
}

export interface AdminCredentials {
  id: string;
  username: string;
  passwordHash?: string;
  role: string;
  name?: string;
  UARC?: string; // Legacy display metadata
}

export interface TrustedAdminDevice {
  deviceId: string;
  fingerprint: string;
  deviceName: string;
  enrolledByUid: string;
  enrolledAt: string;
  lastVerifiedAt?: string;
  lastSeenIp?: string;
}

export interface MarkingSection {
  id: string;
  sectionTitle: string;
  description: string;
  maxMarks: number;
  modelAnswerSnippet: string;
}

export interface QuestionTask {
  id: string;
  title: string;
  subject: Subject;
  questionType: QuestionType; // 'MCQ' or 'Essay'
  category: QuestionCategory;
  sourceExam: string;
  timeLimitMinutes: number; // Unified Focus & Exam Time Limit (Focus time and Exam time limit are one)
  totalMarks: number;
  problemStatement: string;
  subQuestions: string[];
  keyFormulae: string[];
  markingScheme: MarkingSection[];
  authorId: string; // 'ADMIN' or member ID
  createdAt: string;
  difficulty: 'Moderate' | 'Challenging' | 'Advanced';

  // Admin Photo Upload & OCR Extracted Metadata (Supports Single & Multiple Photos)
  isAdminUpload?: boolean;
  questionPhotoUrl?: string; // Photo of question submission (first page)
  questionPhotoUrls?: string[]; // Multiple photos of question submission (all pages)
  answerPhotoUrl?: string; // Photo of answer submission (first page)
  answerPhotoUrls?: string[]; // Multiple photos of answer submission (all pages)
  totalQuestionsCount: number; // Stored question count read from photo (e.g. 25, 50)
  mcqAnswerKey?: Record<number, string>; // Only populated for Admin or after submission

  // Timed Session and Expiration
  expiresAtTimestamp?: number; // epoch ms when post expires and becomes invisible
  isExpired?: boolean; // marked true when given time is up
  isPaused?: boolean; // true when post countdown is paused by admin
  pausedRemainingSeconds?: number;
  hasOverflowPages?: boolean; // true if multi-page photos are stored in /pages subcollection
}

export interface StoredExam {
  id: string;
  title: string;
  subject: Subject;
  questionType: 'MCQ';
  sourceExam: string;
  timeLimitMinutes: number;
  totalMarks: number;
  totalQuestionsCount: number; // 1 to 50
  questionPhotoUrls: string[];
  mcqAnswerKey: Record<number, string>;
  createdAt: string;
  pageCount?: number;
}

export interface WakeUpConfig {
  wakeUpTimeSLST: string; // e.g. "05:00" or "05:30" (24-hour Sri Lankan Time format HH:mm, Asia/Colombo UTC+05:30)
  wakeUpTimeUTC?: string; // backwards compatibility
  isPenaltyActive: boolean; // whether marks reduction is actively running
  lastDeductionTimestamp?: number; // timestamp of last 10s deduction
  deductionsPerMember: Record<string, number>; // memberId -> total deducted points in current session
  stoppedByAdmin?: boolean; // if admin manually stopped it
  sessionStartedAt?: number;
  autoCheckEnabled?: boolean; // whether auto wake up time checking is enabled
  lastEvaluatedDate?: string; // date string YYYY-MM-DD (Sri Lankan date)
  isDeactivated?: boolean; // whether wake up time is completely deactivated
}

export interface PeerReviewSectionMark {
  sectionId: string;
  awardedMarks: number;
  comment: string;
}

export interface PeerReview {
  id: string;
  submissionId: string;
  reviewerId: string;
  reviewedAt: string;
  sectionMarks: PeerReviewSectionMark[];
  totalScore: number;
  overallFeedback: string;
  improvementTip: string;
}

export interface Submission {
  id: string;
  taskId: string;
  studentId: string;
  ownerUid?: string;
  submittedAt: string;
  answerContent: string;
  finalAnswers: string;
  durationMinutesSpent: number;
  attachedNotesName?: string;
  status: 'Pending Review' | 'Reviewed';
  reviews: PeerReview[];

  // Dynamic Member Submission Data
  mcqAnswers?: Record<number, string>; // Student's chosen answers: {1: '2', 2: '4'}
  mcqScore?: number; // Number of correct answers
  mcqTotal?: number; // Total MCQ questions
  memberAnswerPhotoUrl?: string; // Photo uploaded by member of their paper
}

export interface FocusSession {
  id: string;
  memberId: string;
  ownerUid?: string;
  subject: Subject;
  durationMinutes: number;
  topicNotes: string;
  completedAt: string;
}

export interface StudyGoal {
  id: string;
  memberId: string;
  subject: Subject;
  title: string;
  isCompleted: boolean;
  dueDate: string;
}

export interface GroupExamTimer {
  taskId: string;
  taskTitle: string;
  subject: Subject;
  questionType?: QuestionType;
  totalQuestionsCount?: number;
  totalDurationSeconds: number;
  startedAtTimestamp: number;
  expiresAtTimestamp: number;
  isActive: boolean;
  isPaused?: boolean;
  pausedRemainingSeconds?: number;
  isFocusTimer?: boolean;
}

export interface CalendarSession {
  id: string;
  title: string;
  subject: Subject;
  date: string; // YYYY-MM-DD (SLST)
  startTime: string; // HH:mm
  durationMinutes: number;
  completed: boolean;
  completedBy?: string;
  completedAt?: string;
  createdBy: string;
  ownerUid?: string;
  createdAt: string;
  notes?: string;
}

export type InvestmentCategory =
  | 'Stocks & ETFs'
  | 'Fixed Deposits & T-Bills'
  | 'Unit Trusts'
  | 'Crypto'
  | 'Cash Reserve';

export type InvestmentCurrency = 'LKR' | 'USD';

export interface InvestmentPosition {
  id: string;
  ownerUid: string;
  memberId: string;
  name: string;
  ticker?: string;
  category: InvestmentCategory;
  currency: InvestmentCurrency;
  investedAmount: number;
  currentValue: number;
  annualYieldPct: number;
  notes?: string;
  createdAt: string;
  updatedAt: string;
}

