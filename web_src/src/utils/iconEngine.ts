import { GradStyle, IconSymbol } from '../types';
import { escapeXml, u8ToBase64 } from '../templates';

export const PRESET_COLORS = ['#6366f1', '#2563eb', '#10b981', '#f59e0b', '#ec4899', '#0f172a'];

export const ICON_SYMBOLS: { key: IconSymbol; i18nKey: string }[] = [
  { key: 'letter', i18nKey: 'symLetter' },
  { key: 'spark', i18nKey: 'symSpark' },
  { key: 'code', i18nKey: 'symCode' },
  { key: 'check', i18nKey: 'symCheck' },
  { key: 'bag', i18nKey: 'symBag' },
  { key: 'book', i18nKey: 'symBook' },
  { key: 'tasbeeh', i18nKey: 'symTasbeeh' },
  { key: 'video', i18nKey: 'symVideo' },
  { key: 'music', i18nKey: 'symMusic' },
  { key: 'game', i18nKey: 'symGame' },
  { key: 'chat', i18nKey: 'symChat' },
  { key: 'tools', i18nKey: 'symTools' },
  { key: 'health', i18nKey: 'symHealth' },
  { key: 'cloud', i18nKey: 'symCloud' },
  { key: 'rocket', i18nKey: 'symRocket' },
  { key: 'shield', i18nKey: 'symShield' },
];

export function shadeHex(hex: string, pct: number): string {
  const num = parseInt(hex.replace('#', ''), 16);
  const r = Math.min(255, Math.max(0, (num >> 16) + Math.round(2.55 * pct)));
  const g = Math.min(255, Math.max(0, ((num >> 8) & 0x00ff) + Math.round(2.55 * pct)));
  const b = Math.min(255, Math.max(0, (num & 0x0000ff) + Math.round(2.55 * pct)));
  return '#' + ((1 << 24) + (r << 16) + (g << 8) + b).toString(16).slice(1);
}

export interface IconBuildOpts {
  size: number;
  col: string;
  sym: IconSymbol;
  grad: GradStyle;
  img?: string | null;
  name?: string;
}

