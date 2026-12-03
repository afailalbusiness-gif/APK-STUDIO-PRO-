import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BatteryCharging,
  Check,
  CheckCircle2,
  ClipboardCopy,
  FolderGit2,
  KeyRound,
  Lock,
  Menu,
  MoreVertical,
  Pause,
  Play,
  RotateCcw,
  Settings,
  ShieldCheck,
  Sparkles,
  Volume2,
  VolumeX,
  Wifi,
  X,
} from 'lucide-react';
import { UiLang } from '../types';

export type VideoGuideTopic = 'gemini' | 'github';

interface InteractiveVideoGuideModalProps {
  open: boolean;
  initialTopic: VideoGuideTopic;
  uiLang: UiLang;
  onClose: () => void;
  labels: {
    title: string;
    subtitle: string;
    tab1: string;
    tab2: string;
    play: string;
    pause: string;
    replay: string;
    voiceOn: string;
    voiceOff: string;
    voiceSelectLbl: string;
    voiceAutoMale: string;
    stepLbl: string;
    v1Steps: string[];
    v2Steps: string[];
  };
}

const VOICE_LANG_MAP: Record<UiLang, string> = {
  ar: 'ar-SA',
  en: 'en-US',
  fr: 'fr-FR',
  es: 'es-ES',
  tr: 'tr-TR',
  id: 'id-ID',
  ur: 'ur-PK',
};

const DURATION_BY_TOPIC: Record<VideoGuideTopic, number> = {
  gemini: 42,
  github: 48,
};

const MALE_VOICE_HINTS = [
  'male',
  'maged',
  'tarik',
  'naayf',
  'hamed',
  'shakir',
  'salman',
  'guy',
  'andrew',
  'brian',
  'david',
  'daniel',
  'mark',
  'matthew',
  'alex',
  'thomas',
  'henri',
  'pablo',
  'jorge',
  'mehmet',
  'ahmet',
  'ardi',
  'asad',
  'uzair',
  'ryan',
  'christopher',
  'eric',
  'george',
  'james',
];

const NATURAL_VOICE_HINTS = ['natural', 'neural', 'online', 'google'];

const FEMALE_VOICE_HINTS = [
  'female',
  'laila',
  'mariam',
  'salma',
  'zira',
  'samantha',
  'victoria',
  'karen',
  'amelie',
  'hortense',
  'monica',
  'helena',
  'paulina',
  'yelda',
  'emel',
  'gadis',
  'uzma',
  'aria',
  'jenny',
  'sara',
];

function selectBestMaleVoice(
  voices: SpeechSynthesisVoice[],
  uiLang: UiLang
): SpeechSynthesisVoice | null {
  if (!voices || voices.length === 0) return null;
  const targetLocale = (VOICE_LANG_MAP[uiLang] || 'en-US').toLowerCase();
  const langPrefix = targetLocale.split('-')[0];
  const langMatches = voices.filter((v) => v.lang.toLowerCase().startsWith(langPrefix));
  const candidates = langMatches.length > 0 ? langMatches : voices;

  let best: SpeechSynthesisVoice = candidates[0];
  let bestScore = -999;

  for (const voice of candidates) {
    const name = `${voice.name} ${voice.voiceURI}`.toLowerCase();
    const vLang = voice.lang.toLowerCase();
    let score = 0;
    if (vLang === targetLocale) score += 12;
    else if (vLang.startsWith(langPrefix)) score += 6;

    if (MALE_VOICE_HINTS.some((hint) => name.includes(hint))) score += 45;
    if (NATURAL_VOICE_HINTS.some((hint) => name.includes(hint))) score += 15;
    if (FEMALE_VOICE_HINTS.some((hint) => name.includes(hint))) score -= 100;
    if (!voice.localService) score += 6;

    if (score > bestScore) {
      bestScore = score;
      best = voice;
    }
  }

  return best;
}

function formatTime(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const mm = String(Math.floor(s / 60)).padStart(2, '0');
  const ss = String(s % 60).padStart(2, '0');
  return `${mm}:${ss}`;
}

