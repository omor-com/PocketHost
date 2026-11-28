import React, { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import type { TranslationBundle } from '../i18n/translations';

interface DeleteCountdownModalProps {
  open: boolean;
  repoLabel: string;
  branch: string;
  targetPath: string;
  t: TranslationBundle;
  onConfirmDelete: () => void;
  onCancel: () => void;
}

/**
 * Preserves the original PocketHost Studio 5-second safety countdown ring
 * before executing irreversible GitHub Contents API deletion.
 */
export const DeleteCountdownModal: React.FC<DeleteCountdownModalProps> = ({
  open,
  repoLabel,
  branch,
  targetPath,
  t,
  onConfirmDelete,
  onCancel,
}) => {
  const [secondsLeft, setSecondsLeft] = useState(5);

  useEffect(() => {
    if (!open) {
      setSecondsLeft(5);
      return;
    }

    setSecondsLeft(5);
    const interval = setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          clearInterval(interval);
          onConfirmDelete();
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    return () => clearInterval(interval);
  }, [open, targetPath, onConfirmDelete]);

  if (!open) return null;

  const circumference = 213.6;
  const dashOffset = circumference * (1 - secondsLeft / 5);

  return (
    <div
      role="alertdialog"
      aria-modal="true"
      aria-labelledby="delete-countdown-title"
      className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4"
    >
      <div className="w-full max-w-sm rounded-2xl border border-red-500/30 bg-white dark:bg-slate-900 p-6 text-center space-y-4 shadow-2xl">
        <div className="relative w-20 h-20 mx-auto flex items-center justify-center">
          <svg className="w-full h-full -rotate-90" viewBox="0 0 80 80">
            <circle
              cx="40"
              cy="40"
              r="34"
              stroke="currentColor"
              className="text-slate-200 dark:text-slate-800"
              strokeWidth="6"
              fill="transparent"
            />
            <circle
              cx="40"
              cy="40"
              r="34"
              stroke="#ef4444"
              strokeWidth="6"
              fill="transparent"
              strokeDasharray={circumference}
              strokeDashoffset={dashOffset}
              className="transition-all duration-1000 linear"
            />
          </svg>
          <span className="absolute font-bold text-2xl text-red-500 tabular-nums">
            {secondsLeft}
          </span>
        </div>

        <div className="space-y-1.5">
          <h3 id="delete-countdown-title" className="text-base font-bold text-slate-900 dark:text-white">
            {t.files.deleteCountdownTitle}
          </h3>
          <p className="text-xs font-mono text-red-600 dark:text-red-400 break-all">
            {targetPath}
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400 font-mono">
            {repoLabel} · {branch}
          </p>
          <p className="text-xs text-slate-600 dark:text-slate-400 pt-1">
            {t.files.deleteCountdownDesc}
          </p>
        </div>

        <button
          type="button"
          onClick={onCancel}
          className="w-full min-h-[44px] rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-900 dark:text-slate-100 font-semibold text-sm flex items-center justify-center gap-2 border border-slate-200 dark:border-slate-700 transition"
        >
          <X className="w-4 h-4" />
          <span>{t.files.cancelDeleteBtn}</span>
        </button>
      </div>
    </div>
  );
};
