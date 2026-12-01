import React, { useRef, useState } from 'react';
import {
  AlertCircle,
  Camera,
  Check,
  CheckCircle2,
  ClipboardType,
  Crosshair,
  FileCode2,
  FileText,
  FileUp,
  Loader2,
  MapPin,
  Sparkles,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import {
  AttachmentCategory,
  CustomFormatTemplate,
  FormSectionKey,
  UploadedAttachment,
} from '../types/fiReport';
import { ResolvedFormatScope } from '../utils/customFormatParser';
import { FORM_SECTION_LABELS } from '../utils/extractionMerge';
import { compressImageDataUrl, formatBytes } from '../utils/imageWatermark';

interface SmartInputPanelProps {
  activeFormat: CustomFormatTemplate | null;
  templateScope: ResolvedFormatScope | null;
  formatError: string | null;
  onUploadFormatFile: (file: File) => void;
  onSavePastedFormat: (name: string, textContent: string) => Promise<boolean>;
  onClearActiveFormat: () => void;
  rawNotes: string;
  onRawNotesChange: (value: string) => void;
  attachments: UploadedAttachment[];
  selectedAttachmentIds: string[];
  onToggleAttachmentSelection: (id: string) => void;
  onAddAttachments: (items: UploadedAttachment[]) => void;
  onUpdateAttachmentCategory: (id: string, category: AttachmentCategory) => void;
  onRemoveAttachment: (id: string) => void;
  targetSections: FormSectionKey[];
  activeFormTab: FormSectionKey;
  onToggleTargetSection: (section: FormSectionKey) => void;
  onSetTargetSections: (sections: FormSectionKey[]) => void;
  onOpenGeoCamera: () => void;
  onExtractFromText: () => void;
  onAutoExtract: () => void;
  isExtracting: boolean;
  extractionMode: 'text-only' | 'combined' | null;
  extractionError: string | null;
  extractionSummary: string | null;
}

const CATEGORY_OPTIONS: Array<{ value: AttachmentCategory; label: string }> = [
  { value: 'RESIDENCE_PHOTO', label: 'Residence Photo (2x2 Grid)' },
  { value: 'BUSINESS_PHOTO', label: 'Shop / Office Photo (2x2 Grid)' },
  { value: 'ID_DOCUMENT', label: 'ID Doc (PAN / Aadhaar)' },
  { value: 'UTILITY_BILL', label: 'Electricity / Utility Bill' },
  { value: 'BANK_ITR_DOC', label: 'Bank Statement / ITR' },
  { value: 'OTHER', label: 'Other Document' },
];

function inferInitialCategory(fileName: string, mimeType: string): AttachmentCategory {
  const lower = fileName.toLowerCase();
  if (lower.includes('pan') || lower.includes('aadhaar') || lower.includes('aadhar') || lower.includes('id')) {
    return 'ID_DOCUMENT';
  }
  if (lower.includes('bill') || lower.includes('elec') || lower.includes('rent')) {
    return 'UTILITY_BILL';
  }
  if (lower.includes('itr') || lower.includes('bank') || lower.includes('stmt') || mimeType === 'application/pdf') {
    return 'BANK_ITR_DOC';
  }
  if (lower.includes('shop') || lower.includes('office') || lower.includes('biz') || lower.includes('firm')) {
    return 'BUSINESS_PHOTO';
  }
  return 'RESIDENCE_PHOTO';
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result ?? ''));
    reader.onerror = () => reject(new Error(`Could not read ${file.name}`));
    reader.readAsDataURL(file);
  });
}

