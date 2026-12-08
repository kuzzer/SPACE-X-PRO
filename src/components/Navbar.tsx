import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence, useScroll } from 'motion/react';
import { Member, GroupExamTimer, WakeUpConfig, HubTab } from '../types.ts';
import {
  Shield,
  BookOpen,
  CheckSquare,
  Trophy,
  Calendar,
  TrendingUp,
  Timer,
  LogOut,
  Clock,
  X,
  UserCheck,
  Users,
  Sun,
  Moon,
  ChevronRight,
  ArrowUp,
} from 'lucide-react';
import { soundManager } from '../utils/audio.ts';
import { audioEngine } from '../utils/audioEngine.ts';
import { MemberAvatar } from './MemberAvatar.tsx';
import { CosmicProfile } from '../data/cosmicThemes.ts';

interface NavbarProps {
  activeTab: HubTab;
  setActiveTab: (tab: HubTab) => void;
  members: Member[];
  activeMember: Member;
  onSelectMember?: (memberId: string) => void;
  onOpenMemberProgress?: (member: Member) => void;
  onOpenProfileSettings?: () => void;
  activeTeamTheme?: CosmicProfile;
  pendingReviewsCount: number;
  isMuted: boolean;
  onToggleMute: () => void;
  uiTheme?: 'dark' | 'light';
  onToggleUiTheme?: () => void;
  isAdminAuth: boolean;
  onlineMembers: Record<string, boolean>;
  onLogout: () => void;
  groupExamTimer?: GroupExamTimer | null;
  wakeUpConfig?: WakeUpConfig;
}

/**
 * Monochrome 2x2 Geometric ApexAL Mark
 */
export const ApexStackedMonogram: React.FC<{
  accentHex?: string;
  compact?: boolean;
}> = ({ compact = false }) => (
  <span
    className={`inline-grid grid-cols-2 place-items-center font-display font-extrabold leading-none select-none tracking-tighter ${
      compact ? 'w-5 h-5 text-[9px] gap-[1px]' : 'w-6 h-6 text-[10px] gap-[1.5px]'
    }`}
    aria-hidden="true"
  >
    <span>A</span>
    <span className="opacity-70">P</span>
    <span className="opacity-70">E</span>
    <span>X</span>
  </span>
);

