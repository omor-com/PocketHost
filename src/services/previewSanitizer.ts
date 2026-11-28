export interface PreviewBuildOptions {
  content: string;
  fileName: string;
  allowScripts: boolean;
}

export interface SafePreviewOutput {
  srcDoc: string;
  sandboxAttribute: string;
  hasActiveContentWarning: boolean;
}

const ACTIVE_HTML_RE = /<script\b|\bon\w+\s*=|javascript:/i;
const ACTIVE_SVG_RE = /<script\b|\bon\w+\s*=|<foreignObject\b|javascript:/i;

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/**
 * Builds an isolated srcDoc for a sandboxed <iframe>.
 * Never grants `allow-same-origin` so untrusted repo HTML/SVG cannot read
 * PocketHost Studio's DOM, localStorage, or GitHub credentials.
 */
export function buildSafeSandboxedPreview(options: PreviewBuildOptions): SafePreviewOutput {
  const lower = options.fileName.toLowerCase();
  const isSvg = lower.endsWith('.svg');
  const isHtml = lower.endsWith('.html') || lower.endsWith('.htm');

  if (isSvg) {
    const hasActive = ACTIVE_SVG_RE.test(options.content);
    const cleanedSvg = options.content
      .replace(/<script[\s\S]*?>[\s\S]*?<\/script>/gi, '')
      .replace(/\son\w+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, '');

    const srcDoc = `<!doctype html><html><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; img-src data: blob:;"></head><body style="margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;background:#0f172a;">${cleanedSvg}</body></html>`;
    return {
      srcDoc,
      sandboxAttribute: '',
      hasActiveContentWarning: hasActive,
    };
  }

  if (isHtml) {
    const hasActive = ACTIVE_HTML_RE.test(options.content);
    // Strict sandbox: NEVER include allow-same-origin.
    const sandboxAttribute = options.allowScripts ? 'allow-scripts' : '';
    const cspMeta = options.allowScripts
      ? `<meta http-equiv="Content-Security-Policy" content="default-src 'self' https: data: blob: 'unsafe-inline' 'unsafe-eval';">`
      : `<meta http-equiv="Content-Security-Policy" content="script-src 'none'; object-src 'none';">`;

    const hasHead = /<head\b[^>]*>/i.test(options.content);
    const srcDoc = hasHead
      ? options.content.replace(/<head\b([^>]*)>/i, `<head$1>${cspMeta}`)
      : `<!doctype html><html><head><meta charset="utf-8">${cspMeta}</head><body>${options.content}</body></html>`;

    return {
      srcDoc,
      sandboxAttribute,
      hasActiveContentWarning: hasActive,
    };
  }

  // Plain text / CSS / JS / JSON safe code preview
  const srcDoc = `<!doctype html><html><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline';"></head><body style="margin:0;padding:16px;background:#0f172a;color:#e2e8f0;font-family:monospace;font-size:13px;white-space:pre-wrap;word-break:break-word;">${escapeHtml(options.content)}</body></html>`;
  return {
    srcDoc,
    sandboxAttribute: '',
    hasActiveContentWarning: false,
  };
}