export const SmartInputPanel: React.FC<SmartInputPanelProps> = ({
  activeFormat,
  templateScope,
  formatError,
  onUploadFormatFile,
  onSavePastedFormat,
  onClearActiveFormat,
  rawNotes,
  onRawNotesChange,
  attachments,
  selectedAttachmentIds,
  onToggleAttachmentSelection,
  onAddAttachments,
  onUpdateAttachmentCategory,
  onRemoveAttachment,
  targetSections,
  activeFormTab,
  onToggleTargetSection,
  onSetTargetSections,
  onOpenGeoCamera,
  onExtractFromText,
  onAutoExtract,
  isExtracting,
  extractionMode,
  extractionError,
  extractionSummary,
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const formatFileInputRef = useRef<HTMLInputElement | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [showPasteFormat, setShowPasteFormat] = useState(false);
  const [pasteFormatName, setPasteFormatName] = useState('');
  const [pasteFormatBody, setPasteFormatBody] = useState('');

  const processFiles = async (fileList: FileList | File[]) => {
    setUploadError(null);
    const files = Array.from(fileList);
    if (files.length === 0) return;

    const prepared: UploadedAttachment[] = [];
    for (const file of files) {
      const isImage = file.type.startsWith('image/');
      const isPdf = file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf');
      if (!isImage && !isPdf) {
        setUploadError(`Skipped unsupported file "${file.name}". Upload images (JPG/PNG/WebP) or PDFs.`);
        continue;
      }

      try {
        const rawUrl = await readFileAsDataUrl(file);
        let finalUrl = rawUrl;
        let finalBytes = file.size;

        if (isImage) {
          const compressed = await compressImageDataUrl(rawUrl, 150, 1200);
          finalUrl = compressed.dataUrl;
          finalBytes = compressed.sizeBytes;
        }

        prepared.push({
          id: `att_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
          name: file.name,
          mimeType: isImage ? 'image/jpeg' : 'application/pdf',
          sizeBytes: finalBytes,
          dataUrl: finalUrl,
          category: inferInitialCategory(file.name, file.type),
          addedAt: new Date().toISOString(),
        });
      } catch (err) {
        setUploadError(err instanceof Error ? err.message : `Failed to process ${file.name}`);
      }
    }

    if (prepared.length > 0) {
      onAddAttachments(prepared);
    }
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    void processFiles(e.dataTransfer.files);
  };

  const handleSavePasted = async (e: React.FormEvent) => {
    e.preventDefault();
    const ok = await onSavePastedFormat(pasteFormatName.trim() || 'Custom Text Format', pasteFormatBody);
    if (ok) {
      setPasteFormatName('');
      setPasteFormatBody('');
      setShowPasteFormat(false);
    }
  };

  const sitePhotos = attachments.filter(
    (a) =>
      a.mimeType.startsWith('image/') &&
      (a.category === 'RESIDENCE_PHOTO' || a.category === 'BUSINESS_PHOTO' || Boolean(a.geo)),
  );
  const docFiles = attachments.filter((a) => !sitePhotos.some((p) => p.id === a.id));
  const selectedIdSet = new Set(selectedAttachmentIds);
  const selectedFileCount = attachments.filter((a) => selectedIdSet.has(a.id)).length;

  const formatSections = templateScope?.targetSections ?? [];
  const hasMetaOrCustomTargets = Boolean(
    templateScope &&
      (templateScope.customPlaceholders.length > 0 ||
        templateScope.targetFields.some((f) => f.startsWith('meta.'))),
  );
  const hasAnyExtractionTarget = Boolean(
    activeFormat && (targetSections.length > 0 || hasMetaOrCustomTargets),
  );

  const isAllFormatSectionsTargeted =
    formatSections.length > 0 && targetSections.length === formatSections.length;
  const canTargetActiveTab = formatSections.includes(activeFormTab);
  const isActiveTabOnly = targetSections.length === 1 && targetSections[0] === activeFormTab;

  return (
    <section
      aria-label="Smart Input and Evidence Upload"
      className="flex flex-col gap-5 rounded-xl border border-slate-200/90 bg-white p-6 shadow-[0_1px_2px_rgba(15,23,42,0.04)]"
    >
      {/* Header */}
      <div className="border-b border-slate-100 pb-4">
        <h1 className="text-base font-semibold tracking-tight text-slate-950">
          Smart Input &amp; Custom Format
        </h1>
        <p className="mt-1 text-xs text-slate-500 leading-relaxed">
          Provide your own report format first, then paste field notes or attach KYC/site evidence to fill only your format&apos;s placeholders.
        </p>
      </div>

      {/* Step 1: User Custom Format Gate (Zero Built-in Presets) */}
      <div
        aria-label="Custom Report Format"
        className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-3"
      >
        <input
          ref={formatFileInputRef}
          type="file"
          accept=".docx,.txt,application/vnd.openxmlformats-officedocument.wordprocessingml.document,text/plain"
          className="sr-only"
          tabIndex={-1}
          aria-hidden="true"
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) {
              onUploadFormatFile(file);
              e.target.value = '';
            }
          }}
        />

        {!activeFormat ? (
          <div className="space-y-3">
            <div className="flex items-start gap-3">
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-700">
                <FileCode2 className="h-4 w-4" aria-hidden="true" />
              </div>
              <div className="min-w-0">
                <p className="text-sm font-semibold text-slate-900">Ready for your custom format</p>
                <p className="mt-0.5 text-xs text-slate-500 leading-relaxed">
                  No preset bank layout is forced. Upload a <span className="font-mono text-slate-700">.docx</span> or{' '}
                  <span className="font-mono text-slate-700">.txt</span> template with{' '}
                  <span className="font-mono text-slate-700">{'{placeholders}'}</span>, or paste your format below.
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => formatFileInputRef.current?.click()}
                className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-slate-950 px-3 text-xs font-semibold text-white hover:bg-slate-800 transition-colors"
              >
                <FileUp className="h-3.5 w-3.5" aria-hidden="true" />
                Upload .docx / .txt
              </button>
              <button
                type="button"
                onClick={() => setShowPasteFormat((prev) => !prev)}
                aria-expanded={showPasteFormat}
                className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-800 hover:bg-slate-100 transition-colors"
              >
                <ClipboardType className="h-3.5 w-3.5 text-blue-700" aria-hidden="true" />
                Paste Format
              </button>
            </div>
          </div>
        ) : (
          <div className="space-y-3">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <FileCode2 className="h-4 w-4 shrink-0 text-blue-700" aria-hidden="true" />
                  <p className="truncate text-sm font-semibold text-slate-950">{activeFormat.name}</p>
                  <span className="font-mono text-[11px] uppercase text-slate-500">
                    .{activeFormat.kind === 'docx' ? 'docx' : 'txt'}
                  </span>
                </div>
                <p className="mt-0.5 text-xs text-slate-500 tabular-nums">
                  {activeFormat.placeholders.length} placeholder{activeFormat.placeholders.length === 1 ? '' : 's'} detected · strictly fills only these fields
                </p>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => formatFileInputRef.current?.click()}
                  className="text-xs font-medium text-blue-700 hover:text-blue-800 hover:underline whitespace-nowrap"
                >
                  Replace
                </button>
                <span className="text-slate-300" aria-hidden="true">·</span>
                <button
                  type="button"
                  onClick={() => setShowPasteFormat((prev) => !prev)}
                  className="text-xs font-medium text-slate-600 hover:text-slate-900 hover:underline whitespace-nowrap"
                >
                  Paste New
                </button>
                <button
                  type="button"
                  onClick={onClearActiveFormat}
                  aria-label="Deselect active custom format"
                  className="ml-1 rounded p-1 text-slate-400 hover:bg-slate-200/70 hover:text-slate-700"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>

            {/* Compact Detected Placeholder List */}
            <div className="rounded-lg border border-slate-200/80 bg-white px-3 py-2 font-mono text-[11px] text-slate-700 leading-relaxed break-words">
              {activeFormat.placeholders.slice(0, 12).map((tag) => `{${tag}}`).join('  ')}
              {activeFormat.placeholders.length > 12 && (
                <span className="text-slate-400"> +{activeFormat.placeholders.length - 12} more</span>
              )}
            </div>

            {/* Optional Narrowing Within Format's Own Sections */}
            {formatSections.length > 0 && (
              <div
                role="group"
                aria-label="Extraction Target Sections"
                className="space-y-2 pt-1 border-t border-slate-200/70"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-800">
                    <Crosshair className="h-3.5 w-3.5 text-blue-700" aria-hidden="true" />
                    <span>Format Sections to Fill</span>
                  </div>
                  <div className="flex items-center gap-2 text-[11px]">
                    {canTargetActiveTab && (
                      <>
                        <button
                          type="button"
                          onClick={() => onSetTargetSections([activeFormTab])}
                          className={`font-medium transition-colors ${
                            isActiveTabOnly
                              ? 'text-blue-700 underline'
                              : 'text-slate-600 hover:text-blue-700'
                          }`}
                        >
                          Active Tab Only
                        </button>
                        <span className="text-slate-300" aria-hidden="true">·</span>
                      </>
                    )}
                    <button
                      type="button"
                      onClick={() => onSetTargetSections([...formatSections])}
                      className={`font-medium transition-colors ${
                        isAllFormatSectionsTargeted
                          ? 'text-blue-700 underline'
                          : 'text-slate-600 hover:text-blue-700'
                      }`}
                    >
                      All Format Sections
                    </button>
                  </div>
                </div>

                <div className="flex flex-wrap gap-1.5">
                  {formatSections.map((section) => {
                    const selected = targetSections.includes(section);
                    return (
                      <button
                        key={section}
                        type="button"
                        aria-pressed={selected}
                        onClick={() => onToggleTargetSection(section)}
                        className={`inline-flex h-8 items-center gap-1.5 rounded-lg border px-2.5 text-xs font-medium transition-colors whitespace-nowrap ${
                          selected
                            ? 'border-blue-700 bg-white text-blue-800'
                            : 'border-slate-200 bg-slate-100/70 text-slate-500 hover:border-slate-300 hover:text-slate-700'
                        }`}
                      >
                        <span
                          aria-hidden="true"
                          className={`flex h-3.5 w-3.5 items-center justify-center rounded border ${
                            selected
                              ? 'border-blue-700 bg-blue-700 text-white'
                              : 'border-slate-300 bg-white text-transparent'
                          }`}
                        >
                          <Check className="h-2.5 w-2.5" strokeWidth={2.75} />
                        </span>
                        <span>{FORM_SECTION_LABELS[section]}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        )}

        {/* Inline Paste Custom Format Form */}
        {showPasteFormat && (
          <form
            onSubmit={(e) => void handleSavePasted(e)}
            className="mt-2 space-y-2.5 rounded-lg border border-slate-200 bg-white p-3.5"
          >
            <div>
              <label htmlFor="paste-format-name" className="block text-xs font-medium text-slate-700">
                Format Name
              </label>
              <input
                id="paste-format-name"
                type="text"
                value={pasteFormatName}
                onChange={(e) => setPasteFormatName(e.target.value)}
                placeholder="e.g. Client Residence FI Template"
                className="mt-1 h-8 w-full rounded-lg border border-slate-300 px-2.5 text-xs text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none"
              />
            </div>
            <div>
              <label htmlFor="paste-format-body" className="block text-xs font-medium text-slate-700">
                Custom Format Content (use {'{placeholder}'} tags)
              </label>
              <textarea
                id="paste-format-body"
                rows={4}
                value={pasteFormatBody}
                onChange={(e) => setPasteFormatBody(e.target.value)}
                placeholder={'Applicant: {applicant_name}\nAddress: {residence_address}\nRent: {rent_amount}\nBranch Code: {branch_code}'}
                className="mt-1 w-full rounded-lg border border-slate-300 bg-slate-50/50 p-2.5 font-mono text-xs text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:bg-white focus:outline-none"
              />
            </div>
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowPasteFormat(false)}
                className="h-8 rounded-lg border border-slate-200 bg-white px-3 text-xs font-medium text-slate-600 hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={!pasteFormatBody.trim()}
                className="h-8 rounded-lg bg-slate-950 px-3 text-xs font-semibold text-white hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-50"
              >
                Save Custom Format
              </button>
            </div>
          </form>
        )}

        {formatError && (
          <p className="flex items-start gap-1.5 text-xs text-red-700" role="alert">
            <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            <span>{formatError}</span>
          </p>
        )}
      </div>

      {/* Step 2: Paste WhatsApp Notes / Raw Text */}
      <div>
        <div className="mb-1.5 flex items-center justify-between gap-2">
          <label htmlFor="raw-field-notes" className="text-sm font-medium text-slate-900">
            Paste WhatsApp Notes / Raw Text
          </label>
          {rawNotes.trim().length > 0 && (
            <button
              type="button"
              onClick={() => onRawNotesChange('')}
              className="text-xs font-medium text-slate-500 hover:text-slate-900 whitespace-nowrap shrink-0"
            >
              Clear notes
            </button>
          )}
        </div>
        <textarea
          id="raw-field-notes"
          rows={5}
          value={rawNotes}
          onChange={(e) => onRawNotesChange(e.target.value)}
          placeholder="Paste raw WhatsApp updates or field notes in Hindi, Hinglish, or English..."
          className="w-full rounded-lg border border-slate-300 bg-slate-50/50 p-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-600/15"
        />
        <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2">
          <span className="text-[11px] text-slate-500">
            {activeFormat
              ? 'Fills only empty placeholders in your format — existing values stay untouched.'
              : 'Load a custom format above to enable target-only text extraction.'}
          </span>
          <button
            type="button"
            onClick={onExtractFromText}
            disabled={isExtracting || !rawNotes.trim() || !hasAnyExtractionTarget}
            className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-blue-700 bg-white px-3 text-xs font-semibold text-blue-700 hover:bg-blue-50 disabled:cursor-not-allowed disabled:opacity-45 transition-colors whitespace-nowrap shrink-0"
          >
            {isExtracting && extractionMode === 'text-only' ? (
              <>
                <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                Extracting Text...
              </>
            ) : (
              <>
                <FileText className="h-3.5 w-3.5" aria-hidden="true" />
                Extract from Text
              </>
            )}
          </button>
        </div>
      </div>

      {/* Step 3: Upload Photos & Documents Zone + Geo-Tagged Camera */}
      <div className="border-t border-slate-100 pt-4">
        <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
          <span className="text-sm font-medium text-slate-900">Upload Photos &amp; Documents</span>
          <button
            type="button"
            onClick={onOpenGeoCamera}
            className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-800 hover:bg-slate-50 transition-colors whitespace-nowrap"
          >
            <Camera className="h-3.5 w-3.5 text-blue-700" aria-hidden="true" />
            Take Geo-Tagged Photo
          </button>
        </div>

        <div
          onDragOver={(e) => {
            e.preventDefault();
            setIsDragging(true);
          }}
          onDragLeave={() => setIsDragging(false)}
          onDrop={handleDrop}
          className={`flex flex-col items-center justify-center rounded-xl border border-dashed px-4 py-5 text-center transition-colors ${
            isDragging
              ? 'border-blue-600 bg-blue-50/50'
              : 'border-slate-300 bg-slate-50/50 hover:border-slate-400'
          }`}
        >
          <Upload className="h-5 w-5 text-slate-500" aria-hidden="true" />
          <p className="mt-1.5 text-xs sm:text-sm font-medium text-slate-800">
            Drag &amp; drop KYC docs, utility bills, bank statements, or site photos
          </p>
          <p className="mt-0.5 text-xs text-slate-500">
            Images are auto-compressed to ~150 KB for fast export.
          </p>
          <input
            ref={fileInputRef}
            type="file"
            multiple
            accept="image/*,application/pdf"
            tabIndex={-1}
            aria-hidden="true"
            onChange={(e) => {
              if (e.target.files) {
                void processFiles(e.target.files);
                e.target.value = '';
              }
            }}
            className="sr-only"
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="mt-3 rounded-lg border border-slate-300 bg-white px-3.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            Browse Files
          </button>
        </div>

        {uploadError && (
          <p className="mt-2 flex items-center gap-1.5 text-xs text-red-700" role="alert">
            <AlertCircle className="h-3.5 w-3.5 shrink-0" />
            {uploadError}
          </p>
        )}
      </div>

      {/* Primary AI Extraction CTA */}
      <div className="space-y-2.5">
        <button
          type="button"
          onClick={onAutoExtract}
          disabled={isExtracting || !hasAnyExtractionTarget}
          className="flex h-11 w-full items-center justify-center gap-2 rounded-lg bg-blue-700 px-4 text-sm font-semibold text-white hover:bg-blue-800 disabled:cursor-not-allowed disabled:opacity-45 transition-colors"
        >
          {isExtracting && extractionMode === 'combined' ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              Extracting into Format Fields...
            </>
          ) : (
            <>
              <Sparkles className="h-4 w-4" aria-hidden="true" />
              Auto-Extract &amp; Fill Format Fields
            </>
          )}
        </button>

        {extractionSummary && (
          <div className="flex items-start gap-2 rounded-lg border border-emerald-200 bg-emerald-50/70 px-3 py-2.5 text-xs text-emerald-900">
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700" aria-hidden="true" />
            <span>{extractionSummary}</span>
          </div>
        )}

        {extractionError && (
          <div
            className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2.5 text-xs text-red-800"
            role="alert"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" aria-hidden="true" />
            <span>{extractionError}</span>
          </div>
        )}
      </div>

      {/* Attached Evidence List */}
      {attachments.length > 0 && (
        <div className="space-y-3 border-t border-slate-100 pt-4">
          <div className="flex flex-wrap items-center justify-between gap-1 text-xs text-slate-500">
            <span className="font-semibold text-slate-700">
              Attached Evidence ({selectedFileCount}/{attachments.length} selected for AI)
            </span>
            <span className="tabular-nums">
              {sitePhotos.length} Site Photos · {docFiles.length} KYC / Docs
            </span>
          </div>

          <ul className="space-y-2.5" data-testid="attachments-list">
            {attachments.map((item) => {
              const isImage = item.mimeType.startsWith('image/');
              const isSelected = selectedIdSet.has(item.id);
              return (
                <li
                  key={item.id}
                  className={`flex items-start gap-2.5 rounded-lg border p-2.5 transition-colors ${
                    isSelected
                      ? 'border-slate-200 bg-slate-50/50'
                      : 'border-slate-200/70 bg-slate-50/30 opacity-75'
                  }`}
                >
                  <label className="mt-1 flex cursor-pointer items-center shrink-0" title="Include this file in AI extraction">
                    <input
                      type="checkbox"
                      checked={isSelected}
                      onChange={() => onToggleAttachmentSelection(item.id)}
                      aria-label={`Include ${item.name} in AI extraction`}
                      className="h-4 w-4 rounded border-slate-300 text-blue-700 focus:ring-blue-600"
                    />
                  </label>

                  {isImage ? (
                    <img
                      src={item.dataUrl}
                      alt={item.name}
                      referrerPolicy="no-referrer"
                      className="h-14 w-18 shrink-0 rounded-md border border-slate-200 object-cover bg-slate-200"
                    />
                  ) : (
                    <div className="flex h-14 w-18 shrink-0 items-center justify-center rounded-md border border-slate-200 bg-white text-slate-500">
                      <FileText className="h-6 w-6" aria-hidden="true" />
                    </div>
                  )}

                  <div className="min-w-0 flex-1">
                    <div className="flex items-start justify-between gap-2">
                      <p className="truncate text-xs font-medium text-slate-900" title={item.name}>
                        {item.name}
                      </p>
                      <button
                        type="button"
                        onClick={() => onRemoveAttachment(item.id)}
                        aria-label={`Remove ${item.name}`}
                        className="rounded p-1 text-slate-400 hover:bg-slate-200/70 hover:text-red-700"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>

                    <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] text-slate-500 tabular-nums">
                      <span>{formatBytes(item.sizeBytes)}</span>
                      {item.geo && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="inline-flex items-center gap-1 font-mono text-blue-700">
                            <MapPin className="h-3 w-3" aria-hidden="true" />
                            {item.geo.latitude.toFixed(4)}, {item.geo.longitude.toFixed(4)}
                          </span>
                        </>
                      )}
                      {item.aiSummary && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="text-slate-600">{item.aiSummary}</span>
                        </>
                      )}
                    </div>

                    <div className="mt-1.5">
                      <select
                        aria-label={`Category for ${item.name}`}
                        value={item.category}
                        onChange={(e) =>
                          onUpdateAttachmentCategory(item.id, e.target.value as AttachmentCategory)
                        }
                        className="h-7 rounded border border-slate-300 bg-white px-2 text-[11px] font-medium text-slate-700 focus:border-blue-600 focus:outline-none"
                      >
                        {CATEGORY_OPTIONS.map((opt) => (
                          <option key={opt.value} value={opt.value}>
                            {opt.label}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </section>
  );
};
