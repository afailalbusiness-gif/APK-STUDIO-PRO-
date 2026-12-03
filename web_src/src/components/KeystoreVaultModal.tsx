import React, { useRef, useState } from 'react';
import { Check, Download, KeyRound, Plus, ShieldCheck, Trash2, Upload, X } from 'lucide-react';
import { SavedKeystoreItem, StudioProjectState } from '../types';

interface KeystoreVaultModalProps {
  open: boolean;
  onClose: () => void;
  items: SavedKeystoreItem[];
  project: StudioProjectState;
  onSaveCurrent: (item: SavedKeystoreItem) => void;
  onApplyItem: (item: SavedKeystoreItem) => void;
  onDeleteItem: (id: string) => void;
  onReplaceAll: (items: SavedKeystoreItem[]) => void;
  onGenerateStrongCreds: (alias: string, storePass: string, keyPass: string) => void;
  onToast: (msg: string) => void;
  labels: {
    title: string;
    subtitle: string;
    generate: string;
    save: string;
    exportEnc: string;
    importEnc: string;
    dlTxt: string;
    empty: string;
    apply: string;
    del: string;
  };
}

function randomSecret(len = 16): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789@#%';
  const arr = new Uint8Array(len);
  crypto.getRandomValues(arr);
  return Array.from(arr, (b) => chars[b % chars.length]).join('');
}

async function encryptVaultJson(plainText: string, passphrase: string): Promise<string> {
  if (!crypto?.subtle) {
    return JSON.stringify({ format: 'plain-b64', payload: btoa(unescape(encodeURIComponent(plainText))) });
  }
  const enc = new TextEncoder();
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const keyMat = await crypto.subtle.importKey('raw', enc.encode(passphrase), 'PBKDF2', false, ['deriveKey']);
  const aesKey = await crypto.subtle.deriveKey(
    { name: 'PBKDF2', salt, iterations: 100000, hash: 'SHA-256' },
    keyMat,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt']
  );
  const cipher = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, aesKey, enc.encode(plainText)));
  const toB64 = (u: Uint8Array) => btoa(String.fromCharCode(...u));
  return JSON.stringify({
    format: 'apkstudio-vault-aes-gcm-v1',
    salt: toB64(salt),
    iv: toB64(iv),
    cipher: toB64(cipher),
  });
}

async function decryptVaultJson(rawText: string, passphrase: string): Promise<string> {
  const env = JSON.parse(rawText);
  if (env.format === 'plain-b64') {
    return decodeURIComponent(escape(atob(env.payload)));
  }
  if (env.format !== 'apkstudio-vault-aes-gcm-v1' || !crypto?.subtle) {
    throw new Error('Unsupported backup format');
  }
  const fromB64 = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
  const enc = new TextEncoder();
  const keyMat = await crypto.subtle.importKey('raw', enc.encode(passphrase), 'PBKDF2', false, ['deriveKey']);
  const aesKey = await crypto.subtle.deriveKey(
    { name: 'PBKDF2', salt: fromB64(env.salt), iterations: 100000, hash: 'SHA-256' },
    keyMat,
    { name: 'AES-GCM', length: 256 },
    false,
    ['decrypt']
  );
  const plainBuf = await crypto.subtle.decrypt(
    { name: 'AES-GCM', iv: fromB64(env.iv) },
    aesKey,
    fromB64(env.cipher)
  );
  return new TextDecoder().decode(plainBuf);
}

