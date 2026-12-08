import React, { useEffect, useMemo, useState } from 'react';
import { CalendarSession, FocusSession, Member, Subject } from '../types.ts';
import {
  Calendar as CalendarIcon,
  CheckCircle2,
  CheckSquare,
  ChevronLeft,
  ChevronRight,
  Clock,
  Flame,
  LayoutGrid,
  List,
  Orbit,
  Plus,
  Square,
  Timer,
  Trash2,
  Trophy,
} from 'lucide-react';
import { getSriLankanTime, format12Hour } from '../utils/time.ts';
import { PageTitleCard } from './PageTitleCard.tsx';

interface CalendarViewProps {
  members: Member[];
  focusSessions: FocusSession[];
  calendarSessions: CalendarSession[];
  activeMember: Member;
  isAdminAuth: boolean;
  onCreateCalendarSession: (session: CalendarSession) => Promise<void>;
  onToggleCalendarSession: (sessionId: string, completed: boolean) => Promise<void>;
  onDeleteCalendarSession: (sessionId: string) => Promise<void>;
}

interface DeduplicatedFocusSlot {
  key: string;
  date: string;
  time: string;
  subject: Subject;
  durationMinutes: number;
  topicNotes: string;
  participantNames: string[];
}

const MONTH_NAMES = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

const SHORT_MONTHS = [
  'JAN',
  'FEB',
  'MAR',
  'APR',
  'MAY',
  'JUN',
  'JUL',
  'AUG',
  'SEP',
  'OCT',
  'NOV',
  'DEC',
];

const WEEKDAYS = ['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'];

function formatMinutesAsHours(mins: number): string {
  const safe = Math.max(0, Math.round(mins));
  const h = Math.floor(safe / 60);
  const m = safe % 60;
  return `${h}h ${String(m).padStart(2, '0')}m`;
}

function getSubjectAllocation(subject: Subject) {
  if (subject === 'PHYSICS') {
    return {
      code: 'PHY',
      label: 'PHYSICS · SECTOR 01',
      badgeCls: 'bg-[var(--cosmic-primary)] text-[var(--cosmic-on-primary)] border-[var(--cosmic-primary)]',
      barCls: 'bg-[var(--cosmic-primary)]',
      dotCls: 'bg-zinc-300',
      textCls: 'text-white',
    };
  }
  if (subject === 'CHEMISTRY') {
    return {
      code: 'CHE',
      label: 'CHEMISTRY · SECTOR 02',
      badgeCls: 'bg-[var(--cosmic-primary)] text-[var(--cosmic-on-primary)] border-[var(--cosmic-primary)]',
      barCls: 'bg-zinc-400',
      dotCls: 'bg-zinc-400',
      textCls: 'text-zinc-300',
    };
  }
  return {
    code: 'MAT',
    label: 'MATHS · SECTOR 03',
    badgeCls: 'bg-[var(--cosmic-primary)] text-[var(--cosmic-on-primary)] border-[var(--cosmic-primary)]',
    barCls: 'bg-zinc-500',
    dotCls: 'bg-zinc-500',
    textCls: 'text-zinc-400',
  };
}

