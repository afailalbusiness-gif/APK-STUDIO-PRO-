import React, { useMemo, useState } from 'react';
import { RefreshCw, Smartphone } from 'lucide-react';
import { StudioProjectState, ZipAssetEntry } from '../types';
import { compileToHtml, injectPreviewConsoleHook, u8ToBase64 } from '../templates';
import { compileNoCodeToHtml } from '../utils/noCodeCompiler';
import { buildIconSvg } from '../utils/iconEngine';

interface PhonePreviewProps {
  state: StudioProjectState;
  zipEntries: ZipAssetEntry[] | null;
  zipEntryHtml: string;
  isViteProject?: boolean;
  reloadNonce: number;
  onReload: () => void;
  labels: {
    title: string;
    reload: string;
    viteNotice?: string;
  };
}

function buildZipPreviewHtml(entries: ZipAssetEntry[], entryPath: string, isViteProject?: boolean, appName?: string): string {
  if (isViteProject) {
    return `<!doctype html><html><head><meta charset="UTF-8"/><meta name="viewport" content="width=device-width,initial-scale=1"/><style>body{margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;padding:24px;background:#070b14;color:#f8fafc;font-family:system-ui,sans-serif;text-align:center}.card{background:#111827;border:1px solid rgba(99,102,241,.4);border-radius:20px;padding:22px;max-width:260px}.badge{display:inline-block;padding:4px 10px;border-radius:99px;background:rgba(99,102,241,.2);color:#a5b4fc;font-size:11px;font-weight:700;margin-bottom:10px}h3{margin:0 0 8px;font-size:16px}p{margin:0;font-size:12.5px;color:#94a3b8;line-height:1.6}</style></head><body><div class="card"><div class="badge">React / Vite / AI Studio</div><h3>${(appName || 'Vite Project').replace(/</g, '&lt;')}</h3><p>${entries.length} source files ready. Node.js 20 will compile dist/ automatically during Cloud APK/AAB build.</p></div></body></html>`;
  }
  const entry = entries.find((x) => x.path === entryPath) || entries[0];
  if (!entry) return '<!doctype html><html><body>Empty ZIP</body></html>';
  const mime: Record<string, string> = {
    css: 'text/css',
    js: 'application/javascript',
    png: 'image/png',
    jpg: 'image/jpeg',
    jpeg: 'image/jpeg',
    gif: 'image/gif',
    webp: 'image/webp',
    svg: 'image/svg+xml',
    json: 'application/json',
    txt: 'text/plain',
    woff: 'font/woff',
    woff2: 'font/woff2',
    mp3: 'audio/mpeg',
    wav: 'audio/wav',
    mp4: 'video/mp4',
  };
  const dMap: Record<string, string> = {};
  for (const it of entries) {
    const ext = it.path.split('.').pop()?.toLowerCase() || '';
    const u = `data:${mime[ext] || 'application/octet-stream'};base64,${u8ToBase64(it.data)}`;
    dMap[it.path] = u;
    dMap['./' + it.path] = u;
  }
  let html = new TextDecoder('utf-8').decode(entry.data);
  for (const [k, v] of Object.entries(dMap)) {
    if (k === entry.path || k === './' + entry.path) continue;
    html = html.split('"' + k + '"').join('"' + v + '"').split("'" + k + "'").join("'" + v + "'");
  }
  return html;
}

