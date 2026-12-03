import React, { useMemo, useState } from 'react';
import { Check, Copy, Download, FileCode2, ShieldCheck, X } from 'lucide-react';
import { StudioProjectState, UiLang } from '../types';

interface PrivacyPolicyModalProps {
  open: boolean;
  onClose: () => void;
  project: StudioProjectState;
  uiLang: UiLang;
  onEmbedPrivacyHtml: (html: string) => void;
  onToast: (msg: string) => void;
  labels: {
    title: string;
    body: string;
    genTitle: string;
    genDesc: string;
    devEmailLbl: string;
    genBtn: string;
    copyHtml: string;
    dlHtml: string;
    embedApp: string;
  };
}

function esc(s: string): string {
  return String(s || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export const PrivacyPolicyModal: React.FC<PrivacyPolicyModalProps> = ({
  open,
  onClose,
  project,
  uiLang,
  onEmbedPrivacyHtml,
  onToast,
  labels,
}) => {
  const [devEmail, setDevEmail] = useState('support@example.com');
  const [generated, setGenerated] = useState(false);
  const [copied, setCopied] = useState(false);

  const policyHtml = useMemo(() => {
    const appTitle = esc(project.appName.trim() || 'Android App');
    const pkg = esc(project.packageId.trim() || 'com.app.example');
    const email = esc(devEmail.trim() || 'support@example.com');
    const dateStr = new Date().toISOString().slice(0, 10);
    const dir = uiLang === 'ar' || uiLang === 'ur' ? 'rtl' : 'ltr';
    const permsList: string[] = [];
    if (project.allowInternet) permsList.push('Internet & Network Access (for online content and updates)');
    if (project.enableWebPerms) permsList.push('Camera, Microphone, Storage & Location (only when explicitly triggered by user)');
    if (project.enableQrScanner) permsList.push('Camera (strictly for on-device QR / Barcode scanning)');
    if (project.enableLocalNotifs) permsList.push('Notifications & Exact Alarms (local alerts on your device)');
    if (project.enableBiometricLock) permsList.push('Biometric Authentication (verified locally via Android system prompt)');
    if (permsList.length === 0) permsList.push('Minimal device runtime permissions required to render local app content');

    return `<!DOCTYPE html>
<html lang="${uiLang}" dir="${dir}">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Privacy Policy — ${appTitle}</title>
  <style>
    body { font-family: system-ui, -apple-system, Segoe UI, Roboto, sans-serif; line-height: 1.7; max-width: 780px; margin: 0 auto; padding: 32px 20px; background: #0b1120; color: #e2e8f0; }
    .card { background: #111827; border: 1px solid rgba(148,163,184,0.2); border-radius: 18px; padding: 26px; }
    h1 { font-size: 24px; margin: 0 0 8px; color: #fff; }
    h2 { font-size: 17px; margin: 22px 0 8px; color: #818cf8; }
    p, li { font-size: 14.5px; color: #cbd5e1; }
    .meta { font-size: 12.5px; color: #94a3b8; margin-bottom: 18px; }
    a { color: #38bdf8; }
  </style>
</head>
<body>
  <div class="card">
    <h1>Privacy Policy — ${appTitle}</h1>
    <div class="meta">Package ID: <code>${pkg}</code> · Effective Date: ${dateStr}</div>
    <p>This Privacy Policy explains how <strong>${appTitle}</strong> handles information when you use the application.</p>
    <h2>1. Data Collection &amp; Local Processing</h2>
    <p>${appTitle} is designed with privacy first. App preferences and offline content are stored locally on your device. We do not sell personal data, integrate hidden advertising trackers, or harvest background analytics.</p>
    <h2>2. Active Device Permissions</h2>
    <ul>
      ${permsList.map((p) => `<li>${esc(p)}</li>`).join('\n      ')}
    </ul>
    <h2>3. Third-Party Links &amp; External Services</h2>
    <p>If the application opens external web pages, WhatsApp, or direct checkout links you choose to visit, those external services operate under their own privacy policies.</p>
    <h2>4. Children's Privacy</h2>
    <p>This application does not knowingly collect personally identifiable information from children under 13.</p>
    <h2>5. Contact Us</h2>
    <p>For questions about this Privacy Policy, please contact the developer at <a href="mailto:${email}">${email}</a>.</p>
  </div>
</body>
</html>`;
  }, [project, devEmail, uiLang]);

  if (!open) return null;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(policyHtml);
      setCopied(true);
      onToast(labels.copyHtml);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // fallback ignored
    }
  };

  const handleDownload = () => {
    const blob = new Blob([policyHtml], { type: 'text/html;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'privacy-policy.html';
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-950/70 backdrop-blur-sm">
      <div className="w-full max-w-2xl rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
        <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <span className="w-8 h-8 rounded-xl bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
              <ShieldCheck className="w-4 h-4" />
            </span>
            <h2 className="text-sm sm:text-base font-extrabold text-slate-900 dark:text-white">{labels.title}</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center text-slate-500 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 overflow-y-auto space-y-4">
          <div className="p-4 rounded-2xl border border-emerald-500/30 bg-emerald-500/10 text-xs sm:text-sm text-emerald-800 dark:text-emerald-200 leading-relaxed">
            {labels.body}
          </div>

          <div className="p-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 space-y-3">
            <div>
              <h3 className="text-xs sm:text-sm font-extrabold text-slate-900 dark:text-white">{labels.genTitle}</h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">{labels.genDesc}</p>
            </div>

            <div className="flex flex-col sm:flex-row gap-2.5 items-stretch sm:items-end">
              <div className="flex-1">
                <label className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1">
                  {labels.devEmailLbl}
                </label>
                <input
                  type="email"
                  dir="ltr"
                  value={devEmail}
                  onChange={(e) => setDevEmail(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs text-slate-900 dark:text-slate-100 font-mono outline-none focus:border-indigo-500"
                />
              </div>
              <button
                type="button"
                onClick={() => setGenerated(true)}
                className="px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold cursor-pointer whitespace-nowrap"
              >
                {labels.genBtn}
              </button>
            </div>

            {generated && (
              <div className="space-y-3 pt-2">
                <pre
                  dir="ltr"
                  className="max-h-48 overflow-auto p-3 rounded-xl border border-slate-800 bg-slate-950 text-slate-300 text-[11px] font-mono leading-relaxed text-left"
                >
                  {policyHtml}
                </pre>

                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={handleCopy}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-bold text-slate-800 dark:text-slate-100 hover:border-indigo-500 cursor-pointer"
                  >
                    {copied ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
                    <span>{labels.copyHtml}</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleDownload}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>{labels.dlHtml}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onEmbedPrivacyHtml(policyHtml);
                      onClose();
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold cursor-pointer"
                  >
                    <FileCode2 className="w-3.5 h-3.5" />
                    <span>{labels.embedApp}</span>
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
