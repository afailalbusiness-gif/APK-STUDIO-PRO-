/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useState } from 'react';
import { Download, ExternalLink, Package, RefreshCw, Edit3, Rocket, Share2, Search, Smartphone } from 'lucide-react';
import { GithubConfig, GithubReleaseItem } from '../types';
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
  onRefresh: () => void;
  onLoadRelease: (rel: GithubReleaseItem) => void;
  onQuickUpdate: (rel: GithubReleaseItem) => void;
  onInstallApk?: (url: string, fileName: string) => void;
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
  };
}

function formatBytes(bytes: number): string {
  if (!bytes) return '0 KB';
  const mb = bytes / (1024 * 1024);
  if (mb >= 1) return `${mb.toFixed(1)} MB`;
  return `${Math.round(bytes / 1024)} KB`;
}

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
  onRefresh,
  onLoadRelease,
  onQuickUpdate,
  onInstallApk,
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
    // Fallback to demo apps if running in desktop browser
    setInstalledApps(MOCK_INSTALLED_APPS);
    setIsBrowserDemo(true);
  }, []);

  const handleShareApk = (pkg: string, name: string) => {
    try {
      const bridge = (window as unknown as { AndroidBridge?: { shareInstalledApk?: (p: string) => void; showToast?: (m: string) => void } }).AndroidBridge;
      if (bridge && typeof bridge.shareInstalledApk === 'function') {
        bridge.shareInstalledApk(pkg);
        return;
      }
    } catch (_: unknown) {}
    alert(`[Browser Demo] Sharing APK for ${name} (${pkg}) via System Share Sheet (Bluetooth, WhatsApp, Telegram, etc.)`);
  };

  const filteredApps = installedApps.filter(
    (app) =>
      app.appName.toLowerCase().includes(searchQuery.toLowerCase()) ||
      app.packageName.toLowerCase().includes(searchQuery.toLowerCase())
  );

  return (
    <div className="space-y-6">
      {/* Cloud Apps List */}
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-sm">
        <div className="flex items-center justify-between gap-3 mb-5">
          <div className="flex items-center gap-2.5">
            <span className="w-8 h-8 rounded-lg bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 flex items-center justify-center">
              <Package className="w-4 h-4" />
            </span>
            <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">{labels.title}</h2>
          </div>
          <button
            type="button"
            onClick={onRefresh}
            disabled={loading || !hasCredentials}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:border-indigo-500 disabled:opacity-50 cursor-pointer whitespace-nowrap shrink-0"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            {labels.refresh}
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
              const iconMarkup = buildIconSvg({
                size: 46,
                col: meta?.themeColor || '#6366f1',
                sym: meta?.iconSymbol || 'letter',
                grad: meta?.gradStyle || 'diagonal',
                name: meta?.appName || rel.name || rel.tag_name,
              });
              const dateStr = rel.published_at ? new Date(rel.published_at).toLocaleDateString() : '';

              return (
                <div key={rel.id} className="py-4 first:pt-0 last:pb-0">
                  <div className="flex items-start justify-between gap-3 flex-wrap">
                    <div className="flex items-center gap-3 min-w-0">
                      <div
                        className="shrink-0"
                        dangerouslySetInnerHTML={{ __html: iconMarkup }}
                      />
                      <div className="min-w-0">
                        <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100 truncate">
                          {meta?.appName || rel.name || rel.tag_name}
                        </h3>
                        <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
                          {meta?.packageId && <span className="font-mono">{meta.packageId}</span>}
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
                        className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold cursor-pointer whitespace-nowrap shrink-0 shadow-md ring-2 ring-indigo-500/20"
                      >
                        <Rocket className="w-3.5 h-3.5 animate-pulse" />
                        {labels.quickUpdate}
                      </button>
                      {meta && (
                        <button
                          type="button"
                          onClick={() => onLoadRelease(rel)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-semibold text-slate-800 dark:text-slate-200 hover:border-indigo-500 cursor-pointer whitespace-nowrap shrink-0"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                          {labels.loadToEdit}
                        </button>
                      )}
                      <a
                        href={rel.html_url}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold text-slate-700 dark:text-slate-300 hover:border-indigo-500 whitespace-nowrap shrink-0"
                      >
                        <ExternalLink className="w-3.5 h-3.5" />
                        {labels.viewRelease}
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
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold transition-colors tabular-nums whitespace-nowrap shrink-0 cursor-pointer shadow-sm"
                            >
                              <Download className="w-3.5 h-3.5" />
                              <span>{asset.name}</span>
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
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold transition-colors tabular-nums whitespace-nowrap shrink-0"
                          >
                            <Download className="w-3.5 h-3.5" />
                            <span>{asset.name}</span>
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

      {/* Installed Apps Extractor & Sharer */}
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-sm">
        <div className="flex items-center justify-between gap-3 mb-4 flex-wrap">
          <div className="flex items-center gap-2.5">
            <span className="w-8 h-8 rounded-lg bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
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
              className="w-full pl-9 pr-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs text-slate-900 dark:text-slate-100 outline-none focus:border-indigo-500"
            />
          </div>
        </div>

        {isBrowserDemo && (
          <div className="mb-4 p-3.5 rounded-xl border border-amber-500/30 bg-amber-500/10 text-xs text-amber-700 dark:text-amber-300 leading-relaxed">
            {labels.browserInstalledNotice}
          </div>
        )}

        <div className="max-h-[360px] overflow-y-auto divide-y divide-slate-200 dark:divide-slate-800 pr-1">
          {filteredApps.length === 0 ? (
            <p className="text-xs text-slate-500 dark:text-slate-400 py-6 text-center">No apps found</p>
          ) : (
            filteredApps.map((app) => (
              <div
                key={app.packageName}
                className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 first:pt-0 last:pb-0"
              >
                <div className="min-w-0 flex-1">
                  <div className="text-sm font-bold text-slate-900 dark:text-slate-100 truncate">{app.appName}</div>
                  <div className="text-xs text-slate-500 dark:text-slate-400 font-mono mt-0.5 truncate">
                    {app.packageName} · v{app.versionName} · {formatBytes(app.size)}
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => handleShareApk(app.packageName, app.appName)}
                  className="self-start sm:self-auto inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold transition-colors cursor-pointer whitespace-nowrap shrink-0 shadow-sm"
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
