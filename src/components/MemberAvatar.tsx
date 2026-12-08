import React from 'react';

interface MemberAvatarProps {
  member: {
    id?: string;
    name: string;
    avatarInitials: string;
    avatarUrl?: string;
    favoriteTeam?: string;
  };
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl';
  isOnline?: boolean;
  showOnlineDot?: boolean;
  ringAccent?: 'green' | 'white' | 'red' | 'subtle';
  className?: string;
}

const SIZE_CLASSES: Record<NonNullable<MemberAvatarProps['size']>, string> = {
  xs: 'w-5 h-5 text-[9px]',
  sm: 'w-8 h-8 text-[11px]',
  md: 'w-9 h-9 text-xs',
  lg: 'w-12 h-12 text-sm',
  xl: 'w-20 h-20 text-xl',
};

const RING_CLASSES: Record<NonNullable<MemberAvatarProps['ringAccent']>, string> = {
  green: 'border-white/80 ring-1 ring-white/30',
  white: 'border-white/85 ring-1 ring-white/30',
  red: 'border-white/40 ring-1 ring-white/15',
  subtle: 'border-white/20',
};

export const MemberAvatar: React.FC<MemberAvatarProps> = ({
  member,
  size = 'md',
  isOnline = false,
  showOnlineDot = false,
  ringAccent = 'subtle',
  className = '',
}) => {
  const sizeCls = SIZE_CLASSES[size];
  const ringCls = RING_CLASSES[ringAccent];
  const dotSizeCls =
    size === 'xs'
      ? 'w-2 h-2 border'
      : size === 'sm'
      ? 'w-2.5 h-2.5 border'
      : size === 'xl'
      ? 'w-4 h-4 border-2'
      : 'w-3 h-3 border-2';

  const resolvedSrc = member.avatarUrl ? member.avatarUrl.trim() : '';

  return (
    <div className={`relative inline-flex shrink-0 ${className}`}>
      <div
        className={`${sizeCls} ${ringCls} rounded-full bg-[#09090B] border overflow-hidden flex items-center justify-center font-display font-bold text-white select-none shadow-sm`}
      >
        {resolvedSrc ? (
          <img
            src={resolvedSrc}
            alt={member.name}
            referrerPolicy="no-referrer"
            decoding="async"
            className="keep-color w-full h-full object-cover object-center"
            style={{ filter: 'none' }}
          />
        ) : (
          <span className="tracking-tight text-white">{member.avatarInitials}</span>
        )}
      </div>

      {showOnlineDot && (
        <span
          className={`absolute -bottom-0.5 -right-0.5 ${dotSizeCls} rounded-full border-black ${
            isOnline ? 'bg-white animate-pulse' : 'bg-zinc-600'
          }`}
          title={isOnline ? `${member.name} is Online` : `${member.name} is Offline`}
        />
      )}
    </div>
  );
};
