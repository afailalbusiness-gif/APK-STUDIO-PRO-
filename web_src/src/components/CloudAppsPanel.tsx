/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Download,
  Edit3,
  ExternalLink,
  History,
  Loader2,
  Package,
  RefreshCw,
  Rocket,
  Search,
  Share2,
  Smartphone,
  XCircle,
} from 'lucide-react';
import {
  ActiveCloudBuildState,
  CloudBuildHistoryEntry,
  GithubConfig,
  GithubReleaseItem,
  GradStyle,
  IconSymbol,
} from '../types';
import { buildIconSvg } from '../utils/iconEngine';

interface InstalledAppItem {
  appName: string;
  packageName: string;
  versionName: string;
  versionCode: number;
  size: number;
}

interface CloudAppsPanelProps {
  ghConfig: GithubConfig;
  releases: GithubReleaseItem[];
  loading: boolean;
  error: string | null;
  activeBuild: ActiveCloudBuildState | null;
  buildHistory: CloudBuildHistoryEntry[];
  elapsedSeconds: number;
  onRefresh: () => void;
  onLoadRelease: (rel: GithubReleaseItem) => void;
  onQuickUpdate: (rel: GithubReleaseItem) => void;
  onInstallApk?: (url: string, fileName: string) => void;
  onViewErrorDetails?: (entry: CloudBuildHistoryEntry) => void;
  labels: {
    title: string;
    refresh: string;
    placeholder: string;
    empty: string;
    loadToEdit: string;
    quickUpdate: string;
    viewRelease: string;
    downloadAsset: string;
    shareInstalledApps: string;
    installedAppsTitle: string;
    shareApk: string;
    browserInstalledNotice: string;
    searchAppsPh: string;
    activeTrackerTitle: string;
    historyLogTitle: string;
    historyEmpty: string;
    statusSucceeded: string;
    statusInProgress: string;
    statusFailed: string;
    viewErrorDetails: string;
    downloadApkBtn: string;
    elapsedLbl: string;
  };
}

function formatBytes(bytes: number): string {
  if (!bytes) return '0 KB';
  const mb = bytes / (1024 * 1024);
  if (mb >= 1) return `${mb.toFixed(1)} MB`;
  return `${Math.round(bytes / 1024)} KB`;
}

function formatDuration(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const m = String(Math.floor(s / 60)).padStart(2, '0');
  const r = String(s % 60).padStart(2, '0');
  return `${m}:${r}`;
}

interface LocalRepoIconEntry {
  imageDataUrl?: string | null;
  brandColor?: string;
  selectedSymbol?: IconSymbol;
  gradStyle?: GradStyle;
}

function findLocalSavedIcon(
  owner: string,
  repo: string,
  packageId?: string,
  appId?: string,
  appName?: string
): LocalRepoIconEntry {
  const fullRepo = owner && repo ? `${owner}/${repo}` : '';
  const candidateKeys = [fullRepo, packageId, appId, appName].filter(Boolean) as string[];
  try {
    const rawIcons = localStorage.getItem('apk_studio_repo_icons_v1');
    if (rawIcons) {
      const map = JSON.parse(rawIcons) as Record<string, LocalRepoIconEntry>;
      for (const k of candidateKeys) {
        if (map[k]) return map[k];
      }
    }
  } catch {
    // ignore storage errors
  }
  try {
    const rawSnaps = localStorage.getItem('apk_studio_pro_cloud_snapshots_v26');
    if (rawSnaps) {
      const snaps = JSON.parse(rawSnaps) as Record<string, { uploadedIconDataUrl?: string | null; brandColor?: string; selectedSymbol?: IconSymbol; gradStyle?: GradStyle }>;
      for (const k of candidateKeys) {
        const hit = snaps[k];
        if (hit) {
          return {
            imageDataUrl: hit.uploadedIconDataUrl,
            brandColor: hit.brandColor,
            selectedSymbol: hit.selectedSymbol,
            gradStyle: hit.gradStyle,
          };
        }
      }
    }
  } catch {
    // ignore storage errors
  }
  try {
    const rawState = localStorage.getItem('apk_studio_pro_state_v26');
    if (rawState) {
      const st = JSON.parse(rawState) as { packageId?: string; appName?: string; uploadedIconDataUrl?: string | null; brandColor?: string; selectedSymbol?: IconSymbol; gradStyle?: GradStyle };
      if (
        (packageId && st.packageId === packageId) ||
        (appName && st.appName && st.appName === appName)
      ) {
        return {
          imageDataUrl: st.uploadedIconDataUrl,
          brandColor: st.brandColor,
          selectedSymbol: st.selectedSymbol,
          gradStyle: st.gradStyle,
        };
      }
    }
  } catch {
    // ignore storage errors
  }
  return {};
}

