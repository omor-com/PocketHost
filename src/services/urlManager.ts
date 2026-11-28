import type { RepoConfig, UrlResolutionResult, UrlRewriteCandidate, UrlRewritePlan } from '../types';

const EXTERNAL_SCHEME_RE = /^(?:[a-z][a-z0-9+.-]*:|\/\/)/i;

export function normalizeRepoPath(path: string): string {
  return path
    .trim()
    .replace(/\\/g, '/')
    .replace(/^\/+/, '')
    .replace(/\/{2,}/g, '/');
}

export function encodePathSegments(path: string): string {
  const clean = normalizeRepoPath(path);
  if (!clean) return '';
  return clean
    .split('/')
    .map((seg) => encodeURIComponent(seg))
    .join('/');
}

/**
 * Determines whether the repository is a user/organization root GitHub Pages site
 * (e.g., halalcodes/halalcodes.github.io) vs a project site (e.g., halalcodes/pockethost).
 */
export function isUserOrOrgRootPagesRepo(owner: string, repoName: string): boolean {
  return repoName.trim().toLowerCase() === `${owner.trim().toLowerCase()}.github.io`;
}

/**
 * Computes the GitHub Pages base path for a repository.
 * Root sites use "/", project sites use "/<repo>/", unless overridden by an explicit publishingBasePath.
 */
export function getPagesBasePath(repo: RepoConfig): string {
  if (repo.publishingBasePath) {
    let custom = repo.publishingBasePath.trim();
    if (!custom.startsWith('/')) custom = `/${custom}`;
    if (!custom.endsWith('/')) custom = `${custom}/`;
    return custom.replace(/\/{2,}/g, '/');
  }
  if (isUserOrOrgRootPagesRepo(repo.owner, repo.name)) {
    return '/';
  }
  return `/${encodeURIComponent(repo.name)}/`;
}

export function isCustomDomainRouted(repo: RepoConfig): boolean {
  if (!repo.domain?.hostname) return false;
  if (repo.domain.status === 'active' || repo.domain.status === 'configured' || repo.domain.status === 'https_pending') {
    return true;
  }
  if (
    repo.lastPagesInfo?.cname &&
    repo.lastPagesInfo.cname.toLowerCase() === repo.domain.hostname.toLowerCase()
  ) {
    return true;
  }
  return false;
}

export function getPagesOriginUrl(repo: RepoConfig): string {
  const ownerSlug = encodeURIComponent(repo.owner.trim());
  const basePath = getPagesBasePath(repo);
  const root = `https://${ownerSlug}.github.io`;
  if (basePath === '/') return root;
  return `${root}${basePath.replace(/\/+$/, '')}`;
}

/**
 * Universal URL Manager: resolves all canonical URL representations for a file/path in a repository.
 * Every UI component must call this rather than assembling URLs manually.
 */
