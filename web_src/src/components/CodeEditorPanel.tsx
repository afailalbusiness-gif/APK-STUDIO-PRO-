import React, { useEffect, useRef, useState } from 'react';
import { EditorState, Compartment } from '@codemirror/state';
import { EditorView, keymap } from '@codemirror/view';
import { basicSetup } from 'codemirror';
import { indentWithTab, redo, undo } from '@codemirror/commands';
import { SearchCursor } from '@codemirror/search';
import { html } from '@codemirror/lang-html';
import { javascript } from '@codemirror/lang-javascript';
import { python } from '@codemirror/lang-python';
import { markdown } from '@codemirror/lang-markdown';
import { oneDark } from '@codemirror/theme-one-dark';
import {
  ChevronDown,
  Copy,
  ClipboardPaste,
  ImagePlus,
  Maximize2,
  Minimize2,
  Play,
  Redo2,
  Search,
  Sparkles,
  Trash2,
  Undo2,
  Wand2,
  WrapText,
  X,
} from 'lucide-react';
import { ConsoleLogEntry, SourceLang } from '../types';

interface CodeEditorPanelProps {
  value: string;
  onChange: (val: string) => void;
  sourceLang: SourceLang;
  isDark: boolean;
  isOpen: boolean;
  onToggleOpen: () => void;
  onRunPreview: () => void;
  logs: ConsoleLogEntry[];
  onClearLogs: () => void;
  onToast: (msg: string) => void;
  labels: {
    title: string;
    consoleTitle: string;
    findPh: string;
    replacePh: string;
    copied: string;
    pasted: string;
    beautify: string;
    snippet: string;
    embedAsset: string;
    assetEmbedded: string;
    find: string;
    wrap: string;
    copy: string;
    paste: string;
    clear: string;
    run: string;
  };
}

const CODE_SNIPPETS: Array<{ key: string; label: string; code: string }> = [
  {
    key: 'notif',
    label: 'Instant Notification',
    code: `\n<script>\nif(window.AndroidBridge && AndroidBridge.showNotification){\n  AndroidBridge.showNotification(101, "Alert", "Short msg", "Detailed big text notification body!");\n}\n</script>\n`,
  },
  {
    key: 'alarm',
    label: 'Scheduled Alarm (15s)',
    code: `\n<script>\nif(window.AndroidBridge && AndroidBridge.scheduleNotification){\n  AndroidBridge.scheduleNotification(102, "Reminder", "Scheduled alert fired!", 15);\n}\n</script>\n`,
  },
  {
    key: 'wakelock',
    label: 'WakeLock Background',
    code: `\n<script>\nif(window.AndroidBridge && AndroidBridge.startBackgroundMode){\n  AndroidBridge.startBackgroundMode("Background Service", "Tasks & audio remain active");\n}\n</script>\n`,
  },
  {
    key: 'caps',
    label: 'Caps + Vibrate',
    code: `\n<script>\nif(window.AndroidBridge){\n  var caps = JSON.parse(AndroidBridge.getCapabilities());\n  AndroidBridge.vibrate(35);\n  AndroidBridge.showToast("Ready: " + caps.packageId);\n}\n</script>\n`,
  },
  {
    key: 'glasscard',
    label: 'Glass Card UI',
    code: `\n<div style="background:rgba(255,255,255,.08);backdrop-filter:blur(12px);border:1px solid rgba(255,255,255,.16);border-radius:16px;padding:16px;margin:12px 0;">\n  <h3 style="margin:0 0 6px;">Glass Card</h3>\n  <p style="margin:0;opacity:.8;font-size:13px;">Responsive commercial card ready for offline APK.</p>\n</div>\n`,
  },
  {
    key: 'storage',
    label: 'LocalStorage Save',
    code: `\n<script>\nfunction saveAppData(k, v){ localStorage.setItem(k, JSON.stringify(v)); }\nfunction loadAppData(k, d){ try{ return JSON.parse(localStorage.getItem(k)) || d; }catch(e){ return d; } }\n</script>\n`,
  },
];

