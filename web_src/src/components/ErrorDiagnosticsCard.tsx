import React, { useState } from 'react';
import { AlertTriangle, Copy, Check, Sparkles, X, ChevronDown, ChevronUp } from 'lucide-react';
import { DetailedAppError } from '../types';

interface ErrorDiagnosticsCardProps {
  error: DetailedAppError | null;
  onDismiss: () => void;
  onAutoFixWithAi?: (err: DetailedAppError) => void;
  labels: {
    cardTitle: string;
    lineLbl: string;
    tipLbl: string;
    copyReport: string;
    copied: string;
    autoFixAi: string;
    dismiss: string;
    rawToggle: string;
  };
}

export const ErrorDiagnosticsCard: React.FC<ErrorDiagnosticsCardProps> = ({
  error,
  onDismiss,
  onAutoFixWithAi,
  labels,
}) => {
  const [copied, setCopied] = useState(false);
  const [showRaw, setShowRaw] = useState(false);

  if (!error) return null;

  const sourceTag: Record<DetailedAppError['source'], string> = {
    editor: 'CODE EDITOR',
    preview: 'LIVE PREVIEW',
    json: 'JSON IMPORT',
    gemini: 'GEMINI AI',
    github: 'GITHUB API',
  };

  const handleCopy = async () => {
    const report = [
      `[${sourceTag[error.source]}] ${error.title}`,
      error.line ? `Location: Line ${error.line}${error.column ? `:${error.column}` : ''}` : '',
      `Message: ${error.message}`,
      `Fix Tip: ${error.tip}`,
      error.codeSnippet ? `Code:\n${error.codeSnippet}` : '',
      error.rawDetails ? `Details:\n${error.rawDetails}` : '',
    ]
      .filter(Boolean)
      .join('\n');
    try {
      await navigator.clipboard.writeText(report);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // ignore clipboard restriction
    }
  };

  return (
    <div className="rounded-2xl border-2 border-rose-500/60 bg-rose-50/95 dark:bg-rose-950/45 p-3.5 sm:p-4 shadow-md space-y-2.5 animate-in fade-in duration-150">
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-start gap-2.5 min-w-0">
          <div className="w-8 h-8 rounded-xl bg-rose-600 text-white flex items-center justify-center shrink-0 mt-0.5">
            <AlertTriangle className="w-4 h-4" />
          </div>
          <div className="min-w-0 space-y-1">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-xs font-extrabold text-rose-900 dark:text-rose-200">
                {labels.cardTitle}
              </span>
              <span className="px-2 py-0.5 rounded-md bg-rose-600/15 border border-rose-500/30 text-[10px] font-extrabold text-rose-800 dark:text-rose-300">
                {sourceTag[error.source]}
              </span>
              {error.line && error.line > 0 ? (
                <span className="px-2 py-0.5 rounded-md bg-amber-500/20 border border-amber-500/40 text-[10.5px] font-mono font-bold text-amber-900 dark:text-amber-200">
                  {labels.lineLbl} {error.line}
                  {error.column && error.column > 0 ? `:${error.column}` : ''}
                </span>
              ) : null}
            </div>
            <div className="text-xs font-bold text-slate-900 dark:text-slate-100 break-words">
              {error.title}
            </div>
          </div>
        </div>
        <button
          type="button"
          onClick={onDismiss}
          className="w-7 h-7 rounded-lg bg-white/70 dark:bg-slate-900/70 border border-rose-200 dark:border-rose-800 text-slate-600 dark:text-slate-300 hover:text-rose-600 flex items-center justify-center shrink-0 cursor-pointer"
          aria-label={labels.dismiss}
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>

      <div className="p-2.5 rounded-xl bg-white/90 dark:bg-slate-900/80 border border-rose-200/80 dark:border-rose-800/60 text-xs font-mono text-rose-700 dark:text-rose-300 break-words">
        {error.message}
      </div>

      <div className="p-2.5 rounded-xl bg-amber-50/90 dark:bg-amber-950/35 border border-amber-300/60 dark:border-amber-700/50 text-xs text-amber-950 dark:text-amber-200 leading-relaxed">
        <strong className="font-extrabold">{labels.tipLbl} </strong>
        <span>{error.tip}</span>
      </div>

      {(error.codeSnippet || error.rawDetails) && (
        <div>
          <button
            type="button"
            onClick={() => setShowRaw((v) => !v)}
            className="inline-flex items-center gap-1 text-[11px] font-bold text-slate-600 dark:text-slate-300 hover:text-indigo-600 cursor-pointer"
          >
            {showRaw ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
            <span>{labels.rawToggle}</span>
          </button>
          {showRaw && (
            <pre
              dir="ltr"
              className="mt-1.5 p-2.5 rounded-xl bg-slate-950 text-slate-200 text-[11px] font-mono whitespace-pre-wrap break-words max-h-36 overflow-y-auto border border-slate-800"
            >
              {error.codeSnippet || error.rawDetails}
            </pre>
          )}
        </div>
      )}

      <div className="flex flex-wrap items-center gap-2 pt-0.5">
        <button
          type="button"
          onClick={handleCopy}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-xs font-bold text-slate-800 dark:text-slate-100 hover:border-indigo-500 cursor-pointer"
        >
          {copied ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
          <span>{copied ? labels.copied : labels.copyReport}</span>
        </button>

        {onAutoFixWithAi && (
          <button
            type="button"
            onClick={() => onAutoFixWithAi(error)}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-gradient-to-r from-indigo-600 to-violet-600 hover:from-indigo-700 hover:to-violet-700 text-white text-xs font-extrabold shadow-sm cursor-pointer"
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>{labels.autoFixAi}</span>
          </button>
        )}
      </div>
    </div>
  );
};
