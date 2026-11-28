import type { BrokenLinkFinding, RepoConfig, RepoTreeItem } from '../types';
import { getPagesBasePath, isExternalOrSpecialUrl, normalizeRepoPath } from './urlManager';
import type { FileTextEntry } from './urlManager';

function resolveRelativePath(fromFilePath: string, rawRef: string, basePath: string): string | null {
  const cleanRef = rawRef.split('#')[0].split('?')[0].trim();
  if (!cleanRef) return null;

  if (cleanRef.startsWith('/')) {
    let stripped = cleanRef;
    if (basePath !== '/' && stripped.startsWith(basePath)) {
      stripped = stripped.slice(basePath.length);
    }
    return normalizeRepoPath(stripped);
  }

  const fromParts = normalizeRepoPath(fromFilePath).split('/');
  fromParts.pop(); // remove filename

  for (const part of cleanRef.split('/')) {
    if (!part || part === '.') continue;
    if (part === '..') {
      if (fromParts.length === 0) return null; // escapes repo root
      fromParts.pop();
    } else {
      fromParts.push(part);
    }
  }
  return fromParts.join('/');
}

/**
 * Scans HTML, CSS, JS, and Markdown files for internal broken links, unsafe schemes,
 * malformed references, and separates unverified external URLs cleanly.
 */
export function scanBrokenLinks(
  repo: RepoConfig,
  files: FileTextEntry[],
  treeItems: RepoTreeItem[]
): BrokenLinkFinding[] {
  const findings: BrokenLinkFinding[] = [];
  const basePath = getPagesBasePath(repo);
  const existingPaths = new Set(
    treeItems.filter((i) => i.type === 'blob').map((i) => normalizeRepoPath(i.path))
  );

  const patterns: Array<{ regex: RegExp; source: string }> = [
    { regex: /\b(?:href|src|poster)=["']([^"']+)["']/gi, source: 'HTML attribute' },
    { regex: /url\(\s*["']?([^"')\s]+)["']?\s*\)/gi, source: 'CSS url()' },
    { regex: /!?\[[^\]]*\]\(\s*([^)\s]+)\s*\)/g, source: 'Markdown link' },
    { regex: /(?:import\s+[^'"]*from\s+|fetch\()\s*["'](\.\.?\/[^"']+)["']/g, source: 'JS asset' },
  ];

  for (const file of files) {
    if (!/\.(html?|css|js|mjs|md|markdown)$/i.test(file.path)) continue;
    const lines = file.content.split(/\r?\n/);

    lines.forEach((lineText, idx) => {
      const lineNum = idx + 1;
      for (const { regex } of patterns) {
        regex.lastIndex = 0;
        let match: RegExpExecArray | null;
        while ((match = regex.exec(lineText)) !== null) {
          const ref = match[1].trim();
          if (!ref || ref.startsWith('#')) continue;

          if (/^javascript:/i.test(ref)) {
            findings.push({
              filePath: file.path,
              line: lineNum,
              reference: ref,
              resolvedPath: null,
              category: 'unsafe_scheme',
              message: 'Potentially unsafe javascript: URI detected.',
            });
            continue;
          }

          if (isExternalOrSpecialUrl(ref)) {
            // Check if it points to the repo's own GitHub Pages site
            const pagesPrefix = `https://${repo.owner.toLowerCase()}.github.io`;
            if (ref.toLowerCase().startsWith(pagesPrefix)) {
              try {
                const parsed = new URL(ref);
                const resolved = resolveRelativePath(file.path, parsed.pathname, basePath);
                if (resolved && !existingPaths.has(resolved) && !existingPaths.has(`${resolved}/index.html`)) {
                  findings.push({
                    filePath: file.path,
                    line: lineNum,
                    reference: ref,
                    resolvedPath: resolved,
                    category: 'unresolved_internal',
                    message: `Pages URL points to "${resolved}", which was not found in branch "${repo.branch}".`,
                  });
                }
              } catch {
                findings.push({
                  filePath: file.path,
                  line: lineNum,
                  reference: ref,
                  resolvedPath: null,
                  category: 'malformed',
                  message: 'Malformed URL syntax.',
                });
              }
            } else if (/^https?:\/\//i.test(ref)) {
              try {
                new URL(ref);
                findings.push({
                  filePath: file.path,
                  line: lineNum,
                  reference: ref,
                  resolvedPath: null,
                  category: 'external_unverified',
                  message: 'External link (not fetched automatically; preserved as external).',
                });
              } catch {
                findings.push({
                  filePath: file.path,
                  line: lineNum,
                  reference: ref,
                  resolvedPath: null,
                  category: 'malformed',
                  message: 'Malformed external URL.',
                });
              }
            }
            continue;
          }

          const resolved = resolveRelativePath(file.path, ref, basePath);
          if (resolved === null) {
            findings.push({
              filePath: file.path,
              line: lineNum,
              reference: ref,
              resolvedPath: null,
              category: 'malformed',
              message: 'Relative path traverses above repository root.',
            });
            continue;
          }

          if (
            resolved &&
            !existingPaths.has(resolved) &&
            !existingPaths.has(`${resolved}/index.html`)
          ) {
            findings.push({
              filePath: file.path,
              line: lineNum,
              reference: ref,
              resolvedPath: resolved,
              category: 'unresolved_internal',
              message: `Referenced file "${resolved}" does not exist in "${repo.branch}".`,
            });
          }
        }
      }
    });
  }

  return findings;
}
