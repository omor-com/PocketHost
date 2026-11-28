# PocketHost Studio — Source Audit & Feature Preservation Report

## Phase 1: Source Audit Summary

The original application (`public/assets/aistudio/index__3__e968819f.html`) was a single-file 1,118-line HTML/Tailwind-CDN/FontAwesome-CDN/Vanilla-JS application implementing a mobile-first Bengali UI for multi-repository GitHub static hosting.

### Key Defects & Security Issues Identified and Resolved

1. **Missing SHA on File Updates (`PUT /contents`)**: Original `deployHtmlCode` and `hostImageFile` omitted existing file SHAs, causing HTTP 409/422 errors when updating existing files. Fixed in `src/services/githubApi.ts` (`putFileContent` checks `getFileShaIfExists` and enforces collision policy).
2. **Hardcoded Branch & Silent Tree Failures**: Original `fetchRepoTree` only tried `main`/`master` and swallowed errors silently. Fixed with repository metadata fallback, branch switching, truncation detection, and explicit error propagation.
3. **Deprecated `unescape` & `document.execCommand`**: Replaced with `TextEncoder`/`TextDecoder` chunked base64 helpers and `navigator.clipboard` with safe fallback.
4. **Hardcoded Pages URLs**: Replaced `https://${username}.github.io/${activeRepo}/${path}` with centralized `src/services/urlManager.ts` supporting user/org root sites (`*.github.io`), project sites, custom base paths, verified custom domains, raw URLs, and optional CDN URLs.
5. **XSS via `innerHTML` Interpolation**: Replaced all raw DOM `innerHTML` template concatenation with React JSX text bindings and sandboxed iframe previews (`src/services/previewSanitizer.ts`).
6. **Runtime CDN Dependencies**: Bundled Tailwind CSS v4, Lucide icons, and `@fontsource` fonts locally into `dist/`.
7. **`window.alert()` Blocking**: Replaced native `alert()` calls with non-blocking toast notifications and accessible inline modals.

---

## Phase 2: Feature-Preservation Map

| Original Feature | Original Storage / Implementation | Upgraded Implementation | Status |
| :--- | :--- | :--- | :--- |
| Product Identity & Attribution | `PocketHost Studio`, Muhammed Omor (`halalcodes`) | `index.html`, `metadata.json`, `HelpView.tsx`, `README.md` | Preserved |
| LocalStorage Persistence | `pockethost_username`, `pockethost_token`, `pockethost_repos_list`, `pockethost_active_repo` | `storageMigration.ts` migrates legacy keys into v2 state and keeps legacy keys synced | Preserved & Migrated |
| Header Active Repo Switcher | `#quickRepoDropdown` in header | Header quick repo switcher dropdown in `App.tsx` | Preserved & Enhanced |
| HTML & File Deploy Tab | `#tab-deploy` (folder select, filename, file import, textarea, Deploy button, live URL card) | `FilesWorkspaceView.tsx` (`editor` sub-view with line numbers, Find/Replace, SHA updates, sandboxed preview) | Preserved & Upgraded |
| Image Hosting Tab | `#tab-image` (folder select, filename, mobile gallery picker, preview, upload, copy URL) | `AssetsStudioView.tsx` (single + bulk upload, gallery thumbnails, multi-URL inspector) | Preserved & Upgraded |
| Folder Manager & `.gitkeep` | `#tab-folders` + `deleteGitkeepIfExists` | `FilesWorkspaceView.tsx` (`folders` sub-view + automatic `.gitkeep` cleanup on upload + UI explanation) | Preserved & Enhanced |
| Two-View Explorer | `#tab-explorer` (folders view -> files detail view, newest first, KB size, View/Copy/Delete) | `FilesWorkspaceView.tsx` (`explorer` sub-view with nested breadcrumbs, search, sort, filters, rename/move, bulk delete) | Preserved & Upgraded |
| 5-Second Countdown Delete | `#deleteModalOverlay` with animated SVG ring & Cancel button | `DeleteCountdownModal.tsx` with repo/branch/path confirmation & Cancel button | Preserved |
| Multi-Repo Settings Manager | `#tab-settings` (Username, PAT, add/switch/remove repo with min-1 safeguard) | `SettingsView.tsx` + `RepositoriesView.tsx` | Preserved & Upgraded |
| Bengali Primary UI | Hardcoded Bengali strings | Bilingual `bn` (default) + `en` localization in `src/i18n/translations.ts` | Preserved & Expanded |

---

## File Manifest (Created & Modified)

### Modified Existing Files
- `metadata.json`: Set application name and description.
- `index.html`: Added synced metadata, viewport-fit, and PWA/iOS meta tags.
- `package.json`: Added `test` and `cap:sync` scripts and installed Capacitor, PWA, font, and Vitest dependencies.
- `tsconfig.json`: Added `vite-plugin-pwa/client` types.
- `vite.config.ts`: Configured `VitePWA`, static-only precaching, `NetworkOnly` GitHub API rules, and `VITE_BASE_PATH`.
- `.gitignore`: Added keystore and Android build output exclusions.
- `src/index.css`: Configured Tailwind v4 `@custom-variant dark` and local font families.
- `src/main.tsx`: Imported `@fontsource` fonts and registered PWA service worker.
- `src/App.tsx`: Built complete responsive application shell with Network Gate, dual theme, sidebar/bottom nav, and all 9 sections.

### Created Files
- `capacitor.config.ts`
- `public/icon.svg`, `public/pwa-192x192.png`, `public/pwa-512x512.png`, `public/pwa-maskable-512x512.png`, `public/apple-touch-icon.png`
- `src/types/index.ts`
- `src/i18n/translations.ts`
- `src/utils/externalLinks.ts`
- `src/hooks/usePWAInstall.ts`
- `src/services/storageMigration.ts`
- `src/services/networkGate.ts`
- `src/services/githubApi.ts`
- `src/services/urlManager.ts`
- `src/services/domainManager.ts`
- `src/services/linkChecker.ts`
- `src/services/previewSanitizer.ts`
- `src/services/backupService.ts`
- `src/components/NetworkGateOverlay.tsx`
- `src/components/DeleteCountdownModal.tsx`
- `src/components/GlobalSearchModal.tsx`
- `src/components/DashboardView.tsx`
- `src/components/RepositoriesView.tsx`
- `src/components/FilesWorkspaceView.tsx`
- `src/components/AssetsStudioView.tsx`
- `src/components/DomainUrlManagerView.tsx`
- `src/components/DeploymentsView.tsx`
- `src/components/HistoryView.tsx`
- `src/components/SettingsView.tsx`
- `src/components/HelpView.tsx`
- `src/__tests__/storageAndBackup.test.ts`
- `src/__tests__/urlAndDomainManager.test.ts`
- `src/__tests__/githubApiAndNetworkGate.test.ts`
- `.github/workflows/website.yml`
- `.github/workflows/android.yml`
- `android/` (Capacitor Android project with hardened `AndroidManifest.xml`, `MainActivity.java`, and env-based signing in `android/app/build.gradle`)
- `README.md`, `PRESERVATION_REPORT.md`
