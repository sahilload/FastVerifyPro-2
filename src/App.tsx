import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { WifiOff } from 'lucide-react';
import { DraftsDrawer } from './components/DraftsDrawer';
import { GeoCameraModal } from './components/GeoCameraModal';
import { QuickActionsUtilityBar } from './components/QuickActionsUtilityBar';
import { SettingsModal } from './components/SettingsModal';
import { SmartInputPanel } from './components/SmartInputPanel';
import { TopNavBar } from './components/TopNavBar';
import { VerificationFormPanel } from './components/VerificationFormPanel';
import { createEmptyReport } from './data/bankTemplates';
import { useOnlineStatus } from './hooks/usePWAInstall';
import {
  AppSettings,
  AttachmentCategory,
  CustomFormatTemplate,
  DraftRecord,
  FiReportData,
  FormSectionKey,
  UploadedAttachment,
} from './types/fiReport';
import {
  extractPlaceholdersFromDocxBase64,
  extractPlaceholdersFromText,
  renderCustomTextFormat,
  resolveFormatScope,
} from './utils/customFormatParser';
import {
  fillDocxReportBuffer,
  selectSitePhotosForAnnexure,
  triggerFileDownload,
} from './utils/docxEngine';
import {
  ExtractedReportPayload,
  FORM_SECTION_LABELS,
  mergeExtractedReport,
} from './utils/extractionMerge';
import { stripDataUrlPrefix } from './utils/imageWatermark';
import {
  deleteCustomFormat,
  deleteOfflineDraft,
  getActiveCustomFormatId,
  getActiveDraftId,
  listCustomFormats,
  listOfflineDrafts,
  loadSettings,
  saveCustomFormat,
  saveDraftOffline,
  saveSettings,
  setActiveCustomFormatId,
} from './utils/offlineDb';
import { generateCustomFormatPdfReport } from './utils/pdfEngine';
import { QuickActionId, toggleQuickAction } from './utils/quickActions';
import { buildTemplateData, validateFiReport } from './utils/validation';

function newDraftId(): string {
  return `draft_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
}

function newFormatId(): string {
  return `fmt_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
}

function deriveTemplateName(fileName: string): string {
  return fileName.replace(/\.(docx|txt)$/i, '').replace(/[_-]+/g, ' ').trim() || 'Custom Format';
}

const VALID_CATEGORIES: Set<string> = new Set([
  'ID_DOCUMENT',
  'RESIDENCE_PHOTO',
  'BUSINESS_PHOTO',
  'UTILITY_BILL',
  'BANK_ITR_DOC',
  'OTHER',
]);

