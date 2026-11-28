import React, { useState } from 'react';
import { Capacitor } from '@capacitor/core';
import { BookOpen, ChevronDown, ExternalLink, Info } from 'lucide-react';
import type { TranslationBundle } from '../i18n/translations';
import { openExternalUrl } from '../utils/externalLinks';

interface HelpViewProps {
  t: TranslationBundle;
  language: 'bn' | 'en';
}

interface HelpTopic {
  id: string;
  titleEn: string;
  titleBn: string;
  bodyEn: string;
  bodyBn: string;
}

const HELP_TOPICS: HelpTopic[] = [
  {
    id: 'github-connect',
    titleEn: '1. Connecting GitHub & Token Permissions',
    titleBn: '১. GitHub সংযোগ ও টোকেন পারমিশন',
    bodyEn:
      'Generate a Personal Access Token on GitHub (Classic: "repo" + "workflow" scopes, or Fine-grained with Contents, Pages, and Actions read/write). Save it in Settings. Your token stays on this device only.',
    bodyBn:
      'GitHub থেকে Personal Access Token তৈরি করুন (Classic হলে "repo" ও "workflow", অথবা Fine-grained হলে Contents, Pages, Actions পারমিশন দিন)। টোকেন শুধুমাত্র আপনার ডিভাইসে সংরক্ষিত থাকে।',
  },
  {
    id: 'repos',
    titleEn: '2. Adding & Switching Repositories',
    titleBn: '২. রিপোজিটরি যোগ ও পরিবর্তন',
    bodyEn:
      'Use the Repositories tab or top header switcher to manage multiple hosting repositories. Removing a repository from the app list never deletes it on GitHub.',
    bodyBn:
      'Repositories ট্যাব বা উপরের হেডার মেনু থেকে একাধিক রিপোজিটরি ম্যানেজ ও স্যুইচ করুন। অ্যাপ থেকে রিমুভ করলে GitHub-এর মূল রিপোজিটরি মুছে যায় না।',
  },
  {
    id: 'files-editor',
    titleEn: '3. Uploading, Editing & Bulk Operations',
    titleBn: '৩. ফাইল আপলোড, এডিটর ও বাল্ক আপলোড',
    bodyEn:
      'Edit text files directly in the Code Editor with SHA conflict protection. GitHub Contents API commits each file independently; bulk uploads report per-file success, collision skips, or errors.',
    bodyBn:
      'কোড এডিটরে SHA সুরক্ষাসহ ফাইল এডিট করুন। GitHub Contents API প্রতিটি ফাইল আলাদাভাবে কমিট করে, তাই বাল্ক আপলোডে প্রতিটি ফাইলের ফলাফল আলাদাভাবে দেখানো হয়।',
  },
  {
    id: 'folders',
    titleEn: '4. Creating Folders (.gitkeep Behavior)',
    titleBn: '৪. ফোল্ডার তৈরি (.gitkeep নিয়ম)',
    bodyEn:
      'Git repositories do not store empty directories. Creating a folder commits a ".gitkeep" placeholder, which PocketHost Studio automatically cleans up when you upload a real file into that folder.',
    bodyBn:
      'GitHub খালি ফোল্ডার রাখে না। নতুন ফোল্ডার তৈরিতে ".gitkeep" ফাইল যুক্ত হয় এবং ওই ফোল্ডারে আসল ফাইল আপলোড করলে সেটি স্বয়ংক্রিয়ভাবে মুছে যায়।',
  },
  {
    id: 'pages',
    titleEn: '5. Configuring GitHub Pages',
    titleBn: '৫. GitHub Pages কনফিগারেশন',
    bodyEn:
      'Uploading files alone does not activate GitHub Pages. In your GitHub repository Settings -> Pages, select either "GitHub Actions" (using .github/workflows/website.yml) or your branch source.',
    bodyBn:
      'শুধু ফাইল আপলোড করলেই GitHub Pages চালু হয় না। GitHub রিপোজিটরির Settings -> Pages থেকে GitHub Actions অথবা ব্রাঞ্চ সোর্স নির্বাচন করুন।',
  },
  {
    id: 'custom-domain',
    titleEn: '6. Custom Domains & DNS Records (CNAME / A / AAAA)',
    titleBn: '৬. কাস্টম ডোমেইন ও DNS রেকর্ড',
    bodyEn:
      'For subdomains (www.example.com), add a CNAME record pointing to <username>.github.io. For apex domains (example.com), add GitHub Pages A records (185.199.108.153 – .111.153) and optional AAAA records. Only 1 custom domain is supported per Pages site.',
    bodyBn:
      'সাবডোমেইনের (www.example.com) জন্য <username>.github.io বরাবর CNAME রেকর্ড দিন। এপেক্স ডোমেইনের (example.com) জন্য GitHub Pages-এর চারটি A রেকর্ড (185.199.108.153 – .111.153) দিন। প্রতিটি Pages সাইটে ১টি কাস্টম ডোমেইন সেট করা যায়।',
  },
  {
    id: 'https',
    titleEn: '7. Understanding HTTPS Status',
    titleBn: '৭. HTTPS সার্টিফিকেট অবস্থা বোঝা',
    bodyEn:
      'After DNS propagates and CNAME is configured on GitHub Pages, GitHub provisions a Let\'s Encrypt certificate asynchronously. Until https_enforced is confirmed, the domain remains in "https_pending" or "configured" state.',
    bodyBn:
      'DNS প্রোপাগেশন ও CNAME সেট হওয়ার পর GitHub স্বয়ংক্রিয়ভাবে HTTPS সার্টিফিকেট ইস্যু করে। সম্পূর্ণ চালু না হওয়া পর্যন্ত অবস্থা "https_pending" বা "configured" দেখায়।',
  },
  {
    id: 'url-manager',
    titleEn: '8. Using the Universal URL Manager & Dry-Run Migration',
    titleBn: '৮. Universal URL Manager ও নিরাপদ মাইগ্রেশন',
    bodyEn:
      'Every URL shown in Files and Assets is resolved centrally according to root vs project Pages paths and verified custom domains. When migrating domains, always review the Dry-Run diff before committing; external links are never modified.',
    bodyBn:
      'সকল ফাইল ও ইমেজ URL কেন্দ্রীয়ভাবে সঠিক পাথ ও ডোমেইন অনুযায়ী তৈরি হয়। ডোমেইন পরিবর্তনের আগে Dry-Run প্রিভিউ দেখে নিন; বাইরের কোনো লিংক পরিবর্তন করা হয় না।',
  },
  {
    id: 'rate-limits',
    titleEn: '9. Troubleshooting GitHub API Rate Limits',
    titleBn: '৯. GitHub API রেট লিমিট সমাধান',
    bodyEn:
      'Authenticated requests get 5,000 requests/hour. Avoid excessive recursive scans on huge repositories; check the Dashboard Rate Limit card for your remaining quota and reset time.',
    bodyBn:
      'অথেনটিকেটেড টোকেনে প্রতি ঘণ্টায় ৫,০০০ রিকোয়েস্ট পাওয়া যায়। ড্যাশবোর্ডের Rate Limit কার্ডে অবশিষ্ট কোটা ও রিসেট সময় দেখা যায়।',
  },
  {
    id: 'network-gate',
    titleEn: '10. Understanding Network Gate Errors',
    titleBn: '১০. নেটওয়ার্ক গেট এরর সমাধান',
    bodyEn:
      'PocketHost Studio verifies both device connectivity and a live HTTPS health-check before opening the workspace. "no_network" means Wi-Fi/Data is off; "no_internet" means HTTPS cannot reach the internet; "server_unreachable" means the endpoint returned an error.',
    bodyBn:
      'অ্যাপ চালুর আগে ডিভাইস নেটওয়ার্ক ও HTTPS কানেক্টিভিটি যাচাই করা হয়। Wi-Fi/ডাটা বন্ধ থাকলে "no_network" এবং ইন্টারনেট বা ফায়ারওয়াল ব্লক থাকলে "no_internet" দেখায়।',
  },
  {
    id: 'android-builds',
    titleEn: '11. Downloading APK & AAB from GitHub Actions',
    titleBn: '১১. GitHub Actions থেকে APK ও AAB ডাউনলোড',
    bodyEn:
      'Push to main or dispatch ".github/workflows/android.yml" under your repository\'s Actions tab. Download the Debug APK artifact for testing, or configure signing secrets for Release APK and Play Store AAB artifacts.',
    bodyBn:
      'GitHub রিপোজিটরির Actions ট্যাব থেকে Android Build ওয়ার্কফ্লো রান করুন এবং Artifacts সেকশন থেকে Debug APK অথবা (সাইনিং সিক্রেট সেট থাকলে) Release APK/AAB ডাউনলোড করুন।',
  },
  {
    id: 'recovery',
    titleEn: '12. Recovering from Failed Deployments & Rollback',
    titleBn: '১২. ব্যর্থ ডিপ্লয়মেন্ট রিকভারি ও রোলব্যাক',
    bodyEn:
      'Inspect workflow logs in Deployments, run the Broken Link Checker, or open History to inspect a prior commit and safely restore specific files via a new forward commit.',
    bodyBn:
      'Deployments ট্যাবে লগ দেখুন, Broken Link Checker চালান, অথবা History ট্যাব থেকে নিরাপদ ফরওয়ার্ড কমিটের মাধ্যমে আগের ফাইল রিস্টোর করুন।',
  },
  {
    id: 'backup',
    titleEn: '13. Backing Up & Restoring Settings',
    titleBn: '১৩. সেটিংস ব্যাকআপ ও রিস্টোর',
    bodyEn:
      'Export your repository list, domains, theme, and language preferences from Settings as JSON. Tokens and secrets are never exported. Note that settings backups do not back up repository source files (which live on GitHub).',
    bodyBn:
      'Settings থেকে রিপো তালিকা, ডোমেইন, থিম ও ভাষা JSON হিসেবে এক্সপোর্ট করুন। টোকেন কখনোই এক্সপোর্ট হয় না।',
  },
];

