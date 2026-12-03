import React, { useEffect, useRef, useState } from 'react';
import { PRESET_COLORS } from '../utils/iconEngine';

interface ColorPickerModalProps {
  open: boolean;
  initialColor: string;
  title: string;
  applyLabel: string;
  onApply: (hex: string) => void;
  onClose: () => void;
  onToast?: (msg: string) => void;
}

function hexToHsv(hex: string): { h: number; s: number; v: number } {
  let hStr = String(hex || '').replace('#', '');
  if (hStr.length === 3) hStr = hStr[0] + hStr[0] + hStr[1] + hStr[1] + hStr[2] + hStr[2];
  const n = parseInt(hStr, 16);
  if (Number.isNaN(n)) return { h: 238, s: 0.74, v: 0.95 };
  const r = ((n >> 16) & 255) / 255;
  const g = ((n >> 8) & 255) / 255;
  const b = (n & 255) / 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const d = max - min;
  let h = 0;
  if (d !== 0) {
    if (max === r) h = 60 * (((g - b) / d) % 6);
    else if (max === g) h = 60 * ((b - r) / d + 2);
    else h = 60 * ((r - g) / d + 4);
  }
  if (h < 0) h += 360;
  return { h: Math.round(h), s: max === 0 ? 0 : d / max, v: max };
}

function hsvToHex(h: number, s: number, v: number): string {
  const c = v * s;
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
  const m = v - c;
  let r = 0;
  let g = 0;
  let b = 0;
  if (h < 60) {
    r = c;
    g = x;
  } else if (h < 120) {
    r = x;
    g = c;
  } else if (h < 180) {
    g = c;
    b = x;
  } else if (h < 240) {
    g = x;
    b = c;
  } else if (h < 300) {
    r = x;
    b = c;
  } else {
    r = c;
    b = x;
  }
  const toH = (val: number) => Math.round((val + m) * 255).toString(16).padStart(2, '0');
  return `#${toH(r)}${toH(g)}${toH(b)}`;
}