interface CloudAppIconProps {
  owner: string;
  repo: string;
  appName: string;
  packageId?: string;
  appId?: string;
  themeColor?: string;
  iconSymbol?: IconSymbol;
  gradStyle?: GradStyle;
  size?: number;
}

const CloudAppIcon: React.FC<CloudAppIconProps> = ({
  owner,
  repo,
  appName,
  packageId,
  appId,
  themeColor,
  iconSymbol,
  gradStyle,
  size = 44,
}) => {
  const cleanOwner = owner.trim();
  const cleanRepo = repo.trim();
  const repoIconUrl =
    cleanOwner && cleanRepo
      ? `https://raw.githubusercontent.com/${encodeURIComponent(cleanOwner)}/${encodeURIComponent(cleanRepo)}/main/app/src/main/res/mipmap-xxxhdpi/ic_launcher.png`
      : '';

  const [stage, setStage] = useState<'repo' | 'local' | 'svg'>(() =>
    repoIconUrl ? 'repo' : 'local'
  );

  useEffect(() => {
    setStage(repoIconUrl ? 'repo' : 'local');
  }, [repoIconUrl]);

  const localSaved = findLocalSavedIcon(cleanOwner, cleanRepo, packageId, appId, appName);

  if (stage === 'repo' && repoIconUrl) {
    return (
      <img
        src={repoIconUrl}
        alt={appName}
        width={size}
        height={size}
        onError={() => setStage('local')}
        style={{ width: size, height: size }}
        className="rounded-xl object-cover shrink-0 border border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 shadow-sm"
      />
    );
  }

  if (stage !== 'svg' && localSaved.imageDataUrl) {
    return (
      <img
        src={localSaved.imageDataUrl}
        alt={appName}
        width={size}
        height={size}
        onError={() => setStage('svg')}
        style={{ width: size, height: size }}
        className="rounded-xl object-cover shrink-0 border border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 shadow-sm"
      />
    );
  }

  const candidateSym = iconSymbol || localSaved.selectedSymbol;
  const safeVectorSym: IconSymbol =
    candidateSym && candidateSym !== 'letter' ? candidateSym : 'rocket';

  const svgMarkup = buildIconSvg({
    size,
    col: themeColor || localSaved.brandColor || '#6366f1',
    sym: safeVectorSym,
    grad: gradStyle || localSaved.gradStyle || 'diagonal',
    name: '',
  });

  return (
    <div
      className="shrink-0 drop-shadow-sm"
      dangerouslySetInnerHTML={{ __html: svgMarkup }}
    />
  );
};

const MOCK_INSTALLED_APPS: InstalledAppItem[] = [
  { appName: 'WhatsApp Messenger', packageName: 'com.whatsapp', versionName: '2.24.10.78', versionCode: 241078, size: 48200000 },
  { appName: 'Telegram', packageName: 'org.telegram.messenger', versionName: '10.14.2', versionCode: 35420, size: 64100000 },
  { appName: 'Spotify Music', packageName: 'com.spotify.music', versionName: '8.9.32.536', versionCode: 8932536, size: 78500000 },
  { appName: 'Instagram', packageName: 'com.instagram.android', versionName: '320.0.0.36.109', versionCode: 320000000, size: 92000000 },
  { appName: 'YouTube', packageName: 'com.google.android.youtube', versionName: '19.16.38', versionCode: 191638000, size: 85400000 },
];

