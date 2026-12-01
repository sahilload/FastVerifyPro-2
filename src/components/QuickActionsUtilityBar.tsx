import React, { useState } from 'react';
import { Check, ChevronDown, ChevronUp, SlidersHorizontal } from 'lucide-react';
import { FiReportData } from '../types/fiReport';
import {
  countActiveQuickActions,
  isQuickActionActive,
  QUICK_ACTIONS,
  QuickActionId,
} from '../utils/quickActions';

interface QuickActionsUtilityBarProps {
  report: FiReportData;
  onToggleQuickAction: (id: QuickActionId) => void;
}

export const QuickActionsUtilityBar: React.FC<QuickActionsUtilityBarProps> = ({
  report,
  onToggleQuickAction,
}) => {
  const [isExpanded, setIsExpanded] = useState(false);
  const activeCount = countActiveQuickActions(report);

  return (
    <aside
      aria-label="Quick Actions Utility Panel"
      className="fixed inset-x-0 bottom-0 z-30 border-t border-slate-200/90 bg-white/95 backdrop-blur-md shadow-[0_-4px_20px_rgba(15,23,42,0.06)]"
    >
      <div className="mx-auto max-w-[1440px] px-4 sm:px-6">
        <div className="flex min-h-[46px] items-center justify-between gap-3 py-1.5">
          {/* Compact Utility Identity */}
          <div className="flex items-center gap-2 shrink-0">
            <SlidersHorizontal className="h-3.5 w-3.5 text-slate-500" aria-hidden="true" />
            <span className="text-xs font-semibold text-slate-800 whitespace-nowrap">
              Quick Actions
            </span>
            <span className="font-mono text-[11px] font-medium text-slate-500 tabular-nums">
              {activeCount}/{QUICK_ACTIONS.length}
            </span>
            {!isExpanded && (
              <span className="hidden md:inline text-xs text-slate-400">
                · One-click verification flags tucked away from primary entry
              </span>
            )}
          </div>

          {/* Expanded Single-Row Flag Toggles */}
          {isExpanded && (
            <div
              role="group"
              aria-label="Quick Actions"
              className="flex flex-1 items-center gap-2 overflow-x-auto py-0.5"
            >
              {QUICK_ACTIONS.map((action) => {
                const active = isQuickActionActive(report, action.id);
                return (
                  <button
                    key={action.id}
                    type="button"
                    aria-pressed={active}
                    title={action.description}
                    onClick={() => onToggleQuickAction(action.id)}
                    className={`inline-flex h-8 shrink-0 items-center gap-1.5 rounded-lg border px-2.5 text-xs font-medium transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600/25 ${
                      active
                        ? 'border-blue-700 bg-blue-50 text-blue-800 hover:bg-blue-100/80'
                        : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300 hover:bg-slate-50 hover:text-slate-950'
                    }`}
                  >
                    <span
                      aria-hidden="true"
                      className={`flex h-3.5 w-3.5 items-center justify-center rounded border ${
                        active
                          ? 'border-blue-700 bg-blue-700 text-white'
                          : 'border-slate-300 bg-slate-50 text-transparent'
                      }`}
                    >
                      <Check className="h-2.5 w-2.5" strokeWidth={2.75} />
                    </span>
                    <span>{action.label}</span>
                  </button>
                );
              })}
            </div>
          )}

          {/* Show Flags / Hide Toggle */}
          <button
            type="button"
            onClick={() => setIsExpanded((prev) => !prev)}
            aria-expanded={isExpanded}
            aria-label={isExpanded ? 'Hide Quick Actions flags' : 'Show Flags'}
            className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 text-xs font-semibold text-slate-700 hover:border-slate-300 hover:bg-slate-100 hover:text-slate-950 transition-colors whitespace-nowrap"
          >
            {isExpanded ? (
              <>
                <span>Hide</span>
                <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
              </>
            ) : (
              <>
                <span>Show Flags</span>
                <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />
              </>
            )}
          </button>
        </div>
      </div>
    </aside>
  );
};
