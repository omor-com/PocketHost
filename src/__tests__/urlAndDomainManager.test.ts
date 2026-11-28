import { describe, expect, it } from 'vitest';
import type { RepoConfig } from '../types';
import {
  applyApprovedUrlRewrites,
  buildUrlMigrationDryRun,
  resolveRepoUrl,
} from '../services/urlManager';
import {
  deriveDomainStatus,
  getDnsInstructions,
  validateCustomDomain,
} from '../services/domainManager';

const projectRepo: RepoConfig = {
  id: 'halalcodes/pockethost',
  owner: 'halalcodes',
  name: 'pockethost',
  branch: 'main',
  addedAt: '2026-01-01T00:00:00Z',
};

const rootSiteRepo: RepoConfig = {
  id: 'halalcodes/halalcodes.github.io',
  owner: 'halalcodes',
  name: 'halalcodes.github.io',
  branch: 'main',
  addedAt: '2026-01-01T00:00:00Z',
};

describe('Universal URL Manager', () => {
  it('generates project Pages URLs with repo base path and encoded segments', () => {
    const res = resolveRepoUrl(projectRepo, '/picture/my photo.png?v=2#hero');
    expect(res.pagesBasePath).toBe('/pockethost/');
    expect(res.pagesUrl).toBe(
      'https://halalcodes.github.io/pockethost/picture/my%20photo.png?v=2#hero'
    );
    expect(res.preferredWebsiteUrl).toBe(res.pagesUrl);
    expect(res.rawGitHubUrl).toBe(
      'https://raw.githubusercontent.com/halalcodes/pockethost/main/picture/my%20photo.png?v=2#hero'
    );
  });

  it('generates root site URLs without double repo prefix', () => {
    const res = resolveRepoUrl(rootSiteRepo, 'blog/post.html');
    expect(res.pagesBasePath).toBe('/');
    expect(res.pagesUrl).toBe('https://halalcodes.github.io/blog/post.html');
  });

  it('uses custom domain only when verified/routed and preserves Pages URL fallback', () => {
    const pendingRepo: RepoConfig = {
      ...projectRepo,
      domain: {
        hostname: 'www.example.com',
        verified: false,
        status: 'pending',
      },
    };
    const pendingRes = resolveRepoUrl(pendingRepo, 'index.html');
    expect(pendingRes.customDomainUrl).toBeNull();
    expect(pendingRes.preferredWebsiteUrl).toBe(
      'https://halalcodes.github.io/pockethost/index.html'
    );

    const activeRepo: RepoConfig = {
      ...projectRepo,
      domain: {
        hostname: 'www.example.com',
        verified: true,
        httpsEnforced: true,
        status: 'active',
      },
    };
    const activeRes = resolveRepoUrl(activeRepo, 'index.html');
    expect(activeRes.customDomainUrl).toBe('https://www.example.com/index.html');
    expect(activeRes.preferredWebsiteUrl).toBe('https://www.example.com/index.html');
    expect(activeRes.pagesUrl).toBe('https://halalcodes.github.io/pockethost/index.html');
  });

  it('selectively rewrites matching internal URLs while preserving external and GitHub raw/API URLs', () => {
    const files = [
      {
        path: 'index.html',
        content: [
          '<a href="https://halalcodes.github.io/pockethost/about.html?ref=nav#top">About</a>',
          '<img src="https://raw.githubusercontent.com/halalcodes/pockethost/main/picture/logo.png">',
          '<a href="https://github.com/halalcodes">GitHub</a>',
          '<a href="https://example.org/docs">External</a>',
          '<a href="https://halalcodes.github.io/pockethost2/other.html">Other Repo</a>',
        ].join('\n'),
      },
    ];

    const plan = buildUrlMigrationDryRun(
      projectRepo,
      files,
      'https://halalcodes.github.io/pockethost',
      'https://www.mysite.com'
    );

    expect(plan.candidates).toHaveLength(1);
    expect(plan.candidates[0].before).toBe(
      'https://halalcodes.github.io/pockethost/about.html?ref=nav#top'
    );
    expect(plan.candidates[0].after).toBe('https://www.mysite.com/about.html?ref=nav#top');

    const applied = applyApprovedUrlRewrites(files, plan);
    expect(applied).toHaveLength(1);
    expect(applied[0].nextContent).toContain('https://raw.githubusercontent.com/halalcodes/pockethost/main/picture/logo.png');
    expect(applied[0].nextContent).toContain('https://example.org/docs');
    expect(applied[0].nextContent).toContain('https://halalcodes.github.io/pockethost2/other.html');
  });
});

describe('Custom Domain Validation & Status Derivation', () => {
  it('validates apex and subdomain hostnames and rejects localhost/IPs/paths', () => {
    expect(validateCustomDomain('https://WWW.Example.COM/').normalized).toBe('www.example.com');
    expect(validateCustomDomain('www.example.com').isApex).toBe(false);
    expect(validateCustomDomain('example.com').isApex).toBe(true);
    expect(validateCustomDomain('localhost').valid).toBe(false);
    expect(validateCustomDomain('192.168.1.1').valid).toBe(false);
  });

  it('returns documented GitHub Pages DNS records for apex vs subdomain', () => {
    const subDns = getDnsInstructions('www.example.com', 'halalcodes');
    expect(subDns).toHaveLength(1);
    expect(subDns[0].type).toBe('CNAME');
    expect(subDns[0].values[0]).toBe('halalcodes.github.io');

    const apexDns = getDnsInstructions('example.com', 'halalcodes');
    expect(apexDns.map((d) => d.type)).toEqual(['A', 'AAAA']);
  });

  it('never marks a domain active unless DNS and HTTPS evidence confirm it', () => {
    expect(deriveDomainStatus('www.example.com', null, null)).toBe('pending');
    expect(
      deriveDomainStatus('www.example.com', { matchesGitHubPages: true }, { cname: 'www.example.com', https_enforced: false })
    ).toBe('https_pending');
    expect(
      deriveDomainStatus(
        'www.example.com',
        { matchesGitHubPages: true },
        { cname: 'www.example.com', https_enforced: true, https_certificate: { state: 'approved' } }
      )
    ).toBe('active');
  });
});
