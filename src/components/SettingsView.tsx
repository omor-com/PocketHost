import React, { useState } from 'react';
import { Download, Eye, EyeOff, Key, ShieldAlert, Upload } from 'lucide-react';
import type { TranslationBundle } from '../i18n/translations';
import type {
  AppLanguage,
  AppSettings,
  PersistedStudioState,
  RepoConfig,
  SettingsBackupPayload,
  ThemeMode,
} from '../types';
import {
  buildSanitizedSettingsExport,
  parseAndValidateBackupImport,
  type BackupImportPreview,
} from '../services/backupService';
import { isValidHealthEndpoint } from '../services/networkGate';

interface SettingsViewProps {
  t: TranslationBundle;
  state: PersistedStudioState;
  activeRepo: RepoConfig;
  onSaveCredentials: (username: string, token: string) => void;
  onClearToken: () => void;
  onUpdateSettings: (patch: Partial<AppSettings>) => void;
  onUpdateRepoConfig: (repoId: string, patch: Partial<RepoConfig>) => void;
  onImportBackup: (payload: SettingsBackupPayload) => void;
  onRecheckNetworkGate: () => void;
  onNotify: (type: 'success' | 'error' | 'warning' | 'info', title: string, message: string) => void;
}

export const SettingsView: React.FC<SettingsViewProps> = ({
  t,
  state,
  activeRepo,
  onSaveCredentials,
  onClearToken,
  onUpdateSettings,
  onUpdateRepoConfig,
  onImportBackup,
  onRecheckNetworkGate,
  onNotify,
}) => {
  const [username, setUsername] = useState(state.username);
  const [token, setToken] = useState(state.token);
  const [showToken, setShowToken] = useState(false);

  const [healthEndpoint, setHealthEndpoint] = useState(state.settings.healthCheckEndpoint);
  const [cdnBaseUrl, setCdnBaseUrl] = useState(activeRepo.cdnBaseUrl || '');
  const [importPreview, setImportPreview] = useState<BackupImportPreview | null>(null);

  const handleSaveCreds = (e: React.FormEvent) => {
    e.preventDefault();
    if (!username.trim() || !token.trim()) {
      onNotify('warning', 'Credentials Required', 'Enter both GitHub Username and Personal Access Token.');
      return;
    }
    onSaveCredentials(username.trim(), token.trim());
  };

  const handleSaveNetworkAndCdn = (e: React.FormEvent) => {
    e.preventDefault();
    if (!isValidHealthEndpoint(healthEndpoint.trim())) {
      onNotify('warning', 'Invalid Endpoint', 'Health-check endpoint must use https://.');
      return;
    }
    onUpdateSettings({ healthCheckEndpoint: healthEndpoint.trim() });
    onUpdateRepoConfig(activeRepo.id, { cdnBaseUrl: cdnBaseUrl.trim() || undefined });
    onNotify('success', 'Network & CDN Saved', 'Configuration updated.');
  };

  const handleExportBackup = () => {
    const payload = buildSanitizedSettingsExport(state);
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `pockethost-studio-backup-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    onNotify('success', 'Backup Exported', 'Settings backup downloaded without credentials.');
  };

  const handleBackupFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (evt) => {
      const text = typeof evt.target?.result === 'string' ? evt.target.result : '';
      const preview = parseAndValidateBackupImport(text, state);
      setImportPreview(preview);
    };
    reader.readAsText(file);
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-bold tracking-tight text-slate-900 dark:text-white">
          {t.settings.title}
        </h2>
      </div>

      {/* GitHub Credentials */}
      <form
        onSubmit={handleSaveCreds}
        className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4"
      >
        <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
          <Key className="w-4 h-4 text-emerald-500" />
          <span>{t.settings.credentialsTitle}</span>
        </h3>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="space-y-1">
            <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
              {t.settings.usernameLabel}
            </label>
            <input
              type="text"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder="halalcodes"
              className="w-full min-h-[44px] px-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-sm font-mono"
            />
          </div>

          <div className="space-y-1">
            <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
              {t.settings.tokenLabel}
            </label>
            <div className="relative">
              <input
                type={showToken ? 'text' : 'password'}
                value={token}
                onChange={(e) => setToken(e.target.value)}
                placeholder="ghp_xxxxxxxxxxxx"
                className="w-full min-h-[44px] pl-3 pr-11 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-sm font-mono"
              />
              <button
                type="button"
                onClick={() => setShowToken((v) => !v)}
                aria-label={showToken ? 'Hide token' : 'Show token'}
                className="absolute right-2 top-1/2 -translate-y-1/2 min-h-[36px] min-w-[36px] flex items-center justify-center text-slate-400"
              >
                {showToken ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>
        </div>

        <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
          {t.settings.tokenSecurityNote}
        </p>

        <div className="flex flex-wrap gap-2">
          <button
            type="submit"
            className="min-h-[44px] px-5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-sm font-bold"
          >
            {t.common.save}
          </button>
          {state.token && (
            <button
              type="button"
              onClick={() => {
                setToken('');
                onClearToken();
              }}
              className="min-h-[44px] px-4 rounded-xl bg-red-500/15 text-red-600 dark:text-red-400 text-xs font-semibold"
            >
              {t.settings.clearTokenBtn}
            </button>
          )}
        </div>
      </form>

      {/* Appearance & Language */}
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
        <h3 className="text-sm font-bold text-slate-900 dark:text-white">
          {t.settings.appearanceTitle}
        </h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
              {t.settings.themeLabel}
            </label>
            <div className="flex gap-1.5 p-1 rounded-xl bg-slate-100 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
              {(['dark', 'light', 'system'] as ThemeMode[]).map((mode) => (
                <button
                  key={mode}
                  type="button"
                  onClick={() => onUpdateSettings({ theme: mode })}
                  className={`flex-1 min-h-[38px] rounded-lg text-xs font-semibold capitalize transition ${
                    state.settings.theme === mode
                      ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm'
                      : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  {mode}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
              {t.settings.languageLabel}
            </label>
            <div className="flex gap-1.5 p-1 rounded-xl bg-slate-100 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
              {(
                [
                  { code: 'bn', label: 'বাংলা (Bengali)' },
                  { code: 'en', label: 'English' },
                ] as Array<{ code: AppLanguage; label: string }>
              ).map((lang) => (
                <button
                  key={lang.code}
                  type="button"
                  onClick={() => onUpdateSettings({ language: lang.code })}
                  className={`flex-1 min-h-[38px] rounded-lg text-xs font-semibold transition ${
                    state.settings.language === lang.code
                      ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm'
                      : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  {lang.label}
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Network Gate & CDN Settings */}
      <form
        onSubmit={handleSaveNetworkAndCdn}
        className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4"
      >
        <h3 className="text-sm font-bold text-slate-900 dark:text-white">
          {t.settings.networkTitle}
        </h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="space-y-1">
            <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
              {t.settings.healthEndpointLabel}
            </label>
            <input
              type="url"
              value={healthEndpoint}
              onChange={(e) => setHealthEndpoint(e.target.value)}
              className="w-full min-h-[44px] px-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-xs font-mono"
            />
          </div>
          <div className="space-y-1">
            <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
              {t.settings.cdnBaseLabel}
            </label>
            <input
              type="url"
              value={cdnBaseUrl}
              onChange={(e) => setCdnBaseUrl(e.target.value)}
              placeholder="Optional: https://cdn.jsdelivr.net/gh/user/repo@main"
              className="w-full min-h-[44px] px-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-xs font-mono"
            />
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="submit"
            className="min-h-[44px] px-4 rounded-xl bg-slate-900 dark:bg-slate-800 text-white text-xs font-semibold"
          >
            {t.common.save}
          </button>
          <button
            type="button"
            onClick={onRecheckNetworkGate}
            className="min-h-[44px] px-4 rounded-xl border border-slate-200 dark:border-slate-800 text-xs font-semibold"
          >
            Test Network Gate Now
          </button>
        </div>
      </form>

      {/* Backup & Restore */}
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
        <div>
          <h3 className="text-sm font-bold text-slate-900 dark:text-white">
            {t.settings.backupTitle}
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            {t.settings.backupSecurityNote}
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={handleExportBackup}
            className="min-h-[44px] px-4 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-bold flex items-center gap-2"
          >
            <Download className="w-4 h-4" />
            <span>{t.settings.exportBtn}</span>
          </button>

          <label className="min-h-[44px] px-4 rounded-xl border border-slate-200 dark:border-slate-800 text-xs font-semibold flex items-center gap-2 cursor-pointer">
            <Upload className="w-4 h-4" />
            <span>{t.settings.importBtn}</span>
            <input
              type="file"
              accept=".json,application/json"
              onChange={handleBackupFileSelect}
              className="hidden"
            />
          </label>
        </div>

        {importPreview && (
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-4 space-y-3 text-xs">
            {!importPreview.valid ? (
              <div className="text-red-500 space-y-1">
                <p className="font-bold">Invalid Backup File</p>
                {importPreview.errors.map((err, i) => (
                  <p key={i}>· {err}</p>
                ))}
              </div>
            ) : (
              <>
                <p className="font-bold text-slate-900 dark:text-white">Import Preview</p>
                {importPreview.strippedSecrets && (
                  <p className="text-amber-500 flex items-center gap-1.5">
                    <ShieldAlert className="w-4 h-4 shrink-0" />
                    Secret fields detected in JSON were automatically stripped.
                  </p>
                )}
                <p className="text-slate-600 dark:text-slate-400">
                  New repositories: {importPreview.summary.addedRepos.join(', ') || 'None'} ·
                  Existing: {importPreview.summary.existingRepos.join(', ') || 'None'}
                </p>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      if (importPreview.payload) {
                        onImportBackup(importPreview.payload);
                        setImportPreview(null);
                      }
                    }}
                    className="min-h-[38px] px-4 rounded-xl bg-emerald-500 text-slate-950 font-semibold"
                  >
                    Apply Import
                  </button>
                  <button
                    type="button"
                    onClick={() => setImportPreview(null)}
                    className="min-h-[38px] px-4 rounded-xl border border-slate-200 dark:border-slate-800"
                  >
                    {t.common.cancel}
                  </button>
                </div>
              </>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