export const InteractiveVideoGuideModal: React.FC<InteractiveVideoGuideModalProps> = ({
  open,
  initialTopic,
  uiLang,
  onClose,
  labels,
}) => {
  const [topic, setTopic] = useState<VideoGuideTopic>(initialTopic);
  const [playing, setPlaying] = useState<boolean>(false);
  const [voiceEnabled, setVoiceEnabled] = useState<boolean>(true);
  const [currentTime, setCurrentTime] = useState<number>(0);
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([]);
  const [selectedVoiceUri, setSelectedVoiceUri] = useState<string>('auto');
  const lastSpokenKeyRef = useRef<string>('');

  const duration = DURATION_BY_TOPIC[topic];
  const steps = useMemo(
    () => (topic === 'gemini' ? labels.v1Steps : labels.v2Steps),
    [topic, labels.v1Steps, labels.v2Steps]
  );
  const stepDuration = duration / Math.max(1, steps.length);
  const activeStepIdx = Math.min(
    steps.length - 1,
    Math.max(0, Math.floor(currentTime / stepDuration))
  );
  const stepProgress = Math.min(
    1,
    Math.max(0, (currentTime - activeStepIdx * stepDuration) / stepDuration)
  );
  const isPageLoading = stepProgress < 0.16;
  const isTapFlash = stepProgress > 0.36 && stepProgress < 0.86;

  // Load SpeechSynthesis voices asynchronously when available
  useEffect(() => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    const syncVoices = () => {
      try {
        const list = window.speechSynthesis.getVoices();
        if (list && list.length > 0) setVoices(list);
      } catch {
        // ignore unsupported browser TTS
      }
    };
    syncVoices();
    const synth = window.speechSynthesis;
    if (typeof synth.addEventListener === 'function') {
      synth.addEventListener('voiceschanged', syncVoices);
      return () => synth.removeEventListener('voiceschanged', syncVoices);
    }
    return undefined;
  }, []);

  const stopSpeech = useCallback(() => {
    try {
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
    } catch {
      // ignore speech synthesis errors
    }
  }, []);

  const speakStep = useCallback(
    (text: string) => {
      if (!voiceEnabled || !text) return;
      try {
        if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
        window.speechSynthesis.cancel();
        const utter = new SpeechSynthesisUtterance(text);
        utter.lang = VOICE_LANG_MAP[uiLang] || 'en-US';
        utter.pitch = 0.78;
        utter.rate = 0.94;
        const available = voices.length > 0 ? voices : window.speechSynthesis.getVoices();
        const manualChoice =
          selectedVoiceUri !== 'auto'
            ? available.find((v, idx) => `${v.voiceURI}::${v.lang}::${idx}` === selectedVoiceUri || v.voiceURI === selectedVoiceUri) || null
            : null;
        const chosen = manualChoice || selectBestMaleVoice(available, uiLang);
        if (chosen) utter.voice = chosen;
        window.speechSynthesis.speak(utter);
      } catch {
        // ignore unsupported browser TTS
      }
    },
    [uiLang, voiceEnabled, voices, selectedVoiceUri]
  );

  // Sync initialTopic and reset playback when opened
  useEffect(() => {
    if (open) {
      setTopic(initialTopic);
      setCurrentTime(0);
      setPlaying(true);
      lastSpokenKeyRef.current = '';
    } else {
      setPlaying(false);
      stopSpeech();
      lastSpokenKeyRef.current = '';
    }
  }, [open, initialTopic, stopSpeech]);

  // Cancel TTS on unmount
  useEffect(() => {
    return () => {
      stopSpeech();
    };
  }, [stopSpeech]);

  // Playback timer
  useEffect(() => {
    if (!open || !playing) return;
    const timer = window.setInterval(() => {
      setCurrentTime((prev) => {
        const next = prev + 0.1;
        if (next >= duration) {
          setPlaying(false);
          return duration;
        }
        return next;
      });
    }, 100);
    return () => window.clearInterval(timer);
  }, [open, playing, duration]);

  // Trigger natural male AI Voiceover whenever active step changes while playing
  useEffect(() => {
    if (!open || !playing || !voiceEnabled) return;
    const key = `${topic}:${activeStepIdx}:${uiLang}`;
    if (lastSpokenKeyRef.current === key) return;
    lastSpokenKeyRef.current = key;
    const caption = steps[activeStepIdx] || '';
    speakStep(caption);
  }, [open, playing, voiceEnabled, topic, activeStepIdx, uiLang, steps, speakStep]);

  if (!open) return null;

  const handleTogglePlay = () => {
    if (playing) {
      setPlaying(false);
      stopSpeech();
    } else {
      if (currentTime >= duration - 0.15) {
        setCurrentTime(0);
      }
      lastSpokenKeyRef.current = '';
      setPlaying(true);
    }
  };

  const handleReplay = () => {
    stopSpeech();
    lastSpokenKeyRef.current = '';
    setCurrentTime(0);
    setPlaying(true);
  };

  const handleSelectTopic = (nextTopic: VideoGuideTopic) => {
    stopSpeech();
    lastSpokenKeyRef.current = '';
    setTopic(nextTopic);
    setCurrentTime(0);
    setPlaying(true);
  };

  const handleSeek = (nextSec: number) => {
    const clamped = Math.max(0, Math.min(duration, nextSec));
    setCurrentTime(clamped);
    lastSpokenKeyRef.current = '';
    if (!playing) {
      stopSpeech();
    }
  };

  const handleJumpStep = (idx: number) => {
    stopSpeech();
    lastSpokenKeyRef.current = '';
    setCurrentTime(idx * stepDuration + 0.05);
    setPlaying(true);
  };

  const handleToggleVoice = () => {
    setVoiceEnabled((prev) => {
      const next = !prev;
      if (!next) {
        stopSpeech();
      } else if (playing) {
        lastSpokenKeyRef.current = '';
      }
      return next;
    });
  };

  // Cursor coordinates (% inside simulated mobile viewport) per tutorial & step
  const cursorPos = (() => {
    if (topic === 'gemini') {
      switch (activeStepIdx) {
        case 0:
          return { x: '52%', y: '62%' };
        case 1:
          return { x: '68%', y: '78%' };
        case 2:
          return { x: '36%', y: '44%' };
        case 3:
          return { x: '72%', y: '34%' };
        case 4:
          return { x: '64%', y: '70%' };
        case 5:
          return { x: '80%', y: '56%' };
        default:
          return { x: '76%', y: '38%' };
      }
    }
    switch (activeStepIdx) {
      case 0:
        return { x: '78%', y: '22%' };
      case 1:
        return { x: '54%', y: '80%' };
      case 2:
        return { x: '26%', y: '75%' };
      case 3:
        return { x: '34%', y: '82%' };
      case 4:
        return { x: '46%', y: '58%' };
      case 5:
        return { x: '60%', y: '54%' };
      case 6:
        return { x: '68%', y: '80%' };
      default:
        return { x: '32%', y: '79%' };
    }
  })();

  const progressPct = Math.min(100, Math.max(0, (currentTime / duration) * 100));

  const browserUrl = (() => {
    if (topic === 'gemini') {
      switch (activeStepIdx) {
        case 0:
          return 'https://accounts.google.com/signin/aistudio';
        case 1:
          return 'https://aistudio.google.com/app/terms';
        case 2:
          return 'https://aistudio.google.com/prompts/new_chat';
        case 3:
        case 4:
        case 5:
          return 'https://aistudio.google.com/apikey';
        default:
          return 'https://apk-studio-pro.app/studio#ai';
      }
    }
    switch (activeStepIdx) {
      case 0:
        return 'https://github.com';
      case 1:
        return 'https://github.com/signup';
      case 2:
        return 'https://github.com/dashboard';
      case 3:
        return 'https://github.com/settings/profile';
      case 4:
        return 'https://github.com/settings/apps';
      case 5:
        return 'https://github.com/settings/tokens';
      case 6:
        return 'https://github.com/settings/tokens/new';
      default:
        return 'https://apk-studio-pro.app/studio#cloud';
    }
  })();

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-2.5 sm:p-4 bg-slate-950/85 backdrop-blur-md">
      <div className="w-full max-w-2xl rounded-3xl border border-slate-200/80 dark:border-slate-700/80 bg-white dark:bg-slate-900 shadow-2xl overflow-hidden flex flex-col max-h-[95vh]">
        {/* Header (clean natural wrapping, zero ellipsis truncation) */}
        <div className="px-4 sm:px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-start justify-between gap-3 bg-gradient-to-r from-indigo-500/10 via-violet-500/5 to-emerald-500/10">
          <div className="flex items-start gap-2.5 min-w-0 flex-1">
            <span className="w-9 h-9 rounded-xl bg-indigo-600 text-white flex items-center justify-center shrink-0 shadow-md shadow-indigo-600/30 mt-0.5">
              <Play className="w-4 h-4 fill-current" />
            </span>
            <div className="min-w-0 flex-1">
              <h2 className="text-sm sm:text-base font-extrabold text-slate-900 dark:text-white whitespace-normal break-words leading-snug">
                {labels.title}
              </h2>
              <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5 whitespace-normal break-words leading-snug">
                {labels.subtitle}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              stopSpeech();
              onClose();
            }}
            aria-label="Close"
            className="w-8 h-8 rounded-xl border border-slate-200 dark:border-slate-700 bg-white/80 dark:bg-slate-800 text-slate-500 dark:text-slate-300 hover:text-rose-500 flex items-center justify-center cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Tutorial Selector Tabs (wrap cleanly without truncation) */}
        <div className="px-4 pt-3 pb-2 border-b border-slate-200/70 dark:border-slate-800/70 bg-slate-50/70 dark:bg-slate-950/60 grid grid-cols-1 sm:grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => handleSelectTopic('gemini')}
            className={`px-3 py-2 rounded-xl border text-xs font-extrabold flex items-center gap-2 transition-all cursor-pointer text-start ${
              topic === 'gemini'
                ? 'border-indigo-600 bg-indigo-600 text-white shadow-md shadow-indigo-600/20'
                : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:border-indigo-500'
            }`}
          >
            <Sparkles className="w-4 h-4 shrink-0" />
            <span className="whitespace-normal break-words leading-snug">{labels.tab1}</span>
          </button>
          <button
            type="button"
            onClick={() => handleSelectTopic('github')}
            className={`px-3 py-2 rounded-xl border text-xs font-extrabold flex items-center gap-2 transition-all cursor-pointer text-start ${
              topic === 'github'
                ? 'border-emerald-600 bg-emerald-600 text-white shadow-md shadow-emerald-600/20'
                : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:border-emerald-500'
            }`}
          >
            <FolderGit2 className="w-4 h-4 shrink-0" />
            <span className="whitespace-normal break-words leading-snug">{labels.tab2}</span>
          </button>
        </div>

        {/* Scrollable Mobile Phone Browser Recording + Controls */}
        <div className="p-3 sm:p-4 overflow-y-auto space-y-3">
          {/* Realistic Mobile Phone Frame */}
          <div
            dir="ltr"
            className="mx-auto w-full max-w-[390px] rounded-[28px] border-[4px] border-slate-800 bg-slate-950 text-slate-100 overflow-hidden shadow-[0_20px_50px_rgba(2,6,23,0.6)] select-none"
          >
            {/* Mobile Status Bar */}
            <div className="h-6 px-4 bg-[#0b0f19] flex items-center justify-between text-[10px] font-semibold text-slate-200">
              <span className="tabular-nums font-bold">09:41</span>
              <div className="w-16 h-3.5 rounded-full bg-black border border-slate-800/90 flex items-center justify-end px-1.5">
                <span className="w-1.5 h-1.5 rounded-full bg-indigo-900" />
              </div>
              <div className="flex items-center gap-1.5">
                <span className="text-[9px] font-bold">5G</span>
                <Wifi className="w-3 h-3 text-slate-200" />
                <BatteryCharging className="w-3.5 h-3.5 text-emerald-400" />
              </div>
            </div>

            {/* Mobile Chrome Browser Address Bar */}
            <div className="relative px-2.5 py-2 bg-[#161b26] border-b border-slate-800 flex items-center gap-2">
              <div className="flex-1 min-w-0 h-7 rounded-full bg-[#0b0f19] border border-slate-700/80 px-2.5 flex items-center gap-1.5">
                <Lock className="w-3 h-3 text-emerald-400 shrink-0" />
                <span className="text-[10.5px] font-mono text-slate-200 break-all">{browserUrl}</span>
              </div>
              <div className="w-5 h-5 rounded border border-slate-500 text-[9px] font-bold flex items-center justify-center text-slate-200 shrink-0">
                2
              </div>
              <MoreVertical className="w-3.5 h-3.5 text-slate-400 shrink-0" />

              {/* Browser Loading Bar */}
              <div className="absolute bottom-0 inset-x-0 h-[2px] bg-transparent overflow-hidden">
                <div
                  className={`h-full bg-blue-500 transition-all duration-300 ${
                    isPageLoading ? 'w-4/5 opacity-100' : 'w-full opacity-0'
                  }`}
                />
              </div>
            </div>

            {/* Mobile Web Page Viewport */}
            <div className="relative min-h-[360px] overflow-hidden bg-[#0e1117]">
              {/* ================= VIDEO 1: GOOGLE AI STUDIO (7 STEPS) ================= */}
              {topic === 'gemini' && activeStepIdx === 0 && (
                <div className="h-full bg-[#f0f4f9] text-slate-900 p-4 flex flex-col justify-center">
                  <div className="rounded-2xl bg-white border border-slate-200 shadow-sm p-4 space-y-3">
                    <div className="flex items-center gap-2">
                      <span className="w-6 h-6 rounded-full bg-gradient-to-tr from-blue-600 via-rose-500 to-amber-400 text-white text-xs font-black flex items-center justify-center">
                        G
                      </span>
                      <span className="text-xs font-semibold text-slate-600">Sign in with Google</span>
                    </div>
                    <div>
                      <div className="text-sm font-bold text-slate-900">Choose an account</div>
                      <div className="text-[10.5px] text-slate-500">
                        to continue to <span className="font-semibold text-blue-600">Google AI Studio</span>
                      </div>
                    </div>
                    <div
                      className={`p-2.5 rounded-xl border flex items-center gap-2.5 transition-all ${
                        isTapFlash
                          ? 'border-blue-600 bg-blue-50 ring-2 ring-blue-500/30 scale-[0.99]'
                          : 'border-slate-200 bg-slate-50'
                      }`}
                    >
                      <span className="w-7 h-7 rounded-full bg-indigo-600 text-white text-xs font-bold flex items-center justify-center shrink-0">
                        A
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="text-xs font-bold text-slate-900">App Creator</div>
                        <div className="text-[10px] text-slate-500">creator@gmail.com</div>
                      </div>
                    </div>
                    <div className="text-[9.5px] text-slate-400">Use another account</div>
                  </div>
                </div>
              )}

              {topic === 'gemini' && activeStepIdx === 1 && (
                <div className="h-full bg-[#131314] p-3.5 flex flex-col justify-center">
                  <div className="rounded-2xl bg-[#1e1f20] border border-slate-700/80 p-4 space-y-3 shadow-xl">
                    <div className="flex items-center gap-2">
                      <Sparkles className="w-4 h-4 text-blue-400" />
                      <span className="text-xs font-bold text-white">Welcome to Google AI Studio</span>
                    </div>
                    <div className="space-y-2 text-[10px] text-slate-300">
                      <label className="flex items-start gap-2 p-2 rounded-lg bg-[#131314] border border-slate-800">
                        <span className="w-3.5 h-3.5 rounded bg-blue-500 text-white flex items-center justify-center shrink-0 mt-0.5">
                          <Check className="w-2.5 h-2.5" />
                        </span>
                        <span>I agree to the Google APIs Terms of Service & Privacy Policy.</span>
                      </label>
                      <label className="flex items-start gap-2 p-2 rounded-lg bg-[#131314] border border-slate-800">
                        <span className="w-3.5 h-3.5 rounded bg-blue-500 text-white flex items-center justify-center shrink-0 mt-0.5">
                          <Check className="w-2.5 h-2.5" />
                        </span>
                        <span>Generative AI Additional Terms accepted.</span>
                      </label>
                    </div>
                    <div className="flex justify-end pt-1">
                      <div
                        className={`px-4 py-1.5 rounded-full text-[11px] font-bold transition-all ${
                          isTapFlash
                            ? 'bg-blue-400 text-slate-950 scale-95 ring-4 ring-blue-400/40'
                            : 'bg-[#8ab4f8] text-slate-950'
                        }`}
                      >
                        I accept / Continue
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {topic === 'gemini' && activeStepIdx === 2 && (
                <div className="h-full bg-[#131314] flex flex-col">
                  {/* AI Studio Top Header */}
                  <div className="h-10 px-3 border-b border-slate-800 flex items-center justify-between bg-[#1e1f20]">
                    <div className="flex items-center gap-2">
                      <Menu className="w-4 h-4 text-slate-300" />
                      <span className="text-xs font-semibold text-white">Google AI Studio</span>
                    </div>
                    <span className="w-6 h-6 rounded-full bg-indigo-600 text-[10px] font-bold flex items-center justify-center">
                      A
                    </span>
                  </div>
                  {/* Opened Left Navigation Drawer */}
                  <div className="flex-1 grid grid-cols-[185px_1fr]">
                    <div className="bg-[#1e1f20] border-r border-slate-800 p-2.5 space-y-1.5">
                      <div className="px-2.5 py-1.5 rounded-lg text-[10.5px] text-slate-300">
                        + Create new prompt
                      </div>
                      <div className="px-2.5 py-1.5 rounded-lg text-[10.5px] text-slate-400">
                        My library
                      </div>
                      <div
                        className={`px-2.5 py-2 rounded-full text-[11px] font-bold flex items-center gap-2 transition-all ${
                          isTapFlash
                            ? 'bg-blue-500 text-white ring-4 ring-blue-400/40 scale-95'
                            : 'bg-[#004a77] text-[#c2e7ff]'
                        }`}
                      >
                        <KeyRound className="w-3.5 h-3.5 shrink-0" />
                        <span>Get API key</span>
                      </div>
                      <div className="px-2.5 py-1.5 rounded-lg text-[10.5px] text-slate-500">
                        API documentation
                      </div>
                    </div>
                    <div className="p-3 bg-[#131314]/90 flex flex-col justify-center items-center text-center opacity-50">
                      <Sparkles className="w-6 h-6 text-blue-400 mb-1" />
                      <div className="text-[10px] text-slate-400">Gemini 2.5 Studio</div>
                    </div>
                  </div>
                </div>
              )}

              {topic === 'gemini' && activeStepIdx === 3 && (
                <div className="h-full bg-[#131314] p-3.5 flex flex-col space-y-3">
                  <div className="flex items-center justify-between border-b border-slate-800 pb-2">
                    <div className="flex items-center gap-2">
                      <Menu className="w-4 h-4 text-slate-400" />
                      <span className="text-xs font-bold text-white">API keys</span>
                    </div>
                    <span className="text-[10px] px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-300 font-semibold">
                      Free tier ready
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2 pt-1">
                    <div className="text-[10.5px] text-slate-400 leading-snug">
                      Use this key in APK Studio Pro AI Co-Pilot.
                    </div>
                    <div
                      className={`px-3 py-2 rounded-full text-[11px] font-bold flex items-center gap-1.5 transition-all ${
                        isTapFlash
                          ? 'bg-blue-400 text-slate-950 scale-95 ring-4 ring-blue-400/40'
                          : 'bg-[#8ab4f8] text-slate-950 shadow-lg'
                      }`}
                    >
                      <KeyRound className="w-3 h-3" />
                      <span>Create API key</span>
                    </div>
                  </div>
                  <div className="rounded-xl border border-slate-800 bg-[#1e1f20] p-3 text-[10px] text-slate-400 space-y-1.5">
                    <div className="flex justify-between font-semibold text-slate-300 border-b border-slate-800 pb-1">
                      <span>Project</span>
                      <span>Plan</span>
                    </div>
                    <div className="text-center py-4 text-slate-500">No API keys created yet</div>
                  </div>
                </div>
              )}

              {topic === 'gemini' && activeStepIdx === 4 && (
                <div className="h-full bg-[#131314] p-4 flex items-center justify-center">
                  <div className="w-full rounded-2xl bg-[#1e1f20] border border-slate-700 p-4 space-y-3 shadow-2xl">
                    <div className="text-xs font-bold text-white">Create API key</div>
                    <div className="space-y-1">
                      <div className="text-[10px] text-slate-400">Select Google Cloud project</div>
                      <div className="p-2 rounded-lg bg-[#131314] border border-slate-700 text-[10.5px] text-slate-200 flex items-center justify-between">
                        <span>Generative Language Client</span>
                        <span className="text-[9px] text-emerald-400">New</span>
                      </div>
                    </div>
                    <div
                      className={`w-full py-2.5 px-3 rounded-full text-center text-[11px] font-bold transition-all ${
                        isTapFlash
                          ? 'bg-blue-400 text-slate-950 scale-95 ring-4 ring-blue-400/40'
                          : 'bg-[#8ab4f8] text-slate-950'
                      }`}
                    >
                      Create API key in new project
                    </div>
                  </div>
                </div>
              )}

              {topic === 'gemini' && activeStepIdx === 5 && (
                <div className="h-full bg-[#131314] p-4 flex items-center justify-center">
                  <div className="w-full rounded-2xl bg-[#1e1f20] border border-emerald-500/40 p-4 space-y-3 shadow-2xl">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-white">API key generated</span>
                      <span className="px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 text-[10px] font-bold">
                        Free tier
                      </span>
                    </div>
                    <div className="p-2.5 rounded-xl bg-[#131314] border border-slate-700 flex items-center justify-between gap-2">
                      <code className="text-[11px] font-mono text-amber-300 break-all">
                        AIzaSyD9xK4mN8pQ2rT7vW3fDIQ
                      </code>
                      <div
                        className={`px-2.5 py-1.5 rounded-lg text-[10px] font-bold flex items-center gap-1 shrink-0 transition-all ${
                          isTapFlash
                            ? 'bg-emerald-500 text-white scale-95 ring-4 ring-emerald-400/40'
                            : 'bg-blue-600 text-white'
                        }`}
                      >
                        {isTapFlash ? (
                          <>
                            <Check className="w-3 h-3" />
                            <span>Copied</span>
                          </>
                        ) : (
                          <>
                            <ClipboardCopy className="w-3 h-3" />
                            <span>Copy</span>
                          </>
                        )}
                      </div>
                    </div>
                    <div className="text-[10px] text-slate-400">
                      Keep this key private inside your browser localStorage.
                    </div>
                  </div>
                </div>
              )}

              {topic === 'gemini' && activeStepIdx === 6 && (
                <div className="h-full bg-slate-950 p-3.5 flex flex-col justify-center">
                  <div className="rounded-2xl border border-indigo-500/40 bg-slate-900 p-3.5 space-y-3 shadow-xl">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="w-7 h-7 rounded-lg bg-indigo-600 text-white flex items-center justify-center">
                          <Sparkles className="w-3.5 h-3.5" />
                        </span>
                        <span className="text-xs font-extrabold text-white">APK Studio Pro · Gemini</span>
                      </div>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold flex items-center gap-1 transition-all ${
                          isTapFlash
                            ? 'bg-emerald-500 text-white shadow-lg shadow-emerald-500/40 scale-105'
                            : 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                        }`}
                      >
                        <CheckCircle2 className="w-3 h-3" />
                        <span>Connected ✓</span>
                      </span>
                    </div>
                    <div>
                      <div className="text-[10px] text-slate-400 mb-1">Gemini API Key</div>
                      <div className="p-2 rounded-xl bg-slate-950 border border-emerald-500/60 text-[11px] font-mono text-emerald-300 break-all">
                        AIzaSyD9xK4mN8pQ2rT7vW3fDIQ
                      </div>
                    </div>
                    <div className="p-2 rounded-xl bg-indigo-500/10 border border-indigo-500/30 text-[10.5px] text-indigo-200 font-semibold">
                      AI Co-Pilot is active! Describe your app below to build live.
                    </div>
                  </div>
                </div>
              )}

              {/* ================= VIDEO 2: GITHUB SIGNUP & TOKEN (8 STEPS) ================= */}
              {topic === 'github' && activeStepIdx === 0 && (
                <div className="h-full bg-[#0d1117] p-3.5 flex flex-col justify-between">
                  <div className="flex items-center justify-between border-b border-slate-800 pb-2.5">
                    <div className="flex items-center gap-2">
                      <Menu className="w-4 h-4 text-slate-300" />
                      <span className="w-6 h-6 rounded-full bg-white text-slate-950 text-xs font-black flex items-center justify-center">
                        GH
                      </span>
                      <span className="text-xs font-bold text-white">GitHub</span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <span className="px-2 py-1 text-[10px] text-slate-300">Sign in</span>
                      <span
                        className={`px-2.5 py-1 rounded-md border text-[10.5px] font-bold transition-all ${
                          isTapFlash
                            ? 'border-emerald-400 bg-emerald-600 text-white scale-95 ring-4 ring-emerald-400/40'
                            : 'border-slate-500 bg-slate-900 text-white'
                        }`}
                      >
                        Sign up
                      </span>
                    </div>
                  </div>
                  <div className="my-auto text-center space-y-2 px-2">
                    <div className="text-sm font-extrabold text-white leading-snug">
                      Build and ship software on a single platform
                    </div>
                    <div className="text-[10.5px] text-slate-400">
                      Free GitHub Actions cloud builds for APK &amp; AAB apps.
                    </div>
                  </div>
                  <div className="h-2" />
                </div>
              )}

              {topic === 'github' && activeStepIdx === 1 && (
                <div className="h-full bg-[#040d21] p-3.5 flex flex-col justify-center">
                  <div className="rounded-xl border border-slate-700/80 bg-[#0d1117] p-3.5 space-y-2 shadow-xl">
                    <div className="text-[11px] font-mono text-emerald-400">
                      Welcome to GitHub! Let&apos;s begin...
                    </div>
                    <div className="space-y-1.5 text-[10px] font-mono">
                      <div className="p-1.5 rounded bg-slate-950 border border-slate-700 text-slate-200 flex justify-between">
                        <span>Email: dev@studio.com</span>
                        <span className="text-emerald-400">✓</span>
                      </div>
                      <div className="p-1.5 rounded bg-slate-950 border border-slate-700 text-slate-200 flex justify-between">
                        <span>Password: ••••••••••••</span>
                        <span className="text-emerald-400">✓</span>
                      </div>
                      <div className="p-1.5 rounded bg-slate-950 border border-slate-700 text-slate-200 flex justify-between">
                        <span>Username: studio-creator</span>
                        <span className="text-emerald-400">✓</span>
                      </div>
                    </div>
                    <div
                      className={`w-full py-1.5 rounded-lg text-center text-[11px] font-bold transition-all ${
                        isTapFlash
                          ? 'bg-emerald-500 text-white scale-95 ring-4 ring-emerald-400/40'
                          : 'bg-[#238636] text-white'
                      }`}
                    >
                      Create account
                    </div>
                  </div>
                </div>
              )}

              {topic === 'github' && activeStepIdx === 2 && (
                <div className="h-full bg-[#0d1117] flex flex-col">
                  <div className="h-10 px-3 border-b border-slate-800 bg-[#161b22] flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <Menu className="w-4 h-4 text-white" />
                      <span className="text-xs font-bold text-white">studio-creator</span>
                    </div>
                    <span className="w-6 h-6 rounded-full bg-emerald-600 text-[10px] font-bold flex items-center justify-center">
                      S
                    </span>
                  </div>
                  <div className="flex-1 grid grid-cols-[190px_1fr]">
                    <div className="bg-[#161b22] border-r border-slate-800 p-2.5 space-y-1 text-[10.5px]">
                      <div className="px-2 py-1 text-slate-300">Home</div>
                      <div className="px-2 py-1 text-slate-400">Repositories</div>
                      <div className="px-2 py-1 text-slate-400">Actions</div>
                      <div className="border-t border-slate-800 my-1.5" />
                      <div
                        className={`px-2.5 py-2 rounded-lg font-bold flex items-center gap-2 transition-all ${
                          isTapFlash
                            ? 'bg-indigo-600 text-white ring-4 ring-indigo-400/40 scale-95'
                            : 'bg-slate-800 text-white'
                        }`}
                      >
                        <Settings className="w-3.5 h-3.5 shrink-0" />
                        <span>Settings</span>
                      </div>
                    </div>
                    <div className="p-3 opacity-40 text-[10px] text-slate-400">Dashboard feed...</div>
                  </div>
                </div>
              )}

              {topic === 'github' && activeStepIdx === 3 && (
                <div className="h-full bg-[#0d1117] p-3.5 flex flex-col justify-between">
                  <div className="text-xs font-bold text-slate-300 border-b border-slate-800 pb-2">
                    Settings → Scroll to bottom
                  </div>
                  <div className="space-y-1.5 text-[10.5px]">
                    <div className="px-3 py-1.5 rounded-lg text-slate-400 bg-[#161b22]">
                      Billing &amp; plans
                    </div>
                    <div className="px-3 py-1.5 rounded-lg text-slate-400 bg-[#161b22]">
                      SSH and GPG keys
                    </div>
                    <div className="px-3 py-1.5 rounded-lg text-slate-400 bg-[#161b22]">
                      Repositories &amp; Packages
                    </div>
                    <div className="border-t border-slate-800 my-1" />
                    <div
                      className={`px-3 py-2 rounded-lg font-bold flex items-center gap-2 transition-all ${
                        isTapFlash
                          ? 'bg-indigo-600 text-white scale-95 ring-4 ring-indigo-400/40'
                          : 'bg-indigo-500/20 border border-indigo-500/40 text-indigo-200'
                      }`}
                    >
                      <span>&lt;/&gt;</span>
                      <span>Developer settings</span>
                    </div>
                  </div>
                </div>
              )}

              {topic === 'github' && activeStepIdx === 4 && (
                <div className="h-full bg-[#0d1117] p-3.5 flex flex-col space-y-2.5">
                  <div className="text-xs font-bold text-white border-b border-slate-800 pb-2">
                    Developer settings
                  </div>
                  <div className="rounded-xl border border-slate-800 bg-[#161b22] p-2 space-y-1 text-[10.5px]">
                    <div className="px-2.5 py-1.5 text-slate-400">GitHub Apps</div>
                    <div className="px-2.5 py-1.5 text-slate-400">OAuth Apps</div>
                    <div className="px-2.5 py-1.5 font-bold text-white bg-slate-800/70 rounded-lg">
                      Personal access tokens ▾
                    </div>
                    <div className="pl-4 space-y-1 pt-1">
                      <div className="px-2.5 py-1 text-slate-400">Fine-grained tokens</div>
                      <div
                        className={`px-2.5 py-1.5 rounded-lg font-bold transition-all ${
                          isTapFlash
                            ? 'bg-indigo-600 text-white scale-95 ring-4 ring-indigo-400/40'
                            : 'bg-indigo-500/25 text-indigo-200 border border-indigo-500/40'
                        }`}
                      >
                        Tokens (classic)
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {topic === 'github' && activeStepIdx === 5 && (
                <div className="h-full bg-[#0d1117] p-3.5 flex flex-col space-y-3">
                  <div className="flex items-center justify-between border-b border-slate-800 pb-2">
                    <span className="text-[11px] font-bold text-white">
                      Personal access tokens (classic)
                    </span>
                    <span className="px-2.5 py-1 rounded-md border border-slate-600 bg-[#21262d] text-[10px] font-bold text-white">
                      Generate new token ▾
                    </span>
                  </div>
                  <div className="ml-auto w-[230px] rounded-xl border border-slate-700 bg-[#161b22] p-1.5 shadow-2xl space-y-1">
                    <div className="p-2 rounded-lg text-[10px] text-slate-400">
                      Generate new token (Beta)
                    </div>
                    <div
                      className={`p-2.5 rounded-lg transition-all ${
                        isTapFlash
                          ? 'bg-emerald-600 text-white scale-95 ring-4 ring-emerald-400/40'
                          : 'bg-indigo-600 text-white'
                      }`}
                    >
                      <div className="text-[11px] font-extrabold">Generate new token (classic)</div>
                      <div className="text-[9.5px] opacity-85">For general use with repo + workflow</div>
                    </div>
                  </div>
                </div>
              )}

              {topic === 'github' && activeStepIdx === 6 && (
                <div className="h-full bg-[#0d1117] p-3 flex flex-col justify-between">
                  <div className="text-[11px] font-bold text-white border-b border-slate-800 pb-1.5">
                    Select scopes &amp; Generate
                  </div>
                  <div className="space-y-1.5">
                    <div className="flex items-center gap-2 p-2 rounded-lg bg-emerald-500/15 border border-emerald-500/40">
                      <span className="w-4 h-4 rounded bg-emerald-500 text-white flex items-center justify-center shrink-0">
                        <Check className="w-3 h-3" />
                      </span>
                      <span className="text-[11px] font-mono font-extrabold text-emerald-300">repo</span>
                      <span className="text-[9.5px] text-slate-300 break-words">Full control of repositories</span>
                    </div>
                    <div className="flex items-center gap-2 p-2 rounded-lg bg-emerald-500/15 border border-emerald-500/40">
                      <span className="w-4 h-4 rounded bg-emerald-500 text-white flex items-center justify-center shrink-0">
                        <Check className="w-3 h-3" />
                      </span>
                      <span className="text-[11px] font-mono font-extrabold text-emerald-300">workflow</span>
                      <span className="text-[9.5px] text-slate-300 break-words">Update GitHub Action workflows</span>
                    </div>
                  </div>
                  <div className="p-2 rounded-lg bg-[#161b22] border border-slate-700 flex items-center justify-between gap-2">
                    <code className="text-[10px] font-mono text-emerald-300 break-all">
                      ghp_8xK2mL9pQ4rT7vW3zN7qWz
                    </code>
                    <div
                      className={`px-2.5 py-1 rounded-md text-[10px] font-extrabold shrink-0 transition-all ${
                        isTapFlash
                          ? 'bg-emerald-500 text-white scale-95 ring-4 ring-emerald-400/40'
                          : 'bg-[#238636] text-white'
                      }`}
                    >
                      {isTapFlash ? 'Copied ✓' : 'Generate & Copy'}
                    </div>
                  </div>
                </div>
              )}

              {topic === 'github' && activeStepIdx === 7 && (
                <div className="h-full bg-slate-950 p-3.5 flex flex-col justify-center">
                  <div className="rounded-2xl border border-indigo-500/40 bg-slate-900 p-3.5 space-y-2.5 shadow-xl">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-extrabold text-indigo-300">
                        APK Studio Pro · Section 5
                      </span>
                      {isTapFlash && (
                        <span className="px-2 py-0.5 rounded-full bg-emerald-500 text-white text-[10px] font-extrabold flex items-center gap-1">
                          <ShieldCheck className="w-3 h-3" />
                          <span>Verified ✓</span>
                        </span>
                      )}
                    </div>
                    <div className="grid grid-cols-2 gap-2 text-[10px] font-mono">
                      <div className="p-1.5 rounded-lg bg-slate-950 border border-slate-700 text-slate-200 break-all">
                        studio-creator
                      </div>
                      <div className="p-1.5 rounded-lg bg-slate-950 border border-slate-700 text-slate-200 break-all">
                        apk-builder
                      </div>
                    </div>
                    <div className="p-1.5 rounded-lg bg-slate-950 border border-emerald-500/50 text-[10px] font-mono text-emerald-300 break-all">
                      ghp_8xK2mL9pQ4rT7vW3zN7qWz
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <div
                        className={`py-2 px-2 rounded-xl text-center text-[10.5px] font-extrabold transition-all ${
                          isTapFlash
                            ? 'bg-emerald-600 text-white scale-95 ring-4 ring-emerald-400/40'
                            : 'bg-indigo-500/25 border border-indigo-400 text-indigo-200'
                        }`}
                      >
                        Test GitHub Token
                      </div>
                      <div className="py-2 px-2 rounded-xl bg-indigo-600 text-white text-center text-[10.5px] font-bold">
                        Build APK / AAB
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* Animated Pointer Cursor & Tap Ripple */}
              <div
                style={{ left: cursorPos.x, top: cursorPos.y }}
                className="pointer-events-none absolute -translate-x-1 -translate-y-1 transition-all duration-700 ease-out z-20"
              >
                {isTapFlash && (
                  <span className="absolute -inset-2.5 rounded-full border-2 border-amber-400 animate-ping" />
                )}
                <svg
                  width="22"
                  height="22"
                  viewBox="0 0 24 24"
                  fill="none"
                  className="drop-shadow-[0_2px_6px_rgba(0,0,0,0.85)]"
                >
                  <path
                    d="M4 2L20 11.5L12.2 13.6L9.5 21L4 2Z"
                    fill="#ffffff"
                    stroke="#0f172a"
                    strokeWidth="2"
                    strokeLinejoin="round"
                  />
                </svg>
              </div>
            </div>

            {/* Bottom Phone Gesture Pill */}
            <div className="h-5 bg-[#0b0f19] border-t border-slate-800/80 flex items-center justify-center">
              <span className="w-24 h-1 rounded-full bg-slate-600" />
            </div>
          </div>

          {/* Synchronized Subtitle / Caption Bar (clean wrapping, zero truncation) */}
          <div className="px-3.5 py-2.5 rounded-xl border border-indigo-500/30 bg-indigo-500/10 text-xs sm:text-sm font-bold text-slate-900 dark:text-slate-100 leading-snug text-center min-h-[52px] flex items-center justify-center">
            <span className="whitespace-normal break-words leading-snug">
              {steps[activeStepIdx] || ''}
            </span>
          </div>

          {/* Video Timeline Scrubber & Step Dots */}
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-3 space-y-2.5">
            <div dir="ltr" className="flex items-center gap-3">
              <span className="text-[11px] font-mono font-bold tabular-nums text-slate-600 dark:text-slate-300 w-10 text-start">
                {formatTime(currentTime)}
              </span>

              <div className="relative flex-1 flex items-center">
                <input
                  type="range"
                  min={0}
                  max={duration}
                  step={0.1}
                  value={currentTime}
                  onChange={(e) => handleSeek(parseFloat(e.target.value))}
                  aria-label="Video timeline"
                  className="w-full accent-indigo-600 cursor-pointer h-2"
                />
              </div>

              <span className="text-[11px] font-mono font-bold tabular-nums text-slate-500 dark:text-slate-400 w-10 text-end">
                {formatTime(duration)}
              </span>
            </div>

            {/* Step Jump Pills */}
            <div className="flex items-center justify-center gap-1.5 flex-wrap">
              {steps.map((_, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() => handleJumpStep(idx)}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition-colors cursor-pointer whitespace-normal ${
                    idx === activeStepIdx
                      ? 'bg-indigo-600 text-white'
                      : idx < activeStepIdx
                        ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30'
                        : 'bg-white dark:bg-slate-900 text-slate-500 dark:text-slate-400 border border-slate-200 dark:border-slate-800'
                  }`}
                >
                  {labels.stepLbl} {idx + 1}
                </button>
              ))}
            </div>

            {/* Player Control Buttons */}
            <div className="flex items-center justify-between gap-2 flex-wrap pt-1 border-t border-slate-200/80 dark:border-slate-800">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleTogglePlay}
                  className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-extrabold inline-flex items-center gap-1.5 shadow-md shadow-indigo-600/20 cursor-pointer"
                >
                  {playing ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5 fill-current" />}
                  <span>{playing ? labels.pause : labels.play}</span>
                </button>
                <button
                  type="button"
                  onClick={handleReplay}
                  className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 text-xs font-bold inline-flex items-center gap-1.5 hover:border-indigo-500 cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>{labels.replay}</span>
                </button>
              </div>

              <div className="flex items-center gap-2 flex-wrap">
                <button
                  type="button"
                  onClick={handleToggleVoice}
                  className={`px-3 py-2 rounded-xl border text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
                    voiceEnabled
                      ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                      : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-500 dark:text-slate-400'
                  }`}
                >
                  {voiceEnabled ? <Volume2 className="w-3.5 h-3.5 shrink-0" /> : <VolumeX className="w-3.5 h-3.5 shrink-0" />}
                  <span className="whitespace-normal break-words">{voiceEnabled ? labels.voiceOn : labels.voiceOff}</span>
                </button>

                {voices.length > 0 && (
                  <select
                    value={selectedVoiceUri}
                    aria-label={labels.voiceSelectLbl}
                    onChange={(e) => {
                      setSelectedVoiceUri(e.target.value);
                      lastSpokenKeyRef.current = '';
                    }}
                    className="max-w-[190px] px-2.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-[11px] font-bold text-slate-700 dark:text-slate-200 outline-none focus:border-indigo-500 cursor-pointer"
                  >
                    <option value="auto">{labels.voiceAutoMale}</option>
                    {voices.map((v, idx) => {
                      const voiceKey = `${v.voiceURI}::${v.lang}::${idx}`;
                      return (
                        <option key={voiceKey} value={voiceKey}>
                          {v.name} ({v.lang})
                        </option>
                      );
                    })}
                  </select>
                )}
              </div>
            </div>

            {/* Progress summary bar */}
            <div className="h-1 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
              <div
                style={{ width: `${progressPct}%` }}
                className="h-full bg-gradient-to-r from-indigo-500 to-emerald-500 transition-all duration-100"
              />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
