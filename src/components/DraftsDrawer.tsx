import React from 'react';
import { FilePlus2, FolderOpen, Trash2, X } from 'lucide-react';
import { CustomFormatTemplate, DraftRecord } from '../types/fiReport';

interface DraftsDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  drafts: DraftRecord[];
  customFormats: CustomFormatTemplate[];
  activeDraftId: string;
  onSelectDraft: (draft: DraftRecord) => void;
  onDeleteDraft: (id: string) => void;
  onCreateNewDraft: () => void;
}

export const DraftsDrawer: React.FC<DraftsDrawerProps> = ({
  isOpen,
  onClose,
  drafts,
  customFormats,
  activeDraftId,
  onSelectDraft,
  onDeleteDraft,
  onCreateNewDraft,
}) => {
  if (!isOpen) return null;

  const formatMap = new Map(customFormats.map((f) => [f.id, f.name]));

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-slate-950/50 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="drafts-drawer-title"
    >
      <div className="flex h-full w-full max-w-md flex-col bg-white shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
          <div>
            <h2 id="drafts-drawer-title" className="text-base font-semibold text-slate-950">
              Offline Saved Drafts
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Stored locally in IndexedDB — works with zero internet connectivity.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close drafts drawer"
            className="rounded-md p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="border-b border-slate-100 px-6 py-3.5">
          <button
            type="button"
            onClick={() => {
              onCreateNewDraft();
              onClose();
            }}
            className="inline-flex h-9 w-full items-center justify-center gap-2 rounded-lg bg-slate-950 px-4 text-xs font-semibold text-white hover:bg-slate-800 transition-colors"
          >
            <FilePlus2 className="h-4 w-4" aria-hidden="true" />
            Start New Blank Report
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-6">
          {drafts.length === 0 ? (
            <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-slate-200 bg-slate-50/60 py-12 px-4 text-center">
              <FolderOpen className="h-7 w-7 text-slate-400" aria-hidden="true" />
              <p className="mt-2.5 text-sm font-semibold text-slate-800">No offline drafts saved yet</p>
              <p className="mt-1 text-xs text-slate-500">
                Start typing or click Save Draft to cache verification reports locally.
              </p>
            </div>
          ) : (
            <ul className="space-y-2.5">
              {drafts.map((draft) => {
                const formatName =
                  (draft.customFormatId && formatMap.get(draft.customFormatId)) ||
                  'No format linked';
                const isCurrent = draft.id === activeDraftId;
                return (
                  <li
                    key={draft.id}
                    className={`rounded-xl border p-3.5 transition-colors ${
                      isCurrent
                        ? 'border-blue-600 bg-blue-50/40'
                        : 'border-slate-200 bg-white hover:border-slate-300'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          onSelectDraft(draft);
                          onClose();
                        }}
                        className="min-w-0 flex-1 text-left"
                      >
                        <p className="truncate text-sm font-semibold text-slate-950">
                          {draft.title || 'Untitled FI Report'}
                        </p>
                        <p className="mt-1 text-xs text-slate-500 tabular-nums">
                          {formatName} · {draft.attachments.length} files ·{' '}
                          {new Date(draft.updatedAt).toLocaleString('en-IN', {
                            day: '2-digit',
                            month: 'short',
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </p>
                      </button>

                      <button
                        type="button"
                        onClick={() => onDeleteDraft(draft.id)}
                        aria-label={`Delete draft ${draft.title || draft.id}`}
                        className="rounded p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-700"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
};
