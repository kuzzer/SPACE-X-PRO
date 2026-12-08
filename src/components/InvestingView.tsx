import React, { useEffect, useMemo, useState } from 'react';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Cell,
} from 'recharts';
import {
  TrendingUp,
  Plus,
  Search,
  Wallet,
  PieChart as PieIcon,
  SlidersHorizontal,
  Edit3,
  Trash2,
  ArrowUpRight,
  ArrowDownRight,
  Landmark,
  Coins,
  ShieldCheck,
  Sparkles,
  Check,
  X,
  RefreshCw,
  Globe,
  ExternalLink,
  Maximize2,
} from 'lucide-react';
import {
  InvestmentCategory,
  InvestmentCurrency,
  InvestmentPosition,
  Member,
} from '../types.ts';
import { CosmicProfile } from '../data/cosmicThemes.ts';
import { PageTitleCard } from './PageTitleCard.tsx';
import { useFirebaseAuth } from '../contexts/FirebaseContext.tsx';
import {
  deleteInvestmentFromFirestore,
  loadCachedInvestments,
  saveInvestmentToFirestore,
  subscribeInvestmentsForUser,
} from '../services/investingSync.ts';
import { soundManager } from '../utils/audio.ts';

export const INVESTING_SITE_URL =
  'https://script.google.com/macros/s/AKfycbzrnSvqMkxpJjswDzCh73WdvmnTN1oURGpx-faTF3wMZVYcTwQ06yj4KFb6GR8cPdWD/exec';

interface InvestingViewProps {
  activeMember: Member;
  activeTeamTheme: CosmicProfile;
}

const CATEGORIES: InvestmentCategory[] = [
  'Stocks & ETFs',
  'Fixed Deposits & T-Bills',
  'Unit Trusts',
  'Crypto',
  'Cash Reserve',
];

const CATEGORY_COLORS: Record<InvestmentCategory, string> = {
  'Stocks & ETFs': '#FFFFFF',
  'Fixed Deposits & T-Bills': '#D4D4D8',
  'Unit Trusts': '#A1A1AA',
  Crypto: '#71717A',
  'Cash Reserve': '#52525B',
};

interface WatchlistIdea {
  id: string;
  name: string;
  ticker: string;
  category: InvestmentCategory;
  currency: InvestmentCurrency;
  defaultInvested: number;
  defaultYieldPct: number;
  riskTag: string;
  summary: string;
}

const WATCHLIST_IDEAS: WatchlistIdea[] = [
  {
    id: 'idea-voo',
    name: 'S&P 500 Core Index ETF',
    ticker: 'VOO',
    category: 'Stocks & ETFs',
    currency: 'USD',
    defaultInvested: 500,
    defaultYieldPct: 10.2,
    riskTag: 'Long-Term Growth',
    summary: 'Broad US large-cap equity compounding benchmark with low expense ratio.',
  },
  {
    id: 'idea-tbill',
    name: 'Sri Lanka 12M Treasury Bill',
    ticker: 'SLTB-12M',
    category: 'Fixed Deposits & T-Bills',
    currency: 'LKR',
    defaultInvested: 150000,
    defaultYieldPct: 9.8,
    riskTag: 'Sovereign Fixed',
    summary: 'Government-backed fixed maturity yield for predictable capital preservation.',
  },
  {
    id: 'idea-unit',
    name: 'Money Market Unit Trust',
    ticker: 'MMF-LKR',
    category: 'Unit Trusts',
    currency: 'LKR',
    defaultInvested: 75000,
    defaultYieldPct: 9.2,
    riskTag: 'Daily Liquidity',
    summary: 'Diversified short-term corporate & treasury instruments with liquid withdrawals.',
  },
  {
    id: 'idea-cse',
    name: 'CSE Blue-Chip Dividend Basket',
    ticker: 'ASPI-20',
    category: 'Stocks & ETFs',
    currency: 'LKR',
    defaultInvested: 100000,
    defaultYieldPct: 12.5,
    riskTag: 'Equity Dividend',
    summary: 'High-dividend Colombo Stock Exchange blue-chip companies.',
  },
  {
    id: 'idea-btc',
    name: 'Bitcoin Core Cold Storage',
    ticker: 'BTC',
    category: 'Crypto',
    currency: 'USD',
    defaultInvested: 250,
    defaultYieldPct: 16.0,
    riskTag: 'High Volatility',
    summary: 'Asymmetric digital store-of-value sleeve sized strictly with capped risk.',
  },
  {
    id: 'idea-cash',
    name: 'Emergency Reserve Account',
    ticker: 'CASH',
    category: 'Cash Reserve',
    currency: 'LKR',
    defaultInvested: 50000,
    defaultYieldPct: 4.5,
    riskTag: 'Zero Drawdown',
    summary: 'Instant-access safety buffer before deploying capital into risk assets.',
  },
];

function formatMoney(amount: number, currency: InvestmentCurrency, compact = false): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  if (compact && Math.abs(safe) >= 1_000_000) {
    return `${currency === 'USD' ? '$' : 'Rs '}${(safe / 1_000_000).toFixed(2)}M`;
  }
  if (compact && Math.abs(safe) >= 10_000) {
    return `${currency === 'USD' ? '$' : 'Rs '}${(safe / 1_000).toFixed(1)}k`;
  }
  const formatted = safe.toLocaleString('en-US', {
    minimumFractionDigits: currency === 'USD' ? 2 : 0,
    maximumFractionDigits: currency === 'USD' ? 2 : 0,
  });
  return currency === 'USD' ? `$${formatted}` : `Rs ${formatted}`;
}

