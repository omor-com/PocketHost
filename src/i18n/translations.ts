import type { AppLanguage } from '../types';

export interface TranslationBundle {
  appName: string;
  appSubtitle: string;
  nav: {
    dashboard: string;
    repositories: string;
    files: string;
    assets: string;
    domains: string;
    deployments: string;
    history: string;
    settings: string;
    help: string;
    more: string;
  };
  common: {
    loading: string;
    refresh: string;
    save: string;
    cancel: string;
    delete: string;
    confirm: string;
    copy: string;
    copied: string;
    open: string;
    close: string;
    back: string;
    search: string;
    retry: string;
    exit: string;
    active: string;
    offline: string;
    online: string;
    empty: string;
    noCredentialsTitle: string;
    noCredentialsDesc: string;
    goToSettings: string;
    switchRepo: string;
    addRepo: string;
  };
  networkGate: {
    checkingTitle: string;
    checkingDesc: string;
    offlineTitle: string;
    noNetworkDesc: string;
    noInternetDesc: string;
    serverUnreachableDesc: string;
    authFailedDesc: string;
    rateLimitedDesc: string;
    permissionErrorDesc: string;
    retryBtn: string;
    exitBtn: string;
    endpointLabel: string;
    statusLabel: string;
    onlineBannerLost: string;
    onlineBannerRestored: string;
  };
  dashboard: {
    title: string;
    activeRepository: string;
    branch: string;
    defaultBranch: string;
    latestCommit: string;
    pagesStatus: string;
    customDomain: string;
    rateLimit: string;
    quickActions: string;
    recentActivity: string;
    actions: {
      createFile: string;
      createFolder: string;
      uploadFiles: string;
      openExplorer: string;
      uploadImage: string;
      copyWebsiteUrl: string;
      manageDomain: string;
      inspectDeployments: string;
      openGitHub: string;
    };
  };
  files: {
    title: string;
    foldersView: string;
    allFiles: string;
    createFolderTitle: string;
    folderPlaceholder: string;
    createFolderBtn: string;
    gitkeepNote: string;
    newFileBtn: string;
    uploadFilesBtn: string;
    bulkUploadTitle: string;
    collisionPolicy: string;
    skipExisting: string;
    overwriteExisting: string;
    editorTitle: string;
    fileNameLabel: string;
    folderLabel: string;
    commitMessageLabel: string;
    saveChangesBtn: string;
    previewDraftBtn: string;
    findReplaceBtn: string;
    copyAllBtn: string;
    unsavedWarning: string;
    deleteCountdownTitle: string;
    deleteCountdownDesc: string;
    cancelDeleteBtn: string;
    renameMoveTitle: string;
    partialFailureWarning: string;
  };
  assets: {
    title: string;
    uploadTitle: string;
    galleryEmpty: string;
    selectImages: string;
    uploadBtn: string;
    urlTypesTitle: string;
    pagesUrl: string;
    customDomainUrl: string;
    rawUrl: string;
    repoPath: string;
    cdnUrl: string;
  };
  domains: {
    title: string;
    subtitle: string;
    domainInputLabel: string;
    domainPlaceholder: string;
    saveDomainBtn: string;
    removeDomainBtn: string;
    verifyDnsBtn: string;
    syncPagesBtn: string;
    createCnameBtn: string;
    dnsInstructionsTitle: string;
    urlMigrationTitle: string;
    runDryRunBtn: string;
    applyMigrationBtn: string;
    rollbackBtn: string;
  };
  deployments: {
    title: string;
    workflowsTitle: string;
    noWorkflows: string;
    triggerDispatch: string;
    openRunLogs: string;
    linkCheckerTitle: string;
    scanLinksBtn: string;
    pagesFallbackLabel: string;
  };
  history: {
    title: string;
    commitsTitle: string;
    appActivityTitle: string;
    restoreCommitBtn: string;
    restoreConfirmTitle: string;
    restoreSafetyNote: string;
  };
  settings: {
    title: string;
    credentialsTitle: string;
    usernameLabel: string;
    tokenLabel: string;
    tokenSecurityNote: string;
    clearTokenBtn: string;
    appearanceTitle: string;
    themeLabel: string;
    languageLabel: string;
    networkTitle: string;
    healthEndpointLabel: string;
    cdnBaseLabel: string;
    backupTitle: string;
    exportBtn: string;
    importBtn: string;
    backupSecurityNote: string;
  };
  help: {
    title: string;
    versionInfo: string;
    developerInfo: string;
    termsNote: string;
  };
}

