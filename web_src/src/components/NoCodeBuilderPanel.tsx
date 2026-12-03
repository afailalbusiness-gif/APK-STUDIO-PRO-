import React, { useEffect, useMemo, useRef, useState } from 'react';
import { GoogleGenAI, Type } from '@google/genai';
import {
  Bot,
  CheckCircle2,
  CreditCard,
  ExternalLink,
  Globe,
  ImagePlus,
  Layers,
  Maximize2,
  Minimize2,
  PlayCircle,
  Plus,
  Send,
  Smartphone,
  Sparkles,
  Trash2,
} from 'lucide-react';
import {
  DetailedAppError,
  NoCodeConfig,
  NoCodeNavStyle,
  NoCodePageItem,
  NoCodeType,
  UiLang,
} from '../types';
import { injectPreviewConsoleHook } from '../templates';
import { compileNoCodeToHtml, compressImageAssetToDataUrl } from '../utils/noCodeCompiler';

const LS_GEMINI_KEY = 'apk_studio_gemini_key';
const LS_AI_CHAT_KEY = 'apk_studio_ai_chat_v28';

const PRIMARY_GEMINI_MODEL = 'gemini-4-hydrogen';
const FALLBACK_GEMINI_MODEL = 'gemini-3.8-flash';

interface AiChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  nextSteps?: string[];
  appUpdated?: boolean;
}

const LANG_NAME_MAP: Record<UiLang, string> = {
  ar: 'Arabic (العربية)',
  en: 'English',
  fr: 'French (Français)',
  es: 'Spanish (Español)',
  tr: 'Turkish (Türkçe)',
  id: 'Indonesian (Bahasa Indonesia)',
  ur: 'Urdu (اردو)',
};

function resolveFallbackGeminiEnvKey(): string {
  try {
    if (typeof process !== 'undefined' && process?.env?.GEMINI_API_KEY) {
      return String(process.env.GEMINI_API_KEY).trim();
    }
  } catch {
    // ignore in strict browser environments
  }
  try {
    const metaEnv = (import.meta as unknown as { env?: Record<string, string | undefined> })?.env;
    if (metaEnv?.VITE_GEMINI_API_KEY) {
      return String(metaEnv.VITE_GEMINI_API_KEY).trim();
    }
  } catch {
    // ignore
  }
  return '';
}

interface NoCodeBuilderPanelProps {
  noCode: NoCodeConfig;
  brandColor: string;
  appName: string;
  uiLang: UiLang;
  currentHtml: string;
  pendingAiFixPrompt?: { id: number; prompt: string } | null;
  onChangeNoCode: (next: NoCodeConfig) => void;
  onApplyCompiledHtml: (html: string, switchLangToHtml?: boolean) => void;
  onToast: (msg: string) => void;
  onOpenVideoGuide?: () => void;
  onReportError?: (err: DetailedAppError) => void;
  labels: {
    aiTitle: string;
    aiSubtitle: string;
    aiKeyLbl: string;
    aiGetKey: string;
    vgWatchShort: string;
    aiPromptLbl: string;
    aiPromptPh: string;
    aiBtnGen: string;
    aiGenerating: string;
    aiErrNoKey: string;
    aiErrNoPrompt: string;
    aiSuccess: string;
    aiCopilotBadge: string;
    aiChatWelcome: string;
    aiClearChat: string;
    aiNextSteps: string;
    aiAppliedBadge: string;
    aiSendBtn: string;
    aiChip1: string;
    aiChip2: string;
    aiChip3: string;
    aiChip4: string;
    aiModelLbl: string;
    aiModelPrimary: string;
    aiModelFallback: string;
    aiProgAnalyze: string;
    aiProgUi: string;
    aiProgLogic: string;
    aiProgReady: string;
    aiLivePreviewLbl: string;
    aiFullscreen: string;
    aiExitFullscreen: string;
    ncSectionTitle: string;
    ncTypePages: string;
    ncTypeWebsite: string;
    ncTypeCard: string;
    ncNavStyle: string;
    ncNavPills: string;
    ncNavBar: string;
    ncNavTabs: string;
    ncAddPage: string;
    ncRemovePage: string;
    ncPageTitle: string;
    ncPageBody: string;
    ncPageImg: string;
    ncPageLinkLbl: string;
    ncPageLinkUrl: string;
    ncWebUrl: string;
    ncWebWhatsapp: string;
    ncWebBtns: string;
    ncBtnHome: string;
    ncBtnShare: string;
    ncBtnWa: string;
    ncBtnRefresh: string;
    ncCardName: string;
    ncCardRole: string;
    ncCardBio: string;
    ncCardLogo: string;
    ncCardPhone: string;
    ncCardWhatsapp: string;
    ncCardLocation: string;
    ncCardSocial: string;
  };
}

