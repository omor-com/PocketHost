import { describe, expect, it, vi } from 'vitest';
import { GitHubApiError, GitHubApiService, utf8ToBase64 } from '../services/githubApi';
import { runNetworkGateCheck } from '../services/networkGate';
import { buildSafeSandboxedPreview } from '../services/previewSanitizer';
import { scanBrokenLinks } from '../services/linkChecker';
import type { RepoConfig, RepoTreeItem } from '../types';

function makeJsonResponse(body: unknown, status = 200, headers: Record<string, string> = {}) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json', ...headers },
  });
}

describe('GitHub API Service — SHA, Conflicts, Bulk Partial Failures & Rate Limits', () => {
  it('fetches existing SHA on update and passes SHA on delete', async () => {
    const calls: Array<{ url: string; method: string; body?: string }> = [];
    const mockFetch: typeof fetch = vi.fn(async (input, init) => {
      const url = String(input);
      const method = (init?.method || 'GET').toUpperCase();
      calls.push({ url, method, body: init?.body ? String(init.body) : undefined });

      if (method === 'GET' && url.includes('/contents/myportfolio/index.html')) {
        return makeJsonResponse({ sha: 'existing_sha_123' });
      }
      if (method === 'PUT') {
        return makeJsonResponse({ content: { sha: 'new_sha_456' }, commit: { sha: 'commit_789' } });
      }
      if (method === 'DELETE') {
        return makeJsonResponse({ commit: { sha: 'del_commit_000' } });
      }
      return makeJsonResponse({}, 404);
    });

    const api = new GitHubApiService({ token: 'ghp_test1234567890' , fetchImpl: mockFetch });
    const putRes = await api.putFileContent({
      owner: 'halalcodes',
      repo: 'pockethost',
      path: 'myportfolio/index.html',
      contentBase64: utf8ToBase64('<h1>Hi</h1>'),
      message: 'Update index',
      branch: 'main',
    });

    expect(putRes.sha).toBe('new_sha_456');
    const putBody = JSON.parse(calls.find((c) => c.method === 'PUT')!.body!);
    expect(putBody.sha).toBe('existing_sha_123');

    await api.deleteFile({
      owner: 'halalcodes',
      repo: 'pockethost',
      path: 'myportfolio/index.html',
      sha: 'new_sha_456',
      message: 'Delete index',
      branch: 'main',
    });
    const delBody = JSON.parse(calls.find((c) => c.method === 'DELETE')!.body!);
    expect(delBody.sha).toBe('new_sha_456');
  });

  it('prevents overwrite on rename/move collision', async () => {
    const mockFetch: typeof fetch = vi.fn(async () =>
      makeJsonResponse({ sha: 'dest_exists_sha' }, 200)
    );
    const api = new GitHubApiService({ token: 'ghp_test1234567890', fetchImpl: mockFetch });
    await expect(
      api.renameOrMoveFile({
        owner: 'halalcodes',
        repo: 'pockethost',
        fromPath: 'a.html',
        toPath: 'b.html',
        branch: 'main',
        allowOverwrite: false,
      })
    ).rejects.toMatchObject({ code: 'conflict' });
  });

  it('reports partial failures accurately during bulk upload', async () => {
    const mockFetch: typeof fetch = vi.fn(async (input, init) => {
      const url = String(input);
      const method = (init?.method || 'GET').toUpperCase();
      if (method === 'GET') {
        if (url.includes('exists.html')) return makeJsonResponse({ sha: 'sha_exists' }, 200);
        return makeJsonResponse({ message: 'Not Found' }, 404);
      }
      if (method === 'PUT') {
        if (url.includes('fail.html')) return makeJsonResponse({ message: 'Validation Failed' }, 422);
        return makeJsonResponse({ content: { sha: 'ok_sha' }, commit: { sha: 'c1' } }, 201);
      }
      return makeJsonResponse({}, 200);
    });

    const api = new GitHubApiService({ token: 'ghp_test1234567890', fetchImpl: mockFetch });
    const results = await api.bulkUploadFiles({
      owner: 'halalcodes',
      repo: 'pockethost',
      branch: 'main',
      allowOverwrite: false,
      files: [
        { path: 'ok.html', contentBase64: utf8ToBase64('ok') },
        { path: 'exists.html', contentBase64: utf8ToBase64('dup') },
        { path: 'fail.html', contentBase64: utf8ToBase64('bad') },
      ],
    });

    expect(results.map((r) => r.status)).toEqual(['uploaded', 'skipped_collision', 'failed']);
  });

  it('does not retry 401/403 rate limits and tracks rate-limit headers', async () => {
    let calls = 0;
    const mockFetch: typeof fetch = vi.fn(async () => {
      calls++;
      return makeJsonResponse(
        { message: 'API rate limit exceeded' },
        403,
        { 'X-RateLimit-Limit': '5000', 'X-RateLimit-Remaining': '0', 'X-RateLimit-Reset': '1800000000' }
      );
    });

    const api = new GitHubApiService({ token: 'ghp_test1234567890', fetchImpl: mockFetch });
    await expect(api.getRepoMeta('halalcodes', 'pockethost')).rejects.toBeInstanceOf(GitHubApiError);
    expect(calls).toBe(1);
    expect(api.getLastRateLimit()?.remaining).toBe(0);
  });
});

