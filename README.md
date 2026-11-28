# PocketHost Studio

PocketHost Studio is a mobile-first, multi-repository GitHub website hosting console, file explorer, custom domain manager, and deployment workspace built to run both as a direct browser/PWA web application and as an installable Capacitor Android application.

Original Developer Attribution: **Muhammed Omor** (`https://github.com/halalcodes`, `muhammedomor.studio@gmail.com`). Preserved community Terms of Use are included in the in-app Help Center.

---

## Key Features

- **Dashboard & Multi-Repository Switcher**: Live repository metadata, active/default branches, latest commit, GitHub Pages status, custom domain state, API rate-limit quota, recent activity log, and 9 quick actions.
- **Advanced File Explorer & Code Editor**: Folder-to-file drilldown + nested breadcrumbs, search/sort/type filtering, `.gitkeep` folder creation, bulk uploads with collision policies and per-file result reporting, safe copy-then-delete rename/move, 5-second countdown delete safety modal, line-numbered code editor with Find & Replace, JSON syntax validation, and isolated sandboxed draft preview.
- **Image & Asset Hosting Studio**: Single and bulk uploads for PNG, JPEG, WebP, GIF, SVG, and ICO with thumbnails, duplicate warnings, and canonical URL resolution via the Universal URL Manager.
- **Custom Domain Manager**: Supports apex (`example.com`) and subdomain (`www.example.com`) hostnames, displays exact GitHub Pages `A`, `AAAA`, and `CNAME` DNS records, performs live DNS-over-HTTPS verification, reads GitHub Pages API certificate/enforcement state, and commits `CNAME` files.
- **Universal URL Manager & Safe URL Migration**: Central URL resolution distinguishing repository paths, GitHub Pages base paths (`/` for root sites vs `/<repo>/` for project sites), verified custom domains, raw GitHub URLs, and optional user-configured CDN prefixes. Includes Dry-Run URL migration preview and session rollback.
- **Deployment Center & Broken Link Checker**: Real GitHub Actions workflow runs, `workflow_dispatch` triggers, log links, and internal reference scanning across HTML, CSS, JS, and Markdown.
- **Commit History & Safe Forward Rollback**: Inspect commit diffs and restore files safely via new forward commits (never force-pushes or rewrites history).
- **Mandatory Network Gate & PWA**: Verifies device connectivity and an HTTPS health-check endpoint before exposing the main workspace; static-only service worker never caches GitHub tokens or authenticated API responses.
- **Bilingual UI & Dual Themes**: Full Bengali (`bn`) and English (`en`) localization, plus Dark (default), Light, and System themes.

---

## Architecture

- **Frontend / Core App**: React 19, TypeScript, Vite, Tailwind CSS v4, Lucide icons, and locally bundled `@fontsource/plus-jakarta-sans` & `@fontsource/jetbrains-mono` (zero runtime CDN dependencies).
- **Android Shell**: Capacitor 8 (`com.pockethost.studio`) wrapping the same `dist/` web bundle under `android/`.
- **Centralized Services (`src/services/`)**:
  - `githubApi.ts`: GitHub REST API v3 client with SHA tracking, rate-limit monitoring, bounded GET retries, and token redaction.
  - `urlManager.ts`: Universal URL resolver and selective dry-run URL migration engine.
  - `domainManager.ts`: Hostname validation, DNS instructions, Cloudflare DoH lookup, and evidence-based status derivation.
  - `networkGate.ts`: Web + Capacitor Network plugin + finite-timeout HTTPS health-check verifier.
  - `storageMigration.ts`: Seamless migration of legacy `pockethost_*` localStorage keys to v2 state and Capacitor Preferences sync.
  - `previewSanitizer.ts`: Sandboxed `<iframe>` preview generator without `allow-same-origin`.
  - `backupService.ts`: Secret-free JSON export/import with schema validation and diff preview.
  - `linkChecker.ts`: Internal relative/base-path link analyzer.

---

## Requirements

### Web Development & Build
- Node.js `>= 20` (CI uses Node `22`)
- npm `>= 10`

### Android Native Build
- JDK `21` (Temurin or OpenJDK)
- Android SDK (compileSdk/targetSdk configured by Capacitor Android variables in `android/variables.gradle`)
- Gradle wrapper (`android/gradlew`)

---

## Local Development & Commands

```bash
# Install dependencies (uses bun.lock or npm fallback)
bun install --frozen-lockfile
# Or with npm:
# npm install --legacy-peer-deps

# Start local dev server on port 3000
npm run dev

# Type check
npm run lint

# Run automated unit tests (Vitest)
npm test

# Build production website into dist/
npm run build

# Build and sync web assets into Capacitor Android project
npm run cap:sync
```

---

## GitHub Connection & Permissions

PocketHost Studio operates in personal-use mode with your GitHub Personal Access Token stored locally on your device (and synced to `@capacitor/preferences` on Android).