export const NoCodeBuilderPanel: React.FC<NoCodeBuilderPanelProps> = ({
  noCode,
  brandColor,
  appName,
  uiLang,
  currentHtml,
  pendingAiFixPrompt,
  onChangeNoCode,
  onApplyCompiledHtml,
  onToast,
  onOpenVideoGuide,
  onReportError,
  labels,
}) => {
  const [geminiKey, setGeminiKey] = useState<string>(() => {
    try {
      return localStorage.getItem(LS_GEMINI_KEY) || '';
    } catch {
      return '';
    }
  });
  const [aiPrompt, setAiPrompt] = useState<string>('');
  const [aiLoading, setAiLoading] = useState<boolean>(false);
  const [aiProgress, setAiProgress] = useState<number>(0);
  const [aiStageText, setAiStageText] = useState<string>('');
  const [activeModelNote, setActiveModelNote] = useState<'primary' | 'fallback'>('primary');
  const [streamPreviewHtml, setStreamPreviewHtml] = useState<string>('');
  const [previewFullscreen, setPreviewFullscreen] = useState<boolean>(false);
  const [aiFeedback, setAiFeedback] = useState<{ msg: string; type: 'ok' | 'err' } | null>(null);
  const [chatMessages, setChatMessages] = useState<AiChatMessage[]>(() => {
    try {
      const raw = localStorage.getItem(LS_AI_CHAT_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) return parsed.slice(-20);
      }
    } catch {
      // ignore storage errors
    }
    return [];
  });
  const chatScrollRef = useRef<HTMLDivElement | null>(null);
  const pageFileRefs = useRef<Record<string, HTMLInputElement | null>>({});
  const cardLogoRef = useRef<HTMLInputElement | null>(null);
  const lastFixIdRef = useRef<number>(0);

  useEffect(() => {
    try {
      localStorage.setItem(LS_GEMINI_KEY, geminiKey.trim());
    } catch {
      // ignore storage errors
    }
  }, [geminiKey]);

  useEffect(() => {
    try {
      localStorage.setItem(LS_AI_CHAT_KEY, JSON.stringify(chatMessages.slice(-20)));
    } catch {
      // ignore storage errors
    }
  }, [chatMessages]);

  useEffect(() => {
    if (chatScrollRef.current) {
      chatScrollRef.current.scrollTop = chatScrollRef.current.scrollHeight;
    }
  }, [chatMessages, aiLoading, aiProgress]);

  const updateField = <K extends keyof NoCodeConfig>(key: K, val: NoCodeConfig[K]) => {
    const updated = { ...noCode, [key]: val };
    onChangeNoCode(updated);
    const compiled = compileNoCodeToHtml(updated, brandColor, appName, uiLang);
    onApplyCompiledHtml(compiled, true);
  };

  const handleAddPage = () => {
    const idx = noCode.pages.length + 1;
    const nextPage: NoCodePageItem = {
      id: `pg_${Date.now()}`,
      title: uiLang === 'ar' ? `صفحة ${idx}` : `Page ${idx}`,
      body: uiLang === 'ar' ? 'أضف محتوى هذه الصفحة هنا...' : 'Write page content here...',
      imageDataUrl: null,
      linkLabel: '',
      linkUrl: '',
    };
    updateField('pages', [...noCode.pages, nextPage]);
  };

  const handleUpdatePage = (idx: number, patch: Partial<NoCodePageItem>) => {
    const nextPages = noCode.pages.map((p, i) => (i === idx ? { ...p, ...patch } : p));
    updateField('pages', nextPages);
  };

  const handleRemovePage = (idx: number) => {
    if (noCode.pages.length <= 1) return;
    updateField(
      'pages',
      noCode.pages.filter((_, i) => i !== idx)
    );
  };

  const handlePageImageUpload = async (idx: number, e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    e.target.value = '';
    if (!f) return;
    try {
      const dataUrl = await compressImageAssetToDataUrl(f, 820, 0.8);
      handleUpdatePage(idx, { imageDataUrl: dataUrl });
    } catch {
      onToast('Failed reading image');
    }
  };

  const handleCardLogoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    e.target.value = '';
    if (!f) return;
    try {
      const dataUrl = await compressImageAssetToDataUrl(f, 512, 0.86);
      updateField('cardLogoDataUrl', dataUrl);
    } catch {
      onToast('Failed reading logo');
    }
  };

  const handleClearChat = () => {
    setChatMessages([]);
    setAiFeedback(null);
    setAiProgress(0);
    setAiStageText('');
    setStreamPreviewHtml('');
    try {
      localStorage.removeItem(LS_AI_CHAT_KEY);
    } catch {
      // ignore
    }
  };

  const callGeminiWithSdk = async (
    model: string,
    apiKey: string,
    systemInstruction: string,
    contents: Array<{ role: 'user' | 'model'; parts: Array<{ text: string }> }>
  ): Promise<string> => {
    const ai = new GoogleGenAI({ apiKey });
    const response = await ai.models.generateContent({
      model,
      contents,
      config: {
        systemInstruction,
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            reply: { type: Type.STRING },
            nextSteps: { type: Type.ARRAY, items: { type: Type.STRING } },
            shouldUpdateApp: { type: Type.BOOLEAN },
            html: { type: Type.STRING },
          },
          required: ['reply', 'nextSteps', 'shouldUpdateApp', 'html'],
        },
      },
    });
    return (response.text ?? '').trim();
  };

  const sendAiMessage = async (overridePrompt?: string) => {
    const key = geminiKey.trim() || resolveFallbackGeminiEnvKey();
    const prompt = (overridePrompt ?? aiPrompt).trim();
    if (!key) {
      setAiFeedback({ msg: labels.aiErrNoKey, type: 'err' });
      return;
    }
    if (!prompt) {
      setAiFeedback({ msg: labels.aiErrNoPrompt, type: 'err' });
      return;
    }

    const userMsg: AiChatMessage = {
      id: `u_${Date.now()}`,
      role: 'user',
      text: prompt,
    };
    const nextHistory = [...chatMessages, userMsg];
    setChatMessages(nextHistory);
    if (!overridePrompt) setAiPrompt('');
    setAiLoading(true);
    setAiProgress(15);
    setAiStageText(labels.aiProgAnalyze);
    setActiveModelNote('primary');
    setAiFeedback(null);

    // Smooth animated percentage & step progress tracker while generateContent runs
    let progressTick = 0;
    const progressTimer = window.setInterval(() => {
      progressTick += 1;
      if (progressTick === 2) {
        setAiProgress((p) => Math.max(p, 45));
        setAiStageText(labels.aiProgUi);
      } else if (progressTick === 5) {
        setAiProgress((p) => Math.max(p, 80));
        setAiStageText(labels.aiProgLogic);
      } else if (progressTick > 5) {
        setAiProgress((p) => Math.min(94, p + 2));
      }
    }, 650);

    try {
      const isRtlLang = uiLang === 'ar' || uiLang === 'ur';
      const systemInstruction = [
        'You are the Senior Mobile UI/UX Architect & Full-Stack Engineer powering APK Studio Pro v28.',
        `Always reply conversationally in ${LANG_NAME_MAP[uiLang] || 'English'} (respecting ${isRtlLang ? 'RTL' : 'LTR'} layout and localization).`,
        'You operate in TWO strict modes based on user intent:',
        '1) APP BUILDER & EDITOR (when creating a new app OR modifying/fixing the existing app):',
        '   Return `shouldUpdateApp: true` and output a COMPLETE, standalone, production-grade single-file HTML5 mobile web app in `html` (starting with `<!DOCTYPE html>` and ending with `</html>`, zero external CDN links or missing assets).',
        '   MANDATORY ENGINEERING & UI/UX STANDARDS:',
        '   - ZERO RAW UNICODE EMOJIS AS UI ICONS: Strictly NEVER use emojis (such as 🏠, 🔗, 💬, ⭐, 📱, 🚀, ❤️, 💰, 📊) for navigation icons, buttons, headers, badges, or stat cards. Every single icon MUST be a crisp, uniform inline vector `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">` icon (Lucide/Heroicons standard, sized 18px-22px).',
        '   - FLAGSHIP 2026 MOBILE UI/UX: Build sleek flagship-grade mobile interfaces with glassmorphism cards (`backdrop-filter: blur(14px)`), crisp 1px hairline borders, cohesive color tokens anchored on `' + (brandColor || '#6366f1') + '`, elevated depth shadows, smooth CSS transitions, sticky top header, and a mobile-ergonomic bottom navigation bar with `env(safe-area-inset-bottom)` clearance.',
        '   - COMPLETE MULTI-PAGE APPS & PERSISTENCE: Implement genuine multi-view tab navigation (e.g., Home/Dashboard, Catalog/Explore, Activity/Tools, Settings/Profile tailored to the domain), interactive modals/bottom sheets, working search/filters, stateful forms, and automatic `localStorage` persistence so every control functions immediately with zero dead buttons or placeholder alerts.',
        '   - LANGUAGE & DIRECTION: Set `<html lang="' + uiLang + '" dir="' + (isRtlLang ? 'rtl' : 'ltr') + '">` unless the user explicitly asks for another language/direction, and proactively add thoughtful domain-relevant polish.',
        '   - Summarize clearly in `reply` what screens, interactions, and design upgrades you built or refined.',
        '2) APP ADVISOR & GUIDE (when asking questions such as GitHub Token setup, GitLab CI, Splash Screen, Keystore signing, or Play Store advice):',
        '   Return `shouldUpdateApp: false` and `html: ""`, and respond with clear, actionable step-by-step guidance inside APK Studio Pro.',
        '   For GitHub Token questions: explain creating a Classic Personal Access Token on github.com/settings/tokens with `repo` and `workflow` scopes checked, pasting it in Section 5 (Cloud Build), and tapping Test GitHub Token.',
        'Always include 2-3 practical `nextSteps` suggestions tailored to improving, testing in Live Preview, or building the APK.',
      ].join('\n');

      const trimmedCurrentHtml = (currentHtml || '').slice(0, 22000);
      const historyContents = nextHistory.slice(-8).map((m, idx, arr) => {
        const isLatestUser = idx === arr.length - 1 && m.role === 'user';
        const textPayload = isLatestUser
          ? `[CURRENT APP HTML IN STUDIO PREVIEW]\n${trimmedCurrentHtml || '(empty)'}\n\n[USER MESSAGE]\n${m.text}`
          : m.text;
        return {
          role: (m.role === 'assistant' ? 'model' : 'user') as 'user' | 'model',
          parts: [{ text: textPayload }],
        };
      });

      let rawText = '';
      try {
        rawText = await callGeminiWithSdk(
          PRIMARY_GEMINI_MODEL,
          key,
          systemInstruction,
          historyContents
        );
      } catch (primaryErr) {
        const status =
          (primaryErr as { status?: number; code?: number })?.status ??
          (primaryErr as { code?: number })?.code;
        const msg = primaryErr instanceof Error ? primaryErr.message : String(primaryErr || '');
        const isRateLimit = status === 429 || /\b429\b|RESOURCE_EXHAUSTED|rate[- ]?limit|quota/i.test(msg);
        if (isRateLimit) {
          setActiveModelNote('fallback');
          setAiProgress((p) => Math.max(p, 25));
          setAiStageText(labels.aiModelFallback);
          rawText = await callGeminiWithSdk(
            FALLBACK_GEMINI_MODEL,
            key,
            systemInstruction,
            historyContents
          );
        } else {
          throw primaryErr;
        }
      }

      let parsed: {
        reply?: string;
        nextSteps?: string[];
        shouldUpdateApp?: boolean;
        html?: string;
      } | null = null;

      try {
        const cleanedJson = rawText
          .replace(/^```(?:json|JSON)?\s*/i, '')
          .replace(/\s*```$/i, '')
          .trim();
        parsed = JSON.parse(cleanedJson);
      } catch {
        const htmlMatch = rawText.match(/<!doctype html[\s\S]*<\/html>|<html[\s\S]*<\/html>/i);
        if (htmlMatch) {
          parsed = {
            reply: labels.aiSuccess,
            nextSteps: [],
            shouldUpdateApp: true,
            html: htmlMatch[0],
          };
        } else if (rawText) {
          parsed = {
            reply: rawText,
            nextSteps: [],
            shouldUpdateApp: false,
            html: '',
          };
        }
      }

      if (!parsed || (!parsed.reply && !parsed.html)) {
        throw new Error(
          uiLang === 'ar'
            ? 'لم يتم استلام رد صالح من Gemini. حاول مرة أخرى.'
            : 'No valid response received from Gemini. Please try again.'
        );
      }

      let appUpdated = false;
      if (parsed.shouldUpdateApp && parsed.html && /<html|<body|<div/i.test(parsed.html)) {
        const cleanHtml = parsed.html
          .replace(/^```(?:html|HTML)?\s*/i, '')
          .replace(/\s*```$/i, '')
          .trim();
        setStreamPreviewHtml(cleanHtml);
        onApplyCompiledHtml(cleanHtml, true);
        appUpdated = true;
        onToast(labels.aiSuccess);
      }

      setAiProgress(100);
      setAiStageText(labels.aiProgReady);

      const assistantMsg: AiChatMessage = {
        id: `a_${Date.now()}`,
        role: 'assistant',
        text: parsed.reply || labels.aiSuccess,
        nextSteps: Array.isArray(parsed.nextSteps) ? parsed.nextSteps.filter(Boolean).slice(0, 4) : [],
        appUpdated,
      };
      setChatMessages((prev) => [...prev, assistantMsg]);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Gemini request failed';
      setAiFeedback({ msg, type: 'err' });
      setAiProgress(0);
      if (onReportError) {
        onReportError({
          id: `gem_${Date.now()}`,
          source: 'gemini',
          title: 'Gemini AI Request Failed',
          message: msg,
          tip:
            uiLang === 'ar'
              ? 'تأكد من صحة مفتاح Gemini API ومن اتصالك بالإنترنت. إذا ظهر خطأ 429 انتظر بضع ثوانٍ وحاول مجدداً.'
              : 'Verify your Gemini API key and network connection. If rate-limited (429), retry after a few seconds.',
        });
      }
    } finally {
      window.clearInterval(progressTimer);
      setAiLoading(false);
    }
  };

  useEffect(() => {
    if (pendingAiFixPrompt && pendingAiFixPrompt.id !== lastFixIdRef.current) {
      lastFixIdRef.current = pendingAiFixPrompt.id;
      void sendAiMessage(pendingAiFixPrompt.prompt);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pendingAiFixPrompt]);

  const inputCls =
    'w-full min-w-0 px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/15';

  const quickChips = [labels.aiChip1, labels.aiChip2, labels.aiChip3, labels.aiChip4];

  const liveEmbedSrcDoc = useMemo(() => {
    const raw = streamPreviewHtml || currentHtml || '';
    return injectPreviewConsoleHook(raw);
  }, [streamPreviewHtml, currentHtml]);

  return (
    <div className="space-y-4">
      {/* Conversational Streaming Gemini AI Co-Pilot Card */}
      <div className="rounded-2xl border border-indigo-500/35 bg-gradient-to-br from-indigo-500/10 via-violet-500/5 to-emerald-500/5 p-4 space-y-3">
        <div className="flex items-start justify-between gap-2 flex-wrap">
          <div className="flex items-center gap-2.5">
            <span className="w-9 h-9 rounded-xl bg-indigo-600 text-white flex items-center justify-center shrink-0 shadow-md shadow-indigo-600/25">
              <Sparkles className="w-4 h-4" />
            </span>
            <div>
              <div className="flex items-center gap-1.5 flex-wrap">
                <h3 className="text-sm font-extrabold text-slate-900 dark:text-slate-100">{labels.aiTitle}</h3>
                <span className="px-2 py-0.5 rounded-full bg-indigo-600/15 text-indigo-700 dark:text-indigo-300 text-[10px] font-bold">
                  {labels.aiCopilotBadge}
                </span>
              </div>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">{labels.aiSubtitle}</p>
            </div>
          </div>
          <div className="flex items-center gap-1.5 flex-wrap shrink-0">
            {chatMessages.length > 0 && (
              <button
                type="button"
                onClick={handleClearChat}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white/80 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-[11px] font-bold text-slate-600 dark:text-slate-300 hover:border-rose-500 hover:text-rose-500 cursor-pointer"
              >
                <Trash2 className="w-3 h-3" />
                <span>{labels.aiClearChat}</span>
              </button>
            )}
            {onOpenVideoGuide && (
              <button
                type="button"
                onClick={onOpenVideoGuide}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-[11px] font-bold cursor-pointer shrink-0 shadow-sm"
              >
                <PlayCircle className="w-3.5 h-3.5 shrink-0" />
                <span>{labels.vgWatchShort}</span>
              </button>
            )}
            <a
              href="https://aistudio.google.com/apikey"
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white/80 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-[11px] font-bold text-indigo-600 dark:text-indigo-400 hover:border-indigo-500 shrink-0"
            >
              <span>{labels.aiGetKey}</span>
              <ExternalLink className="w-3 h-3" />
            </a>
          </div>
        </div>

        {/* Active Gemini 4 Hydrogen Badge */}
        <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-1.5 rounded-xl bg-white/75 dark:bg-slate-900/75 border border-indigo-500/25 text-[11px]">
          <span className="font-semibold text-slate-600 dark:text-slate-300">{labels.aiModelLbl}</span>
          <span
            className={`font-extrabold ${
              activeModelNote === 'fallback'
                ? 'text-amber-600 dark:text-amber-400'
                : 'text-indigo-600 dark:text-indigo-400'
            }`}
          >
            {activeModelNote === 'fallback' ? labels.aiModelFallback : labels.aiModelPrimary}
          </span>
        </div>

        {/* Gemini API Key Input (Spotlight Target 2) */}
        <div data-tour-id="tour-gemini-key">
          <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
            {labels.aiKeyLbl}
          </label>
          <input
            type="password"
            dir="ltr"
            value={geminiKey}
            onChange={(e) => setGeminiKey(e.target.value)}
            placeholder="AIzaSy..."
            className={`${inputCls} font-mono text-xs`}
          />
        </div>

        {/* Interactive Chat Thread */}
        <div
          ref={chatScrollRef}
          className="max-h-[280px] overflow-y-auto rounded-xl border border-slate-200/90 dark:border-slate-800 bg-white/80 dark:bg-slate-950/75 p-3 space-y-2.5"
        >
          {/* Welcome Assistant Bubble */}
          <div className="flex items-start gap-2">
            <span className="w-7 h-7 rounded-lg bg-indigo-600/15 text-indigo-600 dark:text-indigo-300 flex items-center justify-center shrink-0 mt-0.5">
              <Bot className="w-3.5 h-3.5" />
            </span>
            <div className="max-w-[88%] rounded-2xl rounded-ss-sm px-3.5 py-2.5 bg-slate-100 dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 text-xs text-slate-700 dark:text-slate-200 leading-relaxed">
              {labels.aiChatWelcome}
            </div>
          </div>

          {chatMessages.map((msg) =>
            msg.role === 'user' ? (
              <div key={msg.id} className="flex justify-end">
                <div className="max-w-[85%] rounded-2xl rounded-ee-sm px-3.5 py-2.5 bg-indigo-600 text-white text-xs font-medium leading-relaxed whitespace-pre-wrap shadow-sm">
                  {msg.text}
                </div>
              </div>
            ) : (
              <div key={msg.id} className="flex items-start gap-2">
                <span className="w-7 h-7 rounded-lg bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0 mt-0.5">
                  <Sparkles className="w-3.5 h-3.5" />
                </span>
                <div className="max-w-[90%] rounded-2xl rounded-ss-sm px-3.5 py-2.5 bg-slate-100 dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 text-xs text-slate-800 dark:text-slate-100 space-y-2">
                  {msg.appUpdated && (
                    <div className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30 text-[10.5px] font-bold">
                      <CheckCircle2 className="w-3 h-3" />
                      <span>{labels.aiAppliedBadge}</span>
                    </div>
                  )}
                  <p className="leading-relaxed whitespace-pre-wrap">{msg.text}</p>
                  {msg.nextSteps && msg.nextSteps.length > 0 && (
                    <div className="pt-1.5 border-t border-slate-200/80 dark:border-slate-800 space-y-1">
                      <div className="text-[10.5px] font-extrabold text-indigo-600 dark:text-indigo-400">
                        {labels.aiNextSteps}
                      </div>
                      <ul className="space-y-1 text-[11px] text-slate-600 dark:text-slate-300 list-disc ps-4">
                        {msg.nextSteps.map((step, sIdx) => (
                          <li key={sIdx}>{step}</li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>
              </div>
            )
          )}

          {aiLoading && (
            <div className="flex items-center gap-2 text-xs text-indigo-600 dark:text-indigo-400 font-semibold px-1 py-1">
              <Sparkles className="w-3.5 h-3.5 animate-spin" />
              <span>{aiStageText || labels.aiGenerating}</span>
            </div>
          )}
        </div>

        {/* AI Streaming Step & Percentage Progress Bar + Embedded Live Phone Preview */}
        {(aiLoading || aiProgress > 0) && (
          <div className="rounded-xl border border-indigo-500/30 bg-white/85 dark:bg-slate-950/90 p-3 space-y-2">
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="font-bold text-indigo-700 dark:text-indigo-300">{aiStageText}</span>
              <span className="font-mono font-extrabold tabular-nums text-indigo-600 dark:text-indigo-400">
                {aiProgress}%
              </span>
            </div>
            <div className="h-2 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
              <div
                style={{ width: `${aiProgress}%` }}
                className="h-full rounded-full bg-gradient-to-r from-indigo-500 via-violet-500 to-emerald-500 transition-all duration-300"
              />
            </div>
            <div className="grid grid-cols-4 gap-1 text-[10px] font-bold text-center">
              <span className={aiProgress >= 15 ? 'text-indigo-600 dark:text-indigo-400' : 'text-slate-400'}>
                15% {labels.aiProgAnalyze}
              </span>
              <span className={aiProgress >= 45 ? 'text-indigo-600 dark:text-indigo-400' : 'text-slate-400'}>
                45% {labels.aiProgUi}
              </span>
              <span className={aiProgress >= 75 ? 'text-indigo-600 dark:text-indigo-400' : 'text-slate-400'}>
                75% {labels.aiProgLogic}
              </span>
              <span className={aiProgress >= 100 ? 'text-emerald-600 dark:text-emerald-400' : 'text-slate-400'}>
                100% {labels.aiProgReady}
              </span>
            </div>
          </div>
        )}

        <div data-tour-id="tour-ai-prompt" className="space-y-2.5">
          {/* Quick Action Chips */}
          <div className="flex flex-wrap gap-1.5">
            {quickChips.map((chip, idx) => (
              <button
                key={idx}
                type="button"
                disabled={aiLoading}
                onClick={() => sendAiMessage(chip)}
                className="px-2.5 py-1.5 rounded-xl border border-indigo-500/25 bg-white/85 dark:bg-slate-900/90 hover:border-indigo-500 text-[11px] font-semibold text-slate-700 dark:text-slate-200 transition-colors cursor-pointer disabled:opacity-50"
              >
                {chip}
              </button>
            ))}
          </div>

          {/* Chat Composer */}
          <div className="flex items-end gap-2">
            <div className="flex-1 min-w-0">
              <label className="sr-only">{labels.aiPromptLbl}</label>
              <textarea
                rows={2}
                value={aiPrompt}
                onChange={(e) => setAiPrompt(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault();
                    sendAiMessage();
                  }
                }}
                placeholder={labels.aiPromptPh}
                className={inputCls}
              />
            </div>
            <button
              type="button"
              onClick={() => sendAiMessage()}
              disabled={aiLoading}
              className="h-[58px] px-4 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 text-white text-xs font-bold flex items-center justify-center gap-1.5 transition-colors cursor-pointer shrink-0 shadow-md shadow-indigo-600/20"
            >
              <Send className={`w-4 h-4 shrink-0 ${aiLoading ? 'animate-pulse' : ''}`} />
              <span>{labels.aiSendBtn}</span>
            </button>
          </div>
        </div>

        {aiFeedback && (
          <div
            className={`p-3 rounded-xl text-xs font-medium border ${
              aiFeedback.type === 'ok'
                ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/30'
                : 'bg-rose-500/10 text-rose-600 dark:text-rose-400 border-rose-500/30'
            }`}
          >
            {aiFeedback.msg}
          </div>
        )}

        {/* Embedded Interactive Live Phone Preview Frame with Fullscreen Toggle */}
        <div
          className={
            previewFullscreen
              ? 'fixed inset-0 z-[80] bg-slate-950 p-3 sm:p-5 flex flex-col'
              : 'rounded-2xl border border-slate-200 dark:border-slate-800 bg-white/90 dark:bg-slate-950/90 p-3 space-y-2'
          }
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-extrabold text-slate-800 dark:text-slate-100">
              <Smartphone className="w-4 h-4 text-indigo-500 shrink-0" />
              <span>{labels.aiLivePreviewLbl}</span>
            </div>
            <button
              type="button"
              onClick={() => setPreviewFullscreen((v) => !v)}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-[11px] font-bold text-slate-700 dark:text-slate-200 hover:border-indigo-500 cursor-pointer"
            >
              {previewFullscreen ? (
                <>
                  <Minimize2 className="w-3.5 h-3.5" />
                  <span>{labels.aiExitFullscreen}</span>
                </>
              ) : (
                <>
                  <Maximize2 className="w-3.5 h-3.5" />
                  <span>{labels.aiFullscreen}</span>
                </>
              )}
            </button>
          </div>
          <div
            className={`mx-auto w-full overflow-hidden border-[3px] border-slate-700/90 bg-white shadow-lg ${
              previewFullscreen
                ? 'flex-1 max-w-md rounded-2xl mt-2'
                : 'max-w-[300px] h-[340px] rounded-[24px]'
            }`}
          >
            <iframe
              title="AI Co-Pilot Live Preview"
              srcDoc={liveEmbedSrcDoc}
              sandbox="allow-scripts allow-same-origin allow-forms allow-modals allow-popups"
              style={{ pointerEvents: 'auto', touchAction: 'manipulation' }}
              className="w-full h-full border-0 block"
            />
          </div>
        </div>
      </div>

      {/* 3 Visual No-Code Builders */}
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 p-4 space-y-4">
        <div className="text-xs font-extrabold text-slate-800 dark:text-slate-100">{labels.ncSectionTitle}</div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
          {(
            [
              { id: 'pages', label: labels.ncTypePages, Icon: Layers },
              { id: 'website', label: labels.ncTypeWebsite, Icon: Globe },
              { id: 'card', label: labels.ncTypeCard, Icon: CreditCard },
            ] as const
          ).map(({ id, label, Icon }) => (
            <button
              key={id}
              type="button"
              onClick={() => updateField('type', id as NoCodeType)}
              className={`p-3 rounded-xl border text-start flex items-center gap-2.5 transition-colors cursor-pointer ${
                noCode.type === id
                  ? 'border-indigo-600 bg-indigo-500/10 text-indigo-600 dark:text-indigo-400'
                  : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300'
              }`}
            >
              <Icon className="w-4 h-4 shrink-0" />
              <span className="text-xs font-bold leading-snug">{label}</span>
            </button>
          ))}
        </div>

        {/* Mode 1: Offline Multi-Page Builder */}
        {noCode.type === 'pages' && (
          <div className="space-y-3">
            <div>
              <label className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1.5">
                {labels.ncNavStyle}
              </label>
              <div className="grid grid-cols-3 gap-2">
                {(
                  [
                    { id: 'pills', label: labels.ncNavPills },
                    { id: 'bar', label: labels.ncNavBar },
                    { id: 'tabs', label: labels.ncNavTabs },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => updateField('navStyle', opt.id as NoCodeNavStyle)}
                    className={`py-2 px-2 rounded-lg border text-[11px] font-bold cursor-pointer ${
                      noCode.navStyle === opt.id
                        ? 'border-indigo-600 bg-indigo-600 text-white'
                        : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            {noCode.pages.map((pg, idx) => (
              <div
                key={pg.id}
                className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-2.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-extrabold text-indigo-600 dark:text-indigo-400">
                    #{idx + 1} · {pg.title || labels.ncPageTitle}
                  </span>
                  {noCode.pages.length > 1 && (
                    <button
                      type="button"
                      onClick={() => handleRemovePage(idx)}
                      className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-rose-500/10 text-rose-600 dark:text-rose-400 text-[11px] font-semibold cursor-pointer"
                    >
                      <Trash2 className="w-3 h-3" />
                      <span>{labels.ncRemovePage}</span>
                    </button>
                  )}
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-slate-500 mb-1">{labels.ncPageTitle}</label>
                  <input
                    type="text"
                    value={pg.title}
                    onChange={(e) => handleUpdatePage(idx, { title: e.target.value })}
                    className={inputCls}
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-slate-500 mb-1">{labels.ncPageBody}</label>
                  <textarea
                    rows={3}
                    value={pg.body}
                    onChange={(e) => handleUpdatePage(idx, { body: e.target.value })}
                    className={inputCls}
                  />
                </div>

                <div className="relative flex items-center gap-2 flex-wrap">
                  <input
                    ref={(el) => {
                      pageFileRefs.current[pg.id] = el;
                    }}
                    type="file"
                    accept="image/*"
                    onChange={(e) => handlePageImageUpload(idx, e)}
                    className="opacity-0 w-0 h-0 absolute pointer-events-none"
                  />
                  <button
                    type="button"
                    onClick={() => pageFileRefs.current[pg.id]?.click()}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:border-indigo-500 cursor-pointer"
                  >
                    <ImagePlus className="w-3.5 h-3.5 text-indigo-500" />
                    <span>{labels.ncPageImg}</span>
                  </button>
                  {pg.imageDataUrl && (
                    <button
                      type="button"
                      onClick={() => handleUpdatePage(idx, { imageDataUrl: null })}
                      className="px-2.5 py-1.5 rounded-lg bg-rose-500/10 text-rose-500 text-[11px] font-semibold cursor-pointer"
                    >
                      ✕
                    </button>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <input
                    type="text"
                    value={pg.linkLabel}
                    onChange={(e) => handleUpdatePage(idx, { linkLabel: e.target.value })}
                    placeholder={labels.ncPageLinkLbl}
                    className={`${inputCls} text-xs`}
                  />
                  <input
                    type="url"
                    dir="ltr"
                    value={pg.linkUrl}
                    onChange={(e) => handleUpdatePage(idx, { linkUrl: e.target.value })}
                    placeholder={labels.ncPageLinkUrl}
                    className={`${inputCls} font-mono text-xs`}
                  />
                </div>
              </div>
            ))}

            <button
              type="button"
              onClick={handleAddPage}
              className="w-full py-2.5 px-4 rounded-xl border border-dashed border-indigo-500/50 bg-indigo-500/5 hover:bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>{labels.ncAddPage}</span>
            </button>
          </div>
        )}

        {/* Mode 2: 1-Click Website / Store to App */}
        {noCode.type === 'website' && (
          <div className="space-y-3 p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
            <div>
              <label className="block text-[11px] font-semibold text-slate-500 mb-1">{labels.ncWebUrl}</label>
              <input
                type="url"
                dir="ltr"
                value={noCode.websiteUrl}
                onChange={(e) => updateField('websiteUrl', e.target.value)}
                placeholder="https://my-store.com"
                className={`${inputCls} font-mono`}
              />
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-slate-500 mb-1">{labels.ncWebWhatsapp}</label>
              <input
                type="text"
                dir="ltr"
                value={noCode.websiteWhatsapp}
                onChange={(e) => updateField('websiteWhatsapp', e.target.value)}
                placeholder="966500000000"
                className={`${inputCls} font-mono`}
              />
            </div>

            <div>
              <div className="text-[11px] font-semibold text-slate-500 mb-2">{labels.ncWebBtns}</div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {(
                  [
                    { key: 'websiteNavHome', label: labels.ncBtnHome },
                    { key: 'websiteNavRefresh', label: labels.ncBtnRefresh },
                    { key: 'websiteNavShare', label: labels.ncBtnShare },
                    { key: 'websiteNavWhatsapp', label: labels.ncBtnWa },
                  ] as const
                ).map((item) => (
                  <label
                    key={item.key}
                    className="flex items-center gap-2 p-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-xs font-semibold cursor-pointer"
                  >
                    <input
                      type="checkbox"
                      checked={Boolean(noCode[item.key])}
                      onChange={(e) => updateField(item.key, e.target.checked)}
                      className="w-4 h-4 accent-indigo-600"
                    />
                    <span>{item.label}</span>
                  </label>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* Mode 3: Offline Digital Business / Services Card */}
        {noCode.type === 'card' && (
          <div className="space-y-3 p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div>
                <label className="block text-[11px] font-semibold text-slate-500 mb-1">{labels.ncCardName}</label>
                <input
                  type="text"
                  value={noCode.cardName}
                  onChange={(e) => updateField('cardName', e.target.value)}
                  className={inputCls}
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-500 mb-1">{labels.ncCardRole}</label>
                <input
                  type="text"
                  value={noCode.cardRole}
                  onChange={(e) => updateField('cardRole', e.target.value)}
                  className={inputCls}
                />
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-slate-500 mb-1">{labels.ncCardBio}</label>
              <textarea
                rows={3}
                value={noCode.cardBio}
                onChange={(e) => updateField('cardBio', e.target.value)}
                className={inputCls}
              />
            </div>

            <div className="relative flex items-center gap-2 flex-wrap">
              <input
                ref={cardLogoRef}
                type="file"
                accept="image/*"
                onChange={handleCardLogoUpload}
                className="opacity-0 w-0 h-0 absolute pointer-events-none"
              />
              <button
                type="button"
                onClick={() => cardLogoRef.current?.click()}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-semibold hover:border-indigo-500 cursor-pointer"
              >
                <ImagePlus className="w-3.5 h-3.5 text-indigo-500" />
                <span>{labels.ncCardLogo}</span>
              </button>
              {noCode.cardLogoDataUrl && (
                <button
                  type="button"
                  onClick={() => updateField('cardLogoDataUrl', null)}
                  className="px-2.5 py-1.5 rounded-lg bg-rose-500/10 text-rose-500 text-xs font-semibold cursor-pointer"
                >
                  ✕
                </button>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div>
                <label className="block text-[11px] font-semibold text-slate-500 mb-1">{labels.ncCardPhone}</label>
                <input
                  type="tel"
                  dir="ltr"
                  value={noCode.cardPhone}
                  onChange={(e) => updateField('cardPhone', e.target.value)}
                  className={`${inputCls} font-mono`}
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-500 mb-1">{labels.ncCardWhatsapp}</label>
                <input
                  type="text"
                  dir="ltr"
                  value={noCode.cardWhatsapp}
                  onChange={(e) => updateField('cardWhatsapp', e.target.value)}
                  className={`${inputCls} font-mono`}
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-500 mb-1">{labels.ncCardLocation}</label>
                <input
                  type="text"
                  value={noCode.cardLocation}
                  onChange={(e) => updateField('cardLocation', e.target.value)}
                  className={inputCls}
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-500 mb-1">{labels.ncCardSocial}</label>
                <input
                  type="url"
                  dir="ltr"
                  value={noCode.cardSocialUrl}
                  onChange={(e) => updateField('cardSocialUrl', e.target.value)}
                  className={`${inputCls} font-mono`}
                />
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
