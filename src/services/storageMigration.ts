import { Capacitor } from '@capacitor/core';
import { Preferences } from '@capacitor/preferences';
import type { AppSettings, PersistedStudioState, RepoConfig } from '../types';

export const LEGACY_KEYS = {
  USER: 'pockethost_username',
  TOKEN: 'pockethost_token',
  REPOS: 'pockethost_repos_list',
  ACTIVE_REPO: 'pockethost_active_repo',
} as const;

export const STUDIO_STATE_KEY = 'pockethost_studio_state_v2';
export const DEFAULT_HEALTH_ENDPOINT = 'https://api.github.com/zen';

export const DEFAULT_SETTINGS: AppSettings = {
  language: 'bn',
  theme: 'dark',
  healthCheckEndpoint: DEFAULT_HEALTH_ENDPOINT,
  defaultFolder: 'myportfolio',
  defaultAssetsFolder: 'picture',
  notifications: {
    inAppToasts: true,
    deployAlerts: true,
    connectivityAlerts: true,
  },
};

export function createRepoConfig(owner: string, name: string, branch = 'main'): RepoConfig {
  const cleanOwner = owner.trim();
  const cleanName = name.trim();
  return {
    id: `${cleanOwner.toLowerCase()}/${cleanName.toLowerCase()}`,
    owner: cleanOwner,
    name: cleanName,
    branch,
    addedAt: new Date().toISOString(),
  };
}

export function getInitialDefaultState(): PersistedStudioState {
  const defaultRepo = createRepoConfig('halalcodes', 'pockethost', 'main');
  return {
    schemaVersion: 2,
    username: '',
    token: '',
    repos: [defaultRepo],
    activeRepoId: defaultRepo.id,
    settings: { ...DEFAULT_SETTINGS, notifications: { ...DEFAULT_SETTINGS.notifications } },
    activityLog: [],
  };
}

/**
 * Redacts GitHub tokens and sensitive credential strings from logs, error messages, and diagnostics.
 */