export function resolveRepoUrl(repo: RepoConfig, rawPath: string): UrlResolutionResult {
  // Preserve query string & fragment if attached
  const [pathAndQuery, fragment] = rawPath.split('#');
  const [purePath, query] = pathAndQuery.split('?');
  const suffix = `${query ? `?${query}` : ''}${fragment ? `#${fragment}` : ''}`;

  const cleanRel = normalizeRepoPath(purePath);
  const encodedRel = encodePathSegments(cleanRel);
  const basePath = getPagesBasePath(repo);
  const ownerSlug = encodeURIComponent(repo.owner.trim());
  const repoSlug = encodeURIComponent(repo.name.trim());
  const branchSlug = encodeURIComponent(repo.branch || 'main');

  const pagesPath = encodedRel ? `${basePath}${encodedRel}` : basePath;
  const pagesUrl = `https://${ownerSlug}.github.io${pagesPath}${suffix}`.replace(
    /([^:]\/)\/+/g,
    '$1'
  );

  const customActive = isCustomDomainRouted(repo);
  const customDomainUrl =
    repo.domain?.hostname && customActive
      ? `https://${repo.domain.hostname.trim()}/${encodedRel}${suffix}`.replace(/([^:]\/)\/+/g, '$1')
      : null;

  const preferredWebsiteUrl = customDomainUrl || pagesUrl;

  const rawGitHubUrl = encodedRel
    ? `https://raw.githubusercontent.com/${ownerSlug}/${repoSlug}/${branchSlug}/${encodedRel}${suffix}`
    : `https://raw.githubusercontent.com/${ownerSlug}/${repoSlug}/${branchSlug}`;

  const githubBlobUrl = encodedRel
    ? `https://github.com/${ownerSlug}/${repoSlug}/blob/${branchSlug}/${encodedRel}${suffix}`
    : `https://github.com/${ownerSlug}/${repoSlug}/tree/${branchSlug}`;

  let cdnUrl: string | null = null;
  if (repo.cdnBaseUrl && repo.cdnBaseUrl.trim()) {
    const cleanCdn = repo.cdnBaseUrl.trim().replace(/\/+$/, '');
    cdnUrl = encodedRel ? `${cleanCdn}/${encodedRel}${suffix}` : cleanCdn;
  }

  return {
    repoRelative: cleanRel,
    pagesBasePath: basePath,
    pagesUrl,
    customDomainUrl,
    preferredWebsiteUrl,
    rawGitHubUrl,
    githubBlobUrl,
    cdnUrl,
    isCustomDomainActive: customActive,
  };
}

export function isExternalOrSpecialUrl(href: string): boolean {
  const trimmed = href.trim();
  if (!trimmed || trimmed.startsWith('#')) return true;
  if (/^(mailto:|tel:|javascript:|data:|blob:)/i.test(trimmed)) return true;
  return EXTERNAL_SCHEME_RE.test(trimmed);
}

/**
 * Checks whether an absolute URL belongs to the repository's GitHub Pages origin or old custom domain
 * (and is NOT raw.githubusercontent.com, api.github.com, or an unrelated external domain).
 */
export function isProtectedGitHubInfrastructureUrl(urlStr: string): boolean {
  try {
    const u = new URL(urlStr);
    const host = u.hostname.toLowerCase();
    return (
      host === 'api.github.com' ||
      host === 'raw.githubusercontent.com' ||
      host === 'github.com' ||
      host === 'gist.github.com'
    );
  } catch {
    return false;
  }
}

export interface FileTextEntry {
  path: string;
  content: string;
}

/**
 * Generates a selective, inspectable Dry-Run URL Rewrite Plan when migrating from
 * a GitHub Pages URL (or previous custom domain) to a new verified custom domain.
 * Never touches external URLs, raw GitHub links, API endpoints, or non-matching references.
 */
