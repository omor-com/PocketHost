import { describe, expect, it } from 'vitest';
import {
  LEGACY_KEYS,
  getInitialDefaultState,
  loadAndMigrateState,
  persistStudioState,
  redactSecrets,
} from '../services/storageMigration';
import {
  buildSanitizedSettingsExport,
  parseAndValidateBackupImport,
} from '../services/backupService';

function makeMemoryStorage(initial: Record<string, string> = {}): Storage {
  const store = new Map<string, string>(Object.entries(initial));
  return {
    get length() {
      return store.size;
    },
    clear() {
      store.clear();
    },
    getItem(key: string) {
      return store.has(key) ? store.get(key)! : null;
    },
    key(index: number) {
      return Array.from(store.keys())[index] ?? null;
    },
    removeItem(key: string) {
      store.delete(key);
    },
    setItem(key: string, value: string) {
      store.set(key, String(value));
    },
  };
}

describe('Storage Migration, Repo Switching & Secret Redaction', () => {
  it('migrates legacy pockethost_* localStorage keys cleanly without losing repos or active repo', () => {
    const storage = makeMemoryStorage({
      [LEGACY_KEYS.USER]: 'halalcodes',
      [LEGACY_KEYS.TOKEN]: 'ghp_testLegacyToken1234567890',
      [LEGACY_KEYS.REPOS]: JSON.stringify(['pockethost', 'pockethost-media']),
      [LEGACY_KEYS.ACTIVE_REPO]: 'pockethost-media',
    });

    const migrated = loadAndMigrateState(storage);
    expect(migrated.username).toBe('halalcodes');
    expect(migrated.token).toBe('ghp_testLegacyToken1234567890');
    expect(migrated.repos.map((r) => r.name)).toEqual(['pockethost', 'pockethost-media']);
    expect(migrated.activeRepoId).toBe('halalcodes/pockethost-media');
  });

  it('keeps legacy keys synced on persist while preserving settings on repo switch', () => {
    const storage = makeMemoryStorage();
    const state = getInitialDefaultState();
    state.username = 'omor';
    state.token = 'ghp_example1234567890abc';
    state.repos.push({
      id: 'omor/docs-site',
      owner: 'omor',
      name: 'docs-site',
      branch: 'gh-pages',
      addedAt: new Date().toISOString(),
    });
    state.activeRepoId = 'omor/docs-site';
    state.settings.language = 'en';

    persistStudioState(state, storage);
    const reloaded = loadAndMigrateState(storage);
    expect(reloaded.activeRepoId).toBe('omor/docs-site');
    expect(reloaded.settings.language).toBe('en');
    expect(storage.getItem(LEGACY_KEYS.ACTIVE_REPO)).toBe('docs-site');
  });

  it('redacts known and pattern-matched GitHub tokens from diagnostic strings', () => {
    const msg =
      'Auth failed with Authorization: Bearer ghp_abcdef1234567890XYZ and github_pat_11ABCDEF0123456789';
    const cleaned = redactSecrets(msg, 'customSecret999');
    expect(cleaned).not.toContain('ghp_abcdef1234567890XYZ');
    expect(cleaned).not.toContain('github_pat_11ABCDEF0123456789');
    expect(redactSecrets('token customSecret999 leaked', 'customSecret999')).not.toContain(
      'customSecret999'
    );
  });
});

describe('Backup Export & Import Validation', () => {
  it('excludes tokens from exported JSON and strips secret fields on import', () => {
    const state = getInitialDefaultState();
    state.username = 'halalcodes';
    state.token = 'ghp_superSecretTokenValue12345';

    const exported = buildSanitizedSettingsExport(state);
    const json = JSON.stringify(exported);
    expect(json).not.toContain('ghp_superSecretTokenValue12345');
    expect((exported as unknown as Record<string, unknown>).token).toBeUndefined();

    const maliciousImport = JSON.stringify({
      schemaVersion: 2,
      username: 'halalcodes',
      token: 'ghp_shouldBeStripped',
      repos: [{ owner: 'halalcodes', name: 'site2', branch: 'main' }],
      settings: { theme: 'light', language: 'en' },
    });

    const preview = parseAndValidateBackupImport(maliciousImport, state);
    expect(preview.valid).toBe(true);
    expect(preview.strippedSecrets).toBe(true);
    expect(preview.summary.addedRepos).toEqual(['halalcodes/site2']);
    expect((preview.payload as unknown as Record<string, unknown>).token).toBeUndefined();
  });

  it('rejects malformed backup JSON or missing repos', () => {
    const state = getInitialDefaultState();
    expect(parseAndValidateBackupImport('{bad json', state).valid).toBe(false);
    expect(
      parseAndValidateBackupImport(JSON.stringify({ schemaVersion: 2, repos: [] }), state).valid
    ).toBe(false);
  });
});
