import { NoCodeConfig, UiLang } from '../types';

function escHtml(str: string): string {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function createDefaultNoCodeConfig(): NoCodeConfig {
  return {
    type: 'pages',
    navStyle: 'pills',
    pages: [
      {
        id: 'pg_1',
        title: 'الرئيسية',
        body: 'مرحباً بك في تطبيقك الجديد!\nيمكنك تعديل هذا النص، إضافة صور من جهازك، وإنشاء صفحات متعددة تعمل 100% بدون إنترنت.',
        imageDataUrl: null,
        linkLabel: '',
        linkUrl: '',
      },
      {
        id: 'pg_2',
        title: 'خدماتنا',
        body: '• تصميم وتنفيذ احترافي سريع\n• دعم فني وتواصل مباشر مع العملاء\n• تجربة سلسة تعمل دون اتصال بالشبكة',
        imageDataUrl: null,
        linkLabel: '',
        linkUrl: '',
      },
    ],
    websiteUrl: 'https://example.com',
    websiteDirectNative: true,
    websiteNavHome: true,
    websiteNavShare: true,
    websiteNavWhatsapp: true,
    websiteNavRefresh: true,
    websiteWhatsapp: '',
    cardName: 'استوديو الإبداع الرقمي',
    cardRole: 'تصميم وتطوير حلول الأعمال الذكية',
    cardBio: 'نقدم حلولاً متكاملة لبناء المتاجر والمواقع وتطبيقات الأندرويد بجودة عالية وسرعة تنفيذ فائقة.',
    cardLogoDataUrl: null,
    cardPhone: '+966500000000',
    cardWhatsapp: '966500000000',
    cardLocation: 'الرياض، المملكة العربية السعودية',
    cardSocialUrl: 'https://example.com',
  };
}

export function bumpPatchVersion(verName: string): string {
  const clean = String(verName || '1.0.0').trim();
  const match = clean.match(/^(\d+)\.(\d+)\.(\d+)(.*)$/);
  if (match) {
    const major = Number(match[1]);
    const minor = Number(match[2]);
    const patch = Number(match[3]) + 1;
    return `${major}.${minor}.${patch}${match[4] || ''}`;
  }
  const nums = clean.match(/^(\d+)\.(\d+)$/);
  if (nums) {
    return `${nums[1]}.${Number(nums[2]) + 1}.0`;
  }
  if (/^\d+$/.test(clean)) {
    return `${clean}.0.1`;
  }
  return '1.0.1';
}

export async function compressImageAssetToDataUrl(file: File, maxDim = 900, quality = 0.82): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Failed reading image'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => resolve(String(reader.result || ''));
      img.onload = () => {
        try {
          const ratio = Math.min(1, maxDim / Math.max(img.width || 1, img.height || 1));
          const w = Math.max(1, Math.round((img.width || maxDim) * ratio));
          const h = Math.max(1, Math.round((img.height || maxDim) * ratio));
          const canvas = document.createElement('canvas');
          canvas.width = w;
          canvas.height = h;
          const ctx = canvas.getContext('2d');
          if (!ctx) {
            resolve(String(reader.result || ''));
            return;
          }
          ctx.drawImage(img, 0, 0, w, h);
          const mime = file.type === 'image/png' ? 'image/png' : 'image/jpeg';
          resolve(canvas.toDataURL(mime, quality));
        } catch {
          resolve(String(reader.result || ''));
        }
      };
      img.src = String(reader.result || '');
    };
    reader.readAsDataURL(file);
  });
}

