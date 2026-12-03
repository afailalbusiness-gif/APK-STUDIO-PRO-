import React, { useEffect, useState } from 'react';
import {
  CreditCard,
  ExternalLink,
  Globe,
  ImagePlus,
  Layers,
  Plus,
  Sparkles,
  Trash2,
  Wand2,
} from 'lucide-react';
import { NoCodeConfig, NoCodeNavStyle, NoCodePageItem, NoCodeType, UiLang } from '../types';
import { compileNoCodeToHtml, compressImageAssetToDataUrl } from '../utils/noCodeCompiler';

const LS_GEMINI_KEY = 'apk_studio_gemini_key';

interface NoCodeBuilderPanelProps {
  noCode: NoCodeConfig;
  brandColor: string;
  appName: string;
  uiLang: UiLang;
  onChangeNoCode: (next: NoCodeConfig) => void;
  onApplyCompiledHtml: (html: string, switchLangToHtml?: boolean) => void;
  onToast: (msg: string) => void;
  labels: {
    aiTitle: string;
    aiSubtitle: string;
    aiKeyLbl: string;
    aiGetKey: string;
    aiPromptLbl: string;
    aiPromptPh: string;
    aiBtnGen: string;
    aiGenerating: string;
    aiErrNoKey: string;
    aiErrNoPrompt: string;
    aiSuccess: string;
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
  onChangeNoCode,
  onApplyCompiledHtml,
  onToast,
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
  const [aiFeedback, setAiFeedback] = useState<{ msg: string; type: 'ok' | 'err' } | null>(null);

  useEffect(() => {
    try {
      localStorage.setItem(LS_GEMINI_KEY, geminiKey.trim());
    } catch {
      // ignore storage errors
    }
  }, [geminiKey]);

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
    if (!f) return;
    try {
      const dataUrl = await compressImageAssetToDataUrl(f, 512, 0.86);
      updateField('cardLogoDataUrl', dataUrl);
    } catch {
      onToast('Failed reading logo');
    }
  };

  const handleGenerateAiApp = async () => {
    const key = geminiKey.trim();
    const prompt = aiPrompt.trim();
    if (!key) {
      setAiFeedback({ msg: labels.aiErrNoKey, type: 'err' });
      return;
    }
    if (!prompt) {
      setAiFeedback({ msg: labels.aiErrNoPrompt, type: 'err' });
      return;
    }

    setAiLoading(true);
    setAiFeedback(null);
    try {
      const systemPrompt = [
        'You are an expert mobile UI/UX & single-file HTML5 app engineer.',
        'Generate a COMPLETE, self-contained, single-file HTML5 mobile web app (<!DOCTYPE html> to </html>) with embedded <style> and <script>.',
        'Requirements:',
        '- Must work 100% offline with zero external CDN dependencies.',
        '- Mobile-first responsive layout (max-width: 100vw, no horizontal overflow), modern glassmorphic/clean styling, large touch targets.',
        `- Use accent color ${brandColor || '#6366f1'} and match language direction (${uiLang === 'ar' ? 'dir="rtl" lang="ar"' : 'dir="ltr" lang="en"'}).`,
        '- Include real interactive state & localStorage persistence where appropriate.',
        '- Output ONLY raw HTML starting with <!DOCTYPE html> and NO markdown code fences or explanations.',
      ].join('\n');

      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(key)}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            contents: [
              {
                role: 'user',
                parts: [{ text: `${systemPrompt}\n\nUser App Request:\n${prompt}` }],
              },
            ],
            generationConfig: {
              temperature: 0.7,
              maxOutputTokens: 8192,
            },
          }),
        }
      );

      const data = await res.json();
      if (!res.ok) {
        const msg = data?.error?.message || `Gemini API Error (${res.status})`;
        throw new Error(msg);
      }

      let rawText: string =
        data?.candidates?.[0]?.content?.parts
          ?.map((part: { text?: string }) => part?.text || '')
          .join('') || '';

      rawText = rawText
        .replace(/^```(?:html|HTML)?\s*/i, '')
        .replace(/\s*```$/i, '')
        .trim();

      const docStart = rawText.search(/<!doctype html|<html/i);
      if (docStart > 0) {
        rawText = rawText.slice(docStart);
      }

      if (!rawText || !/<html/i.test(rawText)) {
        throw new Error(
          uiLang === 'ar' ? 'لم يُرجع الذكاء الاصطناعي صفحة HTML صالحة. حاول توضيح الوصف.' : 'Model did not return valid HTML. Try refining your prompt.'
        );
      }

      onApplyCompiledHtml(rawText, true);
      setAiFeedback({ msg: labels.aiSuccess, type: 'ok' });
      onToast(labels.aiSuccess);
    } catch (err) {
      setAiFeedback({
        msg: err instanceof Error ? err.message : 'Gemini request failed',
        type: 'err',
      });
    } finally {
      setAiLoading(false);
    }
  };

  const inputCls =
    'w-full min-w-0 px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/15';

  return (
    <div className="space-y-4">
      {/* AI Magic Generator Card */}
      <div className="rounded-2xl border border-indigo-500/35 bg-gradient-to-br from-indigo-500/10 via-violet-500/5 to-emerald-500/5 p-4 space-y-3">
        <div className="flex items-start justify-between gap-2 flex-wrap">
          <div className="flex items-center gap-2.5">
            <span className="w-9 h-9 rounded-xl bg-indigo-600 text-white flex items-center justify-center shrink-0 shadow-md shadow-indigo-600/25">
              <Sparkles className="w-4 h-4" />
            </span>
            <div>
              <h3 className="text-sm font-extrabold text-slate-900 dark:text-slate-100">{labels.aiTitle}</h3>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">{labels.aiSubtitle}</p>
            </div>
          </div>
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

        <div>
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

        <div>
          <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
            {labels.aiPromptLbl}
          </label>
          <textarea
            rows={3}
            value={aiPrompt}
            onChange={(e) => setAiPrompt(e.target.value)}
            placeholder={labels.aiPromptPh}
            className={inputCls}
          />
        </div>

        <button
          type="button"
          onClick={handleGenerateAiApp}
          disabled={aiLoading}
          className="w-full py-2.5 px-4 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 text-white text-xs sm:text-sm font-bold flex items-center justify-center gap-2 transition-colors cursor-pointer"
        >
          <Wand2 className={`w-4 h-4 shrink-0 ${aiLoading ? 'animate-spin' : ''}`} />
          <span>{aiLoading ? labels.aiGenerating : labels.aiBtnGen}</span>
        </button>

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

                <div className="flex items-center gap-2 flex-wrap">
                  <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200 cursor-pointer">
                    <ImagePlus className="w-3.5 h-3.5 text-indigo-500" />
                    <span>{labels.ncPageImg}</span>
                    <input
                      type="file"
                      accept="image/*"
                      onChange={(e) => handlePageImageUpload(idx, e)}
                      className="hidden"
                    />
                  </label>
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

            <div className="flex items-center gap-2 flex-wrap">
              <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-semibold cursor-pointer">
                <ImagePlus className="w-3.5 h-3.5 text-indigo-500" />
                <span>{labels.ncCardLogo}</span>
                <input type="file" accept="image/*" onChange={handleCardLogoUpload} className="hidden" />
              </label>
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