Recommended token permissions:
- **Classic PAT**: `repo` (required for private/public Contents & Pages) and `workflow` (if dispatching GitHub Actions workflows).
- **Fine-grained PAT**: Repository access to your hosting repositories with **Contents (Read & Write)**, **Pages (Read & Write)**, **Actions (Read & Write)**, and **Metadata (Read)**.

---

## GitHub Pages & Custom Domain Setup

1. In your GitHub repository, open **Settings → Pages**.
2. Under **Build and deployment → Source**, choose **GitHub Actions** (required so `.github/workflows/website.yml` publishes the built `dist/` app rather than raw source files from `main`).
3. For a **subdomain** (e.g., `www.example.com`), configure a `CNAME` DNS record at your registrar pointing to `<your-username>.github.io`.
4. For an **apex domain** (e.g., `example.com`), configure GitHub Pages `A` records (`185.199.108.153`, `185.199.109.153`, `185.199.110.153`, `185.199.111.153`) and optional `AAAA` records (`2606:50c0:8000::153` – `8003::153`).
5. In PocketHost Studio's **Domains** tab, save the domain, click **Verify DNS (DoH)**, click **Apply to GitHub Pages**, and optionally commit a `CNAME` file.
6. Wait for GitHub to provision the Let's Encrypt TLS certificate and enforce HTTPS. Only then will the status transition to `active`.

---

## GitHub Actions Automation

### 1. Website Deployment (`.github/workflows/website.yml`)
- Installs dependencies via `bun.lock` (`bun install --frozen-lockfile`, with `npm` fallback), then runs `npm run lint`, `npm test`, and `npm run build` on pushes to `main` or manual dispatch.
- Uses `actions/configure-pages@v5` to detect custom domain / project subpath (`VITE_BASE_PATH`), and generates `dist/404.html` for SPA fallback.
- Preserves an existing root `CNAME` file if present and deploys `dist/` using least-privilege permissions (`contents: read`, `pages: write`, `id-token: write`).

### 2. Android APK & AAB Builds (`.github/workflows/android.yml`)
- Runs type checking, automated tests, `npm run build`, and `npx cap sync android`.
- Always builds an unsigned **Debug APK** (`./gradlew assembleDebug`) for testing and uploads `pockethost-studio-debug-apk`.
- When signing secrets are configured in **GitHub Repository Settings → Secrets and variables → Actions**, it also builds and uploads:
  - `pockethost-studio-release-apk` (`assembleRelease`)
  - `pockethost-studio-release-aab` (`bundleRelease` for Google Play)

Required GitHub Actions secrets for signed release builds:
- `ANDROID_KEYSTORE_BASE64`: Base64-encoded `.jks` keystore (`base64 -w 0 release.jks`)
- `ANDROID_KEYSTORE_PASSWORD`
- `ANDROID_KEY_ALIAS`
- `ANDROID_KEY_PASSWORD`

Never commit `.jks` keystores or passwords into the repository (`.gitignore` excludes `*.jks` and `*.keystore`).

### Downloading Website, APK, and AAB Artifacts
1. Open your repository on GitHub and click the **Actions** tab.
2. Select the latest completed **Deploy Website to GitHub Pages** or **Build Android APK and AAB** run.
3. Scroll to the **Artifacts** section at the bottom of the workflow summary to download `pockethost-studio-debug-apk` (and `pockethost-studio-release-apk` / `pockethost-studio-release-aab` when signing secrets are configured), or attach release builds to GitHub Releases on `v*` tags.

---

## Network Gate & Security Architecture

- **Network Gate**: At startup (and on resume/network changes), PocketHost Studio checks device network availability (`navigator.onLine` / `@capacitor/network`) and issues a finite-timeout HTTPS GET request to the configured health-check endpoint (`https://api.github.com/zen` by default). The main interface remains locked until connectivity succeeds.
- **Secret Hygiene**: Tokens are never hardcoded, logged, or included in settings exports (`buildSanitizedSettingsExport`). Error diagnostics pass through `redactSecrets`.
- **Android WebView Hardening**: `MainActivity.java` disables `allowFileAccess`, `allowFileAccessFromFileURLs`, `allowUniversalAccessFromFileURLs`, and mixed HTTP content (`MIXED_CONTENT_NEVER_ALLOW`), while `AndroidManifest.xml` sets `allowBackup="false"` and `usesCleartextTraffic="false"`.
- **Safe HTML/SVG Previews**: Previews render inside `<iframe sandbox="..."/>` without `allow-same-origin` so untrusted repository markup cannot read application state or tokens.

---

## Troubleshooting & Known Limitations

- **Browser LocalStorage vs Native**: In web browsers, `localStorage` is accessible to same-origin scripts; avoid entering sensitive tokens on untrusted shared devices and use **Clear Token (Sign Out)** when done.
- **No Atomic Multi-File Commits**: GitHub's `/contents` API updates one file per commit; bulk uploads and folder moves report per-file results honestly if a partial failure occurs.
- **Local Android Build in Cloud Sandboxes**: Environments without JDK 21 / Android SDK installed cannot execute `./gradlew` locally; run Android builds in GitHub Actions (`.github/workflows/android.yml`) or Android Studio locally.