export const InvestingView: React.FC<InvestingViewProps> = ({
  activeMember,
  activeTeamTheme,
}) => {
  const { firebaseUser, authReady, isEmailVerified, reportQuotaExceeded } = useFirebaseAuth();
  const ownerUid = firebaseUser?.uid || '';

  // Primary View Switch: Live Given Investing Site vs Cloud Portfolio Ledger
  const [activeMode, setActiveMode] = useState<'live-site' | 'portfolio-ledger'>('live-site');
  const [frameHeight, setFrameHeight] = useState<'standard' | 'tall' | 'cinema'>('tall');
  const [frameKey, setFrameKey] = useState<number>(0);
  const [isFrameLoading, setIsFrameLoading] = useState<boolean>(true);

  const [positions, setPositions] = useState<InvestmentPosition[]>(() =>
    ownerUid ? loadCachedInvestments(ownerUid) : []
  );
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [syncError, setSyncError] = useState<string>('');
  const [isSaving, setIsSaving] = useState<boolean>(false);

  // Display & Conversion Controls
  const [displayCurrency, setDisplayCurrency] = useState<InvestmentCurrency>('LKR');
  const [fxRateLkrPerUsd, setFxRateLkrPerUsd] = useState<number>(295);

  // Filter & Chart State
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [selectedCategory, setSelectedCategory] = useState<'ALL' | InvestmentCategory>('ALL');
  const [chartMode, setChartMode] = useState<'projection' | 'allocation'>('projection');

  // Compounding Simulator Controls
  const [horizonYears, setHorizonYears] = useState<1 | 3 | 5 | 10>(5);
  const [monthlyContribution, setMonthlyContribution] = useState<number>(25000);
  const [simReturnPct, setSimReturnPct] = useState<number>(11.5);

  // Add / Edit Modal Form State
  const [formOpen, setFormOpen] = useState<boolean>(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [formName, setFormName] = useState<string>('');
  const [formTicker, setFormTicker] = useState<string>('');
  const [formCategory, setFormCategory] = useState<InvestmentCategory>('Stocks & ETFs');
  const [formCurrency, setFormCurrency] = useState<InvestmentCurrency>('LKR');
  const [formInvested, setFormInvested] = useState<string>('');
  const [formCurrent, setFormCurrent] = useState<string>('');
  const [formYield, setFormYield] = useState<string>('10');
  const [formNotes, setFormNotes] = useState<string>('');
  const [formError, setFormError] = useState<string>('');

  // Firestore real-time subscription gated on verified Firebase Auth
  useEffect(() => {
    if (!authReady || !isEmailVerified || !ownerUid) {
      setIsLoading(false);
      return;
    }

    const cached = loadCachedInvestments(ownerUid);
    if (cached.length > 0) {
      setPositions(cached);
    }

    setIsLoading(true);
    const unsub = subscribeInvestmentsForUser(
      ownerUid,
      (items) => {
        setPositions(items);
        setSyncError('');
        setIsLoading(false);
      },
      (_err, quota) => {
        setIsLoading(false);
        if (quota) {
          reportQuotaExceeded();
          setSyncError('Firestore quota paused live sync — showing locally cached holdings.');
        } else {
          setSyncError('Unable to reach cloud ledger right now — local cache active.');
        }
      }
    );

    return () => unsub();
  }, [authReady, isEmailVerified, ownerUid, reportQuotaExceeded]);

  const convertToDisplay = (amount: number, fromCurrency: InvestmentCurrency): number => {
    const safeFx = fxRateLkrPerUsd > 0 ? fxRateLkrPerUsd : 295;
    if (fromCurrency === displayCurrency) return amount;
    if (fromCurrency === 'USD' && displayCurrency === 'LKR') return amount * safeFx;
    return amount / safeFx;
  };

  const metrics = useMemo(() => {
    let totalInvested = 0;
    let totalCurrent = 0;
    let weightedYieldSum = 0;

    for (const item of positions) {
      const inv = convertToDisplay(item.investedAmount, item.currency);
      const cur = convertToDisplay(item.currentValue, item.currency);
      totalInvested += inv;
      totalCurrent += cur;
      weightedYieldSum += cur * item.annualYieldPct;
    }

    const netGain = totalCurrent - totalInvested;
    const roiPct = totalInvested > 0 ? (netGain / totalInvested) * 100 : 0;
    const weightedYieldPct = totalCurrent > 0 ? weightedYieldSum / totalCurrent : 0;
    const estAnnualIncome = totalCurrent * (weightedYieldPct / 100);

    return {
      totalInvested,
      totalCurrent,
      netGain,
      roiPct,
      weightedYieldPct,
      estAnnualIncome,
    };
  }, [positions, displayCurrency, fxRateLkrPerUsd]);

  const allocationData = useMemo(() => {
    const map = new Map<InvestmentCategory, number>();
    for (const cat of CATEGORIES) map.set(cat, 0);
    for (const item of positions) {
      const prev = map.get(item.category) || 0;
      map.set(item.category, prev + convertToDisplay(item.currentValue, item.currency));
    }
    const total = Array.from(map.values()).reduce((a, b) => a + b, 0);
    return CATEGORIES.map((cat) => {
      const val = Math.round((map.get(cat) || 0) * 100) / 100;
      const pct = total > 0 ? (val / total) * 100 : 0;
      return {
        category: cat,
        shortName:
          cat === 'Fixed Deposits & T-Bills'
            ? 'Fixed / T-Bills'
            : cat === 'Stocks & ETFs'
              ? 'Stocks & ETFs'
              : cat,
        value: val,
        pct: Math.round(pct * 10) / 10,
        color: cat === 'Stocks & ETFs' ? activeTeamTheme.primaryHex : CATEGORY_COLORS[cat],
      };
    });
  }, [positions, displayCurrency, fxRateLkrPerUsd, activeTeamTheme.primaryHex]);

  const projectionData = useMemo(() => {
    const monthlyRate = simReturnPct / 100 / 12;
    const startingBase = metrics.totalCurrent;
    const totalMonths = horizonYears * 12;
    const points: Array<{ label: string; value: number; principal: number }> = [];

    let balance = startingBase;
    let contributed = startingBase;

    const stepMonths = horizonYears === 1 ? 1 : horizonYears === 3 ? 3 : horizonYears === 5 ? 6 : 12;

    for (let m = 0; m <= totalMonths; m++) {
      if (m % stepMonths === 0 || m === totalMonths) {
        const label =
          m === 0
            ? 'Now'
            : horizonYears === 1
              ? `M${m}`
              : `Y${(m / 12).toFixed(m % 12 === 0 ? 0 : 1)}`;
        points.push({
          label,
          value: Math.round(balance),
          principal: Math.round(contributed),
        });
      }
      balance = balance * (1 + monthlyRate) + monthlyContribution;
      contributed += monthlyContribution;
    }

    return points;
  }, [metrics.totalCurrent, horizonYears, monthlyContribution, simReturnPct]);

  const projectedFinal = projectionData[projectionData.length - 1] || { value: 0, principal: 0 };

  const filteredPositions = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return positions.filter((item) => {
      if (selectedCategory !== 'ALL' && item.category !== selectedCategory) return false;
      if (!q) return true;
      return (
        item.name.toLowerCase().includes(q) ||
        (item.ticker || '').toLowerCase().includes(q) ||
        item.category.toLowerCase().includes(q) ||
        (item.notes || '').toLowerCase().includes(q)
      );
    });
  }, [positions, searchQuery, selectedCategory]);

  const openAddModal = (idea?: WatchlistIdea) => {
    soundManager.playTick();
    setEditingId(null);
    setFormError('');
    if (idea) {
      setFormName(idea.name);
      setFormTicker(idea.ticker);
      setFormCategory(idea.category);
      setFormCurrency(idea.currency);
      setFormInvested(String(idea.defaultInvested));
      setFormCurrent(String(idea.defaultInvested));
      setFormYield(String(idea.defaultYieldPct));
      setFormNotes(idea.summary);
    } else {
      setFormName('');
      setFormTicker('');
      setFormCategory('Stocks & ETFs');
      setFormCurrency(displayCurrency);
      setFormInvested('');
      setFormCurrent('');
      setFormYield('10.0');
      setFormNotes('');
    }
    setFormOpen(true);
  };

  const openEditModal = (item: InvestmentPosition) => {
    soundManager.playTick();
    setEditingId(item.id);
    setFormError('');
    setFormName(item.name);
    setFormTicker(item.ticker || '');
    setFormCategory(item.category);
    setFormCurrency(item.currency);
    setFormInvested(String(item.investedAmount));
    setFormCurrent(String(item.currentValue));
    setFormYield(String(item.annualYieldPct));
    setFormNotes(item.notes || '');
    setFormOpen(true);
  };

  const handleSavePosition = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');

    const cleanName = formName.trim();
    if (!cleanName) {
      setFormError('Please enter an asset or fund name.');
      return;
    }

    const investedNum = Number(formInvested);
    const currentNum = formCurrent.trim() === '' ? investedNum : Number(formCurrent);
    const yieldNum = Number(formYield);

    if (!Number.isFinite(investedNum) || investedNum < 0) {
      setFormError('Invested capital must be 0 or greater.');
      return;
    }
    if (!Number.isFinite(currentNum) || currentNum < 0) {
      setFormError('Current value must be 0 or greater.');
      return;
    }
    if (!Number.isFinite(yieldNum) || yieldNum < -100 || yieldNum > 500) {
      setFormError('Expected annual yield must be between -100% and 500%.');
      return;
    }
    if (!ownerUid) {
      setFormError('Verified Google sign-in is required to persist holdings.');
      return;
    }

    setIsSaving(true);
    try {
      const existing = editingId ? positions.find((p) => p.id === editingId) : undefined;
      const nowIso = new Date().toISOString();
      const draft: InvestmentPosition = {
        id: editingId || `inv-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        ownerUid,
        memberId: activeMember.id,
        name: cleanName.slice(0, 120),
        ticker: formTicker.trim().toUpperCase().slice(0, 24) || undefined,
        category: formCategory,
        currency: formCurrency,
        investedAmount: investedNum,
        currentValue: currentNum,
        annualYieldPct: yieldNum,
        notes: formNotes.trim().slice(0, 400) || undefined,
        createdAt: existing?.createdAt || nowIso,
        updatedAt: nowIso,
      };

      const saved = await saveInvestmentToFirestore(draft);
      setPositions((prev) => {
        const exists = prev.some((p) => p.id === saved.id);
        return exists
          ? prev.map((p) => (p.id === saved.id ? saved : p))
          : [saved, ...prev];
      });
      soundManager.playSuccessChime();
      setFormOpen(false);
    } catch (err: any) {
      setFormError(err?.message || 'Could not save position.');
    } finally {
      setIsSaving(false);
    }
  };

  const handleDeletePosition = async (item: InvestmentPosition) => {
    soundManager.playTick();
    try {
      setPositions((prev) => prev.filter((p) => p.id !== item.id));
      await deleteInvestmentFromFirestore(item.id);
    } catch (err: any) {
      setSyncError(err?.message || 'Delete failed — restoring cached list.');
      setPositions(loadCachedInvestments(ownerUid));
    }
  };

  const handleQuickDeposit = async (item: InvestmentPosition, addAmount: number) => {
    soundManager.playTick();
    const updated: InvestmentPosition = {
      ...item,
      investedAmount: Math.max(0, Number((item.investedAmount + addAmount).toFixed(2))),
      currentValue: Math.max(0, Number((item.currentValue + addAmount).toFixed(2))),
      updatedAt: new Date().toISOString(),
    };
    try {
      const saved = await saveInvestmentToFirestore(updated);
      setPositions((prev) => prev.map((p) => (p.id === saved.id ? saved : p)));
    } catch (err: any) {
      setSyncError(err?.message || 'Quick deposit failed.');
    }
  };

  const frameHeightClass =
    frameHeight === 'standard'
      ? 'h-[640px]'
      : frameHeight === 'cinema'
        ? 'h-[82vh] min-h-[760px]'
        : 'h-[860px]';

  return (
    <div className="space-y-6">
      {/* Floating Editorial Numbered Title Bar */}
      <PageTitleCard
        stepNumber="06"
        kicker="Investing"
        kickerIcon={<TrendingUp className="w-4 h-4" />}
        title="Money Investing"
        titleIcon={<Wallet className="w-5 h-5" />}
        subtitle="Open your connected investing portal or manage personal holdings."
        topBar={
          <>
            <div className="text-zinc-400">
              Account: <strong className="text-white">{activeMember.name}</strong>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {/* Primary Sub-Mode Switcher */}
              <div className="inline-flex items-center gap-1 p-1 rounded-full bg-white/[0.045] border border-white/12">
                <button
                  type="button"
                  onClick={() => {
                    soundManager.playTick();
                    setActiveMode('live-site');
                  }}
                  className={`px-3 py-1 rounded-full text-[11px] font-mono font-bold transition-colors cursor-pointer flex items-center gap-1.5 ${
                    activeMode === 'live-site'
                      ? 'bg-[#FFFFFF] text-black'
                      : 'text-zinc-300 hover:text-white'
                  }`}
                  style={
                    activeMode === 'live-site'
                      ? {
                          backgroundColor: activeTeamTheme.primaryHex,
                          color: activeTeamTheme.textOnPrimary,
                        }
                      : undefined
                  }
                >
                  <Globe className="w-3 h-3" />
                  <span>Live Investing Site</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    soundManager.playTick();
                    setActiveMode('portfolio-ledger');
                  }}
                  className={`px-3 py-1 rounded-full text-[11px] font-mono font-bold transition-colors cursor-pointer flex items-center gap-1.5 ${
                    activeMode === 'portfolio-ledger'
                      ? 'bg-[#FFFFFF] text-black'
                      : 'text-zinc-300 hover:text-white'
                  }`}
                  style={
                    activeMode === 'portfolio-ledger'
                      ? {
                          backgroundColor: activeTeamTheme.primaryHex,
                          color: activeTeamTheme.textOnPrimary,
                        }
                      : undefined
                  }
                >
                  <TrendingUp className="w-3 h-3" />
                  <span>Personal Ledger ({positions.length})</span>
                </button>
              </div>
            </div>
          </>
        }
        rightContent={
          <div className="flex flex-wrap items-center gap-2.5">
            {activeMode === 'live-site' ? (
              <a
                href={INVESTING_SITE_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="px-5 py-2.5 rounded-full text-xs font-mono font-bold flex items-center gap-2 cursor-pointer transition-all shadow-lg whitespace-nowrap"
                style={{
                  backgroundColor: activeTeamTheme.primaryHex,
                  color: activeTeamTheme.textOnPrimary,
                }}
              >
                <ExternalLink className="w-3.5 h-3.5" />
                <span>Open Full Site</span>
              </a>
            ) : (
              <button
                type="button"
                onClick={() => openAddModal()}
                className="px-5 py-2.5 rounded-full text-xs font-mono font-bold flex items-center gap-2 cursor-pointer transition-all shadow-lg whitespace-nowrap"
                style={{
                  backgroundColor: activeTeamTheme.primaryHex,
                  color: activeTeamTheme.textOnPrimary,
                }}
              >
                <Plus className="w-4 h-4" />
                <span>Add Holding</span>
              </button>
            )}
          </div>
        }
      />

      {activeMode === 'live-site' ? (
        /* PRIMARY VIEW: Live Embedded Investing Web App */
        <div className="cosmic-panel rounded-[28px] overflow-hidden border border-white/14 shadow-2xl">
          {/* Embedded Frame Control Strip */}
          <div className="px-4 sm:px-6 py-3 border-b border-white/10 bg-white/[0.025] flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <span className="w-2 h-2 rounded-full bg-[#FFFFFF] shrink-0" />
              <span className="text-xs font-mono text-zinc-300 truncate max-w-[260px] sm:max-w-md">
                {INVESTING_SITE_URL}
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="inline-flex items-center gap-0.5 p-0.5 rounded-full bg-white/[0.045] border border-white/10 text-[11px] font-mono">
                {(['standard', 'tall', 'cinema'] as const).map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => {
                      soundManager.playTick();
                      setFrameHeight(preset);
                    }}
                    className={`px-2.5 py-1 rounded-full capitalize transition-colors cursor-pointer ${
                      frameHeight === preset
                        ? 'bg-white text-black font-bold'
                        : 'text-zinc-300 hover:text-white'
                    }`}
                  >
                    {preset}
                  </button>
                ))}
              </div>

              <button
                type="button"
                onClick={() => {
                  soundManager.playTick();
                  setIsFrameLoading(true);
                  setFrameKey((k) => k + 1);
                }}
                className="px-3 py-1.5 rounded-full bg-white/[0.05] hover:bg-white/12 border border-white/12 text-xs font-mono text-zinc-200 hover:text-white flex items-center gap-1.5 cursor-pointer transition-colors"
                title="Reload embedded investing portal"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${isFrameLoading ? 'animate-spin text-[#FFFFFF]' : ''}`} />
                <span>Reload</span>
              </button>

              <a
                href={INVESTING_SITE_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="px-3 py-1.5 rounded-full bg-white/[0.05] hover:bg-white/12 border border-white/12 text-xs font-mono text-zinc-200 hover:text-white flex items-center gap-1.5 cursor-pointer transition-colors"
              >
                <Maximize2 className="w-3.5 h-3.5 text-[#FFFFFF]" />
                <span>New Tab</span>
              </a>
            </div>
          </div>

          {/* Live Google Apps Script Iframe Viewport */}
          <div className={`relative w-full bg-[#090D14] ${frameHeightClass}`}>
            {isFrameLoading && (
              <div className="absolute inset-0 z-10 flex flex-col items-center justify-center gap-3 bg-[#070A10]/90 backdrop-blur-sm text-center p-6">
                <RefreshCw className="w-7 h-7 animate-spin text-[#FFFFFF]" />
                <div className="space-y-1">
                  <p className="text-sm font-display font-bold text-white">
                    Connecting to Money Investing Portal...
                  </p>
                  <p className="text-xs text-zinc-400">
                    Loading your live Apps Script dashboard right inside APEX AL SPACE EDITION.
                  </p>
                </div>
              </div>
            )}

            <iframe
              key={frameKey}
              src={INVESTING_SITE_URL}
              title="Money Investing Live Portal"
              onLoad={() => setIsFrameLoading(false)}
              allow="clipboard-read; clipboard-write; fullscreen"
              referrerPolicy="no-referrer-when-downgrade"
              className="w-full h-full border-0 bg-white"
            />
          </div>
        </div>
      ) : (
        /* SECONDARY VIEW: Private Cloud Portfolio Ledger & Compounding Tools */
        <div className="space-y-6">
          <div className="cosmic-panel rounded-2xl px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs font-mono">
            <div className="flex items-center gap-2 text-zinc-300">
              <ShieldCheck className="w-4 h-4 text-[#FFFFFF]" />
              <span>Private Firestore Cloud Ledger · Display Currency</span>
            </div>

            <div className="flex flex-wrap items-center gap-3 text-zinc-400 tabular-nums">
              <div className="inline-flex items-center rounded-full bg-white/[0.045] border border-white/12 p-0.5">
                {(['LKR', 'USD'] as const).map((cur) => (
                  <button
                    key={cur}
                    type="button"
                    onClick={() => {
                      soundManager.playTick();
                      setDisplayCurrency(cur);
                      setMonthlyContribution(cur === 'USD' ? 150 : 25000);
                    }}
                    className={`px-2.5 py-0.5 rounded-full text-[11px] font-mono font-bold transition-colors cursor-pointer ${
                      displayCurrency === cur
                        ? 'bg-[#FFFFFF] text-black'
                        : 'text-zinc-300 hover:text-white'
                    }`}
                    style={
                      displayCurrency === cur
                        ? {
                            backgroundColor: activeTeamTheme.primaryHex,
                            color: activeTeamTheme.textOnPrimary,
                          }
                        : undefined
                    }
                  >
                    {cur}
                  </button>
                ))}
              </div>
              <label className="inline-flex items-center gap-1.5 text-[11px]">
                <span>1 USD =</span>
                <input
                  type="number"
                  min={1}
                  max={2000}
                  value={fxRateLkrPerUsd}
                  onChange={(e) => setFxRateLkrPerUsd(Math.max(1, Number(e.target.value) || 295))}
                  className="w-16 px-2 py-0.5 rounded-lg bg-white/[0.06] border border-white/15 text-white font-mono text-[11px] text-right tabular-nums"
                  aria-label="LKR per USD exchange rate"
                />
                <span>LKR</span>
              </label>
            </div>
          </div>

          {syncError && (
            <div className="rounded-2xl border border-amber-500/40 bg-amber-500/10 px-4 py-3 text-xs text-amber-200 flex items-center justify-between gap-3">
              <span>{syncError}</span>
              <button
                type="button"
                onClick={() => setSyncError('')}
                className="text-amber-300 hover:text-white cursor-pointer"
                aria-label="Dismiss notice"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          )}

          {/* Portfolio KPI Row */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="cosmic-panel rounded-2xl p-5 space-y-1.5">
              <div className="flex items-center justify-between text-[11px] font-mono text-zinc-400">
                <span>TOTAL PORTFOLIO VALUE</span>
                <Wallet className="w-4 h-4 text-[#FFFFFF]" />
              </div>
              <div className="text-2xl sm:text-3xl font-display font-bold text-white tabular-nums">
                {formatMoney(metrics.totalCurrent, displayCurrency)}
              </div>
              <div className="text-[11px] font-mono text-zinc-400 tabular-nums">
                {positions.length} active {positions.length === 1 ? 'position' : 'positions'}
              </div>
            </div>

            <div className="cosmic-panel rounded-2xl p-5 space-y-1.5">
              <div className="flex items-center justify-between text-[11px] font-mono text-zinc-400">
                <span>CAPITAL INVESTED</span>
                <Landmark className="w-4 h-4 text-sky-400" />
              </div>
              <div className="text-2xl sm:text-3xl font-display font-bold text-white tabular-nums">
                {formatMoney(metrics.totalInvested, displayCurrency)}
              </div>
              <div className="text-[11px] font-mono text-zinc-400 tabular-nums">
                Cost basis in {displayCurrency}
              </div>
            </div>

            <div className="cosmic-panel rounded-2xl p-5 space-y-1.5">
              <div className="flex items-center justify-between text-[11px] font-mono text-zinc-400">
                <span>NET PROFIT / LOSS</span>
                {metrics.netGain >= 0 ? (
                  <ArrowUpRight className="w-4 h-4 text-[#FFFFFF]" />
                ) : (
                  <ArrowDownRight className="w-4 h-4 text-rose-400" />
                )}
              </div>
              <div
                className={`text-2xl sm:text-3xl font-display font-bold tabular-nums ${
                  metrics.netGain >= 0 ? 'text-[#FFFFFF]' : 'text-rose-400'
                }`}
              >
                {metrics.netGain >= 0 ? '+' : ''}
                {formatMoney(metrics.netGain, displayCurrency)}
              </div>
              <div className="text-[11px] font-mono text-zinc-400 tabular-nums">
                Total Return: {metrics.roiPct >= 0 ? '+' : ''}
                {metrics.roiPct.toFixed(1)}%
              </div>
            </div>

            <div className="cosmic-panel rounded-2xl p-5 space-y-1.5">
              <div className="flex items-center justify-between text-[11px] font-mono text-zinc-400">
                <span>WEIGHTED ANNUAL YIELD</span>
                <TrendingUp className="w-4 h-4 text-[#FFFFFF]" />
              </div>
              <div className="text-2xl sm:text-3xl font-display font-bold text-white tabular-nums">
                {metrics.weightedYieldPct.toFixed(1)}%
              </div>
              <div className="text-[11px] font-mono text-[#FFFFFF] tabular-nums">
                ~{formatMoney(metrics.estAnnualIncome, displayCurrency, true)} / yr projected
              </div>
            </div>
          </div>

          {/* Analytics Chart & Compounding Simulator */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
            <div className="lg:col-span-8 cosmic-panel rounded-[26px] p-5 sm:p-6 flex flex-col justify-between space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <div className="text-[11px] font-mono text-zinc-400 tracking-wider uppercase">
                    {chartMode === 'projection' ? 'Compounding Horizon' : 'Portfolio Allocation'}
                  </div>
                  <h2 className="text-lg sm:text-xl font-display font-bold text-white">
                    {chartMode === 'projection'
                      ? `${horizonYears}-Year Projected Wealth Curve`
                      : 'Allocation Across Asset Classes'}
                  </h2>
                </div>

                <div className="inline-flex items-center gap-1 p-1 rounded-full bg-white/[0.045] border border-white/10">
                  <button
                    type="button"
                    onClick={() => {
                      soundManager.playTick();
                      setChartMode('projection');
                    }}
                    className={`px-3 py-1 rounded-full text-xs font-mono font-bold transition-colors cursor-pointer flex items-center gap-1.5 ${
                      chartMode === 'projection'
                        ? 'bg-[#FFFFFF] text-black'
                        : 'text-zinc-300 hover:text-white'
                    }`}
                    style={
                      chartMode === 'projection'
                        ? {
                            backgroundColor: activeTeamTheme.primaryHex,
                            color: activeTeamTheme.textOnPrimary,
                          }
                        : undefined
                    }
                  >
                    <TrendingUp className="w-3.5 h-3.5" />
                    <span>Compounding</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      soundManager.playTick();
                      setChartMode('allocation');
                    }}
                    className={`px-3 py-1 rounded-full text-xs font-mono font-bold transition-colors cursor-pointer flex items-center gap-1.5 ${
                      chartMode === 'allocation'
                        ? 'bg-[#FFFFFF] text-black'
                        : 'text-zinc-300 hover:text-white'
                    }`}
                    style={
                      chartMode === 'allocation'
                        ? {
                            backgroundColor: activeTeamTheme.primaryHex,
                            color: activeTeamTheme.textOnPrimary,
                          }
                        : undefined
                    }
                  >
                    <PieIcon className="w-3.5 h-3.5" />
                    <span>Allocation</span>
                  </button>
                </div>
              </div>

              <div className="h-[280px] w-full">
                {chartMode === 'projection' ? (
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart data={projectionData} margin={{ top: 10, right: 12, left: 4, bottom: 0 }}>
                      <defs>
                        <linearGradient id="invValueGrad" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="5%" stopColor={activeTeamTheme.primaryHex} stopOpacity={0.35} />
                          <stop offset="95%" stopColor={activeTeamTheme.primaryHex} stopOpacity={0.0} />
                        </linearGradient>
                      </defs>
                      <CartesianGrid strokeDasharray="3 3" stroke="rgba(148, 163, 184, 0.14)" />
                      <XAxis dataKey="label" stroke="#94a3b8" fontSize={11} tickLine={false} axisLine={false} />
                      <YAxis
                        stroke="#94a3b8"
                        fontSize={11}
                        tickLine={false}
                        axisLine={false}
                        tickFormatter={(v) => formatMoney(Number(v), displayCurrency, true)}
                        width={78}
                      />
                      <Tooltip
                        contentStyle={{
                          backgroundColor: '#090D14',
                          borderColor: 'rgba(255,255,255,0.14)',
                          borderRadius: '14px',
                          fontSize: '12px',
                          color: '#f8fafc',
                        }}
                        formatter={(val: any, name: any) => [
                          formatMoney(Number(val), displayCurrency),
                          name === 'value' ? 'Projected Value' : 'Total Contributed',
                        ]}
                      />
                      <Area
                        type="monotone"
                        dataKey="principal"
                        stroke="#64748b"
                        strokeWidth={1.75}
                        strokeDasharray="4 4"
                        fill="transparent"
                      />
                      <Area
                        type="monotone"
                        dataKey="value"
                        stroke={activeTeamTheme.primaryHex}
                        strokeWidth={2.5}
                        fillOpacity={1}
                        fill="url(#invValueGrad)"
                      />
                    </AreaChart>
                  </ResponsiveContainer>
                ) : (
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={allocationData} margin={{ top: 10, right: 12, left: 4, bottom: 0 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="rgba(148, 163, 184, 0.14)" />
                      <XAxis dataKey="shortName" stroke="#94a3b8" fontSize={11} tickLine={false} axisLine={false} />
                      <YAxis
                        stroke="#94a3b8"
                        fontSize={11}
                        tickLine={false}
                        axisLine={false}
                        tickFormatter={(v) => formatMoney(Number(v), displayCurrency, true)}
                        width={78}
                      />
                      <Tooltip
                        contentStyle={{
                          backgroundColor: '#090D14',
                          borderColor: 'rgba(255,255,255,0.14)',
                          borderRadius: '14px',
                          fontSize: '12px',
                          color: '#f8fafc',
                        }}
                        formatter={(val: any) => [formatMoney(Number(val), displayCurrency), 'Holdings Value']}
                      />
                      <Bar dataKey="value" radius={[8, 8, 0, 0]}>
                        {allocationData.map((entry) => (
                          <Cell key={entry.category} fill={entry.color} />
                        ))}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                )}
              </div>

              <div className="grid grid-cols-3 gap-3 pt-2 border-t border-white/10 text-xs font-mono tabular-nums">
                <div>
                  <span className="text-zinc-400 block text-[10px]">PROJECTED IN {horizonYears}Y</span>
                  <strong className="text-white text-sm sm:text-base">
                    {formatMoney(projectedFinal.value, displayCurrency, true)}
                  </strong>
                </div>
                <div>
                  <span className="text-zinc-400 block text-[10px]">TOTAL CONTRIBUTED</span>
                  <strong className="text-zinc-200 text-sm sm:text-base">
                    {formatMoney(projectedFinal.principal, displayCurrency, true)}
                  </strong>
                </div>
                <div>
                  <span className="text-zinc-400 block text-[10px]">COMPOUND GAIN</span>
                  <strong className="text-[#FFFFFF] text-sm sm:text-base">
                    +{formatMoney(Math.max(0, projectedFinal.value - projectedFinal.principal), displayCurrency, true)}
                  </strong>
                </div>
              </div>
            </div>

            <div className="lg:col-span-4 cosmic-panel rounded-[26px] p-5 sm:p-6 flex flex-col justify-between space-y-5">
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <SlidersHorizontal className="w-4 h-4 text-[#FFFFFF]" />
                    <h3 className="text-base font-display font-bold text-white">
                      Compounding Planner
                    </h3>
                  </div>
                  {positions.length > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        soundManager.playTick();
                        setSimReturnPct(Number(metrics.weightedYieldPct.toFixed(1)) || 10);
                      }}
                      className="text-[11px] font-mono text-[#FFFFFF] hover:underline cursor-pointer"
                    >
                      Sync Portfolio Yield
                    </button>
                  )}
                </div>

                <div className="space-y-1.5">
                  <span className="text-[11px] font-mono text-zinc-400 block">Time Horizon</span>
                  <div className="grid grid-cols-4 gap-1.5">
                    {([1, 3, 5, 10] as const).map((yrs) => (
                      <button
                        key={yrs}
                        type="button"
                        onClick={() => {
                          soundManager.playTick();
                          setHorizonYears(yrs);
                          setChartMode('projection');
                        }}
                        className={`py-2 rounded-xl text-xs font-mono font-bold border transition-all cursor-pointer ${
                          horizonYears === yrs
                            ? 'bg-[#FFFFFF] text-black border-[#FFFFFF]'
                            : 'bg-white/[0.04] border-white/10 text-zinc-300 hover:border-white/25'
                        }`}
                        style={
                          horizonYears === yrs
                            ? {
                                backgroundColor: activeTeamTheme.primaryHex,
                                borderColor: activeTeamTheme.primaryHex,
                                color: activeTeamTheme.textOnPrimary,
                              }
                            : undefined
                        }
                      >
                        {yrs}Y
                      </button>
                    ))}
                  </div>
                </div>

                <div className="space-y-2">
                  <div className="flex items-center justify-between text-xs font-mono">
                    <span className="text-zinc-400">Monthly Addition</span>
                    <span className="text-white font-bold tabular-nums">
                      {formatMoney(monthlyContribution, displayCurrency)}
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={displayCurrency === 'USD' ? 2000 : 250000}
                    step={displayCurrency === 'USD' ? 25 : 2500}
                    value={monthlyContribution}
                    onChange={(e) => {
                      setMonthlyContribution(Number(e.target.value));
                      setChartMode('projection');
                    }}
                    className="w-full accent-[#FFFFFF] cursor-pointer"
                    aria-label="Monthly deposit contribution"
                  />
                </div>

                <div className="space-y-2">
                  <div className="flex items-center justify-between text-xs font-mono">
                    <span className="text-zinc-400">Expected Annual Return</span>
                    <span className="text-[#FFFFFF] font-bold tabular-nums">
                      {simReturnPct.toFixed(1)}% / yr
                    </span>
                  </div>
                  <input
                    type="range"
                    min={1}
                    max={28}
                    step={0.5}
                    value={simReturnPct}
                    onChange={(e) => {
                      setSimReturnPct(Number(e.target.value));
                      setChartMode('projection');
                    }}
                    className="w-full accent-[#FFFFFF] cursor-pointer"
                    aria-label="Expected annual return percentage"
                  />
                </div>
              </div>

              <div className="rounded-2xl bg-white/[0.04] border border-white/10 p-4 space-y-1.5 text-xs">
                <div className="text-[11px] font-mono text-zinc-400">RULE OF 72 DOUBLING ESTIMATE</div>
                <div className="text-lg font-display font-bold text-white tabular-nums">
                  ~{(72 / Math.max(0.5, simReturnPct)).toFixed(1)} years to double
                </div>
                <p className="text-[11px] text-zinc-400 leading-relaxed">
                  Consistent monthly deposits amplify compounding even when starting small.
                </p>
              </div>
            </div>
          </div>

          {/* Portfolio Holdings Ledger */}
          <div className="cosmic-panel rounded-[26px] p-5 sm:p-6 space-y-5">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div>
                <h2 className="text-lg sm:text-xl font-display font-bold text-white">
                  Portfolio Holdings Ledger
                </h2>
                <p className="text-xs text-zinc-400">
                  Manage your active investments, log top-ups, and track real net gains per asset.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search holdings..."
                    className="pl-8 pr-3 py-1.5 rounded-full bg-white/[0.05] border border-white/12 text-xs text-white placeholder:text-zinc-500 focus:outline-none focus:border-[#FFFFFF]"
                  />
                </div>
                <button
                  type="button"
                  onClick={() => openAddModal()}
                  className="px-4 py-1.5 rounded-full text-xs font-mono font-bold flex items-center gap-1.5 cursor-pointer transition-colors"
                  style={{
                    backgroundColor: activeTeamTheme.primaryHex,
                    color: activeTeamTheme.textOnPrimary,
                  }}
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>New Position</span>
                </button>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              {(['ALL', ...CATEGORIES] as const).map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => {
                    soundManager.playTick();
                    setSelectedCategory(cat);
                  }}
                  className={`px-3 py-1.5 rounded-full text-xs font-mono transition-colors cursor-pointer border ${
                    selectedCategory === cat
                      ? 'bg-[#FFFFFF] text-black font-bold border-[#FFFFFF]'
                      : 'bg-white/[0.04] border-white/10 text-zinc-300 hover:text-white'
                  }`}
                  style={
                    selectedCategory === cat
                      ? {
                          backgroundColor: activeTeamTheme.primaryHex,
                          borderColor: activeTeamTheme.primaryHex,
                          color: activeTeamTheme.textOnPrimary,
                        }
                      : undefined
                  }
                >
                  {cat === 'ALL' ? `All (${positions.length})` : cat}
                </button>
              ))}
            </div>

            {isLoading ? (
              <div className="py-12 flex items-center justify-center gap-3 text-sm text-zinc-400">
                <RefreshCw className="w-4 h-4 animate-spin text-[#FFFFFF]" />
                <span>Loading cloud investment ledger...</span>
              </div>
            ) : filteredPositions.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-white/15 bg-white/[0.02] p-8 text-center space-y-3">
                <div className="w-11 h-11 rounded-2xl bg-[#FFFFFF]/12 border border-[#FFFFFF]/30 text-[#FFFFFF] flex items-center justify-center mx-auto">
                  <Coins className="w-5 h-5" />
                </div>
                <h3 className="text-base font-display font-bold text-white">
                  {positions.length === 0
                    ? 'Start your investment portfolio'
                    : 'No holdings match your current filter'}
                </h3>
                <p className="text-xs text-zinc-400 max-w-md mx-auto">
                  {positions.length === 0
                    ? 'Add your first holding manually or pick a curated starter asset below to watch live net worth & compounding projections update automatically.'
                    : 'Clear your search query or switch back to All categories.'}
                </p>
                <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => openAddModal()}
                    className="px-4 py-2 rounded-full text-xs font-mono font-bold cursor-pointer inline-flex items-center gap-1.5"
                    style={{
                      backgroundColor: activeTeamTheme.primaryHex,
                      color: activeTeamTheme.textOnPrimary,
                    }}
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Add First Holding</span>
                  </button>
                  {positions.length > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        setSearchQuery('');
                        setSelectedCategory('ALL');
                      }}
                      className="px-4 py-2 rounded-full bg-white/[0.06] border border-white/12 text-xs text-zinc-200 hover:text-white cursor-pointer"
                    >
                      Reset Filters
                    </button>
                  )}
                </div>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-white/10 text-[10px] font-mono uppercase tracking-wider text-zinc-400">
                      <th className="py-3 pr-4">Asset &amp; Category</th>
                      <th className="py-3 px-3 text-right">Invested</th>
                      <th className="py-3 px-3 text-right">Current Value</th>
                      <th className="py-3 px-3 text-right">Gain / Loss</th>
                      <th className="py-3 px-3 text-right">Est. Yield</th>
                      <th className="py-3 pl-3 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/8 text-sm">
                    {filteredPositions.map((item) => {
                      const gain = item.currentValue - item.investedAmount;
                      const gainPct = item.investedAmount > 0 ? (gain / item.investedAmount) * 100 : 0;
                      const quickStep = item.currency === 'USD' ? 50 : 10000;

                      return (
                        <tr key={item.id} className="hover:bg-white/[0.03] transition-colors group">
                          <td className="py-3.5 pr-4">
                            <div className="flex items-center gap-3">
                              <span
                                className="w-2.5 h-8 rounded-full shrink-0"
                                style={{
                                  backgroundColor:
                                    item.category === 'Stocks & ETFs'
                                      ? activeTeamTheme.primaryHex
                                      : CATEGORY_COLORS[item.category],
                                }}
                              />
                              <div className="min-w-0">
                                <div className="font-display font-bold text-white flex items-center gap-2">
                                  <span className="truncate">{item.name}</span>
                                  {item.ticker && (
                                    <span className="px-1.5 py-0.5 rounded bg-white/[0.07] text-[10px] font-mono text-zinc-300">
                                      {item.ticker}
                                    </span>
                                  )}
                                </div>
                                <div className="text-[11px] font-mono text-zinc-400 flex items-center gap-2">
                                  <span>{item.category}</span>
                                  <span>·</span>
                                  <span>{item.currency}</span>
                                  {item.notes && (
                                    <span className="hidden sm:inline truncate max-w-[220px] text-zinc-500">
                                      · {item.notes}
                                    </span>
                                  )}
                                </div>
                              </div>
                            </div>
                          </td>

                          <td className="py-3.5 px-3 text-right font-mono text-xs text-zinc-300 tabular-nums whitespace-nowrap">
                            {formatMoney(item.investedAmount, item.currency)}
                          </td>

                          <td className="py-3.5 px-3 text-right font-mono text-sm font-bold text-white tabular-nums whitespace-nowrap">
                            {formatMoney(item.currentValue, item.currency)}
                          </td>

                          <td
                            className={`py-3.5 px-3 text-right font-mono text-xs font-semibold tabular-nums whitespace-nowrap ${
                              gain >= 0 ? 'text-[#FFFFFF]' : 'text-rose-400'
                            }`}
                          >
                            <div>
                              {gain >= 0 ? '+' : ''}
                              {formatMoney(gain, item.currency)}
                            </div>
                            <div className="text-[10px] opacity-80">
                              {gainPct >= 0 ? '+' : ''}
                              {gainPct.toFixed(1)}%
                            </div>
                          </td>

                          <td className="py-3.5 px-3 text-right font-mono text-xs text-zinc-300 tabular-nums whitespace-nowrap">
                            {item.annualYieldPct.toFixed(1)}%
                          </td>

                          <td className="py-3.5 pl-3 text-right whitespace-nowrap">
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => handleQuickDeposit(item, quickStep)}
                                title={`Top up +${formatMoney(quickStep, item.currency)}`}
                                className="px-2 py-1 rounded-lg bg-white/[0.05] hover:bg-[#FFFFFF]/20 border border-white/10 hover:border-[#FFFFFF]/45 text-[10px] font-mono font-bold text-zinc-200 hover:text-[#FFFFFF] cursor-pointer transition-colors"
                              >
                                +{item.currency === 'USD' ? '$50' : '10k'}
                              </button>
                              <button
                                type="button"
                                onClick={() => openEditModal(item)}
                                aria-label={`Edit ${item.name}`}
                                className="p-1.5 rounded-lg bg-white/[0.04] hover:bg-white/12 text-zinc-300 hover:text-white cursor-pointer transition-colors"
                              >
                                <Edit3 className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDeletePosition(item)}
                                aria-label={`Delete ${item.name}`}
                                className="p-1.5 rounded-lg bg-white/[0.04] hover:bg-red-500/20 text-zinc-400 hover:text-rose-400 cursor-pointer transition-colors"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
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

          {/* Curated Watchlist & Quick-Add Templates */}
          <div className="cosmic-panel rounded-[26px] p-5 sm:p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <div className="text-[11px] font-mono text-[#FFFFFF] flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>STARTER INSTRUMENT IDEAS</span>
                </div>
                <h2 className="text-lg font-display font-bold text-white">
                  Quick-Track Watchlist &amp; Diversified Sleeves
                </h2>
              </div>
              <span className="text-[11px] font-mono text-zinc-400">
                Click any template to customize &amp; add to your ledger
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
              {WATCHLIST_IDEAS.map((idea) => (
                <div
                  key={idea.id}
                  className="rounded-2xl bg-white/[0.03] border border-white/10 hover:border-[#FFFFFF]/45 p-4 flex flex-col justify-between gap-3 transition-colors"
                >
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="px-2 py-0.5 rounded-md bg-white/[0.07] font-mono text-[10px] font-bold text-zinc-200">
                        {idea.ticker}
                      </span>
                      <span className="text-[10px] font-mono text-[#FFFFFF] font-semibold">
                        ~{idea.defaultYieldPct}% est. APY
                      </span>
                    </div>
                    <h3 className="text-sm font-display font-bold text-white">{idea.name}</h3>
                    <p className="text-xs text-zinc-400 leading-relaxed">{idea.summary}</p>
                  </div>

                  <div className="flex items-center justify-between pt-2 border-t border-white/8 text-[11px] font-mono">
                    <span className="text-zinc-400">{idea.riskTag}</span>
                    <button
                      type="button"
                      onClick={() => openAddModal(idea)}
                      className="inline-flex items-center gap-1 font-bold text-[#FFFFFF] hover:underline cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Add to Ledger</span>
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Add / Edit Holding Modal */}
      {formOpen && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="keep-dark cosmic-panel bg-[#050507] rounded-[28px] max-w-lg w-full p-6 space-y-5 shadow-2xl border border-white/15">
            <div className="flex items-center justify-between">
              <div>
                <div className="text-[11px] font-mono text-[#FFFFFF]">
                  {editingId ? 'UPDATE HOLDING' : 'NEW INVESTMENT POSITION'}
                </div>
                <h3 className="text-xl font-display font-bold text-white">
                  {editingId ? 'Edit Portfolio Asset' : 'Add Portfolio Holding'}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setFormOpen(false)}
                className="w-9 h-9 rounded-full bg-white/[0.06] hover:bg-white/15 flex items-center justify-center text-zinc-300 hover:text-white cursor-pointer"
                aria-label="Close holding dialog"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSavePosition} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="sm:col-span-2 space-y-1">
                  <label className="text-[11px] font-mono text-zinc-400 block">
                    Asset / Fund Name
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={120}
                    value={formName}
                    onChange={(e) => setFormName(e.target.value)}
                    placeholder="e.g., S&P 500 ETF or SL T-Bill"
                    className="w-full px-3 py-2 rounded-xl bg-white/[0.05] border border-white/15 text-sm text-white focus:outline-none focus:border-[#FFFFFF]"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-[11px] font-mono text-zinc-400 block">Ticker</label>
                  <input
                    type="text"
                    maxLength={24}
                    value={formTicker}
                    onChange={(e) => setFormTicker(e.target.value)}
                    placeholder="VOO"
                    className="w-full px-3 py-2 rounded-xl bg-white/[0.05] border border-white/15 text-sm font-mono uppercase text-white focus:outline-none focus:border-[#FFFFFF]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="text-[11px] font-mono text-zinc-400 block">Category</label>
                  <select
                    value={formCategory}
                    onChange={(e) => setFormCategory(e.target.value as InvestmentCategory)}
                    className="w-full px-3 py-2 rounded-xl bg-[#0A0F18] border border-white/15 text-sm text-white focus:outline-none focus:border-[#FFFFFF]"
                  >
                    {CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1">
                  <label className="text-[11px] font-mono text-zinc-400 block">Currency</label>
                  <select
                    value={formCurrency}
                    onChange={(e) => setFormCurrency(e.target.value as InvestmentCurrency)}
                    className="w-full px-3 py-2 rounded-xl bg-[#0A0F18] border border-white/15 text-sm font-mono text-white focus:outline-none focus:border-[#FFFFFF]"
                  >
                    <option value="LKR">LKR (Sri Lankan Rupee)</option>
                    <option value="USD">USD (US Dollar)</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="space-y-1">
                  <label className="text-[11px] font-mono text-zinc-400 block">
                    Invested ({formCurrency})
                  </label>
                  <input
                    type="number"
                    required
                    min={0}
                    step="any"
                    value={formInvested}
                    onChange={(e) => {
                      const val = e.target.value;
                      setFormInvested(val);
                      if (!editingId && !formCurrent) {
                        setFormCurrent(val);
                      }
                    }}
                    placeholder="50000"
                    className="w-full px-3 py-2 rounded-xl bg-white/[0.05] border border-white/15 text-sm font-mono text-white tabular-nums focus:outline-none focus:border-[#FFFFFF]"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-[11px] font-mono text-zinc-400 block">
                    Current Value ({formCurrency})
                  </label>
                  <input
                    type="number"
                    required
                    min={0}
                    step="any"
                    value={formCurrent}
                    onChange={(e) => setFormCurrent(e.target.value)}
                    placeholder="54500"
                    className="w-full px-3 py-2 rounded-xl bg-white/[0.05] border border-white/15 text-sm font-mono text-white tabular-nums focus:outline-none focus:border-[#FFFFFF]"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-[11px] font-mono text-zinc-400 block">
                    Est. Yield (% / yr)
                  </label>
                  <input
                    type="number"
                    required
                    min={-100}
                    max={500}
                    step="0.1"
                    value={formYield}
                    onChange={(e) => setFormYield(e.target.value)}
                    placeholder="10.0"
                    className="w-full px-3 py-2 rounded-xl bg-white/[0.05] border border-white/15 text-sm font-mono text-white tabular-nums focus:outline-none focus:border-[#FFFFFF]"
                  />
                </div>
              </div>

              <div className="space-y-1">
                <label className="text-[11px] font-mono text-zinc-400 block">
                  Thesis / Notes (Optional)
                </label>
                <textarea
                  rows={2}
                  maxLength={400}
                  value={formNotes}
                  onChange={(e) => setFormNotes(e.target.value)}
                  placeholder="Entry rationale, maturity date, or target allocation..."
                  className="w-full px-3 py-2 rounded-xl bg-white/[0.05] border border-white/15 text-xs text-white focus:outline-none focus:border-[#FFFFFF]"
                />
              </div>

              {formError && <p className="text-xs text-rose-400 font-medium">{formError}</p>}

              <div className="flex items-center justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setFormOpen(false)}
                  className="px-4 py-2 rounded-full bg-white/[0.06] hover:bg-white/12 text-xs font-semibold text-zinc-200 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSaving}
                  className="px-5 py-2 rounded-full text-xs font-mono font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
                  style={{
                    backgroundColor: activeTeamTheme.primaryHex,
                    color: activeTeamTheme.textOnPrimary,
                  }}
                >
                  <Check className="w-3.5 h-3.5" />
                  <span>{isSaving ? 'Saving...' : editingId ? 'Save Changes' : 'Add Holding'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