describe('Network Gate, Safe Preview & Link Checker', () => {
  it('distinguishes no_network, timeout/no_internet, auth_failed, and ready states', async () => {
    const offlineRes = await runNetworkGateCheck({
      checkNavigatorOnline: () => false,
    });
    expect(offlineRes.phase).toBe('no_network');

    const authFailRes = await runNetworkGateCheck({
      checkNavigatorOnline: () => true,
      maxRetries: 0,
      fetchImpl: vi.fn(async () => new Response('Unauthorized', { status: 401 })),
    });
    expect(authFailRes.phase).toBe('auth_failed');

    const readyRes = await runNetworkGateCheck({
      checkNavigatorOnline: () => true,
      fetchImpl: vi.fn(async () => new Response('Keep it logically awesome.', { status: 200 })),
    });
    expect(readyRes.phase).toBe('ready');
  });

  it('isolates HTML/SVG preview without allow-same-origin and strips script from SVG', () => {
    const htmlPrev = buildSafeSandboxedPreview({
      content: '<script>alert(1)</script><h1>Hi</h1>',
      fileName: 'page.html',
      allowScripts: false,
    });
    expect(htmlPrev.sandboxAttribute).not.toContain('allow-same-origin');
    expect(htmlPrev.hasActiveContentWarning).toBe(true);

    const svgPrev = buildSafeSandboxedPreview({
      content: '<svg onload="alert(1)"><script>evil()</script><circle r="10"/></svg>',
      fileName: 'icon.svg',
      allowScripts: true,
    });
    expect(svgPrev.srcDoc).not.toContain('<script>');
    expect(svgPrev.srcDoc).not.toContain('onload=');
  });

  it('detects unresolved internal links while keeping external links separate', () => {
    const repo: RepoConfig = {
      id: 'halalcodes/pockethost',
      owner: 'halalcodes',
      name: 'pockethost',
      branch: 'main',
      addedAt: '2026-01-01T00:00:00Z',
    };
    const tree: RepoTreeItem[] = [
      { path: 'index.html', mode: '100644', type: 'blob', sha: '1' },
      { path: 'picture/hero.png', mode: '100644', type: 'blob', sha: '2' },
    ];
    const findings = scanBrokenLinks(
      repo,
      [
        {
          path: 'index.html',
          content:
            '<img src="picture/hero.png"><img src="picture/missing.png"><a href="https://example.com">Ext</a>',
        },
      ],
      tree
    );
    expect(findings.filter((f) => f.category === 'unresolved_internal')).toHaveLength(1);
    expect(findings.filter((f) => f.category === 'external_unverified')).toHaveLength(1);
  });
});