export const KeystoreVaultModal: React.FC<KeystoreVaultModalProps> = ({
  open,
  onClose,
  items,
  project,
  onSaveCurrent,
  onApplyItem,
  onDeleteItem,
  onReplaceAll,
  onGenerateStrongCreds,
  onToast,
  labels,
}) => {
  const [backupPass, setBackupPass] = useState('apk-studio-vault-2026');
  const importRef = useRef<HTMLInputElement | null>(null);

  if (!open) return null;

  const handleGenerate = () => {
    const alias = `key_${project.packageId.split('.').pop() || 'app'}_${Date.now().toString().slice(-4)}`;
    const pass = randomSecret(16);
    onGenerateStrongCreds(alias, pass, pass);
    onToast(labels.generate);
  };

  const handleSave = () => {
    const item: SavedKeystoreItem = {
      id: `ks_${Date.now()}`,
      packageId: project.packageId,
      appName: project.appName.trim() || project.packageId,
      ksKeyAlias: project.ksKeyAlias || 'releasekey',
      ksStorePass: project.ksStorePass || 'apkstudio123',
      ksKeyPass: project.ksKeyPass || 'apkstudio123',
      keystoreBase64: project.keystoreBase64 || '',
      savedAt: new Date().toISOString(),
    };
    onSaveCurrent(item);
    onToast(labels.save);
  };

  const handleDownloadTxt = (it: SavedKeystoreItem) => {
    const txt = [
      `APK Studio Pro — Keystore Signing Credentials`,
      `App Name: ${it.appName}`,
      `Package ID: ${it.packageId}`,
      `Key Alias: ${it.ksKeyAlias}`,
      `Store Password: ${it.ksStorePass}`,
      `Key Password: ${it.ksKeyPass}`,
      `Has Embedded .jks Base64: ${it.keystoreBase64 ? 'YES' : 'NO (Auto-generated in CI)'}`,
      `Saved At: ${it.savedAt}`,
      ``,
      `Base64 Keystore:`,
      it.keystoreBase64 || '(empty)',
    ].join('\n');
    const blob = new Blob([txt], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${it.packageId}-keystore.txt`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
  };

  const handleExportEncrypted = async () => {
    try {
      const payload = await encryptVaultJson(JSON.stringify(items), backupPass.trim() || 'apk-studio');
      const blob = new Blob([payload], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'apk-studio-keystore-vault.enc.json';
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 4000);
      onToast(labels.exportEnc);
    } catch {
      onToast('Encryption failed');
    }
  };

  const handleImportEncrypted = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    if (!f) return;
    try {
      const raw = await f.text();
      const plain = await decryptVaultJson(raw, backupPass.trim() || 'apk-studio');
      const parsed = JSON.parse(plain);
      if (Array.isArray(parsed)) {
        onReplaceAll(parsed);
        onToast(labels.importEnc);
      }
    } catch {
      onToast('Invalid backup file or wrong passphrase');
    }
    e.target.value = '';
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-950/70 backdrop-blur-sm">
      <div className="w-full max-w-xl rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
        <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="w-8 h-8 rounded-xl bg-amber-500/15 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0">
              <KeyRound className="w-4 h-4" />
            </span>
            <div className="min-w-0">
              <h2 className="text-sm sm:text-base font-extrabold text-slate-900 dark:text-white break-words">{labels.title}</h2>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 break-words">{labels.subtitle}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center text-slate-500 cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 overflow-y-auto space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <button
              type="button"
              onClick={handleGenerate}
              className="py-2.5 px-3 rounded-xl border border-indigo-500/40 bg-indigo-500/10 text-indigo-600 dark:text-indigo-300 text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
              <span>{labels.generate}</span>
            </button>
            <button
              type="button"
              onClick={handleSave}
              className="py-2.5 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5 shrink-0" />
              <span>{labels.save}</span>
            </button>
          </div>

          <div className="p-3 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 space-y-2">
            <input
              type="password"
              dir="ltr"
              value={backupPass}
              onChange={(e) => setBackupPass(e.target.value)}
              placeholder="Vault AES Passphrase"
              className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-mono text-slate-800 dark:text-slate-100 outline-none focus:border-indigo-500"
            />
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={handleExportEncrypted}
                className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-bold text-slate-700 dark:text-slate-200 hover:border-indigo-500 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>{labels.exportEnc}</span>
              </button>
              <input
                ref={importRef}
                type="file"
                accept=".json,application/json"
                onChange={handleImportEncrypted}
                className="opacity-0 w-0 h-0 absolute pointer-events-none"
              />
              <button
                type="button"
                onClick={() => importRef.current?.click()}
                className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-bold text-slate-700 dark:text-slate-200 hover:border-indigo-500 cursor-pointer"
              >
                <Upload className="w-3.5 h-3.5" />
                <span>{labels.importEnc}</span>
              </button>
            </div>
          </div>

          {items.length === 0 ? (
            <p className="text-xs text-slate-500 dark:text-slate-400 text-center py-6">{labels.empty}</p>
          ) : (
            <div className="space-y-2.5">
              {items.map((it) => (
                <div
                  key={it.id}
                  className="p-3.5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <div className="text-xs font-extrabold text-slate-900 dark:text-white break-words">{it.appName}</div>
                    <div className="text-[11px] font-mono text-slate-500 dark:text-slate-400 break-all mt-0.5">
                      {it.packageId} · {it.ksKeyAlias} {it.keystoreBase64 ? '· JKS' : ''}
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0 flex-wrap">
                    <button
                      type="button"
                      onClick={() => onApplyItem(it)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-[11px] font-bold cursor-pointer"
                    >
                      <Check className="w-3 h-3" />
                      <span>{labels.apply}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDownloadTxt(it)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 text-[11px] font-bold cursor-pointer"
                    >
                      <Download className="w-3 h-3" />
                      <span>.txt</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteItem(it.id)}
                      aria-label={labels.del}
                      className="p-1.5 rounded-lg border border-rose-500/30 text-rose-500 hover:bg-rose-500/10 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
