export type UiLang = 'ar' | 'en' | 'fr' | 'es' | 'tr' | 'id' | 'ur';
export type SourceLang = 'html' | 'js' | 'py' | 'md' | 'zip' | 'demo';
export type TemplateKey =
  | 'bridge'
  | 'store'
  | 'azkar'
  | 'quran'
  | 'ai'
  | 'fitness'
  | 'portfolio'
  | 'restaurant';
export type GradStyle = 'diagonal' | 'vertical' | 'radial' | 'solid';
export type Orientation = 'portrait' | 'unspecified' | 'landscape';
export type BuildFormat = 'debug' | 'release' | 'aab';
export type ActiveTab = 'studio' | 'preview' | 'apps';

export type IconSymbol =
  | 'letter'
  | 'spark'
  | 'code'
  | 'check'
  | 'bag'
  | 'book'
  | 'tasbeeh'
  | 'video'
  | 'music'
  | 'game'
  | 'chat'
  | 'tools'
  | 'health'
  | 'cloud'
  | 'rocket'
  | 'shield';

export interface ZipAssetEntry {
  path: string;
  data: Uint8Array;
}

export type BuilderMode = 'nocode' | 'url' | 'code';
export type NoCodeType = 'pages' | 'website' | 'card';
export type NoCodeNavStyle = 'pills' | 'bar' | 'tabs';
export type CloudProvider = 'github' | 'gitlab';
export type SplashDuration = '1.0s' | '1.5s' | '2.0s' | '3.0s';
export type SplashAnimation = 'fade' | 'bounce' | 'slide';

export interface NoCodePageItem {
  id: string;
  title: string;
  body: string;
  imageDataUrl: string | null;
  linkLabel: string;
  linkUrl: string;
}

export interface NoCodeConfig {
  type: NoCodeType;
  navStyle: NoCodeNavStyle;
  pages: NoCodePageItem[];
  websiteUrl: string;
  websiteDirectNative?: boolean;
  websiteNavHome: boolean;
  websiteNavShare: boolean;
  websiteNavWhatsapp: boolean;
  websiteNavRefresh: boolean;
  websiteWhatsapp: string;
  cardName: string;
  cardRole: string;
  cardBio: string;
  cardLogoDataUrl: string | null;
  cardPhone: string;
  cardWhatsapp: string;
  cardLocation: string;
  cardSocialUrl: string;
}

export interface SavedVaultProject {
  id: string;
  label: string;
  savedAt: string;
  project: StudioProjectState;
}

export interface SavedKeystoreItem {
  id: string;
  packageId: string;
  appName: string;
  ksKeyAlias: string;
  ksStorePass: string;
  ksKeyPass: string;
  keystoreBase64: string;
  savedAt: string;
}

export interface StudioProjectState {
  appId: string;
  appName: string;
  packageId: string;
  verName: string;
  verCode: number;
  orientation: Orientation;
  brandColor: string;
  selectedSymbol: IconSymbol;
  gradStyle: GradStyle;
  uploadedIconDataUrl: string | null;
  enableSplash: boolean;
  splashShowLogo: boolean;
  splashBgColor: string;
  splashDuration: SplashDuration;
  splashAnimation: SplashAnimation;
  splashTagline: string;
  splashShowSpinner: boolean;
  enableLocalNotifs: boolean;
  enablePersistentBg: boolean;
  bgNotifTitle: string;
  bgNotifText: string;
  enableActivationLock: boolean;
  activationPin: string;
  activationTitle: string;
  activationMessage: string;
  enableSupportBtn: boolean;
  supportLabel: string;
  supportUrl: string;
  enableCheckoutBtn: boolean;
  checkoutLabel: string;
  checkoutUrl: string;
  enableQrScanner: boolean;
  enableOtaConfig: boolean;
  otaConfigUrl: string;
  enableBiometricLock: boolean;
  enableSmartCache: boolean;
  enablePullToRefresh: boolean;
  enableOfflinePage: boolean;
  enableWebPerms: boolean;
  enableExternalLinks: boolean;
  enableStatusBarColor: boolean;
  enableFlagSecure: boolean;
  fullScreen: boolean;
  allowInternet: boolean;
  enableMediaEngine: boolean;
  enableBgService: boolean;
  enableTflite: boolean;
  autoDetectPermissions?: boolean;
  builderMode: BuilderMode;
  noCode: NoCodeConfig;
  sourceLang: SourceLang;
  templateKey: TemplateKey;
  sourceCode: string;
  buildFormat: BuildFormat;
  keystoreBase64: string;
  ksStorePass: string;
  ksKeyAlias: string;
  ksKeyPass: string;
}

