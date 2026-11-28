import React from 'react';
import { App as CapApp } from '@capacitor/app';
import { AlertTriangle, RefreshCw, Server, ShieldAlert, WifiOff, XCircle } from 'lucide-react';
import type { TranslationBundle } from '../i18n/translations';
import type { NetworkGateState } from '../types';

interface NetworkGateOverlayProps {
  gateState: NetworkGateState;
  t: TranslationBundle;
  onRetry: () => void;
}

export const NetworkGateOverlay: React.FC<NetworkGateOverlayProps> = ({
  gateState,
  t,
  onRetry,
}) => {
  if (gateState.phase === 'ready') return null;

  const isChecking = gateState.phase === 'checking';

  const getDescription = (): string => {
    switch (gateState.phase) {
      case 'checking':
        return t.networkGate.checkingDesc;
      case 'no_network':
        return t.networkGate.noNetworkDesc;
      case 'no_internet':
        return t.networkGate.noInternetDesc;
      case 'server_unreachable':
        return t.networkGate.serverUnreachableDesc;
      case 'auth_failed':
        return t.networkGate.authFailedDesc;
      case 'rate_limited':
        return t.networkGate.rateLimitedDesc;
      case 'permission_error':
        return t.networkGate.permissionErrorDesc;
      default:
        return t.networkGate.noInternetDesc;
    }
  };

  const handleExit = async () => {
    if (gateState.isNative) {
      try {
        await CapApp.exitApp();
      } catch {
        // Fallback if exitApp is unavailable
      }
    } else {
      window.history.back();
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="network-gate-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950 text-slate-100 p-6"
    >
      <div className="w-full max-w-md rounded-2xl border border-slate-800 bg-slate-900 p-6 space-y-6">
        <div className="flex items-center gap-3">
          <div className="w-11 h-11 rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-400 flex items-center justify-center shrink-0">
            {isChecking ? (
              <Server className="w-5 h-5" />
            ) : gateState.phase === 'no_network' || gateState.phase === 'no_internet' ? (
              <WifiOff className="w-5 h-5 text-amber-400" />
            ) : (
              <ShieldAlert className="w-5 h-5 text-red-400" />
            )}
          </div>
          <div>
            <p className="text-xs font-medium text-emerald-400">PocketHost Studio</p>
            <h1 id="network-gate-title" className="text-base font-bold text-white">
              {isChecking ? t.networkGate.checkingTitle : t.networkGate.offlineTitle}
            </h1>
          </div>
        </div>

        <div className="space-y-3 text-sm text-slate-300">
          <p className="leading-relaxed">{getDescription()}</p>

          <div className="rounded-xl border border-slate-800 bg-slate-950 p-3.5 space-y-2 text-xs">
            <div className="flex items-center justify-between gap-2">
              <span className="text-slate-400">{t.networkGate.statusLabel}</span>
              <span className="font-mono text-slate-200">{gateState.phase}</span>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-slate-400">{t.networkGate.endpointLabel}</span>
              <span className="font-mono text-slate-300 truncate max-w-[210px]">
                {gateState.endpoint}
              </span>
            </div>
            {gateState.errorDetail && !isChecking && (
              <div className="pt-2 border-t border-slate-800 text-amber-300 flex items-start gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                <span className="break-words">{gateState.errorDetail}</span>
              </div>
            )}
          </div>
        </div>

        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onRetry}
            disabled={isChecking}
            className="flex-1 min-h-[44px] rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-60 text-slate-950 font-semibold text-sm flex items-center justify-center gap-2 transition"
          >
            <RefreshCw className={`w-4 h-4 ${isChecking ? 'animate-spin' : ''}`} />
            <span>{isChecking ? t.common.loading : t.networkGate.retryBtn}</span>
          </button>

          {gateState.isNative && (
            <button
              type="button"
              onClick={handleExit}
              className="min-h-[44px] px-4 rounded-xl border border-slate-700 bg-slate-800 hover:bg-slate-700 text-slate-200 font-medium text-sm flex items-center justify-center gap-1.5 transition"
            >
              <XCircle className="w-4 h-4" />
              <span>{t.networkGate.exitBtn}</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