const QUICK_SYMBOLS = ['<', '>', '/', '{', '}', '(', ')', ';', '=', '"', "'"];

function getLangExtension(lang: SourceLang) {
  if (lang === 'js') return javascript();
  if (lang === 'py') return python();
  if (lang === 'md') return markdown();
  return html();
}

function compressImageFile(file: File, maxDim = 960, quality = 0.82): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Read error'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Decode error'));
      img.onload = () => {
        const ratio = Math.min(1, maxDim / Math.max(img.width, img.height));
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(img.width * ratio));
        canvas.height = Math.max(1, Math.round(img.height * ratio));
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Canvas unavailable'));
          return;
        }
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL('image/jpeg', quality));
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

function beautifyHtmlCode(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed || !trimmed.includes('<')) {
    return raw
      .split('\n')
      .map((line) => line.replace(/\s+$/g, ''))
      .join('\n');
  }
  const voids = new Set(['area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link', 'meta', 'param', 'source', 'track', 'wbr']);
  const tokens = trimmed.replace(/>\s+</g, '><').split(/(<[^>]+>)/g).filter(Boolean);
  let indent = 0;
  const out: string[] = [];
  for (const tok of tokens) {
    if (tok.startsWith('</')) {
      indent = Math.max(0, indent - 1);
      out.push('  '.repeat(indent) + tok.trim());
    } else if (tok.startsWith('<')) {
      const tagMatch = tok.match(/^<([a-zA-Z0-9-]+)/);
      const tagName = tagMatch ? tagMatch[1].toLowerCase() : '';
      const selfClose = tok.endsWith('/>') || tok.startsWith('<!') || voids.has(tagName);
      out.push('  '.repeat(indent) + tok.trim());
      if (!selfClose && !tok.includes('</')) indent++;
    } else {
      const text = tok.trim();
      if (text) out.push('  '.repeat(indent) + text);
    }
  }
  return out.join('\n');
}