export default function App() {
  const isOnline = useOnlineStatus();
  const [settings, setSettings] = useState<AppSettings>(() => loadSettings());
  const [draftId, setDraftId] = useState<string>(() => newDraftId());
  const [rawNotes, setRawNotes] = useState<string>('');
  const [report, setReport] = useState<FiReportData>(() =>
    createEmptyReport(loadSettings().defaultVerifierName, loadSettings().defaultSupervisorName),
  );
  const [attachments, setAttachments] = useState<UploadedAttachment[]>([]);
  const [selectedAttachmentIds, setSelectedAttachmentIds] = useState<string[]>([]);

  const [customFormats, setCustomFormats] = useState<CustomFormatTemplate[]>([]);
  const [activeFormatId, setActiveFormatId] = useState<string | null>(null);
  const [formatError, setFormatError] = useState<string | null>(null);

  const [activeFormTab, setActiveFormTab] = useState<FormSectionKey>('general');
  const [targetSections, setTargetSections] = useState<FormSectionKey[]>([]);

  const [drafts, setDrafts] = useState<DraftRecord[]>([]);
  const [lastSavedText, setLastSavedText] = useState<string | null>(null);
  const [hydrated, setHydrated] = useState(false);

  const [isGeoCameraOpen, setIsGeoCameraOpen] = useState(false);
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [isDraftsOpen, setIsDraftsOpen] = useState(false);

  const [isExtracting, setIsExtracting] = useState(false);
  const [extractionMode, setExtractionMode] = useState<'text-only' | 'combined' | null>(null);
  const [extractionError, setExtractionError] = useState<string | null>(null);
  const [extractionSummary, setExtractionSummary] = useState<string | null>(null);

  const [showValidation, setShowValidation] = useState(false);
  const [exportNotice, setExportNotice] = useState<string | null>(null);

  const activeFormat = useMemo(
    () => customFormats.find((f) => f.id === activeFormatId) ?? null,
    [customFormats, activeFormatId],
  );

  const templateScope = useMemo(
    () => (activeFormat ? resolveFormatScope(activeFormat.placeholders) : null),
    [activeFormat],
  );

  const validationErrors = useMemo(
    () => validateFiReport(report, templateScope ? templateScope.targetFields : undefined),
    [report, templateScope],
  );

  const sitePhotos = useMemo(() => selectSitePhotosForAnnexure(attachments), [attachments]);

  const hydratedRef = useRef(false);
  const reportRef = useRef(report);
  reportRef.current = report;

  // Keep targetSections strictly synchronized with the user's active custom format
  useEffect(() => {
    if (!templateScope) {
      setTargetSections([]);
      return;
    }
    setTargetSections(templateScope.targetSections);
    if (templateScope.targetSections.length > 0 && !templateScope.targetSections.includes(activeFormTab)) {
      setActiveFormTab(templateScope.targetSections[0]);
    }
  }, [activeFormatId, templateScope]);

  // Hydrate drafts and user-provided custom formats from IndexedDB
  useEffect(() => {
    let active = true;
    async function hydrate() {
      const [savedDrafts, savedFormats] = await Promise.all([
        listOfflineDrafts(),
        listCustomFormats(),
      ]);
      if (!active) return;

      setDrafts(savedDrafts);
      setCustomFormats(savedFormats);

      const savedFormatId = getActiveCustomFormatId();
      if (savedFormatId && savedFormats.some((f) => f.id === savedFormatId)) {
        setActiveFormatId(savedFormatId);
      }

      const lastId = getActiveDraftId();
      const target = savedDrafts.find((d) => d.id === lastId) ?? savedDrafts[0];
      if (target) {
        const hydratedAttachments = target.attachments ?? [];
        setDraftId(target.id);
        setRawNotes(target.rawNotes);
        setReport({
          ...createEmptyReport(),
          ...target.report,
          customFields: target.report?.customFields ?? {},
        });
        setAttachments(hydratedAttachments);
        setSelectedAttachmentIds(hydratedAttachments.map((a) => a.id));
        if (target.customFormatId && savedFormats.some((f) => f.id === target.customFormatId)) {
          setActiveFormatId(target.customFormatId);
        }
        setLastSavedText(
          `Saved ${new Date(target.updatedAt).toLocaleTimeString('en-IN', {
            hour: '2-digit',
            minute: '2-digit',
          })}`,
        );
      }

      hydratedRef.current = true;
      setHydrated(true);
    }

    void hydrate();
    return () => {
      active = false;
    };
  }, []);

  const persistCurrentDraft = useCallback(async () => {
    const title =
      report.general.applicantName.trim() ||
      report.business.firmName.trim() ||
      report.caseReferenceNo.trim() ||
      activeFormat?.name ||
      'Untitled FI Report';

    const record: DraftRecord = {
      id: draftId,
      title,
      customFormatId: activeFormatId,
      rawNotes,
      report,
      attachments,
      updatedAt: new Date().toISOString(),
      syncStatus: isOnline ? 'synced' : 'saved-offline',
    };

    await saveDraftOffline(record);
    const updatedList = await listOfflineDrafts();
    setDrafts(updatedList);
    setLastSavedText(
      `Saved ${new Date(record.updatedAt).toLocaleTimeString('en-IN', {
        hour: '2-digit',
        minute: '2-digit',
      })}`,
    );
  }, [activeFormat?.name, activeFormatId, attachments, draftId, isOnline, rawNotes, report]);

  // Debounced auto-save when user enters real content
  useEffect(() => {
    if (!hydrated || !hydratedRef.current) return;
    const hasCustomValues = Object.values(report.customFields ?? {}).some((v) => v.trim().length > 0);
    const hasContent =
      rawNotes.trim().length > 0 ||
      report.general.applicantName.trim().length > 0 ||
      report.residence.fullAddress.trim().length > 0 ||
      hasCustomValues ||
      attachments.length > 0;
    if (!hasContent) return;

    const timer = window.setTimeout(() => {
      void persistCurrentDraft();
    }, 900);
    return () => window.clearTimeout(timer);
  }, [activeFormatId, attachments, hydrated, persistCurrentDraft, rawNotes, report]);

  const handleSelectFormat = (id: string | null) => {
    setActiveFormatId(id);
    setActiveCustomFormatId(id);
    setFormatError(null);
    setExtractionError(null);
    setExportNotice(null);
    setShowValidation(false);
  };

  const handleUploadFormatFile = (file: File) => {
    setFormatError(null);
    setExportNotice(null);
    const lower = file.name.toLowerCase();
    const isDocx = lower.endsWith('.docx');
    const isTxt = lower.endsWith('.txt') || file.type === 'text/plain';

    if (!isDocx && !isTxt) {
      setFormatError('Unsupported format file. Upload a .docx Word template or a .txt text format containing {placeholders}.');
      return;
    }

    if (isTxt) {
      const reader = new FileReader();
      reader.onload = async () => {
        try {
          const textTemplate = String(reader.result ?? '');
          const placeholders = extractPlaceholdersFromText(textTemplate);
          if (placeholders.length === 0) {
            setFormatError(
              `No {placeholder} tags were found in "${file.name}". Include tags like {applicant_name} or {residence_address}.`,
            );
            return;
          }
          const now = new Date().toISOString();
          const tpl: CustomFormatTemplate = {
            id: newFormatId(),
            name: deriveTemplateName(file.name),
            kind: 'text',
            fileName: file.name,
            textTemplate,
            placeholders,
            sizeBytes: file.size,
            createdAt: now,
            updatedAt: now,
          };
          await saveCustomFormat(tpl);
          const all = await listCustomFormats();
          setCustomFormats(all);
          handleSelectFormat(tpl.id);
          setExportNotice(
            `Loaded custom text format "${tpl.name}" (${placeholders.length} placeholder${placeholders.length === 1 ? '' : 's'}).`,
          );
        } catch (err) {
          setFormatError(err instanceof Error ? err.message : `Could not parse "${file.name}".`);
        }
      };
      reader.readAsText(file);
      return;
    }

    const reader = new FileReader();
    reader.onload = async () => {
      try {
        const dataUrl = String(reader.result ?? '');
        const docxBase64 = stripDataUrlPrefix(dataUrl);
        const placeholders = extractPlaceholdersFromDocxBase64(docxBase64);
        if (placeholders.length === 0) {
          setFormatError(
            `No {placeholder} tags were detected inside "${file.name}". Add tags like {applicant_name} to your .docx template and upload again.`,
          );
          return;
        }
        const now = new Date().toISOString();
        const tpl: CustomFormatTemplate = {
          id: newFormatId(),
          name: deriveTemplateName(file.name),
          kind: 'docx',
          fileName: file.name,
          docxBase64,
          placeholders,
          sizeBytes: file.size,
          createdAt: now,
          updatedAt: now,
        };
        await saveCustomFormat(tpl);
        const all = await listCustomFormats();
        setCustomFormats(all);
        handleSelectFormat(tpl.id);
        setExportNotice(
          `Loaded custom Word format "${tpl.name}" (${placeholders.length} placeholder${placeholders.length === 1 ? '' : 's'}).`,
        );
      } catch (err) {
        setFormatError(
          err instanceof Error
            ? `Could not parse "${file.name}": ${err.message}`
            : `Invalid .docx archive "${file.name}".`,
        );
      }
    };
    reader.readAsDataURL(file);
  };

  const handleSavePastedFormat = async (name: string, textTemplate: string): Promise<boolean> => {
    setFormatError(null);
    setExportNotice(null);
    const placeholders = extractPlaceholdersFromText(textTemplate);
    if (placeholders.length === 0) {
      setFormatError(
        'No {placeholder} tags found in your pasted format. Wrap fields in curly braces, e.g. {applicant_name} or {branch_code}.',
      );
      return false;
    }

    const safeFileName = `${name.replace(/[^a-zA-Z0-9]+/g, '_').replace(/^_|_$/g, '') || 'custom_format'}.txt`;
    const now = new Date().toISOString();
    const tpl: CustomFormatTemplate = {
      id: newFormatId(),
      name,
      kind: 'text',
      fileName: safeFileName,
      textTemplate,
      placeholders,
      sizeBytes: new Blob([textTemplate]).size,
      createdAt: now,
      updatedAt: now,
    };
    await saveCustomFormat(tpl);
    const all = await listCustomFormats();
    setCustomFormats(all);
    handleSelectFormat(tpl.id);
    setExportNotice(
      `Saved custom format "${tpl.name}" (${placeholders.length} placeholder${placeholders.length === 1 ? '' : 's'}).`,
    );
    return true;
  };

  const handleDeleteFormat = async (id: string) => {
    await deleteCustomFormat(id);
    const all = await listCustomFormats();
    setCustomFormats(all);
    if (activeFormatId === id) {
      handleSelectFormat(null);
    }
  };

  const handleSaveSettings = (next: AppSettings) => {
    setSettings(next);
    saveSettings(next);
    setReport((prev) => ({
      ...prev,
      verifierName: prev.verifierName || next.defaultVerifierName,
      residence: {
        ...prev.residence,
        supervisorName: prev.residence.supervisorName || next.defaultSupervisorName,
      },
    }));
  };

  const handleSelectDraft = (draft: DraftRecord) => {
    const nextAttachments = draft.attachments ?? [];
    setDraftId(draft.id);
    setRawNotes(draft.rawNotes);
    setReport({
      ...createEmptyReport(),
      ...draft.report,
      customFields: draft.report?.customFields ?? {},
    });
    setAttachments(nextAttachments);
    setSelectedAttachmentIds(nextAttachments.map((a) => a.id));
    if (draft.customFormatId && customFormats.some((f) => f.id === draft.customFormatId)) {
      handleSelectFormat(draft.customFormatId);
    }
    setShowValidation(false);
    setExtractionError(null);
    setExtractionSummary(null);
    setExportNotice(null);
  };

  const handleDeleteDraft = async (id: string) => {
    await deleteOfflineDraft(id);
    const updated = await listOfflineDrafts();
    setDrafts(updated);
    if (id === draftId) {
      setDraftId(newDraftId());
      setRawNotes('');
      setAttachments([]);
      setSelectedAttachmentIds([]);
      setReport(createEmptyReport(settings.defaultVerifierName, settings.defaultSupervisorName));
      setShowValidation(false);
    }
  };

  const handleCreateNewDraft = () => {
    setDraftId(newDraftId());
    setRawNotes('');
    setAttachments([]);
    setSelectedAttachmentIds([]);
    setReport(createEmptyReport(settings.defaultVerifierName, settings.defaultSupervisorName));
    setShowValidation(false);
    setExtractionError(null);
    setExtractionSummary(null);
    setExportNotice(null);
  };

  const handleAddAttachments = (items: UploadedAttachment[]) => {
    setAttachments((prev) => [...prev, ...items]);
    setSelectedAttachmentIds((prev) => [...prev, ...items.map((item) => item.id)]);
  };

  const handleRemoveAttachment = (id: string) => {
    setAttachments((prev) => prev.filter((a) => a.id !== id));
    setSelectedAttachmentIds((prev) => prev.filter((itemId) => itemId !== id));
  };

  const handleToggleAttachmentSelection = (id: string) => {
    setSelectedAttachmentIds((prev) =>
      prev.includes(id) ? prev.filter((itemId) => itemId !== id) : [...prev, id],
    );
  };

  const handleToggleTargetSection = (section: FormSectionKey) => {
    if (!templateScope || !templateScope.targetSections.includes(section)) return;
    setTargetSections((prev) =>
      prev.includes(section) ? prev.filter((s) => s !== section) : [...prev, section],
    );
  };

  const handleUpdateCustomField = (key: string, value: string) => {
    setReport((prev) => ({
      ...prev,
      customFields: {
        ...(prev.customFields ?? {}),
        [key]: value,
      },
    }));
  };

  const runExtraction = async (mode: 'text-only' | 'combined') => {
    setExtractionError(null);
    setExtractionSummary(null);

    if (!activeFormat || !templateScope) {
      setExtractionError(
        'Upload or paste your custom format first so extraction targets only your template placeholders.',
      );
      return;
    }

    if (!isOnline) {
      setExtractionError('You are currently offline. Your draft is saved locally — reconnect to run Gemini AI extraction.');
      return;
    }

    const activeSectionSet = new Set(targetSections);
    const scopedTargetFields = templateScope.targetFields.filter((dottedKey) => {
      if (dottedKey.startsWith('meta.')) return true;
      const [section] = dottedKey.split('.') as [FormSectionKey];
      return activeSectionSet.has(section);
    });
    const scopedCustomPlaceholders = [...templateScope.customPlaceholders];

    if (scopedTargetFields.length === 0 && scopedCustomPlaceholders.length === 0) {
      setExtractionError('Select at least one section from your custom format before running extraction.');
      return;
    }

    const selectedIdSet = new Set(selectedAttachmentIds);
    const chosenAttachments = attachments.filter((a) => selectedIdSet.has(a.id));

    if (mode === 'text-only' && !rawNotes.trim()) {
      setExtractionError('Paste WhatsApp notes or raw text before running Extract from Text.');
      return;
    }

    if (mode === 'combined' && !rawNotes.trim() && chosenAttachments.length === 0) {
      setExtractionError('Paste WhatsApp notes or select at least one uploaded document/photo before running AI extraction.');
      return;
    }

    const activeTargets = [...targetSections];

    setIsExtracting(true);
    setExtractionMode(mode);
    try {
      const payloadAttachments =
        mode === 'text-only'
          ? []
          : chosenAttachments.map((a) => ({
              id: a.id,
              name: a.name,
              mimeType: a.mimeType,
              base64Data: stripDataUrlPrefix(a.dataUrl),
            }));

      const response = await fetch('/api/extract', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mode,
          rawNotes,
          formatName: activeFormat.name,
          formatPlaceholders: activeFormat.placeholders,
          targetSections: activeTargets,
          targetFields: scopedTargetFields,
          customPlaceholders: scopedCustomPlaceholders,
          attachments: payloadAttachments,
        }),
      });

      const payload = (await response.json()) as {
        error?: string;
        model?: string;
        data?: ExtractedReportPayload;
      };

      if (!response.ok || !payload.data) {
        setExtractionError(payload.error || 'AI extraction request failed. Please try again.');
        return;
      }

      const extracted = payload.data;

      // 1. Update classifications ONLY for attachments explicitly selected in this extraction
      let classifiedCount = 0;
      if (
        mode === 'combined' &&
        payloadAttachments.length > 0 &&
        Array.isArray(extracted.documentClassifications) &&
        extracted.documentClassifications.length > 0
      ) {
        const sentIds = new Set(payloadAttachments.map((a) => a.id));
        const classMap = new Map(
          extracted.documentClassifications
            .filter((c) => sentIds.has(c.id))
            .map((c) => [c.id, c]),
        );
        classifiedCount = payloadAttachments.filter((item) => classMap.has(item.id)).length;
        setAttachments((prev) =>
          prev.map((item) => {
            const match = classMap.get(item.id);
            if (!match) return item;
            const safeCat = VALID_CATEGORIES.has(match.category)
              ? (match.category as AttachmentCategory)
              : item.category;
            return {
              ...item,
              category: safeCat,
              aiSummary: match.summary || item.aiSummary,
            };
          }),
        );
      }

      // 2. Strictly merge ONLY placeholders/fields present in the user's custom format
      const mergeResult = mergeExtractedReport(reportRef.current, extracted, {
        targetSections: activeTargets,
        targetFields: scopedTargetFields,
        customPlaceholders: scopedCustomPlaceholders,
      });
      setReport(mergeResult.mergedReport);

      const sourceLabel =
        mode === 'text-only'
          ? 'WhatsApp text'
          : rawNotes.trim() && payloadAttachments.length > 0
            ? `WhatsApp text + ${payloadAttachments.length} file(s)`
            : payloadAttachments.length > 0
              ? `${payloadAttachments.length} selected file(s)`
              : 'WhatsApp text';

      const scopeParts: string[] = [];
      if (activeTargets.length > 0) {
        scopeParts.push(activeTargets.map((s) => FORM_SECTION_LABELS[s]).join(', '));
      }
      if (scopedCustomPlaceholders.length > 0) {
        scopeParts.push(`${scopedCustomPlaceholders.length} custom tag(s)`);
      }

      const preservedNote =
        mergeResult.preservedFieldCount > 0
          ? ` · preserved ${mergeResult.preservedFieldCount} filled field(s)`
          : '';
      const isolatedNote =
        mergeResult.skippedUntargetedCount > 0
          ? ` · ignored ${mergeResult.skippedUntargetedCount} out-of-format field(s)`
          : '';
      const classifiedNote = classifiedCount > 0 ? ` · classified ${classifiedCount} file(s)` : '';

      setExtractionSummary(
        `Filled ${mergeResult.filledFieldCount} empty format field(s) [${scopeParts.join(' + ')}] from ${sourceLabel} (${payload.model ?? 'gemini-4-hydrogen'}${preservedNote}${isolatedNote}${classifiedNote}).`,
      );
    } catch (err) {
      setExtractionError(
        err instanceof Error ? err.message : 'Network error while contacting extraction server.',
      );
    } finally {
      setIsExtracting(false);
      setExtractionMode(null);
    }
  };

  const handleExportPrimaryFormat = () => {
    setExportNotice(null);
    if (!activeFormat || !templateScope) {
      setExportNotice('Upload or paste your custom format before exporting.');
      return;
    }

    const errors = validateFiReport(report, templateScope.targetFields);
    if (errors.length > 0) {
      setShowValidation(true);
      return;
    }

    const safeBase = (activeFormat.name || 'Custom_Format')
      .replace(/[^a-zA-Z0-9]+/g, '_')
      .replace(/^_|_$/g, '');
    const safeApplicant = (report.general.applicantName || '')
      .replace(/[^a-zA-Z0-9]+/g, '_')
      .replace(/^_|_$/g, '');

    try {
      if (activeFormat.kind === 'text') {
        const filledText = renderCustomTextFormat(
          activeFormat.textTemplate ?? '',
          buildTemplateData(report, activeFormat.name),
        );
        const fileName = safeApplicant ? `${safeBase}_${safeApplicant}.txt` : `${safeBase}_Filled.txt`;
        triggerFileDownload(filledText, fileName, 'text/plain;charset=utf-8');
        setExportNotice(`Generated ${fileName} using your custom text format.`);
        return;
      }

      const buffer = fillDocxReportBuffer({
        customTemplateBase64: activeFormat.docxBase64 ?? '',
        formatName: activeFormat.name,
        report,
        attachments,
      });
      const fileName = safeApplicant ? `${safeBase}_${safeApplicant}.docx` : `${safeBase}_Filled.docx`;
      triggerFileDownload(
        buffer as BlobPart,
        fileName,
        'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      );
      setExportNotice(
        sitePhotos.length > 0
          ? `Generated ${fileName} with ${sitePhotos.length} geo-tagged photo(s) in 2x2 grid.`
          : `Generated ${fileName} using your custom Word format.`,
      );
    } catch (err) {
      setExportNotice(
        `Could not export custom format: ${err instanceof Error ? err.message : 'Invalid template syntax.'}`,
      );
    }
  };

  const handleExportPdf = () => {
    setExportNotice(null);
    if (!activeFormat || !templateScope) {
      setExportNotice('Upload or paste your custom format before exporting PDF.');
      return;
    }

    const errors = validateFiReport(report, templateScope.targetFields);
    if (errors.length > 0) {
      setShowValidation(true);
      return;
    }

    try {
      generateCustomFormatPdfReport({
        format: activeFormat,
        report,
        attachments,
      });
      setExportNotice(
        sitePhotos.length > 0
          ? `Generated PDF from "${activeFormat.name}" with ${sitePhotos.length} geo-tagged photo(s).`
          : `Generated PDF from "${activeFormat.name}" strictly using your template fields.`,
      );
    } catch (err) {
      setExportNotice(
        `Could not generate PDF: ${err instanceof Error ? err.message : 'Unexpected PDF export error.'}`,
      );
    }
  };

  return (
    <div className="min-h-screen bg-[#F6F8FB] text-slate-900">
      <TopNavBar
        customFormats={customFormats}
        activeFormatId={activeFormatId}
        onSelectFormat={handleSelectFormat}
        onUploadFormatFile={handleUploadFormatFile}
        draftCount={drafts.length}
        lastSavedText={lastSavedText}
        onOpenDrafts={() => setIsDraftsOpen(true)}
        onOpenSettings={() => setIsSettingsOpen(true)}
      />

      <main className="mx-auto max-w-[1440px] px-4 py-6 pb-24 sm:px-6">
        <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12">
          {/* Left Panel — Custom Format Gate + Smart Input */}
          <div className="lg:col-span-5">
            <SmartInputPanel
              activeFormat={activeFormat}
              templateScope={templateScope}
              formatError={formatError}
              onUploadFormatFile={handleUploadFormatFile}
              onSavePastedFormat={handleSavePastedFormat}
              onClearActiveFormat={() => handleSelectFormat(null)}
              rawNotes={rawNotes}
              onRawNotesChange={setRawNotes}
              attachments={attachments}
              selectedAttachmentIds={selectedAttachmentIds}
              onToggleAttachmentSelection={handleToggleAttachmentSelection}
              onAddAttachments={handleAddAttachments}
              onUpdateAttachmentCategory={(id, category) =>
                setAttachments((prev) => prev.map((a) => (a.id === id ? { ...a, category } : a)))
              }
              onRemoveAttachment={handleRemoveAttachment}
              targetSections={targetSections}
              activeFormTab={activeFormTab}
              onToggleTargetSection={handleToggleTargetSection}
              onSetTargetSections={setTargetSections}
              onOpenGeoCamera={() => setIsGeoCameraOpen(true)}
              onExtractFromText={() => void runExtraction('text-only')}
              onAutoExtract={() => void runExtraction('combined')}
              isExtracting={isExtracting}
              extractionMode={extractionMode}
              extractionError={extractionError}
              extractionSummary={extractionSummary}
            />
          </div>

          {/* Right Panel — Editable Verification Form & Custom-Format Export */}
          <div className="lg:col-span-7">
            <VerificationFormPanel
              report={report}
              onChangeReport={setReport}
              activeFormat={activeFormat}
              templateScope={templateScope}
              sitePhotoCount={sitePhotos.length}
              validationErrors={validationErrors}
              showValidation={showValidation}
              onValidateNow={() => setShowValidation(true)}
              onSaveDraft={() => void persistCurrentDraft()}
              onUploadFormatFile={handleUploadFormatFile}
              onExportPrimaryFormat={handleExportPrimaryFormat}
              onExportPdf={handleExportPdf}
              onUpdateCustomField={handleUpdateCustomField}
              exportNotice={exportNotice}
              activeTab={activeFormTab}
              onActiveTabChange={setActiveFormTab}
            />
          </div>
        </div>
      </main>

      {/* Compact Collapsible Bottom Utility Bar for Quick Actions */}
      <QuickActionsUtilityBar
        report={report}
        onToggleQuickAction={(id: QuickActionId) =>
          setReport((prev) => toggleQuickAction(prev, id))
        }
      />

      <GeoCameraModal
        isOpen={isGeoCameraOpen}
        defaultAddress={report.residence.fullAddress || settings.branchCity}
        onClose={() => setIsGeoCameraOpen(false)}
        onCaptured={(photo) => handleAddAttachments([photo])}
      />

      <SettingsModal
        isOpen={isSettingsOpen}
        onClose={() => setIsSettingsOpen(false)}
        settings={settings}
        onSaveSettings={handleSaveSettings}
        customFormats={customFormats}
        activeFormatId={activeFormatId}
        onSelectFormat={handleSelectFormat}
        onUploadFormatFile={handleUploadFormatFile}
        onDeleteFormat={(id) => void handleDeleteFormat(id)}
      />

      <DraftsDrawer
        isOpen={isDraftsOpen}
        onClose={() => setIsDraftsOpen(false)}
        drafts={drafts}
        customFormats={customFormats}
        activeDraftId={draftId}
        onSelectDraft={handleSelectDraft}
        onDeleteDraft={(id) => void handleDeleteDraft(id)}
        onCreateNewDraft={handleCreateNewDraft}
      />

      {!isOnline && (
        <div
          role="status"
          className="fixed bottom-16 left-4 z-40 flex items-center gap-2 rounded-lg bg-amber-600 px-3.5 py-2 text-xs font-medium text-white shadow-lg"
        >
          <WifiOff className="h-3.5 w-3.5" aria-hidden="true" />
          Offline Mode — Drafts and photos are saved locally in IndexedDB.
        </div>
      )}
    </div>
  );
}
