import React, { useState, useRef, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Member, F1TeamId } from '../types.ts';
import {
  X,
  Camera,
  Upload,
  Trash2,
  KeyRound,
  Eye,
  EyeOff,
  CheckCircle2,
  AlertCircle,
  ShieldCheck,
  Loader2,
  UserCheck,
  Orbit,
  Crop,
  Sun,
  Moon,
  Compass,
} from 'lucide-react';
import { MemberAvatar } from './MemberAvatar.tsx';
import { ImageCropperModal } from './ImageCropperModal.tsx';
import { hubSync } from '../services/hubSync.ts';
import { soundManager } from '../utils/audio.ts';
import { ALL_COSMIC_PROFILES, getCosmicTheme } from '../data/cosmicThemes.ts';

interface ProfileSettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
  members: Member[];
  activeMember: Member;
  isAdminAuth: boolean;
  onMemberUpdated: (updated: Member) => void;
  onUiThemeApplied?: (uiTheme: 'dark' | 'light') => void;
}

async function readImageFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    if (!file.type.startsWith('image/')) {
      reject(new Error('Please choose a valid PNG, JPG, or WEBP image file.'));
      return;
    }

    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Unable to read selected image file.'));
    reader.onload = () => {
      const result = String(reader.result || '');
      if (!result) {
        reject(new Error('Selected file could not be decoded as an image.'));
        return;
      }
      resolve(result);
    };
    reader.readAsDataURL(file);
  });
}

