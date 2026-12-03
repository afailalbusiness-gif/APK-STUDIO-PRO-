/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import JSZip from 'jszip';
import {
  Archive,
  Bell,
  CheckCircle2,
  ChevronDown,
  Code2,
  Compass,
  Copy,
  Cpu,
  CreditCard,
  Download,
  FileArchive,
  FileCode2,
  FolderGit2,
  Globe,
  Headphones,
  KeyRound,
  Layers,
  Moon,
  MoreVertical,
  Package,
  Pencil,
  PlayCircle,
  QrCode,
  Radio,
  RotateCcw,
  Save,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Sun,
  Timer,
  Upload,
  Wand2,
  XCircle,
  Zap,
} from 'lucide-react';
import {
  ActiveCloudBuildState,
  ActiveTab,
  BuilderMode,
  BuildFormat,
  CloudBuildHistoryEntry,
  CloudProvider,
  ConsoleLogEntry,
  DetailedAppError,
  GithubConfig,
  GithubReleaseItem,
  GitlabConfig,
  GradStyle,
  IconSymbol,
  Orientation,
  SavedKeystoreItem,
  SavedVaultProject,
  SourceLang,
  SplashAnimation,
  SplashDuration,
  StudioProjectState,
  TemplateKey,
  UiLang,
  ZipAssetEntry,
} from './types';
import { I18N } from './i18n';
import {
  compileToHtml,
  DEFAULT_SNIPPETS,
  isFlutterOrDart,
  TEMPLATES,
  u8ToBase64,
} from './templates';
import {
  buildIconSvg,
  compressIconTo512Png,
  ICON_SYMBOLS,
  PRESET_COLORS,
} from './utils/iconEngine';
import { detectViteZipProject, exportGradleProjectZip, validatePackageId } from './utils/androidProject';
import {
  fetchLatestReleaseAsset,
  fetchLatestWorkflowRun,
  fetchWorkflowRunErrorSummary,
  listGithubReleases,
  listGithubWorkflowRuns,
  pushAtomicBuildCommit,
  verifyGithubConnection,
} from './utils/githubBuilder';
import {
  fetchLatestGitlabPipeline,
  pushGitlabBuildCommit,
  verifyGitlabConnection,
} from './utils/gitlabBuilder';
import { bumpPatchVersion, compileNoCodeToHtml, createDefaultNoCodeConfig } from './utils/noCodeCompiler';
import { CodeEditorPanel } from './components/CodeEditorPanel';
import { PhonePreview } from './components/PhonePreview';
import { CloudAppsPanel } from './components/CloudAppsPanel';
import { CustomSelect } from './components/CustomSelect';
import { ColorPickerModal } from './components/ColorPickerModal';
import { NoCodeBuilderPanel } from './components/NoCodeBuilderPanel';
import { VaultModal } from './components/VaultModal';
import { OnboardingCharterModal } from './components/OnboardingCharterModal';
import { PrivacyPolicyModal } from './components/PrivacyPolicyModal';
import { KeystoreVaultModal } from './components/KeystoreVaultModal';
import { InteractiveVideoGuideModal, VideoGuideTopic } from './components/InteractiveVideoGuideModal';
import { BeginnerWalkthroughOverlay, TourStepConfig } from './components/BeginnerWalkthroughOverlay';
import { ErrorDiagnosticsCard } from './components/ErrorDiagnosticsCard';

const LS_STATE_KEY = 'apk_studio_pro_state_v26';
const LS_GH_KEY = 'apk_studio_pro_gh_v26';
const LS_GL_KEY = 'apk_studio_pro_gl_v27';
const LS_PROVIDER_KEY = 'apk_studio_cloud_provider_v27';
const LS_LANG_KEY = 'apk_studio_ui_lang';
const LS_THEME_KEY = 'apk_studio_manual_theme';
const LS_VAULT_KEY = 'apk_studio_pro_vault_v26';
const LS_KEYSTORE_VAULT_KEY = 'apk_studio_pro_keystore_vault_v27';
const LS_CLOUD_SNAPS_KEY = 'apk_studio_pro_cloud_snapshots_v26';
const LS_REPO_ICONS_KEY = 'apk_studio_repo_icons_v1';
const LS_ONBOARDED_KEY = 'apk_studio_onboarded';
const LS_ACTIVE_BUILD_KEY = 'apk_studio_active_build';
const LS_BUILD_HISTORY_KEY = 'apk_studio_build_history';

const ANDROID_BRIDGE_SNIPPET = `// Notifications, Background, Checkout & OTA (v28):
AndroidBridge.showNotification(101, "Alert", "Short msg", "Expanded BigText...")
AndroidBridge.scheduleNotification(102, "Reminder", "Time is up!", 15)
AndroidBridge.cancelNotification(102)
AndroidBridge.startBackgroundMode("Audio", "Running in background")
AndroidBridge.stopBackgroundMode()
AndroidBridge.openSupportLink()
AndroidBridge.openCheckout()
AndroidBridge.scanQrCode("cb_qr")
JSON.parse(AndroidBridge.getOtaConfig())

// Direct 1-Tap Installer & Device Apps:
AndroidBridge.downloadAndInstallApk(apkUrl, "app-release.apk")
JSON.parse(AndroidBridge.getInstalledApps())
AndroidBridge.shareInstalledApk("com.example.app")

// Device Native Bridge:
AndroidBridge.vibrate(40)
AndroidBridge.shareText("Title", "Check out this app!")
AndroidBridge.copyToClipboard("Copied text")
AndroidBridge.showToast("Saved successfully!")
JSON.parse(AndroidBridge.getCapabilities())

// Media Engine (youtubedl-android + FFmpeg):
AndroidBridge.updateYoutubeDL("cb_upd")
AndroidBridge.extractMediaInfo(url, "cb_info")
AndroidBridge.startMediaDownload(url, "best[ext=mp4]/mp4", "Title", "cb_dl")`;

const VALID_LANGS: UiLang[] = ['ar', 'en', 'fr', 'es', 'tr', 'id', 'ur'];

function detectInitialLang(): UiLang {
  try {
    const saved = localStorage.getItem(LS_LANG_KEY) as UiLang | null;
    if (saved && VALID_LANGS.includes(saved)) return saved;
    const nav = (navigator.language || 'en').toLowerCase().split('-')[0] as UiLang;
    if (VALID_LANGS.includes(nav)) return nav;
  } catch {
    // ignore storage access issues
  }
  return 'en';
}

function normalizeBuilderMode(m?: string): BuilderMode {
  if (m === 'nocode' || m === 'url' || m === 'code') return m;
  return 'code';
}

function normalizeTemplateKey(key?: string): TemplateKey {
  if (key === 'starter') return 'bridge';
  if (key === 'tasbeeh') return 'azkar';
  if (key === 'news') return 'ai';
  if (
    key === 'bridge' ||
    key === 'store' ||
    key === 'azkar' ||
    key === 'quran' ||
    key === 'ai' ||
    key === 'fitness' ||
    key === 'portfolio' ||
    key === 'restaurant'
  ) {
    return key;
  }
  return 'bridge';
}

function createDefaultProject(): StudioProjectState {
  const idSuffix = Date.now().toString().slice(-6);
  return {
    appId: `app_${Date.now()}`,
    appName: '',
    packageId: `com.studio.a${idSuffix}`,
    verName: '1.0.0',
    verCode: 1,
    orientation: 'portrait',
    brandColor: '#6366f1',
    selectedSymbol: 'letter',
    gradStyle: 'diagonal',
    uploadedIconDataUrl: null,
    enableSplash: true,
    splashShowLogo: true,
    splashBgColor: '#070b14',
    splashDuration: '1.5s',
    splashAnimation: 'fade',
    splashTagline: '',
    splashShowSpinner: false,
    enableLocalNotifs: true,
    enablePersistentBg: false,
    bgNotifTitle: 'App Running in Background',
    bgNotifText: 'Active timers & audio keep running',
    enableActivationLock: false,
    activationPin: 'PRO-2026',
    activationTitle: 'Activate Licensed App',
    activationMessage: 'Enter activation key provided by the developer to unlock.',
    enableSupportBtn: false,
    supportLabel: 'Support',
    supportUrl: 'https://wa.me/1234567890',
    enableCheckoutBtn: false,
    checkoutLabel: 'Upgrade / Buy',
    checkoutUrl: 'https://gumroad.com/',
    enableQrScanner: false,
    enableOtaConfig: false,
    otaConfigUrl: '',
    enableBiometricLock: false,
    enableSmartCache: true,
    enablePullToRefresh: true,
    enableOfflinePage: true,
    enableWebPerms: true,
    enableExternalLinks: true,
    enableStatusBarColor: true,
    enableFlagSecure: false,
    fullScreen: false,
    allowInternet: true,
    enableMediaEngine: false,
    enableBgService: false,
    enableTflite: false,
    autoDetectPermissions: true,
    builderMode: 'code',
    noCode: createDefaultNoCodeConfig(),
    sourceLang: 'html',
    templateKey: 'bridge',
    sourceCode: TEMPLATES.bridge,
    buildFormat: 'debug',
    keystoreBase64: '',
    ksStorePass: 'apkstudio123',
    ksKeyAlias: 'releasekey',
    ksKeyPass: 'apkstudio123',
  };
}

interface LiveBuildTrackerInternal {
  polling: boolean;
  provider: CloudProvider;
  appName: string;
  repoOwner: string;
  repoName: string;
  runId?: number;
  commitSha: string;
  status: 'queued' | 'in_progress' | 'completed';
  conclusion: string | null;
  startedAt: number;
  elapsedSec: number;
  progressPercent: number;
  currentStepLabel: string;
  releaseTag: string;
  workflowUrl: string;
  actionsUrl: string;
  installAsset: { assetName: string; downloadUrl: string; releaseUrl: string } | null;
  errorSummary?: string;
}

