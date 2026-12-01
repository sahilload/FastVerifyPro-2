import React, { useRef, useState } from 'react';
import { Download, FileUp, FolderArchive, Settings, ShieldCheck, WifiOff, X } from 'lucide-react';
import { CustomFormatTemplate } from '../types/fiReport';
import { useOnlineStatus, usePWAInstall } from '../hooks/usePWAInstall';

interface TopNavBarProps {
  customFormats: CustomFormatTemplate[];
  activeFormatId: string | null;
  onSelectFormat: (id: string | null) => void;
  onUploadFormatFile: (file: File) => void;
  draftCount: number;
  lastSavedText: string | null;
  onOpenDrafts: () => void;
  onOpenSettings: () => void;
}

export const TopNavBar: React.FC<TopNavBarProps> = ({
  customFormats,
  activeFormatId,
  onSelectFormat,
  onUploadFormatFile,
  draftCount,
  lastSavedText,
  onOpenDrafts,
  onOpenSettings,
}) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const isOnline = useOnlineStatus();
  const [showInstallGuide, setShowInstallGuide] = useState(false);
  const uploadInputRef = useRef<HTMLInputElement | null>(null);

  const handleInstallClick = async () => {
    if (isInstallable) {
      await install();
    } else {
      setShowInstallGuide(true);
    }
  };

  return (
    <>
      <header className="sticky top-0 z-30 border-b border-slate-200/90 bg-white/95 backdrop-blur-sm">
        <div className="mx-auto flex h-16 max-w-[1440px] items-center justify-between gap-4 px-4 sm:px-6">
          {/* Brand Identity */}
          <div className="flex items-center gap-3 shrink-0">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-slate-950 text-sky-400 shrink-0 shadow-xs">
              <ShieldCheck className="h-5 w-5" aria-hidden="true" />
            </div>
            <div className="flex flex-col">
              <span className="font-display text-base font-bold tracking-tight text-slate-950 leading-none whitespace-nowrap">
                FastVerify Pro
              </span>
              <span className="mt-1 hidden md:block text-[11px] font-medium text-slate-500 leading-none whitespace-nowrap">
                Custom-Format FI Workbench
              </span>
            </div>
          </div>

          {/* Center: User Custom Format Selector & Drafts */}
          <div className="hidden sm:flex items-center gap-2.5 min-w-0">
            <div className="flex items-center gap-2 min-w-0">
              <label
                htmlFor="custom-format-select"
                className="hidden lg:inline text-xs font-medium text-slate-500 whitespace-nowrap shrink-0"
              >
                Custom Format
              </label>
              <select
                id="custom-format-select"
                aria-label="Select Custom Format"
                value={activeFormatId ?? ''}
                onChange={(e) => onSelectFormat(e.target.value || null)}
                className="h-9 max-w-[200px] md:max-w-[240px] truncate rounded-lg border border-slate-200 bg-slate-50/80 px-3 text-xs sm:text-sm font-medium text-slate-900 focus:border-blue-600 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-600/15"
              >
                <option value="">
                  {customFormats.length === 0 ? 'No custom format loaded' : 'Select custom format...'}
                </option>
                {customFormats.map((tpl) => (
                  <option key={tpl.id} value={tpl.id}>
                    {tpl.name} ({tpl.placeholders.length} fields)
                  </option>
                ))}
              </select>

              <input
                ref={uploadInputRef}
                type="file"
                accept=".docx,.txt,application/vnd.openxmlformats-officedocument.wordprocessingml.document,text/plain"
                className="sr-only"
                tabIndex={-1}
                aria-hidden="true"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) {
                    onUploadFormatFile(f);
                    e.target.value = '';
                  }
                }}
              />
              <button
                type="button"
                onClick={() => uploadInputRef.current?.click()}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-800 hover:border-slate-300 hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
                title="Upload your custom .docx or .txt format template"
              >
                <FileUp className="h-3.5 w-3.5 text-blue-700" aria-hidden="true" />
                <span>Upload Format</span>
              </button>
            </div>

            <button
              type="button"
              onClick={onOpenDrafts}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-xs sm:text-sm font-medium text-slate-700 hover:bg-slate-50 hover:text-slate-950 transition-colors whitespace-nowrap shrink-0"
              aria-label={`Open offline drafts (${draftCount} saved)`}
            >
              <FolderArchive className="h-4 w-4 text-slate-500" aria-hidden="true" />
              <span>Drafts</span>
              <span className="font-mono text-xs text-slate-500 tabular-nums">({draftCount})</span>
            </button>

            {lastSavedText && (
              <span className="hidden xl:inline text-xs text-slate-500 whitespace-nowrap shrink-0 tabular-nums">
                {lastSavedText}
              </span>
            )}
          </div>

          {/* Right Utility Controls */}
          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            {!isOnline && (
              <span className="hidden sm:inline-flex items-center gap-1.5 text-xs font-medium text-amber-700 whitespace-nowrap shrink-0 mr-1">
                <WifiOff className="h-3.5 w-3.5" aria-hidden="true" />
                Offline
              </span>
            )}

            <button
              type="button"
              onClick={onOpenDrafts}
              className="inline-flex sm:hidden h-9 items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
              aria-label={`Open offline drafts (${draftCount} saved)`}
            >
              <FolderArchive className="h-4 w-4 text-slate-500" aria-hidden="true" />
              <span className="font-mono text-[11px] text-slate-600 tabular-nums">{draftCount}</span>
            </button>

            {!isInstalled && (
              <button
                type="button"
                onClick={handleInstallClick}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-slate-950 px-3 text-xs font-medium text-white hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0"
                aria-label="Install App (Offline Mode)"
              >
                <Download className="h-3.5 w-3.5" aria-hidden="true" />
                <span className="hidden md:inline">Install App</span>
                <span className="md:hidden">Install</span>
              </button>
            )}

            <button
              type="button"
              onClick={onOpenSettings}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 sm:px-3 text-xs sm:text-sm font-medium text-slate-700 hover:bg-slate-50 hover:text-slate-950 transition-colors whitespace-nowrap shrink-0"
              aria-label="Open Settings and Formats"
            >
              <Settings className="h-4 w-4 text-slate-600" aria-hidden="true" />
              <span className="hidden sm:inline">Settings</span>
            </button>
          </div>
        </div>
      </header>

      {/* Mobile-only Custom Format selector strip */}
      <div className="sm:hidden border-b border-slate-200 bg-white px-4 py-2.5">
        <div className="flex items-center gap-2">
          <select
            id="custom-format-select-mobile"
            aria-label="Select Custom Format (Mobile)"
            value={activeFormatId ?? ''}
            onChange={(e) => onSelectFormat(e.target.value || null)}
            className="h-9 flex-1 min-w-0 truncate rounded-lg border border-slate-200 bg-slate-50 px-3 text-xs font-medium text-slate-900 focus:border-blue-600 focus:bg-white focus:outline-none"
          >
            <option value="">
              {customFormats.length === 0 ? 'No custom format loaded' : 'Select custom format...'}
            </option>
            {customFormats.map((tpl) => (
              <option key={tpl.id} value={tpl.id}>
                {tpl.name} ({tpl.placeholders.length} fields)
              </option>
            ))}
          </select>
          <button
            type="button"
            onClick={() => uploadInputRef.current?.click()}
            className="inline-flex h-9 shrink-0 items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-semibold text-slate-800"
          >
            <FileUp className="h-3.5 w-3.5 text-blue-700" aria-hidden="true" />
            Upload
          </button>
        </div>
      </div>

      {/* Install Guide Modal */}
      {showInstallGuide && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="install-pwa-title"
        >
          <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-6 shadow-xl">
            <div className="flex items-start justify-between gap-4">
              <h2 id="install-pwa-title" className="text-base font-semibold text-slate-950">
                Install FastVerify Pro for Offline Field Use
              </h2>
              <button
                type="button"
                onClick={() => setShowInstallGuide(false)}
                aria-label="Close install instructions"
                className="rounded-md p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-3 space-y-3 text-sm text-slate-600 leading-relaxed">
              <p>
                FastVerify Pro caches app assets via its Service Worker and stores your custom format templates, drafts, and geo-tagged photos locally in IndexedDB.
              </p>
              {isIOS ? (
                <ol className="list-decimal space-y-1.5 pl-5 text-slate-700">
                  <li>Tap the <strong>Share</strong> icon in your Safari toolbar.</li>
                  <li>Scroll down and choose <strong>Add to Home Screen</strong>.</li>
                  <li>Launch FastVerify Pro directly from your home screen, even without mobile data.</li>
                </ol>
              ) : (
                <ol className="list-decimal space-y-1.5 pl-5 text-slate-700">
                  <li>Open the browser menu or click the <strong>Install</strong> icon in your address bar.</li>
                  <li>Confirm <strong>Install FastVerify Pro</strong> to run as a standalone offline app.</li>
                  <li>Save drafts offline on site and export into your custom format once ready.</li>
                </ol>
              )}
            </div>

            <div className="mt-5 flex justify-end">
              <button
                type="button"
                onClick={() => setShowInstallGuide(false)}
                className="rounded-lg bg-slate-950 px-4 py-2 text-xs font-medium text-white hover:bg-slate-800"
              >
                Done
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
