import type {
  BulkUploadResultItem,
  CommitDetail,
  CommitInfo,
  GitHubBranch,
  GitHubPagesInfo,
  GitHubRepoMeta,
  RateLimitInfo,
  RepoTreeItem,
  RepoTreeResult,
  WorkflowRun,
} from '../types';
import { redactSecrets } from './storageMigration';
import { encodePathSegments, normalizeRepoPath } from './urlManager';

const GITHUB_API_BASE = 'https://api.github.com';

export class GitHubApiError extends Error {
  status: number;
  code:
    | 'unauthorized'
    | 'forbidden'
    | 'rate_limit'
    | 'not_found'
    | 'conflict'
    | 'validation'
    | 'server'
    | 'network'
    | 'timeout';
  rateLimit?: RateLimitInfo;
  diagnostic: string;

  constructor(
    message: string,
    status: number,
    code: GitHubApiError['code'],
    diagnostic: string,
    rateLimit?: RateLimitInfo
  ) {
    super(message);
    this.name = 'GitHubApiError';
    this.status = status;
    this.code = code;
    this.diagnostic = diagnostic;
    this.rateLimit = rateLimit;
  }
}

export function utf8ToBase64(text: string): string {
  const bytes = new TextEncoder().encode(text);
  return uint8ArrayToBase64(bytes);
}

export function uint8ArrayToBase64(bytes: Uint8Array): string {
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const chunk = bytes.subarray(i, i + chunkSize);
    binary += String.fromCharCode(...chunk);
  }
  return btoa(binary);
}

export function base64ToUtf8(base64: string): string {
  const cleaned = base64.replace(/\s+/g, '');
  const binary = atob(cleaned);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new TextDecoder().decode(bytes);
}

export interface GitHubClientConfig {
  token: string;
  fetchImpl?: typeof fetch;
  timeoutMs?: number;
  onRateLimitUpdate?: (info: RateLimitInfo) => void;
}

export interface FileContentResult {
  path: string;
  name: string;
  sha: string;
  size: number;
  contentText: string;
  encoding: string;
  htmlUrl: string;
  downloadUrl: string | null;
}

export interface BulkUploadEntry {
  path: string;
  contentBase64: string;
}

export class GitHubApiService {
  private token: string;
  private fetchImpl: typeof fetch;
  private timeoutMs: number;
  private onRateLimitUpdate?: (info: RateLimitInfo) => void;
  private lastRateLimit: RateLimitInfo | null = null;

  constructor(config: GitHubClientConfig) {
    this.token = config.token.trim();
    this.fetchImpl = config.fetchImpl ?? fetch;
    this.timeoutMs = config.timeoutMs ?? 15000;
    this.onRateLimitUpdate = config.onRateLimitUpdate;
  }

  getLastRateLimit(): RateLimitInfo | null {
    return this.lastRateLimit;
  }

  private parseRateLimit(headers: Headers): RateLimitInfo | undefined {
    const limit = Number(headers.get('X-RateLimit-Limit'));
    const remaining = Number(headers.get('X-RateLimit-Remaining'));
    const reset = Number(headers.get('X-RateLimit-Reset'));
    if (!Number.isFinite(limit) || !Number.isFinite(remaining)) return undefined;
    const info: RateLimitInfo = {
      limit,
      remaining,
      resetAt: Number.isFinite(reset) ? reset * 1000 : Date.now() + 60000,
      resource: headers.get('X-RateLimit-Resource') || 'core',
    };
    this.lastRateLimit = info;
    this.onRateLimitUpdate?.(info);
    return info;
  }

  private async request<T>(
    path: string,
    init: RequestInit = {},
    options: { retrySafeGet?: boolean; maxRetries?: number } = {}
  ): Promise<T> {
    const method = (init.method || 'GET').toUpperCase();
    const canRetry = options.retrySafeGet ?? method === 'GET';
    const maxRetries = canRetry ? (options.maxRetries ?? 2) : 0;

    let attempt = 0;
    while (true) {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), this.timeoutMs);