export function compileNoCodeToHtml(
  nc: NoCodeConfig,
  brandColor: string,
  appName: string,
  lang: UiLang = 'ar'
): string {
  const color = /^#[0-9a-fA-F]{3,8}$/.test(brandColor) ? brandColor : '#6366f1';
  const title = escHtml(appName.trim() || nc.cardName.trim() || 'My App');
  const dir = lang === 'ar' || lang === 'ur' ? 'rtl' : 'ltr';

  if (nc.type === 'website') {
    let rawUrl = (nc.websiteUrl || 'https://example.com').trim();
    if (rawUrl && !/^https?:\/\//i.test(rawUrl)) rawUrl = `https://${rawUrl}`;
    const safeUrl = escHtml(rawUrl);
    const waDigits = (nc.websiteWhatsapp || '').replace(/[^\d]/g, '');
    const waHref = waDigits ? `https://wa.me/${waDigits}` : 'https://wa.me/';

    return `<!DOCTYPE html>
<html lang="${lang}" dir="${dir}">
<head>
<meta charset="UTF-8"/>
<meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1,user-scalable=no"/>
<title>${title}</title>
<style>
  :root{--accent:${color};--bg:#0b1120;--surface:#111827;--text:#f8fafc;--border:rgba(148,163,184,0.2);}
  *{box-sizing:border-box;margin:0;padding:0;-webkit-tap-highlight-color:transparent;}
  html,body{height:100%;font-family:system-ui,-apple-system,Segoe UI,Roboto,sans-serif;background:var(--bg);color:var(--text);display:flex;flex-direction:column;overflow:hidden;}
  .top{padding:12px 16px;background:var(--surface);border-bottom:1px solid var(--border);display:flex;align-items:center;justify-content:space-between;gap:10px;}
  .brand{display:flex;align-items:center;gap:10px;font-weight:800;font-size:15px;}
  .dot{width:10px;height:10px;border-radius:50%;background:var(--accent);box-shadow:0 0 10px var(--accent);}
  .frame-wrap{flex:1;position:relative;background:#fff;}
  iframe{width:100%;height:100%;border:0;display:block;}
  .fallback-note{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;padding:24px;text-align:center;background:var(--bg);color:var(--text);gap:12px;z-index:1;pointer-events:none;opacity:0;transition:opacity .25s;}
  .open-btn{display:inline-flex;align-items:center;gap:8px;padding:12px 20px;border-radius:14px;background:var(--accent);color:#fff;text-decoration:none;font-weight:700;font-size:14px;pointer-events:auto;}
  .bnav{display:flex;align-items:center;justify-content:space-around;gap:6px;padding:8px 10px calc(8px + env(safe-area-inset-bottom));background:var(--surface);border-top:1px solid var(--border);}
  .bnav button{flex:1;padding:10px 6px;border-radius:12px;border:0;background:transparent;color:#cbd5e1;font-size:12px;font-weight:700;cursor:pointer;display:flex;flex-direction:column;align-items:center;gap:4px;}
  .bnav button.active,.bnav button:active{background:rgba(99,102,241,0.16);color:#fff;}
</style>
</head>
<body>
  <div class="top">
    <div class="brand"><span class="dot"></span><span>${title}</span></div>
    <a href="${safeUrl}" style="font-size:12px;color:#94a3b8;text-decoration:none;font-weight:600;">${lang === 'ar' ? 'فتح مباشر ↗' : 'Direct ↗'}</a>
  </div>
  <div class="frame-wrap">
    <iframe id="siteFrame" src="${safeUrl}" allow="camera;microphone;geolocation;autoplay;clipboard-write"></iframe>
    <div class="fallback-note" id="fbBox">
      <div style="font-weight:800;font-size:16px;">${title}</div>
      <div style="font-size:13px;color:#94a3b8;">${safeUrl}</div>
      <a class="open-btn" href="${safeUrl}">${lang === 'ar' ? 'فتح الموقع' : 'Open Website'}</a>
    </div>
  </div>
  ${
    nc.websiteNavHome || nc.websiteNavShare || nc.websiteNavWhatsapp || nc.websiteNavRefresh
      ? `<nav class="bnav">
      ${nc.websiteNavHome ? `<button type="button" class="active" onclick="goHome()">🏠<span>${lang === 'ar' ? 'الرئيسية' : 'Home'}</span></button>` : ''}
      ${nc.websiteNavRefresh ? `<button type="button" onclick="reloadSite()">🔄<span>${lang === 'ar' ? 'تحديث' : 'Refresh'}</span></button>` : ''}
      ${nc.websiteNavShare ? `<button type="button" onclick="shareApp()">🔗<span>${lang === 'ar' ? 'مشاركة' : 'Share'}</span></button>` : ''}
      ${nc.websiteNavWhatsapp ? `<button type="button" onclick="openWa()">💬<span>${lang === 'ar' ? 'واتساب' : 'WhatsApp'}</span></button>` : ''}
    </nav>`
      : ''
  }
<script>
  var HOME_URL = ${JSON.stringify(rawUrl)};
  var WA_URL = ${JSON.stringify(waHref)};
  var frame = document.getElementById('siteFrame');
  function goHome(){ frame.src = HOME_URL; }
  function reloadSite(){ frame.src = frame.src; }
  function shareApp(){
    if(window.AndroidBridge && AndroidBridge.shareText){ AndroidBridge.shareText(${JSON.stringify(appName.trim() || nc.cardName || 'App')}, HOME_URL); return; }
    if(navigator.share){ navigator.share({ title: document.title, url: HOME_URL }).catch(function(){}); return; }
    if(navigator.clipboard){ navigator.clipboard.writeText(HOME_URL); }
    alert(${JSON.stringify(lang === 'ar' ? 'تم نسخ رابط التطبيق!' : 'App link copied!')});
  }
  function openWa(){ window.location.href = WA_URL; }
</script>
</body>
</html>`;
  }

  if (nc.type === 'card') {
    const cName = escHtml(nc.cardName.trim() || appName.trim() || 'My Brand');
    const cRole = escHtml(nc.cardRole.trim());
    const cBio = escHtml(nc.cardBio.trim()).replace(/\n/g, '<br/>');
    const cLoc = escHtml(nc.cardLocation.trim());
    const phoneDigits = nc.cardPhone.replace(/[^\d+]/g, '');
    const waDigits = nc.cardWhatsapp.replace(/[^\d]/g, '');
    const socialHref = nc.cardSocialUrl.trim()
      ? /^https?:\/\//i.test(nc.cardSocialUrl.trim())
        ? escHtml(nc.cardSocialUrl.trim())
        : escHtml(`https://${nc.cardSocialUrl.trim()}`)
      : '';

    return `<!DOCTYPE html>
<html lang="${lang}" dir="${dir}">
<head>
<meta charset="UTF-8"/>
<meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1,user-scalable=no"/>
<title>${cName}</title>
<style>
  :root{--accent:${color};--bg:#060a14;--card:#111827;--text:#f8fafc;--muted:#94a3b8;--border:rgba(148,163,184,0.18);}
  *{box-sizing:border-box;margin:0;padding:0;-webkit-tap-highlight-color:transparent;}
  body{font-family:system-ui,-apple-system,Segoe UI,Roboto,sans-serif;background:var(--bg);color:var(--text);min-height:100vh;padding:20px 16px 36px;}
  .wrap{max-width:480px;margin:0 auto;display:flex;flex-direction:column;gap:14px;}
  .hero{background:linear-gradient(145deg,color-mix(in srgb,var(--accent) 26%,#0f172a),#0f172a);border:1px solid var(--border);border-radius:24px;padding:24px 20px;text-align:center;box-shadow:0 18px 40px rgba(0,0,0,0.4);}
  .avatar{width:88px;height:88px;border-radius:24px;margin:0 auto 14px;background:var(--accent);display:flex;align-items:center;justify-content:center;font-size:34px;font-weight:900;color:#fff;overflow:hidden;box-shadow:0 10px 26px rgba(0,0,0,0.35);}
  .avatar img{width:100%;height:100%;object-fit:cover;}
  h1{font-size:22px;font-weight:900;margin-bottom:6px;}
  .role{font-size:13px;font-weight:700;color:var(--accent);margin-bottom:12px;}
  .bio{font-size:13.5px;line-height:1.7;color:#cbd5e1;text-align:start;background:rgba(2,6,23,0.42);padding:14px;border-radius:16px;border:1px solid var(--border);}
  .actions{display:grid;grid-template-columns:1fr 1fr;gap:10px;}
  .btn{display:flex;align-items:center;justify-content:center;gap:8px;padding:13px 12px;border-radius:16px;text-decoration:none;font-weight:800;font-size:13px;border:1px solid var(--border);color:#fff;background:var(--card);cursor:pointer;}
  .btn.primary{background:var(--accent);border-color:transparent;}
  .btn.wa{background:#10b981;border-color:transparent;}
  .info-card{background:var(--card);border:1px solid var(--border);border-radius:18px;padding:14px 16px;font-size:13px;color:var(--muted);display:flex;align-items:center;justify-content:space-between;gap:10px;}
</style>
</head>
<body>
  <div class="wrap">
    <div class="hero">
      <div class="avatar">
        ${nc.cardLogoDataUrl ? `<img src="${nc.cardLogoDataUrl}" alt="${cName}"/>` : escHtml((nc.cardName || appName || 'A').trim().slice(0, 2).toUpperCase())}
      </div>
      <h1>${cName}</h1>
      ${cRole ? `<div class="role">${cRole}</div>` : ''}
      ${cBio ? `<div class="bio">${cBio}</div>` : ''}
    </div>

    <div class="actions">
      ${phoneDigits ? `<a class="btn primary" href="tel:${escHtml(phoneDigits)}">📞 <span>${lang === 'ar' ? 'اتصال الآن' : 'Call Now'}</span></a>` : ''}
      ${waDigits ? `<a class="btn wa" href="https://wa.me/${escHtml(waDigits)}">💬 <span>${lang === 'ar' ? 'واتساب' : 'WhatsApp'}</span></a>` : ''}
      ${socialHref ? `<a class="btn" href="${socialHref}">🌐 <span>${lang === 'ar' ? 'الموقع / التواصل' : 'Website / Social'}</span></a>` : ''}
      <button type="button" class="btn" onclick="shareCard()">🔗 <span>${lang === 'ar' ? 'مشاركة البطاقة' : 'Share Card'}</span></button>
    </div>

    ${cLoc ? `<div class="info-card"><span>📍 ${cLoc}</span></div>` : ''}
  </div>
<script>
  function shareCard(){
    var txt = ${JSON.stringify(`${nc.cardName} — ${nc.cardRole}\n${nc.cardPhone || ''}\n${nc.cardSocialUrl || ''}`.trim())};
    if(window.AndroidBridge && AndroidBridge.shareText){ AndroidBridge.shareText(${JSON.stringify(nc.cardName || 'Card')}, txt); return; }
    if(navigator.share){ navigator.share({ title: document.title, text: txt }).catch(function(){}); return; }
    if(navigator.clipboard){ navigator.clipboard.writeText(txt); }
    alert(${JSON.stringify(lang === 'ar' ? 'تم نسخ بيانات البطاقة!' : 'Card details copied!')});
  }
</script>
</body>
</html>`;
  }

  // Default: Offline Multi-Page / Content App Builder
  const pages = nc.pages.length
    ? nc.pages
    : [
        {
          id: 'default',
          title: appName.trim() || (lang === 'ar' ? 'الرئيسية' : 'Home'),
          body: lang === 'ar' ? 'أضف صفحاتك ومحتواك من منشئ التطبيقات.' : 'Add your pages inside the No-Code Builder.',
          imageDataUrl: null,
          linkLabel: '',
          linkUrl: '',
        },
      ];

  const isTopTabs = nc.navStyle === 'tabs';
  const isPills = nc.navStyle === 'pills';

  const navButtonsHtml = pages
    .map(
      (p, idx) =>
        `<button type="button" class="nav-btn ${idx === 0 ? 'active' : ''}" onclick="switchPage(${idx})">${escHtml(
          p.title || `${lang === 'ar' ? 'صفحة' : 'Page'} ${idx + 1}`
        )}</button>`
    )
    .join('');

  const pagesHtml = pages
    .map((p, idx) => {
      const safeBody = escHtml(p.body || '').replace(/\n/g, '<br/>');
      const linkHref = p.linkUrl?.trim()
        ? /^https?:\/\/|^(tel:|mailto:|whatsapp:)/i.test(p.linkUrl.trim())
          ? escHtml(p.linkUrl.trim())
          : escHtml(`https://${p.linkUrl.trim()}`)
        : '';
      return `<section class="page ${idx === 0 ? 'active' : ''}" data-idx="${idx}">
        <div class="card">
          ${p.imageDataUrl ? `<img class="hero-img" src="${p.imageDataUrl}" alt="${escHtml(p.title)}"/>` : ''}
          <h2>${escHtml(p.title || `${lang === 'ar' ? 'صفحة' : 'Page'} ${idx + 1}`)}</h2>
          <div class="body-txt">${safeBody}</div>
          ${
            linkHref
              ? `<a class="cta" href="${linkHref}">${escHtml(p.linkLabel.trim() || (lang === 'ar' ? 'فتح الرابط' : 'Open Link'))} ↗</a>`
              : ''
          }
        </div>
      </section>`;
    })
    .join('');

  return `<!DOCTYPE html>
<html lang="${lang}" dir="${dir}">
<head>
<meta charset="UTF-8"/>
<meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1,user-scalable=no"/>
<title>${title}</title>
<style>
  :root{--accent:${color};--bg:#060a14;--surface:#0f172a;--card:#111827;--text:#f8fafc;--muted:#cbd5e1;--border:rgba(148,163,184,0.18);}
  *{box-sizing:border-box;margin:0;padding:0;-webkit-tap-highlight-color:transparent;}
  body{font-family:system-ui,-apple-system,Segoe UI,Roboto,sans-serif;background:var(--bg);color:var(--text);min-height:100vh;padding-bottom:${
    isTopTabs ? '28px' : '84px'
  };}
  header{position:sticky;top:0;z-index:20;background:rgba(15,23,42,0.92);backdrop-filter:blur(12px);border-bottom:1px solid var(--border);padding:14px 16px;display:flex;align-items:center;justify-content:space-between;gap:10px;}
  .hdr-title{font-weight:900;font-size:17px;display:flex;align-items:center;gap:8px;}
  .hdr-dot{width:10px;height:10px;border-radius:50%;background:var(--accent);}
  main{max-width:640px;margin:0 auto;padding:16px;}
  .page{display:none;animation:fadeIn .22s ease;}
  .page.active{display:block;}
  @keyframes fadeIn{from{opacity:0;transform:translateY(6px);}to{opacity:1;transform:none;}}
  .card{background:var(--card);border:1px solid var(--border);border-radius:20px;padding:18px;box-shadow:0 12px 28px rgba(0,0,0,0.28);display:flex;flex-direction:column;gap:12px;}
  .hero-img{width:100%;max-height:240px;object-fit:cover;border-radius:14px;border:1px solid var(--border);}
  h2{font-size:19px;font-weight:900;color:#fff;}
  .body-txt{font-size:14.5px;line-height:1.75;color:var(--muted);}
  .cta{display:inline-flex;align-items:center;justify-content:center;gap:6px;padding:12px 16px;border-radius:14px;background:var(--accent);color:#fff;font-weight:800;font-size:13.5px;text-decoration:none;margin-top:4px;}
  .nav-wrap{${
    isTopTabs
      ? 'display:flex;gap:8px;overflow-x:auto;padding:10px 16px;background:var(--surface);border-bottom:1px solid var(--border);position:sticky;top:52px;z-index:19;'
      : isPills
        ? 'position:fixed;bottom:12px;left:12px;right:12px;z-index:30;background:rgba(15,23,42,0.94);backdrop-filter:blur(14px);border:1px solid var(--border);border-radius:20px;padding:6px;display:flex;gap:6px;overflow-x:auto;box-shadow:0 12px 30px rgba(0,0,0,0.45);'
        : 'position:fixed;bottom:0;left:0;right:0;z-index:30;background:rgba(15,23,42,0.96);backdrop-filter:blur(12px);border-top:1px solid var(--border);padding:8px 10px calc(8px + env(safe-area-inset-bottom));display:flex;gap:6px;overflow-x:auto;'
  }}
  .nav-btn{flex:1;min-width:86px;padding:10px 12px;border-radius:${isPills ? '14px' : '10px'};border:0;background:transparent;color:#94a3b8;font-weight:800;font-size:12.5px;cursor:pointer;white-space:nowrap;transition:all .2s;}
  .nav-btn.active{background:var(--accent);color:#fff;}
</style>
</head>
<body>
  <header>
    <div class="hdr-title"><span class="hdr-dot"></span><span>${title}</span></div>
  </header>
  ${isTopTabs ? `<nav class="nav-wrap">${navButtonsHtml}</nav>` : ''}
  <main>${pagesHtml}</main>
  ${!isTopTabs ? `<nav class="nav-wrap">${navButtonsHtml}</nav>` : ''}
<script>
  function switchPage(idx){
    document.querySelectorAll('.page').forEach(function(el){ el.classList.toggle('active', Number(el.dataset.idx) === idx); });
    document.querySelectorAll('.nav-btn').forEach(function(el, i){ el.classList.toggle('active', i === idx); });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }
</script>
</body>
</html>`;
}