export function buildUrlMigrationDryRun(
  repo: RepoConfig,
  files: FileTextEntry[],
  fromOriginInput: string,
  toOriginInput: string
): UrlRewritePlan {
  const warnings: string[] = [];
  const fromOrigin = fromOriginInput.trim().replace(/\/+$/, '');
  const toOrigin = toOriginInput.trim().replace(/\/+$/, '');

  if (!fromOrigin || !toOrigin) {
    return {
      fromOrigin,
      toOrigin,
      scannedFiles: 0,
      skippedExternalCount: 0,
      candidates: [],
      warnings: ['Both source origin and destination origin must be specified.'],
    };
  }

  if (fromOrigin.toLowerCase() === toOrigin.toLowerCase()) {
    return {
      fromOrigin,
      toOrigin,
      scannedFiles: 0,
      skippedExternalCount: 0,
      candidates: [],
      warnings: ['Source and target origins are identical. No rewrite needed.'],
    };
  }

  const eligibleExt = /\.(html?|css|js|mjs|md|markdown)$/i;
  const candidates: UrlRewriteCandidate[] = [];
  let scannedFiles = 0;
  let skippedExternalCount = 0;

  // Match HTML attributes, CSS url(...), Markdown links, and JS string literals containing http(s)://
  const urlPatterns: Array<{
    kind: UrlRewriteCandidate['kind'];
    regex: RegExp;
  }> = [
    { kind: 'html-attr', regex: /\b(?:href|src|action|poster)=["'](https?:\/\/[^"'\s>]+)["']/gi },
    { kind: 'css-url', regex: /url\(\s*["']?(https?:\/\/[^"'\s)]+)["']?\s*\)/gi },
    { kind: 'markdown-link', regex: /!?\[[^\]]*\]\(\s*(https?:\/\/[^)\s]+)\s*\)/gi },
    { kind: 'js-asset', regex: /["'`](https?:\/\/[^"'`\s]+)["'`]/g },
  ];

  for (const file of files) {
    if (!eligibleExt.test(file.path)) continue;
    scannedFiles++;

    const lines = file.content.split(/\r?\n/);
    lines.forEach((lineText, idx) => {
      const lineNumber = idx + 1;
      const seenOnLine = new Set<string>();

      for (const { kind, regex } of urlPatterns) {
        regex.lastIndex = 0;
        let match: RegExpExecArray | null;
        while ((match = regex.exec(lineText)) !== null) {
          const matchedUrl = match[1];
          if (!matchedUrl || seenOnLine.has(matchedUrl)) continue;
          seenOnLine.add(matchedUrl);

          if (isProtectedGitHubInfrastructureUrl(matchedUrl)) {
            skippedExternalCount++;
            continue;
          }

          if (matchedUrl.toLowerCase().startsWith(fromOrigin.toLowerCase())) {
            const remainder = matchedUrl.slice(fromOrigin.length);
            // Ensure boundary matches ("/" or "?" or "#" or end) so https://user.github.io/app2 doesn't match https://user.github.io/app
            if (remainder === '' || remainder.startsWith('/') || remainder.startsWith('?') || remainder.startsWith('#')) {
              const rewritten = `${toOrigin}${remainder}`;
              candidates.push({
                id: `${file.path}:${lineNumber}:${candidates.length}`,
                filePath: file.path,
                line: lineNumber,
                before: matchedUrl,
                after: rewritten,
                contextLine: lineText.trim().slice(0, 140),
                kind,
                approved: true,
              });
            } else {
              skippedExternalCount++;
            }
          } else {
            skippedExternalCount++;
          }
        }
      }
    });
  }

  if (candidates.length === 0) {
    warnings.push(
      `Scanned ${scannedFiles} eligible source files; no hardcoded references matching ${fromOrigin} were found. Relative paths remain portable automatically.`
    );
  }

  if (repo.domain && !isCustomDomainRouted(repo)) {
    warnings.push(
      'Custom domain is not yet verified on GitHub Pages. Verify DNS and Pages settings before committing domain-specific URLs.'
    );
  }

  return {
    fromOrigin,
    toOrigin,
    scannedFiles,
    skippedExternalCount,
    candidates,
    warnings,
  };
}

export function applyApprovedUrlRewrites(
  files: FileTextEntry[],
  plan: UrlRewritePlan
): Array<{ path: string; previousContent: string; nextContent: string; replacements: number }> {
  const approvedByFile = new Map<string, UrlRewriteCandidate[]>();
  for (const c of plan.candidates) {
    if (!c.approved) continue;
    const list = approvedByFile.get(c.filePath) || [];
    list.push(c);
    approvedByFile.set(c.filePath, list);
  }

  const results: Array<{
    path: string;
    previousContent: string;
    nextContent: string;
    replacements: number;
  }> = [];

  for (const [filePath, edits] of approvedByFile.entries()) {
    const fileObj = files.find((f) => f.path === filePath);
    if (!fileObj) continue;

    const lines = fileObj.content.split(/\r?\n/);
    let replacements = 0;

    for (const edit of edits) {
      const lineIdx = edit.line - 1;
      if (lineIdx >= 0 && lineIdx < lines.length && lines[lineIdx].includes(edit.before)) {
        lines[lineIdx] = lines[lineIdx].split(edit.before).join(edit.after);
        replacements++;
      }
    }

    const nextContent = lines.join('\n');
    if (replacements > 0 && nextContent !== fileObj.content) {
      results.push({
        path: filePath,
        previousContent: fileObj.content,
        nextContent,
        replacements,
      });
    }
  }

  return results;
}
