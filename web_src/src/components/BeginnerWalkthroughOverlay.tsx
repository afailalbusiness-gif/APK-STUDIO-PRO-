import React, { useEffect, useState, useCallback, useRef } from 'react';
import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Play,
  Pause,
  Check,
  X,
  Sparkles,
} from 'lucide-react';

export interface TourStepConfig {
  id: string;
  tourTarget: string;
  title: string;
  description: string;
}

interface BeginnerWalkthroughOverlayProps {
  open: boolean;
  steps: TourStepConfig[];
  activeStep: number;
  layoutKey?: string;
  onStepChange: (nextStep: number) => void;
  onClose: () => void;
  dir: 'rtl' | 'ltr';
  labels: {
    prev: string;
    next: string;
    autoPlay: string;
    pauseAuto: string;
    finish: string;
  };
}

interface SpotlightRect {
  top: number;
  left: number;
  width: number;
  height: number;
}

export const BeginnerWalkthroughOverlay: React.FC<BeginnerWalkthroughOverlayProps> = ({
  open,
  steps,
  activeStep,
  layoutKey,
  onStepChange,
  onClose,
  dir,
  labels,
}) => {
  const [rect, setRect] = useState<SpotlightRect | null>(null);
  const [autoPlaying, setAutoPlaying] = useState(false);
  const [minimized, setMinimized] = useState(false);

  const activeStepRef = useRef(activeStep);
  activeStepRef.current = activeStep;
  const stepsLenRef = useRef(steps.length);
  stepsLenRef.current = steps.length;
  const autoAdvanceTimerRef = useRef<number | null>(null);

  const step = steps[activeStep];

  const clearAutoAdvanceTimer = useCallback(() => {
    if (autoAdvanceTimerRef.current !== null) {
      window.clearTimeout(autoAdvanceTimerRef.current);
      autoAdvanceTimerRef.current = null;
    }
  }, []);

  const measureTarget = useCallback(
    (shouldScroll: boolean) => {
      if (!open || !step) return;
      const el = document.querySelector(`[data-tour-id="${step.tourTarget}"]`) as HTMLElement | null;
      if (!el) {
        setRect(null);
        return;
      }
      if (shouldScroll) {
        try {
          el.scrollIntoView({ behavior: 'smooth', block: 'center', inline: 'nearest' });
        } catch {
          // ignore
        }
      }
      const r = el.getBoundingClientRect();
      if (r.width === 0 && r.height === 0) {
        setRect(null);
        return;
      }
      const pad = 6;
      setRect({
        top: Math.max(4, r.top - pad),
        left: Math.max(4, r.left - pad),
        width: Math.min(window.innerWidth - 8, r.width + pad * 2),
        height: r.height + pad * 2,
      });
    },
    [open, step]
  );

  useEffect(() => {
    if (!open) {
      setAutoPlaying(false);
      setMinimized(false);
      clearAutoAdvanceTimer();
      return;
    }
    measureTarget(true);
    const t1 = window.setTimeout(() => measureTarget(true), 120);
    const t2 = window.setTimeout(() => measureTarget(false), 360);
    const t3 = window.setTimeout(() => measureTarget(false), 620);

    const onSync = () => measureTarget(false);
    window.addEventListener('scroll', onSync, true);
    window.addEventListener('resize', onSync);

    let ro: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined' && step) {
      const targetEl = document.querySelector(`[data-tour-id="${step.tourTarget}"]`) as HTMLElement | null;
      if (targetEl) {
        ro = new ResizeObserver(() => measureTarget(false));
        ro.observe(targetEl);
      }
    }

    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
      window.clearTimeout(t3);
      window.removeEventListener('scroll', onSync, true);
      window.removeEventListener('resize', onSync);
      if (ro) ro.disconnect();
    };
  }, [open, activeStep, layoutKey, step, measureTarget, clearAutoAdvanceTimer]);

  // Auto-advance when the user completes an action inside the spotlighted target
  useEffect(() => {
    clearAutoAdvanceTimer();
    if (!open || !step) return;
    if (activeStep >= steps.length - 1) return;

    const targetEl = document.querySelector(`[data-tour-id="${step.tourTarget}"]`) as HTMLElement | null;
    if (!targetEl) return;

    const capturedStepIdx = activeStep;
    const capturedTarget = step.tourTarget;

    const scheduleAdvance = (delayMs: number) => {
      clearAutoAdvanceTimer();
      autoAdvanceTimerRef.current = window.setTimeout(() => {
        if (activeStepRef.current === capturedStepIdx && capturedStepIdx + 1 < stepsLenRef.current) {
          setAutoPlaying(false);
          onStepChange(capturedStepIdx + 1);
        }
      }, delayMs);
    };

    const handleChange = (ev: Event) => {
      const t = ev.target as HTMLElement | null;
      if (!t) return;
      if (t instanceof HTMLInputElement && (t.type === 'file' || t.type === 'checkbox' || t.type === 'radio')) {
        scheduleAdvance(600);
        return;
      }
      if (t instanceof HTMLSelectElement) {
        scheduleAdvance(600);
      }
    };

    const handleInput = (ev: Event) => {
      const t = ev.target as HTMLElement | null;
      if (!t) return;
      let val = '';
      if (t instanceof HTMLInputElement || t instanceof HTMLTextAreaElement) {
        if (t.type === 'file' || t.type === 'checkbox' || t.type === 'radio') return;
        val = t.value.trim();
      } else if (t.isContentEditable || t.closest('.cm-content')) {
        val = (t.textContent || '').trim();
      } else {
        return;
      }

      const minLen = capturedTarget === 'tour-gemini-key' ? 10 : 3;
      if (val.length >= minLen) {
        scheduleAdvance(1350);
      } else {
        clearAutoAdvanceTimer();
      }
    };

    const handleClick = (ev: Event) => {
      const t = ev.target as HTMLElement | null;
      if (!t) return;
      if (t.closest('[data-tour-file-trigger="true"]') || t.closest('[data-tour-no-auto="true"]')) {
        return;
      }
      if (t.closest('.cm-content')) {
        return;
      }
      const actionBtn = t.closest('button, a');
      if (actionBtn) {
        scheduleAdvance(600);
      }
    };

    targetEl.addEventListener('change', handleChange, true);
    targetEl.addEventListener('input', handleInput, true);
    targetEl.addEventListener('click', handleClick, true);

    return () => {
      clearAutoAdvanceTimer();
      targetEl.removeEventListener('change', handleChange, true);
      targetEl.removeEventListener('input', handleInput, true);
      targetEl.removeEventListener('click', handleClick, true);
    };
  }, [open, activeStep, steps.length, step, layoutKey, onStepChange, clearAutoAdvanceTimer]);

  useEffect(() => {
    if (!open || !autoPlaying) return;
    const timer = window.setInterval(() => {
      if (activeStep + 1 >= steps.length) {
        setAutoPlaying(false);
      } else {
        onStepChange(activeStep + 1);
      }
    }, 4200);
    return () => window.clearInterval(timer);
  }, [open, autoPlaying, activeStep, steps.length, onStepChange]);

  if (!open || !step) return null;

  const isLast = activeStep >= steps.length - 1;

  return (
    <div
      dir={dir}
      className="fixed inset-0 z-[95] overflow-hidden pointer-events-none"
      role="dialog"
      aria-modal="false"
    >
      {/* Non-blocking dimmed backdrop when no target rect exists */}
      {!rect && <div className="fixed inset-0 bg-slate-950/60 pointer-events-none" />}

      {/* Strictly pointer-events-none Spotlight Cutout Ring + Surrounding Backdrop + Finger Pointer */}
      {rect && (
        <div
          className="fixed rounded-2xl pointer-events-none transition-all duration-300 ease-out border-2 border-amber-400 ring-4 ring-amber-400/35"
          style={{
            top: rect.top,
            left: rect.left,
            width: rect.width,
            height: rect.height,
            boxShadow: '0 0 0 9999px rgba(2, 6, 23, 0.65), 0 0 28px rgba(251, 191, 36, 0.65)',
          }}
        >
          <div
            className="absolute -bottom-3 end-3 text-2xl select-none animate-bounce drop-shadow-[0_4px_10px_rgba(0,0,0,0.65)] pointer-events-none"
            aria-hidden="true"
          >
            👆
          </div>
        </div>
      )}

      {/* Compact Top-Docked Walkthrough Guide Bar (never blocks inputs, keyboards, or buttons) */}
      <div
        className="fixed top-[max(0.5rem,env(safe-area-inset-top))] inset-x-2 sm:inset-x-auto sm:left-1/2 sm:-translate-x-1/2 sm:w-full sm:max-w-xl z-[96] pointer-events-auto rounded-2xl bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border-2 border-indigo-500/85 dark:border-indigo-400/80 shadow-2xl px-3 py-2.5 transition-all duration-200"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Compact Row */}
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0 flex-1">
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-indigo-600 text-white text-[11px] font-extrabold tabular-nums shrink-0">
              <Sparkles className="w-3 h-3" />
              {activeStep + 1}/{steps.length}
            </span>
            <h4
              className={`text-xs sm:text-[13px] font-extrabold text-slate-900 dark:text-white leading-tight ${
                minimized ? 'truncate' : ''
              }`}
            >
              {step.title}
            </h4>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            {minimized && (
              <>
                <button
                  type="button"
                  disabled={activeStep === 0}
                  onClick={() => {
                    clearAutoAdvanceTimer();
                    setAutoPlaying(false);
                    onStepChange(Math.max(0, activeStep - 1));
                  }}
                  className="w-7 h-7 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200 disabled:opacity-40 flex items-center justify-center cursor-pointer"
                  aria-label={labels.prev}
                  title={labels.prev}
                >
                  <ChevronLeft className={`w-3.5 h-3.5 ${dir === 'rtl' ? 'rotate-180' : ''}`} />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    clearAutoAdvanceTimer();
                    setAutoPlaying(false);
                    if (isLast) onClose();
                    else onStepChange(Math.min(steps.length - 1, activeStep + 1));
                  }}
                  className={`w-7 h-7 rounded-lg text-white flex items-center justify-center cursor-pointer ${
                    isLast ? 'bg-emerald-600 hover:bg-emerald-700' : 'bg-indigo-600 hover:bg-indigo-700'
                  }`}
                  aria-label={isLast ? labels.finish : labels.next}
                  title={isLast ? labels.finish : labels.next}
                >
                  {isLast ? (
                    <Check className="w-3.5 h-3.5" />
                  ) : (
                    <ChevronRight className={`w-3.5 h-3.5 ${dir === 'rtl' ? 'rotate-180' : ''}`} />
                  )}
                </button>
              </>
            )}

            <button
              type="button"
              onClick={() => setAutoPlaying((v) => !v)}
              className={`inline-flex items-center gap-1 px-2 h-7 rounded-lg text-[11px] font-bold border transition-colors cursor-pointer ${
                autoPlaying
                  ? 'bg-amber-500 text-slate-950 border-amber-400'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:border-indigo-500'
              }`}
              title={autoPlaying ? labels.pauseAuto : labels.autoPlay}
            >
              {autoPlaying ? <Pause className="w-3 h-3" /> : <Play className="w-3 h-3" />}
              <span className="hidden sm:inline">{autoPlaying ? labels.pauseAuto : labels.autoPlay}</span>
            </button>

            <button
              type="button"
              onClick={() => setMinimized((v) => !v)}
              className="w-7 h-7 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:text-indigo-600 flex items-center justify-center cursor-pointer"
              aria-label={minimized ? 'Expand guide' : 'Minimize guide'}
            >
              {minimized ? <ChevronDown className="w-4 h-4" /> : <ChevronUp className="w-4 h-4" />}
            </button>

            <button
              type="button"
              onClick={() => {
                clearAutoAdvanceTimer();
                onClose();
              }}
              className="w-7 h-7 rounded-lg bg-rose-500/10 text-rose-600 dark:text-rose-400 hover:bg-rose-500 hover:text-white flex items-center justify-center transition-colors cursor-pointer"
              aria-label="Close"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Expandable Compact Body */}
        {!minimized && (
          <div className="mt-1.5 space-y-2">
            <p className="text-[11.5px] text-slate-600 dark:text-slate-300 leading-snug">
              {step.description}
            </p>

            <div className="flex items-center justify-between gap-2 pt-0.5">
              <button
                type="button"
                disabled={activeStep === 0}
                onClick={() => {
                  clearAutoAdvanceTimer();
                  setAutoPlaying(false);
                  onStepChange(Math.max(0, activeStep - 1));
                }}
                className="inline-flex items-center justify-center gap-1 px-2.5 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-[11px] font-bold text-slate-700 dark:text-slate-200 disabled:opacity-40 cursor-pointer shrink-0"
              >
                <ChevronLeft className={`w-3.5 h-3.5 ${dir === 'rtl' ? 'rotate-180' : ''}`} />
                <span>{labels.prev}</span>
              </button>

              <div className="flex items-center justify-center gap-1 overflow-x-auto px-1">
                {steps.map((s, idx) => (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => {
                      clearAutoAdvanceTimer();
                      setAutoPlaying(false);
                      onStepChange(idx);
                    }}
                    className={`h-1.5 rounded-full transition-all cursor-pointer ${
                      idx === activeStep
                        ? 'w-5 bg-indigo-600 dark:bg-indigo-400'
                        : idx < activeStep
                          ? 'w-1.5 bg-emerald-500'
                          : 'w-1.5 bg-slate-300 dark:bg-slate-700'
                    }`}
                    aria-label={`Step ${idx + 1}`}
                  />
                ))}
              </div>

              {isLast ? (
                <button
                  type="button"
                  onClick={() => {
                    clearAutoAdvanceTimer();
                    setAutoPlaying(false);
                    onClose();
                  }}
                  className="inline-flex items-center justify-center gap-1 px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-extrabold shadow-sm cursor-pointer shrink-0"
                >
                  <Check className="w-3.5 h-3.5" />
                  <span>{labels.finish}</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    clearAutoAdvanceTimer();
                    setAutoPlaying(false);
                    onStepChange(Math.min(steps.length - 1, activeStep + 1));
                  }}
                  className="inline-flex items-center justify-center gap-1 px-3 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-[11px] font-extrabold shadow-sm cursor-pointer shrink-0"
                >
                  <span>{labels.next}</span>
                  <ChevronRight className={`w-3.5 h-3.5 ${dir === 'rtl' ? 'rotate-180' : ''}`} />
                </button>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
