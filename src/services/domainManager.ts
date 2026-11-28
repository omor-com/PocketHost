import type { DomainConfig, DomainStatus, GitHubPagesInfo } from '../types';

export interface DomainValidationResult {
  valid: boolean;
  normalized: string;
  isApex: boolean;
  error?: string;
}

// GitHub Pages documented IPv4 & IPv6 addresses for apex domains
export const GITHUB_PAGES_A_RECORDS = [
  '185.199.108.153',
  '185.199.109.153',
  '185.199.110.153',
  '185.199.111.153',
] as const;

export const GITHUB_PAGES_AAAA_RECORDS = [
  '2606:50c0:8000::153',
  '2606:50c0:8001::153',
  '2606:50c0:8002::153',
  '2606:50c0:8003::153',
] as const;

export function validateCustomDomain(input: string): DomainValidationResult {
  let clean = input.trim().toLowerCase();
  clean = clean.replace(/^https?:\/\//i, '').replace(/\/.*$/, '').replace(/\.$/, '');

  if (!clean) {
    return { valid: false, normalized: '', isApex: false, error: 'Domain name cannot be empty.' };
  }

  if (clean === 'localhost' || /^\d{1,3}(\.\d{1,3}){3}$/.test(clean) || clean.includes(':')) {
    return {
      valid: false,
      normalized: clean,
      isApex: false,
      error: 'Enter a valid public hostname (not localhost or an IP address).',
    };
  }

  if (clean.length > 253) {
    return { valid: false, normalized: clean, isApex: false, error: 'Domain exceeds 253 characters.' };
  }

  const labels = clean.split('.');
  if (labels.length < 2) {
    return {
      valid: false,
      normalized: clean,
      isApex: false,
      error: 'Domain must include a top-level domain (e.g. example.com).',
    };
  }

  const labelRegex = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/;
  for (const label of labels) {
    if (!labelRegex.test(label)) {
      return {
        valid: false,
        normalized: clean,
        isApex: false,
        error: `Invalid hostname label "${label}". Use letters, numbers, and hyphens only.`,
      };
    }
  }

  const tld = labels[labels.length - 1];
  if (/^\d+$/.test(tld) || tld.length < 2) {
    return { valid: false, normalized: clean, isApex: false, error: 'Invalid top-level domain.' };
  }

  // Heuristic: 2 labels like example.com is apex; 3+ labels like www.example.com is subdomain
  // (Handles common two-part ccTLDs like co.uk / com.bd cautiously as informational)
  const twoPartSuffixes = ['co.uk', 'org.uk', 'com.au', 'com.bd', 'co.in', 'co.jp'];
  const lastTwo = `${labels[labels.length - 2]}.${tld}`;
  const isApex = twoPartSuffixes.includes(lastTwo) ? labels.length === 3 : labels.length === 2;

  return { valid: true, normalized: clean, isApex };
}

export interface DnsInstruction {
  type: 'CNAME' | 'A' | 'AAAA';
  host: string;
  values: readonly string[];
  purpose: string;
}

export function getDnsInstructions(hostname: string, githubOwner: string): DnsInstruction[] {
  const validation = validateCustomDomain(hostname);
  if (!validation.valid) return [];

  const targetCname = `${githubOwner.trim().toLowerCase()}.github.io`;
  if (validation.isApex) {
    return [
      {
        type: 'A',
        host: '@',
        values: GITHUB_PAGES_A_RECORDS,
        purpose: 'Required IPv4 records for apex domain pointing to GitHub Pages.',
      },
      {
        type: 'AAAA',
        host: '@',
        values: GITHUB_PAGES_AAAA_RECORDS,
        purpose: 'Optional (recommended) IPv6 records for apex domain.',
      },
    ];
  }

  const hostLabel = validation.normalized.split('.')[0];
  return [
    {
      type: 'CNAME',
      host: hostLabel,
      values: [targetCname],
      purpose: `Points subdomain ${validation.normalized} to your GitHub Pages host.`,
    },
  ];
}

export interface DnsLookupResult {
  checkedAt: string;
  recordsFound: string[];
  matchesGitHubPages: boolean;
  error?: string;
}

/**
 * Performs a real DNS-over-HTTPS query via Cloudflare DoH to verify live DNS records.
 */
export async function verifyDomainDnsViaDoh(
  hostname: string,
  githubOwner: string
): Promise<DnsLookupResult> {
  const validation = validateCustomDomain(hostname);
  const checkedAt = new Date().toISOString();
  if (!validation.valid) {
    return {
      checkedAt,
      recordsFound: [],
      matchesGitHubPages: false,
      error: validation.error,
    };
  }

  const expectedCname = `${githubOwner.trim().toLowerCase()}.github.io`;
  const recordType = validation.isApex ? 'A' : 'CNAME';

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 7000);
    const res = await fetch(
      `https://cloudflare-dns.com/dns-query?name=${encodeURIComponent(validation.normalized)}&type=${recordType}`,
      {
        headers: { Accept: 'application/dns-json' },
        signal: controller.signal,
      }
    );
    clearTimeout(timer);

    if (!res.ok) {
      return {
        checkedAt,
        recordsFound: [],
        matchesGitHubPages: false,
        error: `DNS lookup returned HTTP ${res.status}`,
      };
    }

    const data = (await res.json()) as {
      Status?: number;
      Answer?: Array<{ type: number; data: string }>;
    };

    const answers = (data.Answer || []).map((a) => a.data.replace(/\.$/, '').toLowerCase());

    if (validation.isApex) {
      const hasGitHubA = answers.some((ip) =>
        (GITHUB_PAGES_A_RECORDS as readonly string[]).includes(ip)
      );
      return {
        checkedAt,
        recordsFound: answers,
        matchesGitHubPages: hasGitHubA,
        error: answers.length === 0 ? 'No A records found yet for this apex domain.' : undefined,
      };
    } else {
      const hasCname = answers.some((target) => target === expectedCname);
      return {
        checkedAt,
        recordsFound: answers,
        matchesGitHubPages: hasCname,
        error: answers.length === 0 ? `No CNAME record found pointing to ${expectedCname}.` : undefined,
      };
    }
  } catch (err) {
    return {
      checkedAt,
      recordsFound: [],
      matchesGitHubPages: false,
      error: err instanceof Error ? err.message : 'DNS verification request failed.',
    };
  }
}

