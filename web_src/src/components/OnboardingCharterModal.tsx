import React, { useEffect, useState } from 'react';
import { CheckCircle2, Cloud, ShieldCheck, Smartphone, Sparkles, X } from 'lucide-react';

interface OnboardingCharterModalProps {
  open: boolean;
  onClose: () => void;
  onComplete: () => void;
  labels: {
    title: string;
    subtitle: string;
    feat1Title: string;
    feat1Desc: string;
    feat2Title: string;
    feat2Desc: string;
    feat3Title: string;
    feat3Desc: string;
    charterTitle: string;
    charterText: string;
    charterBtn: string;
    skip: string;
    next: string;
  };
}

export const OnboardingCharterModal: React.FC<OnboardingCharterModalProps> = ({
  open,
  onClose,
  onComplete,
  labels,
}) => {
  const [slide, setSlide] = useState<1 | 2>(1);
  const [typedLen, setTypedLen] = useState(0);

  useEffect(() => {
    if (!open) {
      setSlide(1);
      setTypedLen(0);
      return;
    }
  }, [open]);

  useEffect(() => {
    if (!open || slide !== 2) return;
    setTypedLen(0);
    const fullLen = labels.charterText.length;
    const timer = window.setInterval(() => {
      setTypedLen((prev) => {
        if (prev >= fullLen) {
          window.clearInterval(timer);
          return fullLen;
        }
        return Math.min(fullLen, prev + 2);
      });
    }, 18);
    return () => window.clearInterval(timer);
  }, [open, slide, labels.charterText]);

  if (!open) return null;

  const isTypingDone = typedLen >= labels.charterText.length;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-950/75 backdrop-blur-md">
      <div className="w-full max-w-xl rounded-3xl border border-slate-200/80 dark:border-slate-700/80 bg-white dark:bg-slate-900 shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
        {/* Top Bar */}
        <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3 bg-gradient-to-r from-indigo-500/10 via-transparent to-emerald-500/10">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="w-8 h-8 rounded-xl bg-indigo-600 text-white flex items-center justify-center shrink-0 shadow-md shadow-indigo-600/30">
              {slide === 1 ? <Sparkles className="w-4 h-4" /> : <ShieldCheck className="w-4 h-4" />}
            </span>
            <div className="min-w-0">
              <h2 className="text-sm sm:text-base font-extrabold text-slate-900 dark:text-white break-words">
                {slide === 1 ? labels.title : labels.charterTitle}
              </h2>
              <div className="flex items-center gap-1.5 mt-0.5">
                <span className={`h-1.5 rounded-full transition-all ${slide === 1 ? 'w-6 bg-indigo-600' : 'w-2 bg-slate-300 dark:bg-slate-700'}`} />
                <span className={`h-1.5 rounded-full transition-all ${slide === 2 ? 'w-6 bg-emerald-500' : 'w-2 bg-slate-300 dark:bg-slate-700'}`} />
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-xs font-bold text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-800 dark:hover:text-white transition-colors cursor-pointer shrink-0"
          >
            <span>{labels.skip}</span>
            <X className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* Body */}
        <div className="p-5 overflow-y-auto flex-1">
          {slide === 1 ? (
            <div className="space-y-4">
              <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                {labels.subtitle}
              </p>

              <div className="space-y-3">
                <div className="p-3.5 rounded-2xl border border-indigo-500/25 bg-indigo-500/5 dark:bg-indigo-500/10 flex items-start gap-3 transition-transform duration-300 hover:scale-[1.01]">
                  <span className="w-9 h-9 rounded-xl bg-indigo-600 text-white flex items-center justify-center shrink-0 shadow-sm">
                    <Sparkles className="w-4 h-4" />
                  </span>
                  <div className="min-w-0">
                    <h3 className="text-xs sm:text-sm font-extrabold text-slate-900 dark:text-white">
                      {labels.feat1Title}
                    </h3>
                    <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5 leading-relaxed">
                      {labels.feat1Desc}
                    </p>
                  </div>
                </div>

                <div className="p-3.5 rounded-2xl border border-sky-500/25 bg-sky-500/5 dark:bg-sky-500/10 flex items-start gap-3 transition-transform duration-300 hover:scale-[1.01]">
                  <span className="w-9 h-9 rounded-xl bg-sky-600 text-white flex items-center justify-center shrink-0 shadow-sm">
                    <Cloud className="w-4 h-4" />
                  </span>
                  <div className="min-w-0">
                    <h3 className="text-xs sm:text-sm font-extrabold text-slate-900 dark:text-white">
                      {labels.feat2Title}
                    </h3>
                    <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5 leading-relaxed">
                      {labels.feat2Desc}
                    </p>
                  </div>
                </div>

                <div className="p-3.5 rounded-2xl border border-emerald-500/25 bg-emerald-500/5 dark:bg-emerald-500/10 flex items-start gap-3 transition-transform duration-300 hover:scale-[1.01]">
                  <span className="w-9 h-9 rounded-xl bg-emerald-600 text-white flex items-center justify-center shrink-0 shadow-sm">
                    <Smartphone className="w-4 h-4" />
                  </span>
                  <div className="min-w-0">
                    <h3 className="text-xs sm:text-sm font-extrabold text-slate-900 dark:text-white">
                      {labels.feat3Title}
                    </h3>
                    <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5 leading-relaxed">
                      {labels.feat3Desc}
                    </p>
                  </div>
                </div>
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              <div
                onClick={() => {
                  if (!isTypingDone) setTypedLen(labels.charterText.length);
                }}
                className="p-4 sm:p-5 rounded-2xl border border-emerald-500/30 bg-gradient-to-br from-emerald-500/10 via-slate-50 to-indigo-500/5 dark:from-emerald-500/15 dark:via-slate-950 dark:to-indigo-500/10 min-h-[170px] cursor-pointer"
              >
                <p className="text-xs sm:text-sm font-medium text-slate-800 dark:text-slate-100 leading-7 whitespace-pre-wrap">
                  {labels.charterText.slice(0, typedLen)}
                  {!isTypingDone && (
                    <span className="inline-block w-0.5 h-4 align-middle bg-emerald-500 animate-pulse ms-0.5" />
                  )}
                </p>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-5 py-4 border-t border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-950/70 flex items-center justify-between gap-3">
          {slide === 1 ? (
            <>
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-bold text-slate-600 dark:text-slate-300 hover:border-slate-400 cursor-pointer"
              >
                {labels.skip}
              </button>
              <button
                type="button"
                onClick={() => setSlide(2)}
                className="flex-1 sm:flex-none px-6 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs sm:text-sm font-extrabold shadow-lg shadow-indigo-600/25 cursor-pointer transition-colors"
              >
                {labels.next}
              </button>
            </>
          ) : (
            <button
              type="button"
              onClick={onComplete}
              className="w-full py-3 px-5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs sm:text-sm font-extrabold flex items-center justify-center gap-2 shadow-lg shadow-emerald-600/25 cursor-pointer transition-colors"
            >
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>{labels.charterBtn}</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