export const PhonePreview: React.FC<PhonePreviewProps> = ({
  state,
  zipEntries,
  zipEntryHtml,
  isViteProject,
  reloadNonce,
  onReload,
  labels,
}) => {
  const [simSplash, setSimSplash] = useState(false);

  const srcDoc = useMemo(() => {
    let rawHtml = '';
    if (state.builderMode === 'url') {
      rawHtml = compileNoCodeToHtml(
        { ...state.noCode, type: 'website' },
        state.brandColor,
        state.appName || 'Web App'
      );
    } else if (state.sourceLang === 'zip' && zipEntries) {
      rawHtml = buildZipPreviewHtml(zipEntries, zipEntryHtml, isViteProject, state.appName);
    } else {
      rawHtml = compileToHtml(state.sourceLang, state.sourceCode, state.appName || 'App');
    }
    return injectPreviewConsoleHook(rawHtml);
  }, [state.builderMode, state.noCode, state.brandColor, state.sourceLang, state.sourceCode, state.appName, zipEntries, zipEntryHtml, isViteProject]);

  const iconSvg = useMemo(
    () =>
      buildIconSvg({
        size: 72,
        col: state.brandColor,
        sym: state.selectedSymbol,
        grad: state.gradStyle,
        img: state.uploadedIconDataUrl,
        name: state.appName,
      }),
    [state.brandColor, state.selectedSymbol, state.gradStyle, state.uploadedIconDataUrl, state.appName]
  );

  const splashDurationMs = useMemo(() => {
    const val = parseFloat(state.splashDuration || '1.5');
    return Number.isFinite(val) ? Math.max(800, Math.round(val * 1000)) : 1500;
  }, [state.splashDuration]);

  const triggerSplashTest = () => {
    onReload();
    if (state.enableSplash) {
      setSimSplash(true);
      setTimeout(() => setSimSplash(false), splashDurationMs);
    }
  };

  const animClass =
    state.splashAnimation === 'bounce'
      ? 'animate-bounce'
      : state.splashAnimation === 'slide'
        ? 'translate-y-0 transition-transform duration-500'
        : 'animate-pulse';

  return (
    <div className="lg:sticky lg:top-20 flex flex-col items-center w-full">
      <div className="w-full max-w-[310px] flex items-center justify-between mb-3">
        <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">{labels.title}</span>
        <div className="flex items-center gap-1.5">
          {state.enableSplash && (
            <button
              type="button"
              onClick={triggerSplashTest}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:border-indigo-500 transition-colors cursor-pointer"
            >
              <Smartphone className="w-3.5 h-3.5" />
              Splash
            </button>
          )}
          <button
            type="button"
            onClick={onReload}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:border-indigo-500 transition-colors cursor-pointer shrink-0"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            {labels.reload}
          </button>
        </div>
      </div>

      {/* Device Frame */}
      <div className="w-full max-w-[310px] h-[616px] bg-slate-950 rounded-[42px] p-3 border-[3px] border-slate-700/90 shadow-2xl flex flex-col relative">
        <div className="w-2.5 h-2.5 rounded-full bg-slate-950 border-2 border-slate-700 absolute top-[17px] left-1/2 -translate-x-1/2 z-20" />

        {!state.fullScreen && (
          <div
            dir="ltr"
            style={{ backgroundColor: state.enableStatusBarColor ? state.brandColor : '#020617' }}
            className="h-6 rounded-t-[28px] flex items-center justify-between px-4 text-[10px] font-semibold text-white transition-colors tabular-nums"
          >
            <span>12:00</span>
            <span>5G · 100%</span>
          </div>
        )}

        <div
          className={`flex-1 bg-white overflow-hidden relative ${
            state.fullScreen ? 'rounded-[28px]' : 'rounded-b-[28px]'
          }`}
        >
          <iframe
            key={reloadNonce}
            title="Live Android App Preview"
            srcDoc={srcDoc}
            sandbox="allow-scripts allow-same-origin allow-forms allow-modals allow-popups"
            style={{ pointerEvents: 'auto', touchAction: 'manipulation' }}
            className="w-full h-full border-0 block"
          />

          {simSplash && state.enableSplash && (
            <div
              style={{ backgroundColor: state.splashBgColor }}
              className="absolute inset-0 z-30 flex flex-col items-center justify-center px-6 text-center transition-opacity duration-300"
            >
              {state.splashShowLogo && (
                <div className={animClass} dangerouslySetInnerHTML={{ __html: iconSvg }} />
              )}
              {state.splashTagline?.trim() && (
                <p className="mt-4 text-xs font-bold text-white/90 tracking-wide">
                  {state.splashTagline}
                </p>
              )}
              {state.splashShowSpinner && (
                <div className="mt-6 w-5 h-5 rounded-full border-2 border-white/25 border-t-white animate-spin" />
              )}
            </div>
          )}
        </div>

        <div className="w-24 h-1 rounded-full bg-slate-600 mx-auto mt-2.5 mb-0.5" />
      </div>
    </div>
  );
};
