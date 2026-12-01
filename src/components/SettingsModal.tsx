import React, { useEffect, useRef, useState } from 'react';
import { CheckCircle2, FileCode2, FileUp, ShieldCheck, Trash2, X } from 'lucide-react';
import { DOCX_PLACEHOLDER_REFERENCE } from '../data/bankTemplates';
import { AppSettings, CustomFormatTemplate } from '../types/fiReport';
import { formatBytes } from '../utils/imageWatermark';

interface SettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
  settings: AppSettings;
  onSaveSettings: (next: AppSettings) => void;
  customFormats: CustomFormatTemplate[];
  activeFormatId: string | null;
  onSelectFormat: (id: string | null) => void;
  onUploadFormatFile: (file: File) => void;
  onDeleteFormat: (id: string) => void;
}

export const SettingsModal: React.FC<SettingsModalProps> = ({
  isOpen,
  onClose,
  settings,
  onSaveSettings,
  customFormats,
  activeFormatId,
  onSelectFormat,
  onUploadFormatFile,
  onDeleteFormat,
}) => {
  const [draftSettings, setDraftSettings] = useState<AppSettings>(settings);
  const [aiHealth, setAiHealth] = useState<{ aiConfigured: boolean; model: string } | null>(null);
  const fileRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    setDraftSettings(settings);
  }, [settings]);

  useEffect(() => {
    if (!isOpen) return;
    let active = true;
    fetch('/api/health')
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (active && data) {
          setAiHealth({ aiConfigured: Boolean(data.aiConfigured), model: data.model ?? 'gemini-4-hydrogen' });
        }
      })
      .catch(() => {
        if (active) setAiHealth(null);
      });
    return () => {
      active = false;
    };
  }, [isOpen]);

  if (!isOpen) return null;

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    onSaveSettings(draftSettings);
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/55 p-4 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="settings-modal-title"
    >
      <div className="flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
          <h2 id="settings-modal-title" className="text-base font-semibold text-slate-950">
            Settings &amp; Custom Format Library
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close settings modal"
            className="rounded-md p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Scrollable Content */}
        <form onSubmit={handleSave} className="overflow-y-auto divide-y divide-slate-200">
          {/* 1. AI Engine Status */}
          <div className="p-6 space-y-2.5">
            <h3 className="text-sm font-semibold text-slate-950">Gemini AI Extraction Engine</h3>
            <div className="flex items-start gap-3 rounded-lg border border-slate-200 bg-slate-50/80 p-3.5 text-xs text-slate-700">
              {aiHealth?.aiConfigured ? (
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700" aria-hidden="true" />
              ) : (
                <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-blue-700" aria-hidden="true" />
              )}
              <div className="space-y-1">
                <p className="font-semibold text-slate-900">
                  Server-Side Gemini Proxy · Model: <span className="font-mono">{aiHealth?.model ?? 'gemini-4-hydrogen'}</span>
                </p>
                <p className="text-slate-600 leading-relaxed">
                  {aiHealth?.aiConfigured
                    ? 'Connected and strictly scoped to fill only placeholders present in your uploaded custom format.'
                    : 'Your Gemini API key is managed securely on the server via Settings > Secrets (GEMINI_API_KEY) and is never stored in browser storage.'}
                </p>
              </div>
            </div>
          </div>

          {/* 2. User-Provided Custom Formats Library */}
          <div className="p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-semibold text-slate-950">Your Custom Formats (.docx / .txt)</h3>
                <p className="mt-0.5 text-xs text-slate-500">
                  No preset bank layouts are forced. Upload your exact format with curly-brace placeholders; stored offline in IndexedDB.
                </p>
              </div>
              <input
                ref={fileRef}
                type="file"
                accept=".docx,.txt,application/vnd.openxmlformats-officedocument.wordprocessingml.document,text/plain"
                className="sr-only"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) {
                    onUploadFormatFile(file);
                    e.target.value = '';
                  }
                }}
              />
              <button
                type="button"
                onClick={() => fileRef.current?.click()}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-slate-950 px-3.5 text-xs font-semibold text-white hover:bg-slate-800 transition-colors"
              >
                <FileUp className="h-3.5 w-3.5" aria-hidden="true" />
                Upload Custom Format
              </button>
            </div>

            {customFormats.length === 0 ? (
              <div className="rounded-lg border border-dashed border-slate-200 bg-slate-50/70 p-4 text-center text-xs text-slate-500">
                No custom formats uploaded yet. Upload a <span className="font-mono text-slate-700">.docx</span> or <span className="font-mono text-slate-700">.txt</span> template containing placeholders such as <span className="font-mono text-blue-700">{'{applicant_name}'}</span>.
              </div>
            ) : (
              <ul className="space-y-2">
                {customFormats.map((tpl) => {
                  const isActive = tpl.id === activeFormatId;
                  return (
                    <li
                      key={tpl.id}
                      className={`flex items-start justify-between gap-3 rounded-lg border p-3 ${
                        isActive ? 'border-blue-600 bg-blue-50/40' : 'border-slate-200 bg-white'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => onSelectFormat(tpl.id)}
                        className="min-w-0 flex-1 text-left"
                      >
                        <div className="flex items-center gap-2">
                          <FileCode2 className="h-4 w-4 shrink-0 text-blue-700" aria-hidden="true" />
                          <span className="truncate text-xs font-semibold text-slate-900">
                            {tpl.name}
                          </span>
                          <span className="font-mono text-[10px] uppercase text-slate-500">
                            .{tpl.kind === 'docx' ? 'docx' : 'txt'}
                          </span>
                        </div>
                        <p className="mt-1 text-[11px] text-slate-500 tabular-nums">
                          {tpl.placeholders.length} detected placeholder{tpl.placeholders.length === 1 ? '' : 's'} · {formatBytes(tpl.sizeBytes)}
                        </p>
                        {tpl.placeholders.length > 0 && (
                          <p className="mt-1 truncate font-mono text-[11px] text-slate-600">
                            {tpl.placeholders.slice(0, 8).map((p) => `{${p}}`).join(' ')}
                            {tpl.placeholders.length > 8 ? ` +${tpl.placeholders.length - 8} more` : ''}
                          </p>
                        )}
                      </button>

                      <button
                        type="button"
                        onClick={() => onDeleteFormat(tpl.id)}
                        aria-label={`Delete format ${tpl.name}`}
                        className="rounded p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-700"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}

            {/* Supported Placeholder Reference Table */}
            <div>
              <h4 className="text-xs font-semibold text-slate-700">
                Standard Placeholder Tags (Custom Tags Also Supported)
              </h4>
              <div className="mt-2 max-h-44 overflow-y-auto rounded-lg border border-slate-200">
                <table className="w-full text-left text-xs">
                  <thead className="sticky top-0 border-b border-slate-200 bg-slate-50 text-slate-600">
                    <tr>
                      <th className="px-3 py-1.5 font-semibold">Placeholder Tag</th>
                      <th className="px-3 py-1.5 font-semibold">Mapped Field</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {DOCX_PLACEHOLDER_REFERENCE.map((item) => (
                      <tr key={item.tag}>
                        <td className="px-3 py-1.5 font-mono text-[11px] text-blue-800">{item.tag}</td>
                        <td className="px-3 py-1.5 text-slate-600">{item.desc}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>

          {/* 3. Optional Operator Defaults (Blank Unless User Enters Them) */}
          <div className="p-6 space-y-3.5">
            <div>
              <h3 className="text-sm font-semibold text-slate-950">Optional Operator Defaults</h3>
              <p className="mt-0.5 text-xs text-slate-500">
                Leave blank to keep every new report completely empty.
              </p>
            </div>
            <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
              <div>
                <label htmlFor="s-verifier" className="block text-xs font-medium text-slate-700">
                  Default Verifier Name (Optional)
                </label>
                <input
                  id="s-verifier"
                  type="text"
                  value={draftSettings.defaultVerifierName}
                  onChange={(e) =>
                    setDraftSettings((s) => ({ ...s, defaultVerifierName: e.target.value }))
                  }
                  placeholder="Leave blank if not needed"
                  className="mt-1 h-9 w-full rounded-lg border border-slate-200 px-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none"
                />
              </div>
              <div>
                <label htmlFor="s-supervisor" className="block text-xs font-medium text-slate-700">
                  Default Supervisor Name (Optional)
                </label>
                <input
                  id="s-supervisor"
                  type="text"
                  value={draftSettings.defaultSupervisorName}
                  onChange={(e) =>
                    setDraftSettings((s) => ({ ...s, defaultSupervisorName: e.target.value }))
                  }
                  placeholder="Leave blank if not needed"
                  className="mt-1 h-9 w-full rounded-lg border border-slate-200 px-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none"
                />
              </div>
              <div>
                <label htmlFor="s-agency" className="block text-xs font-medium text-slate-700">
                  Agency Name (Optional)
                </label>
                <input
                  id="s-agency"
                  type="text"
                  value={draftSettings.agencyName}
                  onChange={(e) => setDraftSettings((s) => ({ ...s, agencyName: e.target.value }))}
                  placeholder="Leave blank if not needed"
                  className="mt-1 h-9 w-full rounded-lg border border-slate-200 px-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none"
                />
              </div>
              <div>
                <label htmlFor="s-city" className="block text-xs font-medium text-slate-700">
                  Default Branch / City (Optional)
                </label>
                <input
                  id="s-city"
                  type="text"
                  value={draftSettings.branchCity}
                  onChange={(e) => setDraftSettings((s) => ({ ...s, branchCity: e.target.value }))}
                  placeholder="Leave blank if not needed"
                  className="mt-1 h-9 w-full rounded-lg border border-slate-200 px-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none"
                />
              </div>
            </div>
          </div>

          {/* Footer */}
          <div className="flex items-center justify-end gap-2 bg-slate-50 px-6 py-3.5">
            <button
              type="button"
              onClick={onClose}
              className="h-9 rounded-lg border border-slate-200 bg-white px-4 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="h-9 rounded-lg bg-slate-950 px-4 text-xs font-semibold text-white hover:bg-slate-800"
            >
              Save Settings
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