export function redactSecrets(input: string, knownToken?: string): string {
  if (!input) return input;
  let output = input;
  if (knownToken && knownToken.trim().length > 4) {
    const escaped = knownToken.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    output = output.replace(new RegExp(escaped, 'g'), '[REDACTED_TOKEN]');
  }
  output = output
    .replace(/\b(ghp|gho|ghu|ghs|ghr)_[A-Za-z0-9_]{10,}\b/g, '[REDACTED_GITHUB_TOKEN]')
    .replace(/\bgithub_pat_[A-Za-z0-9_]{15,}\b/g, '[REDACTED_GITHUB_PAT]')
    .replace(/(Authorization:\s*(?:Bearer|token)\s+)[^\s"']+/gi, '$1[REDACTED]');
  return output;
}

/**
 * Safely migrates legacy single-file PocketHost Studio keys (`pockethost_*`)
 * into the v2 structured studio state without discarding any saved repos or credentials.
 */
export function loadAndMigrateState(storage: Storage = window.localStorage): PersistedStudioState {
  const base = getInitialDefaultState();

  const legacyUser = storage.getItem(LEGACY_KEYS.USER)?.trim() || '';
  const legacyToken = storage.getItem(LEGACY_KEYS.TOKEN)?.trim() || '';
  const legacyActiveRepo = storage.getItem(LEGACY_KEYS.ACTIVE_REPO)?.trim() || '';
  const legacyReposRaw = storage.getItem(LEGACY_KEYS.REPOS);

  let legacyRepoNames: string[] = [];
  if (legacyReposRaw) {
    try {
      const parsed = JSON.parse(legacyReposRaw);
      if (Array.isArray(parsed)) {
        legacyRepoNames = parsed
          .map((item) => (typeof item === 'string' ? item.trim() : ''))
          .filter(Boolean);
      }
    } catch {
      legacyRepoNames = [];
    }
  }

  const v2Raw = storage.getItem(STUDIO_STATE_KEY);
  if (v2Raw) {
    try {
      const parsed = JSON.parse(v2Raw) as Partial<PersistedStudioState>;
      const owner = (parsed.username ?? legacyUser) || 'halalcodes';
      const token = parsed.token ?? legacyToken;
      const repos =
        Array.isArray(parsed.repos) && parsed.repos.length > 0
          ? parsed.repos.map((r) => ({
              ...r,
              owner: r.owner || owner,
              name: r.name || 'pockethost',
              branch: r.branch || 'main',
              id: r.id || `${(r.owner || owner).toLowerCase()}/${(r.name || 'pockethost').toLowerCase()}`,
              addedAt: r.addedAt || new Date().toISOString(),
            }))
          : legacyRepoNames.length > 0
            ? legacyRepoNames.map((name) => createRepoConfig(owner, name))
            : [createRepoConfig(owner, legacyActiveRepo || 'pockethost')];

      const activeRepoId =
        parsed.activeRepoId && repos.some((r) => r.id === parsed.activeRepoId)
          ? parsed.activeRepoId
          : repos[0].id;

      const settings: AppSettings = {
        ...DEFAULT_SETTINGS,
        ...(parsed.settings || {}),
        notifications: {
          ...DEFAULT_SETTINGS.notifications,
          ...(parsed.settings?.notifications || {}),
        },
      };

      return {
        schemaVersion: 2,
        username: parsed.username ?? legacyUser,
        token,
        repos,
        activeRepoId,
        settings,
        activityLog: Array.isArray(parsed.activityLog) ? parsed.activityLog.slice(0, 100) : [],
      };
    } catch {
      // Fall through to legacy migration
    }
  }

  // Fresh migration from legacy keys
  const resolvedOwner = legacyUser || 'halalcodes';
  const repoNames =
    legacyRepoNames.length > 0
      ? legacyRepoNames
      : [legacyActiveRepo || 'pockethost'];

  const migratedRepos = repoNames.map((name) => createRepoConfig(resolvedOwner, name));
  const activeMatch = migratedRepos.find(
    (r) => r.name.toLowerCase() === legacyActiveRepo.toLowerCase()
  );

  const migrated: PersistedStudioState = {
    ...base,
    username: legacyUser,
    token: legacyToken,
    repos: migratedRepos,
    activeRepoId: activeMatch ? activeMatch.id : migratedRepos[0].id,
  };

  persistStudioState(migrated, storage);
  return migrated;
}

export function persistStudioState(
  state: PersistedStudioState,
  storage: Storage = window.localStorage
): void {
  try {
    storage.setItem(STUDIO_STATE_KEY, JSON.stringify(state));

    // Keep legacy keys synchronized for backward compatibility
    if (state.username) {
      storage.setItem(LEGACY_KEYS.USER, state.username);
    } else {
      storage.removeItem(LEGACY_KEYS.USER);
    }

    if (state.token) {
      storage.setItem(LEGACY_KEYS.TOKEN, state.token);
    } else {
      storage.removeItem(LEGACY_KEYS.TOKEN);
    }

    const activeRepo = state.repos.find((r) => r.id === state.activeRepoId) || state.repos[0];
    storage.setItem(
      LEGACY_KEYS.REPOS,
      JSON.stringify(state.repos.map((r) => r.name))
    );
    if (activeRepo) {
      storage.setItem(LEGACY_KEYS.ACTIVE_REPO, activeRepo.name);
    }
  } catch (err) {
    console.error('Failed to persist state:', redactSecrets(String(err), state.token));
  }
}

export async function syncNativeToken(token: string): Promise<void> {
  if (!Capacitor.isNativePlatform()) return;
  try {
    if (token) {
      await Preferences.set({ key: LEGACY_KEYS.TOKEN, value: token });
    } else {
      await Preferences.remove({ key: LEGACY_KEYS.TOKEN });
    }
  } catch {
    // Ignore native storage errors in non-native environments
  }
}

export async function loadNativeToken(): Promise<string | null> {
  if (!Capacitor.isNativePlatform()) return null;
  try {
    const { value } = await Preferences.get({ key: LEGACY_KEYS.TOKEN });
    return value;
  } catch {
    return null;
  }
}