export const ColorPickerModal: React.FC<ColorPickerModalProps> = ({
  open,
  initialColor,
  title,
  applyLabel,
  onApply,
  onClose,
  onToast,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const draggingRef = useRef(false);
  const [hsv, setHsv] = useState(() => hexToHsv(initialColor));
  const [hexText, setHexText] = useState(initialColor);

  useEffect(() => {
    if (open) {
      const next = hexToHsv(initialColor);
      setHsv(next);
      setHexText(initialColor);
    }
  }, [open, initialColor]);

  useEffect(() => {
    if (!open) return;
    const cv = canvasRef.current;
    if (!cv) return;
    const ctx = cv.getContext('2d');
    if (!ctx) return;
    const w = cv.width;
    const h = cv.height;
    ctx.fillStyle = `hsl(${hsv.h}, 100%, 50%)`;
    ctx.fillRect(0, 0, w, h);

    const wg = ctx.createLinearGradient(0, 0, w, 0);
    wg.addColorStop(0, 'rgba(255,255,255,1)');
    wg.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = wg;
    ctx.fillRect(0, 0, w, h);

    const bg = ctx.createLinearGradient(0, 0, 0, h);
    bg.addColorStop(0, 'rgba(0,0,0,0)');
    bg.addColorStop(1, 'rgba(0,0,0,1)');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);
  }, [open, hsv.h]);

  if (!open) return null;

  const liveHex = hsvToHex(hsv.h, hsv.s, hsv.v);

  const pickPoint = (clientX: number, clientY: number) => {
    const cv = canvasRef.current;
    if (!cv) return;
    const rect = cv.getBoundingClientRect();
    const cx = Math.min(rect.right, Math.max(rect.left, clientX));
    const cy = Math.min(rect.bottom, Math.max(rect.top, clientY));
    const nextS = (cx - rect.left) / rect.width;
    const nextV = 1 - (cy - rect.top) / rect.height;
    const nextHsv = { h: hsv.h, s: nextS, v: nextV };
    setHsv(nextHsv);
    setHexText(hsvToHex(nextHsv.h, nextHsv.s, nextHsv.v));
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-md flex items-center justify-center p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-[340px] rounded-2xl border border-slate-200 dark:border-slate-700/80 bg-white/95 dark:bg-slate-900/95 backdrop-blur-xl p-4 shadow-2xl">
        <div className="flex items-center justify-between mb-3">
          <span className="text-sm font-bold text-slate-900 dark:text-slate-100">{title}</span>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-500 hover:text-slate-900 dark:hover:text-white cursor-pointer"
          >
            ✕
          </button>
        </div>

        <div
          className="relative w-full h-[165px] rounded-xl overflow-hidden border border-slate-200 dark:border-slate-700 touch-none cursor-crosshair"
          onPointerDown={(e) => {
            draggingRef.current = true;
            e.currentTarget.setPointerCapture(e.pointerId);
            pickPoint(e.clientX, e.clientY);
          }}
          onPointerMove={(e) => {
            if (draggingRef.current) pickPoint(e.clientX, e.clientY);
          }}
          onPointerUp={() => {
            draggingRef.current = false;
          }}
        >
          <canvas ref={canvasRef} width={300} height={165} className="w-full h-full block" />
          <div
            style={{ left: `${hsv.s * 100}%`, top: `${(1 - hsv.v) * 100}%` }}
            className="absolute w-4 h-4 rounded-full border-2 border-white shadow-[0_0_0_1.5px_rgba(0,0,0,0.65)] -translate-x-1/2 -translate-y-1/2 pointer-events-none"
          />
        </div>

        <div className="mt-3">
          <input
            type="range"
            min={0}
            max={360}
            value={hsv.h}
            onChange={(e) => {
              const nextH = Number(e.target.value) || 0;
              const nextHsv = { ...hsv, h: nextH };
              setHsv(nextHsv);
              setHexText(hsvToHex(nextHsv.h, nextHsv.s, nextHsv.v));
            }}
            className="w-full h-3.5 rounded-full appearance-none cursor-pointer border border-slate-300 dark:border-slate-700"
            style={{
              background:
                'linear-gradient(to right, #f00 0%, #ff0 17%, #0f0 33%, #0ff 50%, #00f 67%, #f0f 83%, #f00 100%)',
            }}
          />
        </div>

        <div className="mt-3 flex items-center gap-2">
          <div
            style={{ backgroundColor: liveHex }}
            className="w-9 h-9 rounded-xl border border-slate-300 dark:border-slate-700 shrink-0"
          />
          <input
            type="text"
            dir="ltr"
            maxLength={7}
            value={hexText}
            onChange={(e) => {
              const val = e.target.value;
              setHexText(val);
              if (/^#[0-9a-fA-F]{6}$/.test(val)) {
                setHsv(hexToHsv(val));
              }
            }}
            className="flex-1 min-w-0 px-2.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 font-mono text-xs text-slate-900 dark:text-slate-100"
          />
          <button
            type="button"
            onClick={() => {
              navigator.clipboard?.writeText(liveHex);
              onToast?.(`Copied ${liveHex}`);
            }}
            className="px-2.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 cursor-pointer"
          >
            Copy
          </button>
        </div>

        <div className="mt-3 flex flex-wrap gap-2">
          {PRESET_COLORS.concat(['#070b14', '#0f172a']).map((col, idx) => (
            <button
              key={`${col}-${idx}`}
              type="button"
              onClick={() => {
                setHsv(hexToHsv(col));
                setHexText(col);
              }}
              style={{ backgroundColor: col }}
              className="w-6 h-6 rounded-full border border-white/25 cursor-pointer"
            />
          ))}
        </div>

        <button
          type="button"
          onClick={() => {
            onApply(liveHex);
            onClose();
          }}
          className="mt-4 w-full py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold cursor-pointer"
        >
          {applyLabel}
        </button>
      </div>
    </div>
  );
};
