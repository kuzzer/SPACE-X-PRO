import React, { useCallback, useEffect, useRef, useState } from 'react';
import { motion } from 'motion/react';
import {
  Check,
  Crop,
  Move,
  RotateCcw,
  RotateCw,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { soundManager } from '../utils/audio.ts';

interface ImageCropperModalProps {
  isOpen: boolean;
  imageSrc: string;
  targetSize?: number;
  title?: string;
  onCancel: () => void;
  onConfirm: (croppedDataUrl: string) => void;
}

const CROP_VIEWPORT_PX = 280;

export const ImageCropperModal: React.FC<ImageCropperModalProps> = ({
  isOpen,
  imageSrc,
  targetSize = 720,
  title = 'Crop Profile Photo',
  onCancel,
  onConfirm,
}) => {
  const [naturalSize, setNaturalSize] = useState<{ w: number; h: number }>({ w: 0, h: 0 });
  const [zoom, setZoom] = useState(1);
  const [rotationDeg, setRotationDeg] = useState(0);
  const [offset, setOffset] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [isDragging, setIsDragging] = useState(false);
  const [isApplying, setIsApplying] = useState(false);

  const dragStartRef = useRef<{ pointerX: number; pointerY: number; startX: number; startY: number } | null>(null);
  const imgRef = useRef<HTMLImageElement | null>(null);

  useEffect(() => {
    if (!isOpen || !imageSrc) return;
    setZoom(1);
    setRotationDeg(0);
    setOffset({ x: 0, y: 0 });
    setNaturalSize({ w: 0, h: 0 });
  }, [isOpen, imageSrc]);

  const isQuarterTurn = rotationDeg % 180 !== 0;
  const effW = isQuarterTurn ? naturalSize.h : naturalSize.w;
  const effH = isQuarterTurn ? naturalSize.w : naturalSize.h;

  // Base scale that fits the shorter side to CROP_VIEWPORT_PX cleanly (cover fit)
  const baseScale =
    effW > 0 && effH > 0
      ? Math.max(CROP_VIEWPORT_PX / effW, CROP_VIEWPORT_PX / effH)
      : 1;

  const displayedW = effW * baseScale * zoom;
  const displayedH = effH * baseScale * zoom;

  const clampOffset = useCallback(
    (nx: number, ny: number, nextZoom = zoom, nextRot = rotationDeg) => {
      const qTurn = nextRot % 180 !== 0;
      const ew = qTurn ? naturalSize.h : naturalSize.w;
      const eh = qTurn ? naturalSize.w : naturalSize.h;
      if (!ew || !eh) return { x: 0, y: 0 };

      const bs = Math.max(CROP_VIEWPORT_PX / ew, CROP_VIEWPORT_PX / eh);
      const dw = ew * bs * nextZoom;
      const dh = eh * bs * nextZoom;

      const maxX = Math.max(0, (dw - CROP_VIEWPORT_PX) / 2);
      const maxY = Math.max(0, (dh - CROP_VIEWPORT_PX) / 2);

      return {
        x: Math.max(-maxX, Math.min(maxX, nx)),
        y: Math.max(-maxY, Math.min(maxY, ny)),
      };
    },
    [naturalSize.h, naturalSize.w, rotationDeg, zoom]
  );

  useEffect(() => {
    setOffset((prev) => clampOffset(prev.x, prev.y, zoom, rotationDeg));
  }, [zoom, rotationDeg, naturalSize.w, naturalSize.h, clampOffset]);

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!naturalSize.w) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    setIsDragging(true);
    dragStartRef.current = {
      pointerX: e.clientX,
      pointerY: e.clientY,
      startX: offset.x,
      startY: offset.y,
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isDragging || !dragStartRef.current) return;
    const dx = e.clientX - dragStartRef.current.pointerX;
    const dy = e.clientY - dragStartRef.current.pointerY;
    setOffset(
      clampOffset(dragStartRef.current.startX + dx, dragStartRef.current.startY + dy)
    );
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (isDragging) {
      try {
        e.currentTarget.releasePointerCapture(e.pointerId);
      } catch {
        // Ignore if not captured
      }
    }
    setIsDragging(false);
    dragStartRef.current = null;
  };

  const handleWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    e.preventDefault();
    const delta = e.deltaY > 0 ? -0.12 : 0.12;
    setZoom((prev) => Math.max(1, Math.min(3.5, Number((prev + delta).toFixed(2)))));
  };

  const handleConfirmCrop = async () => {
    const img = imgRef.current;
    if (!img || !naturalSize.w || !naturalSize.h) return;
    setIsApplying(true);

    try {
      const renderCrop = (size: number, q: number): string => {
        const canvas = document.createElement('canvas');
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext('2d');
        if (!ctx) throw new Error('Canvas unavailable');

        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = 'high';
        ctx.fillStyle = '#05070B';
        ctx.fillRect(0, 0, size, size);

        const outRatio = size / CROP_VIEWPORT_PX;
        ctx.save();
        ctx.translate(size / 2 + offset.x * outRatio, size / 2 + offset.y * outRatio);
        ctx.rotate((rotationDeg * Math.PI) / 180);

        const drawScale = baseScale * zoom * outRatio;
        const drawW = naturalSize.w * drawScale;
        const drawH = naturalSize.h * drawScale;
        ctx.drawImage(img, -drawW / 2, -drawH / 2, drawW, drawH);
        ctx.restore();

        const webp = canvas.toDataURL('image/webp', q);
        return webp.startsWith('data:image/webp')
          ? webp
          : canvas.toDataURL('image/jpeg', q);
      };

      let result = renderCrop(targetSize, 0.9);
      if (result.length > 860_000) {
        result = renderCrop(Math.min(targetSize, 512), 0.85);
      }
      if (result.length > 860_000) {
        result = renderCrop(384, 0.82);
      }

      soundManager.playSuccessChime();
      onConfirm(result);
    } finally {
      setIsApplying(false);
    }
  };

  if (!isOpen || !imageSrc) return null;

  return (
    <div className="fixed inset-0 z-[120] flex items-center justify-center p-3 sm:p-6 bg-black/88 backdrop-blur-md">
      <motion.div
        initial={{ opacity: 0, scale: 0.96, y: 12 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.96, y: 10 }}
        transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
        className="keep-dark cosmic-panel w-full max-w-md rounded-[28px] bg-[#050507] border border-white/18 shadow-[0_32px_90px_-14px_rgba(0,0,0,0.98)] overflow-hidden"
      >
        <div className="h-1 w-full bg-white/80" />

        {/* Header */}
        <div className="px-5 py-4 border-b border-white/10 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-white/10 border border-white/30 flex items-center justify-center text-white shrink-0">
              <Crop className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <span className="text-[10px] font-mono uppercase tracking-[0.22em] text-zinc-400 block">
                AVATAR FRAME EDITOR
              </span>
              <h3 className="text-base font-display font-black uppercase text-white truncate">
                {title}
              </h3>
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              soundManager.playTick();
              onCancel();
            }}
            className="w-8 h-8 rounded-full bg-white/[0.06] hover:bg-white border border-white/15 text-zinc-300 hover:text-black flex items-center justify-center transition-colors cursor-pointer"
            aria-label="Cancel photo crop"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-5">
          {/* Interactive Drag & Zoom Square Viewport with Circular Avatar Preview Guide */}
          <div className="flex flex-col items-center gap-2">
            <div
              onPointerDown={handlePointerDown}
              onPointerMove={handlePointerMove}
              onPointerUp={handlePointerUp}
              onPointerCancel={handlePointerUp}
              onWheel={handleWheel}
              style={{ width: CROP_VIEWPORT_PX, height: CROP_VIEWPORT_PX }}
              className={`relative rounded-2xl overflow-hidden bg-[#020305] border-2 border-white/55 select-none touch-none ${
                isDragging ? 'cursor-grabbing' : 'cursor-grab'
              }`}
            >
              {/* Hidden native img dimensions probe + visual layer */}
              <img
                ref={imgRef}
                src={imageSrc}
                alt="Crop preview"
                draggable={false}
                onLoad={(e) => {
                  const target = e.currentTarget;
                  setNaturalSize({
                    w: target.naturalWidth || 1,
                    h: target.naturalHeight || 1,
                  });
                }}
                className="absolute top-1/2 left-1/2 max-w-none pointer-events-none select-none"
                style={{
                  width: naturalSize.w ? `${naturalSize.w * baseScale * zoom}px` : '100%',
                  height: naturalSize.h ? `${naturalSize.h * baseScale * zoom}px` : '100%',
                  transform: `translate3d(calc(-50% + ${offset.x}px), calc(-50% + ${offset.y}px), 0) rotate(${rotationDeg}deg)`,
                  objectFit: 'contain',
                }}
              />

              {/* Circular Avatar Ring + Rule-of-Thirds Guides */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0"
                style={{
                  boxShadow: 'inset 0 0 0 999px rgba(2, 3, 5, 0.34)',
                  maskImage: 'radial-gradient(circle at center, transparent 48.5%, black 49%)',
                  WebkitMaskImage:
                    'radial-gradient(circle at center, transparent 48.5%, black 49%)',
                }}
              />
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-1 rounded-full border border-dashed border-white/70"
              />
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 grid grid-cols-3 grid-rows-3 opacity-25"
              >
                <span className="border-r border-b border-white/40" />
                <span className="border-r border-b border-white/40" />
                <span className="border-b border-white/40" />
                <span className="border-r border-b border-white/40" />
                <span className="border-r border-b border-white/40" />
                <span className="border-b border-white/40" />
                <span className="border-r border-white/40" />
                <span className="border-r border-white/40" />
                <span />
              </div>
            </div>

            <div className="flex items-center gap-1.5 text-[11px] font-mono text-zinc-400">
              <Move className="w-3.5 h-3.5 text-white" />
              <span>Drag to position face · Scroll or slide to zoom</span>
            </div>
          </div>

          {/* Zoom Slider & Rotate / Reset Controls */}
          <div className="p-3.5 rounded-2xl bg-black/65 border border-white/10 space-y-3">
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => setZoom((z) => Math.max(1, Number((z - 0.15).toFixed(2))))}
                className="p-1.5 rounded-lg bg-white/[0.06] hover:bg-white/15 text-zinc-200 cursor-pointer"
                aria-label="Zoom out"
              >
                <ZoomOut className="w-4 h-4" />
              </button>

              <input
                type="range"
                min={1}
                max={3.5}
                step={0.05}
                value={zoom}
                onChange={(e) => setZoom(parseFloat(e.target.value))}
                className="flex-1 accent-white cursor-pointer"
                aria-label="Zoom photo"
              />

              <button
                type="button"
                onClick={() => setZoom((z) => Math.min(3.5, Number((z + 0.15).toFixed(2))))}
                className="p-1.5 rounded-lg bg-white/[0.06] hover:bg-white/15 text-zinc-200 cursor-pointer"
                aria-label="Zoom in"
              >
                <ZoomIn className="w-4 h-4" />
              </button>

              <span className="text-[11px] font-mono text-white font-bold w-11 text-right tabular-nums">
                {zoom.toFixed(1)}x
              </span>
            </div>

            <div className="flex items-center justify-between gap-2 pt-1">
              <button
                type="button"
                onClick={() => {
                  soundManager.playTick();
                  setRotationDeg((r) => (r + 90) % 360);
                }}
                className="px-3 py-1.5 rounded-full bg-white/[0.06] hover:bg-white/15 border border-white/12 text-xs font-mono text-zinc-200 flex items-center gap-1.5 cursor-pointer"
              >
                <RotateCw className="w-3.5 h-3.5 text-white" />
                <span>Rotate 90°</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  soundManager.playTick();
                  setZoom(1);
                  setRotationDeg(0);
                  setOffset({ x: 0, y: 0 });
                }}
                className="px-3 py-1.5 rounded-full bg-white/[0.04] hover:bg-white/12 border border-white/10 text-xs font-mono text-zinc-300 flex items-center gap-1.5 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Reset Frame</span>
              </button>
            </div>
          </div>

          {/* Action Footer */}
          <div className="flex items-center justify-end gap-2.5 pt-1">
            <button
              type="button"
              onClick={onCancel}
              className="px-4 py-2 rounded-full bg-white/[0.06] hover:bg-white/12 border border-white/15 text-xs font-bold text-zinc-200 cursor-pointer transition-colors"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={isApplying || !naturalSize.w}
              onClick={handleConfirmCrop}
              className="px-5 py-2 rounded-full bg-white hover:bg-zinc-200 text-black text-xs font-bold flex items-center gap-1.5 cursor-pointer transition-colors disabled:opacity-50"
            >
              <Check className="w-4 h-4" />
              <span>{isApplying ? 'Cropping...' : 'Apply Crop'}</span>
            </button>
          </div>
        </div>
      </motion.div>
    </div>
  );
};