export interface GithubConfig {
  user: string;
  repo: string;
  token: string;
}

export interface GitlabConfig {
  host: string;
  projectId: string;
  token: string;
}

export interface ConsoleLogEntry {
  id: string;
  time: string;
  level: 'log' | 'warn' | 'error';
  text: string;
}

export interface ActiveCloudBuildState {
  repoOwner: string;
  repoName: string;
  appName: string;
  startTime: number;
  runId?: number;
  commitSha: string;
  status: 'queued' | 'in_progress' | 'completed';
  conclusion: string | null;
  progressPercent: number;
  currentStepLabel: string;
  provider: CloudProvider;
  workflowUrl: string;
  actionsUrl: string;
  releaseTag: string;
  installAsset: { assetName: string; downloadUrl: string; releaseUrl: string } | null;
  errorSummary?: string;
}

export interface CloudBuildHistoryEntry {
  id: string | number;
  appName: string;
  repoName: string;
  provider: CloudProvider;
  status: 'queued' | 'in_progress' | 'completed';
  conclusion: string | null;
  createdAt: string;
  progressPercent: number;
  workflowUrl: string;
  commitSha?: string;
  assetName?: string;
  downloadUrl?: string;
  errorSummary?: string;
}

export interface DetailedAppError {
  id: string;
  source: 'editor' | 'preview' | 'json' | 'gemini' | 'github';
  title: string;
  message: string;
  line?: number;
  column?: number;
  tip: string;
  codeSnippet?: string;
  rawDetails?: string;
}

export interface GithubReleaseAsset {
  id: number;
  name: string;
  size: number;
  browser_download_url: string;
}

export interface GithubReleaseItem {
  id: number;
  tag_name: string;
  name: string;
  published_at: string;
  html_url: string;
  body: string;
  assets: GithubReleaseAsset[];
  meta?: Partial<StudioProjectState> & {
    apkFileName?: string;
    aabFileName?: string;
    themeColor?: string;
    iconSymbol?: IconSymbol;
    versionName?: string;
    versionCode?: number;
    buildFormat?: BuildFormat;
  };
}

export interface AppConfigPayload {
  appId: string;
  appName: string;
  packageId: string;
  versionCode: number;
  versionName: string;
  apkFileName: string;
  aabFileName: string;
  lang: SourceLang;
  themeColor: string;
  iconSymbol: IconSymbol;
  gradStyle: GradStyle;
  orientation: Orientation;
  buildFormat: BuildFormat;
  enableSplash: boolean;
  splashShowLogo: boolean;
  splashColor: string;
  splashDurationMs: number;
  splashAnimation: SplashAnimation;
  splashTagline: string;
  splashShowSpinner: boolean;
  directWebsiteUrl: string;
  isViteProject: boolean;
  enableLocalNotifs: boolean;
  enablePersistentBg: boolean;
  bgNotifTitle: string;
  bgNotifText: string;
  enableActivationLock: boolean;
  activationPin: string;
  activationTitle: string;
  activationMessage: string;
  enableSupportBtn: boolean;
  supportLabel: string;
  supportUrl: string;
  enableCheckoutBtn: boolean;
  checkoutLabel: string;
  checkoutUrl: string;
  enableQrScanner: boolean;
  enableOtaConfig: boolean;
  otaConfigUrl: string;
  enableBiometricLock: boolean;
  enableSmartCache: boolean;
  pullToRefresh: boolean;
  offlinePage: boolean;
  webPerms: boolean;
  externalLinks: boolean;
  statusBarColor: boolean;
  flagSecure: boolean;
  fullScreen: boolean;
  allowInternet: boolean;
  enableMediaEngine: boolean;
  enableBgService: boolean;
  enableTflite: boolean;
  entryHtml: string;
  ksStorePass: string;
  ksKeyAlias: string;
  ksKeyPass: string;
  hasCustomKs: boolean;
}