export const ProfileSettingsModal: React.FC<ProfileSettingsModalProps> = ({
  isOpen,
  onClose,
  members,
  activeMember,
  isAdminAuth,
  onMemberUpdated,
  onUiThemeApplied,
}) => {
  const [selectedMemberId, setSelectedMemberId] = useState<string>(activeMember.id);
  const [previewUrl, setPreviewUrl] = useState<string>(activeMember.avatarUrl || '');
  const [originalPhotoUrl, setOriginalPhotoUrl] = useState<string | null>(null);
  const [cropSourceUrl, setCropSourceUrl] = useState<string | null>(null);
  const [avatarBusy, setAvatarBusy] = useState(false);
  const [avatarSuccess, setAvatarSuccess] = useState('');
  const [avatarError, setAvatarError] = useState('');

  const [passTarget, setPassTarget] = useState<'member' | 'admin'>(isAdminAuth ? 'admin' : 'member');
  const [currentPasscode, setCurrentPasscode] = useState('');
  const [newPasscode, setNewPasscode] = useState('');
  const [confirmPasscode, setConfirmPasscode] = useState('');
  const [showPasscodes, setShowPasscodes] = useState(false);
  const [passBusy, setPassBusy] = useState(false);
  const [passSuccess, setPassSuccess] = useState('');
  const [passError, setPassError] = useState('');
  const [teamBusy, setTeamBusy] = useState(false);
  const [teamSuccess, setTeamSuccess] = useState('');
  const [teamError, setTeamError] = useState('');
  const [themeBusy, setThemeBusy] = useState(false);
  const [themeSuccess, setThemeSuccess] = useState('');
  const [themeError, setThemeError] = useState('');
  const [driveHudBusy, setDriveHudBusy] = useState(false);
  const [driveHudSuccess, setDriveHudSuccess] = useState('');
  const [driveHudError, setDriveHudError] = useState('');

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const targetMember =
    members.find((m) => m.id === (isAdminAuth ? selectedMemberId : activeMember.id)) || activeMember;

  useEffect(() => {
    if (isOpen) {
      const initialId = isAdminAuth ? selectedMemberId || activeMember.id : activeMember.id;
      setSelectedMemberId(initialId);
      const found = members.find((m) => m.id === initialId) || activeMember;
      setPreviewUrl(found.avatarUrl || '');
      setOriginalPhotoUrl(null);
      setCropSourceUrl(null);
      setAvatarSuccess('');
      setAvatarError('');
      setPassSuccess('');
      setPassError('');
      setThemeSuccess('');
      setThemeError('');
      setDriveHudSuccess('');
      setDriveHudError('');
      setCurrentPasscode('');
      setNewPasscode('');
      setConfirmPasscode('');
      setPassTarget(isAdminAuth ? 'admin' : 'member');
    }
  }, [isOpen, activeMember.id, isAdminAuth]);

  useEffect(() => {
    setPreviewUrl(targetMember.avatarUrl || '');
    setOriginalPhotoUrl(null);
    setCropSourceUrl(null);
    setAvatarSuccess('');
    setAvatarError('');
  }, [targetMember.id, targetMember.avatarUrl]);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setAvatarError('');
    setAvatarSuccess('');
    try {
      const rawDataUrl = await readImageFileAsDataUrl(file);
      setOriginalPhotoUrl(rawDataUrl);
      setCropSourceUrl(rawDataUrl);
      soundManager.playTick();
    } catch (err: any) {
      setAvatarError(err?.message || 'Unable to process selected photo.');
    } finally {
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleSaveAvatar = async () => {
    setAvatarBusy(true);
    setAvatarError('');
    setAvatarSuccess('');
    try {
      const res = await hubSync.updateMemberAvatar(targetMember.id, previewUrl);
      onMemberUpdated(res.member);
      soundManager.playSuccessChime();
      setAvatarSuccess(`Profile photo saved to Firebase for ${targetMember.name}.`);
    } catch (err: any) {
      setAvatarError(err?.message || 'Failed to save profile photo to Firebase.');
    } finally {
      setAvatarBusy(false);
    }
  };

  const handleRemoveAvatar = async () => {
    setAvatarBusy(true);
    setAvatarError('');
    setAvatarSuccess('');
    try {
      const res = await hubSync.updateMemberAvatar(targetMember.id, '');
      setPreviewUrl('');
      onMemberUpdated(res.member);
      soundManager.playTick();
      setAvatarSuccess(`Profile photo removed for ${targetMember.name}.`);
    } catch (err: any) {
      setAvatarError(err?.message || 'Failed to clear profile photo.');
    } finally {
      setAvatarBusy(false);
    }
  };

  const handleSelectFavoriteTeam = async (teamId: F1TeamId) => {
    setTeamBusy(true);
    setTeamError('');
    setTeamSuccess('');
    const idx = ALL_COSMIC_PROFILES.findIndex((p) => p.id === teamId);
    soundManager.playChapterPulse(idx >= 0 ? idx : 0);
    try {
      const res = await hubSync.updateMemberTeam(targetMember.id, teamId);
      onMemberUpdated(res.member);
      const chosen = getCosmicTheme(teamId);
      setTeamSuccess(`${chosen.name} (${chosen.code}) cosmic calibration saved to Firebase for ${targetMember.name}.`);
    } catch (err: any) {
      setTeamError(err?.message || 'Failed to save cosmic observatory profile.');
    } finally {
      setTeamBusy(false);
    }
  };

  const handleSelectUiTheme = async (nextTheme: 'dark' | 'light') => {
    setThemeBusy(true);
    setThemeError('');
    setThemeSuccess('');
    soundManager.playTick();
    try {
      const res = await hubSync.updateMemberUiTheme(targetMember.id, nextTheme);
      onMemberUpdated(res.member);
      onUiThemeApplied?.(nextTheme);
      setThemeSuccess(
        `${nextTheme === 'light' ? 'Editorial Bone Light' : 'Deep Space Dark'} theme saved to database for ${targetMember.name}.`
      );
    } catch (err: any) {
      setThemeError(err?.message || 'Failed to save interface theme.');
    } finally {
      setThemeBusy(false);
    }
  };

  const handleSelectDriveHud = async (nextShow: boolean) => {
    setDriveHudBusy(true);
    setDriveHudError('');
    setDriveHudSuccess('');
    soundManager.playTick();
    try {
      const res = await hubSync.updateMemberDriveHud(targetMember.id, nextShow);
      onMemberUpdated(res.member);
      setDriveHudSuccess(
        `Corner Telemetry HUD ${nextShow ? 'enabled' : 'hidden'} and saved for ${targetMember.name}.`
      );
    } catch (err: any) {
      setDriveHudError(err?.message || 'Failed to save telemetry HUD setting.');
    } finally {
      setDriveHudBusy(false);
    }
  };

  const handleChangePasscode = async (e: React.FormEvent) => {
    e.preventDefault();
    setPassError('');
    setPassSuccess('');

    const cleanNew = newPasscode.trim();
    const cleanConfirm = confirmPasscode.trim();
    const cleanCurrent = currentPasscode.trim();

    if (cleanNew.length < 4) {
      setPassError('New passcode must be at least 4 characters long.');
      return;
    }
    if (cleanNew !== cleanConfirm) {
      setPassError('New passcode and confirmation do not match.');
      return;
    }

    setPassBusy(true);
    try {
      if (isAdminAuth && passTarget === 'admin') {
        await hubSync.changeAdminPasscode(cleanCurrent, cleanNew);
        setPassSuccess('Administrator passcode updated and encrypted in Firebase.');
      } else {
        await hubSync.changeMemberPasscode(targetMember.id, cleanCurrent, cleanNew);
        setPassSuccess(`Passcode updated and encrypted in Firebase for ${targetMember.name}.`);
      }
      setCurrentPasscode('');
      setNewPasscode('');
      setConfirmPasscode('');
      soundManager.playSuccessChime();
    } catch (err: any) {
      setPassError(err?.message || 'Failed to update passcode.');
    } finally {
      setPassBusy(false);
    }
  };

  if (!isOpen) return null;

  return (
    <AnimatePresence>
      <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 bg-black/90 overflow-y-auto">
        <motion.div
          initial={{ opacity: 0, scale: 0.97, y: 10 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.97, y: 8 }}
          transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
          className="keep-dark w-full max-w-2xl rounded-[30px] bg-[#050507] border border-white/15 shadow-[0_32px_90px_-16px_rgba(0,0,0,0.98)] overflow-hidden my-auto"
        >
          {/* Minimalist Cosmic Top Hairline */}
          <div className="h-[2px] w-full bg-white/85" />

          {/* Header */}
          <div className="px-6 py-5 border-b border-white/10 flex items-center justify-between gap-4">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-10 h-10 rounded-2xl bg-white/10 border border-white/25 flex items-center justify-center text-white shrink-0">
                <UserCheck className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <p className="text-[11px] font-mono uppercase tracking-[0.22em] text-zinc-400 font-bold">
                  FIREBASE ACCOUNT SETTINGS
                </p>
                <h2 className="text-lg sm:text-xl font-display font-black text-white uppercase tracking-tight truncate">
                  Explorer Profile &amp; Passcode
                </h2>
              </div>
            </div>

            <button
              type="button"
              onClick={() => {
                soundManager.playTick();
                onClose();
              }}
              className="w-9 h-9 rounded-full bg-white/[0.06] hover:bg-white text-zinc-300 hover:text-black border border-white/15 flex items-center justify-center transition-colors cursor-pointer shrink-0"
              aria-label="Close profile settings"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="p-6 space-y-6 max-h-[80vh] overflow-y-auto">
            {/* Admin Member Switcher */}
            {isAdminAuth && (
              <div className="p-4 rounded-2xl bg-white/[0.03] border border-white/12 space-y-2.5">
                <div className="flex items-center justify-between text-xs font-mono">
                  <span className="text-white font-bold flex items-center gap-1.5">
                    <ShieldCheck className="w-4 h-4" />
                    ADMIN ACCOUNT MANAGEMENT
                  </span>
                  <span className="text-zinc-400">Select Explorer Profile</span>
                </div>
                <div className="flex flex-wrap gap-2">
                  {members.map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => setSelectedMemberId(m.id)}
                      className={`px-3 py-1.5 rounded-full text-xs font-mono font-bold border transition-all cursor-pointer flex items-center gap-2 ${
                        targetMember.id === m.id
                          ? 'bg-white text-black border-white'
                          : 'bg-black/60 text-zinc-300 border-white/12 hover:border-white/35'
                      }`}
                    >
                      <MemberAvatar member={m} size="xs" />
                      <span>{m.name}</span>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Section 1: Profile Photo Upload (Saved to Firebase) */}
            <div className="p-5 rounded-3xl bg-[#0A0A0D] border border-white/12 space-y-4">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <h3 className="text-sm font-display font-bold text-white uppercase tracking-wide flex items-center gap-2">
                    <Camera className="w-4 h-4 text-white" />
                    Profile Picture ({targetMember.name})
                  </h3>
                  <p className="text-xs text-zinc-400 mt-0.5">
                    Synced across all devices in Cloud Firestore. Interactive crop &amp; frame before saving.
                  </p>
                </div>
              </div>

              <div className="flex flex-col sm:flex-row items-center gap-5">
                <MemberAvatar
                  member={{
                    name: targetMember.name,
                    avatarInitials: targetMember.avatarInitials,
                    avatarUrl: previewUrl || undefined,
                  }}
                  size="xl"
                  ringAccent={previewUrl ? 'green' : 'subtle'}
                />

                <div className="flex-1 w-full space-y-3">
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/png,image/jpeg,image/webp,image/gif"
                    onChange={handleFileChange}
                    className="hidden"
                  />

                  <div className="flex flex-wrap items-center gap-2.5">
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="px-4 py-2 rounded-full bg-white/[0.08] hover:bg-white text-white hover:text-black border border-white/18 text-xs font-bold flex items-center gap-2 transition-colors cursor-pointer"
                    >
                      <Upload className="w-3.5 h-3.5" />
                      <span>Choose Photo</span>
                    </button>

                    {(originalPhotoUrl || previewUrl) && (
                      <button
                        type="button"
                        onClick={() => {
                          soundManager.playTick();
                          setCropSourceUrl(originalPhotoUrl || previewUrl);
                        }}
                        className="px-3.5 py-2 rounded-full bg-white/[0.06] hover:bg-white/15 text-zinc-200 border border-white/15 text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer"
                      >
                        <Crop className="w-3.5 h-3.5 text-white" />
                        <span>Adjust Crop</span>
                      </button>
                    )}

                    <button
                      type="button"
                      disabled={avatarBusy || previewUrl === (targetMember.avatarUrl || '')}
                      onClick={handleSaveAvatar}
                      className="px-4 py-2 rounded-full bg-white hover:bg-zinc-200 text-black text-xs font-bold flex items-center gap-2 transition-colors disabled:opacity-45 cursor-pointer"
                    >
                      {avatarBusy ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <CheckCircle2 className="w-3.5 h-3.5" />
                      )}
                      <span>Save Photo to Firebase</span>
                    </button>

                    {(previewUrl || targetMember.avatarUrl) && (
                      <button
                        type="button"
                        disabled={avatarBusy}
                        onClick={handleRemoveAvatar}
                        className="px-3.5 py-2 rounded-full bg-red-500/15 hover:bg-red-600 text-red-400 hover:text-white border border-red-500/40 text-xs font-bold flex items-center gap-1.5 transition-colors disabled:opacity-45 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>Remove</span>
                      </button>
                    )}
                  </div>

                  {avatarError && (
                    <div className="p-2.5 rounded-xl bg-red-500/15 border border-red-500/45 text-xs text-white flex items-center gap-2">
                      <AlertCircle className="w-4 h-4 text-red-400 shrink-0" />
                      <span>{avatarError}</span>
                    </div>
                  )}

                  {avatarSuccess && (
                    <div className="p-2.5 rounded-xl bg-white/10 border border-white/30 text-xs text-white flex items-center gap-2 font-medium">
                      <CheckCircle2 className="w-4 h-4 shrink-0" />
                      <span>{avatarSuccess}</span>
                    </div>
                  )}
                </div>
              </div>
            </div>

            {/* Section 1A: Interface Theme Mode */}
            <div className="p-5 rounded-3xl bg-[#0A0A0D] border border-white/12 space-y-3.5">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-display font-bold text-white uppercase tracking-wide flex items-center gap-2">
                    {(targetMember.uiTheme || 'dark') === 'light' ? (
                      <Sun className="w-4 h-4 text-white" />
                    ) : (
                      <Moon className="w-4 h-4 text-white" />
                    )}
                    Interface Theme ({targetMember.name})
                  </h3>
                  <p className="text-xs text-zinc-400 mt-0.5">
                    Switch between Deep Space Dark and Editorial Bone Light mode. Persisted in Cloud Firestore.
                  </p>
                </div>
                {themeBusy && <Loader2 className="w-4 h-4 animate-spin text-white shrink-0" />}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <button
                  type="button"
                  disabled={themeBusy}
                  onClick={() => handleSelectUiTheme('dark')}
                  className={`p-3.5 rounded-2xl border text-left transition-all cursor-pointer flex items-center gap-3 ${
                    (targetMember.uiTheme || 'dark') === 'dark'
                      ? 'bg-white/[0.1] border-white text-white'
                      : 'bg-black/50 border-white/12 hover:border-white/30 text-zinc-300'
                  }`}
                >
                  <div className="w-10 h-10 rounded-xl bg-black border border-white/25 flex items-center justify-center shrink-0">
                    <Moon className="w-4 h-4 text-white" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-xs font-display font-bold uppercase tracking-wide text-white">
                      Deep Space Dark
                    </div>
                    <div className="text-[11px] text-zinc-400">
                      Monochrome black hole observatory (#000000)
                    </div>
                  </div>
                </button>

                <button
                  type="button"
                  disabled={themeBusy}
                  onClick={() => handleSelectUiTheme('light')}
                  className={`p-3.5 rounded-2xl border text-left transition-all cursor-pointer flex items-center gap-3 ${
                    targetMember.uiTheme === 'light'
                      ? 'bg-white/[0.1] border-white text-white'
                      : 'bg-black/50 border-white/12 hover:border-white/30 text-zinc-300'
                  }`}
                >
                  <div className="w-10 h-10 rounded-xl bg-[#F2F2F0] border border-zinc-300 flex items-center justify-center shrink-0">
                    <Sun className="w-4 h-4 text-black" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-xs font-display font-bold uppercase tracking-wide text-white">
                      Editorial Bone Light
                    </div>
                    <div className="text-[11px] text-zinc-400">
                      High-contrast daylight surface (#F2F2F0)
                    </div>
                  </div>
                </button>
              </div>

              {themeError && (
                <div className="p-2.5 rounded-xl bg-red-500/15 border border-red-500/45 text-xs text-white flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 text-red-400 shrink-0" />
                  <span>{themeError}</span>
                </div>
              )}

              {themeSuccess && (
                <div className="p-2.5 rounded-xl bg-white/10 border border-white/30 text-xs text-white flex items-center gap-2 font-medium">
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  <span>{themeSuccess}</span>
                </div>
              )}
            </div>

            {/* Section 1A-2: Corner Telemetry HUD Readout Visibility */}
            <div className="p-5 rounded-3xl bg-[#0A0A0D] border border-white/12 space-y-3.5">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-display font-bold text-white uppercase tracking-wide flex items-center gap-2">
                    <Compass className="w-4 h-4 text-white" />
                    Corner Telemetry Readouts ({targetMember.name})
                  </h3>
                  <p className="text-xs text-zinc-400 mt-0.5">
                    Choose whether ambient spatial coordinate HUD counters stay visible across scenes.
                  </p>
                </div>
                {driveHudBusy && <Loader2 className="w-4 h-4 animate-spin text-white shrink-0" />}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <button
                  type="button"
                  disabled={driveHudBusy}
                  onClick={() => handleSelectDriveHud(true)}
                  className={`p-3.5 rounded-2xl border text-left transition-all cursor-pointer flex items-center gap-3 ${
                    targetMember.showDriveHud !== false
                      ? 'bg-white/[0.1] border-white text-white'
                      : 'bg-black/50 border-white/12 hover:border-white/30 text-zinc-300'
                  }`}
                >
                  <div className="w-10 h-10 rounded-xl bg-black border border-white/30 flex items-center justify-center shrink-0">
                    <Eye className="w-4 h-4 text-white" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-xs font-display font-bold uppercase tracking-wide text-white">
                      Show Telemetry HUD
                    </div>
                    <div className="text-[11px] text-zinc-400">
                      Display corner spatial coordinates
                    </div>
                  </div>
                </button>

                <button
                  type="button"
                  disabled={driveHudBusy}
                  onClick={() => handleSelectDriveHud(false)}
                  className={`p-3.5 rounded-2xl border text-left transition-all cursor-pointer flex items-center gap-3 ${
                    targetMember.showDriveHud === false
                      ? 'bg-white/[0.1] border-white text-white'
                      : 'bg-black/50 border-white/12 hover:border-white/30 text-zinc-300'
                  }`}
                >
                  <div className="w-10 h-10 rounded-xl bg-black border border-white/20 flex items-center justify-center shrink-0">
                    <EyeOff className="w-4 h-4 text-zinc-300" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-xs font-display font-bold uppercase tracking-wide text-white">
                      Minimal Canvas
                    </div>
                    <div className="text-[11px] text-zinc-400">
                      Clean distraction-free screen
                    </div>
                  </div>
                </button>
              </div>

              {driveHudError && (
                <div className="p-2.5 rounded-xl bg-red-500/15 border border-red-500/45 text-xs text-white flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 text-red-400 shrink-0" />
                  <span>{driveHudError}</span>
                </div>
              )}

              {driveHudSuccess && (
                <div className="p-2.5 rounded-xl bg-white/10 border border-white/30 text-xs text-white flex items-center gap-2 font-medium">
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  <span>{driveHudSuccess}</span>
                </div>
              )}
            </div>

            {/* Section 1B: Cosmic Observatory Calibration Profile */}
            <div className="p-5 rounded-3xl bg-[#0A0A0D] border border-white/12 space-y-3.5">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-display font-bold text-white uppercase tracking-wide flex items-center gap-2">
                    <Orbit className="w-4 h-4 text-white" />
                    Cosmic Calibration Profile ({targetMember.name})
                  </h3>
                  <p className="text-xs text-zinc-400 mt-0.5">
                    Select your monochrome observatory calibration tag. Saved in Firebase.
                  </p>
                </div>
                {teamBusy && <Loader2 className="w-4 h-4 animate-spin text-white shrink-0" />}
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {ALL_COSMIC_PROFILES.map((profile) => {
                  const activeProfileId = targetMember.favoriteTeam || 'green';
                  const isSelected = activeProfileId === profile.id;
                  return (
                    <button
                      key={profile.id}
                      type="button"
                      disabled={teamBusy}
                      onClick={() => handleSelectFavoriteTeam(profile.id)}
                      className={`p-2.5 rounded-2xl border text-left transition-all cursor-pointer ${
                        isSelected
                          ? 'bg-white text-black border-white'
                          : 'bg-black/60 border-white/10 hover:border-white/30 text-zinc-300'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-1.5 mb-1">
                        <span
                          className={`w-2.5 h-2.5 rounded-full shrink-0 ${
                            isSelected ? 'bg-black' : 'bg-white'
                          }`}
                        />
                        <span
                          className={`text-[10px] font-mono font-bold tabular-nums ${
                            isSelected ? 'text-black/70' : 'text-zinc-400'
                          }`}
                        >
                          {profile.code}
                        </span>
                      </div>
                      <div
                        className={`text-[11px] font-display font-bold truncate ${
                          isSelected ? 'text-black' : 'text-white'
                        }`}
                      >
                        {profile.shortName}
                      </div>
                    </button>
                  );
                })}
              </div>

              {teamError && (
                <div className="p-2.5 rounded-xl bg-red-500/15 border border-red-500/45 text-xs text-white flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 text-red-400 shrink-0" />
                  <span>{teamError}</span>
                </div>
              )}

              {teamSuccess && (
                <div className="p-2.5 rounded-xl bg-white/10 border border-white/30 text-xs text-white flex items-center gap-2 font-medium">
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  <span>{teamSuccess}</span>
                </div>
              )}
            </div>

            {/* Section 2: Change Passcode (Salted Scrypt Saved on Firebase) */}
            <form
              onSubmit={handleChangePasscode}
              className="p-5 rounded-3xl bg-[#0A0A0D] border border-white/12 space-y-4"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-display font-bold text-white uppercase tracking-wide flex items-center gap-2">
                    <KeyRound className="w-4 h-4 text-white" />
                    Change Passcode
                  </h3>
                  <p className="text-xs text-zinc-400 mt-0.5">
                    Encrypted with salted scrypt hash and saved permanently in Firebase.
                  </p>
                </div>

                {isAdminAuth && (
                  <div className="inline-flex p-1 rounded-full bg-black border border-white/12 text-[11px] font-mono">
                    <button
                      type="button"
                      onClick={() => setPassTarget('admin')}
                      className={`px-3 py-1 rounded-full font-bold cursor-pointer transition-colors ${
                        passTarget === 'admin' ? 'bg-white text-black' : 'text-zinc-400 hover:text-white'
                      }`}
                    >
                      Admin Passcode
                    </button>
                    <button
                      type="button"
                      onClick={() => setPassTarget('member')}
                      className={`px-3 py-1 rounded-full font-bold cursor-pointer transition-colors ${
                        passTarget === 'member' ? 'bg-white text-black' : 'text-zinc-400 hover:text-white'
                      }`}
                    >
                      {targetMember.name}
                    </button>
                  </div>
                )}
              </div>

              {/* Current Passcode field (not required if Admin is resetting a member's passcode) */}
              {(!isAdminAuth || passTarget === 'admin') && (
                <div>
                  <label className="block text-xs font-mono text-zinc-300 mb-1.5">
                    Current Passcode
                  </label>
                  <div className="relative">
                    <input
                      type={showPasscodes ? 'text' : 'password'}
                      value={currentPasscode}
                      onChange={(e) => setCurrentPasscode(e.target.value)}
                      placeholder="Enter current passcode..."
                      className="w-full px-4 py-2.5 pr-10 rounded-2xl bg-black/70 border border-white/12 focus:border-white text-xs text-white font-mono focus:outline-none"
                      required
                    />
                    <button
                      type="button"
                      onClick={() => setShowPasscodes((prev) => !prev)}
                      className="p-1.5 text-zinc-400 hover:text-white absolute right-2.5 top-1/2 -translate-y-1/2 cursor-pointer"
                      aria-label="Toggle passcode visibility"
                    >
                      {showPasscodes ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-mono text-zinc-300 mb-1.5">
                    New Passcode (min 4 chars)
                  </label>
                  <input
                    type={showPasscodes ? 'text' : 'password'}
                    value={newPasscode}
                    onChange={(e) => setNewPasscode(e.target.value)}
                    placeholder="New passcode..."
                    minLength={4}
                    className="w-full px-4 py-2.5 rounded-2xl bg-black/70 border border-white/12 focus:border-white text-xs text-white font-mono focus:outline-none"
                    required
                  />
                </div>

                <div>
                  <label className="block text-xs font-mono text-zinc-300 mb-1.5">
                    Confirm New Passcode
                  </label>
                  <input
                    type={showPasscodes ? 'text' : 'password'}
                    value={confirmPasscode}
                    onChange={(e) => setConfirmPasscode(e.target.value)}
                    placeholder="Confirm new passcode..."
                    minLength={4}
                    className="w-full px-4 py-2.5 rounded-2xl bg-black/70 border border-white/12 focus:border-white text-xs text-white font-mono focus:outline-none"
                    required
                  />
                </div>
              </div>

              {passError && (
                <div className="p-2.5 rounded-xl bg-red-500/15 border border-red-500/45 text-xs text-white flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 text-red-400 shrink-0" />
                  <span>{passError}</span>
                </div>
              )}

              {passSuccess && (
                <div className="p-2.5 rounded-xl bg-white/10 border border-white/30 text-xs text-white flex items-center gap-2 font-medium">
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  <span>{passSuccess}</span>
                </div>
              )}

              <div className="flex items-center justify-between pt-1">
                <button
                  type="button"
                  onClick={() => setShowPasscodes((p) => !p)}
                  className="text-xs font-mono text-zinc-400 hover:text-white flex items-center gap-1.5 cursor-pointer"
                >
                  {showPasscodes ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                  <span>{showPasscodes ? 'Hide passcodes' : 'Show passcodes'}</span>
                </button>

                <button
                  type="submit"
                  disabled={passBusy}
                  className="px-5 py-2.5 rounded-full bg-white hover:bg-zinc-200 text-black text-xs font-bold flex items-center gap-2 transition-colors disabled:opacity-50 cursor-pointer"
                >
                  {passBusy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <KeyRound className="w-3.5 h-3.5" />}
                  <span>Save Passcode to Firebase</span>
                </button>
              </div>
            </form>
          </div>
        </motion.div>

        <ImageCropperModal
          isOpen={Boolean(cropSourceUrl)}
          imageSrc={cropSourceUrl || ''}
          targetSize={720}
          title={`Crop Photo · ${targetMember.name}`}
          onCancel={() => setCropSourceUrl(null)}
          onConfirm={(croppedDataUrl) => {
            setPreviewUrl(croppedDataUrl);
            setCropSourceUrl(null);
            setAvatarError('');
            setAvatarSuccess('Photo cropped cleanly! Click "Save Photo to Firebase" to sync.');
          }}
        />
      </div>
    </AnimatePresence>
  );
};
