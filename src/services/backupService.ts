import type { PersistedStudioState, RepoConfig, SettingsBackupPayload } from '../types';
import { DEFAULT_SETTINGS, createRepoConfig } from './storageMigration';

export interface BackupImportPreview {
  valid: boolean;
  errors: string[];
  strippedSecrets: boolean;
  payload?: SettingsBackupPayload;
  summary: {
    addedRepos: string[];
    existingRepos: string[];
    usernameChange: boolean;
    themeChange: boolean;
    languageChange: boolean;
  };
}

/**
 * Exports ONLY non-sensitive studio settings, repository lists, and domain configs.
 * Explicitly excludes GitHub tokens, OAuth secrets, and private keys.
 */
export function buildSanitizedSettingsExport(state: PersistedStudioState): SettingsBackupPayload {
  const sanitizedRepos: RepoConfig[] = state.repos.map((r) => ({
    id: r.id,
    owner: r.owner,
    name: r.name,
    branch: r.branch,
    defaultBranch: r.defaultBranch,
    publishingBasePath: r.publishingBasePath,
    cdnBaseUrl: r.cdnBaseUrl,
    domain: r.domain ? { ...r.domain } : undefined,
    addedAt: r.addedAt,
    isPrivate: r.isPrivate,
  }));

  return {
    schemaVersion: 2,
    exportedAt: new Date().toISOString(),
    app: 'PocketHost Studio',
    username: state.username,
    repos: sanitizedRepos,
    activeRepoId: state.activeRepoId,
    settings: {
      ...state.settings,
      notifications: { ...state.settings.notifications },
    },
  };
}

/**
 * Parses and validates an imported settings backup JSON string, stripping any accidentally
 * embedded secret keys and producing a clear diff preview before applying.
 */
export function parseAndValidateBackupImport(
  rawJson: string,
  currentState: PersistedStudioState
): BackupImportPreview {
  const emptySummary = {
    addedRepos: [],
    existingRepos: [],
    usernameChange: false,
    themeChange: false,
    languageChange: false,
  };

  let rawObj: Record<string, unknown>;
  try {
    rawObj = JSON.parse(rawJson) as Record<string, unknown>;
  } catch {
    return {
      valid: false,
      errors: ['Invalid JSON file. Could not parse backup payload.'],
      strippedSecrets: false,
      summary: emptySummary,
    };
  }

  if (!rawObj || typeof rawObj !== 'object' || Array.isArray(rawObj)) {
    return {
      valid: false,
      errors: ['Backup root must be a JSON object.'],
      strippedSecrets: false,
      summary: emptySummary,
    };
  }

  const errors: string[] = [];
  const strippedSecrets =
    'token' in rawObj || 'githubToken' in rawObj || 'secret' in rawObj || 'privateKey' in rawObj;

  if (rawObj.schemaVersion !== 2 && rawObj.schemaVersion !== 1) {
    errors.push('Unsupported or missing schemaVersion (expected 2).');
  }

  if (!Array.isArray(rawObj.repos) || rawObj.repos.length === 0) {
    errors.push('Backup must include at least one repository entry in "repos".');
  }

  if (errors.length > 0) {
    return { valid: false, errors, strippedSecrets, summary: emptySummary };
  }

  const username = typeof rawObj.username === 'string' ? rawObj.username.trim() : currentState.username;
  const parsedRepos: RepoConfig[] = [];

  for (const item of rawObj.repos as unknown[]) {
    if (typeof item === 'string' && item.trim()) {
      parsedRepos.push(createRepoConfig(username || 'halalcodes', item.trim()));
    } else if (item && typeof item === 'object') {
      const rec = item as Partial<RepoConfig>;
      if (!rec.name || typeof rec.name !== 'string') {
        errors.push('Every repository entry must have a valid "name".');
        continue;
      }
      const owner = typeof rec.owner === 'string' && rec.owner.trim() ? rec.owner.trim() : username || 'halalcodes';
      parsedRepos.push({
        id: `${owner.toLowerCase()}/${rec.name.trim().toLowerCase()}`,
        owner,
        name: rec.name.trim(),
        branch: typeof rec.branch === 'string' && rec.branch.trim() ? rec.branch.trim() : 'main',
        defaultBranch: typeof rec.defaultBranch === 'string' ? rec.defaultBranch : undefined,
        publishingBasePath: typeof rec.publishingBasePath === 'string' ? rec.publishingBasePath : undefined,
        cdnBaseUrl: typeof rec.cdnBaseUrl === 'string' ? rec.cdnBaseUrl : undefined,
        domain: rec.domain && typeof rec.domain === 'object' ? rec.domain : undefined,
        addedAt: typeof rec.addedAt === 'string' ? rec.addedAt : new Date().toISOString(),
        isPrivate: typeof rec.isPrivate === 'boolean' ? rec.isPrivate : undefined,
      });
    }
  }

  if (parsedRepos.length === 0) {
    return {
      valid: false,
      errors: errors.length > 0 ? errors : ['No valid repository entries found in backup.'],
      strippedSecrets,
      summary: emptySummary,
    };
  }

  const rawSettings = (rawObj.settings || {}) as Partial<PersistedStudioState['settings']>;
  const settings = {
    ...DEFAULT_SETTINGS,
    ...rawSettings,
    language: rawSettings.language === 'en' || rawSettings.language === 'bn' ? rawSettings.language : currentState.settings.language,
    theme:
      rawSettings.theme === 'dark' || rawSettings.theme === 'light' || rawSettings.theme === 'system'
        ? rawSettings.theme
        : currentState.settings.theme,
    notifications: {
      ...DEFAULT_SETTINGS.notifications,
      ...(rawSettings.notifications || {}),
    },
  };

  const activeRepoId =
    typeof rawObj.activeRepoId === 'string' && parsedRepos.some((r) => r.id === rawObj.activeRepoId)
      ? rawObj.activeRepoId
      : parsedRepos[0].id;

  const existingIds = new Set(currentState.repos.map((r) => r.id));
  const addedRepos = parsedRepos.filter((r) => !existingIds.has(r.id)).map((r) => r.id);
  const existingRepos = parsedRepos.filter((r) => existingIds.has(r.id)).map((r) => r.id);

  return {
    valid: true,
    errors: [],
    strippedSecrets,
    payload: {
      schemaVersion: 2,
      exportedAt: typeof rawObj.exportedAt === 'string' ? rawObj.exportedAt : new Date().toISOString(),
      app: 'PocketHost Studio',
      username,
      repos: parsedRepos,
      activeRepoId,
      settings,
    },
    summary: {
      addedRepos,
      existingRepos,
      usernameChange: username !== currentState.username,
      themeChange: settings.theme !== currentState.settings.theme,
      languageChange: settings.language !== currentState.settings.language,
    },
  };
}