export const CloudAppsPanel: React.FC<CloudAppsPanelProps> = ({
  ghConfig,
  releases,
  loading,
  error,
  activeBuild,
  buildHistory,
  elapsedSeconds,
  onRefresh,
  onLoadRelease,
  onQuickUpdate,
  onInstallApk,
  onViewErrorDetails,
  labels,
}) => {
  const hasCredentials = Boolean(ghConfig.user.trim() && ghConfig.repo.trim() && ghConfig.token.trim());
  const [installedApps, setInstalledApps] = useState<InstalledAppItem[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [isBrowserDemo, setIsBrowserDemo] = useState(false);

  useEffect(() => {
    try {
      const bridge = (window as unknown as { AndroidBridge?: { getInstalledApps?: () => string } }).AndroidBridge;
      if (bridge && typeof bridge.getInstalledApps === 'function') {
        const raw = bridge.getInstalledApps();
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed) && parsed.length > 0) {
          setInstalledApps(parsed);
          setIsBrowserDemo(false);
          return;
        }
      }
    } catch (_: unknown) {}
    setInstalledApps(MOCK_INSTALLED_APPS);
    setIsBrowserDemo(true);
  }, []);

  const handleShareApk = (pkg: string, name: string) => {
    try {
      const bridge = (window as unknown as { AndroidBridge?: { shareInstalledApk?: (p: string) => void } }).AndroidBridge;
      if (bridge && typeof bridge.shareInstalledApk === 'function') {
        bridge.shareInstalledApk(pkg);
        return;
      }
    } catch (_: unknown) {}
    alert(`[Browser Demo] Sharing APK for ${name} (${pkg}) via System Share Sheet.`);
  };

  const filteredApps = installedApps.filter(
    (app) =>
      app.appName.toLowerCase().includes(searchQuery.toLowerCase()) ||
      app.packageName.toLowerCase().includes(searchQuery.toLowerCase())
  );

  return (
    <div className="space-y-6">
      {/* 1. Active Upload & Build Tracker */}
      {activeBuild && (
        <div className="rounded-2xl border-2 border-indigo-500/45 bg-gradient-to-br from-indigo-500/10 via-sky-500/5 to-emerald-500/10 p-5 shadow-md space-y-3">
          <div className="flex items-start justify-between gap-3 flex-wrap">
            <div className="flex items-center gap-3 min-w-0">
              <CloudAppIcon
                owner={activeBuild.repoOwner || ghConfig.user}
                repo={activeBuild.repoName || ghConfig.repo}
                appName={activeBuild.appName}
                size={42}
              />
              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  {activeBuild.status === 'completed' && activeBuild.conclusion === 'success' ? (
                    <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
                  ) : activeBuild.status === 'completed' ? (
                    <XCircle className="w-4 h-4 text-rose-500 shrink-0" />
                  ) : (
                    <Loader2 className="w-4 h-4 text-indigo-500 animate-spin shrink-0" />
                  )}
                  <h2 className="text-sm font-extrabold text-slate-900 dark:text-white break-words">
                    {labels.activeTrackerTitle}
                  </h2>
                </div>
                <p className="text-xs text-slate-600 dark:text-slate-300 font-semibold break-words mt-0.5">
                  {activeBuild.appName} · {activeBuild.repoOwner}/{activeBuild.repoName}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 flex-wrap">
              <span className="px-2.5 py-1 rounded-lg bg-slate-900 text-white text-xs font-mono font-bold tabular-nums">
                {labels.elapsedLbl}: {formatDuration(elapsedSeconds)}
              </span>
              <span className="px-2.5 py-1 rounded-lg bg-indigo-600 text-white text-xs font-mono font-extrabold tabular-nums">
                {activeBuild.progressPercent}%
              </span>
            </div>
          </div>

          <div className="h-2.5 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
            <div
              style={{ width: `${activeBuild.progressPercent}%` }}
              className={`h-full rounded-full transition-all duration-500 ${
                activeBuild.status === 'completed' && activeBuild.conclusion !== 'success'
                  ? 'bg-rose-500'
                  : activeBuild.status === 'completed'
                    ? 'bg-emerald-500'
                    : 'bg-gradient-to-r from-indigo-500 to-sky-500'
              }`}
            />
          </div>

          <div className="flex items-center justify-between gap-2 flex-wrap text-xs">
            <span className="font-semibold text-slate-700 dark:text-slate-200 break-words">
              {activeBuild.currentStepLabel}
            </span>
            <div className="flex items-center gap-2 flex-wrap">
              {activeBuild.status === 'completed' &&
                activeBuild.conclusion !== 'success' &&
                onViewErrorDetails && (
                  <button
                    type="button"
                    onClick={() =>
                      onViewErrorDetails({
                        id: activeBuild.runId || activeBuild.commitSha || 'active',
                        appName: activeBuild.appName,
                        repoName: `${activeBuild.repoOwner}/${activeBuild.repoName}`,
                        provider: activeBuild.provider,
                        status: activeBuild.status,
                        conclusion: activeBuild.conclusion,
                        createdAt: new Date(activeBuild.startTime).toISOString(),
                        progressPercent: activeBuild.progressPercent,
                        workflowUrl: activeBuild.workflowUrl,
                        commitSha: activeBuild.commitSha,
                        errorSummary: activeBuild.errorSummary,
                      })
                    }
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-extrabold cursor-pointer shadow-sm"
                  >
                    <AlertTriangle className="w-3.5 h-3.5" />
                    <span>{labels.viewErrorDetails}</span>
                  </button>
                )}
              {activeBuild.installAsset && onInstallApk && (
                <button
                  type="button"
                  onClick={() =>
                    onInstallApk(
                      activeBuild.installAsset!.downloadUrl,
                      activeBuild.installAsset!.assetName
                    )
                  }
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold cursor-pointer shadow-sm"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>{labels.downloadApkBtn}</span>
                </button>
              )}
              {activeBuild.workflowUrl && (
                <a
                  href={activeBuild.workflowUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-bold text-slate-700 dark:text-slate-200 hover:border-indigo-500"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  <span>GitHub Actions</span>
                </a>
              )}
            </div>
          </div>
        </div>
      )}

      {/* 2. Cloud Build History Log */}
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-sm">
        <div className="flex items-center justify-between gap-3 flex-wrap mb-4">
          <div className="flex items-center gap-2.5">
            <span className="w-8 h-8 rounded-lg bg-violet-500/10 text-violet-600 dark:text-violet-400 flex items-center justify-center shrink-0">
              <History className="w-4 h-4" />
            </span>
            <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
              {labels.historyLogTitle}
            </h2>
          </div>
          <button
            type="button"
            onClick={onRefresh}
            disabled={loading || !hasCredentials}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:border-indigo-500 disabled:opacity-50 cursor-pointer shrink-0"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>{labels.refresh}</span>
          </button>
        </div>

        {buildHistory.length === 0 ? (
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 py-4">{labels.historyEmpty}</p>
        ) : (
          <div className="space-y-2.5">
            {buildHistory.map((item) => {
              const isSuccess = item.status === 'completed' && item.conclusion === 'success';
              const isFailed = item.status === 'completed' && item.conclusion !== 'success';
              const isRunning = item.status !== 'completed';
              const pct = isRunning ? Math.max(15, item.progressPercent || 45) : 100;
              const repoParts = item.repoName.includes('/')
                ? item.repoName.split('/')
                : [ghConfig.user, ghConfig.repo];
              const itemOwner = repoParts[0] || ghConfig.user;
              const itemRepo = repoParts[1] || ghConfig.repo;

              return (
                <div
                  key={item.id}
                  className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/75 dark:bg-slate-950/60 space-y-2.5"
                >
                  <div className="flex items-start justify-between gap-2.5 flex-wrap">
                    <div className="flex items-center gap-3 min-w-0 flex-1">
                      <CloudAppIcon
                        owner={itemOwner}
                        repo={itemRepo}
                        appName={item.appName}
                        size={40}
                      />
                      <div className="min-w-0 flex-1 space-y-0.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-sm font-extrabold text-slate-900 dark:text-slate-100 break-words">
                            {item.appName}
                          </span>
                          <span
                            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-extrabold ${
                              isSuccess
                                ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                                : isFailed
                                  ? 'bg-rose-500/15 text-rose-700 dark:text-rose-300'
                                  : 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                            }`}
                          >
                            {isRunning && <Clock className="w-3 h-3 animate-spin" />}
                            <span>
                              {isSuccess
                                ? labels.statusSucceeded
                                : isFailed
                                  ? labels.statusFailed
                                  : labels.statusInProgress}
                            </span>
                          </span>
                        </div>
                        <div className="text-xs text-slate-500 dark:text-slate-400 font-mono break-all">
                          {item.repoName} · {new Date(item.createdAt).toLocaleString()}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 flex-wrap">
                      {isSuccess && item.downloadUrl && onInstallApk && (
                        <button
                          type="button"
                          onClick={() => onInstallApk(item.downloadUrl!, item.assetName || 'app-release.apk')}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer"
                        >
                          <Download className="w-3.5 h-3.5" />
                          <span>{labels.downloadApkBtn}</span>
                        </button>
                      )}
                      {isFailed && onViewErrorDetails && (
                        <button
                          type="button"
                          onClick={() => onViewErrorDetails(item)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold cursor-pointer"
                        >
                          <AlertTriangle className="w-3.5 h-3.5" />
                          <span>{labels.viewErrorDetails}</span>
                        </button>
                      )}
                      {item.workflowUrl && (
                        <a
                          href={item.workflowUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:border-indigo-500"
                        >
                          <ExternalLink className="w-3.5 h-3.5" />
                          <span>Actions</span>
                        </a>
                      )}
                    </div>
                  </div>

                  {/* Mini Progress Bar */}
                  <div className="h-1.5 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                    <div
                      style={{ width: `${pct}%` }}
                      className={`h-full rounded-full transition-all duration-300 ${
                        isSuccess
                          ? 'bg-emerald-500'
                          : isFailed
                            ? 'bg-rose-500'
                            : 'bg-indigo-500 animate-pulse'
                      }`}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* 3. Published Releases List */}
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-sm">
        <div className="flex items-center justify-between gap-3 flex-wrap mb-5">
          <div className="flex items-center gap-2.5">
            <span className="w-8 h-8 rounded-lg bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 flex items-center justify-center shrink-0">
              <Package className="w-4 h-4" />
            </span>
            <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">{labels.title}</h2>
          </div>
          <button
            type="button"
            onClick={onRefresh}
            disabled={loading || !hasCredentials}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:border-indigo-500 disabled:opacity-50 cursor-pointer shrink-0"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>{labels.refresh}</span>
          </button>
        </div>

        {!hasCredentials ? (
          <p className="text-sm text-slate-500 dark:text-slate-400 py-6">{labels.placeholder}</p>
        ) : loading ? (
          <div className="space-y-3">
            {[1, 2, 3].map((n) => (
              <div
                key={n}
                className="h-24 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-100/70 dark:bg-slate-800/40 animate-pulse"
              />
            ))}
          </div>
        ) : error ? (
          <div className="p-4 rounded-xl border border-rose-500/30 bg-rose-500/10 text-sm text-rose-600 dark:text-rose-400">
            {error}
          </div>
        ) : releases.length === 0 ? (
          <p className="text-sm text-slate-500 dark:text-slate-400 py-6">{labels.empty}</p>
        ) : (
          <div className="divide-y divide-slate-200 dark:divide-slate-800">
            {releases.map((rel) => {
              const meta = rel.meta;
              const appTitle = meta?.appName || rel.name || rel.tag_name;
              const dateStr = rel.published_at ? new Date(rel.published_at).toLocaleDateString() : '';

              return (
                <div key={rel.id} className="py-4 first:pt-0 last:pb-0">
                  <div className="flex items-start justify-between gap-3 flex-wrap">
                    <div className="flex items-center gap-3 min-w-0">
                      <CloudAppIcon
                        owner={ghConfig.user}
                        repo={ghConfig.repo}
                        appName={appTitle}
                        packageId={meta?.packageId}
                        appId={meta?.appId}
                        themeColor={meta?.themeColor}
                        iconSymbol={meta?.iconSymbol}
                        gradStyle={meta?.gradStyle}
                        size={46}
                      />
                      <div className="min-w-0">
                        <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100 break-words">
                          {appTitle}
                        </h3>
                        <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
                          {meta?.packageId && <span className="font-mono break-all">{meta.packageId}</span>}
                          {meta?.packageId && <span aria-hidden="true">·</span>}
                          <span>{meta?.versionName ? `v${meta.versionName}` : rel.tag_name}</span>
                          {meta?.buildFormat && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span>{meta.buildFormat.toUpperCase()}</span>
                            </>
                          )}
                          {dateStr && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span>{dateStr}</span>
                            </>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 flex-wrap">
                      <button
                        type="button"
                        onClick={() => onQuickUpdate(rel)}
                        className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold cursor-pointer shrink-0 shadow-md ring-2 ring-indigo-500/20"
                      >
                        <Rocket className="w-3.5 h-3.5 animate-pulse" />
                        <span>{labels.quickUpdate}</span>
                      </button>
                      {meta && (
                        <button
                          type="button"
                          onClick={() => onLoadRelease(rel)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-semibold text-slate-800 dark:text-slate-200 hover:border-indigo-500 cursor-pointer shrink-0"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                          <span>{labels.loadToEdit}</span>
                        </button>
                      )}
                      <a
                        href={rel.html_url}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold text-slate-700 dark:text-slate-300 hover:border-indigo-500 shrink-0"
                      >
                        <ExternalLink className="w-3.5 h-3.5" />
                        <span>{labels.viewRelease}</span>
                      </a>
                    </div>
                  </div>

                  {rel.assets && rel.assets.length > 0 && (
                    <div className="flex flex-wrap items-center gap-2 mt-3">
                      {rel.assets.map((asset) => {
                        const isApk = asset.name.toLowerCase().endsWith('.apk');
                        if (isApk && onInstallApk) {
                          return (
                            <button
                              key={asset.id}
                              type="button"
                              onClick={() => onInstallApk(asset.browser_download_url, asset.name)}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold transition-colors tabular-nums shrink-0 cursor-pointer shadow-sm"
                            >
                              <Download className="w-3.5 h-3.5" />
                              <span className="break-all">{asset.name}</span>
                              <span className="opacity-80">({formatBytes(asset.size)})</span>
                            </button>
                          );
                        }
                        return (
                          <a
                            key={asset.id}
                            href={asset.browser_download_url}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold transition-colors tabular-nums shrink-0"
                          >
                            <Download className="w-3.5 h-3.5" />
                            <span className="break-all">{asset.name}</span>
                            <span className="opacity-80">({formatBytes(asset.size)})</span>
                          </a>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* 4. Installed Apps Extractor & Sharer */}
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-sm">
        <div className="flex items-center justify-between gap-3 mb-4 flex-wrap">
          <div className="flex items-center gap-2.5">
            <span className="w-8 h-8 rounded-lg bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
              <Smartphone className="w-4 h-4" />
            </span>
            <div>
              <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">{labels.shareInstalledApps}</h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">{labels.installedAppsTitle}</p>
            </div>
          </div>

          <div className="relative min-w-[220px] flex-1 max-w-xs">
            <Search className="w-4 h-4 absolute start-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={labels.searchAppsPh}
              className="w-full ps-9 pe-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs text-slate-900 dark:text-slate-100 outline-none focus:border-indigo-500"
            />
          </div>
        </div>

        {isBrowserDemo && (
          <div className="mb-4 p-3.5 rounded-xl border border-amber-500/30 bg-amber-500/10 text-xs text-amber-700 dark:text-amber-300 leading-relaxed">
            {labels.browserInstalledNotice}
          </div>
        )}

        <div className="max-h-[360px] overflow-y-auto divide-y divide-slate-200 dark:divide-slate-800 pe-1">
          {filteredApps.length === 0 ? (
            <p className="text-xs text-slate-500 dark:text-slate-400 py-6 text-center">No apps found</p>
          ) : (
            filteredApps.map((app) => (
              <div
                key={app.packageName}
                className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 first:pt-0 last:pb-0"
              >
                <div className="min-w-0 flex-1">
                  <div className="text-sm font-bold text-slate-900 dark:text-slate-100 break-words">
                    {app.appName}
                  </div>
                  <div className="text-xs text-slate-500 dark:text-slate-400 font-mono mt-0.5 break-all">
                    {app.packageName} · v{app.versionName} · {formatBytes(app.size)}
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => handleShareApk(app.packageName, app.appName)}
                  className="self-start sm:self-auto inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold transition-colors cursor-pointer shrink-0 shadow-sm"
                >
                  <Share2 className="w-3.5 h-3.5" />
                  <span>{labels.shareApk}</span>
                </button>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
};