export function buildIconSvg({ size, col, sym, grad, img, name }: IconBuildOpts): string {
  const lightCol = shadeHex(col, 22);
  const darkCol = shadeHex(col, -28);
  const uid = Math.random().toString(36).slice(2, 8);

  let bgFill = `url(#g_${uid})`;
  let gradDef = `<linearGradient id="g_${uid}" x1="0%" y1="0%" x2="100%" y2="100%"><stop offset="0%" stop-color="${lightCol}"/><stop offset="55%" stop-color="${col}"/><stop offset="100%" stop-color="${darkCol}"/></linearGradient>`;
  if (grad === 'vertical') {
    gradDef = `<linearGradient id="g_${uid}" x1="0%" y1="0%" x2="0%" y2="100%"><stop offset="0%" stop-color="${lightCol}"/><stop offset="100%" stop-color="${darkCol}"/></linearGradient>`;
  } else if (grad === 'radial') {
    gradDef = `<radialGradient id="g_${uid}" cx="35%" cy="30%" r="75%"><stop offset="0%" stop-color="${lightCol}"/><stop offset="65%" stop-color="${col}"/><stop offset="100%" stop-color="${darkCol}"/></radialGradient>`;
  } else if (grad === 'solid') {
    bgFill = col;
  }

  let inner = '';
  if (img) {
    inner = `<image href="${img}" x="0" y="0" width="100" height="100" preserveAspectRatio="xMidYMid slice"/>`;
  } else {
    const firstGlyph = Array.from((name || '').trim())[0] || 'A';
    const ch = escapeXml(/^[a-z]$/i.test(firstGlyph) ? firstGlyph.toUpperCase() : firstGlyph);
    const shapes: Record<IconSymbol, string> = {
      letter: `<text x="50" y="53" text-anchor="middle" dominant-baseline="central" fill="#ffffff" font-family="system-ui,Segoe UI,Apple Color Emoji,Noto Color Emoji,sans-serif" font-weight="800" font-size="44">${ch}</text>`,
      spark: `<path d="M50 20 L58 42 L80 50 L58 58 L50 80 L42 58 L20 50 L42 42 Z" fill="#ffffff"/>`,
      code: `<polyline points="35 34 21 50 35 66" fill="none" stroke="#fff" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"/><polyline points="65 34 79 50 65 66" fill="none" stroke="#fff" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"/><line x1="56" y1="27" x2="44" y2="73" stroke="#fff" stroke-width="6.5" stroke-linecap="round"/>`,
      check: `<circle cx="50" cy="50" r="26" fill="rgba(255,255,255,0.18)"/><path d="M36 51 L46 61 L66 40" fill="none" stroke="#fff" stroke-width="7.5" stroke-linecap="round" stroke-linejoin="round"/>`,
      bag: `<path d="M31 40 H69 L72 73 H28 Z" fill="rgba(255,255,255,0.2)" stroke="#fff" stroke-width="6" stroke-linejoin="round"/><path d="M40 40 V34 A10 10 0 0 1 60 34 V40" fill="none" stroke="#fff" stroke-width="6" stroke-linecap="round"/>`,
      book: `<path d="M28 28 H65 A7 7 0 0 1 72 35 V72 H34 A6 6 0 0 0 28 66 Z" fill="rgba(255,255,255,0.2)" stroke="#fff" stroke-width="6" stroke-linejoin="round"/><line x1="38" y1="42" x2="60" y2="42" stroke="#fff" stroke-width="5" stroke-linecap="round"/><line x1="38" y1="53" x2="54" y2="53" stroke="#fff" stroke-width="5" stroke-linecap="round"/>`,
      tasbeeh: `<circle cx="50" cy="30" r="7" fill="#fff"/><circle cx="68" cy="38" r="7" fill="#fff"/><circle cx="75" cy="56" r="7" fill="#fff"/><circle cx="65" cy="72" r="7" fill="#fff"/><circle cx="47" cy="76" r="7" fill="#fff"/><circle cx="31" cy="68" r="7" fill="#fff"/><circle cx="25" cy="50" r="7" fill="#fff"/><circle cx="33" cy="34" r="7" fill="#fff"/><path d="M50 23 V14" stroke="#fff" stroke-width="4" stroke-linecap="round"/>`,
      video: `<rect x="24" y="30" width="52" height="40" rx="9" fill="rgba(255,255,255,0.22)" stroke="#fff" stroke-width="5.5"/><polygon points="45,42 60,50 45,58" fill="#ffffff"/>`,
      music: `<path d="M38 65 A7 7 0 1 1 31 58 A7 7 0 0 1 38 65 Z" fill="#fff"/><path d="M69 57 A7 7 0 1 1 62 50 A7 7 0 0 1 69 57 Z" fill="#fff"/><path d="M38 58 V28 L69 22 V50" fill="none" stroke="#fff" stroke-width="5.5" stroke-linecap="round" stroke-linejoin="round"/>`,
      game: `<rect x="22" y="32" width="56" height="36" rx="10" fill="rgba(255,255,255,0.2)" stroke="#fff" stroke-width="5"/><line x1="34" y1="50" x2="46" y2="50" stroke="#fff" stroke-width="5" stroke-linecap="round"/><line x1="40" y1="44" x2="40" y2="56" stroke="#fff" stroke-width="5" stroke-linecap="round"/><circle cx="63" cy="46" r="3.5" fill="#fff"/><circle cx="70" cy="54" r="3.5" fill="#fff"/>`,
      chat: `<path d="M26 32 H74 A8 8 0 0 1 82 40 V60 A8 8 0 0 1 74 68 H42 L28 78 V68 H26 A8 8 0 0 1 18 60 V40 A8 8 0 0 1 26 32 Z" fill="rgba(255,255,255,0.2)" stroke="#fff" stroke-width="5" stroke-linejoin="round"/><circle cx="38" cy="50" r="3.5" fill="#fff"/><circle cx="50" cy="50" r="3.5" fill="#fff"/><circle cx="62" cy="50" r="3.5" fill="#fff"/>`,
      tools: `<path d="M35 25 L45 35 L40 40 L30 30 Z" fill="#fff"/><path d="M40 40 L68 68 A5 5 0 0 1 61 75 L33 47 Z" fill="rgba(255,255,255,0.2)" stroke="#fff" stroke-width="4.5"/><circle cx="68" cy="32" r="12" fill="none" stroke="#fff" stroke-width="5"/><path d="M68 20 V44 M56 32 H80" stroke="#fff" stroke-width="4.5"/>`,
      health: `<path d="M50 78 C50 78 22 60 22 40 A14 14 0 0 1 48 32 L50 34 L52 32 A14 14 0 0 1 78 40 C78 60 50 78 50 78 Z" fill="rgba(255,255,255,0.22)" stroke="#fff" stroke-width="5.5" stroke-linejoin="round"/><polyline points="32,49 42,49 47,41 53,57 58,49 68,49" fill="none" stroke="#fff" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/>`,
      cloud: `<path d="M34 66 H68 A14 14 0 0 0 68 38 A18 18 0 0 0 34 42 A12 12 0 0 0 34 66 Z" fill="rgba(255,255,255,0.22)" stroke="#fff" stroke-width="5.5" stroke-linejoin="round"/>`,
      rocket: `<path d="M50 18 C62 30 66 48 60 64 L50 72 L40 64 C34 48 38 30 50 18 Z" fill="rgba(255,255,255,0.22)" stroke="#fff" stroke-width="5" stroke-linejoin="round"/><circle cx="50" cy="42" r="6" fill="#fff"/><path d="M40 58 L28 66 L34 50 M60 58 L72 66 L66 50" fill="none" stroke="#fff" stroke-width="4.5" stroke-linejoin="round"/>`,
      shield: `<path d="M50 18 L76 28 V48 C76 64 64 76 50 82 C36 76 24 64 24 48 V28 Z" fill="rgba(255,255,255,0.22)" stroke="#fff" stroke-width="5" stroke-linejoin="round"/><path d="M39 50 L47 58 L62 41" fill="none" stroke="#fff" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"/>`,
    };
    inner = `<rect width="100" height="100" fill="${bgFill}"/><circle cx="24" cy="18" r="54" fill="url(#gl_${uid})"/><rect x="2" y="2" width="96" height="96" rx="24" fill="none" stroke="rgba(255,255,255,0.28)" stroke-width="2"/><g filter="url(#sh_${uid})">${shapes[sym] || shapes.letter}</g>`;
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 100 100"><defs><clipPath id="cp_${uid}"><rect width="100" height="100" rx="26"/></clipPath>${gradDef}<radialGradient id="gl_${uid}" cx="50%" cy="50%" r="50%"><stop offset="0%" stop-color="#fff" stop-opacity="0.3"/><stop offset="100%" stop-color="#fff" stop-opacity="0"/></radialGradient><filter id="sh_${uid}" x="-20%" y="-20%" width="140%" height="140%"><feDropShadow dx="0" dy="3" stdDeviation="2.5" flood-color="#000" flood-opacity="0.28"/></filter></defs><g clip-path="url(#cp_${uid})">${inner}</g></svg>`;
}

export function svgToPngBytes(opts: IconBuildOpts): Promise<Uint8Array> {
  const { size, col, img, name } = opts;
  return new Promise((res) => {
    const svgMarkup = buildIconSvg(opts);
    const image = new Image();
    image.onload = () => {
      const c = document.createElement('canvas');
      c.width = size;
      c.height = size;
      const ctx = c.getContext('2d')!;
      if (img) {
        const r = size * 0.24;
        ctx.beginPath();
        ctx.moveTo(r, 0);
        ctx.lineTo(size - r, 0);
        ctx.quadraticCurveTo(size, 0, size, r);
        ctx.lineTo(size, size - r);
        ctx.quadraticCurveTo(size, size, size - r, size);
        ctx.lineTo(r, size);
        ctx.quadraticCurveTo(0, size, 0, size - r);
        ctx.lineTo(0, r);
        ctx.quadraticCurveTo(0, 0, r, 0);
        ctx.closePath();
        ctx.clip();
        const scale = Math.max(size / (image.width || size), size / (image.height || size));
        const w = (image.width || size) * scale;
        const h = (image.height || size) * scale;
        ctx.drawImage(image, (size - w) / 2, (size - h) / 2, w, h);
      } else {
        ctx.drawImage(image, 0, 0, size, size);
      }
      c.toBlob(async (b) => res(new Uint8Array(await b!.arrayBuffer())), 'image/png');
    };
    image.onerror = async () => {
      const c = document.createElement('canvas');
      c.width = size;
      c.height = size;
      const ctx = c.getContext('2d')!;
      ctx.fillStyle = col;
      ctx.fillRect(0, 0, size, size);
      ctx.fillStyle = '#fff';
      ctx.font = `800 ${Math.round(size * 0.45)}px sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(Array.from((name || '').trim())[0] || 'A', size / 2, size / 2);
      c.toBlob(async (b) => res(new Uint8Array(await b!.arrayBuffer())), 'image/png');
    };
    image.src = img || 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svgMarkup);
  });
}

export function pngToRoundPngBytes(pngBytes: Uint8Array, size: number): Promise<Uint8Array> {
  return new Promise((res) => {
    const img = new Image();
    img.onload = () => {
      const c = document.createElement('canvas');
      c.width = size;
      c.height = size;
      const ctx = c.getContext('2d')!;
      ctx.beginPath();
      ctx.arc(size / 2, size / 2, size / 2, 0, Math.PI * 2);
      ctx.closePath();
      ctx.clip();
      ctx.drawImage(img, 0, 0, size, size);
      c.toBlob(async (b) => res(new Uint8Array(await b!.arrayBuffer())), 'image/png');
    };
    img.src = 'data:image/png;base64,' + u8ToBase64(pngBytes);
  });
}

export function compressIconTo512Png(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Failed reading icon file'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Invalid icon image'));
      img.onload = () => {
        const size = 512;
        const canvas = document.createElement('canvas');
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(String(reader.result || ''));
          return;
        }
        const scale = Math.max(size / (img.width || size), size / (img.height || size));
        const w = (img.width || size) * scale;
        const h = (img.height || size) * scale;
        ctx.drawImage(img, (size - w) / 2, (size - h) / 2, w, h);
        resolve(canvas.toDataURL('image/png'));
      };
      img.src = String(reader.result || '');
    };
    reader.readAsDataURL(file);
  });
}