export const CalendarView: React.FC<CalendarViewProps> = ({
  members,
  focusSessions,
  calendarSessions,
  activeMember,
  isAdminAuth,
  onCreateCalendarSession,
  onToggleCalendarSession,
  onDeleteCalendarSession,
}) => {
  // Live Sri Lankan clock tick for Exam Horizon Countdown
  const [nowTick, setNowTick] = useState<number>(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNowTick(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);

  const slstNow = useMemo(() => getSriLankanTime(new Date(nowTick)), [nowTick]);
  const todayDateStr = slstNow.dateStr;

  const [initialYear, initialMonth] = todayDateStr.split('-').map((n) => parseInt(n, 10));
  const [viewYear, setViewYear] = useState<number>(initialYear || 2027);
  const [viewMonthIndex, setViewMonthIndex] = useState<number>((initialMonth || 11) - 1);
  const [selectedDate, setSelectedDate] = useState<string>(todayDateStr);
  const [calendarDisplayMode, setCalendarDisplayMode] = useState<'grid' | 'rounds'>('grid');

  // Study Mission Plan Form State
  const [todoTitle, setTodoTitle] = useState<string>('');
  const [todoSubject, setTodoSubject] = useState<Subject>('PHYSICS');
  const [todoStartTime, setTodoStartTime] = useState<string>('19:00');
  const [todoDurationMinutes, setTodoDurationMinutes] = useState<number>(60);
  const [todoFilterMode, setTodoFilterMode] = useState<'day' | 'month'>('day');
  const [isSubmittingTodo, setIsSubmittingTodo] = useState<boolean>(false);
  const [todoError, setTodoError] = useState<string>('');

  // --- 1. DAYS TO BATTLE COUNTDOWN (NEXT JULY 01 IN SLST) ---
  const battleCountdown = useMemo(() => {
    const [y, m, d] = todayDateStr.split('-').map((n) => parseInt(n, 10));
    const currentYear = y || 2027;
    const currentMonth = m || 11;
    const currentDay = d || 15;

    const targetYear =
      currentMonth < 7 || (currentMonth === 7 && currentDay <= 1) ? currentYear : currentYear + 1;

    const todayUtcMs = Date.UTC(currentYear, currentMonth - 1, currentDay);
    const targetUtcMs = Date.UTC(targetYear, 6, 1);
    const daysRemaining = Math.max(0, Math.round((targetUtcMs - todayUtcMs) / 86400000));

    const hNow = parseInt(slstNow.hour, 10) || 0;
    const mNow = parseInt(slstNow.minute, 10) || 0;
    const sNow = parseInt(slstNow.second, 10) || 0;
    const secondsIntoDay = hNow * 3600 + mNow * 60 + sNow;
    const secondsLeftToday = Math.max(0, 86400 - secondsIntoDay);
    const hrsLeft = Math.floor(secondsLeftToday / 3600) % 24;
    const minsLeft = Math.floor((secondsLeftToday % 3600) / 60);
    const secsLeft = secondsLeftToday % 60;

    return {
      targetYear,
      daysRemaining,
      hrsLeft: String(hrsLeft).padStart(2, '0'),
      minsLeft: String(minsLeft).padStart(2, '0'),
      secsLeft: String(secsLeft).padStart(2, '0'),
    };
  }, [todayDateStr, slstNow.hour, slstNow.minute, slstNow.second]);

  const viewYearMonth = `${viewYear}-${String(viewMonthIndex + 1).padStart(2, '0')}`;

  // --- 2. TOTAL WORKED HOURS (HIGHEST SINGLE MEMBER'S WORKED TIME — DO NOT SUM ALL MEMBERS) ---
  const monthWorkedStats = useMemo(() => {
    const memberMinutesMap: Record<string, number> = {};
    members.forEach((m) => {
      memberMinutesMap[m.id] = 0;
    });

    focusSessions.forEach((fs) => {
      const fsMonth = String(fs.completedAt || '').slice(0, 7);
      if (fsMonth === viewYearMonth) {
        memberMinutesMap[fs.memberId] =
          (memberMinutesMap[fs.memberId] || 0) + (Number(fs.durationMinutes) || 0);
      }
    });

    let topMember: Member | null = null;
    let maxMinutes = 0;

    for (const m of members) {
      const mins = memberMinutesMap[m.id] || 0;
      if (mins > maxMinutes) {
        maxMinutes = mins;
        topMember = m;
      }
    }

    let overallPeakMember: Member | null = null;
    let overallMaxMinutes = 0;
    for (const m of members) {
      const mMins = Number(m.focusMinutes) || 0;
      if (mMins > overallMaxMinutes) {
        overallMaxMinutes = mMins;
        overallPeakMember = m;
      }
    }

    const perMemberWorked = members
      .map((m) => ({
        member: m,
        minutes: memberMinutesMap[m.id] || 0,
      }))
      .sort((a, b) => b.minutes - a.minutes);

    return {
      maxMinutes,
      topMember: topMember as Member | null,
      overallMaxMinutes,
      overallPeakMember: overallPeakMember as Member | null,
      perMemberWorked,
    };
  }, [members, focusSessions, viewYearMonth]);

  // --- 3. DEDUPLICATED FOCUS SESSIONS BY DAY & DAILY PEAK WORKED TIME ---
  const { focusSlotsByDate, dailyPeakMinutesByDate } = useMemo(() => {
    const slotsMap: Record<string, DeduplicatedFocusSlot[]> = {};
    const memberDayMinutes: Record<string, Record<string, number>> = {};

    focusSessions.forEach((fs) => {
      const completedStr = String(fs.completedAt || '');
      const dateStr = completedStr.slice(0, 10);
      if (!dateStr || dateStr.length !== 10) return;
      const timeStr = completedStr.slice(11, 16) || '00:00';
      const dur = Number(fs.durationMinutes) || 0;

      if (!memberDayMinutes[dateStr]) memberDayMinutes[dateStr] = {};
      memberDayMinutes[dateStr][fs.memberId] =
        (memberDayMinutes[dateStr][fs.memberId] || 0) + dur;

      const slotKey = `${dateStr}|${timeStr}|${fs.subject}|${dur}|${fs.topicNotes || ''}`;
      if (!slotsMap[dateStr]) slotsMap[dateStr] = [];
      const memberName =
        members.find((m) => m.id === fs.memberId)?.name || fs.memberId;

      const existingSlot = slotsMap[dateStr].find((s) => s.key === slotKey);
      if (existingSlot) {
        if (!existingSlot.participantNames.includes(memberName)) {
          existingSlot.participantNames.push(memberName);
        }
      } else {
        slotsMap[dateStr].push({
          key: slotKey,
          date: dateStr,
          time: timeStr,
          subject: fs.subject,
          durationMinutes: dur,
          topicNotes: fs.topicNotes || `${fs.subject} Stint`,
          participantNames: [memberName],
        });
      }
    });

    Object.keys(slotsMap).forEach((d) => {
      slotsMap[d].sort((a, b) => a.time.localeCompare(b.time));
    });

    const peakByDate: Record<string, number> = {};
    Object.entries(memberDayMinutes).forEach(([d, byMember]) => {
      peakByDate[d] = Math.max(0, ...Object.values(byMember));
    });

    return {
      focusSlotsByDate: slotsMap,
      dailyPeakMinutesByDate: peakByDate,
    };
  }, [focusSessions, members]);

  // --- 4. SCHEDULED TO-DO SESSIONS BY DATE & MONTH ---
  const scheduledByDate = useMemo(() => {
    const map: Record<string, CalendarSession[]> = {};
    calendarSessions.forEach((s) => {
      if (!map[s.date]) map[s.date] = [];
      map[s.date].push(s);
    });
    Object.keys(map).forEach((d) => {
      map[d].sort((a, b) => a.startTime.localeCompare(b.startTime));
    });
    return map;
  }, [calendarSessions]);

  const monthScheduledList = useMemo(() => {
    return calendarSessions
      .filter((s) => s.date.startsWith(viewYearMonth))
      .sort((a, b) => `${a.date} ${a.startTime}`.localeCompare(`${b.date} ${b.startTime}`));
  }, [calendarSessions, viewYearMonth]);

  const displayedTodoList =
    todoFilterMode === 'month'
      ? monthScheduledList
      : scheduledByDate[selectedDate] || [];

  const completedTodosMonthCount = monthScheduledList.filter((s) => s.completed).length;

  // --- 4b. SESSIONS DONE FOR EACH SUBJECT ---
  const subjectSessionsDoneStats = useMemo(() => {
    const subjects: Subject[] = ['PHYSICS', 'CHEMISTRY', 'MATHS'];
    const statsMap: Record<
      Subject,
      {
        subject: Subject;
        monthFocusCount: number;
        monthTodoDoneCount: number;
        monthTotalDone: number;
        monthMinutes: number;
        allTimeTotalDone: number;
      }
    > = {
      PHYSICS: { subject: 'PHYSICS', monthFocusCount: 0, monthTodoDoneCount: 0, monthTotalDone: 0, monthMinutes: 0, allTimeTotalDone: 0 },
      CHEMISTRY: { subject: 'CHEMISTRY', monthFocusCount: 0, monthTodoDoneCount: 0, monthTotalDone: 0, monthMinutes: 0, allTimeTotalDone: 0 },
      MATHS: { subject: 'MATHS', monthFocusCount: 0, monthTodoDoneCount: 0, monthTotalDone: 0, monthMinutes: 0, allTimeTotalDone: 0 },
    };

    Object.entries(focusSlotsByDate).forEach(([dateStr, slots]) => {
      const isViewedMonth = dateStr.startsWith(viewYearMonth);
      slots.forEach((slot) => {
        const entry = statsMap[slot.subject];
        if (!entry) return;
        entry.allTimeTotalDone += 1;
        if (isViewedMonth) {
          entry.monthFocusCount += 1;
          entry.monthMinutes += slot.durationMinutes;
        }
      });
    });

    calendarSessions.forEach((item) => {
      if (!item.completed) return;
      const entry = statsMap[item.subject];
      if (!entry) return;
      entry.allTimeTotalDone += 1;
      if (item.date.startsWith(viewYearMonth)) {
        entry.monthTodoDoneCount += 1;
        entry.monthMinutes += item.durationMinutes;
      }
    });

    subjects.forEach((subj) => {
      statsMap[subj].monthTotalDone =
        statsMap[subj].monthFocusCount + statsMap[subj].monthTodoDoneCount;
    });

    const list = subjects.map((s) => statsMap[s]);
    const monthTotalAllSubjects = list.reduce((sum, item) => sum + item.monthTotalDone, 0);
    const allTimeTotalAllSubjects = list.reduce((sum, item) => sum + item.allTimeTotalDone, 0);

    return {
      list,
      monthTotalAllSubjects,
      allTimeTotalAllSubjects,
    };
  }, [focusSlotsByDate, calendarSessions, viewYearMonth]);

  // --- 5. BUILD FULL MONTH CALENDAR GRID CELLS & F1 GRAND PRIX ROUNDS ---
  const calendarGridDays = useMemo(() => {
    const firstDayWeekday = new Date(viewYear, viewMonthIndex, 1).getDay();
    const daysInMonth = new Date(viewYear, viewMonthIndex + 1, 0).getDate();
    const cells: Array<{ dateStr: string | null; dayNum: number | null }> = [];

    for (let i = 0; i < firstDayWeekday; i++) {
      cells.push({ dateStr: null, dayNum: null });
    }
    for (let d = 1; d <= daysInMonth; d++) {
      const dateStr = `${viewYear}-${String(viewMonthIndex + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
      cells.push({ dateStr, dayNum: d });
    }
    while (cells.length % 7 !== 0) {
      cells.push({ dateStr: null, dayNum: null });
    }
    return cells;
  }, [viewYear, viewMonthIndex]);

  // Active Study Days / Sessions in the viewed month for Card View & badges
  const monthActiveRounds = useMemo(() => {
    const daysInMonth = new Date(viewYear, viewMonthIndex + 1, 0).getDate();
    const list: Array<{
      roundNumber: number;
      dateStr: string;
      dayNum: number;
      weekday: string;
      todos: CalendarSession[];
      focusSlots: DeduplicatedFocusSlot[];
      peakMins: number;
      isToday: boolean;
      isShowdown: boolean;
    }> = [];

    let roundCounter = 0;
    for (let d = 1; d <= daysInMonth; d++) {
      const dateStr = `${viewYear}-${String(viewMonthIndex + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
      const todos = scheduledByDate[dateStr] || [];
      const focusSlots = focusSlotsByDate[dateStr] || [];
      const peakMins = dailyPeakMinutesByDate[dateStr] || 0;
      const isToday = dateStr === todayDateStr;
      const isShowdown = dateStr.endsWith('-07-01');
      if (todos.length > 0 || focusSlots.length > 0 || isToday || isShowdown) {
        roundCounter += 1;
        const wd = WEEKDAYS[new Date(viewYear, viewMonthIndex, d).getDay()];
        list.push({
          roundNumber: roundCounter,
          dateStr,
          dayNum: d,
          weekday: wd,
          todos,
          focusSlots,
          peakMins,
          isToday,
          isShowdown,
        });
      }
    }
    return list;
  }, [viewYear, viewMonthIndex, scheduledByDate, focusSlotsByDate, dailyPeakMinutesByDate, todayDateStr]);

  const roundIndexByDate = useMemo(() => {
    const map: Record<string, number> = {};
    monthActiveRounds.forEach((r) => {
      map[r.dateStr] = r.roundNumber;
    });
    return map;
  }, [monthActiveRounds]);

  const handlePrevMonth = () => {
    if (viewMonthIndex === 0) {
      setViewYear((y) => y - 1);
      setViewMonthIndex(11);
    } else {
      setViewMonthIndex((m) => m - 1);
    }
  };

  const handleNextMonth = () => {
    if (viewMonthIndex === 11) {
      setViewYear((y) => y + 1);
      setViewMonthIndex(0);
    } else {
      setViewMonthIndex((m) => m + 1);
    }
  };

  const handleGoToday = () => {
    const [y, m] = todayDateStr.split('-').map((n) => parseInt(n, 10));
    setViewYear(y || 2027);
    setViewMonthIndex((m || 11) - 1);
    setSelectedDate(todayDateStr);
  };

  const handleAddTodoSession = async (e: React.FormEvent) => {
    e.preventDefault();
    setTodoError('');
    const cleanTitle = todoTitle.trim();
    if (!cleanTitle) {
      setTodoError('Enter a session topic or paper title.');
      return;
    }

    const newSession: CalendarSession = {
      id: `cal-${Date.now()}`,
      title: cleanTitle,
      subject: todoSubject,
      date: selectedDate,
      startTime: todoStartTime || '19:00',
      durationMinutes: Math.max(5, Math.min(720, Number(todoDurationMinutes) || 60)),
      completed: false,
      createdBy: isAdminAuth ? 'ADMIN' : activeMember.name,
      createdAt: new Date().toISOString(),
    };

    setIsSubmittingTodo(true);
    try {
      await onCreateCalendarSession(newSession);
      setTodoTitle('');
    } catch (err) {
      setTodoError(err instanceof Error ? err.message : 'Failed to schedule study session.');
    } finally {
      setIsSubmittingTodo(false);
    }
  };

  const selectedDayFocusSlots = focusSlotsByDate[selectedDate] || [];
  const selectedDayPeakMins = dailyPeakMinutesByDate[selectedDate] || 0;
  const scheduleCompletionPct =
    monthScheduledList.length > 0
      ? Math.round((completedTodosMonthCount / monthScheduledList.length) * 100)
      : 0;

  return (
    <div className="space-y-6">
      {/* 1. EXAM HORIZON CALENDAR BANNER & COUNTDOWN */}
      <PageTitleCard
        stepNumber="05"
        accent="team"
        kicker={`Season Calendar · July 01, ${battleCountdown.targetYear}`}
        kickerIcon={<Orbit className="w-4 h-4" />}
        title={`${viewYear} Study Calendar`}
        titleIcon={<CalendarIcon className="w-5 h-5" />}
        subtitle="Schedule study blocks and track countdowns to exam day."
        topBar={
          <>
            <div className="text-zinc-500">
              Member: <strong className="text-white">{activeMember.name}</strong>
            </div>
            <div className="flex items-center gap-4 text-zinc-500 tabular-nums font-mono">
              <span>
                {SHORT_MONTHS[viewMonthIndex]} Sessions:{' '}
                <strong className="text-white">{monthActiveRounds.length}</strong>
              </span>
              <span>
                Tasks:{' '}
                <strong className="text-white">
                  {completedTodosMonthCount}/{monthScheduledList.length}
                </strong>
              </span>
              <span className="hidden sm:inline">
                SLST:{' '}
                <strong className="text-white">
                  {battleCountdown.hrsLeft}:{battleCountdown.minsLeft}:{battleCountdown.secsLeft}
                </strong>
              </span>
            </div>
          </>
        }
        rightContent={
          <div className="keep-dark relative rounded-2xl bg-[#070709] border border-white/20 px-7 py-5 sm:px-9 sm:py-6 text-center shrink-0 overflow-hidden shadow-xl">
            <svg
              viewBox="0 0 180 180"
              className="pointer-events-none absolute inset-0 m-auto w-48 h-48 opacity-30"
              aria-hidden="true"
            >
              <circle
                cx="90"
                cy="90"
                r="82"
                fill="none"
                stroke="#ffffff"
                strokeWidth="1.2"
                strokeDasharray="8 6"
                className="origin-center animate-orbit-slow"
              />
              <circle
                cx="90"
                cy="90"
                r="64"
                fill="none"
                stroke="#a1a1aa"
                strokeWidth="0.9"
                strokeDasharray="3 10"
                className="origin-center animate-orbit-reverse"
              />
            </svg>

            <div className="relative z-10">
              <div className="text-[10px] font-mono font-bold uppercase tracking-[0.2em] text-zinc-400 mb-1">
                Exam Horizon Countdown
              </div>
              <div className="flex items-baseline justify-center gap-2.5">
                <span className="keep-white text-5xl sm:text-6xl font-bold font-mono tabular-nums tracking-tight text-white">
                  {battleCountdown.daysRemaining}
                </span>
                <span className="keep-white text-lg sm:text-xl font-display font-black text-white uppercase">
                  Days
                </span>
              </div>
              <div className="mt-2 pt-2 border-t border-white/15 font-mono text-xs font-semibold text-zinc-300 tabular-nums">
                {battleCountdown.hrsLeft}:{battleCountdown.minsLeft}:{battleCountdown.secsLeft} SLST
              </div>
            </div>
          </div>
        }
      />

      {/* 2. MONTHLY STUDY TELEMETRY STRIP */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="cosmic-panel rounded-2xl p-5 relative overflow-hidden flex flex-col justify-between gap-2 border border-[var(--border-hairline)]">
          <div className="text-[11px] font-mono font-bold uppercase tracking-wider text-zinc-500 flex items-center gap-1.5">
            <Clock className="w-3.5 h-3.5 text-white" />
            <span>{SHORT_MONTHS[viewMonthIndex]} Focus Leader</span>
          </div>
          <div className="text-3xl font-bold font-mono text-white tabular-nums">
            {formatMinutesAsHours(monthWorkedStats.maxMinutes)}
          </div>
          <div className="text-xs text-zinc-500 leading-snug">
            {monthWorkedStats.topMember && monthWorkedStats.maxMinutes > 0 ? (
              <span>
                Top explorer this month:{' '}
                <strong className="text-white">{monthWorkedStats.topMember.name}</strong> ({monthWorkedStats.maxMinutes}m)
              </span>
            ) : (
              <span>No focus sessions logged in {MONTH_NAMES[viewMonthIndex]} {viewYear} yet.</span>
            )}
          </div>
        </div>

        <div className="cosmic-panel rounded-2xl p-5 relative overflow-hidden flex flex-col justify-between gap-2 border border-[var(--border-hairline)]">
          <div className="text-[11px] font-mono font-bold uppercase tracking-wider text-zinc-500 flex items-center gap-1.5">
            <Trophy className="w-3.5 h-3.5 text-white" />
            <span>Season Peak Record</span>
          </div>
          <div className="text-3xl font-bold font-mono text-white tabular-nums">
            {formatMinutesAsHours(monthWorkedStats.overallMaxMinutes)}
          </div>
          <div className="text-xs text-zinc-500 leading-snug">
            {monthWorkedStats.overallPeakMember && monthWorkedStats.overallMaxMinutes > 0 ? (
              <span>
                Cumulative season leader:{' '}
                <strong className="text-white">{monthWorkedStats.overallPeakMember.name}</strong>
              </span>
            ) : (
              <span>No cumulative season sessions recorded yet.</span>
            )}
          </div>
        </div>

        <div className="cosmic-panel rounded-2xl p-5 relative overflow-hidden flex flex-col justify-between gap-2 border border-[var(--border-hairline)]">
          <div className="flex items-center justify-between text-[11px] font-mono font-bold uppercase tracking-wider text-zinc-500">
            <span className="flex items-center gap-1.5">
              <CheckSquare className="w-3.5 h-3.5 text-white" />
              <span>{SHORT_MONTHS[viewMonthIndex]} Mission Plan</span>
            </span>
            <span className="tabular-nums text-white">{scheduleCompletionPct}%</span>
          </div>
          <div className="text-3xl font-bold font-mono text-white tabular-nums">
            {completedTodosMonthCount} / {monthScheduledList.length}
          </div>
          <div className="w-full h-1.5 rounded-full bg-black/15 dark:bg-white/10 overflow-hidden">
            <div
              className="h-full bg-[var(--cosmic-primary)] transition-all duration-300"
              style={{ width: `${scheduleCompletionPct}%` }}
            />
          </div>
        </div>
      </div>

      {/* LIVE COHORT FOCUS STANDINGS STRIP */}
      <div className="cosmic-panel rounded-2xl px-4 py-3.5 flex flex-wrap items-center justify-between gap-3 text-xs border border-[var(--border-hairline)]">
        <div className="flex items-center gap-2 font-mono font-bold uppercase tracking-wider text-zinc-500">
          <Orbit className="w-4 h-4 text-white" />
          <span>{SHORT_MONTHS[viewMonthIndex]} Focus Standings:</span>
        </div>
        <div className="flex flex-wrap items-center gap-2 font-mono tabular-nums">
          {monthWorkedStats.perMemberWorked.map(({ member, minutes }, idx) => {
            const isP1 = idx === 0 && minutes > 0;
            return (
              <span
                key={member.id}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border text-[11px] ${
                  isP1
                    ? 'bg-[var(--cosmic-primary)] text-[var(--cosmic-on-primary)] border-[var(--cosmic-primary)] font-bold'
                    : 'border-[var(--border-hairline)] text-zinc-500'
                }`}
              >
                <span
                  className={`text-[10px] font-black px-1 rounded ${
                    isP1 ? 'bg-black/15 text-current' : 'bg-black/10 dark:bg-white/10 text-zinc-400'
                  }`}
                >
                  #{idx + 1}
                </span>
                <span className={isP1 ? '' : 'text-white'}>{member.name}</span>
                <span className={isP1 ? 'opacity-80' : 'text-zinc-500'}>
                  {formatMinutesAsHours(minutes)}
                </span>
              </span>
            );
          })}
        </div>
      </div>

      {/* 2b. SUBJECT ALLOCATION BREAKDOWN */}
      <div className="cosmic-panel rounded-2xl p-5 space-y-4 border border-[var(--border-hairline)]">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-[var(--border-hairline)] pb-3">
          <div>
            <h2 className="text-base font-display font-bold uppercase tracking-wide text-white flex items-center gap-2">
              <Flame className="w-4 h-4 shrink-0" />
              <span>Subject Allocation — {MONTH_NAMES[viewMonthIndex]} {viewYear}</span>
            </h2>
            <p className="text-xs text-zinc-500 mt-0.5">
              Completed sessions across Physics, Chemistry, and Maths (focus sessions + checked-off mission tasks).
            </p>
          </div>
          <div className="text-xs font-mono font-semibold text-zinc-500 tabular-nums">
            Month Total:{' '}
            <span className="text-white font-bold">{subjectSessionsDoneStats.monthTotalAllSubjects}</span>
            <span className="mx-2 opacity-40">·</span>
            Season Total:{' '}
            <span className="text-white font-bold">{subjectSessionsDoneStats.allTimeTotalAllSubjects}</span>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          {subjectSessionsDoneStats.list.map((stat) => {
            const sharePct =
              subjectSessionsDoneStats.monthTotalAllSubjects > 0
                ? Math.round((stat.monthTotalDone / subjectSessionsDoneStats.monthTotalAllSubjects) * 100)
                : 0;
            const c = getSubjectAllocation(stat.subject);

            return (
              <div
                key={stat.subject}
                className="bg-black/[0.03] dark:bg-white/[0.02] border border-[var(--border-hairline)] rounded-xl p-4 space-y-3"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="px-2 py-0.5 rounded-full border border-[var(--border-strong)] text-[10px] font-mono font-black text-white">
                      {c.code}
                    </span>
                    <span className="text-xs font-mono font-bold text-zinc-500">
                      {c.label}
                    </span>
                  </div>
                  <span className="text-xs font-mono text-zinc-500 tabular-nums">
                    {sharePct}%
                  </span>
                </div>

                <div className="flex items-baseline justify-between gap-2">
                  <div className="flex items-baseline gap-2">
                    <span className="text-3xl font-bold font-mono tabular-nums text-white">
                      {stat.monthTotalDone}
                    </span>
                    <span className="text-xs font-semibold text-zinc-500">
                      Session{stat.monthTotalDone === 1 ? '' : 's'}
                    </span>
                  </div>
                  <span className="text-xs font-mono font-bold text-zinc-500 tabular-nums">
                    {formatMinutesAsHours(stat.monthMinutes)}
                  </span>
                </div>

                <div className="w-full h-1.5 rounded-full bg-black/15 dark:bg-white/10 overflow-hidden">
                  <div
                    className="h-full bg-[var(--cosmic-primary)] transition-all duration-300"
                    style={{ width: `${sharePct}%` }}
                  />
                </div>

                <div className="flex items-center justify-between text-[11px] font-mono text-zinc-500 pt-0.5 tabular-nums">
                  <span>
                    {stat.monthFocusCount} focus · {stat.monthTodoDoneCount} mission plan
                  </span>
                  <span>All-time: {stat.allTimeTotalDone}</span>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* 3. MAIN WORKSPACE: SEASON CALENDAR + MISSION PLANNER */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* LEFT: COSMIC SEASON CALENDAR */}
        <div className="lg:col-span-8 cosmic-panel rounded-[24px] overflow-hidden border border-[var(--border-hairline)]">
          {/* Top Calendar Controls */}
          <div className="p-4 sm:p-5 border-b border-[var(--border-hairline)] space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-full bg-[var(--cosmic-primary)] text-[var(--cosmic-on-primary)] flex items-center justify-center shrink-0">
                  <Orbit className="w-5 h-5" />
                </div>
                <div>
                  <h2 className="text-lg sm:text-xl font-display font-black uppercase tracking-wide text-white">
                    {MONTH_NAMES[viewMonthIndex]} {viewYear} Calendar
                  </h2>
                  <p className="text-xs text-zinc-500 font-mono">
                    {monthActiveRounds.length} Active Study Day{monthActiveRounds.length === 1 ? '' : 's'} · Select any date to inspect logs
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                {/* Grid vs Rounds Card Toggle */}
                <div className="flex items-center p-0.5 rounded-full border border-[var(--border-hairline)] bg-black/[0.04] dark:bg-white/[0.03]">
                  <button
                    type="button"
                    onClick={() => setCalendarDisplayMode('grid')}
                    className={`px-3 py-1.5 rounded-full text-[11px] font-mono font-bold flex items-center gap-1.5 transition-colors cursor-pointer ${
                      calendarDisplayMode === 'grid'
                        ? 'bg-[var(--cosmic-primary)] text-[var(--cosmic-on-primary)]'
                        : 'text-zinc-500 hover:text-white'
                    }`}
                  >
                    <LayoutGrid className="w-3.5 h-3.5" />
                    <span>Grid</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setCalendarDisplayMode('rounds')}
                    className={`px-3 py-1.5 rounded-full text-[11px] font-mono font-bold flex items-center gap-1.5 transition-colors cursor-pointer ${
                      calendarDisplayMode === 'rounds'
                        ? 'bg-[var(--cosmic-primary)] text-[var(--cosmic-on-primary)]'
                        : 'text-zinc-500 hover:text-white'
                    }`}
                  >
                    <List className="w-3.5 h-3.5" />
                    <span>Timeline ({monthActiveRounds.length})</span>
                  </button>
                </div>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={handlePrevMonth}
                    className="p-2 rounded-full border border-[var(--border-hairline)] text-zinc-500 hover:text-white hover:border-[var(--border-strong)] transition-colors cursor-pointer"
                    title="Previous Month"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={handleGoToday}
                    className="px-3.5 py-1.5 rounded-full border border-[var(--border-hairline)] text-xs font-mono font-bold text-white hover:border-[var(--border-strong)] transition-colors whitespace-nowrap cursor-pointer"
                  >
                    Today
                  </button>
                  <button
                    type="button"
                    onClick={handleNextMonth}
                    className="p-2 rounded-full border border-[var(--border-hairline)] text-zinc-500 hover:text-white hover:border-[var(--border-strong)] transition-colors cursor-pointer"
                    title="Next Month"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>
              </div>
            </div>

            {/* 12-Month Season Selector Strip */}
            <div className="grid grid-cols-6 sm:grid-cols-12 gap-1">
              {SHORT_MONTHS.map((mLabel, mIdx) => {
                const isActive = mIdx === viewMonthIndex;
                return (
                  <button
                    key={mLabel}
                    type="button"
                    onClick={() => setViewMonthIndex(mIdx)}
                    className={`py-1.5 rounded-full text-[10px] font-mono font-bold tracking-wider transition-colors cursor-pointer ${
                      isActive
                        ? 'bg-[var(--cosmic-primary)] text-[var(--cosmic-on-primary)] shadow-sm'
                        : 'bg-black/[0.04] dark:bg-white/[0.04] text-zinc-500 hover:text-white'
                    }`}
                  >
                    {mLabel}
                  </button>
                );
              })}
            </div>
          </div>

          {calendarDisplayMode === 'grid' ? (
            <>
              {/* Weekday Header Strip */}
              <div className="grid grid-cols-7 border-b border-[var(--border-hairline)] bg-black/[0.03] dark:bg-white/[0.02]">
                {WEEKDAYS.map((wd, i) => (
                  <div
                    key={wd}
                    className={`py-2.5 text-center text-[11px] font-mono font-bold tracking-widest ${
                      i === 0 || i === 6 ? 'text-white' : 'text-zinc-500'
                    }`}
                  >
                    {wd}
                  </div>
                ))}
              </div>

              {/* Monthly Calendar Grid */}
              <div className="grid grid-cols-7 divide-x divide-y divide-[var(--border-hairline)]">
                {calendarGridDays.map((cell, idx) => {
                  if (!cell.dateStr || !cell.dayNum) {
                    return (
                      <div
                        key={`empty-${idx}`}
                        className="min-h-[108px] sm:min-h-[126px] bg-black/[0.02] dark:bg-white/[0.01]"
                      />
                    );
                  }

                  const dateStr = cell.dateStr;
                  const isToday = dateStr === todayDateStr;
                  const isSelected = dateStr === selectedDate;
                  const dayTodos = scheduledByDate[dateStr] || [];
                  const dayFocus = focusSlotsByDate[dateStr] || [];
                  const dayPeakMins = dailyPeakMinutesByDate[dateStr] || 0;
                  const isJulyFirst = dateStr.endsWith('-07-01');
                  const roundNo = roundIndexByDate[dateStr];

                  return (
                    <button
                      key={dateStr}
                      type="button"
                      onClick={() => setSelectedDate(dateStr)}
                      className={`min-h-[108px] sm:min-h-[126px] p-1.5 sm:p-2 text-left flex flex-col justify-between transition-all align-top relative cursor-pointer group ${
                        isSelected
                          ? 'bg-black/[0.08] dark:bg-white/[0.08] ring-2 ring-inset ring-[var(--cosmic-primary)]'
                          : isJulyFirst
                          ? 'bg-red-500/10 hover:bg-red-500/15'
                          : 'hover:bg-black/[0.04] dark:hover:bg-white/[0.04]'
                      }`}
                    >
                      {/* Top Header: Day Number + Phase Pill / Peak Session */}
                      <div className="flex items-start justify-between gap-1 w-full">
                        <div className="flex items-center gap-1">
                          <span
                            className={`text-xs font-mono font-black tabular-nums w-6 h-6 rounded-full flex items-center justify-center ${
                              isToday || isSelected
                                ? 'bg-[var(--cosmic-primary)] text-[var(--cosmic-on-primary)]'
                                : isJulyFirst
                                ? 'bg-red-600 text-white keep-white'
                                : 'text-zinc-400 group-hover:text-white'
                            }`}
                          >
                            {cell.dayNum}
                          </span>
                          {roundNo && (
                            <span className="hidden sm:inline-block text-[9px] font-mono font-bold px-1 py-0.5 rounded bg-black/10 dark:bg-white/10 text-zinc-500">
                              S{String(roundNo).padStart(2, '0')}
                            </span>
                          )}
                        </div>

                        {dayPeakMins > 0 && (
                          <span
                            className="text-[10px] font-mono font-bold text-white tabular-nums truncate"
                            title={`Highest member worked time on ${dateStr}: ${formatMinutesAsHours(dayPeakMins)}`}
                          >
                            {formatMinutesAsHours(dayPeakMins)}
                          </span>
                        )}
                      </div>

                      {/* Event / Session Bars */}
                      <div className="mt-1.5 space-y-1 w-full overflow-hidden">
                        {isJulyFirst && (
                          <div className="keep-white text-[9px] font-mono font-black uppercase tracking-wider text-white bg-red-600 px-1.5 py-0.5 rounded truncate flex items-center gap-1">
                            <Orbit className="w-2.5 h-2.5 shrink-0" />
                            <span>EXAM DAY</span>
                          </div>
                        )}

                        {dayTodos.slice(0, 2).map((todo) => (
                          <div
                            key={todo.id}
                            className={`text-[10px] font-mono px-1.5 py-0.5 rounded truncate border-l-2 ${
                              todo.completed
                                ? 'bg-emerald-500/15 border-emerald-500 text-emerald-500 line-through opacity-80'
                                : 'bg-black/[0.05] dark:bg-white/[0.06] border-[var(--cosmic-primary)] text-white'
                            }`}
                            title={`${todo.startTime} · ${todo.subject} · ${todo.title}`}
                          >
                            {todo.startTime} {todo.title}
                          </div>
                        ))}

                        {dayFocus.slice(0, Math.max(0, 3 - Math.min(2, dayTodos.length))).map((slot) => (
                          <div
                            key={slot.key}
                            className="text-[10px] font-mono px-1.5 py-0.5 rounded truncate bg-black/[0.04] dark:bg-white/[0.05] border-l-2 border-zinc-400 text-zinc-400"
                            title={`${slot.time} · ${slot.subject} (${slot.durationMinutes}m) · ${slot.participantNames.join(', ')}`}
                          >
                            {slot.time} · {slot.durationMinutes}m {slot.subject.slice(0, 3)}
                          </div>
                        ))}

                        {dayTodos.length + dayFocus.length > 3 && (
                          <div className="text-[9px] font-mono text-zinc-500 pl-1">
                            +{dayTodos.length + dayFocus.length - 3} more
                          </div>
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>
            </>
          ) : (
            /* COSMIC TIMELINE CARD GRID VIEW */
            <div className="p-4 sm:p-5">
              {monthActiveRounds.length === 0 ? (
                <div className="p-8 text-center rounded-xl border border-dashed border-[var(--border-hairline)] space-y-2">
                  <Orbit className="w-6 h-6 text-zinc-500 mx-auto" />
                  <p className="text-sm font-display font-bold text-white">
                    No Study Sessions Scheduled in {MONTH_NAMES[viewMonthIndex]}
                  </p>
                  <p className="text-xs text-zinc-500">
                    Switch to Grid view or use the Mission Planner on the right to add sessions.
                  </p>
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {monthActiveRounds.map((round) => {
                    const isSelected = round.dateStr === selectedDate;
                    return (
                      <button
                        key={round.dateStr}
                        type="button"
                        onClick={() => setSelectedDate(round.dateStr)}
                        className={`text-left rounded-2xl border p-4 transition-all cursor-pointer relative overflow-hidden space-y-3 ${
                          isSelected
                            ? 'bg-black/[0.06] dark:bg-white/[0.06] border-[var(--cosmic-primary)] ring-1 ring-[var(--cosmic-primary)]'
                            : 'bg-black/[0.02] dark:bg-white/[0.02] border-[var(--border-hairline)] hover:border-[var(--border-strong)]'
                        }`}
                      >
                        {/* Card Top: Phase Tag + Date + Orbital Ring Dial */}
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <div className="text-[10px] font-mono font-black uppercase tracking-[0.18em] text-zinc-500">
                              {round.isShowdown
                                ? 'EXAM HORIZON'
                                : `DAY ${String(round.roundNumber).padStart(2, '0')}`}
                              {round.isToday ? ' · TODAY' : ''}
                            </div>
                            <div className="flex items-baseline gap-2 mt-0.5">
                              <span className="text-2xl font-display font-black text-white tabular-nums">
                                {String(round.dayNum).padStart(2, '0')}
                              </span>
                              <span className="text-xs font-mono font-bold uppercase text-zinc-500">
                                {SHORT_MONTHS[viewMonthIndex]} · {round.weekday}
                              </span>
                            </div>
                          </div>

                          <svg
                            viewBox="0 0 60 60"
                            className="w-10 h-10 shrink-0 opacity-75"
                            aria-hidden="true"
                          >
                            <circle
                              cx="30"
                              cy="30"
                              r="22"
                              fill="none"
                              stroke="currentColor"
                              strokeWidth="1.2"
                              strokeDasharray="4 4"
                              className="text-zinc-500"
                            />
                            <circle
                              cx="30"
                              cy="30"
                              r="12"
                              fill="none"
                              stroke="currentColor"
                              strokeWidth="1.2"
                              className={isSelected ? 'text-white' : 'text-zinc-400'}
                            />
                            <circle cx="30" cy="8" r="2.6" fill="currentColor" className="text-white" />
                          </svg>
                        </div>

                        {/* Sessions Summary inside Card */}
                        <div className="space-y-1.5 pt-2 border-t border-[var(--border-hairline)]">
                          {round.todos.slice(0, 3).map((todo) => {
                            const c = getSubjectAllocation(todo.subject);
                            return (
                              <div
                                key={todo.id}
                                className="flex items-center justify-between gap-2 text-[11px] font-mono"
                              >
                                <span
                                  className={`truncate ${
                                    todo.completed ? 'line-through text-zinc-500' : 'text-white'
                                  }`}
                                >
                                  {format12Hour(todo.startTime)} · {todo.title}
                                </span>
                                <span className="text-[10px] font-bold shrink-0 text-zinc-500">
                                  {c.code}
                                </span>
                              </div>
                            );
                          })}
                          {round.focusSlots.length > 0 && (
                            <div className="flex items-center justify-between text-[10px] font-mono text-zinc-500 pt-0.5">
                              <span>{round.focusSlots.length} logged session(s)</span>
                              <span className="font-bold text-white">
                                Peak {formatMinutesAsHours(round.peakMins)}
                              </span>
                            </div>
                          )}
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>

        {/* RIGHT: STUDY MISSION PLANNER & TELEMETRY */}
        <div className="lg:col-span-4 space-y-5">
          {/* Schedule Mission Plan Card */}
          <div className="cosmic-panel rounded-[24px] overflow-hidden border border-[var(--border-hairline)]">
            <div className="px-5 py-3.5 border-b border-[var(--border-hairline)] flex items-center justify-between">
              <h3 className="text-sm font-display font-bold uppercase tracking-wide text-white flex items-center gap-2">
                <Plus className="w-4 h-4" />
                <span>Study Mission Plan</span>
              </h3>
              <span className="text-[11px] font-mono font-bold text-zinc-500 tabular-nums">
                {selectedDate}
              </span>
            </div>

            <div className="p-5 space-y-4">
              {todoError && (
                <div className="p-2.5 rounded-lg bg-red-500/15 border border-red-500/40 text-xs text-red-400">
                  {todoError}
                </div>
              )}

              <form onSubmit={handleAddTodoSession} className="space-y-3.5">
                <div>
                  <label className="block text-[11px] font-mono font-semibold uppercase tracking-wider text-zinc-500 mb-1.5">
                    Session / Study Topic
                  </label>
                  <input
                    type="text"
                    value={todoTitle}
                    onChange={(e) => setTodoTitle(e.target.value)}
                    placeholder="e.g. Mechanics 50 MCQ Timed Set"
                    className="w-full px-3.5 py-2 rounded-xl bg-black/[0.04] dark:bg-white/[0.03] border border-[var(--border-hairline)] text-xs text-white placeholder-zinc-500 focus:outline-none focus:border-[var(--cosmic-primary)]"
                    required
                  />
                </div>

                <div className="grid grid-cols-3 gap-1.5">
                  {(['PHYSICS', 'CHEMISTRY', 'MATHS'] as Subject[]).map((subj) => {
                    const c = getSubjectAllocation(subj);
                    const active = todoSubject === subj;
                    return (
                      <button
                        key={subj}
                        type="button"
                        onClick={() => setTodoSubject(subj)}
                        className={`py-2 px-2 rounded-full text-[11px] font-mono font-bold border transition-colors cursor-pointer flex items-center justify-center gap-1.5 ${
                          active
                            ? c.badgeCls
                            : 'border-[var(--border-hairline)] text-zinc-500 hover:text-white'
                        }`}
                      >
                        <span className={`w-2 h-2 rounded-full ${active ? 'bg-current' : c.dotCls}`} />
                        <span>{subj.slice(0, 4)}</span>
                      </button>
                    );
                  })}
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] font-mono font-semibold uppercase tracking-wider text-zinc-500 mb-1.5">
                      Start Time
                    </label>
                    <input
                      type="time"
                      value={todoStartTime}
                      onChange={(e) => setTodoStartTime(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl bg-black/[0.04] dark:bg-white/[0.03] border border-[var(--border-hairline)] text-xs font-mono text-white focus:outline-none focus:border-[var(--cosmic-primary)]"
                      required
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-mono font-semibold uppercase tracking-wider text-zinc-500 mb-1.5">
                      Duration (Mins)
                    </label>
                    <input
                      type="number"
                      min={5}
                      max={720}
                      value={todoDurationMinutes}
                      onChange={(e) =>
                        setTodoDurationMinutes(Math.max(5, Math.min(720, Number(e.target.value) || 60)))
                      }
                      className="w-full px-3 py-2 rounded-xl bg-black/[0.04] dark:bg-white/[0.03] border border-[var(--border-hairline)] text-xs font-mono font-bold text-white focus:outline-none focus:border-[var(--cosmic-primary)]"
                      required
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={isSubmittingTodo}
                  className="rounded-full w-full py-2.5 px-4 text-xs font-mono font-black uppercase tracking-wider bg-[var(--cosmic-primary)] text-[var(--cosmic-on-primary)] hover:opacity-90 transition-all flex items-center justify-center gap-2 disabled:opacity-60 cursor-pointer shadow-sm"
                >
                  <Plus className="w-4 h-4" />
                  <span>{isSubmittingTodo ? 'Locking Slot...' : 'Lock Session to Calendar'}</span>
                </button>
              </form>
            </div>
          </div>

          {/* Mission Plan List */}
          <div className="cosmic-panel rounded-[24px] p-5 space-y-4 border border-[var(--border-hairline)]">
            <div className="flex items-center justify-between gap-2 border-b border-[var(--border-hairline)] pb-3">
              <h3 className="text-sm font-display font-bold uppercase tracking-wide text-white flex items-center gap-2">
                <CalendarIcon className="w-4 h-4" />
                <span>Mission Schedule</span>
              </h3>
              <div className="flex items-center gap-1 p-0.5 rounded-full border border-[var(--border-hairline)] bg-black/[0.04] dark:bg-white/[0.03] text-[11px] font-mono">
                <button
                  type="button"
                  onClick={() => setTodoFilterMode('day')}
                  className={`px-2.5 py-1 rounded-full font-bold transition-colors cursor-pointer ${
                    todoFilterMode === 'day'
                      ? 'bg-[var(--cosmic-primary)] text-[var(--cosmic-on-primary)]'
                      : 'text-zinc-500 hover:text-white'
                  }`}
                >
                  Day ({(scheduledByDate[selectedDate] || []).length})
                </button>
                <button
                  type="button"
                  onClick={() => setTodoFilterMode('month')}
                  className={`px-2.5 py-1 rounded-full font-bold transition-colors cursor-pointer ${
                    todoFilterMode === 'month'
                      ? 'bg-[var(--cosmic-primary)] text-[var(--cosmic-on-primary)]'
                      : 'text-zinc-500 hover:text-white'
                  }`}
                >
                  Month ({monthScheduledList.length})
                </button>
              </div>
            </div>

            {displayedTodoList.length === 0 ? (
              <div className="p-5 rounded-xl text-center border border-dashed border-[var(--border-hairline)] text-xs text-zinc-500">
                {todoFilterMode === 'day'
                  ? `No study sessions scheduled on ${selectedDate} yet.`
                  : `No study sessions scheduled in ${MONTH_NAMES[viewMonthIndex]} yet.`}
              </div>
            ) : (
              <div className="space-y-2.5 max-h-72 overflow-y-auto pr-1">
                {displayedTodoList.map((item) => {
                  return (
                    <div
                      key={item.id}
                      className={`p-3 rounded-xl border flex items-start justify-between gap-2.5 transition-colors ${
                        item.completed
                          ? 'bg-emerald-500/10 border-emerald-500/40'
                          : 'bg-black/[0.03] dark:bg-white/[0.02] border-[var(--border-hairline)] hover:border-[var(--border-strong)]'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => onToggleCalendarSession(item.id, !item.completed)}
                        className="mt-0.5 text-zinc-500 hover:text-emerald-500 transition-colors shrink-0 cursor-pointer"
                        title={item.completed ? 'Mark as pending' : 'Mark session as done'}
                      >
                        {item.completed ? (
                          <CheckSquare className="w-4 h-4 text-emerald-500" />
                        ) : (
                          <Square className="w-4 h-4" />
                        )}
                      </button>

                      <div className="flex-1 min-w-0">
                        <div
                          className={`text-xs font-semibold leading-snug ${
                            item.completed ? 'line-through text-zinc-500' : 'text-white'
                          }`}
                        >
                          {item.title}
                        </div>
                        <div className="text-[11px] font-mono text-zinc-500 mt-1 flex flex-wrap items-center gap-x-2">
                          <span className="text-white font-bold">
                            {todoFilterMode === 'month' ? `${item.date} · ` : ''}
                            {format12Hour(item.startTime)}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span>{item.durationMinutes}m</span>
                          <span aria-hidden="true">·</span>
                          <span className="font-bold text-white">{item.subject}</span>
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() => onDeleteCalendarSession(item.id)}
                        className="p-1 text-zinc-500 hover:text-red-500 transition-colors shrink-0 cursor-pointer"
                        title="Delete scheduled session"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Logged Telemetry Sessions */}
          <div className="cosmic-panel rounded-[24px] p-5 space-y-3 border border-[var(--border-hairline)]">
            <div className="flex items-center justify-between border-b border-[var(--border-hairline)] pb-2.5">
              <h3 className="text-sm font-display font-bold uppercase tracking-wide text-white flex items-center gap-2">
                <Timer className="w-4 h-4" />
                <span>Focus Logs ({selectedDate})</span>
              </h3>
              <span className="text-xs font-mono font-bold text-white tabular-nums">
                {formatMinutesAsHours(selectedDayPeakMins)}
              </span>
            </div>

            {selectedDayFocusSlots.length === 0 ? (
              <div className="p-4 rounded-xl text-center border border-dashed border-[var(--border-hairline)] text-xs text-zinc-500">
                No completed focus sessions logged on {selectedDate}.
              </div>
            ) : (
              <div className="space-y-2 max-h-60 overflow-y-auto pr-1">
                {selectedDayFocusSlots.map((slot) => (
                  <div
                    key={slot.key}
                    className="p-3 rounded-xl bg-black/[0.03] dark:bg-white/[0.02] border border-[var(--border-hairline)] text-xs space-y-1"
                  >
                    <div className="flex items-center justify-between gap-2 font-mono">
                      <span className="font-bold text-white tabular-nums">
                        {format12Hour(slot.time)} · {slot.durationMinutes} mins
                      </span>
                      <span className="font-bold text-[11px] text-zinc-500">
                        {slot.subject}
                      </span>
                    </div>
                    <div className="text-white font-medium truncate flex items-center gap-1.5">
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                      <span className="truncate">{slot.topicNotes}</span>
                    </div>
                    <div className="text-[11px] font-mono text-zinc-500">
                      Explorers: {slot.participantNames.join(', ')}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