export const TRANSLATIONS: Record<AppLanguage, TranslationBundle> = {
  bn: {
    appName: 'PocketHost Studio',
    appSubtitle: 'Multi-Repo GitHub Hosting Engine',
    nav: {
      dashboard: 'ড্যাশবোর্ড',
      repositories: 'রিপো',
      files: 'ফাইল',
      assets: 'অ্যাসেট',
      domains: 'ডোমেইন',
      deployments: 'ডিপ্লয়',
      history: 'হিস্টোরি',
      settings: 'সেটিংস',
      help: 'সহায়তা',
      more: 'আরও',
    },
    common: {
      loading: 'লোড হচ্ছে...',
      refresh: 'রিফ্রেশ',
      save: 'সেভ করুন',
      cancel: 'বাতিল',
      delete: 'ডিলিট',
      confirm: 'নিশ্চিত করুন',
      copy: 'কপি',
      copied: 'কপি হয়েছে',
      open: 'খুলুন',
      close: 'বন্ধ করুন',
      back: 'ফিরুন',
      search: 'সার্চ করুন...',
      retry: 'আবার চেষ্টা করুন',
      exit: 'প্রস্থান',
      active: 'সক্রিয়',
      offline: 'অফলাইন',
      online: 'অনলাইন',
      empty: 'কোনো তথ্য পাওয়া যায়নি',
      noCredentialsTitle: 'GitHub কানেকশন প্রয়োজন',
      noCredentialsDesc: 'রিপোজিটরি ডেটা দেখতে ও ফাইল হোস্ট করতে সেটিংস থেকে আপনার GitHub Username ও Personal Access Token দিন।',
      goToSettings: 'সেটিংসে যান',
      switchRepo: 'রিপো স্যুইচ করুন',
      addRepo: 'নতুন রিপো যোগ করুন',
    },
    networkGate: {
      checkingTitle: 'কানেক্টিভিটি যাচাই করা হচ্ছে',
      checkingDesc: 'PocketHost Studio চালু করার আগে নিরাপদ HTTPS নেটওয়ার্ক সংযোগ পরীক্ষা করা হচ্ছে।',
      offlineTitle: 'নেটওয়ার্ক সংযোগ পাওয়া যায়নি',
      noNetworkDesc: 'ডিভাইসে কোনো সক্রিয় Wi-Fi বা মোবাইল ডেটা নেটওয়ার্ক নেই।',
      noInternetDesc: 'নেটওয়ার্কের সাথে যুক্ত আছে, কিন্তু ইন্টারনেট বা HTTPS রুট পৌঁছানো যাচ্ছে না।',
      serverUnreachableDesc: 'ইন্টারনেট সচল থাকলেও হেলথ-চেক সার্ভার সাড়া দিচ্ছে না।',
      authFailedDesc: 'GitHub টোকেনটি সঠিক নয় বা মেয়াদোত্তীর্ণ হয়েছে (HTTP 401)।',
      rateLimitedDesc: 'GitHub API রেট লিমিট পূর্ণ হয়েছে। কিছুক্ষণ পর আবার চেষ্টা করুন।',
      permissionErrorDesc: 'এই অপারেশনের জন্য টোকেনের প্রয়োজনীয় GitHub পারমিশন নেই (HTTP 403)।',
      retryBtn: 'পুনরায় যাচাই করুন (Retry)',
      exitBtn: 'বন্ধ করুন (Exit)',
      endpointLabel: 'হেলথ-চেক এন্ডপয়েন্ট',
      statusLabel: 'সংযোগ অবস্থা',
      onlineBannerLost: 'ইন্টারনেট সংযোগ বিচ্ছিন্ন হয়েছে। নেটওয়ার্ক নির্ভর কাজ সাময়িকভাবে বন্ধ রয়েছে।',
      onlineBannerRestored: 'সংযোগ পুনরায় ফিরে এসেছে। ডেটা রিফ্রেশ করতে পারেন।',
    },
    dashboard: {
      title: 'ড্যাশবোর্ড ওভারভিউ',
      activeRepository: 'সক্রিয় রিপোজিটরি',
      branch: 'সক্রিয় ব্রাঞ্চ',
      defaultBranch: 'ডিফল্ট ব্রাঞ্চ',
      latestCommit: 'সর্বশেষ কমিট',
      pagesStatus: 'GitHub Pages অবস্থা',
      customDomain: 'কাস্টম ডোমেইন',
      rateLimit: 'API রেট লিমিট',
      quickActions: 'কুইক অ্যাকশন',
      recentActivity: 'সাম্প্রতিক কার্যক্রম',
      actions: {
        createFile: 'নতুন ফাইল',
        createFolder: 'নতুন ফোল্ডার',
        uploadFiles: 'ফাইল আপলোড',
        openExplorer: 'ফাইল এক্সপ্লোরার',
        uploadImage: 'ছবি আপলোড',
        copyWebsiteUrl: 'ওয়েবসাইট URL কপি',
        manageDomain: 'ডোমেইন ম্যানেজার',
        inspectDeployments: 'ডিপ্লয়মেন্ট দেখুন',
        openGitHub: 'GitHub-এ খুলুন',
      },
    },
    files: {
      title: 'ফাইল এক্সপ্লোরার ও এডিটর',
      foldersView: 'ফোল্ডারসমূহ',
      allFiles: 'সকল ফাইল',
      createFolderTitle: 'নতুন ফোল্ডার তৈরি করুন',
      folderPlaceholder: 'picture, myportfolio, assets',
      createFolderBtn: 'তৈরি করুন',
      gitkeepNote: 'GitHub খালি ফোল্ডার সংরক্ষণ করে না; তাই ভেতরে একটি ".gitkeep" ফাইল তৈরি হয় এবং প্রথম আসল ফাইল আপলোডে সেটি স্বয়ংক্রিয়ভাবে মুছে ফেলা হয়।',
      newFileBtn: 'নতুন ফাইল / কোড এডিটর',
      uploadFilesBtn: 'বাল্ক আপলোড',
      bulkUploadTitle: 'একসাথে একাধিক ফাইল আপলোড',
      collisionPolicy: 'একই নামের ফাইল থাকলে:',
      skipExisting: 'স্কিপ করুন (নিরাপদ)',
      overwriteExisting: 'SHA সহ আপডেট করুন',
      editorTitle: 'কোড এডিটর ও ডিপ্লয়',
      fileNameLabel: 'ফাইলের নাম (এক্সটেনশন সহ)',
      folderLabel: 'টার্গেট ফোল্ডার (রুট হলে ফাঁকা রাখুন)',
      commitMessageLabel: 'কমিট মেসেজ',
      saveChangesBtn: 'সেভ ও ডিপ্লয় করুন',
      previewDraftBtn: 'স্যান্ডবক্স প্রিভিউ',
      findReplaceBtn: 'খুঁজুন ও বদলান',
      copyAllBtn: 'সব কোড কপি',
      unsavedWarning: 'আপনার অসংরক্ষিত পরিবর্তন রয়েছে। বাতিল করতে চান?',
      deleteCountdownTitle: 'মুছে ফেলা হচ্ছে...',
      deleteCountdownDesc: '৫ সেকেন্ড পর GitHub রিপোজিটরি থেকে ফাইলটি ডিলিট হয়ে যাবে।',
      cancelDeleteBtn: 'বাতিল করুন (Cancel Delete)',
      renameMoveTitle: 'ফাইল রিনেম বা মুভ করুন',
      partialFailureWarning: 'GitHub Contents API-তে একাধিক ফাইল একসাথে অ্যাটমিকভাবে আপলোড হয় না; নিচে প্রতিটি ফাইলের পৃথক ফলাফল দেখানো হয়েছে।',
    },
    assets: {
      title: 'ইমেজ ও অ্যাসেট স্টুডিও',
      uploadTitle: 'ইমেজ ও অ্যাসেট হোস্টিং',
      galleryEmpty: 'এই রিপোজিটরিতে এখনো কোনো ছবি বা অ্যাসেট পাওয়া যায়নি।',
      selectImages: 'গ্যালারি বা ফাইল থেকে ছবি বাছুন (একাধিক সাপোর্ট করে)',
      uploadBtn: 'আপলোড ও হোস্ট করুন',
      urlTypesTitle: 'সঠিক URL ধরন',
      pagesUrl: 'GitHub Pages URL',
      customDomainUrl: 'Custom Domain URL',
      rawUrl: 'Raw GitHub URL',
      repoPath: 'Repository Path',
      cdnUrl: 'Configured CDN URL',
    },
    domains: {
      title: 'কাস্টম ডোমেইন ও Universal URL ম্যানেজার',
      subtitle: 'ভেরিফায়েড GitHub Pages কনফিগারেশন, DNS রেকর্ড এবং নিরাপদ URL মাইগ্রেশন।',
      domainInputLabel: 'কাস্টম ডোমেইন নাম',
      domainPlaceholder: 'www.example.com বা example.com',
      saveDomainBtn: 'ডোমেইন সংরক্ষণ',
      removeDomainBtn: 'ডোমেইন মুছুন',
      verifyDnsBtn: 'DNS যাচাই করুন (DoH)',
      syncPagesBtn: 'GitHub Pages-এ সেট করুন',
      createCnameBtn: 'CNAME ফাইল কমিট করুন',
      dnsInstructionsTitle: 'প্রয়োজনীয় DNS রেকর্ড',
      urlMigrationTitle: 'নিরাপদ URL মাইগ্রেশন (Dry-Run)',
      runDryRunBtn: 'Dry-Run প্রিভিউ দেখুন',
      applyMigrationBtn: 'অনুমোদিত পরিবর্তন কমিট করুন',
      rollbackBtn: 'পূর্ববর্তী অবস্থায় ফিরুন',
    },
    deployments: {
      title: 'ডিপ্লয়মেন্ট সেন্টার ও লিংক চেকার',
      workflowsTitle: 'GitHub Actions ওয়ার্কফ্লো রান',
      noWorkflows: 'কোনো GitHub Actions ওয়ার্কফ্লো রান পাওয়া যায়নি।',
      triggerDispatch: 'ম্যানুয়াল ডিপ্লয় চালান',
      openRunLogs: 'GitHub লগ দেখুন',
      linkCheckerTitle: 'ব্রোকেন লিংক চেকার',
      scanLinksBtn: 'ইন্টারনাল লিংক স্ক্যান করুন',
      pagesFallbackLabel: 'GitHub Pages ফলব্যাক URL',
    },
    history: {
      title: 'কমিট হিস্টোরি, অ্যাক্টিভিটি ও রোলব্যাক',
      commitsTitle: 'রিপোজিটরি কমিট হিস্টোরি',
      appActivityTitle: 'অ্যাপ অ্যাক্টিভিটি লগ',
      restoreCommitBtn: 'এই কমিট রিস্টোর করুন',
      restoreConfirmTitle: 'নিরাপদ রিভার্ট কমিট নিশ্চিত করুন',
      restoreSafetyNote: 'নিরাপদ রোলব্যাক: এটি আপনার রিপোজিটরি রিসেট বা force-push করবে না, বরং একটি নতুন রিভার্ট/রিস্টোর কমিট তৈরি করবে।',
    },
    settings: {
      title: 'সেটিংস, নিরাপত্তা ও ব্যাকআপ',
      credentialsTitle: 'GitHub API ক্রেডেনশিয়াল',
      usernameLabel: 'GitHub Username',
      tokenLabel: 'Personal Access Token (Fine-grained / Classic)',
      tokenSecurityNote: 'টোকেন শুধুমাত্র আপনার ডিভাইসের স্টোরেজে থাকে, কোনো সার্ভার বা ব্যাকআপ ফাইলে এক্সপোর্ট হয় না। পাবলিক শেয়ার্ড ব্রাউজারে ব্যবহার শেষে লগআউট/ক্লিয়ার করুন।',
      clearTokenBtn: 'টোকেন মুছে ফেলুন (Logout)',
      appearanceTitle: 'থিম ও ভাষা',
      themeLabel: 'কালার থিম',
      languageLabel: 'অ্যাপের ভাষা',
      networkTitle: 'নেটওয়ার্ক গেট ও CDN কনফিগারেশন',
      healthEndpointLabel: 'HTTPS হেলথ-চেক এন্ডপয়েন্ট',
      cdnBaseLabel: 'ঐচ্ছিক কাস্টম CDN URL প্রিফিক্স',
      backupTitle: 'সেটিংস ব্যাকআপ ও রিস্টোর',
      exportBtn: 'JSON ব্যাকআপ এক্সপোর্ট',
      importBtn: 'JSON ব্যাকআপ ইমপোর্ট',
      backupSecurityNote: 'নিরাপত্তার জন্য GitHub টোকেন বা গোপন কী কখনোই ব্যাকআপ ফাইলে যুক্ত করা হয় না।',
    },
    help: {
      title: 'হেল্প সেন্টার ও ডকুমেন্টেশন',
      versionInfo: 'অ্যাপ ভার্সন ও প্ল্যাটফর্ম তথ্য',
      developerInfo: 'ডেভেলপার ও প্রজেক্ট তথ্য',
      termsNote: 'মূল PocketHost Studio ব্যবহারের শর্তাবলী ও মানবিক দানের নীতিমালা সংরক্ষিত রয়েছে।',
    },
  },
  en: {
    appName: 'PocketHost Studio',
    appSubtitle: 'Multi-Repo GitHub Hosting Engine',
    nav: {
      dashboard: 'Dashboard',
      repositories: 'Repos',
      files: 'Files',
      assets: 'Assets',
      domains: 'Domains',
      deployments: 'Deploy',
      history: 'History',
      settings: 'Settings',
      help: 'Help',
      more: 'More',
    },
    common: {
      loading: 'Loading...',
      refresh: 'Refresh',
      save: 'Save',
      cancel: 'Cancel',
      delete: 'Delete',
      confirm: 'Confirm',
      copy: 'Copy',
      copied: 'Copied',
      open: 'Open',
      close: 'Close',
      back: 'Back',
      search: 'Search...',
      retry: 'Retry',
      exit: 'Exit',
      active: 'Active',
      offline: 'Offline',
      online: 'Online',
      empty: 'No items found',
      noCredentialsTitle: 'GitHub Connection Required',
      noCredentialsDesc: 'Add your GitHub Username and Personal Access Token in Settings to load repository data and manage files.',
      goToSettings: 'Open Settings',
      switchRepo: 'Switch Repository',
      addRepo: 'Add Repository',
    },
    networkGate: {
      checkingTitle: 'Verifying Connectivity',
      checkingDesc: 'PocketHost Studio checks for an active network and verified HTTPS reachability before opening.',
      offlineTitle: 'Connectivity Required',
      noNetworkDesc: 'No active Wi-Fi or cellular network interface detected on this device.',
      noInternetDesc: 'Connected to a local network, but HTTPS internet reachability failed.',
      serverUnreachableDesc: 'Internet appears reachable, but the configured health-check endpoint is unreachable or returned an error.',
      authFailedDesc: 'GitHub rejected the current Personal Access Token (HTTP 401).',
      rateLimitedDesc: 'GitHub API rate limit reached. Wait until the reset window or retry later.',
      permissionErrorDesc: 'Token lacks required permissions for this GitHub API request (HTTP 403).',
      retryBtn: 'Retry Connection',
      exitBtn: 'Exit',
      endpointLabel: 'Health-Check Endpoint',
      statusLabel: 'Connection Status',
      onlineBannerLost: 'Network connection lost. Network-dependent GitHub operations are paused.',
      onlineBannerRestored: 'Connectivity restored. You may refresh repository data.',
    },
    dashboard: {
      title: 'Dashboard Overview',
      activeRepository: 'Active Repository',
      branch: 'Active Branch',
      defaultBranch: 'Default Branch',
      latestCommit: 'Latest Commit',
      pagesStatus: 'GitHub Pages',
      customDomain: 'Custom Domain',
      rateLimit: 'API Rate Limit',
      quickActions: 'Quick Actions',
      recentActivity: 'Recent Activity',
      actions: {
        createFile: 'Create File',
        createFolder: 'Create Folder',
        uploadFiles: 'Upload Files',
        openExplorer: 'File Explorer',
        uploadImage: 'Upload Image',
        copyWebsiteUrl: 'Copy Website URL',
        manageDomain: 'Custom Domain',
        inspectDeployments: 'Deployments',
        openGitHub: 'Open on GitHub',
      },
    },
    files: {
      title: 'File Explorer & Code Editor',
      foldersView: 'Folders',
      allFiles: 'All Files',
      createFolderTitle: 'Create Folder',
      folderPlaceholder: 'picture, myportfolio, assets',
      createFolderBtn: 'Create Folder',
      gitkeepNote: 'GitHub tracks files rather than empty directories. Creating a folder commits a ".gitkeep" placeholder, which is cleaned up automatically when you upload a real file.',
      newFileBtn: 'New File / Code Editor',
      uploadFilesBtn: 'Bulk Upload',
      bulkUploadTitle: 'Bulk Upload Multiple Files',
      collisionPolicy: 'When a destination file exists:',
      skipExisting: 'Skip collisions (safe)',
      overwriteExisting: 'Update with SHA',
      editorTitle: 'Code Editor & Commit',
      fileNameLabel: 'Filename (with extension)',
      folderLabel: 'Target Folder (leave blank for root)',
      commitMessageLabel: 'Commit Message',
      saveChangesBtn: 'Save & Commit',
      previewDraftBtn: 'Sandboxed Preview',
      findReplaceBtn: 'Find & Replace',
      copyAllBtn: 'Copy All',
      unsavedWarning: 'You have unsaved changes. Discard them?',
      deleteCountdownTitle: 'Deleting File...',
      deleteCountdownDesc: 'File will be permanently removed from the GitHub branch after 5 seconds.',
      cancelDeleteBtn: 'Cancel Delete',
      renameMoveTitle: 'Rename or Move File',
      partialFailureWarning: 'GitHub Contents API commits files independently without multi-file atomicity. Review per-file results below.',
    },
    assets: {
      title: 'Image & Asset Studio',
      uploadTitle: 'Host Images & Web Assets',
      galleryEmpty: 'No image or icon assets found in this repository yet.',
      selectImages: 'Choose images or assets (multiple supported)',
      uploadBtn: 'Upload & Host Assets',
      urlTypesTitle: 'Resolved URLs (Universal URL Manager)',
      pagesUrl: 'GitHub Pages URL',
      customDomainUrl: 'Custom Domain URL',
      rawUrl: 'Raw GitHub URL',
      repoPath: 'Repository Path',
      cdnUrl: 'Configured CDN URL',
    },
    domains: {
      title: 'Custom Domain & Universal URL Manager',
      subtitle: 'Verifiable GitHub Pages configuration, DNS records, and dry-run URL migration.',
      domainInputLabel: 'Custom Domain Hostname',
      domainPlaceholder: 'www.example.com or example.com',
      saveDomainBtn: 'Save Domain Config',
      removeDomainBtn: 'Remove Domain',
      verifyDnsBtn: 'Verify DNS (DoH)',
      syncPagesBtn: 'Apply to GitHub Pages',
      createCnameBtn: 'Commit CNAME File',
      dnsInstructionsTitle: 'Required DNS Records',
      urlMigrationTitle: 'Safe URL Migration (Dry-Run)',
      runDryRunBtn: 'Generate Dry-Run Preview',
      applyMigrationBtn: 'Commit Approved Changes',
      rollbackBtn: 'Rollback Last Migration',
    },
    deployments: {
      title: 'Deployment Center & Link Checker',
      workflowsTitle: 'GitHub Actions Workflow Runs',
      noWorkflows: 'No GitHub Actions workflow runs found for this repository.',
      triggerDispatch: 'Dispatch Workflow',
      openRunLogs: 'View Run Logs',
      linkCheckerTitle: 'Broken Link Checker',
      scanLinksBtn: 'Scan Internal Links',
      pagesFallbackLabel: 'GitHub Pages Fallback URL',
    },
    history: {
      title: 'Commit History, Activity & Rollback',
      commitsTitle: 'Repository Commits',
      appActivityTitle: 'Studio Operation Log',
      restoreCommitBtn: 'Inspect & Restore',
      restoreConfirmTitle: 'Confirm Safe Forward Restore',
      restoreSafetyNote: 'Safe rollback never resets or force-pushes history; it inspects affected files and creates a new restore commit.',
    },
    settings: {
      title: 'Settings, Security & Backup',
      credentialsTitle: 'GitHub API Credentials',
      usernameLabel: 'GitHub Username',
      tokenLabel: 'Personal Access Token',
      tokenSecurityNote: 'Your token stays on this device only and is excluded from all settings exports. Clear your token when using a shared browser.',
      clearTokenBtn: 'Clear Token (Sign Out)',
      appearanceTitle: 'Appearance & Language',
      themeLabel: 'Theme',
      languageLabel: 'Language',
      networkTitle: 'Network Gate & CDN Settings',
      healthEndpointLabel: 'HTTPS Health-Check Endpoint',
      cdnBaseLabel: 'Optional Explicit CDN Base URL',
      backupTitle: 'Backup & Restore',
      exportBtn: 'Export Settings JSON',
      importBtn: 'Import Settings JSON',
      backupSecurityNote: 'GitHub tokens, OAuth secrets, and private keys are never included in settings exports.',
    },
    help: {
      title: 'Help Center & Documentation',
      versionInfo: 'Application Version & Platform',
      developerInfo: 'Developer & Project Attribution',
      termsNote: 'Preserves the original PocketHost Studio attribution and community Terms of Use.',
    },
  },
};