/**
 * Derives an honest, evidence-based DomainStatus from DNS lookup results and GitHub Pages API data.
 * Never claims 'active' merely because a hostname was saved locally.
 */
export function deriveDomainStatus(
  hostname: string,
  dnsResult: { matchesGitHubPages: boolean; error?: string } | null,
  pagesInfo: GitHubPagesInfo | null
): DomainStatus {
  if (!hostname.trim()) return 'unconfigured';

  if (dnsResult?.error && !dnsResult.matchesGitHubPages && !pagesInfo?.cname) {
    return 'pending';
  }

  const pagesMatches =
    pagesInfo?.cname &&
    pagesInfo.cname.trim().toLowerCase() === hostname.trim().toLowerCase();

  if (pagesInfo?.protected_domain_state === 'unverified') {
    return 'verification_required';
  }

  if (pagesMatches) {
    const certState = pagesInfo?.https_certificate?.state;
    if (pagesInfo?.https_enforced && (certState === 'approved' || !certState)) {
      return 'active';
    }
    if (certState === 'errored' || pagesInfo?.status === 'errored') {
      return 'error';
    }
    if (dnsResult?.matchesGitHubPages) {
      return pagesInfo?.https_enforced ? 'active' : 'https_pending';
    }
    return 'configured';
  }

  if (dnsResult?.matchesGitHubPages) {
    return 'configured';
  }

  return 'pending';
}

export function mergeDomainState(
  existing: DomainConfig | undefined,
  hostname: string,
  dnsResult: DnsLookupResult | null,
  pagesInfo: GitHubPagesInfo | null
): DomainConfig {
  const status = deriveDomainStatus(hostname, dnsResult, pagesInfo);
  return {
    hostname,
    verified: Boolean(dnsResult?.matchesGitHubPages),
    dnsCheckedAt: dnsResult?.checkedAt ?? existing?.dnsCheckedAt,
    dnsRecordsFound: dnsResult?.recordsFound ?? existing?.dnsRecordsFound,
    dnsError: dnsResult?.error,
    httpsEnforced: pagesInfo?.https_enforced ?? existing?.httpsEnforced,
    pagesStatus: pagesInfo?.status ?? existing?.pagesStatus,
    certificateState: pagesInfo?.https_certificate?.state ?? existing?.certificateState,
    protectedDomainState: pagesInfo?.protected_domain_state ?? existing?.protectedDomainState,
    status,
  };
}