export const HelpView: React.FC<HelpViewProps> = ({ t, language }) => {
  const [openId, setOpenId] = useState<string>('github-connect');
  const platform = Capacitor.isNativePlatform() ? 'Android (Capacitor)' : 'Web / PWA';

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-bold tracking-tight text-slate-900 dark:text-white">
          {t.help.title}
        </h2>
      </div>

      {/* Version & Platform Info */}
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
        <div>
          <span className="text-slate-500 dark:text-slate-400 block">{t.help.versionInfo}</span>
          <span className="font-mono font-bold text-slate-900 dark:text-white">
            PocketHost Studio 2.0.0
          </span>
        </div>
        <div>
          <span className="text-slate-500 dark:text-slate-400 block">Runtime Platform</span>
          <span className="font-mono font-bold text-slate-900 dark:text-white">{platform}</span>
        </div>
        <div>
          <span className="text-slate-500 dark:text-slate-400 block">Developer Repository</span>
          <button
            type="button"
            onClick={() => void openExternalUrl('https://github.com/halalcodes')}
            className="font-mono text-emerald-600 dark:text-emerald-400 hover:underline inline-flex items-center gap-1"
          >
            <span>github.com/halalcodes</span>
            <ExternalLink className="w-3 h-3" />
          </button>
        </div>
      </div>

      {/* Documentation Accordion */}
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 divide-y divide-slate-100 dark:divide-slate-800">
        {HELP_TOPICS.map((topic) => {
          const isOpen = openId === topic.id;
          return (
            <div key={topic.id}>
              <button
                type="button"
                onClick={() => setOpenId(isOpen ? '' : topic.id)}
                className="w-full min-h-[48px] px-5 py-3.5 text-left flex items-center justify-between gap-3 text-sm font-semibold text-slate-900 dark:text-white hover:bg-slate-50 dark:hover:bg-slate-800/40 transition"
              >
                <span className="flex items-center gap-2">
                  <BookOpen className="w-4 h-4 text-emerald-500 shrink-0" />
                  <span>{language === 'bn' ? topic.titleBn : topic.titleEn}</span>
                </span>
                <ChevronDown
                  className={`w-4 h-4 text-slate-400 shrink-0 transition-transform ${
                    isOpen ? 'rotate-180' : ''
                  }`}
                />
              </button>
              {isOpen && (
                <div className="px-5 pb-4 text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                  {language === 'bn' ? topic.bodyBn : topic.bodyEn}
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Preserved Original Developer Attribution & Terms */}
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-2 text-xs">
        <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
          <Info className="w-4 h-4 text-emerald-500" />
          <span>{t.help.developerInfo}</span>
        </h3>
        <p className="text-slate-700 dark:text-slate-300">
          Original Developer: <span className="font-semibold">Muhammed Omor (মুহাম্মদ ওমর)</span> ·{' '}
          <span className="font-mono">muhammedomor.studio@gmail.com</span>
        </p>
        <p className="text-slate-500 dark:text-slate-400 leading-relaxed">
          {t.help.termsNote} — মূল শর্ত অনুযায়ী ব্যবহারের পূর্বে যেকোনো মসজিদ, মাদ্রাসা বা অসহায় মানুষকে সামর্থ্য অনুযায়ী দান করার অনুরোধ সংরক্ষিত রয়েছে।
        </p>
      </div>
    </div>
  );
};