export const Navbar: React.FC<NavbarProps> = ({
  activeTab,
  setActiveTab,
  members,
  activeMember,
  onOpenProfileSettings,
  pendingReviewsCount,
  isMuted,
  onToggleMute,
  uiTheme = 'dark',
  onToggleUiTheme,
  isAdminAuth,
  onlineMembers,
  onLogout,
  groupExamTimer,
  wakeUpConfig,
}) => {
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [isScrolled, setIsScrolled] = useState(false);
  const { scrollY } = useScroll();
  const isLight = uiTheme === 'light';

  useEffect(() => {
    return scrollY.on('change', (latest) => {
      const next = latest > 48;
      setIsScrolled((prev) => (prev === next ? prev : next));
    });
  }, [scrollY]);

  const navigateAndClose = (tab: HubTab) => {
    audioEngine.unlockAudio();
    soundManager.playChapterPulse();
    setActiveTab(tab);
    setDrawerOpen(false);
  };

  const navItems: Array<{
    id: HubTab;
    label: string;
    num: string;
    badge?: string;
    icon: React.ComponentType<{ className?: string }>;
  }> = [
    {
      id: 'questions',
      label: 'Exams',
      num: '01',
      badge: groupExamTimer?.isActive ? 'LIVE' : undefined,
      icon: BookOpen,
    },
    {
      id: 'reviews',
      label: 'Reviews',
      num: '02',
      badge: pendingReviewsCount > 0 ? String(pendingReviewsCount) : undefined,
      icon: CheckSquare,
    },
    { id: 'leaderboard', label: 'Leaderboard', num: '03', icon: Trophy },
    { id: 'drivers', label: 'Explorers', num: '04', icon: Users },
    { id: 'calendar', label: 'Calendar', num: '05', icon: Calendar },
    { id: 'investing', label: 'Investing', num: '06', icon: TrendingUp },
  ];

  if (isAdminAuth) {
    navItems.push({ id: 'admin', label: 'Admin', num: '07', icon: Shield });
  } else {
    navItems.push({ id: 'timer', label: 'Focus', num: '07', icon: Timer });
  }

  const onlineCount = members.filter((m) => !!onlineMembers[m.id]).length;

  return (
    <>
      {/* Sleek Monochrome 3-Zone Cosmic Header */}
      <div className="sticky top-0 z-40 px-4 sm:px-8 pt-3 pb-1 pointer-events-none">
        <div className="max-w-7xl mx-auto">
          <header
            className={`pointer-events-auto w-full flex items-center justify-between gap-3 px-4 sm:px-5 h-13 rounded-full border backdrop-blur-xl transition-all duration-300 ${
              isLight
                ? isScrolled
                  ? 'bg-[#F2F2F0]/92 border-black/20 shadow-[0_14px_34px_-14px_rgba(0,0,0,0.16)]'
                  : 'bg-[#F2F2F0]/80 border-black/15'
                : isScrolled
                ? 'bg-[#050507]/92 border-white/20 shadow-[0_16px_40px_-14px_rgba(0,0,0,0.95)]'
                : 'bg-[#050507]/80 border-white/12'
            }`}
          >
            {/* Left Zone: Menu Circle + Glowing Black-Hole Brand Mark */}
            <div className="flex items-center gap-2.5 shrink-0">
              <button
                type="button"
                onClick={() => {
                  audioEngine.unlockAudio();
                  audioEngine.playUiClick();
                  setDrawerOpen(true);
                }}
                aria-label="Open Navigation Menu"
                className={`w-8 h-8 rounded-full border flex flex-col items-center justify-center gap-1 transition-colors cursor-pointer shrink-0 ${
                  isLight
                    ? 'bg-black/[0.04] hover:bg-black hover:text-white border-black/15 text-black'
                    : 'bg-white/[0.05] hover:bg-white hover:text-black border-white/15 text-white'
                }`}
              >
                <span className="w-3.5 h-[1.5px] rounded-full bg-current" />
                <span className="w-3.5 h-[1.5px] rounded-full bg-current" />
              </button>

              <button
                type="button"
                onClick={() => navigateAndClose('questions')}
                className="flex items-center gap-2.5 cursor-pointer group"
              >
                <span
                  className={`w-6 h-6 rounded-full border flex items-center justify-center relative transition-transform duration-300 group-hover:scale-110 ${
                    isLight
                      ? 'border-black/80 shadow-[0_0_12px_rgba(0,0,0,0.16)]'
                      : 'border-white/85 shadow-[0_0_14px_rgba(255,255,255,0.35)]'
                  }`}
                >
                  <span
                    className={`w-2.5 h-2.5 rounded-full border ${
                      isLight ? 'bg-[#F2F2F0] border-black' : 'bg-black border-white/75'
                    }`}
                  />
                </span>
                <span
                  className={`font-display font-bold text-xs sm:text-sm tracking-tight whitespace-nowrap shrink-0 ${
                    isLight ? 'text-black' : 'text-white'
                  }`}
                >
                  APEX AL SPACE EDITION
                </span>
              </button>
            </div>

            {/* Center Zone: Clean Horizontal Chapter Links with Crisp White Active Indicator */}
            <nav
              aria-label="Storytelling Chapter Navigation"
              className="hidden lg:flex items-center justify-center gap-3.5 xl:gap-5 min-w-0"
            >
              {navItems.map((item) => {
                const isActive = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onMouseEnter={() => audioEngine.playHoverTick()}
                    onClick={() => navigateAndClose(item.id)}
                    className={`group relative py-1.5 px-1 text-[11px] font-mono uppercase tracking-[0.14em] transition-colors flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer ${
                      isActive
                        ? isLight
                          ? 'text-black font-bold'
                          : 'text-white font-bold'
                        : isLight
                        ? 'text-zinc-600 hover:text-black'
                        : 'text-zinc-400 hover:text-white'
                    }`}
                  >
                    <span
                      className={`w-1.5 h-1.5 rounded-full transition-all duration-200 ${
                        isActive
                          ? isLight
                            ? 'bg-black scale-100 opacity-100'
                            : 'bg-white scale-100 opacity-100 shadow-[0_0_8px_rgba(255,255,255,0.9)]'
                          : isLight
                          ? 'bg-black scale-0 opacity-0 group-hover:scale-75 group-hover:opacity-60'
                          : 'bg-white scale-0 opacity-0 group-hover:scale-75 group-hover:opacity-70'
                      }`}
                    />
                    <span>{item.label}</span>
                    {item.badge && (
                      <span
                        className={`ml-0.5 px-1.5 py-0.5 rounded-full text-[9px] font-bold tabular-nums ${
                          isLight
                            ? 'bg-black text-white'
                            : 'bg-white text-black'
                        }`}
                      >
                        {item.badge}
                      </span>
                    )}
                    {isActive && (
                      <motion.span
                        layoutId="cosmic-nav-underline"
                        transition={{ type: 'spring', stiffness: 460, damping: 34 }}
                        className={`absolute left-1 right-1 -bottom-0.5 h-[1.5px] rounded-full ${
                          isLight ? 'bg-black' : 'bg-white'
                        }`}
                      />
                    )}
                  </button>
                );
              })}
            </nav>

            {/* Right Zone: Animated SOUND Button + Dark/Light Switch + Profile + Pill CTA */}
            <div className="flex items-center gap-2 shrink-0">
              {/* SOUND Toggle with Animated Level Bars */}
              <button
                type="button"
                data-apex-mute-toggle="true"
                onClick={() => {
                  audioEngine.unlockAudio();
                  onToggleMute();
                }}
                aria-label={isMuted ? 'Unmute Cosmic Audio' : 'Mute Cosmic Audio'}
                className={`h-8 px-3 rounded-full border text-[10px] font-mono uppercase tracking-[0.14em] flex items-center gap-2 cursor-pointer transition-colors ${
                  isLight
                    ? 'bg-black/[0.04] hover:bg-black/10 border-black/15 text-black'
                    : 'bg-white/[0.05] hover:bg-white/12 border-white/15 text-white'
                }`}
              >
                <span className="flex items-end gap-[2px] h-2.5" aria-hidden="true">
                  <span
                    className={`w-[2px] rounded-full transition-all ${
                      isMuted ? 'h-[2px] opacity-40' : 'h-2.5 animate-pulse'
                    } ${isLight ? 'bg-black' : 'bg-white'}`}
                  />
                  <span
                    className={`w-[2px] rounded-full transition-all ${
                      isMuted ? 'h-[2px] opacity-40' : 'h-1.5 animate-pulse'
                    } ${isLight ? 'bg-black' : 'bg-white'}`}
                  />
                  <span
                    className={`w-[2px] rounded-full transition-all ${
                      isMuted ? 'h-[2px] opacity-40' : 'h-2 animate-pulse'
                    } ${isLight ? 'bg-black' : 'bg-white'}`}
                  />
                </span>
                <span className="hidden sm:inline">{isMuted ? 'Sound Off' : 'Sound'}</span>
              </button>

              {/* Appearance Mode Switch (#000000 <-> #F2F2F0) */}
              {onToggleUiTheme && (
                <button
                  type="button"
                  onClick={() => {
                    audioEngine.unlockAudio();
                    onToggleUiTheme();
                  }}
                  title={isLight ? 'Switch to Obsidian Space (#000000)' : 'Switch to Light Editorial (#F2F2F0)'}
                  aria-label="Toggle Light or Dark Appearance"
                  className={`w-8 h-8 rounded-full border flex items-center justify-center cursor-pointer transition-colors ${
                    isLight
                      ? 'bg-black/[0.05] hover:bg-black hover:text-white border-black/15 text-black'
                      : 'bg-white/[0.05] hover:bg-white hover:text-black border-white/15 text-white'
                  }`}
                >
                  {isLight ? <Moon className="w-3.5 h-3.5" /> : <Sun className="w-3.5 h-3.5" />}
                </button>
              )}

              {/* Profile Trigger with Full-Color Photo */}
              {onOpenProfileSettings && (
                <button
                  type="button"
                  onClick={() => {
                    audioEngine.playUiClick();
                    onOpenProfileSettings();
                  }}
                  title="Profile & Appearance Settings"
                  className={`hidden sm:inline-flex items-center gap-2 pl-1 pr-2.5 py-0.5 rounded-full border transition-colors cursor-pointer ${
                    isLight
                      ? 'border-black/15 hover:border-black/40 bg-black/[0.03]'
                      : 'border-white/15 hover:border-white/40 bg-white/[0.04]'
                  }`}
                >
                  <MemberAvatar member={activeMember} size="xs" ringAccent="white" />
                  <span className={`text-[10px] font-mono font-semibold ${isLight ? 'text-black' : 'text-white'}`}>
                    {isAdminAuth ? 'ADMIN' : activeMember.name}
                  </span>
                </button>
              )}

              {/* Pill-Shaped Primary CTA (Default Selecting Color: White in Dark Mode / Black in Light Mode) */}
              <motion.button
                type="button"
                whileHover={{ scale: 1.03 }}
                whileTap={{ scale: 0.97 }}
                onClick={() => navigateAndClose(isAdminAuth ? 'admin' : 'leaderboard')}
                className={`h-8 px-4 rounded-full font-mono text-[10px] font-bold uppercase tracking-[0.14em] flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                  isLight
                    ? 'bg-black text-white hover:bg-zinc-800'
                    : 'bg-white text-black hover:bg-zinc-200'
                }`}
              >
                <span>{isAdminAuth ? 'Control' : 'Standings'}</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </motion.button>
            </div>
          </header>

          {/* Compact Scrollable Chapter Pills for Mobile/Tablet */}
          <div
            className={`lg:hidden pointer-events-auto mt-2 flex items-center gap-1.5 px-2.5 py-1.5 rounded-full backdrop-blur-xl border overflow-x-auto scrollbar-none text-[10px] font-mono uppercase tracking-wider ${
              isLight
                ? 'bg-[#F2F2F0]/90 border-black/15'
                : 'bg-[#050507]/90 border-white/12'
            }`}
          >
            {navItems.map((item) => {
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => navigateAndClose(item.id)}
                  className={`px-3 py-1 rounded-full whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                    active
                      ? isLight
                        ? 'bg-black text-white font-bold'
                        : 'bg-white text-black font-bold'
                      : isLight
                      ? 'text-zinc-600 hover:text-black'
                      : 'text-zinc-400 hover:text-white'
                  }`}
                >
                  {item.num} {item.label}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Fullscreen Cosmic Navigation Drawer */}
      <AnimatePresence>
        {drawerOpen && (
          <motion.div
            initial={{ opacity: 0, y: '-100%' }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: '-100%' }}
            transition={{ duration: 0.36, ease: [0.22, 1, 0.36, 1] }}
            className={`fixed inset-0 z-50 backdrop-blur-xl flex flex-col justify-between p-6 sm:p-10 lg:p-14 overflow-y-auto ${
              isLight ? 'bg-[#F2F2F0]/98 text-black' : 'bg-[#000000]/98 text-white'
            }`}
          >
            <div className="flex flex-wrap items-center justify-between gap-4 max-w-6xl w-full mx-auto">
              <div className="flex items-center gap-3">
                <ApexStackedMonogram />
                <span className="font-display font-bold text-lg tracking-tight">APEX AL SPACE EDITION</span>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    audioEngine.unlockAudio();
                    audioEngine.cycleTrack();
                  }}
                  className={`h-9 px-3.5 rounded-full border text-xs font-mono flex items-center gap-1.5 cursor-pointer transition-colors ${
                    isLight
                      ? 'bg-black/5 border-black/15 hover:bg-black hover:text-white'
                      : 'bg-white/5 border-white/15 hover:bg-white hover:text-black'
                  }`}
                >
                  <span>Switch Score</span>
                </button>

                <button
                  type="button"
                  onClick={onToggleMute}
                  className={`h-9 px-3.5 rounded-full border text-xs font-mono flex items-center gap-1.5 cursor-pointer transition-colors ${
                    isLight
                      ? 'bg-black/5 border-black/15 hover:bg-black hover:text-white'
                      : 'bg-white/5 border-white/15 hover:bg-white hover:text-black'
                  }`}
                >
                  <span>{isMuted ? 'Sound Off' : 'Sound On'}</span>
                </button>

                {onToggleUiTheme && (
                  <button
                    type="button"
                    onClick={onToggleUiTheme}
                    className={`h-9 px-3.5 rounded-full border text-xs font-mono flex items-center gap-1.5 cursor-pointer transition-colors ${
                      isLight
                        ? 'bg-black/5 border-black/15 hover:bg-black hover:text-white'
                        : 'bg-white/5 border-white/15 hover:bg-white hover:text-black'
                    }`}
                  >
                    {isLight ? <Moon className="w-3.5 h-3.5" /> : <Sun className="w-3.5 h-3.5" />}
                    <span>{isLight ? 'Dark Space' : 'Light Editorial'}</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => {
                    setDrawerOpen(false);
                    window.dispatchEvent(new CustomEvent('apex:scroll-to', { detail: { target: 0 } }));
                  }}
                  className={`h-9 px-3.5 rounded-full border text-xs font-mono flex items-center gap-1.5 cursor-pointer transition-colors ${
                    isLight
                      ? 'bg-black/5 border-black/15 hover:bg-black hover:text-white'
                      : 'bg-white/5 border-white/15 hover:bg-white hover:text-black'
                  }`}
                >
                  <ArrowUp className="w-3.5 h-3.5" />
                  <span>Horizon</span>
                </button>

                <button
                  type="button"
                  onClick={() => setDrawerOpen(false)}
                  className={`w-9 h-9 rounded-full border flex items-center justify-center transition-colors cursor-pointer ${
                    isLight
                      ? 'border-black/20 hover:bg-black hover:text-white'
                      : 'border-white/20 hover:bg-white hover:text-black'
                  }`}
                  aria-label="Close Navigation Drawer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Numbered Cosmic Chapters */}
            <div className="my-auto py-8 flex flex-col items-start gap-3 max-w-5xl w-full mx-auto">
              {navItems.map((item, idx) => {
                const isActive = activeTab === item.id;
                return (
                  <motion.button
                    key={item.id}
                    type="button"
                    initial={{ opacity: 0, x: -16 }}
                    animate={{ opacity: 1, x: 0 }}
                    transition={{ delay: 0.03 + idx * 0.03, duration: 0.25 }}
                    onClick={() => navigateAndClose(item.id)}
                    className={`font-display font-bold text-2xl sm:text-4xl lg:text-5xl tracking-tight transition-all cursor-pointer text-left flex items-baseline gap-4 ${
                      isActive
                        ? isLight
                          ? 'text-black translate-x-2'
                          : 'text-white translate-x-2'
                        : isLight
                        ? 'text-black/45 hover:text-black hover:translate-x-1'
                        : 'text-white/45 hover:text-white hover:translate-x-1'
                    }`}
                  >
                    <span className="text-xs sm:text-sm font-mono tabular-nums opacity-60">{item.num}</span>
                    <span>{item.label}</span>
                  </motion.button>
                );
              })}

              {onOpenProfileSettings && (
                <div className="pt-4">
                  <button
                    type="button"
                    onClick={() => {
                      setDrawerOpen(false);
                      onOpenProfileSettings();
                    }}
                    className={`px-4 py-2 rounded-full border text-xs font-mono flex items-center gap-2 cursor-pointer transition-colors ${
                      isLight
                        ? 'bg-black/5 border-black/15 hover:bg-black hover:text-white'
                        : 'bg-white/5 border-white/15 hover:bg-white hover:text-black'
                    }`}
                  >
                    <UserCheck className="w-3.5 h-3.5" />
                    <span>Profile, Photo &amp; Passcode</span>
                  </button>
                </div>
              )}
            </div>

            {/* Bottom Member Telemetry Bar */}
            <div
              className={`pt-5 border-t flex flex-wrap items-center justify-between gap-4 text-xs font-mono max-w-6xl w-full mx-auto ${
                isLight ? 'border-black/15 text-zinc-600' : 'border-white/12 text-zinc-400'
              }`}
            >
              <div className="flex flex-wrap items-center gap-3">
                <MemberAvatar member={activeMember} size="sm" ringAccent="white" />
                <span className={`font-semibold ${isLight ? 'text-black' : 'text-white'}`}>
                  {isAdminAuth ? 'Administrator' : activeMember.name}
                </span>
                <span aria-hidden="true">·</span>
                <span className="tabular-nums">
                  {onlineCount}/{members.length} Online
                </span>
                {wakeUpConfig && !wakeUpConfig.isDeactivated && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="inline-flex items-center gap-1 tabular-nums">
                      <Clock className="w-3 h-3" />
                      {wakeUpConfig.wakeUpTimeSLST || wakeUpConfig.wakeUpTimeUTC || '05:30'} SLST
                    </span>
                  </>
                )}
              </div>

              <button
                type="button"
                onClick={() => {
                  setDrawerOpen(false);
                  onLogout();
                }}
                className={`px-4 py-2 rounded-full border font-semibold flex items-center gap-2 transition-colors cursor-pointer ${
                  isLight
                    ? 'border-black/20 hover:bg-black hover:text-white text-black'
                    : 'border-white/20 hover:bg-white hover:text-black text-white'
                }`}
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>Log Out</span>
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
};
