export type AppLanguage = 'bn' | 'en';
export type ThemeMode = 'dark' | 'light' | 'system';

export type AppTab =
  | 'dashboard'
  | 'repositories'
  | 'files'
  | 'assets'
  | 'domains'
  | 'deployments'
  | 'history'
  | 'settings'
  | 'help';

export type PublishingMode = 'gh-pages-project' | 'gh-pages-root' | 'custom-domain';

export type DomainStatus =
  | 'unconfigured'
  | 'pending'
  | 'verification_required'
  | 'configured'
  | 'https_pending'
  | 'active'
  | 'error';

export interface DomainConfig {
  hostname: string;
  verified: boolean;
  dnsCheckedAt?: string;
  dnsRecordsFound?: string[];
  dnsError?: string;
  httpsEnforced?: boolean;
  pagesStatus?: string | null;
  certificateState?: string | null;
  protectedDomainState?: string | null;
  status: DomainStatus;
  notes?: string;
}

export interface RepoConfig {
  id: string;
  owner: string;
  name: string;
  branch: string;
  defaultBranch?: string;
  publishingBasePath?: string;
  cdnBaseUrl?: string;
  domain?: DomainConfig;
  addedAt: string;
  isPrivate?: boolean;
  lastPagesInfo?: GitHubPagesInfo | null;
}

export interface RepoTreeItem {
  path: string;
  mode: string;
  type: 'blob' | 'tree';
  sha: string;
  size?: number;
  url?: string;
}

export interface RepoTreeResult {
  branch: string;
  sha: string;
  truncated: boolean;
  tree: RepoTreeItem[];
}

export interface GitHubRepoMeta {
  id: number;
  name: string;
  full_name: string;
  private: boolean;
  default_branch: string;
  html_url: string;
  description: string | null;
  size: number;
  updated_at: string;
  has_pages: boolean;
  permissions?: {
    admin?: boolean;
    push?: boolean;
    pull?: boolean;
  };
}

export interface GitHubBranch {
  name: string;
  protected: boolean;
  commit: {
    sha: string;
  };
}

export interface GitHubPagesInfo {
  url?: string;
  status?: 'built' | 'building' | 'errored' | null;
  cname?: string | null;
  custom_404?: boolean;
  html_url?: string;
  https_enforced?: boolean;
  protected_domain_state?: string | null;
  https_certificate?: {
    state?: string;
    description?: string;
    domains?: string[];
    expires_at?: string;
  };
  source?: {
    branch: string;
    path: string;
  };
}

export interface WorkflowRun {
  id: number;
  name: string;
  head_branch: string;
  head_sha: string;
  status: 'queued' | 'in_progress' | 'completed' | string;
  conclusion: 'success' | 'failure' | 'cancelled' | 'skipped' | 'timed_out' | null | string;
  html_url: string;
  created_at: string;
  updated_at: string;
  run_number: number;
  event: string;
  display_title?: string;
  workflow_id?: number;
}

export interface CommitInfo {
  sha: string;
  html_url: string;
  commit: {
    message: string;
    author: {
      name: string;
      email?: string;
      date: string;
    };
  };
  author?: {
    login: string;
    avatar_url?: string;
  } | null;
}

export interface CommitFileChange {
  filename: string;
  status: 'added' | 'modified' | 'removed' | 'renamed' | string;
  additions: number;
  deletions: number;
  changes: number;
  previous_filename?: string;
}

export interface CommitDetail extends CommitInfo {
  files: CommitFileChange[];
}

export interface RateLimitInfo {
  limit: number;
  remaining: number;
  resetAt: number;
  resource: string;
}

export type NetworkGatePhase =
  | 'checking'
  | 'ready'
  | 'no_network'
  | 'no_internet'
  | 'server_unreachable'
  | 'auth_failed'
  | 'rate_limited'
  | 'permission_error';

export interface NetworkGateState {
  phase: NetworkGatePhase;
  isNative: boolean;
  connectionType: string;
  endpoint: string;
  lastCheckedAt: string | null;
  latencyMs: number | null;
  errorDetail: string | null;
  retryAttempt: number;
}

export interface ActivityLogEntry {
  id: string;
  timestamp: string;
  repoId: string;
  action:
    | 'deploy'
    | 'upload'
    | 'bulk_upload'
    | 'update'
    | 'delete'
    | 'rename'
    | 'move'
    | 'folder_create'
    | 'domain_update'
    | 'url_migration'
    | 'rollback'
    | 'workflow_dispatch'
    | 'settings';
  target: string;
  status: 'success' | 'partial' | 'error' | 'info';
  message: string;
}

export interface NotificationPrefs {
  inAppToasts: boolean;
  deployAlerts: boolean;
  connectivityAlerts: boolean;
}

export interface AppSettings {
  language: AppLanguage;
  theme: ThemeMode;
  healthCheckEndpoint: string;
  defaultFolder: string;
  defaultAssetsFolder: string;
  notifications: NotificationPrefs;
}

export interface PersistedStudioState {
  schemaVersion: 2;
  username: string;
  token: string;
  repos: RepoConfig[];
  activeRepoId: string;
  settings: AppSettings;
  activityLog: ActivityLogEntry[];
}

export interface SettingsBackupPayload {
  schemaVersion: 2;
  exportedAt: string;
  app: 'PocketHost Studio';
  username: string;
  repos: RepoConfig[];
  activeRepoId: string;
  settings: AppSettings;
}

export interface UrlResolutionResult {
  repoRelative: string;
  pagesBasePath: string;
  pagesUrl: string;
  customDomainUrl: string | null;
  preferredWebsiteUrl: string;
  rawGitHubUrl: string;
  githubBlobUrl: string;
  cdnUrl: string | null;
  isCustomDomainActive: boolean;
}

export interface UrlRewriteCandidate {
  id: string;
  filePath: string;
  line: number;
  before: string;
  after: string;
  contextLine: string;
  kind: 'html-attr' | 'css-url' | 'js-asset' | 'markdown-link';
  approved: boolean;
}

export interface UrlRewritePlan {
  fromOrigin: string;
  toOrigin: string;
  scannedFiles: number;
  skippedExternalCount: number;
  candidates: UrlRewriteCandidate[];
  warnings: string[];
}

export interface UrlMigrationRollbackSnapshot {
  id: string;
  createdAt: string;
  repoId: string;
  files: Array<{
    path: string;
    previousContent: string;
  }>;
}

export interface BrokenLinkFinding {
  filePath: string;
  line: number;
  reference: string;
  resolvedPath: string | null;
  category: 'unresolved_internal' | 'malformed' | 'unsafe_scheme' | 'external_unverified';
  message: string;
}

export interface BulkUploadResultItem {
  path: string;
  status: 'uploaded' | 'updated' | 'skipped_collision' | 'failed';
  message: string;
  url?: string;
}

export interface ToastNotification {
  id: string;
  type: 'success' | 'error' | 'warning' | 'info';
  title: string;
  message: string;
  timestamp: string;
}
