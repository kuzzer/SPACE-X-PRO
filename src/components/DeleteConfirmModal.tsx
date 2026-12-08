import React from 'react';
import { motion } from 'motion/react';
import { Trash2, X } from 'lucide-react';
import { soundManager } from '../utils/audio.ts';

interface DeleteConfirmModalProps {
  isOpen: boolean;
  title?: string;
  itemTitle?: string;
  message?: string;
  confirmLabel?: string;
  onConfirm: () => void;
  onCancel: () => void;
}

export const DeleteConfirmModal: React.FC<DeleteConfirmModalProps> = ({
  isOpen,
  title = 'Delete Post',
  itemTitle,
  message = 'Are you sure you want to permanently delete this post? This action cannot be undone.',
  confirmLabel = 'Delete Post',
  onConfirm,
  onCancel,
}) => {
  if (!isOpen) return null;

  const handleConfirm = () => {
    soundManager.playTick();
    onConfirm();
  };

  const handleCancel = () => {
    soundManager.playTick();
    onCancel();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/92">
      <motion.div
        initial={{ opacity: 0, scale: 0.96, y: 8 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
        className="keep-dark cosmic-panel rounded-[26px] w-full max-w-md p-6 shadow-2xl relative overflow-hidden border border-red-500/35 bg-[#050507]"
        role="dialog"
        aria-modal="true"
      >
        {/* Subtle warning tint */}
        <div
          className="absolute top-0 right-0 w-32 h-32 rounded-full pointer-events-none -mr-8 -mt-8"
          style={{ background: 'radial-gradient(circle, rgba(239,68,68,0.12) 0%, transparent 72%)' }}
        />

        <div className="flex items-start justify-between gap-4 mb-4 relative z-10">
          <div className="w-10 h-10 rounded-xl bg-red-950/80 border border-red-500/50 flex items-center justify-center text-red-400 shrink-0 shadow-inner">
            <Trash2 className="w-5 h-5 text-red-400" />
          </div>
          <button
            onClick={handleCancel}
            className="p-1.5 text-zinc-400 hover:text-white rounded-lg hover:bg-white/10 transition-colors cursor-pointer"
            title="Cancel"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="space-y-2 relative z-10">
          <h3 className="text-base font-display font-bold text-white flex items-center gap-2">
            <span>{title}</span>
          </h3>

          {itemTitle && (
            <div className="p-3 bg-black/70 border border-red-500/25 rounded-xl text-xs font-mono text-zinc-200 break-words">
              {itemTitle}
            </div>
          )}

          <p className="text-xs text-zinc-400 leading-relaxed">
            {message}
          </p>
        </div>

        <div className="mt-6 flex items-center justify-end gap-3 pt-4 border-t border-white/10 relative z-10">
          <button
            type="button"
            onClick={handleCancel}
            className="px-4 py-2 text-xs font-semibold text-zinc-300 hover:text-white bg-white/[0.06] hover:bg-white/15 border border-white/15 rounded-full transition-colors cursor-pointer"
          >
            Cancel
          </button>

          <button
            type="button"
            onClick={handleConfirm}
            className="rounded-full px-4 py-2 text-xs font-display font-bold uppercase tracking-wider text-white bg-red-600 hover:bg-white hover:text-black transition-all shadow-lg flex items-center gap-1.5 active:scale-95 cursor-pointer"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>{confirmLabel}</span>
          </button>
        </div>
      </motion.div>
    </div>
  );
};