function loadSavedActiveBuild(): LiveBuildTrackerInternal | null {
  try {
    const raw = localStorage.getItem(LS_ACTIVE_BUILD_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as ActiveCloudBuildState;
    if (!parsed || !parsed.startTime) return null;
    const isCompleted = parsed.status === 'completed';
    return {
      polling: !isCompleted && Boolean(parsed.commitSha),
      provider: parsed.provider || 'github',
      appName: parsed.appName || 'APK Studio App',
      repoOwner: parsed.repoOwner || '',
      repoName: parsed.repoName || '',
      runId: parsed.runId,
      commitSha: parsed.commitSha || '',
      status: parsed.status || 'queued',
      conclusion: parsed.conclusion ?? null,
      startedAt: parsed.startTime,
      elapsedSec: isCompleted
        ? Math.max(0, Math.floor((Date.now() - parsed.startTime) / 1000))
        : Math.max(0, Math.floor((Date.now() - parsed.startTime) / 1000)),
      progressPercent: parsed.progressPercent ?? (isCompleted ? 100 : 28),
      currentStepLabel: parsed.currentStepLabel || '',
      releaseTag: parsed.releaseTag || '',
      workflowUrl: parsed.workflowUrl || '',
      actionsUrl: parsed.actionsUrl || '',
      installAsset: parsed.installAsset ?? null,
      errorSummary: parsed.errorSummary,
    };
  } catch {
    return null;
  }
}

function loadSavedBuildHistory(): CloudBuildHistoryEntry[] {
  try {
    const raw = localStorage.getItem(LS_BUILD_HISTORY_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function scanAndDetectCapabilities(proj: StudioProjectState): {
  patch: Partial<StudioProjectState>;
  detected: string[];
} {
  const combined = [
    proj.sourceCode || '',
    proj.noCode?.websiteUrl || '',
    JSON.stringify(proj.noCode?.pages || []),
  ]
    .join('\n')
    .toLowerCase();

  const patch: Partial<StudioProjectState> = {};
  const detected: string[] = [];

  if (/shownotification|schedulenotification|notification\b/.test(combined)) {
    detected.push('Notifications');
    if (!proj.enableLocalNotifs) patch.enableLocalNotifs = true;
  }
  if (/startbackgroundmode|wakelock|background service|<audio|new audio\(/.test(combined)) {
    detected.push('WakeLock / Background');
    if (!proj.enablePersistentBg) patch.enablePersistentBg = true;
  }
  if (/scanqrcode|qr scanner|zxing|qrcode/.test(combined)) {
    detected.push('QR Scanner');
    if (!proj.enableQrScanner) patch.enableQrScanner = true;
  }
  if (/opencheckout|stripe|gumroad|paypal/.test(combined)) {
    detected.push('Checkout');
    if (!proj.enableCheckoutBtn) patch.enableCheckoutBtn = true;
  }
  if (/getotaconfig|ota config/.test(combined)) {
    detected.push('OTA Config');
    if (!proj.enableOtaConfig) patch.enableOtaConfig = true;
  }
  if (/extractmediainfo|startmediadownload|youtubedl|ffmpeg|<video/.test(combined)) {
    detected.push('Media Engine');
    if (!proj.enableMediaEngine) patch.enableMediaEngine = true;
  }
  if (/fetch\(|localstorage|indexeddb|serviceworker|offline/.test(combined)) {
    detected.push('Smart Cache');
    if (!proj.enableSmartCache) patch.enableSmartCache = true;
  }
  if (/biometric|fingerprint/.test(combined)) {
    detected.push('Biometric Lock');
    if (!proj.enableBiometricLock) patch.enableBiometricLock = true;
  }
  if (proj.builderMode === 'url' || /https?:\/\//.test(combined)) {
    detected.push('Internet');
    if (!proj.allowInternet) patch.allowInternet = true;
  }

  return { patch, detected };
}

function extractCodeSnippet(code: string, line?: number): string | undefined {
  if (!code || !line || line < 1) return undefined;
  const lines = code.split('\n');
  const start = Math.max(0, line - 3);
  const end = Math.min(lines.length, line + 2);
  return lines
    .slice(start, end)
    .map((text, idx) => `${start + idx + 1}: ${text}`)
    .join('\n');
}

function checkEmbeddedJsSyntax(lang: SourceLang, code: string): { line: number; col?: number; message: string } | null {
  if (!code.trim() || lang === 'py' || lang === 'md' || lang === 'zip') return null;
  if (lang === 'js') {
    try {
      // Parse-only check without executing user code
      new Function(code);
      return null;
    } catch (err) {
      return {
        line: 1,
        message: err instanceof Error ? err.message : String(err),
      };
    }
  }
  const scriptRegex = /<script(?![^>]*type\s*=\s*["']module["'])(?![^>]*\bsrc\s*=)[^>]*>([\s\S]*?)<\/script>/gi;
  let match: RegExpExecArray | null;
  while ((match = scriptRegex.exec(code)) !== null) {
    const jsBody = match[1];
    if (!jsBody.trim()) continue;
    const prefix = code.slice(0, match.index + match[0].indexOf('>') + 1);
    const startLine = prefix.split('\n').length;
    try {
      new Function(jsBody);
    } catch (err) {
      return {
        line: startLine,
        message: err instanceof Error ? err.message : String(err),
      };
    }
  }
  return null;
}

function buildFriendlyErrorTip(msg: string, lang: UiLang): string {
  const low = msg.toLowerCase();
  if (low.includes('unexpected token') || low.includes('unexpected end') || low.includes('syntax')) {
    return lang === 'ar'
      ? 'تحقق من الأقواس المفتوحة { } أو ( ) أو علامات التنصيص المفقودة في الكود.'
      : 'Check for unclosed braces { }, parentheses ( ), or missing quotes in the script.';
  }
  if (low.includes('is not defined') || low.includes('referenceerror')) {
    return lang === 'ar'
      ? 'هناك متغير أو دالة تم استدعاؤها قبل تعريفها أو باسم مكتوب بشكل خاطئ.'
      : 'A variable or function is called before declaration or has a typo in its name.';
  }
  if (low.includes('cannot read') || low.includes('null') || low.includes('undefined')) {
    return lang === 'ar'
      ? 'تحقق من وجود عنصر HTML قبل قراءة قيمته (أو استخدم ?. للوصول الآمن).'
      : 'Verify the DOM element exists before accessing properties (or use optional chaining ?.).';
  }
  if (low.includes('json')) {
    return lang === 'ar'
      ? 'تأكد من أن ملف النسخة الاحتياطية بصيغة JSON صالحة وغير مقطوعة.'
      : 'Ensure the imported backup file is valid, complete JSON.';
  }
  return lang === 'ar'
    ? 'يمكنك الضغط على زر الإصلاح التلقائي بالذكاء الاصطناعي لإصلاح المشكلة فوراً.'
    : 'Click Auto-Fix with AI below to automatically repair this issue.';
}

function loadSavedProject(): StudioProjectState {
  const def = createDefaultProject();
  try {
    const raw =
      localStorage.getItem(LS_STATE_KEY) ||
      localStorage.getItem('apk_studio_pro_state_v25') ||
      localStorage.getItem('apk_studio_pro_state_v24') ||
      localStorage.getItem('apk_studio_pro_state_v23');
    if (!raw) return def;
    const parsed = JSON.parse(raw);
    return {
      ...def,
      ...parsed,
      builderMode: normalizeBuilderMode(parsed?.builderMode),
      noCode: { ...createDefaultNoCodeConfig(), ...(parsed?.noCode || {}) },
      templateKey: normalizeTemplateKey(parsed?.templateKey),
    };
  } catch {
    return def;
  }
}

function loadVaultItems(): SavedVaultProject[] {
  try {
    const raw = localStorage.getItem(LS_VAULT_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function loadKeystoreVaultItems(): SavedKeystoreItem[] {
  try {
    const raw = localStorage.getItem(LS_KEYSTORE_VAULT_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function saveCloudSnapshot(proj: StudioProjectState, repoFullName?: string) {
  try {
    const raw = localStorage.getItem(LS_CLOUD_SNAPS_KEY);
    const map: Record<string, StudioProjectState> = raw ? JSON.parse(raw) : {};
    if (proj.packageId) map[proj.packageId] = proj;
    if (proj.appId) map[proj.appId] = proj;
    if (repoFullName) map[repoFullName] = proj;
    localStorage.setItem(LS_CLOUD_SNAPS_KEY, JSON.stringify(map));

    const rawIcons = localStorage.getItem(LS_REPO_ICONS_KEY);
    const iconMap: Record<string, { imageDataUrl?: string | null; brandColor?: string; selectedSymbol?: IconSymbol; gradStyle?: GradStyle }> = rawIcons ? JSON.parse(rawIcons) : {};
    const iconEntry = {
      imageDataUrl: proj.uploadedIconDataUrl,
      brandColor: proj.brandColor,
      selectedSymbol: proj.selectedSymbol,
      gradStyle: proj.gradStyle,
    };
    if (repoFullName) iconMap[repoFullName] = iconEntry;
    if (proj.packageId) iconMap[proj.packageId] = iconEntry;
    if (proj.appId) iconMap[proj.appId] = iconEntry;
    if (proj.appName.trim()) iconMap[proj.appName.trim()] = iconEntry;
    localStorage.setItem(LS_REPO_ICONS_KEY, JSON.stringify(iconMap));
  } catch {
    // ignore quota errors
  }
}

function loadCloudSnapshot(packageId?: string, appId?: string): Partial<StudioProjectState> | null {
  try {
    const raw = localStorage.getItem(LS_CLOUD_SNAPS_KEY);
    if (!raw) return null;
    const map: Record<string, Partial<StudioProjectState>> = JSON.parse(raw);
    if (packageId && map[packageId]) return map[packageId];
    if (appId && map[appId]) return map[appId];
    return null;
  } catch {
    return null;
  }
}

function loadSavedGithub(): GithubConfig {
  try {
    const raw =
      localStorage.getItem(LS_GH_KEY) ||
      localStorage.getItem('apk_studio_pro_gh_v25') ||
      localStorage.getItem('apk_studio_pro_gh_v24') ||
      localStorage.getItem('apk_studio_pro_gh_v23');
    if (!raw) return { user: '', repo: '', token: '' };
    const p = JSON.parse(raw);
    return { user: p.user || '', repo: p.repo || '', token: p.token || '' };
  } catch {
    return { user: '', repo: '', token: '' };
  }
}

function loadSavedGitlab(): GitlabConfig {
  try {
    const raw = localStorage.getItem(LS_GL_KEY);
    if (!raw) return { host: 'https://gitlab.com', projectId: '', token: '' };
    const p = JSON.parse(raw);
    return { host: p.host || 'https://gitlab.com', projectId: p.projectId || '', token: p.token || '' };
  } catch {
    return { host: 'https://gitlab.com', projectId: '', token: '' };
  }
}

const LANGUAGES: { code: UiLang; label: string; native: string }[] = [
  { code: 'ar', label: 'Arabic', native: 'العربية' },
  { code: 'en', label: 'English', native: 'English' },
  { code: 'fr', label: 'French', native: 'Français' },
  { code: 'es', label: 'Spanish', native: 'Español' },
  { code: 'tr', label: 'Turkish', native: 'Türkçe' },
  { code: 'id', label: 'Indonesian', native: 'Bahasa Indonesia' },
  { code: 'ur', label: 'Urdu', native: 'اردو' },
];

export default function App() {
  const [uiLang, setUiLang] = useState<UiLang>(detectInitialLang);

  const [isDark, setIsDark] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem(LS_THEME_KEY);
      if (saved === 'dark') return true;
      if (saved === 'light') return false;
    } catch {
      // ignore storage errors
    }
    return typeof window !== 'undefined' && window.matchMedia
      ? window.matchMedia('(prefers-color-scheme: dark)').matches
      : true;
  });

  const [project, setProject] = useState<StudioProjectState>(loadSavedProject);
  const [ghConfig, setGhConfig] = useState<GithubConfig>(loadSavedGithub);
  const [glConfig, setGlConfig] = useState<GitlabConfig>(loadSavedGitlab);
  const [cloudProvider, setCloudProvider] = useState<CloudProvider>(() => {
    try {
      return localStorage.getItem(LS_PROVIDER_KEY) === 'gitlab' ? 'gitlab' : 'github';
    } catch {
      return 'github';
    }
  });
  const [activeTab, setActiveTab] = useState<ActiveTab>('studio');
  const [editingLabel, setEditingLabel] = useState<string | null>(null);

  // Zip asset state
  const [zipEntries, setZipEntries] = useState<ZipAssetEntry[] | null>(null);
  const [zipEntryHtml, setZipEntryHtml] = useState<string>('index.html');
  const [isViteZip, setIsViteZip] = useState<boolean>(false);
  const [sourceFeedback, setSourceFeedback] = useState<{ msg: string; type: 'ok' | 'err' | 'info' } | null>(null);

  // Accordions
  const [accIcon, setAccIcon] = useState(false);
  const [accSplash, setAccSplash] = useState(false);
  const [accAdv, setAccAdv] = useState(false);
  const [accNative, setAccNative] = useState(false);
  const [accBridgeDoc, setAccBridgeDoc] = useState(false);
  const [accKeystore, setAccKeystore] = useState(false);
  const [accCloud, setAccCloud] = useState(false);
  const [editorOpen, setEditorOpen] = useState(true);

  // Validation errors
  const [errors, setErrors] = useState<Record<string, string>>({});

  // Refs for strict validation jump & focus
  const sourceSectionRef = useRef<HTMLElement | null>(null);
  const appNameRef = useRef<HTMLInputElement | null>(null);
  const packageIdRef = useRef<HTMLInputElement | null>(null);
  const ghUserRef = useRef<HTMLInputElement | null>(null);
  const ghRepoRef = useRef<HTMLInputElement | null>(null);
  const ghTokenRef = useRef<HTMLInputElement | null>(null);

  // Preview & Console
  const [previewNonce, setPreviewNonce] = useState(1);
  const [consoleLogs, setConsoleLogs] = useState<ConsoleLogEntry[]>([]);

  // Cloud verification & Build state
  const [cloudConnected, setCloudConnected] = useState(false);
  const [glConnected, setGlConnected] = useState(false);
  const [cloudFeedback, setCloudFeedback] = useState<{ msg: string; type: 'ok' | 'err' | 'info' } | null>(null);
  const [verifyingGh, setVerifyingGh] = useState(false);

  const [building, setBuilding] = useState(false);
  const [buildProgress, setBuildProgress] = useState<number | null>(null);
  const [buildFeedback, setBuildFeedback] = useState<{ msg: string; type: 'ok' | 'err' | 'info' } | null>(null);
  const [buildLinks, setBuildLinks] = useState<{
    workflowUrl: string;
    actionsUrl: string;
    commitSha: string;
    releaseTag?: string;
    provider?: CloudProvider;
  } | null>(null);
  const [liveBuildState, setLiveBuildState] = useState<LiveBuildTrackerInternal | null>(loadSavedActiveBuild);
  const [buildHistory, setBuildHistory] = useState<CloudBuildHistoryEntry[]>(loadSavedBuildHistory);
  const [resumePollTick, setResumePollTick] = useState(0);

  const buildTrackerRef = useRef<HTMLDivElement | null>(null);

  // Beginner Tour & Line-Level Error Diagnostics
  const [tourOpen, setTourOpen] = useState(false);
  const [tourStep, setTourStep] = useState(0);
  const [detailedError, setDetailedError] = useState<DetailedAppError | null>(null);
  const [pendingAiFixPrompt, setPendingAiFixPrompt] = useState<{ id: number; prompt: string } | null>(null);
  const [autoDetectedList, setAutoDetectedList] = useState<string[]>(() =>
    scanAndDetectCapabilities(loadSavedProject()).detected
  );

  // Cloud Apps Releases
  const [releases, setReleases] = useState<GithubReleaseItem[]>([]);
  const [releasesLoading, setReleasesLoading] = useState(false);
  const [releasesError, setReleasesError] = useState<string | null>(null);

  // Modals, Vault, Keystore Vault & Onboarding
  const [colorModalTarget, setColorModalTarget] = useState<'brand' | 'splash' | null>(null);
  const [moreMenuOpen, setMoreMenuOpen] = useState(false);
  const [langDropdownOpen, setLangDropdownOpen] = useState(false);
  const [onboardingOpen, setOnboardingOpen] = useState<boolean>(() => {
    try {
      return !localStorage.getItem(LS_ONBOARDED_KEY);
    } catch {
      return false;
    }
  });
  const [privacyOpen, setPrivacyOpen] = useState(false);
  const [keystoreVaultOpen, setKeystoreVaultOpen] = useState(false);
  const [videoGuideOpen, setVideoGuideOpen] = useState(false);
  const [videoGuideTopic, setVideoGuideTopic] = useState<VideoGuideTopic>('gemini');
  const [keystoreVaultItems, setKeystoreVaultItems] = useState<SavedKeystoreItem[]>(loadKeystoreVaultItems);

  const openVideoGuide = (topic: VideoGuideTopic) => {
    setVideoGuideTopic(topic);
    setVideoGuideOpen(true);
  };

  const moreMenuRef = useRef<HTMLDivElement | null>(null);
  const langDropdownRef = useRef<HTMLDivElement | null>(null);
  const importJsonRef = useRef<HTMLInputElement | null>(null);
  const sourceUploadInputRef = useRef<HTMLInputElement | null>(null);
  const iconUploadInputRef = useRef<HTMLInputElement | null>(null);
  const keystoreInputRef = useRef<HTMLInputElement | null>(null);
  const [uploadedSourceFileName, setUploadedSourceFileName] = useState('');
  const [uploadedIconFileName, setUploadedIconFileName] = useState('');
  const [uploadedKsFileName, setUploadedKsFileName] = useState('');
  const [highlightUpload, setHighlightUpload] = useState(false);
  const [vaultItems, setVaultItems] = useState<SavedVaultProject[]>(loadVaultItems);
  const [vaultOpen, setVaultOpen] = useState(false);
  const [apkInstallStatus, setApkInstallStatus] = useState<{ pct: number; label: string } | null>(null);

  // Mobile keyboard bottom spacer
  const [keyboardPad, setKeyboardPad] = useState(false);

  // Toasts (top edge so preview is unobstructed)
  const [toasts, setToasts] = useState<Array<{ id: number; text: string }>>([]);
  const toastCounter = useRef(1);

  const t = I18N[uiLang];

  const showToast = useCallback((text: string) => {
    const id = toastCounter.current++;
    setToasts((prev) => [...prev, { id, text }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((item) => item.id !== id));
    }, 2800);
  }, []);

  const toggleThemeManual = useCallback(() => {
    setIsDark((prev) => {
      const next = !prev;
      try {
        localStorage.setItem(LS_THEME_KEY, next ? 'dark' : 'light');
      } catch {
        // ignore
      }
      return next;
    });
  }, []);

  // Sync HTML dir/lang & dark class + follow system theme when not manually overridden
  useEffect(() => {
    document.documentElement.lang = uiLang;
    document.documentElement.dir = uiLang === 'ar' || uiLang === 'ur' ? 'rtl' : 'ltr';
    try {
      localStorage.setItem(LS_LANG_KEY, uiLang);
    } catch {
      // ignore
    }
  }, [uiLang]);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', isDark);
  }, [isDark]);

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const onChange = (e: MediaQueryListEvent) => {
      try {
        if (!localStorage.getItem(LS_THEME_KEY)) {
          setIsDark(e.matches);
        }
      } catch {
        setIsDark(e.matches);
      }
    };
    mq.addEventListener?.('change', onChange);
    return () => mq.removeEventListener?.('change', onChange);
  }, []);

  useEffect(() => {
    document.documentElement.style.setProperty('--accent', project.brandColor);
  }, [project.brandColor]);

  // Close Header More Menu on outside click or Escape
  useEffect(() => {
    if (!moreMenuOpen) return;
    const onDocDown = (e: MouseEvent) => {
      if (moreMenuRef.current && !moreMenuRef.current.contains(e.target as Node)) {
        setMoreMenuOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMoreMenuOpen(false);
    };
    document.addEventListener('mousedown', onDocDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onDocDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [moreMenuOpen]);

  // Close Language Dropdown on outside click or Escape
  useEffect(() => {
    if (!langDropdownOpen) return;
    const onDocDown = (e: MouseEvent) => {
      if (langDropdownRef.current && !langDropdownRef.current.contains(e.target as Node)) {
        setLangDropdownOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setLangDropdownOpen(false);
    };
    document.addEventListener('mousedown', onDocDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onDocDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [langDropdownOpen]);

  // Smart Mobile Keyboard Auto-Scroll
  useEffect(() => {
    const onFocusIn = (e: FocusEvent) => {
      const target = e.target as HTMLElement | null;
      if (!target) return;
      const isEditable =
        target.tagName === 'INPUT' ||
        target.tagName === 'TEXTAREA' ||
        target.classList.contains('cm-content') ||
        Boolean(target.closest('.cm-editor'));
      if (!isEditable) return;

      const typeAttr = (target as HTMLInputElement).type;
      if (typeAttr === 'checkbox' || typeAttr === 'file' || typeAttr === 'color') return;

      setKeyboardPad(true);
      setTimeout(() => {
        target.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }, 260);
    };

    const onFocusOut = () => {
      setTimeout(() => {
        const ae = document.activeElement as HTMLElement | null;
        if (!ae || (ae.tagName !== 'INPUT' && ae.tagName !== 'TEXTAREA' && !ae.closest('.cm-editor'))) {
          setKeyboardPad(false);
        }
      }, 180);
    };

    document.addEventListener('focusin', onFocusIn);
    document.addEventListener('focusout', onFocusOut);
    return () => {
      document.removeEventListener('focusin', onFocusIn);
      document.removeEventListener('focusout', onFocusOut);
    };
  }, []);

  // Instant Real-Time Auto-Save (immediate + visibilitychange / pagehide / beforeunload)
  const latestProjectRef = useRef(project);
  const latestGhRef = useRef(ghConfig);
  const latestLiveBuildRef = useRef(liveBuildState);
  latestProjectRef.current = project;
  latestGhRef.current = ghConfig;
  latestLiveBuildRef.current = liveBuildState;

  const flushPersistNow = useCallback(() => {
    try {
      localStorage.setItem(LS_STATE_KEY, JSON.stringify(latestProjectRef.current));
      localStorage.setItem(LS_GH_KEY, JSON.stringify(latestGhRef.current));
      const curBuild = latestLiveBuildRef.current;
      if (curBuild) {
        const persisted: ActiveCloudBuildState = {
          repoOwner: curBuild.repoOwner,
          repoName: curBuild.repoName,
          appName: curBuild.appName,
          startTime: curBuild.startedAt,
          runId: curBuild.runId,
          commitSha: curBuild.commitSha,
          status: curBuild.status,
          conclusion: curBuild.conclusion,
          progressPercent: curBuild.progressPercent,
          currentStepLabel: curBuild.currentStepLabel,
          provider: curBuild.provider,
          workflowUrl: curBuild.workflowUrl,
          actionsUrl: curBuild.actionsUrl,
          releaseTag: curBuild.releaseTag,
          installAsset: curBuild.installAsset,
          errorSummary: curBuild.errorSummary,
        };
        localStorage.setItem(LS_ACTIVE_BUILD_KEY, JSON.stringify(persisted));
      }
    } catch {
      // ignore quota errors
    }
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem(LS_STATE_KEY, JSON.stringify(project));
    } catch {
      // ignore quota errors
    }
  }, [project]);

  useEffect(() => {
    try {
      localStorage.setItem(LS_GH_KEY, JSON.stringify(ghConfig));
    } catch {
      // ignore quota errors
    }
  }, [ghConfig]);

  // Persist active cloud build tracker & history + resume smoothly across visibility/focus changes
  useEffect(() => {
    try {
      if (!liveBuildState) {
        localStorage.removeItem(LS_ACTIVE_BUILD_KEY);
      } else {
        const persisted: ActiveCloudBuildState = {
          repoOwner: liveBuildState.repoOwner,
          repoName: liveBuildState.repoName,
          appName: liveBuildState.appName,
          startTime: liveBuildState.startedAt,
          runId: liveBuildState.runId,
          commitSha: liveBuildState.commitSha,
          status: liveBuildState.status,
          conclusion: liveBuildState.conclusion,
          progressPercent: liveBuildState.progressPercent,
          currentStepLabel: liveBuildState.currentStepLabel,
          provider: liveBuildState.provider,
          workflowUrl: liveBuildState.workflowUrl,
          actionsUrl: liveBuildState.actionsUrl,
          releaseTag: liveBuildState.releaseTag,
          installAsset: liveBuildState.installAsset,
          errorSummary: liveBuildState.errorSummary,
        };
        localStorage.setItem(LS_ACTIVE_BUILD_KEY, JSON.stringify(persisted));
      }
    } catch {
      // ignore storage errors
    }
  }, [liveBuildState]);

  useEffect(() => {
    try {
      localStorage.setItem(LS_BUILD_HISTORY_KEY, JSON.stringify(buildHistory.slice(0, 25)));
    } catch {
      // ignore storage errors
    }
  }, [buildHistory]);

  const upsertBuildHistory = useCallback((entry: CloudBuildHistoryEntry) => {
    setBuildHistory((prev) => {
      const idx = prev.findIndex(
        (x) =>
          (entry.commitSha && x.commitSha === entry.commitSha) ||
          String(x.id) === String(entry.id)
      );
      if (idx >= 0) {
        const updated = [...prev];
        updated[idx] = { ...updated[idx], ...entry };
        return updated.slice(0, 25);
      }
      return [entry, ...prev].slice(0, 25);
    });
  }, []);

  useEffect(() => {
    const resumeBuildTracking = () => {
      setLiveBuildState((prev) => {
        const cur = prev || loadSavedActiveBuild();
        if (!cur) return null;
        if (cur.status === 'completed') return cur;
        return {
          ...cur,
          polling: Boolean(cur.commitSha),
          elapsedSec: Math.max(0, Math.floor((Date.now() - cur.startedAt) / 1000)),
        };
      });
      setResumePollTick((n) => n + 1);
    };

    const onVisibility = () => {
      if (document.visibilityState === 'hidden') {
        flushPersistNow();
      } else if (document.visibilityState === 'visible') {
        resumeBuildTracking();
      }
    };
    window.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('focus', resumeBuildTracking);
    window.addEventListener('pagehide', flushPersistNow);
    window.addEventListener('beforeunload', flushPersistNow);
    return () => {
      window.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('focus', resumeBuildTracking);
      window.removeEventListener('pagehide', flushPersistNow);
      window.removeEventListener('beforeunload', flushPersistNow);
    };
  }, [flushPersistNow]);

  // Smart Auto-Detect Capabilities when enabled
  useEffect(() => {
    const { patch, detected } = scanAndDetectCapabilities(project);
    setAutoDetectedList(detected);
    if (project.autoDetectPermissions !== false && Object.keys(patch).length > 0) {
      setProject((prev) => ({ ...prev, ...patch }));
    }
  }, [project.sourceCode, project.builderMode, project.noCode, project.autoDetectPermissions]);

  const handleManualScanPermissions = () => {
    const { patch, detected } = scanAndDetectCapabilities(project);
    setAutoDetectedList(detected);
    if (Object.keys(patch).length > 0) {
      setProject((prev) => ({ ...prev, ...patch, autoDetectPermissions: true }));
    }
    showToast(
      detected.length > 0 ? `${t.autoDetectBadgePrefix} ${detected.join(', ')}` : t.autoDetectNone
    );
  };

  // Listen for native Android APK installer download progress callbacks
  useEffect(() => {
    const win = window as unknown as {
      __onApkInstallProgress?: (pct: number, status: string, fileName?: string) => void;
    };
    win.__onApkInstallProgress = (pct: number, status: string, fileName?: string) => {
      if (status === 'error') {
        setApkInstallStatus(null);
        showToast(fileName ? `Install error: ${fileName}` : 'APK install error');
        return;
      }
      if (status === 'ready' || status === 'permission_required') {
        setApkInstallStatus(null);
        showToast(t.ltDirectInstallDone);
        return;
      }
      setApkInstallStatus({
        pct: Math.max(0, Math.min(100, Number(pct) || 0)),
        label: `${t.installingApk} ${pct >= 0 ? `(${pct}%)` : ''}`,
      });
    };
    return () => {
      delete win.__onApkInstallProgress;
    };
  }, [showToast, t.installingApk, t.ltDirectInstallDone]);

  // Listen to preview iframe console messages + capture detailed line-level errors
  useEffect(() => {
    const onMessage = (ev: MessageEvent) => {
      if (!ev.data || ev.data.type !== 'apk_studio_console') return;
      const level = (ev.data.level || 'log') as 'log' | 'warn' | 'error';
      const time = new Date().toLocaleTimeString([], {
        hour12: false,
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
      });
      const text = String(ev.data.text || '');
      setConsoleLogs((prev) => [
        ...prev.slice(-149),
        {
          id: `${Date.now()}_${Math.random()}`,
          time,
          level,
          text,
        },
      ]);
      if (level === 'error') {
        const line = typeof ev.data.lineno === 'number' && ev.data.lineno > 0 ? ev.data.lineno : undefined;
        const col = typeof ev.data.colno === 'number' && ev.data.colno > 0 ? ev.data.colno : undefined;
        const rawMsg = String(ev.data.rawMessage || text);
        setDetailedError({
          id: `prev_${Date.now()}`,
          source: 'preview',
          title: t.errCardTitle,
          message: rawMsg,
          line,
          column: col,
          tip: buildFriendlyErrorTip(rawMsg, uiLang),
          codeSnippet: extractCodeSnippet(latestProjectRef.current.sourceCode, line),
          rawDetails: text,
        });
      }
    };
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, [t.errCardTitle, uiLang]);

  const updateProject = <K extends keyof StudioProjectState>(key: K, val: StudioProjectState[K]) => {
    setProject((prev) => ({ ...prev, [key]: val }));
    if (errors[key as string]) {
      setErrors((prev) => {
        const next = { ...prev };
        delete next[key as string];
        return next;
      });
    }
  };

  const iconPreviewSvg = useMemo(
    () =>
      buildIconSvg({
        size: 68,
        col: project.brandColor,
        sym: project.selectedSymbol,
        grad: project.gradStyle,
        img: project.uploadedIconDataUrl,
        name: project.appName,
      }),
    [project.brandColor, project.selectedSymbol, project.gradStyle, project.uploadedIconDataUrl, project.appName]
  );

  const splashMiniIconSvg = useMemo(
    () =>
      buildIconSvg({
        size: 28,
        col: project.brandColor,
        sym: project.selectedSymbol,
        grad: project.gradStyle,
        img: project.uploadedIconDataUrl,
        name: project.appName,
      }),
    [project.brandColor, project.selectedSymbol, project.gradStyle, project.uploadedIconDataUrl, project.appName]
  );

  // Client-side 512x512 PNG compression on icon upload
  const handleIconUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadedIconFileName(file.name);
    try {
      const compressedDataUrl = await compressIconTo512Png(file);
      updateProject('uploadedIconDataUrl', compressedDataUrl);
      showToast(uiLang === 'ar' ? 'تم ضغط الأيقونة إلى 512×512 PNG' : 'Icon compressed to 512×512 PNG');
    } catch {
      const reader = new FileReader();
      reader.onload = () => {
        updateProject('uploadedIconDataUrl', String(reader.result || ''));
      };
      reader.readAsDataURL(file);
    }
    e.target.value = '';
  };

  const handleSourceLangChange = (lang: SourceLang) => {
    setSourceFeedback(null);
    setProject((prev) => {
      let nextCode = prev.sourceCode;
      if (lang !== 'zip' && lang !== 'demo') {
        const prevDefault =
          prev.sourceLang === 'demo'
            ? TEMPLATES[prev.templateKey]
            : prev.sourceLang !== 'zip'
              ? DEFAULT_SNIPPETS[prev.sourceLang]
              : '';
        if (!prev.sourceCode.trim() || prev.sourceCode === prevDefault) {
          nextCode = DEFAULT_SNIPPETS[lang];
        }
      } else if (lang === 'demo') {
        nextCode = TEMPLATES[prev.templateKey];
      }
      return { ...prev, sourceLang: lang, sourceCode: nextCode };
    });
    setPreviewNonce((n) => n + 1);
  };

  const handleSelectTemplate = (tplKey: TemplateKey) => {
    setSourceFeedback(null);
    setProject((prev) => ({
      ...prev,
      sourceLang: 'demo',
      templateKey: tplKey,
      sourceCode: TEMPLATES[tplKey],
    }));
    setPreviewNonce((n) => n + 1);
  };

  const handleSourceFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    if (!f) return;
    setUploadedSourceFileName(f.name);
    const isZip = f.name.toLowerCase().endsWith('.zip') || f.type.includes('zip');
    try {
      if (isZip) {
        setSourceFeedback({
          msg: uiLang === 'ar' ? 'جاري فك ضغط المشروع عبر JSZip...' : 'Unpacking ZIP via JSZip...',
          type: 'info',
        });
        const zip = await JSZip.loadAsync(await f.arrayBuffer());
        let entries: ZipAssetEntry[] = [];
        for (const [path, obj] of Object.entries(zip.files)) {
          if (obj.dir || path.startsWith('__MACOSX/')) continue;
          entries.push({ path: path.replace(/^\/+/, ''), data: await obj.async('uint8array') });
        }
        const parts = entries.map((x) => x.path.split('/'));
        if (parts.length && parts.every((p) => p.length > 1 && p[0] === parts[0][0])) {
          const pre = parts[0][0] + '/';
          entries = entries.map((x) => ({ path: x.path.slice(pre.length), data: x.data })).filter((x) => x.path);
        }
        const isVite = detectViteZipProject(entries);
        const entry =
          entries.find((x) => x.path.toLowerCase() === 'index.html') ||
          entries.find((x) => /\.html?$/i.test(x.path));
        if (!entry && !isVite) {
          throw new Error(uiLang === 'ar' ? 'لا يوجد ملف index.html أو package.json داخل ملف ZIP.' : 'No index.html or package.json found inside ZIP.');
        }
        setZipEntries(entries);
        setZipEntryHtml(entry ? entry.path : 'index.html');
        setIsViteZip(isVite);
        updateProject('sourceLang', 'zip');
        setSourceFeedback({
          msg: isVite ? `${t.viteZipDetected} (${entries.length} files)` : `${f.name} (${entries.length} files)`,
          type: 'ok',
        });
        setPreviewNonce((n) => n + 1);
      } else {
        const text = await f.text();
        const ext = (f.name.split('.').pop() || '').toLowerCase();
        let nextLang: SourceLang = project.sourceLang;
        if (ext === 'js') nextLang = 'js';
        else if (ext === 'py') nextLang = 'py';
        else if (ext === 'md' || ext === 'txt') nextLang = 'md';
        else if (ext === 'html' || ext === 'htm') nextLang = 'html';

        setIsViteZip(false);
        setProject((prev) => ({ ...prev, sourceLang: nextLang, sourceCode: text }));
        if (isFlutterOrDart(text)) {
          setSourceFeedback({ msg: t.errDart, type: 'err' });
        } else {
          setSourceFeedback({ msg: `${f.name} loaded`, type: 'ok' });
        }
        setPreviewNonce((n) => n + 1);
      }
    } catch (err) {
      setSourceFeedback({
        msg: err instanceof Error ? err.message : 'Failed reading file',
        type: 'err',
      });
    }
    e.target.value = '';
  };

  const handleKeystoreUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    if (!f) return;
    setUploadedKsFileName(f.name);
    const bytes = new Uint8Array(await f.arrayBuffer());
    updateProject('keystoreBase64', u8ToBase64(bytes));
    showToast(`${f.name} loaded`);
    e.target.value = '';
  };

  // Strict Validation & Auto-Focus Jump
  const validateForBuild = (requireCloud: boolean, provider: CloudProvider = cloudProvider): boolean => {
    const nextErrors: Record<string, string> = {};
    let firstJumpTarget: (() => void) | null = null;

    if (project.builderMode === 'url') {
      if (!project.noCode.websiteUrl.trim()) {
        nextErrors.sourceCode = t.errRequired;
        if (!firstJumpTarget) {
          firstJumpTarget = () => {
            sourceSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
          };
        }
      }
    } else if (project.sourceLang === 'zip') {
      if (!zipEntries || zipEntries.length === 0) {
        nextErrors.sourceCode = t.errZipMissing;
        if (!firstJumpTarget) {
          firstJumpTarget = () => {
            sourceSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
          };
        }
      }
    } else if (!project.sourceCode.trim()) {
      nextErrors.sourceCode = t.errCodeMissing;
      setEditorOpen(true);
      if (!firstJumpTarget) {
        firstJumpTarget = () => {
          sourceSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
        };
      }
    } else if (isFlutterOrDart(project.sourceCode)) {
      nextErrors.sourceCode = t.errDart;
      setEditorOpen(true);
      if (!firstJumpTarget) {
        firstJumpTarget = () => {
          sourceSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
        };
      }
    }

    if (!project.appName.trim()) {
      nextErrors.appName = t.errRequired;
      if (!firstJumpTarget) {
        firstJumpTarget = () => {
          appNameRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
          appNameRef.current?.focus();
        };
      }
    }

    if (!validatePackageId(project.packageId)) {
      nextErrors.packageId = t.errPkg;
      setAccAdv(true);
      if (!firstJumpTarget) {
        firstJumpTarget = () => {
          setTimeout(() => {
            packageIdRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
            packageIdRef.current?.focus();
          }, 120);
        };
      }
    }

    if (requireCloud && provider === 'github') {
      if (!ghConfig.user.trim()) {
        nextErrors.ghUser = t.errRequired;
        setAccCloud(true);
        if (!firstJumpTarget) {
          firstJumpTarget = () => {
            setTimeout(() => {
              ghUserRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
              ghUserRef.current?.focus();
            }, 120);
          };
        }
      }
      if (!ghConfig.repo.trim()) {
        nextErrors.ghRepo = t.errRequired;
        setAccCloud(true);
        if (!firstJumpTarget) {
          firstJumpTarget = () => {
            setTimeout(() => {
              ghRepoRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
              ghRepoRef.current?.focus();
            }, 120);
          };
        }
      }
      if (!ghConfig.token.trim()) {
        nextErrors.ghToken = t.errRequired;
        setAccCloud(true);
        if (!firstJumpTarget) {
          firstJumpTarget = () => {
            setTimeout(() => {
              ghTokenRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
              ghTokenRef.current?.focus();
            }, 120);
          };
        }
      }
    }

    if (requireCloud && provider === 'gitlab') {
      if (!glConfig.projectId.trim()) {
        nextErrors.glProject = t.errRequired;
        setAccCloud(true);
      }
      if (!glConfig.token.trim()) {
        nextErrors.glToken = t.errRequired;
        setAccCloud(true);
      }
    }

    setErrors(nextErrors);
    if (firstJumpTarget) {
      setActiveTab('studio');
      setTimeout(firstJumpTarget, 60);
      return false;
    }
    if (Object.keys(nextErrors).length > 0) {
      setActiveTab('studio');
      return false;
    }
    return true;
  };

  const handleVerifyAndSaveGithub = async () => {
    if (!ghConfig.user.trim() || !ghConfig.repo.trim() || !ghConfig.token.trim()) {
      setErrors((prev) => ({
        ...prev,
        ...(ghConfig.user.trim() ? {} : { ghUser: t.errRequired }),
        ...(ghConfig.repo.trim() ? {} : { ghRepo: t.errRequired }),
        ...(ghConfig.token.trim() ? {} : { ghToken: t.errRequired }),
      }));
      if (!ghConfig.user.trim()) ghUserRef.current?.focus();
      else if (!ghConfig.repo.trim()) ghRepoRef.current?.focus();
      else ghTokenRef.current?.focus();
      return;
    }
    setVerifyingGh(true);
    setCloudFeedback(null);
    try {
      const res = await verifyGithubConnection(ghConfig);
      if (!res.ok) {
        setCloudFeedback({
          msg: res.error === 'SCOPE_MISSING' ? t.errTokenScopes : res.error || 'Connection failed',
          type: 'err',
        });
        setCloudConnected(false);
        return;
      }
      localStorage.setItem(LS_GH_KEY, JSON.stringify(ghConfig));
      setCloudConnected(true);
      setCloudFeedback({
        msg:
          uiLang === 'ar'
            ? `تم التحقق وحفظ الربط بنجاح (الفرع الافتراضي: ${res.defaultBranch})`
            : `Connected & verified (default branch: ${res.defaultBranch})`,
        type: 'ok',
      });
    } catch (err) {
      setCloudFeedback({ msg: err instanceof Error ? err.message : 'Network error', type: 'err' });
    } finally {
      setVerifyingGh(false);
    }
  };

  const handleTestGithubToken = async () => {
    if (!ghConfig.user.trim() || !ghConfig.repo.trim() || !ghConfig.token.trim()) {
      setErrors((prev) => ({
        ...prev,
        ...(ghConfig.user.trim() ? {} : { ghUser: t.errRequired }),
        ...(ghConfig.repo.trim() ? {} : { ghRepo: t.errRequired }),
        ...(ghConfig.token.trim() ? {} : { ghToken: t.errRequired }),
      }));
      if (!ghConfig.user.trim()) ghUserRef.current?.focus();
      else if (!ghConfig.repo.trim()) ghRepoRef.current?.focus();
      else ghTokenRef.current?.focus();
      return;
    }
    setVerifyingGh(true);
    setCloudFeedback(null);
    try {
      const res = await verifyGithubConnection(ghConfig);
      if (!res.ok) {
        const msg = res.error === 'SCOPE_MISSING' ? t.errTokenScopes : res.error || 'Connection failed';
        setCloudFeedback({ msg, type: 'err' });
        setCloudConnected(false);
        showToast(msg);
        return;
      }
      setCloudConnected(true);
      const okMsg = `${t.ghTestPassed} (${res.defaultBranch || 'main'})`;
      setCloudFeedback({ msg: okMsg, type: 'ok' });
      showToast(okMsg);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Network error';
      setCloudFeedback({ msg, type: 'err' });
      showToast(msg);
    } finally {
      setVerifyingGh(false);
    }
  };

  const fireBuildCompleteNotification = useCallback(
    (ok: boolean) => {
      const appTitle = project.appName.trim() || 'APK Studio App';
      const title = ok
        ? uiLang === 'ar'
          ? 'تم بناء APK بنجاح!'
          : 'APK Build Complete!'
        : uiLang === 'ar'
          ? 'فشل بناء التطبيق'
          : 'APK Build Failed';
      const msg = ok
        ? `${appTitle} (${project.verName})`
        : uiLang === 'ar'
          ? 'تحقق من سجل GitHub Actions'
          : 'Check GitHub Actions log for details';
      const bridge = (window as unknown as { AndroidBridge?: { showNotification?: (id: number, t: string, m: string, b: string) => void } })
        .AndroidBridge;
      if (bridge?.showNotification) {
        bridge.showNotification(2601, title, msg, `${title} — ${msg}`);
      } else if (typeof Notification !== 'undefined' && Notification.permission === 'granted') {
        try {
          new Notification(title, { body: msg });
        } catch {
          // ignore web notification errors
        }
      }
      showToast(`${title} ${msg}`);
    },
    [project.appName, project.verName, showToast, uiLang]
  );

  const handleVerifyAndSaveGitlab = async () => {
    if (!glConfig.projectId.trim() || !glConfig.token.trim()) {
      setErrors((prev) => ({
        ...prev,
        ...(glConfig.projectId.trim() ? {} : { glProject: t.errRequired }),
        ...(glConfig.token.trim() ? {} : { glToken: t.errRequired }),
      }));
      return;
    }
    setVerifyingGh(true);
    setCloudFeedback(null);
    try {
      const res = await verifyGitlabConnection(glConfig);
      if (!res.ok) {
        setCloudFeedback({ msg: res.error || 'GitLab connection failed', type: 'err' });
        setGlConnected(false);
        return;
      }
      localStorage.setItem(LS_GL_KEY, JSON.stringify(glConfig));
      setGlConnected(true);
      setCloudFeedback({
        msg: `${t.glConnected} (${res.defaultBranch || 'main'})`,
        type: 'ok',
      });
    } catch (err) {
      setCloudFeedback({ msg: err instanceof Error ? err.message : 'Network error', type: 'err' });
    } finally {
      setVerifyingGh(false);
    }
  };

  const handleBuildCloudApk = async () => {
    if (!validateForBuild(true, cloudProvider)) return;
    const appLabel = project.appName.trim() || project.packageId || 'APK Studio App';
    const repoOwner = cloudProvider === 'gitlab' ? glConfig.projectId.trim() : ghConfig.user.trim();
    const repoName = cloudProvider === 'gitlab' ? glConfig.projectId.trim() : ghConfig.repo.trim();
    const startedAt = Date.now();

    setBuilding(true);
    setBuildProgress(10);
    setBuildFeedback({ msg: t.stageUploading, type: 'info' });
    setBuildLinks(null);
    setLiveBuildState({
      polling: false,
      provider: cloudProvider,
      appName: appLabel,
      repoOwner,
      repoName,
      commitSha: '',
      status: 'queued',
      conclusion: null,
      startedAt,
      elapsedSec: 0,
      progressPercent: 10,
      currentStepLabel: t.stageUploading,
      releaseTag: '',
      workflowUrl: '',
      actionsUrl: '',
      installAsset: null,
    });

    window.setTimeout(() => {
      buildTrackerRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }, 90);

    if (typeof Notification !== 'undefined' && Notification.permission === 'default') {
      Notification.requestPermission().catch(() => {});
    }

    try {
      if (cloudProvider === 'gitlab') {
        localStorage.setItem(LS_GL_KEY, JSON.stringify(glConfig));
        const res = await pushGitlabBuildCommit(
          glConfig,
          project,
          zipEntries,
          zipEntryHtml,
          (pct, message) => {
            setBuildProgress(pct);
            setBuildFeedback({ msg: message, type: 'info' });
            setLiveBuildState((prev) =>
              prev
                ? {
                    ...prev,
                    progressPercent: Math.max(10, Math.min(25, Math.round(pct * 0.25))),
                    currentStepLabel: t.stageUploading,
                  }
                : prev
            );
          }
        );
        setBuildLinks({
          workflowUrl: res.pipelineUrl,
          actionsUrl: res.releasesUrl,
          commitSha: res.commitSha,
          provider: 'gitlab',
        });
        setBuildFeedback({
          msg: `GitLab CI/CD pipeline dispatched (${res.commitSha.slice(0, 7)})`,
          type: 'ok',
        });
        const activeNext: LiveBuildTrackerInternal = {
          polling: true,
          provider: 'gitlab',
          appName: appLabel,
          repoOwner,
          repoName,
          commitSha: res.commitSha,
          status: 'queued',
          conclusion: null,
          startedAt,
          elapsedSec: Math.max(0, Math.floor((Date.now() - startedAt) / 1000)),
          progressPercent: 28,
          currentStepLabel: t.stageQueued,
          releaseTag: '',
          workflowUrl: res.pipelineUrl,
          actionsUrl: res.releasesUrl,
          installAsset: null,
        };
        setLiveBuildState(activeNext);
        upsertBuildHistory({
          id: res.commitSha,
          appName: appLabel,
          repoName,
          provider: 'gitlab',
          status: 'queued',
          conclusion: null,
          createdAt: new Date(startedAt).toISOString(),
          progressPercent: 28,
          workflowUrl: res.pipelineUrl,
          commitSha: res.commitSha,
        });
      } else {
        localStorage.setItem(LS_GH_KEY, JSON.stringify(ghConfig));
        const res = await pushAtomicBuildCommit(
          ghConfig,
          project,
          zipEntries,
          zipEntryHtml,
          (pct, message) => {
            setBuildProgress(pct);
            setBuildFeedback({ msg: message, type: 'info' });
            setLiveBuildState((prev) =>
              prev
                ? {
                    ...prev,
                    progressPercent: Math.max(10, Math.min(25, Math.round(pct * 0.25))),
                    currentStepLabel: t.stageUploading,
                  }
                : prev
            );
          }
        );
        setBuildLinks({ ...res, provider: 'github' });
        setBuildFeedback({
          msg:
            uiLang === 'ar'
              ? `تم إرسال المشروع في Commit واحد (${res.commitSha.slice(0, 7)}) وبدء بناء GitHub Actions!`
              : `Pushed atomic commit (${res.commitSha.slice(0, 7)}) and triggered GitHub Actions!`,
          type: 'ok',
        });
        const activeNext: LiveBuildTrackerInternal = {
          polling: true,
          provider: 'github',
          appName: appLabel,
          repoOwner,
          repoName,
          commitSha: res.commitSha,
          status: 'queued',
          conclusion: null,
          startedAt,
          elapsedSec: Math.max(0, Math.floor((Date.now() - startedAt) / 1000)),
          progressPercent: 28,
          currentStepLabel: t.stageQueued,
          releaseTag: res.releaseTag,
          workflowUrl: res.workflowUrl,
          actionsUrl: res.actionsUrl,
          installAsset: null,
        };
        setLiveBuildState(activeNext);
        saveCloudSnapshot(project, `${repoOwner}/${repoName}`);
        upsertBuildHistory({
          id: res.commitSha,
          appName: appLabel,
          repoName: `${repoOwner}/${repoName}`,
          provider: 'github',
          status: 'queued',
          conclusion: null,
          createdAt: new Date(startedAt).toISOString(),
          progressPercent: 28,
          workflowUrl: res.workflowUrl,
          commitSha: res.commitSha,
        });
      }
      window.setTimeout(() => {
        buildTrackerRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }, 120);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Build dispatch failed';
      setBuildFeedback({ msg, type: 'err' });
      setLiveBuildState(null);
      setDetailedError({
        id: `gh_push_${Date.now()}`,
        source: 'github',
        title: t.errCardTitle,
        message: msg,
        tip:
          uiLang === 'ar'
            ? 'تحقق من صلاحيات التوكن (repo + workflow) واسم المستخدم والمستودع واتصال الإنترنت.'
            : 'Verify your token permissions (repo + workflow), owner/repo names, and network connection.',
      });
    } finally {
      setBuilding(false);
    }
  };

  const handleExportGradleZip = async () => {
    if (!validateForBuild(false)) return;
    try {
      const { fileName, sizeKb } = await exportGradleProjectZip(project, zipEntries, zipEntryHtml);
      setBuildFeedback({
        msg: `${t.toastZipReady} (${fileName} · ${sizeKb} KB)`,
        type: 'ok',
      });
      showToast(t.toastZipReady);
    } catch (err) {
      setBuildFeedback({ msg: err instanceof Error ? err.message : 'ZIP export failed', type: 'err' });
    }
  };

  const handleExportStandaloneHtml = () => {
    const htmlStr =
      project.builderMode === 'url'
        ? compileNoCodeToHtml({ ...project.noCode, type: 'website' }, project.brandColor, project.appName || 'App', uiLang)
        : compileToHtml(project.sourceLang, project.sourceCode, project.appName || 'App');
    const blob = new Blob([htmlStr], { type: 'text/html;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${(project.appName.trim() || 'app').replace(/[^a-zA-Z0-9_-]/g, '') || 'app'}.html`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
    showToast(t.toastHtmlSaved);
  };

  const refreshCloudApps = useCallback(async () => {
    if (!ghConfig.user.trim() || !ghConfig.repo.trim() || !ghConfig.token.trim()) return;
    setReleasesLoading(true);
    setReleasesError(null);
    try {
      const [list, runs] = await Promise.all([
        listGithubReleases(ghConfig),
        listGithubWorkflowRuns(ghConfig, 15).catch(() => []),
      ]);
      setReleases(list);
      if (runs.length > 0) {
        const fullRepo = `${ghConfig.user.trim()}/${ghConfig.repo.trim()}`;
        setBuildHistory((prev) => {
          const merged = [...prev];
          for (const r of runs) {
            const runTime = new Date(r.updated_at || r.created_at).getTime();
            const closestRel =
              r.conclusion === 'success'
                ? list.find((rel) => {
                    const hasApk = rel.assets?.some(
                      (a) => a.name.endsWith('.apk') || a.name.endsWith('.aab')
                    );
                    if (!hasApk || !rel.published_at) return false;
                    return Math.abs(new Date(rel.published_at).getTime() - runTime) < 12 * 60 * 1000;
                  }) || (r.id === runs[0]?.id ? list[0] : undefined)
                : undefined;
            const apkAsset = closestRel?.assets?.find(
              (a) => a.name.endsWith('.apk') || a.name.endsWith('.aab')
            );
            const idx = merged.findIndex(
              (x) => (r.head_sha && x.commitSha === r.head_sha) || String(x.id) === String(r.id)
            );
            const progressPercent =
              r.status === 'completed' ? 100 : r.status === 'in_progress' ? 68 : 28;
            if (idx >= 0) {
              merged[idx] = {
                ...merged[idx],
                id: r.id,
                status: r.status,
                conclusion: r.conclusion,
                progressPercent,
                workflowUrl: r.html_url || merged[idx].workflowUrl,
                ...(apkAsset && !merged[idx].downloadUrl
                  ? { assetName: apkAsset.name, downloadUrl: apkAsset.browser_download_url }
                  : {}),
              };
            } else {
              merged.push({
                id: r.id,
                appName: r.display_title || r.name || 'Android Build',
                repoName: fullRepo,
                provider: 'github',
                status: r.status,
                conclusion: r.conclusion,
                createdAt: r.created_at,
                progressPercent,
                workflowUrl: r.html_url,
                commitSha: r.head_sha,
                assetName: apkAsset?.name,
                downloadUrl: apkAsset?.browser_download_url,
              });
            }
          }
          return merged
            .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
            .slice(0, 25);
        });
      }
    } catch (err) {
      setReleasesError(err instanceof Error ? err.message : 'Failed loading releases');
    } finally {
      setReleasesLoading(false);
    }
  }, [ghConfig]);

  useEffect(() => {
    if (activeTab === 'apps') {
      refreshCloudApps();
    }
  }, [activeTab, refreshCloudApps]);

  // Live Cloud Build Tracker: 1s elapsed timer + 5s commitSha-matched polling (4s initial delay)
  const isPollingBuild = Boolean(liveBuildState?.polling);
  const activeBuildTag = liveBuildState?.releaseTag || '';
  const activeBuildSha = liveBuildState?.commitSha || '';
  const activeBuildProvider = liveBuildState?.provider || 'github';

  useEffect(() => {
    if (!isPollingBuild) return;

    const timerId = window.setInterval(() => {
      setLiveBuildState((prev) =>
        prev && prev.polling
          ? { ...prev, elapsedSec: Math.max(0, Math.floor((Date.now() - prev.startedAt) / 1000)) }
          : prev
      );
    }, 1000);

    const pollOnce = async () => {
      try {
        if (activeBuildProvider === 'gitlab') {
          const pipe = await fetchLatestGitlabPipeline(glConfig, activeBuildSha);
          if (!pipe) return;
          const st: 'queued' | 'in_progress' | 'completed' =
            pipe.status === 'success' || pipe.status === 'failed' || pipe.status === 'canceled'
              ? 'completed'
              : pipe.status === 'running'
                ? 'in_progress'
                : 'queued';
          if (st === 'completed') {
            const ok = pipe.status === 'success';
            const stepLbl = ok ? t.stageDone : t.ltDoneErr;
            setLiveBuildState((prev) =>
              prev
                ? {
                    ...prev,
                    polling: false,
                    status: 'completed',
                    conclusion: ok ? 'success' : 'failure',
                    progressPercent: 100,
                    currentStepLabel: stepLbl,
                    workflowUrl: pipe.web_url || prev.workflowUrl,
                  }
                : prev
            );
            upsertBuildHistory({
              id: activeBuildSha || Date.now(),
              appName: latestProjectRef.current.appName.trim() || 'GitLab Build',
              repoName: glConfig.projectId,
              provider: 'gitlab',
              status: 'completed',
              conclusion: ok ? 'success' : 'failure',
              createdAt: new Date().toISOString(),
              progressPercent: 100,
              workflowUrl: pipe.web_url,
              commitSha: activeBuildSha,
            });
            fireBuildCompleteNotification(ok);
          } else {
            const pct = st === 'in_progress' ? 68 : 28;
            const lbl = st === 'in_progress' ? t.stageCompiling : t.stageQueued;
            setLiveBuildState((prev) =>
              prev
                ? {
                    ...prev,
                    status: st,
                    progressPercent: pct,
                    currentStepLabel: lbl,
                    workflowUrl: pipe.web_url || prev.workflowUrl,
                  }
                : prev
            );
          }
          return;
        }

        const run = await fetchLatestWorkflowRun(ghConfig, activeBuildSha || undefined);
        if (!run) return;
        const st = (run.status === 'completed' || run.status === 'in_progress' ? run.status : 'queued') as
          | 'queued'
          | 'in_progress'
          | 'completed';

        if (st === 'completed') {
          const ok = run.conclusion === 'success';
          let installAsset: { assetName: string; downloadUrl: string; releaseUrl: string } | null = null;
          let errSum = '';
          if (ok) {
            saveCloudSnapshot(latestProjectRef.current);
            installAsset = await fetchLatestReleaseAsset(ghConfig, activeBuildTag);
            refreshCloudApps();
          } else {
            errSum = await fetchWorkflowRunErrorSummary(ghConfig, run.id);
          }
          const stepLbl = ok ? t.stageDone : t.ltDoneErr;
          setLiveBuildState((prev) =>
            prev
              ? {
                  ...prev,
                  polling: false,
                  runId: run.id,
                  status: 'completed',
                  conclusion: run.conclusion,
                  progressPercent: 100,
                  currentStepLabel: stepLbl,
                  workflowUrl: run.html_url || prev.workflowUrl,
                  installAsset,
                  errorSummary: errSum || undefined,
                }
              : prev
          );
          upsertBuildHistory({
            id: run.id,
            appName: latestProjectRef.current.appName.trim() || latestProjectRef.current.packageId || 'Android Build',
            repoName: `${ghConfig.user.trim()}/${ghConfig.repo.trim()}`,
            provider: 'github',
            status: 'completed',
            conclusion: run.conclusion,
            createdAt: run.updated_at || new Date().toISOString(),
            progressPercent: 100,
            workflowUrl: run.html_url,
            commitSha: run.head_sha,
            assetName: installAsset?.assetName,
            downloadUrl: installAsset?.downloadUrl,
            errorSummary: errSum || undefined,
          });
          if (!ok && errSum) {
            setDetailedError({
              id: `gh_run_${run.id}`,
              source: 'github',
              title: `${t.ltDoneErr} (#${run.id})`,
              message: errSum,
              tip:
                uiLang === 'ar'
                  ? 'افحص خطوة Gradle الفاشلة أو تأكد من صحة معرّف الحزمة وتوقيع Keystore.'
                  : 'Review the failed Gradle step or double-check your Package ID and Keystore credentials.',
              rawDetails: run.html_url,
            });
          }
          fireBuildCompleteNotification(ok);
        } else {
          const pct = st === 'in_progress' ? 68 : 28;
          const lbl = st === 'in_progress' ? t.stageCompiling : t.stageQueued;
          setLiveBuildState((prev) =>
            prev
              ? {
                  ...prev,
                  runId: run.id,
                  status: st,
                  progressPercent: pct,
                  currentStepLabel: lbl,
                  workflowUrl: run.html_url || prev.workflowUrl,
                }
              : prev
          );
          upsertBuildHistory({
            id: run.id,
            appName: latestProjectRef.current.appName.trim() || latestProjectRef.current.packageId || 'Android Build',
            repoName: `${ghConfig.user.trim()}/${ghConfig.repo.trim()}`,
            provider: 'github',
            status: st,
            conclusion: null,
            createdAt: run.updated_at || new Date().toISOString(),
            progressPercent: pct,
            workflowUrl: run.html_url,
            commitSha: run.head_sha,
          });
        }
      } catch {
        // transient network error, next 5s poll retries automatically
      }
    };

    const buildAgeMs = latestLiveBuildRef.current
      ? Date.now() - latestLiveBuildRef.current.startedAt
      : 0;
    const initialDelayMs = resumePollTick > 0 || buildAgeMs > 3500 ? 250 : 4000;
    const firstDelay = window.setTimeout(pollOnce, initialDelayMs);
    const pollId = window.setInterval(pollOnce, 5000);

    return () => {
      window.clearInterval(timerId);
      window.clearTimeout(firstDelay);
      window.clearInterval(pollId);
    };
  }, [
    isPollingBuild,
    resumePollTick,
    activeBuildTag,
    activeBuildSha,
    activeBuildProvider,
    ghConfig,
    glConfig,
    refreshCloudApps,
    fireBuildCompleteNotification,
    upsertBuildHistory,
    t.stageQueued,
    t.stageCompiling,
    t.stageDone,
    t.ltDoneErr,
    uiLang,
  ]);

  const handleLoadReleaseIntoStudio = (rel: GithubReleaseItem) => {
    const m = rel.meta;
    if (!m) return;
    setProject((prev) => ({
      ...prev,
      appId: m.appId || prev.appId,
      appName: m.appName || rel.name || prev.appName,
      packageId: m.packageId || prev.packageId,
      verName: m.versionName || prev.verName,
      verCode: (m.versionCode || prev.verCode) + 1,
      brandColor: m.themeColor || prev.brandColor,
      selectedSymbol: m.iconSymbol || prev.selectedSymbol,
      gradStyle: m.gradStyle || prev.gradStyle,
      orientation: m.orientation || prev.orientation,
      buildFormat: m.buildFormat || prev.buildFormat,
      enableSplash: m.enableSplash ?? prev.enableSplash,
      splashShowLogo: m.splashShowLogo ?? prev.splashShowLogo,
      splashBgColor: m.splashBgColor || prev.splashBgColor,
      enableActivationLock: m.enableActivationLock ?? prev.enableActivationLock,
      activationPin: m.activationPin || prev.activationPin,
      activationTitle: m.activationTitle || prev.activationTitle,
      activationMessage: m.activationMessage || prev.activationMessage,
      enableSupportBtn: m.enableSupportBtn ?? prev.enableSupportBtn,
      supportLabel: m.supportLabel || prev.supportLabel,
      supportUrl: m.supportUrl || prev.supportUrl,
      enablePullToRefresh: m.enablePullToRefresh ?? prev.enablePullToRefresh,
      enableOfflinePage: m.enableOfflinePage ?? prev.enableOfflinePage,
      enableWebPerms: m.enableWebPerms ?? prev.enableWebPerms,
      enableExternalLinks: m.enableExternalLinks ?? prev.enableExternalLinks,
      enableStatusBarColor: m.enableStatusBarColor ?? prev.enableStatusBarColor,
      enableFlagSecure: m.enableFlagSecure ?? prev.enableFlagSecure,
      fullScreen: m.fullScreen ?? prev.fullScreen,
      allowInternet: m.allowInternet ?? prev.allowInternet,
      enableMediaEngine: m.enableMediaEngine ?? prev.enableMediaEngine,
      enableBgService: m.enableBgService ?? prev.enableBgService,
      enableTflite: m.enableTflite ?? prev.enableTflite,
    }));
    setEditingLabel(`${m.appName || rel.name} (v${m.versionName || '1.0.0'})`);
    setActiveTab('studio');
    showToast(t.toastLoadedApp);
  };

  const handleQuickUpdateRelease = (rel: GithubReleaseItem) => {
    const m = rel.meta;
    const snap = loadCloudSnapshot(m?.packageId, m?.appId);
    const def = createDefaultProject();
    setProject((prev) => {
      const merged: StudioProjectState = {
        ...def,
        ...prev,
        ...(snap || {}),
        ...(m ? {
          appId: m.appId || snap?.appId || prev.appId,
          appName: m.appName || rel.name || snap?.appName || prev.appName,
          packageId: m.packageId || snap?.packageId || prev.packageId,
          brandColor: m.themeColor || snap?.brandColor || prev.brandColor,
          selectedSymbol: m.iconSymbol || snap?.selectedSymbol || prev.selectedSymbol,
          gradStyle: m.gradStyle || snap?.gradStyle || prev.gradStyle,
          orientation: m.orientation || snap?.orientation || prev.orientation,
          buildFormat: m.buildFormat || snap?.buildFormat || prev.buildFormat,
          enableSplash: m.enableSplash ?? snap?.enableSplash ?? prev.enableSplash,
          splashShowLogo: m.splashShowLogo ?? snap?.splashShowLogo ?? prev.splashShowLogo,
          splashBgColor: m.splashBgColor || snap?.splashBgColor || prev.splashBgColor,
        } : {
          appName: rel.name || rel.tag_name || prev.appName,
        }),
        verName: bumpPatchVersion(m?.versionName || snap?.verName || prev.verName),
        verCode: Math.max((m?.versionCode || snap?.verCode || prev.verCode) + 1, prev.verCode + 1),
        builderMode: 'code',
        sourceLang: snap?.sourceLang && snap.sourceLang !== 'demo' ? snap.sourceLang : 'html',
      };
      return merged;
    });
    setEditingLabel(`${m?.appName || rel.name || rel.tag_name} → v${bumpPatchVersion(m?.versionName || '1.0.0')}`);
    setActiveTab('studio');
    setHighlightUpload(true);
    setTimeout(() => {
      sourceSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 140);
    setTimeout(() => setHighlightUpload(false), 5000);
    showToast(t.toastQuickUpdate);
  };

  const handleDirectApkInstall = useCallback(
    (url: string, fileName: string) => {
      const bridge = (
        window as unknown as {
          AndroidBridge?: { downloadAndInstallApk?: (u: string, f: string) => void };
        }
      ).AndroidBridge;
      if (bridge?.downloadAndInstallApk) {
        setApkInstallStatus({ pct: 0, label: t.installingApk });
        bridge.downloadAndInstallApk(url, fileName || 'app-release.apk');
        return;
      }
      // Standard browser download fallback
      const a = document.createElement('a');
      a.href = url;
      a.download = fileName || 'app.apk';
      a.target = '_blank';
      a.rel = 'noreferrer';
      document.body.appendChild(a);
      a.click();
      a.remove();
    },
    [t.installingApk]
  );

  const handleSaveToVault = () => {
    const item: SavedVaultProject = {
      id: `vault_${Date.now()}`,
      label: project.appName.trim() || project.packageId,
      savedAt: new Date().toISOString(),
      project: JSON.parse(JSON.stringify(project)),
    };
    const next = [item, ...vaultItems].slice(0, 30);
    setVaultItems(next);
    try {
      localStorage.setItem(LS_VAULT_KEY, JSON.stringify(next));
    } catch {
      // ignore quota
    }
    showToast(t.toastVaultSaved);
  };

  const handleRestoreFromVault = (item: SavedVaultProject) => {
    const def = createDefaultProject();
    setProject({
      ...def,
      ...item.project,
      builderMode: normalizeBuilderMode(item.project.builderMode),
      noCode: { ...createDefaultNoCodeConfig(), ...(item.project.noCode || {}) },
      templateKey: normalizeTemplateKey(item.project.templateKey),
    });
    setVaultOpen(false);
    setActiveTab('studio');
    setPreviewNonce((n) => n + 1);
    showToast(t.toastVaultRestored);
  };

  const handleDeleteFromVault = (id: string) => {
    const next = vaultItems.filter((x) => x.id !== id);
    setVaultItems(next);
    try {
      localStorage.setItem(LS_VAULT_KEY, JSON.stringify(next));
    } catch {
      // ignore
    }
  };

  const handleSaveKeystoreToVault = (item: SavedKeystoreItem) => {
    const next = [item, ...keystoreVaultItems].slice(0, 30);
    setKeystoreVaultItems(next);
    try {
      localStorage.setItem(LS_KEYSTORE_VAULT_KEY, JSON.stringify(next));
    } catch {
      // ignore
    }
  };

  const handleDeleteKeystoreFromVault = (id: string) => {
    const next = keystoreVaultItems.filter((x) => x.id !== id);
    setKeystoreVaultItems(next);
    try {
      localStorage.setItem(LS_KEYSTORE_VAULT_KEY, JSON.stringify(next));
    } catch {
      // ignore
    }
  };

  const handleReplaceKeystoreVault = (next: SavedKeystoreItem[]) => {
    setKeystoreVaultItems(next);
    try {
      localStorage.setItem(LS_KEYSTORE_VAULT_KEY, JSON.stringify(next));
    } catch {
      // ignore
    }
  };

  const handleEmbedPrivacyHtml = (html: string) => {
    if (project.sourceLang === 'zip' && zipEntries) {
      const encoded = new TextEncoder().encode(html);
      setZipEntries((prev) => {
        const list = (prev || []).filter((x) => x.path.toLowerCase() !== 'privacy.html');
        return [...list, { path: 'privacy.html', data: encoded }];
      });
      showToast('privacy.html embedded in ZIP!');
      return;
    }
    const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'privacy.html';
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
    showToast(t.privacyDlHtml);
  };

  const handleDownloadSelfStandaloneHtml = () => {
    try {
      const isHosted =
        typeof window !== 'undefined' &&
        (window.location.protocol === 'http:' || window.location.protocol === 'https:') &&
        !window.location.pathname.endsWith('apk-studio-pro-v26.html');
      if (isHosted) {
        const a = document.createElement('a');
        a.href = '/apk-studio-pro-v26.html';
        a.download = 'apk-studio-pro-v27.html';
        document.body.appendChild(a);
        a.click();
        a.remove();
        return;
      }
    } catch {
      // fallback below
    }
    const docHtml = '<!doctype html>\n' + document.documentElement.outerHTML;
    const blob = new Blob([docHtml], { type: 'text/html;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'apk-studio-pro-v27.html';
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
    showToast(t.toastHtmlSaved);
  };

  const handleResetProject = () => {
    const fresh = createDefaultProject();
    setProject(fresh);
    setZipEntries(null);
    setIsViteZip(false);
    setEditingLabel(null);
    setSourceFeedback(null);
    setBuildFeedback(null);
    setBuildLinks(null);
    setLiveBuildState(null);
    setBuildProgress(null);
    setDetailedError(null);
    setErrors({});
    setPreviewNonce((n) => n + 1);
    showToast(uiLang === 'ar' ? 'تمت إعادة ضبط المشروع' : 'Project reset');
  };

  const handleExportProjectJson = () => {
    const payload = {
      version: 28,
      exportedAt: new Date().toISOString(),
      project,
    };
    const slug = (project.appName.trim() || 'apk-studio-v28').replace(/[^a-zA-Z0-9_-]/g, '') || 'apk-studio-v28';
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${slug}-backup-v28.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
    showToast(t.toastJsonExported);
  };

  const handleImportProjectJson = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    if (!f) return;
    try {
      const parsed = JSON.parse(await f.text());
      const stateObj = parsed?.project ? parsed.project : parsed;
      if (!stateObj || typeof stateObj !== 'object') throw new Error('Invalid JSON');
      setProject((prev) => ({
        ...createDefaultProject(),
        ...prev,
        ...stateObj,
        builderMode: normalizeBuilderMode(stateObj.builderMode),
        noCode: { ...createDefaultNoCodeConfig(), ...(stateObj.noCode || {}) },
        templateKey: normalizeTemplateKey(stateObj.templateKey),
      }));
      setDetailedError(null);
      setPreviewNonce((n) => n + 1);
      showToast(t.toastJsonImported);
    } catch (err) {
      const msg = err instanceof Error ? err.message : t.toastJsonBad;
      showToast(t.toastJsonBad);
      setDetailedError({
        id: `json_${Date.now()}`,
        source: 'json',
        title: t.toastJsonBad,
        message: msg,
        tip: buildFriendlyErrorTip('json', uiLang),
      });
    }
    e.target.value = '';
  };

  const handleViewBuildErrorDetails = useCallback(
    async (entry: CloudBuildHistoryEntry) => {
      let summary = entry.errorSummary || '';
      if (!summary && entry.provider === 'github' && typeof entry.id === 'number') {
        summary = await fetchWorkflowRunErrorSummary(ghConfig, entry.id);
      }
      const message = summary || `${t.ltDoneErr} (${entry.appName})`;
      setDetailedError({
        id: `hist_${entry.id}_${Date.now()}`,
        source: 'github',
        title: `${entry.appName} — ${t.statusFailed}`,
        message,
        tip:
          uiLang === 'ar'
            ? 'افحص خطوة Gradle الفاشلة أدناه أو تأكد من صحة كود المشروع ومعرّف الحزمة.'
            : 'Inspect the failed Gradle step details or verify your app code and package ID.',
        rawDetails: entry.workflowUrl,
      });
    },
    [ghConfig, t.ltDoneErr, t.statusFailed, uiLang]
  );

  const handleAutoFixWithAi = useCallback(
    (err: DetailedAppError) => {
      const locationPart = err.line ? ` at line ${err.line}${err.column ? `:${err.column}` : ''}` : '';
      const snippetPart = err.codeSnippet ? `\n\nCode context:\n${err.codeSnippet}` : '';
      const fixPrompt = `Fix this error (${err.source})${locationPart}: ${err.message}${snippetPart}\n\nKeep the existing design and features intact while repairing the bug cleanly.`;
      setDetailedError(null);
      setActiveTab('studio');
      setProject((prev) => ({ ...prev, builderMode: 'nocode' }));
      setPendingAiFixPrompt({ id: Date.now(), prompt: fixPrompt });
      window.setTimeout(() => {
        sourceSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 120);
    },
    []
  );

  const runPreviewWithSyntaxCheck = useCallback(() => {
    const syntax = checkEmbeddedJsSyntax(project.sourceLang, project.sourceCode);
    if (syntax) {
      setDetailedError({
        id: `ed_${Date.now()}`,
        source: 'editor',
        title: t.errCardTitle,
        message: syntax.message,
        line: syntax.line,
        column: syntax.col,
        tip: buildFriendlyErrorTip(syntax.message, uiLang),
        codeSnippet: extractCodeSnippet(project.sourceCode, syntax.line),
      });
    } else {
      setDetailedError(null);
    }
    setPreviewNonce((n) => n + 1);
    showToast(t.toastPreviewUpdated);
  }, [project.sourceCode, project.sourceLang, showToast, t.errCardTitle, t.toastPreviewUpdated, uiLang]);

  const tourSteps: TourStepConfig[] = useMemo(() => {
    if (project.builderMode === 'url') {
      return [
        { id: 'url-input', tourTarget: 'tour-url-input', title: t.tourUrlS1Title, description: t.tourUrlS1Desc },
        { id: 'url-webview', tourTarget: 'tour-url-webview-opts', title: t.tourUrlS2Title, description: t.tourUrlS2Desc },
        { id: 'url-name', tourTarget: 'tour-app-name', title: t.tourUrlS3Title, description: t.tourUrlS3Desc },
        { id: 'url-icon', tourTarget: 'tour-app-icon', title: t.tourUrlS4Title, description: t.tourUrlS4Desc },
        { id: 'url-preview', tourTarget: 'tour-preview', title: t.tourUrlS5Title, description: t.tourUrlS5Desc },
        { id: 'url-cloud', tourTarget: 'tour-cloud-build', title: t.tourUrlS6Title, description: t.tourUrlS6Desc },
      ];
    }
    if (project.builderMode === 'code') {
      return [
        { id: 'code-editor', tourTarget: 'tour-code-editor', title: t.tourCodeS1Title, description: t.tourCodeS1Desc },
        { id: 'code-diag', tourTarget: 'tour-autodetect', title: t.tourCodeS2Title, description: t.tourCodeS2Desc },
        { id: 'code-identity', tourTarget: 'tour-identity', title: t.tourCodeS3Title, description: t.tourCodeS3Desc },
        { id: 'code-preview', tourTarget: 'tour-preview', title: t.tourCodeS4Title, description: t.tourCodeS4Desc },
        { id: 'code-cloud', tourTarget: 'tour-cloud-build', title: t.tourCodeS5Title, description: t.tourCodeS5Desc },
      ];
    }
    return [
      { id: 'nc-prompt', tourTarget: 'tour-ai-prompt', title: t.tourNcPromptTitle, description: t.tourNcPromptDesc },
      { id: 'nc-key', tourTarget: 'tour-gemini-key', title: t.tourS2Title, description: t.tourS2Desc },
      { id: 'nc-name', tourTarget: 'tour-app-name', title: t.tourS3Title, description: t.tourS3Desc },
      { id: 'nc-icon', tourTarget: 'tour-app-icon', title: t.tourS4Title, description: t.tourS4Desc },
      { id: 'nc-autodetect', tourTarget: 'tour-autodetect', title: t.tourS5Title, description: t.tourS5Desc },
      { id: 'nc-preview', tourTarget: 'tour-preview', title: t.tourS6Title, description: t.tourS6Desc },
      { id: 'nc-cloud', tourTarget: 'tour-cloud-build', title: t.tourS7Title, description: t.tourS7Desc },
    ];
  }, [project.builderMode, t]);

  const handleTourStepChange = useCallback(
    (nextStep: number) => {
      const maxIdx = Math.max(0, tourSteps.length - 1);
      const bounded = Math.max(0, Math.min(maxIdx, nextStep));
      setTourStep(bounded);
      const target = tourSteps[bounded]?.tourTarget;
      if (target === 'tour-preview') {
        if (typeof window !== 'undefined' && window.innerWidth < 1024) {
          setActiveTab('preview');
        }
      } else if (target === 'tour-autodetect' || target === 'tour-url-webview-opts') {
        setActiveTab('studio');
        setAccNative(true);
      } else if (target === 'tour-cloud-build') {
        setActiveTab('studio');
        setAccCloud(true);
      } else if (target === 'tour-code-editor') {
        setActiveTab('studio');
        setEditorOpen(true);
      } else {
        setActiveTab('studio');
      }
    },
    [tourSteps]
  );

  const handleSwitchBuilderMode = useCallback(
    (nextMode: 'nocode' | 'url' | 'code') => {
      if (nextMode === 'nocode') {
        const compiled = compileNoCodeToHtml(
          project.noCode,
          project.brandColor,
          project.appName,
          uiLang
        );
        setProject((prev) => ({
          ...prev,
          builderMode: 'nocode',
          sourceLang: 'html',
          sourceCode: compiled,
        }));
      } else {
        updateProject('builderMode', nextMode);
      }
      if (nextMode === 'code') {
        setEditorOpen(true);
      }
      setPreviewNonce((n) => n + 1);
      if (tourOpen) {
        setActiveTab('studio');
        setTourStep(0);
      }
    },
    [project.appName, project.brandColor, project.noCode, tourOpen, uiLang, updateProject]
  );

  const startBeginnerTour = useCallback(() => {
    setTourOpen(true);
    handleTourStepChange(0);
  }, [handleTourStepChange]);

  const activeBuildPayload: ActiveCloudBuildState | null = useMemo(() => {
    if (!liveBuildState) return null;
    return {
      repoOwner: liveBuildState.repoOwner,
      repoName: liveBuildState.repoName,
      appName: liveBuildState.appName,
      startTime: liveBuildState.startedAt,
      runId: liveBuildState.runId,
      commitSha: liveBuildState.commitSha,
      status: liveBuildState.status,
      conclusion: liveBuildState.conclusion,
      progressPercent: liveBuildState.progressPercent,
      currentStepLabel: liveBuildState.currentStepLabel,
      provider: liveBuildState.provider,
      workflowUrl: liveBuildState.workflowUrl,
      actionsUrl: liveBuildState.actionsUrl,
      releaseTag: liveBuildState.releaseTag,
      installAsset: liveBuildState.installAsset,
      errorSummary: liveBuildState.errorSummary,
    };
  }, [liveBuildState]);

  const dropLabel = useMemo(() => {
    if (project.sourceLang === 'js') return t.dropJs;
    if (project.sourceLang === 'py') return t.dropPy;
    if (project.sourceLang === 'md') return t.dropMd;
    if (project.sourceLang === 'zip') return t.dropZip;
    return t.dropHtml;
  }, [project.sourceLang, t]);

  const inputCls =
    'w-full min-w-0 px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/15 transition-colors';

  const errInputCls = 'border-rose-500 dark:border-rose-500 ring-2 ring-rose-500/25 animate-pulse';

  const toggleRows: Array<{
    key: keyof StudioProjectState;
    title: string;
    desc: string;
  }> = [
    { key: 'enableBiometricLock', title: t.togBiometricTitle, desc: t.togBiometricDesc },
    { key: 'enableSmartCache', title: t.togSmartCacheTitle, desc: t.togSmartCacheDesc },
    { key: 'enablePullToRefresh', title: t.togPtrTitle, desc: t.togPtrDesc },
    { key: 'enableOfflinePage', title: t.togOfflineTitle, desc: t.togOfflineDesc },
    { key: 'enableWebPerms', title: t.togWebPermsTitle, desc: t.togWebPermsDesc },
    { key: 'enableExternalLinks', title: t.togExtLinksTitle, desc: t.togExtLinksDesc },
    { key: 'enableStatusBarColor', title: t.togStatusBarTitle, desc: t.togStatusBarDesc },
    { key: 'enableFlagSecure', title: t.togFlagSecureTitle, desc: t.togFlagSecureDesc },
    { key: 'fullScreen', title: t.togFullscreenTitle, desc: t.togFullscreenDesc },
    { key: 'allowInternet', title: t.togInternetTitle, desc: t.togInternetDesc },
    { key: 'enableMediaEngine', title: t.togMediaTitle, desc: t.togMediaDesc },
    { key: 'enableBgService', title: t.togBgTitle, desc: t.togBgDesc },
    { key: 'enableTflite', title: t.togAiTitle, desc: t.togAiDesc },
  ];

  return (
    <div
      className={`min-h-screen max-w-[100vw] overflow-x-hidden bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 transition-colors ${
        keyboardPad ? 'pb-72' : 'pb-28 lg:pb-10'
      }`}
    >
      <OnboardingCharterModal
        open={onboardingOpen}
        onClose={() => {
          try {
            localStorage.setItem(LS_ONBOARDED_KEY, '1');
          } catch {}
          setOnboardingOpen(false);
        }}
        onComplete={() => {
          try {
            localStorage.setItem(LS_ONBOARDED_KEY, '1');
          } catch {}
          setOnboardingOpen(false);
        }}
        labels={{
          title: t.onboardingTitle,
          subtitle: t.onboardingSub,
          feat1Title: t.feat1Title,
          feat1Desc: t.feat1Desc,
          feat2Title: t.feat2Title,
          feat2Desc: t.feat2Desc,
          feat3Title: t.feat3Title,
          feat3Desc: t.feat3Desc,
          charterTitle: t.charterTitle,
          charterText: t.charterText,
          charterBtn: t.charterBtn,
          skip: t.charterSkip,
          next: t.nextSlide,
        }}
      />

      <BeginnerWalkthroughOverlay
        open={tourOpen}
        steps={tourSteps}
        activeStep={Math.min(tourStep, Math.max(0, tourSteps.length - 1))}
        layoutKey={`${project.builderMode}-${activeTab}-${project.sourceLang}-${accNative}-${accCloud}-${editorOpen}`}
        onStepChange={handleTourStepChange}
        onClose={() => setTourOpen(false)}
        dir={uiLang === 'ar' || uiLang === 'ur' ? 'rtl' : 'ltr'}
        labels={{
          prev: t.tourPrev,
          next: t.tourNext,
          autoPlay: t.tourAuto,
          pauseAuto: t.tourPause,
          finish: t.tourFinish,
        }}
      />

      <InteractiveVideoGuideModal
        open={videoGuideOpen}
        initialTopic={videoGuideTopic}
        uiLang={uiLang}
        onClose={() => setVideoGuideOpen(false)}
        labels={{
          title: t.vgTitle,
          subtitle: t.vgSubtitle,
          tab1: t.vgTab1,
          tab2: t.vgTab2,
          play: t.vgPlay,
          pause: t.vgPause,
          replay: t.vgReplay,
          voiceOn: t.vgVoiceOn,
          voiceOff: t.vgVoiceOff,
          voiceSelectLbl: t.vgVoiceSelectLbl,
          voiceAutoMale: t.vgVoiceAutoMale,
          stepLbl: t.vgStepLbl,
          v1Steps: [t.vg1S1, t.vg1S2, t.vg1S3, t.vg1S4, t.vg1S5, t.vg1S6, t.vg1S7],
          v2Steps: [t.vg2S1, t.vg2S2, t.vg2S3, t.vg2S4, t.vg2S5, t.vg2S6, t.vg2S7, t.vg2S8],
        }}
      />

      <PrivacyPolicyModal
        open={privacyOpen}
        onClose={() => setPrivacyOpen(false)}
        project={project}
        uiLang={uiLang}
        onEmbedPrivacyHtml={handleEmbedPrivacyHtml}
        onToast={showToast}
        labels={{
          title: t.privacyTitle,
          body: t.privacyBody,
          genTitle: t.privacyGenTitle,
          genDesc: t.privacyGenDesc,
          devEmailLbl: t.privacyDevEmailLbl,
          genBtn: t.privacyGenBtn,
          copyHtml: t.privacyCopyHtml,
          dlHtml: t.privacyDlHtml,
          embedApp: t.privacyEmbedApp,
        }}
      />

      <KeystoreVaultModal
        open={keystoreVaultOpen}
        onClose={() => setKeystoreVaultOpen(false)}
        items={keystoreVaultItems}
        project={project}
        onSaveCurrent={handleSaveKeystoreToVault}
        onApplyItem={(it) => {
          setProject((prev) => ({
            ...prev,
            ksKeyAlias: it.ksKeyAlias,
            ksStorePass: it.ksStorePass,
            ksKeyPass: it.ksKeyPass,
            keystoreBase64: it.keystoreBase64,
          }));
          setKeystoreVaultOpen(false);
          showToast(t.ksVaultApply);
        }}
        onDeleteItem={handleDeleteKeystoreFromVault}
        onReplaceAll={handleReplaceKeystoreVault}
        onGenerateStrongCreds={(alias, storePass, keyPass) => {
          setProject((prev) => ({
            ...prev,
            ksKeyAlias: alias,
            ksStorePass: storePass,
            ksKeyPass: keyPass,
          }));
        }}
        onToast={showToast}
        labels={{
          title: t.ksVaultTitle,
          subtitle: t.ksVaultSubtitle,
          generate: t.ksVaultGenerate,
          save: t.ksVaultSave,
          exportEnc: t.ksVaultExportEnc,
          importEnc: t.ksVaultImportEnc,
          dlTxt: t.ksVaultDlTxt,
          empty: t.ksVaultEmpty,
          apply: t.ksVaultApply,
          del: t.vaultDelete,
        }}
      />

      <VaultModal
        open={vaultOpen}
        items={vaultItems}
        onClose={() => setVaultOpen(false)}
        onSaveNow={handleSaveToVault}
        onRestore={handleRestoreFromVault}
        onDelete={handleDeleteFromVault}
        labels={{
          title: t.vaultTitle,
          subtitle: t.vaultSubtitle,
          saveNow: t.vaultSaveNow,
          empty: t.vaultEmpty,
          restore: t.vaultRestore,
          delete: t.vaultDelete,
        }}
      />

      <ColorPickerModal
        open={colorModalTarget !== null}
        initialColor={colorModalTarget === 'splash' ? project.splashBgColor : project.brandColor}
        title={t.cpTitle}
        applyLabel={t.cpApply}
        onApply={(hex) => {
          if (colorModalTarget === 'splash') updateProject('splashBgColor', hex);
          else updateProject('brandColor', hex);
        }}
        onClose={() => setColorModalTarget(null)}
        onToast={showToast}
      />

      <input
        ref={importJsonRef}
        type="file"
        accept=".json,application/json"
        onChange={handleImportProjectJson}
        className="opacity-0 w-0 h-0 absolute pointer-events-none"
      />
      {/* Top Edge Toast Overlay (never blocks phone preview or clips on mobile) */}
      {toasts.length > 0 && (
        <div className="fixed top-[max(4rem,calc(env(safe-area-inset-top,0px)+3.75rem))] left-1/2 -translate-x-1/2 z-[80] flex flex-col gap-2 w-[min(94vw,420px)] pointer-events-none px-1">
          {toasts.map((item) => (
            <div
              key={item.id}
              className="px-4 py-3 rounded-2xl bg-slate-900/95 dark:bg-slate-800/95 backdrop-blur-md text-white border border-slate-700/90 shadow-2xl text-xs font-semibold text-center leading-relaxed break-words whitespace-normal"
            >
              {item.text}
            </div>
          ))}
        </div>
      )}

      {/* Clean Mobile-First Top Navigation Bar */}
      <header className="sticky top-0 z-40 w-full max-w-[100vw] border-b border-slate-200 dark:border-slate-800 bg-white/90 dark:bg-slate-950/90 backdrop-blur-md">
        <div className="max-w-[1280px] mx-auto px-3 sm:px-4 lg:px-6 h-14 flex items-center justify-between gap-2 sm:gap-4">
          <div className="flex items-center gap-2 min-w-0">
            <div
              style={{ backgroundColor: project.brandColor }}
              className="w-8 h-8 rounded-lg text-white flex items-center justify-center shrink-0 shadow-sm"
            >
              <Smartphone className="w-4 h-4" />
            </div>
            <span className="text-sm sm:text-base font-bold tracking-tight text-slate-900 dark:text-slate-100 leading-tight">
              APK Studio Pro
            </span>
            <span className="shrink-0 text-[10.5px] font-extrabold px-2 py-0.5 rounded-full bg-indigo-500/15 text-indigo-600 dark:text-indigo-400 border border-indigo-500/25">
              v28
            </span>
          </div>

          <nav className="hidden lg:flex items-center gap-6 text-sm font-medium shrink-0">
            <button
              type="button"
              onClick={() => setActiveTab('studio')}
              className={`py-1 border-b-2 transition-colors shrink-0 cursor-pointer ${
                activeTab === 'studio'
                  ? 'border-indigo-600 text-slate-900 dark:text-white font-semibold'
                  : 'border-transparent text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
              }`}
            >
              {t.tabStudio}
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('apps')}
              className={`py-1 border-b-2 transition-colors shrink-0 cursor-pointer ${
                activeTab === 'apps'
                  ? 'border-indigo-600 text-slate-900 dark:text-white font-semibold'
                  : 'border-transparent text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
              }`}
            >
              {t.tabApps}
            </button>
          </nav>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <div ref={langDropdownRef} className="relative shrink-0">
              <button
                type="button"
                onClick={() => setLangDropdownOpen((o) => !o)}
                aria-haspopup="true"
                aria-expanded={langDropdownOpen}
                className="h-9 px-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-900 text-xs font-bold text-slate-700 dark:text-slate-200 hover:border-indigo-500 transition-colors cursor-pointer inline-flex items-center gap-1.5"
              >
                <span>{LANGUAGES.find((l) => l.code === uiLang)?.native || 'English'}</span>
                <ChevronDown className="w-3.5 h-3.5 opacity-70" />
              </button>

              {langDropdownOpen && (
                <div className="absolute end-0 top-[calc(100%+8px)] w-48 z-50 rounded-2xl border border-slate-200/90 dark:border-slate-700/80 bg-white/95 dark:bg-slate-900/95 backdrop-blur-xl shadow-2xl p-1.5">
                  {LANGUAGES.map((l) => (
                    <button
                      key={l.code}
                      type="button"
                      onClick={() => {
                        setUiLang(l.code);
                        setLangDropdownOpen(false);
                      }}
                      className={`w-full text-start px-3 py-2 rounded-xl text-xs font-semibold flex items-center justify-between transition-colors cursor-pointer ${
                        uiLang === l.code
                          ? 'bg-indigo-600 text-white font-bold'
                          : 'text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
                      }`}
                    >
                      <span>{l.native}</span>
                      <span className="opacity-70 text-[10px]">{l.label}</span>
                    </button>
                  ))}
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={startBeginnerTour}
              aria-label={t.tourHeaderBtn}
              title={t.tourBtn}
              className="h-9 px-2.5 rounded-xl border border-amber-500/40 bg-amber-500/15 text-amber-700 dark:text-amber-300 hover:bg-amber-500/25 transition-colors flex items-center justify-center gap-1 cursor-pointer shrink-0 text-xs font-bold"
            >
              <Compass className="w-4 h-4 shrink-0" />
              <span className="hidden md:inline">{t.tourHeaderBtn}</span>
            </button>

            <button
              type="button"
              onClick={() => openVideoGuide('gemini')}
              aria-label={t.menuVideoGuide}
              title={t.menuVideoGuide}
              className="h-9 px-2.5 rounded-xl border border-indigo-500/35 bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 hover:bg-indigo-500/20 transition-colors flex items-center justify-center gap-1.5 cursor-pointer shrink-0 text-xs font-bold"
            >
              <PlayCircle className="w-4 h-4 shrink-0" />
              <span className="hidden sm:inline">{t.vgWatchShort}</span>
            </button>

            <button
              type="button"
              onClick={toggleThemeManual}
              aria-label={isDark ? t.menuThemeLight : t.menuThemeDark}
              title={isDark ? t.menuThemeLight : t.menuThemeDark}
              className="h-9 w-9 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:border-indigo-500 transition-colors flex items-center justify-center cursor-pointer shrink-0"
            >
              {isDark ? <Sun className="w-4 h-4 text-amber-400" /> : <Moon className="w-4 h-4 text-slate-600" />}
            </button>

            <div ref={moreMenuRef} className="relative shrink-0">
              <button
                type="button"
                onClick={() => setMoreMenuOpen((o) => !o)}
                aria-haspopup="menu"
                aria-expanded={moreMenuOpen}
                aria-label={t.menuMoreActions}
                title={t.menuMoreActions}
                className={`h-9 w-9 rounded-xl border bg-slate-100/90 dark:bg-slate-900/90 backdrop-blur-md text-slate-700 dark:text-slate-200 flex items-center justify-center transition-colors cursor-pointer shrink-0 ${
                  moreMenuOpen
                    ? 'border-indigo-500 ring-2 ring-indigo-500/20'
                    : 'border-slate-200 dark:border-slate-800 hover:border-indigo-500'
                }`}
              >
                <MoreVertical className="w-4 h-4" />
              </button>

              {moreMenuOpen && (
                <div
                  role="menu"
                  className="absolute end-0 top-[calc(100%+8px)] w-64 max-w-[calc(100vw-24px)] z-50 rounded-2xl border border-slate-200/90 dark:border-slate-700/80 bg-white/95 dark:bg-slate-900/95 backdrop-blur-xl shadow-2xl p-1.5"
                >
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      toggleThemeManual();
                      setMoreMenuOpen(false);
                    }}
                    className="w-full flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-indigo-500/10 hover:text-indigo-600 dark:hover:text-indigo-400 transition-colors cursor-pointer text-start"
                  >
                    {isDark ? <Sun className="w-4 h-4 shrink-0" /> : <Moon className="w-4 h-4 shrink-0" />}
                    <span>{isDark ? t.menuThemeLight : t.menuThemeDark}</span>
                  </button>

                  <div className="my-1 border-t border-slate-200/80 dark:border-slate-800" />

                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      handleSaveToVault();
                      setMoreMenuOpen(false);
                    }}
                    className="w-full flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-indigo-500/10 hover:text-indigo-600 dark:hover:text-indigo-400 transition-colors cursor-pointer text-start"
                  >
                    <Save className="w-4 h-4 shrink-0" />
                    <span>{t.btnSaveProject}</span>
                  </button>

                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setMoreMenuOpen(false);
                      setVaultOpen(true);
                    }}
                    className="w-full flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-indigo-500/10 hover:text-indigo-600 dark:hover:text-indigo-400 transition-colors cursor-pointer text-start"
                  >
                    <Archive className="w-4 h-4 shrink-0" />
                    <span>
                      {t.btnSavedProjects} ({vaultItems.length})
                    </span>
                  </button>

                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setMoreMenuOpen(false);
                      setKeystoreVaultOpen(true);
                    }}
                    className="w-full flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-indigo-500/10 hover:text-indigo-600 dark:hover:text-indigo-400 transition-colors cursor-pointer text-start"
                  >
                    <KeyRound className="w-4 h-4 shrink-0" />
                    <span>{t.ksVaultBtn}</span>
                  </button>

                  <div className="my-1 border-t border-slate-200/80 dark:border-slate-800" />

                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      handleExportProjectJson();
                      setMoreMenuOpen(false);
                    }}
                    className="w-full flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-indigo-500/10 hover:text-indigo-600 dark:hover:text-indigo-400 transition-colors cursor-pointer text-start"
                  >
                    <Download className="w-4 h-4 shrink-0" />
                    <span>{t.menuExpJson}</span>
                  </button>

                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setMoreMenuOpen(false);
                      importJsonRef.current?.click();
                    }}
                    className="w-full flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-indigo-500/10 hover:text-indigo-600 dark:hover:text-indigo-400 transition-colors cursor-pointer text-start"
                  >
                    <Upload className="w-4 h-4 shrink-0" />
                    <span>{t.menuImpJson}</span>
                  </button>

                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setMoreMenuOpen(false);
                      handleDownloadSelfStandaloneHtml();
                    }}
                    className="w-full flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:bg-indigo-500/10 transition-colors cursor-pointer text-start"
                  >
                    <FileCode2 className="w-4 h-4 shrink-0" />
                    <span>{t.menuSaveHtml.replace('v26', 'v27')}</span>
                  </button>

                  <div className="my-1 border-t border-slate-200/80 dark:border-slate-800" />

                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setMoreMenuOpen(false);
                      setPrivacyOpen(true);
                    }}
                    className="w-full flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-xs font-semibold text-emerald-600 dark:text-emerald-400 hover:bg-emerald-500/10 transition-colors cursor-pointer text-start"
                  >
                    <ShieldCheck className="w-4 h-4 shrink-0" />
                    <span>{t.menuPrivacy}</span>
                  </button>

                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setMoreMenuOpen(false);
                      openVideoGuide('gemini');
                    }}
                    className="w-full flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:bg-indigo-500/10 transition-colors cursor-pointer text-start"
                  >
                    <PlayCircle className="w-4 h-4 shrink-0" />
                    <span>{t.menuVideoGuide}</span>
                  </button>

                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setMoreMenuOpen(false);
                      setOnboardingOpen(true);
                    }}
                    className="w-full flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-indigo-500/10 transition-colors cursor-pointer text-start"
                  >
                    <Sparkles className="w-4 h-4 shrink-0" />
                    <span>{t.menuCharter}</span>
                  </button>

                  <div className="my-1 border-t border-slate-200/80 dark:border-slate-800" />

                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      handleResetProject();
                      setMoreMenuOpen(false);
                    }}
                    className="w-full flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-xs font-semibold text-rose-600 dark:text-rose-400 hover:bg-rose-500/10 transition-colors cursor-pointer text-start"
                  >
                    <RotateCcw className="w-4 h-4 shrink-0" />
                    <span>{t.resetProject}</span>
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      </header>

      {/* Main Workspace */}
      <main className="max-w-[1280px] mx-auto px-3 sm:px-4 lg:px-6 pt-5">
        <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1.3fr)_320px] gap-6 items-start">
          {/* Left Workspace Column */}
          <div className="min-w-0 space-y-4">
            {detailedError && (
              <ErrorDiagnosticsCard
                error={detailedError}
                onDismiss={() => setDetailedError(null)}
                onAutoFixWithAi={handleAutoFixWithAi}
                labels={{
                  cardTitle: t.errCardTitle,
                  lineLbl: t.errLineLbl,
                  tipLbl: t.errTipLbl,
                  copyReport: t.errCopyReport,
                  copied: t.errReportCopied,
                  autoFixAi: t.errAutoFixAi,
                  dismiss: t.errDismiss,
                  rawToggle: t.errRawToggle,
                }}
              />
            )}

            {activeTab === 'apps' ? (
              <CloudAppsPanel
                ghConfig={ghConfig}
                releases={releases}
                loading={releasesLoading}
                error={releasesError}
                activeBuild={activeBuildPayload}
                buildHistory={buildHistory}
                elapsedSeconds={liveBuildState?.elapsedSec ?? 0}
                onRefresh={refreshCloudApps}
                onLoadRelease={handleLoadReleaseIntoStudio}
                onQuickUpdate={handleQuickUpdateRelease}
                onInstallApk={handleDirectApkInstall}
                onViewErrorDetails={handleViewBuildErrorDetails}
                labels={{
                  title: t.secApps,
                  refresh: t.btnRefreshApps,
                  placeholder: t.appsPlaceholder,
                  empty: t.appsEmpty,
                  loadToEdit: t.loadToEdit,
                  quickUpdate: t.quickUpdate,
                  viewRelease: t.viewRelease,
                  downloadAsset: t.downloadAsset,
                  shareInstalledApps: t.shareInstalledApps,
                  installedAppsTitle: t.installedAppsTitle,
                  shareApk: t.shareApk,
                  browserInstalledNotice: t.browserInstalledNotice,
                  searchAppsPh: t.searchAppsPh,
                  activeTrackerTitle: t.activeTrackerTitle,
                  historyLogTitle: t.historyLogTitle,
                  historyEmpty: t.historyEmpty,
                  statusSucceeded: t.statusSucceeded,
                  statusInProgress: t.statusInProgress,
                  statusFailed: t.statusFailed,
                  viewErrorDetails: t.viewErrorDetails,
                  downloadApkBtn: t.downloadApkBtn,
                  elapsedLbl: t.elapsedLbl,
                }}
              />
            ) : activeTab === 'studio' ? (
              <div className="space-y-5">
                {/* Prominent Beginner Interactive Live Walkthrough Banner */}
                <button
                  type="button"
                  onClick={startBeginnerTour}
                  className="w-full p-3.5 sm:p-4 rounded-2xl border border-indigo-400/50 bg-gradient-to-r from-indigo-600 via-violet-600 to-emerald-600 hover:brightness-110 text-white shadow-lg shadow-indigo-600/20 flex items-center justify-between gap-3 text-start transition-all cursor-pointer ring-2 ring-indigo-500/20"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="w-9 h-9 rounded-xl bg-white/15 backdrop-blur-sm flex items-center justify-center shrink-0">
                      <Compass className="w-5 h-5 text-amber-300 animate-pulse" />
                    </span>
                    <span className="text-xs sm:text-sm font-extrabold leading-snug break-words">
                      {t.tourBtn}
                    </span>
                  </div>
                  <span className="px-2.5 py-1 rounded-lg bg-white/20 text-[11px] font-extrabold shrink-0">
                    {t.tourNext}
                  </span>
                </button>

                {editingLabel && (
                  <div className="flex items-center justify-between gap-3 flex-wrap px-4 py-3 rounded-xl border border-amber-500/35 bg-amber-500/10 text-amber-700 dark:text-amber-300 text-xs font-semibold">
                    <span>
                      {t.editingPrefix} {editingLabel}
                    </span>
                    <button
                      type="button"
                      onClick={handleResetProject}
                      className="px-3 py-1 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100 cursor-pointer"
                    >
                      {t.newApp}
                    </button>
                  </div>
                )}

                {/* Top Studio Mode Switcher + Vault Quick Actions */}
                <div
                  data-tour-id="tour-source"
                  className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2.5"
                >
                  <div className="grid grid-cols-3 gap-1.5 p-1 rounded-xl bg-slate-100 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 flex-1">
                    <button
                      type="button"
                      onClick={() => handleSwitchBuilderMode('nocode')}
                      className={`py-2 px-2 sm:px-3 rounded-lg text-[11px] sm:text-xs font-extrabold flex items-center justify-center gap-1 text-center leading-tight transition-all cursor-pointer ${
                        project.builderMode === 'nocode'
                          ? 'bg-indigo-600 text-white shadow-sm'
                          : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                      }`}
                    >
                      <Sparkles className="w-3.5 h-3.5 shrink-0" />
                      <span>{t.modeNoCode}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleSwitchBuilderMode('url')}
                      className={`py-2 px-2 sm:px-3 rounded-lg text-[11px] sm:text-xs font-extrabold flex items-center justify-center gap-1 text-center leading-tight transition-all cursor-pointer ${
                        project.builderMode === 'url'
                          ? 'bg-emerald-600 text-white shadow-sm'
                          : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                      }`}
                    >
                      <Globe className="w-3.5 h-3.5 shrink-0" />
                      <span>{t.modeUrl}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleSwitchBuilderMode('code')}
                      className={`py-2 px-2 sm:px-3 rounded-lg text-[11px] sm:text-xs font-extrabold flex items-center justify-center gap-1 text-center leading-tight transition-all cursor-pointer ${
                        project.builderMode === 'code'
                          ? 'bg-slate-900 dark:bg-indigo-600 text-white shadow-sm'
                          : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                      }`}
                    >
                      <Code2 className="w-3.5 h-3.5 shrink-0" />
                      <span>{t.modeCode}</span>
                    </button>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={handleSaveToVault}
                      className="flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-bold text-slate-700 dark:text-slate-200 hover:border-indigo-500 cursor-pointer"
                    >
                      <Save className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                      <span>{t.btnSaveProject}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setVaultOpen(true)}
                      className="flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-bold text-slate-700 dark:text-slate-200 hover:border-indigo-500 cursor-pointer"
                    >
                      <Archive className="w-3.5 h-3.5 text-indigo-500 shrink-0" />
                      <span>
                        {t.btnSavedProjects} ({vaultItems.length})
                      </span>
                    </button>
                  </div>
                </div>

                {/* STEP 1 (TOP): No-Code Visual Builder OR Website->APK OR Source Code Editor */}
                <section
                  ref={sourceSectionRef}
                  className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5"
                >
                  <div className="flex items-center gap-2.5 mb-4">
                    <span className="w-8 h-8 rounded-lg bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 flex items-center justify-center">
                      {project.builderMode === 'nocode' ? (
                        <Sparkles className="w-4 h-4" />
                      ) : project.builderMode === 'url' ? (
                        <Globe className="w-4 h-4" />
                      ) : (
                        <Code2 className="w-4 h-4" />
                      )}
                    </span>
                    <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                      {project.builderMode === 'nocode'
                        ? t.modeNoCode
                        : project.builderMode === 'url'
                          ? t.urlCardTitle
                          : t.secContent}
                    </h2>
                  </div>

                  {project.builderMode === 'url' ? (
                    <div className="space-y-4">
                      <p className="text-xs text-slate-500 dark:text-slate-400">{t.urlCardSub}</p>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div data-tour-id="tour-url-input">
                          <label className="block text-xs font-semibold text-slate-500 dark:text-slate-400 mb-1">
                            {t.urlInputLbl}
                          </label>
                          <input
                            type="url"
                            dir="ltr"
                            value={project.noCode.websiteUrl}
                            onChange={(e) =>
                              updateProject('noCode', { ...project.noCode, websiteUrl: e.target.value })
                            }
                            placeholder="https://example.com"
                            className={`${inputCls} font-mono ${errors.sourceCode ? errInputCls : ''}`}
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-semibold text-slate-500 dark:text-slate-400 mb-1">
                            {t.ncWebWhatsapp}
                          </label>
                          <input
                            type="text"
                            dir="ltr"
                            value={project.noCode.websiteWhatsapp}
                            onChange={(e) =>
                              updateProject('noCode', { ...project.noCode, websiteWhatsapp: e.target.value })
                            }
                            placeholder="966500000000"
                            className={`${inputCls} font-mono`}
                          />
                        </div>
                      </div>

                      <label className="flex items-center justify-between gap-3 p-3.5 rounded-xl border border-emerald-500/30 bg-emerald-500/5 cursor-pointer">
                        <div>
                          <div className="text-xs font-bold text-slate-900 dark:text-slate-100">{t.urlDirectMode}</div>
                          <div className="text-[11px] text-slate-500 dark:text-slate-400">{t.urlDirectModeDesc}</div>
                        </div>
                        <input
                          type="checkbox"
                          checked={project.noCode.websiteDirectNative !== false}
                          onChange={(e) =>
                            updateProject('noCode', { ...project.noCode, websiteDirectNative: e.target.checked })
                          }
                          className="w-4 h-4 accent-emerald-600 shrink-0 cursor-pointer"
                        />
                      </label>

                      {project.noCode.websiteDirectNative === false && (
                        <div>
                          <div className="text-xs font-semibold text-slate-600 dark:text-slate-300 mb-2">{t.ncWebBtns}</div>
                          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                            {(
                              [
                                { k: 'websiteNavHome', label: t.ncBtnHome },
                                { k: 'websiteNavRefresh', label: t.ncBtnRefresh },
                                { k: 'websiteNavShare', label: t.ncBtnShare },
                                { k: 'websiteNavWhatsapp', label: t.ncBtnWa },
                              ] as const
                            ).map((b) => (
                              <label
                                key={b.k}
                                className="flex items-center gap-2 p-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-xs font-semibold cursor-pointer"
                              >
                                <input
                                  type="checkbox"
                                  checked={Boolean(project.noCode[b.k])}
                                  onChange={(e) =>
                                    updateProject('noCode', { ...project.noCode, [b.k]: e.target.checked })
                                  }
                                  className="w-4 h-4 accent-indigo-600"
                                />
                                <span>{b.label}</span>
                              </label>
                            ))}
                          </div>
                        </div>
                      )}

                      <button
                        type="button"
                        onClick={() => {
                          setPreviewNonce((n) => n + 1);
                          showToast(t.toastPreviewUpdated);
                        }}
                        className="px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold cursor-pointer"
                      >
                        {t.urlApplyBtn}
                      </button>
                    </div>
                  ) : project.builderMode === 'nocode' ? (
                    <NoCodeBuilderPanel
                      noCode={project.noCode}
                      brandColor={project.brandColor}
                      appName={project.appName}
                      uiLang={uiLang}
                      currentHtml={project.sourceCode}
                      pendingAiFixPrompt={pendingAiFixPrompt}
                      onChangeNoCode={(nextNoCode) => updateProject('noCode', nextNoCode)}
                      onApplyCompiledHtml={(html, switchToHtml) => {
                        setProject((prev) => ({
                          ...prev,
                          sourceLang: switchToHtml ? 'html' : prev.sourceLang,
                          sourceCode: html,
                        }));
                        setPreviewNonce((n) => n + 1);
                      }}
                      onToast={showToast}
                      onOpenVideoGuide={() => openVideoGuide('gemini')}
                      onReportError={setDetailedError}
                      labels={{
                        aiTitle: t.aiTitle,
                        aiSubtitle: t.aiSubtitle,
                        aiKeyLbl: t.aiKeyLbl,
                        aiGetKey: t.aiGetKey,
                        vgWatchShort: t.vgWatchShort,
                        aiPromptLbl: t.aiPromptLbl,
                        aiPromptPh: t.aiPromptPh,
                        aiBtnGen: t.aiBtnGen,
                        aiGenerating: t.aiGenerating,
                        aiErrNoKey: t.aiErrNoKey,
                        aiErrNoPrompt: t.aiErrNoPrompt,
                        aiSuccess: t.aiSuccess,
                        aiCopilotBadge: t.aiCopilotBadge,
                        aiChatWelcome: t.aiChatWelcome,
                        aiClearChat: t.aiClearChat,
                        aiNextSteps: t.aiNextSteps,
                        aiAppliedBadge: t.aiAppliedBadge,
                        aiSendBtn: t.aiSendBtn,
                        aiChip1: t.aiChip1,
                        aiChip2: t.aiChip2,
                        aiChip3: t.aiChip3,
                        aiChip4: t.aiChip4,
                        aiModelLbl: t.aiModelLbl,
                        aiModelPrimary: t.aiModelPrimary,
                        aiModelFallback: t.aiModelFallback,
                        aiProgAnalyze: t.aiProgAnalyze,
                        aiProgUi: t.aiProgUi,
                        aiProgLogic: t.aiProgLogic,
                        aiProgReady: t.aiProgReady,
                        aiLivePreviewLbl: t.aiLivePreviewLbl,
                        aiFullscreen: t.aiFullscreen,
                        aiExitFullscreen: t.aiExitFullscreen,
                        ncSectionTitle: t.ncSectionTitle,
                        ncTypePages: t.ncTypePages,
                        ncTypeWebsite: t.ncTypeWebsite,
                        ncTypeCard: t.ncTypeCard,
                        ncNavStyle: t.ncNavStyle,
                        ncNavPills: t.ncNavPills,
                        ncNavBar: t.ncNavBar,
                        ncNavTabs: t.ncNavTabs,
                        ncAddPage: t.ncAddPage,
                        ncRemovePage: t.ncRemovePage,
                        ncPageTitle: t.ncPageTitle,
                        ncPageBody: t.ncPageBody,
                        ncPageImg: t.ncPageImg,
                        ncPageLinkLbl: t.ncPageLinkLbl,
                        ncPageLinkUrl: t.ncPageLinkUrl,
                        ncWebUrl: t.ncWebUrl,
                        ncWebWhatsapp: t.ncWebWhatsapp,
                        ncWebBtns: t.ncWebBtns,
                        ncBtnHome: t.ncBtnHome,
                        ncBtnShare: t.ncBtnShare,
                        ncBtnWa: t.ncBtnWa,
                        ncBtnRefresh: t.ncBtnRefresh,
                        ncCardName: t.ncCardName,
                        ncCardRole: t.ncCardRole,
                        ncCardBio: t.ncCardBio,
                        ncCardLogo: t.ncCardLogo,
                        ncCardPhone: t.ncCardPhone,
                        ncCardWhatsapp: t.ncCardWhatsapp,
                        ncCardLocation: t.ncCardLocation,
                        ncCardSocial: t.ncCardSocial,
                      }}
                    />
                  ) : (
                    <>
                      {/* Source Mode Tiles */}
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 mb-3">
                    {(
                      [
                        { id: 'html', title: 'HTML5 / CSS3', sub: t.langHtml },
                        { id: 'js', title: 'JavaScript', sub: t.langJs },
                        { id: 'py', title: 'Python 3', sub: t.langPy },
                        { id: 'md', title: 'Markdown', sub: t.langMd },
                        { id: 'zip', title: 'Project ZIP', sub: t.langZip },
                        { id: 'demo', title: t.langDemoTitle, sub: t.langDemo },
                      ] as const
                    ).map((item) => (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => handleSourceLangChange(item.id)}
                        className={`p-2.5 rounded-xl border text-center transition-colors cursor-pointer ${
                          project.sourceLang === item.id
                            ? 'border-indigo-600 bg-indigo-500/10 text-indigo-600 dark:text-indigo-400'
                            : 'border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-slate-800 dark:text-slate-200 hover:border-indigo-500/50'
                        }`}
                      >
                        <div className="text-xs font-bold">{item.title}</div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">{item.sub}</div>
                      </button>
                    ))}
                  </div>

                  {/* Commercial Template Marketplace (8 Apps) */}
                  {project.sourceLang === 'demo' && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 mb-3">
                      {(
                        [
                          { id: 'bridge', title: t.tplBridge, desc: t.tplBridgeDesc },
                          { id: 'store', title: t.tplStore, desc: t.tplStoreDesc },
                          { id: 'azkar', title: t.tplAzkar, desc: t.tplAzkarDesc },
                          { id: 'quran', title: t.tplQuran, desc: t.tplQuranDesc },
                          { id: 'ai', title: t.tplAi, desc: t.tplAiDesc },
                          { id: 'fitness', title: t.tplFitness, desc: t.tplFitnessDesc },
                          { id: 'portfolio', title: t.tplPortfolio, desc: t.tplPortfolioDesc },
                          { id: 'restaurant', title: t.tplRestaurant, desc: t.tplRestaurantDesc },
                        ] as const
                      ).map((tpl) => (
                        <button
                          key={tpl.id}
                          type="button"
                          onClick={() => handleSelectTemplate(tpl.id)}
                          className={`p-3 rounded-xl border text-start transition-colors cursor-pointer ${
                            project.templateKey === tpl.id
                              ? 'border-indigo-600 bg-indigo-500/10'
                              : 'border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 hover:border-indigo-500/50'
                          }`}
                        >
                          <div
                            className={`text-xs font-bold ${
                              project.templateKey === tpl.id
                                ? 'text-indigo-600 dark:text-indigo-400'
                                : 'text-slate-900 dark:text-slate-100'
                            }`}
                          >
                            {tpl.title}
                          </div>
                          <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">{tpl.desc}</div>
                        </button>
                      ))}
                    </div>
                  )}

                  <div data-tour-id="tour-code-editor" className="space-y-3">
                  {/* File Upload Box (Highlighted on Quick Update) */}
                  {project.sourceLang !== 'demo' && (
                    <div
                      className={`p-3.5 rounded-xl border-2 border-dashed text-center transition-all ${
                        highlightUpload
                          ? 'border-emerald-500 bg-emerald-500/10 ring-4 ring-emerald-500/25 animate-pulse'
                          : 'border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950'
                      }`}
                    >
                      <div className="text-xs font-semibold text-slate-700 dark:text-slate-200 mb-2">
                        {dropLabel}
                      </div>
                      <input
                        ref={sourceUploadInputRef}
                        type="file"
                        onChange={handleSourceFileUpload}
                        className="opacity-0 w-0 h-0 absolute pointer-events-none"
                      />
                      <div className="flex items-center justify-center gap-2.5 flex-wrap">
                        <button
                          type="button"
                          data-tour-file-trigger="true"
                          onClick={() => sourceUploadInputRef.current?.click()}
                          className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold cursor-pointer transition-colors shadow-sm"
                        >
                          <Upload className="w-3.5 h-3.5" />
                          <span>{t.chooseFile}</span>
                        </button>
                        <span className="text-xs text-slate-500 dark:text-slate-400 break-all">
                          {uploadedSourceFileName || t.noFileChosen}
                        </span>
                      </div>
                    </div>
                  )}

                  {sourceFeedback && (
                    <div
                      className={`mt-2.5 p-3 rounded-xl text-xs font-medium border ${
                        sourceFeedback.type === 'ok'
                          ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/30'
                          : sourceFeedback.type === 'err'
                            ? 'bg-rose-500/10 text-rose-600 dark:text-rose-400 border-rose-500/30'
                            : 'bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 border-indigo-500/30'
                      }`}
                    >
                      {sourceFeedback.msg}
                    </div>
                  )}

                  {errors.sourceCode && (
                    <p className="text-xs font-semibold text-rose-500 mt-2 animate-pulse">{errors.sourceCode}</p>
                  )}

                  {project.sourceLang !== 'zip' && (
                    <CodeEditorPanel
                      value={project.sourceCode}
                      onChange={(val) => updateProject('sourceCode', val)}
                      sourceLang={project.sourceLang}
                      isDark={isDark}
                      isOpen={editorOpen}
                      onToggleOpen={() => setEditorOpen((o) => !o)}
                      onRunPreview={runPreviewWithSyntaxCheck}
                      logs={consoleLogs}
                      onClearLogs={() => setConsoleLogs([])}
                      onToast={showToast}
                      labels={{
                        title: t.btnToggleEditor,
                        consoleTitle: t.consoleTitle,
                        findPh: t.findPh,
                        replacePh: t.replacePh,
                        copied: t.toastCopied,
                        pasted: t.toastPasted,
                        beautify: t.edBeautify,
                        snippet: t.edSnippet,
                        embedAsset: t.edEmbedAsset,
                        assetEmbedded: t.toastAssetEmbedded,
                        find: t.find,
                        wrap: t.wrap,
                        copy: t.copy,
                        paste: t.paste,
                        clear: t.clear,
                        run: t.run,
                      }}
                    />
                  )}
                  </div>
                    </>
                  )}
                </section>

                {/* STEP 2: Identity, Smart Icon & Splash Screen */}
                <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
                  <div className="flex items-center justify-between gap-3 mb-4">
                    <div className="flex items-center gap-2.5">
                      <span className="w-8 h-8 rounded-lg bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 flex items-center justify-center">
                        <Layers className="w-4 h-4" />
                      </span>
                      <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100">{t.secIdentity}</h2>
                    </div>
                  </div>

                  <div data-tour-id="tour-identity">
                  <div data-tour-id="tour-app-name">
                    <label className="block text-xs font-semibold text-slate-500 dark:text-slate-400 mb-1.5">
                      {t.lblAppName}
                    </label>
                    <input
                      ref={appNameRef}
                      type="text"
                      value={project.appName}
                      onChange={(e) => updateProject('appName', e.target.value)}
                      placeholder={t.phAppName}
                      className={`${inputCls} ${errors.appName ? errInputCls : ''}`}
                    />
                    {errors.appName && (
                      <p className="text-xs font-medium text-rose-500 mt-1">{errors.appName}</p>
                    )}
                  </div>

                  <div
                    data-tour-id="tour-app-icon"
                    className="mt-4 flex items-center gap-4 p-3.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800"
                  >
                    <div
                      className="shrink-0 drop-shadow-md"
                      dangerouslySetInnerHTML={{ __html: iconPreviewSvg }}
                    />
                    <div className="flex-1 min-w-0">
                      <div className="text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                        {t.lblIconUpload}
                      </div>
                      <input
                        ref={iconUploadInputRef}
                        type="file"
                        accept="image/*,.svg"
                        onChange={handleIconUpload}
                        className="opacity-0 w-0 h-0 absolute pointer-events-none"
                      />
                      <div className="flex items-center gap-2 flex-wrap">
                        <button
                          type="button"
                          data-tour-file-trigger="true"
                          onClick={() => iconUploadInputRef.current?.click()}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold cursor-pointer transition-colors shadow-sm"
                        >
                          <Upload className="w-3.5 h-3.5" />
                          <span>{t.chooseFile}</span>
                        </button>
                        <span className="text-xs text-slate-500 dark:text-slate-400 break-all">
                          {uploadedIconFileName || (project.uploadedIconDataUrl ? 'custom_icon.png' : t.noFileChosen)}
                        </span>
                        {project.uploadedIconDataUrl && (
                          <button
                            type="button"
                            data-tour-no-auto="true"
                            onClick={() => {
                              updateProject('uploadedIconDataUrl', null);
                              setUploadedIconFileName('');
                            }}
                            className="px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200 cursor-pointer"
                          >
                            {t.btnRemoveIcon}
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                  </div>

                  {/* Accordion: Icon Customize */}
                  <div className="mt-3">
                    <button
                      type="button"
                      onClick={() => setAccIcon((v) => !v)}
                      className="w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-xs font-semibold text-slate-800 dark:text-slate-200 hover:border-indigo-500/60 transition-colors cursor-pointer"
                    >
                      <span>{t.accIconCustomize}</span>
                      <ChevronDown className={`w-4 h-4 text-slate-500 transition-transform ${accIcon ? 'rotate-180' : ''}`} />
                    </button>
                    {accIcon && (
                      <div className="pt-3 space-y-3">
                        <div className="flex items-center gap-2 flex-wrap">
                          {PRESET_COLORS.map((col, idx) => (
                            <button
                              key={`${col}-${idx}`}
                              type="button"
                              aria-label={`Brand color ${col}`}
                              onClick={() => updateProject('brandColor', col)}
                              style={{ backgroundColor: col }}
                              className={`w-7 h-7 rounded-full border-2 transition-transform cursor-pointer ${
                                project.brandColor.toLowerCase() === col.toLowerCase()
                                  ? 'border-slate-900 dark:border-white scale-110'
                                  : 'border-transparent'
                              }`}
                            />
                          ))}
                          <button
                            type="button"
                            onClick={() => setColorModalTarget('brand')}
                            className="h-7 px-2.5 rounded-full border border-slate-300 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 flex items-center gap-1.5 text-[11px] font-mono font-semibold text-slate-700 dark:text-slate-200 hover:border-indigo-500 cursor-pointer"
                          >
                            <span
                              style={{ backgroundColor: project.brandColor }}
                              className="w-3.5 h-3.5 rounded-full border border-white/40"
                            />
                            <span>{project.brandColor}</span>
                          </button>
                        </div>

                        <div>
                          <label className="block text-xs font-semibold text-slate-500 dark:text-slate-400 mb-1">
                            {t.lblGradStyle}
                          </label>
                          <CustomSelect<GradStyle>
                            value={project.gradStyle}
                            onChange={(val) => updateProject('gradStyle', val)}
                            options={[
                              { value: 'diagonal', label: t.gradDiagonal },
                              { value: 'vertical', label: t.gradVertical },
                              { value: 'radial', label: t.gradRadial },
                              { value: 'solid', label: t.gradSolid },
                            ]}
                          />
                        </div>

                        <div className="flex flex-wrap gap-1.5">
                          {ICON_SYMBOLS.map((sym) => (
                            <button
                              key={sym.key}
                              type="button"
                              onClick={() => updateProject('selectedSymbol', sym.key as IconSymbol)}
                              className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold border transition-colors cursor-pointer shrink-0 ${
                                project.selectedSymbol === sym.key
                                  ? 'bg-indigo-600 border-indigo-600 text-white'
                                  : 'bg-slate-50 dark:bg-slate-950 border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:border-indigo-500'
                              }`}
                            >
                              {t[sym.i18nKey]}
                            </button>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Accordion: Native Splash Screen */}
                  <div className="mt-2.5">
                    <button
                      type="button"
                      onClick={() => setAccSplash((v) => !v)}
                      className="w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-xs font-semibold text-slate-800 dark:text-slate-200 hover:border-indigo-500/60 transition-colors cursor-pointer"
                    >
                      <span>{t.accSplash}</span>
                      <ChevronDown className={`w-4 h-4 text-slate-500 transition-transform ${accSplash ? 'rotate-180' : ''}`} />
                    </button>
                    {accSplash && (
                      <div className="pt-3 space-y-2.5">
                        <label className="flex items-center justify-between gap-3 p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 cursor-pointer">
                          <div>
                            <div className="text-xs font-semibold text-slate-900 dark:text-slate-100">{t.togSplashEnable}</div>
                            <div className="text-[11px] text-slate-500 dark:text-slate-400">{t.togSplashDesc}</div>
                          </div>
                          <input
                            type="checkbox"
                            checked={project.enableSplash}
                            onChange={(e) => updateProject('enableSplash', e.target.checked)}
                            className="w-4 h-4 accent-indigo-600 cursor-pointer"
                          />
                        </label>

                        <label className="flex items-center justify-between gap-3 p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 cursor-pointer">
                          <div>
                            <div className="text-xs font-semibold text-slate-900 dark:text-slate-100">{t.togSplashLogo}</div>
                            <div className="text-[11px] text-slate-500 dark:text-slate-400">{t.togSplashLogoDesc}</div>
                          </div>
                          <input
                            type="checkbox"
                            checked={project.splashShowLogo}
                            onChange={(e) => updateProject('splashShowLogo', e.target.checked)}
                            className="w-4 h-4 accent-indigo-600 cursor-pointer"
                          />
                        </label>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                          <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950">
                            <label className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1.5">
                              {t.splashDuration}
                            </label>
                            <div className="grid grid-cols-4 gap-1">
                              {(['1.0s', '1.5s', '2.0s', '3.0s'] as SplashDuration[]).map((dur) => (
                                <button
                                  key={dur}
                                  type="button"
                                  onClick={() => updateProject('splashDuration', dur)}
                                  className={`py-1.5 rounded-lg text-[11px] font-bold cursor-pointer transition-colors ${
                                    project.splashDuration === dur
                                      ? 'bg-indigo-600 text-white'
                                      : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-800'
                                  }`}
                                >
                                  {dur}
                                </button>
                              ))}
                            </div>
                          </div>

                          <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950">
                            <label className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1.5">
                              {t.splashAnim}
                            </label>
                            <CustomSelect<SplashAnimation>
                              value={project.splashAnimation}
                              onChange={(val) => updateProject('splashAnimation', val)}
                              options={[
                                { value: 'fade', label: t.splashAnimFade },
                                { value: 'bounce', label: t.splashAnimBounce },
                                { value: 'slide', label: t.splashAnimSlide },
                              ]}
                            />
                          </div>
                        </div>

                        <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 space-y-2.5">
                          <div>
                            <label className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1">
                              {t.splashTagline}
                            </label>
                            <input
                              type="text"
                              value={project.splashTagline}
                              onChange={(e) => updateProject('splashTagline', e.target.value)}
                              placeholder="v2.7 Powered Experience"
                              className={inputCls}
                            />
                          </div>

                          <label className="flex items-center justify-between gap-3 cursor-pointer">
                            <span className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                              {t.splashSpinner}
                            </span>
                            <input
                              type="checkbox"
                              checked={Boolean(project.splashShowSpinner)}
                              onChange={(e) => updateProject('splashShowSpinner', e.target.checked)}
                              className="w-4 h-4 accent-indigo-600 cursor-pointer"
                            />
                          </label>
                        </div>

                        <div className="flex items-center gap-3 p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950">
                          <div
                            style={{ backgroundColor: project.enableSplash ? project.splashBgColor : '#1e293b' }}
                            className="w-11 h-[74px] rounded-lg border-2 border-slate-300 dark:border-slate-700 flex items-center justify-center shrink-0 overflow-hidden"
                          >
                            {project.enableSplash && project.splashShowLogo ? (
                              <div dangerouslySetInnerHTML={{ __html: splashMiniIconSvg }} />
                            ) : (
                              <span className="text-[9px] font-bold text-slate-400">
                                {project.enableSplash ? 'BG' : 'OFF'}
                              </span>
                            )}
                          </div>
                          <div className="flex-1 min-w-0">
                            <label className="block text-xs font-semibold text-slate-500 dark:text-slate-400 mb-1.5">
                              {t.lblSplashBg}
                            </label>
                            <div className="flex items-center gap-2 flex-wrap">
                              <button
                                type="button"
                                onClick={() => setColorModalTarget('splash')}
                                className="h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 flex items-center gap-2 text-xs font-mono font-semibold text-slate-800 dark:text-slate-100 hover:border-indigo-500 cursor-pointer"
                              >
                                <span
                                  style={{ backgroundColor: project.splashBgColor }}
                                  className="w-4 h-4 rounded border border-white/30"
                                />
                                <span>{project.splashBgColor}</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => updateProject('splashBgColor', project.brandColor)}
                                className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200 shrink-0 cursor-pointer"
                              >
                                {t.btnMatchBrand}
                              </button>
                            </div>
                          </div>
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Accordion: Package ID & Version */}
                  <div className="mt-2.5">
                    <button
                      type="button"
                      onClick={() => setAccAdv((v) => !v)}
                      className="w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-xs font-semibold text-slate-800 dark:text-slate-200 hover:border-indigo-500/60 transition-colors cursor-pointer"
                    >
                      <span>{t.accAdvanced}</span>
                      <ChevronDown className={`w-4 h-4 text-slate-500 transition-transform ${accAdv ? 'rotate-180' : ''}`} />
                    </button>
                    {accAdv && (
                      <div className="pt-3 grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                          <label className="block text-xs font-semibold text-slate-500 dark:text-slate-400 mb-1">
                            {t.lblVerName}
                          </label>
                          <input
                            type="text"
                            dir="ltr"
                            value={project.verName}
                            onChange={(e) => updateProject('verName', e.target.value)}
                            className={`${inputCls} font-mono tabular-nums`}
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-semibold text-slate-500 dark:text-slate-400 mb-1">
                            {t.lblVerCode}
                          </label>
                          <input
                            type="number"
                            dir="ltr"
                            min={1}
                            value={project.verCode}
                            onChange={(e) => updateProject('verCode', Math.max(1, Number(e.target.value) || 1))}
                            className={`${inputCls} font-mono tabular-nums`}
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-semibold text-slate-500 dark:text-slate-400 mb-1">
                            {t.lblOrient}
                          </label>
                          <CustomSelect<Orientation>
                            value={project.orientation}
                            onChange={(val) => updateProject('orientation', val)}
                            options={[
                              { value: 'portrait', label: t.optPortrait },
                              { value: 'unspecified', label: t.optAuto },
                              { value: 'landscape', label: t.optLandscape },
                            ]}
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-semibold text-slate-500 dark:text-slate-400 mb-1">
                            {t.lblPkgId}
                          </label>
                          <input
                            ref={packageIdRef}
                            type="text"
                            dir="ltr"
                            value={project.packageId}
                            onChange={(e) => updateProject('packageId', e.target.value)}
                            placeholder="com.company.myapp"
                            className={`${inputCls} font-mono ${errors.packageId ? errInputCls : ''}`}
                          />
                          {errors.packageId && (
                            <p className="text-xs font-medium text-rose-500 mt-1">{errors.packageId}</p>
                          )}
                        </div>
                      </div>
                    )}
                  </div>
                </section>

                {/* STEP 3: Native Android Engine & WebView Capabilities */}
                <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
                  <button
                    type="button"
                    onClick={() => setAccNative((v) => !v)}
                    className="w-full flex items-center justify-between gap-3 cursor-pointer"
                  >
                    <div className="flex items-center gap-2.5">
                      <span className="w-8 h-8 rounded-lg bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 flex items-center justify-center">
                        <Cpu className="w-4 h-4" />
                      </span>
                      <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100 text-start">
                        {t.secNative}
                      </h2>
                    </div>
                    <ChevronDown className={`w-4 h-4 text-slate-500 transition-transform ${accNative ? 'rotate-180' : ''}`} />
                  </button>

                  {accNative && (
                    <div className="pt-4 space-y-2.5">
                      {/* Smart Auto-Detect Permissions Card */}
                      <div
                        data-tour-id="tour-autodetect"
                        className="p-3.5 rounded-xl border-2 border-emerald-500/40 bg-emerald-500/5 space-y-2.5"
                      >
                        <label className="flex items-start justify-between gap-3 cursor-pointer">
                          <div className="min-w-0">
                            <div className="text-xs font-extrabold text-emerald-700 dark:text-emerald-300 flex items-center gap-1.5">
                              <Wand2 className="w-4 h-4 shrink-0" />
                              <span>{t.autoDetectTitle}</span>
                            </div>
                            <div className="text-[11px] text-slate-600 dark:text-slate-300 mt-0.5 leading-relaxed">
                              {t.autoDetectDesc}
                            </div>
                          </div>
                          <input
                            type="checkbox"
                            checked={project.autoDetectPermissions !== false}
                            onChange={(e) => updateProject('autoDetectPermissions', e.target.checked)}
                            className="w-4 h-4 accent-emerald-600 shrink-0 mt-0.5 cursor-pointer"
                          />
                        </label>

                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <button
                            type="button"
                            onClick={handleManualScanPermissions}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer transition-colors"
                          >
                            <Sparkles className="w-3.5 h-3.5 shrink-0" />
                            <span>{t.autoDetectScanBtn}</span>
                          </button>

                          <div className="px-2.5 py-1 rounded-lg bg-emerald-600/15 border border-emerald-500/30 text-[11px] font-semibold text-emerald-800 dark:text-emerald-200 leading-relaxed break-words">
                            {autoDetectedList.length > 0
                              ? `${t.autoDetectBadgePrefix} ${autoDetectedList.join(' • ')}`
                              : t.autoDetectNone}
                          </div>
                        </div>
                      </div>

                      <div className="p-3.5 rounded-xl border border-indigo-500/25 bg-indigo-500/5 space-y-2.5">
                        <div className="flex items-center gap-2 text-xs font-bold text-indigo-600 dark:text-indigo-400">
                          <Bell className="w-4 h-4 shrink-0" />
                          <span>{t.secNotifBg}</span>
                        </div>

                        <label className="flex items-center justify-between gap-3 p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 cursor-pointer">
                          <div>
                            <div className="text-xs font-semibold text-slate-900 dark:text-slate-100">{t.togLocalNotifTitle}</div>
                            <div className="text-[11px] text-slate-500 dark:text-slate-400">{t.togLocalNotifDesc}</div>
                          </div>
                          <input
                            type="checkbox"
                            checked={Boolean(project.enableLocalNotifs)}
                            onChange={(e) => updateProject('enableLocalNotifs', e.target.checked)}
                            className="w-4 h-4 accent-indigo-600 shrink-0 cursor-pointer"
                          />
                        </label>

                        <label className="flex items-center justify-between gap-3 p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 cursor-pointer">
                          <div>
                            <div className="text-xs font-semibold text-slate-900 dark:text-slate-100">{t.togPersistBgTitle}</div>
                            <div className="text-[11px] text-slate-500 dark:text-slate-400">{t.togPersistBgDesc}</div>
                          </div>
                          <input
                            type="checkbox"
                            checked={Boolean(project.enablePersistentBg)}
                            onChange={(e) => updateProject('enablePersistentBg', e.target.checked)}
                            className="w-4 h-4 accent-indigo-600 shrink-0 cursor-pointer"
                          />
                        </label>

                        {project.enablePersistentBg && (
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
                            <div>
                              <label className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1">
                                {t.lblBgNotifTitle}
                              </label>
                              <input
                                type="text"
                                value={project.bgNotifTitle}
                                onChange={(e) => updateProject('bgNotifTitle', e.target.value)}
                                className={inputCls}
                              />
                            </div>
                            <div>
                              <label className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1">
                                {t.lblBgNotifText}
                              </label>
                              <input
                                type="text"
                                value={project.bgNotifText}
                                onChange={(e) => updateProject('bgNotifText', e.target.value)}
                                className={inputCls}
                              />
                            </div>
                          </div>
                        )}
                      </div>

                      {/* Commercial App Activation Lock & Creator Support (Zero Ads) */}
                      <div className="p-3.5 rounded-xl border border-emerald-500/25 bg-emerald-500/5 space-y-2.5">
                        <div className="flex items-center gap-2 text-xs font-bold text-emerald-600 dark:text-emerald-400">
                          <ShieldCheck className="w-4 h-4 shrink-0" />
                          <span>{t.secCommercial}</span>
                        </div>

                        <label className="flex items-center justify-between gap-3 p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 cursor-pointer">
                          <div>
                            <div className="text-xs font-semibold text-slate-900 dark:text-slate-100">{t.togActTitle}</div>
                            <div className="text-[11px] text-slate-500 dark:text-slate-400">{t.togActDesc}</div>
                          </div>
                          <input
                            type="checkbox"
                            checked={Boolean(project.enableActivationLock)}
                            onChange={(e) => updateProject('enableActivationLock', e.target.checked)}
                            className="w-4 h-4 accent-emerald-600 shrink-0 cursor-pointer"
                          />
                        </label>

                        {project.enableActivationLock && (
                          <div className="space-y-2.5 pt-1">
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                              <div>
                                <label className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1">
                                  {t.lblActPin}
                                </label>
                                <input
                                  type="text"
                                  dir="ltr"
                                  value={project.activationPin}
                                  onChange={(e) => updateProject('activationPin', e.target.value)}
                                  placeholder="PRO-2026"
                                  className={`${inputCls} font-mono`}
                                />
                              </div>
                              <div>
                                <label className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1">
                                  {t.lblActTitle}
                                </label>
                                <input
                                  type="text"
                                  value={project.activationTitle}
                                  onChange={(e) => updateProject('activationTitle', e.target.value)}
                                  className={inputCls}
                                />
                              </div>
                            </div>
                            <div>
                              <label className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1">
                                {t.lblActMsg}
                              </label>
                              <input
                                type="text"
                                value={project.activationMessage}
                                onChange={(e) => updateProject('activationMessage', e.target.value)}
                                className={inputCls}
                              />
                            </div>
                          </div>
                        )}

                        <label className="flex items-center justify-between gap-3 p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 cursor-pointer">
                          <div>
                            <div className="text-xs font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
                              <Headphones className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                              <span>{t.togSupTitle}</span>
                            </div>
                            <div className="text-[11px] text-slate-500 dark:text-slate-400">{t.togSupDesc}</div>
                          </div>
                          <input
                            type="checkbox"
                            checked={Boolean(project.enableSupportBtn)}
                            onChange={(e) => updateProject('enableSupportBtn', e.target.checked)}
                            className="w-4 h-4 accent-emerald-600 shrink-0 cursor-pointer"
                          />
                        </label>

                        {project.enableSupportBtn && (
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
                            <div>
                              <label className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1">
                                {t.lblSupLabel}
                              </label>
                              <input
                                type="text"
                                value={project.supportLabel}
                                onChange={(e) => updateProject('supportLabel', e.target.value)}
                                className={inputCls}
                              />
                            </div>
                            <div>
                              <label className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1">
                                {t.lblSupUrl}
                              </label>
                              <input
                                type="url"
                                dir="ltr"
                                value={project.supportUrl}
                                onChange={(e) => updateProject('supportUrl', e.target.value)}
                                placeholder="https://wa.me/..."
                                className={`${inputCls} font-mono`}
                              />
                            </div>
                          </div>
                        )}

                        {/* Direct Checkout Button (Gumroad / Stripe / PayPal) */}
                        <label className="flex items-center justify-between gap-3 p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 cursor-pointer">
                          <div>
                            <div className="text-xs font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
                              <CreditCard className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                              <span>{t.togCheckoutTitle}</span>
                            </div>
                            <div className="text-[11px] text-slate-500 dark:text-slate-400">{t.togCheckoutDesc}</div>
                          </div>
                          <input
                            type="checkbox"
                            checked={Boolean(project.enableCheckoutBtn)}
                            onChange={(e) => updateProject('enableCheckoutBtn', e.target.checked)}
                            className="w-4 h-4 accent-emerald-600 shrink-0 cursor-pointer"
                          />
                        </label>

                        {project.enableCheckoutBtn && (
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
                            <div>
                              <label className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1">
                                {t.lblCheckoutLabel}
                              </label>
                              <input
                                type="text"
                                value={project.checkoutLabel}
                                onChange={(e) => updateProject('checkoutLabel', e.target.value)}
                                className={inputCls}
                              />
                            </div>
                            <div>
                              <label className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1">
                                {t.lblCheckoutUrl}
                              </label>
                              <input
                                type="url"
                                dir="ltr"
                                value={project.checkoutUrl}
                                onChange={(e) => updateProject('checkoutUrl', e.target.value)}
                                placeholder="https://gumroad.com/l/..."
                                className={`${inputCls} font-mono`}
                              />
                            </div>
                          </div>
                        )}

                        {/* Native QR & Barcode Scanner */}
                        <label className="flex items-center justify-between gap-3 p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 cursor-pointer">
                          <div>
                            <div className="text-xs font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
                              <QrCode className="w-3.5 h-3.5 text-indigo-500 shrink-0" />
                              <span>{t.togQrTitle}</span>
                            </div>
                            <div className="text-[11px] text-slate-500 dark:text-slate-400">{t.togQrDesc}</div>
                          </div>
                          <input
                            type="checkbox"
                            checked={Boolean(project.enableQrScanner)}
                            onChange={(e) => updateProject('enableQrScanner', e.target.checked)}
                            className="w-4 h-4 accent-indigo-600 shrink-0 cursor-pointer"
                          />
                        </label>

                        {/* OTA Remote JSON Config */}
                        <label className="flex items-center justify-between gap-3 p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 cursor-pointer">
                          <div>
                            <div className="text-xs font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
                              <Radio className="w-3.5 h-3.5 text-sky-500 shrink-0" />
                              <span>{t.togOtaTitle}</span>
                            </div>
                            <div className="text-[11px] text-slate-500 dark:text-slate-400">{t.togOtaDesc}</div>
                          </div>
                          <input
                            type="checkbox"
                            checked={Boolean(project.enableOtaConfig)}
                            onChange={(e) => updateProject('enableOtaConfig', e.target.checked)}
                            className="w-4 h-4 accent-sky-600 shrink-0 cursor-pointer"
                          />
                        </label>

                        {project.enableOtaConfig && (
                          <div>
                            <label className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1">
                              {t.lblOtaUrl}
                            </label>
                            <input
                              type="url"
                              dir="ltr"
                              value={project.otaConfigUrl}
                              onChange={(e) => updateProject('otaConfigUrl', e.target.value)}
                              placeholder="https://example.com/app-config.json"
                              className={`${inputCls} font-mono`}
                            />
                          </div>
                        )}
                      </div>

                      {toggleRows.slice(0, 1).map((row) => (
                        <label
                          key={row.key}
                          className="flex items-center justify-between gap-3 p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 hover:border-indigo-500/40 transition-colors cursor-pointer"
                        >
                          <div>
                            <div className="text-xs font-semibold text-slate-900 dark:text-slate-100">{row.title}</div>
                            <div className="text-[11px] text-slate-500 dark:text-slate-400">{row.desc}</div>
                          </div>
                          <input
                            type="checkbox"
                            checked={Boolean(project[row.key])}
                            onChange={(e) => updateProject(row.key, e.target.checked as never)}
                            className="w-4 h-4 accent-indigo-600 shrink-0 cursor-pointer"
                          />
                        </label>
                      ))}

                      <div data-tour-id="tour-url-webview-opts" className="space-y-2.5">
                        {toggleRows.slice(1, 6).map((row) => (
                          <label
                            key={row.key}
                            className="flex items-center justify-between gap-3 p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 hover:border-indigo-500/40 transition-colors cursor-pointer"
                          >
                            <div>
                              <div className="text-xs font-semibold text-slate-900 dark:text-slate-100">{row.title}</div>
                              <div className="text-[11px] text-slate-500 dark:text-slate-400">{row.desc}</div>
                            </div>
                            <input
                              type="checkbox"
                              checked={Boolean(project[row.key])}
                              onChange={(e) => updateProject(row.key, e.target.checked as never)}
                              className="w-4 h-4 accent-indigo-600 shrink-0 cursor-pointer"
                            />
                          </label>
                        ))}
                      </div>

                      {toggleRows.slice(6).map((row) => (
                        <label
                          key={row.key}
                          className="flex items-center justify-between gap-3 p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 hover:border-indigo-500/40 transition-colors cursor-pointer"
                        >
                          <div>
                            <div className="text-xs font-semibold text-slate-900 dark:text-slate-100">{row.title}</div>
                            <div className="text-[11px] text-slate-500 dark:text-slate-400">{row.desc}</div>
                          </div>
                          <input
                            type="checkbox"
                            checked={Boolean(project[row.key])}
                            onChange={(e) => updateProject(row.key, e.target.checked as never)}
                            className="w-4 h-4 accent-indigo-600 shrink-0 cursor-pointer"
                          />
                        </label>
                      ))}

                      <div className="pt-2">
                        <button
                          type="button"
                          onClick={() => setAccBridgeDoc((v) => !v)}
                          className="w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-xs font-semibold text-slate-800 dark:text-slate-200 cursor-pointer"
                        >
                          <span>{t.accBridge.replace('v26', 'v28')}</span>
                          <ChevronDown className={`w-4 h-4 text-slate-500 transition-transform ${accBridgeDoc ? 'rotate-180' : ''}`} />
                        </button>
                        {accBridgeDoc && (
                          <div className="mt-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-950 overflow-hidden">
                            <div
                              dir="ltr"
                              className="flex items-center justify-between gap-2 px-3 py-2 border-b border-slate-200 dark:border-slate-800 bg-slate-200/70 dark:bg-slate-900/90"
                            >
                              <span className="text-[11px] font-mono font-bold text-slate-600 dark:text-slate-300">
                                AndroidBridge.js
                              </span>
                              <button
                                type="button"
                                onClick={async () => {
                                  try {
                                    await navigator.clipboard.writeText(ANDROID_BRIDGE_SNIPPET);
                                  } catch {
                                    // ignore clipboard errors
                                  }
                                  showToast(t.toastCodeCopied);
                                }}
                                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-[11px] font-bold cursor-pointer transition-colors shrink-0"
                              >
                                <Copy className="w-3 h-3" />
                                <span>{t.copyCode}</span>
                              </button>
                            </div>
                            <pre
                              dir="ltr"
                              className="p-3 text-slate-800 dark:text-slate-200 text-[11.5px] font-mono whitespace-pre-wrap break-all text-left leading-relaxed"
                            >
                              {ANDROID_BRIDGE_SNIPPET}
                            </pre>
                          </div>
                        )}
                      </div>
                    </div>
                  )}
                </section>

                {/* STEP 4: Build Format, Signing, GitHub Builder & Clean Action Dock */}
                <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
                  <div className="flex items-center gap-2.5 mb-4">
                    <span className="w-8 h-8 rounded-lg bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 flex items-center justify-center">
                      <Zap className="w-4 h-4" />
                    </span>
                    <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100">{t.secBuildOptions}</h2>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-500 dark:text-slate-400 mb-1.5">
                      {t.lblBuildFormat}
                    </label>
                    <CustomSelect<BuildFormat>
                      value={project.buildFormat}
                      onChange={(val) => updateProject('buildFormat', val)}
                      options={[
                        { value: 'debug', label: t.fmtDebug },
                        { value: 'release', label: t.fmtRelease },
                        { value: 'aab', label: t.fmtAab },
                      ]}
                    />
                  </div>

                  <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => setKeystoreVaultOpen(true)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-amber-500/35 bg-amber-500/10 text-amber-700 dark:text-amber-300 text-xs font-bold hover:bg-amber-500/15 cursor-pointer"
                    >
                      <KeyRound className="w-3.5 h-3.5" />
                      <span>
                        {t.ksVaultBtn} ({keystoreVaultItems.length})
                      </span>
                    </button>
                  </div>

                  {project.buildFormat !== 'debug' && (
                    <div className="mt-2.5">
                      <button
                        type="button"
                        onClick={() => setAccKeystore((v) => !v)}
                        className="w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-xs font-semibold text-slate-800 dark:text-slate-200 cursor-pointer"
                      >
                        <span>{t.accKeystore}</span>
                        <ChevronDown className={`w-4 h-4 text-slate-500 transition-transform ${accKeystore ? 'rotate-180' : ''}`} />
                      </button>
                      {accKeystore && (
                        <div className="pt-3 space-y-3">
                          <div>
                            <label className="block text-xs font-semibold text-slate-500 dark:text-slate-400 mb-1">
                              {t.lblKeystoreFile}
                            </label>
                            <input
                              ref={keystoreInputRef}
                              type="file"
                              accept=".jks,.keystore,.bks"
                              onChange={handleKeystoreUpload}
                              className="opacity-0 w-0 h-0 absolute pointer-events-none"
                            />
                            <div className="flex items-center gap-2 flex-wrap">
                              <button
                                type="button"
                                onClick={() => keystoreInputRef.current?.click()}
                                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold cursor-pointer transition-colors"
                              >
                                <Upload className="w-3.5 h-3.5" />
                                <span>{t.chooseFile}</span>
                              </button>
                              <span className="text-xs text-slate-500 dark:text-slate-400 break-all">
                                {uploadedKsFileName || t.noFileChosen}
                              </span>
                            </div>
                          </div>
                          <div>
                            <label className="block text-xs font-semibold text-slate-500 dark:text-slate-400 mb-1">
                              {t.lblKeystoreB64}
                            </label>
                            <input
                              type="text"
                              dir="ltr"
                              value={project.keystoreBase64}
                              onChange={(e) => updateProject('keystoreBase64', e.target.value)}
                              placeholder="Base64 encoded .jks (optional)"
                              className={`${inputCls} font-mono text-xs`}
                            />
                          </div>
                          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                            <div>
                              <label className="block text-xs font-semibold text-slate-500 dark:text-slate-400 mb-1">
                                {t.lblKsPass}
                              </label>
                              <input
                                type="password"
                                dir="ltr"
                                value={project.ksStorePass}
                                onChange={(e) => updateProject('ksStorePass', e.target.value)}
                                className={inputCls}
                              />
                            </div>
                            <div>
                              <label className="block text-xs font-semibold text-slate-500 dark:text-slate-400 mb-1">
                                {t.lblKeyAlias}
                              </label>
                              <input
                                type="text"
                                dir="ltr"
                                value={project.ksKeyAlias}
                                onChange={(e) => updateProject('ksKeyAlias', e.target.value)}
                                className={inputCls}
                              />
                            </div>
                            <div>
                              <label className="block text-xs font-semibold text-slate-500 dark:text-slate-400 mb-1">
                                {t.lblKeyPass}
                              </label>
                              <input
                                type="password"
                                dir="ltr"
                                value={project.ksKeyPass}
                                onChange={(e) => updateProject('ksKeyPass', e.target.value)}
                                className={inputCls}
                              />
                            </div>
                          </div>
                        </div>
                      )}
                    </div>
                  )}

                  {/* Cloud Provider Switcher & Accordion (GitHub Actions / GitLab CI/CD) */}
                  <div data-tour-id="tour-cloud-build" className="mt-3 mb-4 space-y-2.5">
                    <div>
                      <label className="block text-xs font-semibold text-slate-500 dark:text-slate-400 mb-1.5">
                        {t.cloudProviderLbl}
                      </label>
                      <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-slate-100 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
                        <button
                          type="button"
                          onClick={() => {
                            setCloudProvider('github');
                            try {
                              localStorage.setItem(LS_PROVIDER_KEY, 'github');
                            } catch {
                              // ignore storage errors
                            }
                          }}
                          className={`py-2 px-3 rounded-lg text-xs font-bold cursor-pointer transition-colors ${
                            cloudProvider === 'github'
                              ? 'bg-indigo-600 text-white shadow-sm'
                              : 'text-slate-600 dark:text-slate-300'
                          }`}
                        >
                          {t.providerGithub}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setCloudProvider('gitlab');
                            try {
                              localStorage.setItem(LS_PROVIDER_KEY, 'gitlab');
                            } catch {
                              // ignore storage errors
                            }
                          }}
                          className={`py-2 px-3 rounded-lg text-xs font-bold cursor-pointer transition-colors ${
                            cloudProvider === 'gitlab'
                              ? 'bg-orange-600 text-white shadow-sm'
                              : 'text-slate-600 dark:text-slate-300'
                          }`}
                        >
                          {t.providerGitlab}
                        </button>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => setAccCloud((v) => !v)}
                      className="w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-xs font-semibold text-slate-800 dark:text-slate-200 cursor-pointer"
                    >
                      <span className="flex items-center gap-2">
                        <FolderGit2 className="w-4 h-4 text-indigo-500" />
                        <span>
                          {cloudProvider === 'gitlab'
                            ? glConnected
                              ? t.glConnected
                              : t.providerGitlab
                            : cloudConnected
                              ? t.cloudReady
                              : t.accServer}
                        </span>
                      </span>
                      <ChevronDown className={`w-4 h-4 text-slate-500 transition-transform ${accCloud ? 'rotate-180' : ''}`} />
                    </button>

                    {accCloud && cloudProvider === 'github' && (
                      <div className="pt-2 space-y-3">
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          <div>
                            <label className="block text-xs font-semibold text-slate-500 dark:text-slate-400 mb-1">
                              {t.lblUser}
                            </label>
                            <input
                              ref={ghUserRef}
                              type="text"
                              dir="ltr"
                              value={ghConfig.user}
                              onChange={(e) => {
                                setGhConfig((c) => ({ ...c, user: e.target.value }));
                                setErrors((er) => ({ ...er, ghUser: '' }));
                              }}
                              placeholder="username"
                              className={`${inputCls} ${errors.ghUser ? errInputCls : ''}`}
                            />
                            {errors.ghUser && <p className="text-xs text-rose-500 mt-1">{errors.ghUser}</p>}
                          </div>
                          <div>
                            <label className="block text-xs font-semibold text-slate-500 dark:text-slate-400 mb-1">
                              {t.lblRepo}
                            </label>
                            <input
                              ref={ghRepoRef}
                              type="text"
                              dir="ltr"
                              value={ghConfig.repo}
                              onChange={(e) => {
                                setGhConfig((c) => ({ ...c, repo: e.target.value }));
                                setErrors((er) => ({ ...er, ghRepo: '' }));
                              }}
                              placeholder="apk-builder"
                              className={`${inputCls} ${errors.ghRepo ? errInputCls : ''}`}
                            />
                            {errors.ghRepo && <p className="text-xs text-rose-500 mt-1">{errors.ghRepo}</p>}
                          </div>
                        </div>

                        <div>
                          <div className="flex items-center justify-between gap-2 flex-wrap mb-1">
                            <label className="block text-xs font-semibold text-slate-500 dark:text-slate-400">
                              {t.lblToken}
                            </label>
                            <button
                              type="button"
                              onClick={() => openVideoGuide('github')}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-indigo-500/10 hover:bg-indigo-500/20 border border-indigo-500/30 text-indigo-600 dark:text-indigo-400 text-[11px] font-bold cursor-pointer"
                            >
                              <PlayCircle className="w-3.5 h-3.5 shrink-0" />
                              <span>{t.vgWatchShort}</span>
                            </button>
                          </div>
                          <input
                            ref={ghTokenRef}
                            type="password"
                            dir="ltr"
                            value={ghConfig.token}
                            onChange={(e) => {
                              setGhConfig((c) => ({ ...c, token: e.target.value }));
                              setErrors((er) => ({ ...er, ghToken: '' }));
                            }}
                            placeholder="ghp_xxxxxxxxxxxxxxxxxxxx"
                            className={`${inputCls} font-mono ${errors.ghToken ? errInputCls : ''}`}
                          />
                          {errors.ghToken && <p className="text-xs text-rose-500 mt-1">{errors.ghToken}</p>}
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                          <button
                            type="button"
                            onClick={handleTestGithubToken}
                            disabled={verifyingGh}
                            className="w-full py-2.5 px-4 rounded-xl border border-indigo-500/40 bg-indigo-500/10 hover:bg-indigo-500/20 disabled:opacity-60 text-indigo-700 dark:text-indigo-300 text-xs font-bold transition-colors cursor-pointer"
                          >
                            {verifyingGh ? '...' : t.btnTestGhToken}
                          </button>
                          <button
                            type="button"
                            onClick={handleVerifyAndSaveGithub}
                            disabled={verifyingGh}
                            className="w-full py-2.5 px-4 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 text-white text-xs font-semibold transition-colors cursor-pointer"
                          >
                            {verifyingGh ? '...' : t.btnSaveServer}
                          </button>
                        </div>

                        {cloudFeedback && (
                          <div
                            className={`p-3 rounded-xl text-xs font-medium border ${
                              cloudFeedback.type === 'ok'
                                ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/30'
                                : 'bg-rose-500/10 text-rose-600 dark:text-rose-400 border-rose-500/30'
                            }`}
                          >
                            {cloudFeedback.msg}
                          </div>
                        )}
                      </div>
                    )}

                    {accCloud && cloudProvider === 'gitlab' && (
                      <div className="pt-2 space-y-3">
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          <div>
                            <label className="block text-xs font-semibold text-slate-500 dark:text-slate-400 mb-1">
                              {t.glHostLbl}
                            </label>
                            <input
                              type="url"
                              dir="ltr"
                              value={glConfig.host}
                              onChange={(e) => setGlConfig((c) => ({ ...c, host: e.target.value }))}
                              placeholder="https://gitlab.com"
                              className={`${inputCls} font-mono`}
                            />
                          </div>
                          <div>
                            <label className="block text-xs font-semibold text-slate-500 dark:text-slate-400 mb-1">
                              {t.glProjectLbl}
                            </label>
                            <input
                              type="text"
                              dir="ltr"
                              value={glConfig.projectId}
                              onChange={(e) => {
                                setGlConfig((c) => ({ ...c, projectId: e.target.value }));
                                setErrors((er) => ({ ...er, glProject: '' }));
                              }}
                              placeholder="12345678 or user/repo"
                              className={`${inputCls} font-mono ${errors.glProject ? errInputCls : ''}`}
                            />
                            {errors.glProject && <p className="text-xs text-rose-500 mt-1">{errors.glProject}</p>}
                          </div>
                        </div>

                        <div>
                          <label className="block text-xs font-semibold text-slate-500 dark:text-slate-400 mb-1">
                            {t.glTokenLbl}
                          </label>
                          <input
                            type="password"
                            dir="ltr"
                            value={glConfig.token}
                            onChange={(e) => {
                              setGlConfig((c) => ({ ...c, token: e.target.value }));
                              setErrors((er) => ({ ...er, glToken: '' }));
                            }}
                            placeholder="glpat-xxxxxxxxxxxxxxxxxxxx"
                            className={`${inputCls} font-mono ${errors.glToken ? errInputCls : ''}`}
                          />
                          {errors.glToken && <p className="text-xs text-rose-500 mt-1">{errors.glToken}</p>}
                        </div>

                        <button
                          type="button"
                          onClick={handleVerifyAndSaveGitlab}
                          disabled={verifyingGh}
                          className="w-full py-2.5 px-4 rounded-xl bg-orange-600 hover:bg-orange-700 disabled:opacity-60 text-white text-xs font-semibold transition-colors cursor-pointer"
                        >
                          {verifyingGh ? '...' : t.glVerifyBtn}
                        </button>

                        {cloudFeedback && (
                          <div
                            className={`p-3 rounded-xl text-xs font-medium border ${
                              cloudFeedback.type === 'ok'
                                ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/30'
                                : 'bg-rose-500/10 text-rose-600 dark:text-rose-400 border-rose-500/30'
                            }`}
                          >
                            {cloudFeedback.msg}
                          </div>
                        )}
                      </div>
                    )}
                  </div>

                  {/* Clean Action Dock (crisp non-truncating buttons) */}
                  <div className="space-y-2.5">
                    <button
                      type="button"
                      onClick={handleBuildCloudApk}
                      disabled={building}
                      className={`w-full py-3.5 px-4 rounded-xl disabled:opacity-60 text-white text-sm font-bold flex items-center justify-center gap-2 text-center leading-tight transition-colors cursor-pointer ${
                        cloudProvider === 'gitlab'
                          ? 'bg-orange-600 hover:bg-orange-700'
                          : 'bg-emerald-600 hover:bg-emerald-700'
                      }`}
                    >
                      <Zap className="w-4 h-4 shrink-0" />
                      <span>{cloudProvider === 'gitlab' ? t.btnBuildGitlab : t.btnBuild}</span>
                    </button>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      <button
                        type="button"
                        onClick={handleExportGradleZip}
                        className="py-2.5 px-3 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-xs font-semibold flex items-center justify-center gap-1.5 text-center leading-tight transition-colors cursor-pointer"
                      >
                        <FileArchive className="w-4 h-4 shrink-0" />
                        <span>{t.btnExportGradle}</span>
                      </button>

                      <button
                        type="button"
                        onClick={handleExportStandaloneHtml}
                        className="py-2.5 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:border-indigo-500 text-slate-800 dark:text-slate-100 text-xs font-semibold flex items-center justify-center gap-1.5 text-center leading-tight transition-colors cursor-pointer"
                      >
                        <Download className="w-4 h-4 shrink-0" />
                        <span>{t.btnBuildOfflineHtml}</span>
                      </button>
                    </div>
                  </div>

                  {buildProgress !== null && (
                    <div className="mt-3 h-2 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                      <div
                        style={{ width: `${buildProgress}%` }}
                        className="h-full bg-emerald-500 transition-all duration-300"
                      />
                    </div>
                  )}

                  {buildFeedback && (
                    <div
                      className={`mt-3 p-3 rounded-xl text-xs font-medium border ${
                        buildFeedback.type === 'ok'
                          ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/30'
                          : buildFeedback.type === 'err'
                            ? 'bg-rose-500/10 text-rose-600 dark:text-rose-400 border-rose-500/30'
                            : 'bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 border-indigo-500/30'
                      }`}
                    >
                      {buildFeedback.msg}
                    </div>
                  )}

                  {/* Live Cloud Build Tracker & 1-Tap Direct Install Card */}
                  {liveBuildState && (
                    <div
                      ref={buildTrackerRef}
                      className="mt-3.5 p-4 rounded-2xl border-2 border-indigo-500/45 bg-gradient-to-br from-indigo-500/10 via-slate-50 to-emerald-500/5 dark:from-indigo-500/15 dark:via-slate-900 dark:to-emerald-500/10 space-y-3 shadow-md"
                    >
                      <div className="flex items-center justify-between gap-2 flex-wrap">
                        <div className="flex items-center gap-2 text-xs font-bold text-slate-900 dark:text-slate-100">
                          {liveBuildState.status === 'completed' ? (
                            liveBuildState.conclusion === 'success' ? (
                              <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
                            ) : (
                              <XCircle className="w-4 h-4 text-rose-500 shrink-0" />
                            )
                          ) : (
                            <span className="w-2.5 h-2.5 rounded-full bg-indigo-500 animate-ping shrink-0" />
                          )}
                          <span>
                            {t.ltTitle} ({liveBuildState.appName})
                          </span>
                        </div>
                        <span
                          dir="ltr"
                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-slate-900/10 dark:bg-slate-800 text-[11px] font-mono font-bold tabular-nums text-slate-700 dark:text-slate-200"
                        >
                          <Timer className="w-3 h-3" />
                          {`${String(Math.floor(liveBuildState.elapsedSec / 60)).padStart(2, '0')}:${String(
                            liveBuildState.elapsedSec % 60
                          ).padStart(2, '0')}`}
                        </span>
                      </div>

                      <div className="flex items-center justify-between gap-2 text-xs font-semibold text-slate-600 dark:text-slate-300">
                        <span>
                          {liveBuildState.currentStepLabel ||
                            (liveBuildState.status === 'completed'
                              ? liveBuildState.conclusion === 'success'
                                ? t.ltDoneOk
                                : t.ltDoneErr
                              : liveBuildState.status === 'in_progress'
                                ? t.ltRunning
                                : t.ltQueued)}
                        </span>
                        <span className="font-mono font-bold tabular-nums">{liveBuildState.progressPercent}%</span>
                      </div>

                      <div className="h-2.5 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                        <div
                          style={{ width: `${liveBuildState.progressPercent}%` }}
                          className={`h-full transition-all duration-700 ${
                            liveBuildState.status === 'completed'
                              ? liveBuildState.conclusion === 'success'
                                ? 'bg-emerald-500'
                                : 'bg-rose-500'
                              : 'bg-indigo-500 animate-pulse'
                          }`}
                        />
                      </div>

                      {liveBuildState.errorSummary && liveBuildState.conclusion !== 'success' && (
                        <div className="p-2.5 rounded-xl bg-rose-500/10 border border-rose-500/30 text-[11px] text-rose-700 dark:text-rose-300 break-words">
                          {liveBuildState.errorSummary}
                        </div>
                      )}

                      {liveBuildState.installAsset && (
                        liveBuildState.installAsset.assetName.toLowerCase().endsWith('.apk') ? (
                          <button
                            type="button"
                            onClick={() =>
                              handleDirectApkInstall(
                                liveBuildState.installAsset!.downloadUrl,
                                liveBuildState.installAsset!.assetName
                              )
                            }
                            className="w-full py-3 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs sm:text-sm font-extrabold flex items-center justify-center gap-2 shadow-lg shadow-emerald-600/30 transition-all cursor-pointer"
                          >
                            <Download className="w-4 h-4 shrink-0" />
                            <span>
                              {t.ltInstallBtn} ({liveBuildState.installAsset.assetName})
                            </span>
                          </button>
                        ) : (
                          <a
                            href={liveBuildState.installAsset.downloadUrl}
                            target="_blank"
                            rel="noreferrer"
                            className="w-full py-3 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs sm:text-sm font-extrabold flex items-center justify-center gap-2 shadow-lg shadow-emerald-600/30 transition-all"
                          >
                            <Download className="w-4 h-4 shrink-0" />
                            <span>
                              {t.ltInstallBtn} ({liveBuildState.installAsset.assetName})
                            </span>
                          </a>
                        )
                      )}

                      {apkInstallStatus && (
                        <div className="p-2.5 rounded-xl bg-indigo-500/15 border border-indigo-500/30 space-y-1.5">
                          <div className="text-[11px] font-bold text-indigo-600 dark:text-indigo-300">
                            {apkInstallStatus.label}
                          </div>
                          <div className="h-1.5 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                            <div
                              style={{ width: `${apkInstallStatus.pct}%` }}
                              className="h-full bg-indigo-500 transition-all duration-200"
                            />
                          </div>
                        </div>
                      )}
                    </div>
                  )}

                  {buildLinks && (
                    <div className="mt-3 flex flex-wrap gap-2">
                      <a
                        href={liveBuildState?.workflowUrl || buildLinks.workflowUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="flex-1 min-w-[140px] py-2.5 px-3 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold text-center"
                      >
                        {buildLinks.provider === 'gitlab' ? 'GitLab Pipelines' : 'GitHub Actions'}{' '}
                        {liveBuildState ? `(${liveBuildState.status})` : ''}
                      </a>
                      <a
                        href={liveBuildState?.installAsset?.releaseUrl || buildLinks.actionsUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="flex-1 min-w-[140px] py-2.5 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-800 dark:text-slate-100 text-xs font-semibold text-center"
                      >
                        {buildLinks.provider === 'gitlab' ? 'GitLab Jobs' : 'GitHub Releases'}
                      </a>
                    </div>
                  )}
                </section>
              </div>
            ) : null}
          </div>

          {/* Right Column: Live Android Phone Preview */}
          <div data-tour-id="tour-preview" className={activeTab === 'preview' ? 'block' : 'hidden lg:block'}>
            <PhonePreview
              state={project}
              zipEntries={zipEntries}
              zipEntryHtml={zipEntryHtml}
              isViteProject={isViteZip}
              reloadNonce={previewNonce}
              onReload={() => {
                setPreviewNonce((n) => n + 1);
                showToast(t.toastPreviewUpdated);
              }}
              labels={{
                title: t.lblLivePreview,
                reload: t.btnReloadPreview,
                viteNotice: t.viteZipDetected,
              }}
            />
          </div>
        </div>
      </main>

      {/* Mobile Bottom Navigation (with Android/iOS safe-area clearance) */}
      <nav className="lg:hidden fixed bottom-0 inset-x-0 z-40 pt-2 pb-[max(1.5rem,env(safe-area-inset-bottom,20px))] bg-white/95 dark:bg-slate-950/95 backdrop-blur-md border-t border-slate-200 dark:border-slate-800 grid grid-cols-3 shadow-[0_-4px_20px_rgba(0,0,0,0.08)]">
        <button
          type="button"
          onClick={() => setActiveTab('studio')}
          className={`flex flex-col items-center justify-center gap-0.5 px-1 text-[11px] font-semibold cursor-pointer ${
            activeTab === 'studio' ? 'text-indigo-600 dark:text-indigo-400' : 'text-slate-500 dark:text-slate-400'
          }`}
        >
          <Pencil className="w-4 h-4 shrink-0" />
          <span className="text-center leading-tight">{t.tabStudio}</span>
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('preview')}
          className={`flex flex-col items-center justify-center gap-0.5 px-1 text-[11px] font-semibold cursor-pointer ${
            activeTab === 'preview' ? 'text-indigo-600 dark:text-indigo-400' : 'text-slate-500 dark:text-slate-400'
          }`}
        >
          <Smartphone className="w-4 h-4 shrink-0" />
          <span className="text-center leading-tight">{t.tabPreview}</span>
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('apps')}
          className={`flex flex-col items-center justify-center gap-0.5 px-1 text-[11px] font-semibold cursor-pointer ${
            activeTab === 'apps' ? 'text-indigo-600 dark:text-indigo-400' : 'text-slate-500 dark:text-slate-400'
          }`}
        >
          <Package className="w-4 h-4 shrink-0" />
          <span className="text-center leading-tight">{t.tabApps}</span>
        </button>
      </nav>
    </div>
  );
}