      try {
        const headers: Record<string, string> = {
          Accept: 'application/vnd.github+json',
          'X-GitHub-Api-Version': '2022-11-28',
          ...(init.headers as Record<string, string> | undefined),
        };
        if (this.token) {
          headers.Authorization = `Bearer ${this.token}`;
        }
        if (init.body && !headers['Content-Type']) {
          headers['Content-Type'] = 'application/json';
        }

        const res = await this.fetchImpl(`${GITHUB_API_BASE}${path}`, {
          ...init,
          method,
          headers,
          signal: controller.signal,
        });
        clearTimeout(timer);

        const rateLimit = this.parseRateLimit(res.headers);

        if (res.ok) {
          if (res.status === 204) return undefined as T;
          const text = await res.text();
          return (text ? JSON.parse(text) : undefined) as T;
        }

        let apiMsg = `GitHub API error (HTTP ${res.status})`;
        try {
          const errBody = (await res.json()) as { message?: string };
          if (errBody?.message) apiMsg = redactSecrets(errBody.message, this.token);
        } catch {
          // ignore non-JSON error body
        }

        const retryAfterSec = Number(res.headers.get('Retry-After'));

        // Never retry 401/403/404/409/422
        if (res.status === 401) {
          throw new GitHubApiError(
            'GitHub authentication failed. Verify your Personal Access Token in Settings.',
            401,
            'unauthorized',
            apiMsg,
            rateLimit
          );
        }
        if (res.status === 429 || (res.status === 403 && rateLimit?.remaining === 0)) {
          throw new GitHubApiError(
            `GitHub API rate limit reached. Reset at ${
              rateLimit ? new Date(rateLimit.resetAt).toLocaleTimeString() : 'shortly'
            }.`,
            res.status,
            'rate_limit',
            apiMsg,
            rateLimit
          );
        }
        if (res.status === 403) {
          throw new GitHubApiError(
            `Permission denied (${apiMsg}). Ensure your token has the required repository scopes.`,
            403,
            'forbidden',
            apiMsg,
            rateLimit
          );
        }
        if (res.status === 404) {
          throw new GitHubApiError(
            `Not found on GitHub (${apiMsg}).`,
            404,
            'not_found',
            apiMsg,
            rateLimit
          );
        }
        if (res.status === 409) {
          throw new GitHubApiError(
            `SHA conflict: this file was modified on GitHub since it was loaded. Refresh and retry.`,
            409,
            'conflict',
            apiMsg,
            rateLimit
          );
        }
        if (res.status === 422) {
          throw new GitHubApiError(
            `GitHub rejected the request (${apiMsg}).`,
            422,
            'validation',
            apiMsg,
            rateLimit
          );
        }

        // Transient 5xx on safe GET
        if (res.status >= 500 && attempt < maxRetries) {
          attempt++;
          const waitMs = Number.isFinite(retryAfterSec)
            ? Math.min(retryAfterSec * 1000, 4000)
            : Math.min(500 * Math.pow(2, attempt) + Math.random() * 250, 3500);
          await new Promise((r) => setTimeout(r, waitMs));
          continue;
        }

        throw new GitHubApiError(
          `GitHub server error (${res.status}): ${apiMsg}`,
          res.status,
          'server',
          apiMsg,
          rateLimit
        );
      } catch (err) {
        clearTimeout(timer);
        if (err instanceof GitHubApiError) throw err;

        const isTimeout = err instanceof Error && err.name === 'AbortError';
        if (attempt < maxRetries) {
          attempt++;
          const waitMs = Math.min(500 * Math.pow(2, attempt) + Math.random() * 200, 3000);
          await new Promise((r) => setTimeout(r, waitMs));
          continue;
        }

        const safeDiag = redactSecrets(
          err instanceof Error ? err.message : String(err),
          this.token
        );
        throw new GitHubApiError(
          isTimeout
            ? `GitHub API request timed out after ${this.timeoutMs}ms.`
            : `Network failure communicating with GitHub API.`,
          0,
          isTimeout ? 'timeout' : 'network',
          safeDiag
        );
      }
    }
  }

  async getRepoMeta(owner: string, repo: string): Promise<GitHubRepoMeta> {
    return this.request<GitHubRepoMeta>(
      `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}`
    );
  }

  async listBranches(owner: string, repo: string): Promise<GitHubBranch[]> {
    return this.request<GitHubBranch[]>(
      `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/branches?per_page=100`
    );
  }

  async getRepoTree(owner: string, repo: string, branch = 'main'): Promise<RepoTreeResult> {
    try {
      const data = await this.request<{
        sha: string;
        truncated?: boolean;
        tree: RepoTreeItem[];
      }>(
        `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/git/trees/${encodeURIComponent(branch)}?recursive=1`
      );
      return {
        branch,
        sha: data.sha,
        truncated: Boolean(data.truncated),
        tree: Array.isArray(data.tree) ? data.tree : [],
      };
    } catch (err) {
      if (err instanceof GitHubApiError && err.code === 'not_found' && branch === 'main') {
        const meta = await this.getRepoMeta(owner, repo);
        const fallback = meta.default_branch || 'master';
        if (fallback !== branch) {
          const data = await this.request<{
            sha: string;
            truncated?: boolean;
            tree: RepoTreeItem[];
          }>(
            `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/git/trees/${encodeURIComponent(fallback)}?recursive=1`
          );
          return {
            branch: fallback,
            sha: data.sha,
            truncated: Boolean(data.truncated),
            tree: Array.isArray(data.tree) ? data.tree : [],
          };
        }
      }
      throw err;
    }
  }

  async getFileContent(
    owner: string,
    repo: string,
    path: string,
    branch?: string
  ): Promise<FileContentResult> {
    const clean = encodePathSegments(path);
    const refQuery = branch ? `?ref=${encodeURIComponent(branch)}` : '';
    const data = await this.request<{
      name: string;
      path: string;
      sha: string;
      size: number;
      content?: string;
      encoding?: string;
      html_url: string;
      download_url: string | null;
    }>(`/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/contents/${clean}${refQuery}`);

    const decoded =
      data.content && data.encoding === 'base64' ? base64ToUtf8(data.content) : '';
    return {
      path: data.path,
      name: data.name,
      sha: data.sha,
      size: data.size,
      contentText: decoded,
      encoding: data.encoding || 'base64',
      htmlUrl: data.html_url,
      downloadUrl: data.download_url,
    };
  }

  async getFileShaIfExists(
    owner: string,
    repo: string,
    path: string,
    branch?: string
  ): Promise<string | null> {
    const clean = encodePathSegments(path);
    const refQuery = branch ? `?ref=${encodeURIComponent(branch)}` : '';
    try {
      const data = await this.request<{ sha?: string }>(
        `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/contents/${clean}${refQuery}`
      );
      return data?.sha || null;
    } catch (err) {
      if (err instanceof GitHubApiError && err.code === 'not_found') {
        return null;
      }
      throw err;
    }
  }

  async putFileContent(params: {
    owner: string;
    repo: string;
    path: string;
    contentBase64: string;
    message: string;
    branch: string;
    sha?: string;
    allowOverwrite?: boolean;
  }): Promise<{ sha: string; commitSha: string }> {
    const normalized = normalizeRepoPath(params.path);
    let targetSha = params.sha;

    if (!targetSha) {
      const existingSha = await this.getFileShaIfExists(
        params.owner,
        params.repo,
        normalized,
        params.branch
      );
      if (existingSha) {
        if (params.allowOverwrite === false) {
          throw new GitHubApiError(
            `File "${normalized}" already exists. Choose overwrite or a different filename.`,
            409,
            'conflict',
            'Collision prevented by allowOverwrite=false'
          );
        }
        targetSha = existingSha;
      }
    }

    const encodedPath = encodePathSegments(normalized);
    const res = await this.request<{
      content: { sha: string };
      commit: { sha: string };
    }>(
      `/repos/${encodeURIComponent(params.owner)}/${encodeURIComponent(params.repo)}/contents/${encodedPath}`,
      {
        method: 'PUT',
        body: JSON.stringify({
          message: params.message,
          content: params.contentBase64,
          branch: params.branch,
          ...(targetSha ? { sha: targetSha } : {}),
        }),
      }
    );

    return {
      sha: res.content?.sha || '',
      commitSha: res.commit?.sha || '',
    };
  }

  async deleteFile(params: {
    owner: string;
    repo: string;
    path: string;
    sha: string;
    message: string;
    branch: string;
  }): Promise<{ commitSha: string }> {
    if (!params.sha) {
      throw new GitHubApiError(
        `Cannot delete "${params.path}" without its current SHA.`,
        422,
        'validation',
        'Missing SHA for DELETE /contents'
      );
    }

    const encodedPath = encodePathSegments(params.path);
    const res = await this.request<{ commit: { sha: string } }>(
      `/repos/${encodeURIComponent(params.owner)}/${encodeURIComponent(params.repo)}/contents/${encodedPath}`,
      {
        method: 'DELETE',
        body: JSON.stringify({
          message: params.message,
          sha: params.sha,
          branch: params.branch,
        }),
      }
    );
    return { commitSha: res.commit?.sha || '' };
  }

  async deleteGitkeepIfExists(
    owner: string,
    repo: string,
    folderPath: string,
    branch: string
  ): Promise<void> {
    const cleanFolder = normalizeRepoPath(folderPath);
    if (!cleanFolder) return;
    const gitkeepPath = `${cleanFolder}/.gitkeep`;
    try {
      const sha = await this.getFileShaIfExists(owner, repo, gitkeepPath, branch);
      if (sha) {
        await this.deleteFile({
          owner,
          repo,
          path: gitkeepPath,
          sha,
          message: `Remove .gitkeep placeholder in ${cleanFolder}`,
          branch,
        });
      }
    } catch {
      // Non-fatal cleanup
    }
  }

  /**
   * Safe copy-then-delete rename/move. Checks destination collision first and reports
   * partial failures clearly if the destination write succeeds but source deletion fails.
   */
  async renameOrMoveFile(params: {
    owner: string;
    repo: string;
    fromPath: string;
    toPath: string;
    branch: string;
    allowOverwrite?: boolean;
  }): Promise<{ ok: boolean; partialWarning?: string }> {
    const src = normalizeRepoPath(params.fromPath);
    const dst = normalizeRepoPath(params.toPath);

    if (src === dst) {
      throw new GitHubApiError(
        'Destination path is identical to source path.',
        422,
        'validation',
        'No-op move'
      );
    }

    const dstSha = await this.getFileShaIfExists(params.owner, params.repo, dst, params.branch);
    if (dstSha && !params.allowOverwrite) {
      throw new GitHubApiError(
        `Destination "${dst}" already exists. Rename aborted to prevent overwriting.`,
        409,
        'conflict',
        'Destination collision'
      );
    }

    // Fetch raw file JSON to handle binary files cleanly too
    const encodedSrc = encodePathSegments(src);
    const srcData = await this.request<{ sha: string; content?: string; encoding?: string }>(
      `/repos/${encodeURIComponent(params.owner)}/${encodeURIComponent(params.repo)}/contents/${encodedSrc}?ref=${encodeURIComponent(params.branch)}`
    );

    if (!srcData.content) {
      throw new GitHubApiError(
        `Could not read file content for "${src}" (file may exceed Contents API 1MB inline limit).`,
        422,
        'validation',
        'Missing content field on source'
      );
    }

    const cleanBase64 = srcData.content.replace(/\s+/g, '');

    await this.putFileContent({
      owner: params.owner,
      repo: params.repo,
      path: dst,
      contentBase64: cleanBase64,
      message: `Move ${src} -> ${dst}`,
      branch: params.branch,
      sha: dstSha ?? undefined,
      allowOverwrite: params.allowOverwrite,
    });

    try {
      await this.deleteFile({
        owner: params.owner,
        repo: params.repo,
        path: src,
        sha: srcData.sha,
        message: `Remove original after moving to ${dst}`,
        branch: params.branch,
      });
      return { ok: true };
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      return {
        ok: false,
        partialWarning: `Copied to "${dst}", but failed to remove original "${src}": ${msg}`,
      };
    }
  }

  /**
   * Bulk uploads multiple files sequentially with explicit collision handling and per-file result reporting.
   */
  async bulkUploadFiles(params: {
    owner: string;
    repo: string;
    branch: string;
    files: BulkUploadEntry[];
    allowOverwrite: boolean;
    onProgress?: (completed: number, total: number, currentPath: string) => void;
    resolveLiveUrl?: (path: string) => string;
  }): Promise<BulkUploadResultItem[]> {
    const results: BulkUploadResultItem[] = [];
    const cleanedFolders = new Set<string>();

    for (let i = 0; i < params.files.length; i++) {
      const item = params.files[i];
      const normPath = normalizeRepoPath(item.path);
      params.onProgress?.(i, params.files.length, normPath);

      try {
        const existingSha = await this.getFileShaIfExists(
          params.owner,
          params.repo,
          normPath,
          params.branch
        );
        if (existingSha && !params.allowOverwrite) {
          results.push({
            path: normPath,
            status: 'skipped_collision',
            message: 'Skipped: file already exists at destination.',
          });
          continue;
        }

        const folder = normPath.includes('/') ? normPath.split('/').slice(0, -1).join('/') : '';
        if (folder && !cleanedFolders.has(folder)) {
          cleanedFolders.add(folder);
          await this.deleteGitkeepIfExists(params.owner, params.repo, folder, params.branch);
        }

        await this.putFileContent({
          owner: params.owner,
          repo: params.repo,
          path: normPath,
          contentBase64: item.contentBase64,
          message: existingSha ? `Update ${normPath}` : `Upload ${normPath}`,
          branch: params.branch,
          sha: existingSha ?? undefined,
          allowOverwrite: params.allowOverwrite,
        });

        results.push({
          path: normPath,
          status: existingSha ? 'updated' : 'uploaded',
          message: existingSha ? 'Updated existing file.' : 'Uploaded new file.',
          url: params.resolveLiveUrl?.(normPath),
        });
      } catch (err) {
        results.push({
          path: normPath,
          status: 'failed',
          message: err instanceof Error ? err.message : 'Upload failed.',
        });
      }
    }

    params.onProgress?.(params.files.length, params.files.length, '');
    return results;
  }

  async getPagesInfo(owner: string, repo: string): Promise<GitHubPagesInfo | null> {
    try {
      return await this.request<GitHubPagesInfo>(
        `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/pages`
      );
    } catch (err) {
      if (err instanceof GitHubApiError && err.code === 'not_found') {
        return null;
      }
      throw err;
    }
  }

  async setPagesCustomDomain(
    owner: string,
    repo: string,
    cname: string | null,
    httpsEnforced?: boolean
  ): Promise<void> {
    await this.request<void>(
      `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/pages`,
      {
        method: 'PUT',
        body: JSON.stringify({
          cname: cname || '',
          ...(typeof httpsEnforced === 'boolean' ? { https_enforced: httpsEnforced } : {}),
        }),
      }
    );
  }

  async getWorkflowRuns(owner: string, repo: string, perPage = 15): Promise<WorkflowRun[]> {
    const data = await this.request<{ workflow_runs: WorkflowRun[] }>(
      `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/actions/runs?per_page=${perPage}`
    );
    return Array.isArray(data.workflow_runs) ? data.workflow_runs : [];
  }

  async listWorkflows(
    owner: string,
    repo: string
  ): Promise<Array<{ id: number; name: string; path: string; state: string }>> {
    const data = await this.request<{
      workflows: Array<{ id: number; name: string; path: string; state: string }>;
    }>(`/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/actions/workflows`);
    return Array.isArray(data.workflows) ? data.workflows : [];
  }

  async dispatchWorkflow(
    owner: string,
    repo: string,
    workflowIdOrFile: number | string,
    ref: string
  ): Promise<void> {
    await this.request<void>(
      `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/actions/workflows/${encodeURIComponent(String(workflowIdOrFile))}/dispatches`,
      {
        method: 'POST',
        body: JSON.stringify({ ref }),
      }
    );
  }

  async getCommits(
    owner: string,
    repo: string,
    branch: string,
    path?: string,
    perPage = 20
  ): Promise<CommitInfo[]> {
    const params = new URLSearchParams({
      sha: branch,
      per_page: String(perPage),
    });
    if (path) params.set('path', normalizeRepoPath(path));

    return this.request<CommitInfo[]>(
      `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/commits?${params.toString()}`
    );
  }

  async getCommitDetail(owner: string, repo: string, sha: string): Promise<CommitDetail> {
    return this.request<CommitDetail>(
      `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/commits/${encodeURIComponent(sha)}`
    );
  }

  /**
   * Safe forward restore: reads the files as they existed at `targetCommitSha` and creates
   * new forward commits on `branch` instead of force-pushing or resetting history.
   */
  async restoreFilesFromCommit(params: {
    owner: string;
    repo: string;
    branch: string;
    targetCommitSha: string;
    filePaths: string[];
  }): Promise<Array<{ path: string; ok: boolean; message: string }>> {
    const results: Array<{ path: string; ok: boolean; message: string }> = [];

    for (const rawPath of params.filePaths) {
      const path = normalizeRepoPath(rawPath);
      try {
        const oldFile = await this.request<{ content?: string; encoding?: string }>(
          `/repos/${encodeURIComponent(params.owner)}/${encodeURIComponent(params.repo)}/contents/${encodePathSegments(path)}?ref=${encodeURIComponent(params.targetCommitSha)}`
        );
        if (!oldFile.content) {
          results.push({
            path,
            ok: false,
            message: 'File content unavailable at target commit.',
          });
          continue;
        }
        const currentSha = await this.getFileShaIfExists(
          params.owner,
          params.repo,
          path,
          params.branch
        );
        await this.putFileContent({
          owner: params.owner,
          repo: params.repo,
          path,
          contentBase64: oldFile.content.replace(/\s+/g, ''),
          message: `Restore ${path} to ${params.targetCommitSha.slice(0, 7)}`,
          branch: params.branch,
          sha: currentSha ?? undefined,
          allowOverwrite: true,
        });
        results.push({
          path,
          ok: true,
          message: `Restored from ${params.targetCommitSha.slice(0, 7)}.`,
        });
      } catch (err) {
        results.push({
          path,
          ok: false,
          message: err instanceof Error ? err.message : 'Restore failed.',
        });
      }
    }

    return results;
  }
}