export const CodeEditorPanel: React.FC<CodeEditorPanelProps> = ({
  value,
  onChange,
  sourceLang,
  isDark,
  isOpen,
  onToggleOpen,
  onRunPreview,
  logs,
  onClearLogs,
  onToast,
  labels,
}) => {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const viewRef = useRef<EditorView | null>(null);
  const assetInputRef = useRef<HTMLInputElement | null>(null);
  const langComp = useRef(new Compartment());
  const themeComp = useRef(new Compartment());
  const wrapComp = useRef(new Compartment());
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;

  const [wrap, setWrap] = useState(true);
  const [fullscreen, setFullscreen] = useState(false);
  const [showFind, setShowFind] = useState(false);
  const [showSnippets, setShowSnippets] = useState(false);
  const [findQuery, setFindQuery] = useState('');
  const [replaceQuery, setReplaceQuery] = useState('');
  const [consoleOpen, setConsoleOpen] = useState(false);
  const [cursorInfo, setCursorInfo] = useState({ line: 1, col: 1 });

  useEffect(() => {
    if (!hostRef.current) return;

    const updateListener = EditorView.updateListener.of((update) => {
      if (update.docChanged) {
        onChangeRef.current(update.state.doc.toString());
      }
      if (update.selectionSet || update.docChanged) {
        const head = update.state.selection.main.head;
        const ln = update.state.doc.lineAt(head);
        setCursorInfo({ line: ln.number, col: head - ln.from + 1 });
      }
    });

    const state = EditorState.create({
      doc: value,
      extensions: [
        basicSetup,
        keymap.of([indentWithTab]),
        langComp.current.of(getLangExtension(sourceLang)),
        themeComp.current.of(isDark ? oneDark : []),
        wrapComp.current.of(wrap ? EditorView.lineWrapping : []),
        updateListener,
      ],
    });

    const view = new EditorView({ state, parent: hostRef.current });
    viewRef.current = view;

    return () => {
      view.destroy();
      viewRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const view = viewRef.current;
    if (!view) return;
    const current = view.state.doc.toString();
    if (current !== value) {
      view.dispatch({
        changes: { from: 0, to: current.length, insert: value },
      });
    }
  }, [value]);

  useEffect(() => {
    const view = viewRef.current;
    if (!view) return;
    view.dispatch({
      effects: langComp.current.reconfigure(getLangExtension(sourceLang)),
    });
  }, [sourceLang]);

  useEffect(() => {
    const view = viewRef.current;
    if (!view) return;
    view.dispatch({
      effects: themeComp.current.reconfigure(isDark ? oneDark : []),
    });
  }, [isDark]);

  useEffect(() => {
    const view = viewRef.current;
    if (!view) return;
    view.dispatch({
      effects: wrapComp.current.reconfigure(wrap ? EditorView.lineWrapping : []),
    });
  }, [wrap]);

  useEffect(() => {
    if (logs.some((l) => l.level === 'error')) {
      setConsoleOpen(true);
    }
  }, [logs]);

  const insertAtCursor = (txt: string) => {
    const view = viewRef.current;
    if (!view) {
      onChange(value + txt);
      return;
    }
    const sel = view.state.selection.main;
    view.dispatch({
      changes: { from: sel.from, to: sel.to, insert: txt },
      selection: { anchor: sel.from + txt.length },
      scrollIntoView: true,
    });
    view.focus();
  };

  const handleFindNext = (forward: boolean) => {
    const view = viewRef.current;
    if (!view || !findQuery) return;
    const doc = view.state.doc;
    const lower = (s: string) => s.toLowerCase();
    const sel = view.state.selection.main;

    if (forward) {
      let cur = new SearchCursor(doc, findQuery, sel.to, doc.length, lower);
      if (!cur.next().done) {
        view.dispatch({ selection: { anchor: cur.value.from, head: cur.value.to }, scrollIntoView: true });
        return;
      }
      cur = new SearchCursor(doc, findQuery, 0, doc.length, lower);
      if (!cur.next().done) {
        view.dispatch({ selection: { anchor: cur.value.from, head: cur.value.to }, scrollIntoView: true });
      }
    } else {
      const all: Array<{ from: number; to: number }> = [];
      const cur = new SearchCursor(doc, findQuery, 0, doc.length, lower);
      while (!cur.next().done) {
        all.push({ from: cur.value.from, to: cur.value.to });
      }
      const prev = [...all].reverse().find((m) => m.to <= sel.from) || all[all.length - 1];
      if (prev) {
        view.dispatch({ selection: { anchor: prev.from, head: prev.to }, scrollIntoView: true });
      }
    }
  };

  const handleReplaceOne = () => {
    const view = viewRef.current;
    if (!view || !findQuery) return;
    const sel = view.state.selection.main;
    const selectedText = view.state.sliceDoc(sel.from, sel.to);
    if (selectedText.toLowerCase() === findQuery.toLowerCase()) {
      view.dispatch({
        changes: { from: sel.from, to: sel.to, insert: replaceQuery },
        selection: { anchor: sel.from, head: sel.from + replaceQuery.length },
      });
    }
    handleFindNext(true);
  };

  const handleReplaceAll = () => {
    const view = viewRef.current;
    if (!view || !findQuery) return;
    const doc = view.state.doc;
    const cur = new SearchCursor(doc, findQuery, 0, doc.length, (s) => s.toLowerCase());
    const changes: Array<{ from: number; to: number; insert: string }> = [];
    while (!cur.next().done) {
      changes.push({ from: cur.value.from, to: cur.value.to, insert: replaceQuery });
    }
    if (changes.length > 0) {
      view.dispatch({ changes });
    }
  };

  const handleBeautify = () => {
    onChange(beautifyHtmlCode(value));
    onToast('Formatted');
  };

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(value);
      onToast(labels.copied);
    } catch {
      // ignore
    }
  };

  const handlePaste = async () => {
    try {
      const txt = await navigator.clipboard.readText();
      if (txt) {
        onChange(txt);
        onToast(labels.pasted);
      }
    } catch {
      // ignore
    }
  };

  const handleAssetEmbed = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    if (!f) return;
    try {
      if (f.type.startsWith('image/')) {
        const dataUrl = await compressImageFile(f);
        const cleanName = f.name.replace(/"/g, '');
        insertAtCursor(`\n<img src="${dataUrl}" alt="${cleanName}" style="max-width:100%;border-radius:12px;" />\n`);
        onToast(labels.assetEmbedded);
      } else if (f.type.startsWith('audio/')) {
        const dataUrl = await new Promise<string>((resolve, reject) => {
          const fr = new FileReader();
          fr.onload = () => resolve(String(fr.result || ''));
          fr.onerror = () => reject(new Error('Audio read failed'));
          fr.readAsDataURL(f);
        });
        insertAtCursor(`\n<audio controls src="${dataUrl}" style="width:100%;margin:8px 0;"></audio>\n`);
        onToast(labels.assetEmbedded);
      }
    } catch {
      // ignore read/decode error
    }
    e.target.value = '';
  };

  const lineCount = value.split('\n').length;

  return (
    <div className="mt-3">
      <input
        ref={assetInputRef}
        type="file"
        accept="image/*,audio/*"
        onChange={handleAssetEmbed}
        className="opacity-0 w-0 h-0 absolute pointer-events-none"
      />

      <button
        type="button"
        data-tour-no-auto="true"
        onClick={onToggleOpen}
        className="w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-100/80 dark:bg-slate-900/70 text-sm font-semibold text-slate-900 dark:text-slate-100 hover:border-indigo-500/60 transition-colors cursor-pointer"
      >
        <span>{labels.title}</span>
        <ChevronDown
          className={`w-4 h-4 text-slate-500 transition-transform duration-200 ${isOpen ? 'rotate-180' : ''}`}
        />
      </button>

      {isOpen && (
        <div
          dir="ltr"
          className={
            fullscreen
              ? 'fixed inset-0 z-50 flex flex-col bg-slate-950 text-slate-100'
              : 'mt-2.5 rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden bg-white dark:bg-slate-950'
          }
        >
          {/* Main IDE Toolbar */}
          <div className="flex flex-wrap items-center justify-between gap-1.5 px-2.5 py-2 bg-slate-100 dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800">
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                data-tour-no-auto="true"
                onClick={() => setShowFind((s) => !s)}
                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-medium border transition-colors shrink-0 cursor-pointer ${
                  showFind
                    ? 'bg-indigo-600 text-white border-indigo-600'
                    : 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:border-indigo-500'
                }`}
              >
                <Search className="w-3.5 h-3.5" />
                <span>{labels.find}</span>
              </button>
              <button
                type="button"
                data-tour-no-auto="true"
                onClick={() => setShowSnippets((s) => !s)}
                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-medium border transition-colors shrink-0 cursor-pointer ${
                  showSnippets
                    ? 'bg-indigo-600 text-white border-indigo-600'
                    : 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:border-indigo-500'
                }`}
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>{labels.snippet}</span>
              </button>
              <button
                type="button"
                data-tour-file-trigger="true"
                onClick={() => assetInputRef.current?.click()}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-medium border bg-white dark:bg-slate-800 text-emerald-600 dark:text-emerald-400 border-slate-200 dark:border-slate-700 hover:border-emerald-500 transition-colors shrink-0 cursor-pointer"
              >
                <ImagePlus className="w-3.5 h-3.5" />
                <span>{labels.embedAsset}</span>
              </button>
              <button
                type="button"
                onClick={handleBeautify}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-medium border bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:border-indigo-500 transition-colors shrink-0 cursor-pointer"
              >
                <Wand2 className="w-3.5 h-3.5" />
                <span>{labels.beautify}</span>
              </button>
              <button
                type="button"
                onClick={() => setWrap((w) => !w)}
                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-medium border transition-colors shrink-0 cursor-pointer ${
                  wrap
                    ? 'bg-indigo-600 text-white border-indigo-600'
                    : 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:border-indigo-500'
                }`}
              >
                <WrapText className="w-3.5 h-3.5" />
                <span>{labels.wrap}</span>
              </button>
              <button
                type="button"
                onClick={handleCopy}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-medium border bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:border-indigo-500 transition-colors shrink-0 cursor-pointer"
              >
                <Copy className="w-3.5 h-3.5" />
                <span>{labels.copy}</span>
              </button>
              <button
                type="button"
                onClick={handlePaste}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-medium border bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:border-indigo-500 transition-colors shrink-0 cursor-pointer"
              >
                <ClipboardPaste className="w-3.5 h-3.5" />
                <span>{labels.paste}</span>
              </button>
              <button
                type="button"
                onClick={() => onChange('')}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-medium border bg-white dark:bg-slate-800 text-rose-600 dark:text-rose-400 border-slate-200 dark:border-slate-700 hover:border-rose-500 transition-colors shrink-0 cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>{labels.clear}</span>
              </button>
            </div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={onRunPreview}
                className="inline-flex items-center gap-1 px-3 py-1 rounded-lg text-xs font-semibold bg-indigo-600 hover:bg-indigo-700 text-white transition-colors shrink-0 cursor-pointer"
              >
                <Play className="w-3.5 h-3.5" />
                <span>{labels.run}</span>
              </button>
              <button
                type="button"
                onClick={() => setFullscreen((f) => !f)}
                className="inline-flex items-center justify-center p-1.5 rounded-lg border bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:border-indigo-500 transition-colors cursor-pointer"
                aria-label="Toggle editor fullscreen"
              >
                {fullscreen ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
              </button>
            </div>
          </div>

          {/* Mobile Quick-Symbol Touch Bar */}
          <div className="flex items-center gap-1.5 px-2.5 py-1.5 bg-slate-50 dark:bg-slate-900/75 border-b border-slate-200 dark:border-slate-800 overflow-x-auto">
            {QUICK_SYMBOLS.map((sym) => (
              <button
                key={sym}
                type="button"
                onClick={() => insertAtCursor(sym)}
                className="h-7 min-w-[30px] px-2 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 font-mono text-xs font-bold text-slate-800 dark:text-slate-100 hover:border-indigo-500 shrink-0 cursor-pointer"
              >
                {sym}
              </button>
            ))}
            <button
              type="button"
              onClick={() => viewRef.current && undo(viewRef.current)}
              aria-label="Undo"
              className="h-7 px-2 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:border-indigo-500 shrink-0 cursor-pointer inline-flex items-center gap-1 text-[11px] font-semibold"
            >
              <Undo2 className="w-3 h-3" />
            </button>
            <button
              type="button"
              onClick={() => viewRef.current && redo(viewRef.current)}
              aria-label="Redo"
              className="h-7 px-2 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:border-indigo-500 shrink-0 cursor-pointer inline-flex items-center gap-1 text-[11px] font-semibold"
            >
              <Redo2 className="w-3 h-3" />
            </button>
          </div>

          {/* Smart Android Bridge Snippets Drawer */}
          {showSnippets && (
            <div className="flex flex-wrap gap-1.5 px-2.5 py-2 bg-indigo-50/70 dark:bg-indigo-950/35 border-b border-indigo-200 dark:border-indigo-900/60">
              {CODE_SNIPPETS.map((sn) => (
                <button
                  key={sn.key}
                  type="button"
                  onClick={() => {
                    insertAtCursor(sn.code);
                    setShowSnippets(false);
                    onToast(`${sn.label} inserted`);
                  }}
                  className="px-2.5 py-1 rounded-lg border border-indigo-300/60 dark:border-indigo-700/60 bg-white dark:bg-slate-900 text-[11.5px] font-semibold text-indigo-700 dark:text-indigo-300 hover:bg-indigo-600 hover:text-white transition-colors cursor-pointer"
                >
                  + {sn.label}
                </button>
              ))}
            </div>
          )}

          {/* Find & Replace */}
          {showFind && (
            <div className="flex flex-wrap items-center gap-1.5 px-3 py-2 bg-slate-50 dark:bg-slate-900/90 border-b border-slate-200 dark:border-slate-800">
              <input
                type="text"
                value={findQuery}
                onChange={(e) => setFindQuery(e.target.value)}
                placeholder={labels.findPh}
                className="flex-1 min-w-[120px] px-2.5 py-1 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:border-indigo-500"
              />
              <input
                type="text"
                value={replaceQuery}
                onChange={(e) => setReplaceQuery(e.target.value)}
                placeholder={labels.replacePh}
                className="flex-1 min-w-[120px] px-2.5 py-1 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:border-indigo-500"
              />
              <button
                type="button"
                onClick={() => handleFindNext(false)}
                className="px-2 py-1 text-xs font-medium rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 cursor-pointer"
              >
                Prev
              </button>
              <button
                type="button"
                onClick={() => handleFindNext(true)}
                className="px-2 py-1 text-xs font-medium rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 cursor-pointer"
              >
                Next
              </button>
              <button
                type="button"
                onClick={handleReplaceOne}
                className="px-2 py-1 text-xs font-medium rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 cursor-pointer"
              >
                Replace
              </button>
              <button
                type="button"
                onClick={handleReplaceAll}
                className="px-2 py-1 text-xs font-medium rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 cursor-pointer"
              >
                All
              </button>
              <button
                type="button"
                onClick={() => setShowFind(false)}
                className="p-1 text-slate-500 hover:text-slate-900 dark:hover:text-slate-100 cursor-pointer"
                aria-label="Close find bar"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {/* CodeMirror Host */}
          <div
            ref={hostRef}
            className={fullscreen ? 'flex-1 overflow-auto text-left' : 'h-[300px] overflow-auto text-left'}
          />

          {/* Status Bar */}
          <div className="flex items-center justify-between px-3 py-1.5 text-[11px] font-mono tabular-nums bg-slate-100 dark:bg-slate-900 border-t border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
            <span>
              Ln {cursorInfo.line}, Col {cursorInfo.col}
            </span>
            <span>
              {lineCount} lines · {value.length} chars
            </span>
          </div>
        </div>
      )}

      {/* Console Output */}
      <div
        dir="ltr"
        className="mt-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-950 text-slate-200 overflow-hidden text-left"
      >
        <div
          role="button"
          tabIndex={0}
          onClick={() => setConsoleOpen((o) => !o)}
          onKeyDown={(e) => e.key === 'Enter' && setConsoleOpen((o) => !o)}
          className="flex items-center justify-between px-3 py-2 bg-slate-900 border-b border-slate-800 text-xs font-medium cursor-pointer"
        >
          <span className="tabular-nums">
            {labels.consoleTitle} ({logs.length})
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onClearLogs();
              }}
              className="px-2 py-0.5 rounded bg-slate-800 hover:bg-slate-700 text-[11px] text-slate-300 cursor-pointer"
            >
              {labels.clear}
            </button>
            <ChevronDown
              className={`w-3.5 h-3.5 text-slate-400 transition-transform ${consoleOpen ? 'rotate-180' : ''}`}
            />
          </div>
        </div>
        {consoleOpen && (
          <div className="max-h-36 overflow-y-auto p-2.5 font-mono text-[11.5px] space-y-1">
            {logs.length === 0 ? (
              <div className="text-slate-500">No console messages yet.</div>
            ) : (
              logs.map((entry) => (
                <div
                  key={entry.id}
                  className={`border-b border-slate-800/60 pb-1 break-words whitespace-pre-wrap ${
                    entry.level === 'error'
                      ? 'text-rose-400'
                      : entry.level === 'warn'
                        ? 'text-amber-300'
                        : 'text-slate-300'
                  }`}
                >
                  <span className="text-slate-500 mr-1.5 tabular-nums">[{entry.time}]</span>
                  <span className="font-semibold mr-1.5">{entry.level.toUpperCase()}:</span>
                  <span>{entry.text}</span>
                </div>
              ))
            )}
          </div>
        )}
      </div>
    </div>
  );
};
