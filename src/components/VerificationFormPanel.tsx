import React, { useRef, useState } from 'react';
import {
  AlertTriangle,
  Building2,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  FileCode2,
  FileDown,
  FileSpreadsheet,
  FileUp,
  Home,
  Landmark,
  Save,
  UserCheck,
} from 'lucide-react';
import { ASSET_OPTIONS } from '../data/bankTemplates';
import {
  CustomFormatTemplate,
  FieldValidationError,
  FiReportData,
  FormSectionKey,
  ItrRecord,
} from '../types/fiReport';
import { formatPlaceholderLabel, ResolvedFormatScope } from '../utils/customFormatParser';
import {
  countErrorsBySection,
  extractAadhaarLast4,
  formatBankingRemarks,
  formatPan,
  getFieldError,
  maskAadhaar,
} from '../utils/validation';

interface VerificationFormPanelProps {
  report: FiReportData;
  onChangeReport: (updater: (prev: FiReportData) => FiReportData) => void;
  activeFormat: CustomFormatTemplate | null;
  templateScope: ResolvedFormatScope | null;
  sitePhotoCount: number;
  validationErrors: FieldValidationError[];
  showValidation: boolean;
  onValidateNow: () => void;
  onSaveDraft: () => void;
  onUploadFormatFile: (file: File) => void;
  onExportPrimaryFormat: () => void;
  onExportPdf: () => void;
  onUpdateCustomField: (key: string, value: string) => void;
  exportNotice: string | null;
  activeTab?: FormSectionKey;
  onActiveTabChange?: (tab: FormSectionKey) => void;
}

const SECTION_TABS: Array<{
  key: FormSectionKey;
  label: string;
  shortLabel: string;
  icon: React.FC<{ className?: string }>;
}> = [
  { key: 'general', label: 'General Details', shortLabel: 'General', icon: UserCheck },
  { key: 'residence', label: 'Residence Verification', shortLabel: 'Residence', icon: Home },
  { key: 'business', label: 'Business / Employment', shortLabel: 'Business', icon: Building2 },
  { key: 'bankItr', label: 'Bank & ITR Verification', shortLabel: 'Bank & ITR', icon: Landmark },
];

export const VerificationFormPanel: React.FC<VerificationFormPanelProps> = ({
  report,
  onChangeReport,
  activeFormat,
  templateScope,
  sitePhotoCount,
  validationErrors,
  showValidation,
  onValidateNow,
  onSaveDraft,
  onUploadFormatFile,
  onExportPrimaryFormat,
  onExportPdf,
  onUpdateCustomField,
  exportNotice,
  activeTab: controlledActiveTab,
  onActiveTabChange,
}) => {
  const [internalActiveTab, setInternalActiveTab] = useState<FormSectionKey>('general');
  const activeTab = controlledActiveTab ?? internalActiveTab;
  const setActiveTab = (tab: FormSectionKey) => {
    setInternalActiveTab(tab);
    onActiveTabChange?.(tab);
  };
  const [expandedAll, setExpandedAll] = useState<boolean>(false);
  const [collapsedMap, setCollapsedMap] = useState<Record<FormSectionKey, boolean>>({
    general: false,
    residence: false,
    business: false,
    bankItr: false,
  });
  const formatFileRef = useRef<HTMLInputElement | null>(null);

  const sectionErrorCounts = showValidation
    ? countErrorsBySection(validationErrors)
    : { general: 0, residence: 0, business: 0, bankItr: 0 };

  const totalErrors = showValidation ? validationErrors.length : 0;
  const targetFieldSet = new Set(templateScope?.targetFields ?? []);
  const targetSectionSet = new Set(templateScope?.targetSections ?? []);

  const isFieldInFormat = (dottedKey: string) => Boolean(activeFormat && targetFieldSet.has(dottedKey));

  const isSectionOpen = (key: FormSectionKey) =>
    expandedAll ? !collapsedMap[key] : activeTab === key;

  const toggleSection = (key: FormSectionKey) => {
    if (expandedAll) {
      setCollapsedMap((prev) => ({ ...prev, [key]: !prev[key] }));
    } else {
      setActiveTab(key);
    }
  };

  const errMsg = (section: FormSectionKey, field: string) =>
    showValidation ? getFieldError(validationErrors, section, field) : undefined;

  const inputClass = (hasError: boolean, extra = '') =>
    `mt-1 h-9 w-full rounded-lg border px-3 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 ${
      hasError
        ? 'border-red-500 bg-red-50/40 focus:border-red-600 focus:ring-red-500/20'
        : 'border-slate-300 bg-white focus:border-blue-600 focus:ring-blue-600/15'
    } ${extra}`;

  const textareaClass = (hasError: boolean) =>
    `mt-1 w-full rounded-lg border p-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 ${
      hasError
        ? 'border-red-500 bg-red-50/40 focus:border-red-600 focus:ring-red-500/20'
        : 'border-slate-300 bg-white focus:border-blue-600 focus:ring-blue-600/15'
    }`;

  const updateGeneral = <K extends keyof FiReportData['general']>(
    field: K,
    value: FiReportData['general'][K],
  ) => {
    onChangeReport((prev) => ({
      ...prev,
      general: { ...prev.general, [field]: value },
    }));
  };

  const updateResidence = <K extends keyof FiReportData['residence']>(
    field: K,
    value: FiReportData['residence'][K],
  ) => {
    onChangeReport((prev) => ({
      ...prev,
      residence: { ...prev.residence, [field]: value },
    }));
  };

  const updateBusiness = <K extends keyof FiReportData['business']>(
    field: K,
    value: FiReportData['business'][K],
  ) => {
    onChangeReport((prev) => ({
      ...prev,
      business: { ...prev.business, [field]: value },
    }));
  };

  const updateBankItr = <K extends keyof FiReportData['bankItr']>(
    field: K,
    value: FiReportData['bankItr'][K],
  ) => {
    onChangeReport((prev) => ({
      ...prev,
      bankItr: { ...prev.bankItr, [field]: value },
    }));
  };

  const updateItrRow = (index: 0 | 1 | 2, key: keyof ItrRecord, value: string) => {
    onChangeReport((prev) => {
      const next: [ItrRecord, ItrRecord, ItrRecord] = [
        { ...prev.bankItr.itrRecords[0] },
        { ...prev.bankItr.itrRecords[1] },
        { ...prev.bankItr.itrRecords[2] },
      ];
      next[index][key] = value;
      return {
        ...prev,
        bankItr: { ...prev.bankItr, itrRecords: next },
      };
    });
  };

  const toggleAsset = (asset: string) => {
    onChangeReport((prev) => {
      const exists = prev.residence.assetsSeen.includes(asset);
      const next = exists
        ? prev.residence.assetsSeen.filter((a) => a !== asset)
        : [...prev.residence.assetsSeen, asset];
      return {
        ...prev,
        residence: { ...prev.residence, assetsSeen: next },
      };
    });
  };

  const jumpToFirstError = () => {
    if (validationErrors.length > 0) {
      setActiveTab(validationErrors[0].section);
      setCollapsedMap((prev) => ({ ...prev, [validationErrors[0].section]: false }));
    }
  };

  const customPlaceholders = templateScope?.customPlaceholders ?? [];

  return (
    <section
      aria-label="Editable Verification Form"
      className="flex flex-col rounded-xl border border-slate-200/90 bg-white shadow-[0_1px_2px_rgba(15,23,42,0.04)]"
    >
      {/* Top Executive Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200/90 px-6 py-4">
        <div className="min-w-0">
          <h2 className="text-base font-semibold tracking-tight text-slate-950 truncate">
            {activeFormat ? activeFormat.name : 'Verification Form'}
          </h2>
          <div className="mt-1 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-slate-500 tabular-nums">
            <span>
              {activeFormat
                ? `Custom .${activeFormat.kind === 'docx' ? 'docx' : 'txt'} Format · ${activeFormat.placeholders.length} fields`
                : 'No custom format loaded — form ready for your template'}
            </span>
            {report.caseReferenceNo.trim() && (
              <>
                <span aria-hidden="true">·</span>
                <span className="font-mono text-slate-700">{report.caseReferenceNo}</span>
              </>
            )}
            {report.visitDate.trim() && (
              <>
                <span aria-hidden="true">·</span>
                <span>Visit: {report.visitDate}</span>
              </>
            )}
            <span aria-hidden="true">·</span>
            <span>
              {sitePhotoCount} Site {sitePhotoCount === 1 ? 'Photo' : 'Photos'}
            </span>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setExpandedAll((prev) => !prev)}
            className="h-8 rounded-lg border border-slate-200 bg-slate-50 px-3 text-xs font-medium text-slate-700 hover:bg-slate-100 whitespace-nowrap"
          >
            {expandedAll ? 'Tab View' : 'Expand All'}
          </button>
          <button
            type="button"
            onClick={onSaveDraft}
            className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-800 hover:bg-slate-50 whitespace-nowrap"
          >
            <Save className="h-3.5 w-3.5 text-slate-600" aria-hidden="true" />
            Save Draft
          </button>
        </div>
      </div>

      {/* Case Reference, Visit Date, Verifier inline bar */}
      <div className="grid grid-cols-1 gap-3 border-b border-slate-100 bg-slate-50/60 px-6 py-3.5 sm:grid-cols-3">
        <div>
          <label htmlFor="case-ref" className="block text-[11px] font-medium text-slate-600">
            Case / Application Ref No.
          </label>
          <input
            id="case-ref"
            type="text"
            value={report.caseReferenceNo}
            onChange={(e) => onChangeReport((p) => ({ ...p, caseReferenceNo: e.target.value }))}
            placeholder="Enter reference no."
            className="mt-1 h-8 w-full rounded-lg border border-slate-300 bg-white px-2.5 font-mono text-xs text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none"
          />
        </div>
        <div>
          <label htmlFor="visit-date" className="block text-[11px] font-medium text-slate-600">
            Date of Visit
          </label>
          <input
            id="visit-date"
            type="date"
            value={report.visitDate}
            onChange={(e) => onChangeReport((p) => ({ ...p, visitDate: e.target.value }))}
            className="mt-1 h-8 w-full rounded-lg border border-slate-300 bg-white px-2.5 font-mono text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
          />
        </div>
        <div>
          <label htmlFor="verifier-name" className="block text-[11px] font-medium text-slate-600">
            Field Verifier Name
          </label>
          <input
            id="verifier-name"
            type="text"
            value={report.verifierName}
            onChange={(e) => onChangeReport((p) => ({ ...p, verifierName: e.target.value }))}
            placeholder="Enter verifier name"
            className="mt-1 h-8 w-full rounded-lg border border-slate-300 bg-white px-2.5 text-xs text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none"
          />
        </div>
      </div>

      {/* Custom Format Non-Standard Placeholders Card (rendered when user template defines custom tags) */}
      {customPlaceholders.length > 0 && (
        <div
          aria-label="Custom Format Fields"
          className="mx-6 mt-4 rounded-xl border border-blue-200/80 bg-blue-50/30 p-4 space-y-3"
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <FileCode2 className="h-4 w-4 text-blue-700" aria-hidden="true" />
              <h3 className="text-xs font-semibold text-slate-900">
                Custom Format Fields ({customPlaceholders.length})
              </h3>
            </div>
            <span className="text-[11px] text-slate-500">
              Detected directly from your uploaded format
            </span>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {customPlaceholders.map((tag) => {
              const inputId = `custom-field-${tag}`;
              return (
                <div key={tag}>
                  <label htmlFor={inputId} className="flex items-center justify-between gap-2 text-xs font-medium text-slate-700">
                    <span>{formatPlaceholderLabel(tag)}</span>
                    <span className="font-mono text-[10px] text-slate-400">{`{${tag}}`}</span>
                  </label>
                  <input
                    id={inputId}
                    type="text"
                    value={report.customFields?.[tag] ?? ''}
                    onChange={(e) => onUpdateCustomField(tag, e.target.value)}
                    placeholder={`Value for {${tag}}`}
                    className={inputClass(false)}
                  />
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Validation Alert Banner */}
      {showValidation && totalErrors > 0 && (
        <div
          role="alert"
          className="mx-6 mt-4 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-800"
        >
          <div className="flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 shrink-0 text-red-600" aria-hidden="true" />
            <span>
              <strong>
                {totalErrors} format {totalErrors === 1 ? 'field needs' : 'fields need'} attention
              </strong>{' '}
              before exporting your custom report.
            </span>
          </div>
          <button
            type="button"
            onClick={jumpToFirstError}
            className="font-semibold text-red-900 underline hover:text-red-700"
          >
            Jump to first missing field
          </button>
        </div>
      )}

      {showValidation && totalErrors === 0 && activeFormat && (
        <div className="mx-6 mt-4 flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50/70 px-3.5 py-2 text-xs text-emerald-900">
          <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-700" aria-hidden="true" />
          <span>All required fields in your custom format are validated and ready to export.</span>
        </div>
      )}

      {/* Section Navigation Tabs */}
      {!expandedAll && (
        <div
          role="tablist"
          aria-label="Verification Report Sections"
          className="mt-4 flex overflow-x-auto border-b border-slate-200 px-6 gap-1"
        >
          {SECTION_TABS.map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.key;
            const errs = sectionErrorCounts[tab.key];
            const inFormat = activeFormat && targetSectionSet.has(tab.key);
            return (
              <button
                key={tab.key}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setActiveTab(tab.key)}
                className={`inline-flex items-center gap-1.5 border-b-2 px-3 py-2.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                  active
                    ? 'border-blue-700 text-blue-700'
                    : 'border-transparent text-slate-600 hover:border-slate-300 hover:text-slate-900'
                }`}
              >
                <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{tab.shortLabel}</span>
                {inFormat && (
                  <span
                    className="h-1.5 w-1.5 rounded-full bg-blue-600"
                    title="Included in active custom format"
                    aria-hidden="true"
                  />
                )}
                {errs > 0 && (
                  <span
                    className="ml-0.5 font-mono text-[11px] font-semibold text-red-600 tabular-nums"
                    aria-label={`${errs} errors`}
                  >
                    ({errs})
                  </span>
                )}
              </button>
            );
          })}
        </div>
      )}

      {/* Form Sections Content */}
      <div className="divide-y divide-slate-100 px-6 py-5 space-y-6">
        {/* SECTION 1: GENERAL DETAILS */}
        {(expandedAll || activeTab === 'general') && (
          <div className="pt-0">
            {expandedAll && (
              <button
                type="button"
                aria-expanded={isSectionOpen('general')}
                onClick={() => toggleSection('general')}
                className="mb-3 flex w-full items-center justify-between text-left"
              >
                <span className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                  {isSectionOpen('general') ? <ChevronDown className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}
                  1. General Details
                </span>
                {sectionErrorCounts.general > 0 && (
                  <span className="text-xs font-medium text-red-600 tabular-nums">
                    {sectionErrorCounts.general} missing
                  </span>
                )}
              </button>
            )}

            {isSectionOpen('general') && (
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label htmlFor="f-applicantName" className="block text-xs font-medium text-slate-700">
                    Applicant Name {isFieldInFormat('general.applicantName') && <span className="text-red-600">*</span>}
                  </label>
                  <input
                    id="f-applicantName"
                    type="text"
                    value={report.general.applicantName}
                    onChange={(e) => updateGeneral('applicantName', e.target.value)}
                    placeholder="Full name as per KYC"
                    className={inputClass(Boolean(errMsg('general', 'applicantName')))}
                  />
                  {errMsg('general', 'applicantName') && (
                    <p className="mt-1 text-[11px] text-red-600">{errMsg('general', 'applicantName')}</p>
                  )}
                </div>

                <div>
                  <label htmlFor="f-fatherName" className="block text-xs font-medium text-slate-700">
                    Father / Husband Name {isFieldInFormat('general.fatherOrHusbandName') && <span className="text-red-600">*</span>}
                  </label>
                  <input
                    id="f-fatherName"
                    type="text"
                    value={report.general.fatherOrHusbandName}
                    onChange={(e) => updateGeneral('fatherOrHusbandName', e.target.value)}
                    className={inputClass(Boolean(errMsg('general', 'fatherOrHusbandName')))}
                  />
                  {errMsg('general', 'fatherOrHusbandName') && (
                    <p className="mt-1 text-[11px] text-red-600">{errMsg('general', 'fatherOrHusbandName')}</p>
                  )}
                </div>

                <div>
                  <label htmlFor="f-gender" className="block text-xs font-medium text-slate-700">
                    Gender {isFieldInFormat('general.gender') && <span className="text-red-600">*</span>}
                  </label>
                  <select
                    id="f-gender"
                    value={report.general.gender}
                    onChange={(e) => updateGeneral('gender', e.target.value as FiReportData['general']['gender'])}
                    className={inputClass(Boolean(errMsg('general', 'gender')))}
                  >
                    <option value="">Select gender</option>
                    <option value="Male">Male</option>
                    <option value="Female">Female</option>
                    <option value="Other">Other</option>
                  </select>
                  {errMsg('general', 'gender') && (
                    <p className="mt-1 text-[11px] text-red-600">{errMsg('general', 'gender')}</p>
                  )}
                </div>

                <div>
                  <label htmlFor="f-residentStatus" className="block text-xs font-medium text-slate-700">
                    Resident Status
                  </label>
                  <select
                    id="f-residentStatus"
                    value={report.general.residentStatus}
                    onChange={(e) =>
                      updateGeneral('residentStatus', e.target.value as FiReportData['general']['residentStatus'])
                    }
                    className={inputClass(false)}
                  >
                    <option value="">Select status</option>
                    <option value="Resident Indian">Resident Indian</option>
                    <option value="NRI">NRI</option>
                  </select>
                </div>

                <div>
                  <label htmlFor="f-panNo" className="block text-xs font-medium text-slate-700">
                    PAN No. {isFieldInFormat('general.panNo') && <span className="text-red-600">*</span>}
                  </label>
                  <input
                    id="f-panNo"
                    type="text"
                    maxLength={10}
                    value={report.general.panNo}
                    onChange={(e) => updateGeneral('panNo', formatPan(e.target.value))}
                    placeholder="ABCDE1234F"
                    className={inputClass(Boolean(errMsg('general', 'panNo')), 'font-mono uppercase tracking-wide')}
                  />
                  {errMsg('general', 'panNo') && (
                    <p className="mt-1 text-[11px] text-red-600">{errMsg('general', 'panNo')}</p>
                  )}
                </div>

                <div>
                  <div className="flex items-center justify-between">
                    <label htmlFor="f-aadhaarLast4" className="block text-xs font-medium text-slate-700">
                      Aadhaar (Last 4 Digits Only) {isFieldInFormat('general.aadhaarLast4') && <span className="text-red-600">*</span>}
                    </label>
                    {report.general.aadhaarLast4 && (
                      <span className="font-mono text-[11px] text-slate-500 tabular-nums">
                        {maskAadhaar(report.general.aadhaarLast4)}
                      </span>
                    )}
                  </div>
                  <input
                    id="f-aadhaarLast4"
                    type="text"
                    inputMode="numeric"
                    maxLength={14}
                    value={report.general.aadhaarLast4}
                    onChange={(e) => updateGeneral('aadhaarLast4', extractAadhaarLast4(e.target.value))}
                    placeholder="Last 4 digits"
                    className={inputClass(Boolean(errMsg('general', 'aadhaarLast4')), 'font-mono tabular-nums')}
                  />
                  {errMsg('general', 'aadhaarLast4') && (
                    <p className="mt-1 text-[11px] text-red-600">{errMsg('general', 'aadhaarLast4')}</p>
                  )}
                </div>

                <div>
                  <label htmlFor="f-dob" className="block text-xs font-medium text-slate-700">
                    Date of Birth {isFieldInFormat('general.dob') && <span className="text-red-600">*</span>}
                  </label>
                  <input
                    id="f-dob"
                    type="date"
                    value={report.general.dob}
                    onChange={(e) => updateGeneral('dob', e.target.value)}
                    className={inputClass(Boolean(errMsg('general', 'dob')), 'font-mono')}
                  />
                  {errMsg('general', 'dob') && (
                    <p className="mt-1 text-[11px] text-red-600">{errMsg('general', 'dob')}</p>
                  )}
                </div>

                <div>
                  <label htmlFor="f-qualification" className="block text-xs font-medium text-slate-700">
                    Qualification
                  </label>
                  <input
                    id="f-qualification"
                    type="text"
                    value={report.general.qualification}
                    onChange={(e) => updateGeneral('qualification', e.target.value)}
                    placeholder="e.g. Graduate / MBA"
                    className={inputClass(false)}
                  />
                </div>

                <div>
                  <label htmlFor="f-maritalStatus" className="block text-xs font-medium text-slate-700">
                    Marital Status
                  </label>
                  <select
                    id="f-maritalStatus"
                    value={report.general.maritalStatus}
                    onChange={(e) =>
                      updateGeneral('maritalStatus', e.target.value as FiReportData['general']['maritalStatus'])
                    }
                    className={inputClass(false)}
                  >
                    <option value="">Select status</option>
                    <option value="Single">Single</option>
                    <option value="Married">Married</option>
                    <option value="Divorced">Divorced</option>
                    <option value="Widowed">Widowed</option>
                  </select>
                </div>

                <div>
                  <label htmlFor="f-spouseWorking" className="block text-xs font-medium text-slate-700">
                    Spouse Working
                  </label>
                  <select
                    id="f-spouseWorking"
                    value={report.general.spouseWorking}
                    onChange={(e) =>
                      updateGeneral('spouseWorking', e.target.value as FiReportData['general']['spouseWorking'])
                    }
                    className={inputClass(false)}
                  >
                    <option value="">Select</option>
                    <option value="Yes">Yes</option>
                    <option value="No">No</option>
                    <option value="NA">NA</option>
                  </select>
                </div>

                <div className="sm:col-span-2">
                  <label htmlFor="f-employmentType" className="block text-xs font-medium text-slate-700">
                    Employment Type {isFieldInFormat('general.employmentType') && <span className="text-red-600">*</span>}
                  </label>
                  <select
                    id="f-employmentType"
                    value={report.general.employmentType}
                    onChange={(e) =>
                      updateGeneral('employmentType', e.target.value as FiReportData['general']['employmentType'])
                    }
                    className={inputClass(Boolean(errMsg('general', 'employmentType')))}
                  >
                    <option value="">Select employment type</option>
                    <option value="Salaried">Salaried</option>
                    <option value="Business">Business</option>
                    <option value="Self-Employed Professional">Self-Employed Professional</option>
                  </select>
                  {errMsg('general', 'employmentType') && (
                    <p className="mt-1 text-[11px] text-red-600">{errMsg('general', 'employmentType')}</p>
                  )}
                </div>
              </div>
            )}
          </div>
        )}

        {/* SECTION 2: RESIDENCE VERIFICATION */}
        {(expandedAll || activeTab === 'residence') && (
          <div className={expandedAll ? 'pt-5' : ''}>
            {expandedAll && (
              <button
                type="button"
                aria-expanded={isSectionOpen('residence')}
                onClick={() => toggleSection('residence')}
                className="mb-3 flex w-full items-center justify-between text-left"
              >
                <span className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                  {isSectionOpen('residence') ? <ChevronDown className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}
                  2. Residence Verification
                </span>
                {sectionErrorCounts.residence > 0 && (
                  <span className="text-xs font-medium text-red-600 tabular-nums">
                    {sectionErrorCounts.residence} missing
                  </span>
                )}
              </button>
            )}

            {isSectionOpen('residence') && (
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label htmlFor="f-addressTallied" className="block text-xs font-medium text-slate-700">
                    Address Tallied {isFieldInFormat('residence.addressTallied') && <span className="text-red-600">*</span>}
                  </label>
                  <select
                    id="f-addressTallied"
                    value={report.residence.addressTallied}
                    onChange={(e) =>
                      updateResidence('addressTallied', e.target.value as FiReportData['residence']['addressTallied'])
                    }
                    className={inputClass(Boolean(errMsg('residence', 'addressTallied')))}
                  >
                    <option value="">Select</option>
                    <option value="Yes">Yes</option>
                    <option value="No">No</option>
                  </select>
                  {errMsg('residence', 'addressTallied') && (
                    <p className="mt-1 text-[11px] text-red-600">{errMsg('residence', 'addressTallied')}</p>
                  )}
                </div>

                <div>
                  <label htmlFor="f-namePlateSeen" className="block text-xs font-medium text-slate-700">
                    Name Plate Seen
                  </label>
                  <select
                    id="f-namePlateSeen"
                    value={report.residence.namePlateSeen}
                    onChange={(e) =>
                      updateResidence('namePlateSeen', e.target.value as FiReportData['residence']['namePlateSeen'])
                    }
                    className={inputClass(false)}
                  >
                    <option value="">Select</option>
                    <option value="Yes">Yes</option>
                    <option value="No">No</option>
                  </select>
                </div>

                <div className="sm:col-span-2">
                  <label htmlFor="f-fullAddress" className="block text-xs font-medium text-slate-700">
                    Full Verified Residence Address {isFieldInFormat('residence.fullAddress') && <span className="text-red-600">*</span>}
                  </label>
                  <input
                    id="f-fullAddress"
                    type="text"
                    value={report.residence.fullAddress}
                    onChange={(e) => updateResidence('fullAddress', e.target.value)}
                    placeholder="House/Flat No, Building, Street, Locality, City, PIN"
                    className={inputClass(Boolean(errMsg('residence', 'fullAddress')))}
                  />
                  {errMsg('residence', 'fullAddress') && (
                    <p className="mt-1 text-[11px] text-red-600">{errMsg('residence', 'fullAddress')}</p>
                  )}
                </div>

                <div>
                  <label htmlFor="f-landmark" className="block text-xs font-medium text-slate-700">
                    Landmark {isFieldInFormat('residence.landmark') && <span className="text-red-600">*</span>}
                  </label>
                  <input
                    id="f-landmark"
                    type="text"
                    value={report.residence.landmark}
                    onChange={(e) => updateResidence('landmark', e.target.value)}
                    placeholder="Nearest landmark"
                    className={inputClass(Boolean(errMsg('residence', 'landmark')))}
                  />
                  {errMsg('residence', 'landmark') && (
                    <p className="mt-1 text-[11px] text-red-600">{errMsg('residence', 'landmark')}</p>
                  )}
                </div>

                <div>
                  <label htmlFor="f-stayingSince" className="block text-xs font-medium text-slate-700">
                    Staying Since (Years) {isFieldInFormat('residence.stayingSinceYears') && <span className="text-red-600">*</span>}
                  </label>
                  <input
                    id="f-stayingSince"
                    type="text"
                    inputMode="numeric"
                    value={report.residence.stayingSinceYears}
                    onChange={(e) => updateResidence('stayingSinceYears', e.target.value)}
                    placeholder="Years at address"
                    className={inputClass(Boolean(errMsg('residence', 'stayingSinceYears')), 'font-mono tabular-nums')}
                  />
                  {errMsg('residence', 'stayingSinceYears') && (
                    <p className="mt-1 text-[11px] text-red-600">{errMsg('residence', 'stayingSinceYears')}</p>
                  )}
                </div>

                <div>
                  <label htmlFor="f-natureOfResidence" className="block text-xs font-medium text-slate-700">
                    Nature of Residence {isFieldInFormat('residence.natureOfResidence') && <span className="text-red-600">*</span>}
                  </label>
                  <select
                    id="f-natureOfResidence"
                    value={report.residence.natureOfResidence}
                    onChange={(e) =>
                      updateResidence(
                        'natureOfResidence',
                        e.target.value as FiReportData['residence']['natureOfResidence'],
                      )
                    }
                    className={inputClass(Boolean(errMsg('residence', 'natureOfResidence')))}
                  >
                    <option value="">Select ownership</option>
                    <option value="Owned">Owned</option>
                    <option value="Rented">Rented</option>
                    <option value="Family">Family</option>
                    <option value="PG">PG</option>
                    <option value="Company Provided">Company Provided</option>
                  </select>
                  {errMsg('residence', 'natureOfResidence') && (
                    <p className="mt-1 text-[11px] text-red-600">{errMsg('residence', 'natureOfResidence')}</p>
                  )}
                </div>

                <div>
                  <label htmlFor="f-monthlyRent" className="block text-xs font-medium text-slate-700">
                    Monthly Rent (INR){' '}
                    {report.residence.natureOfResidence === 'Rented' && isFieldInFormat('residence.monthlyRent') && (
                      <span className="text-red-600">*</span>
                    )}
                  </label>
                  <input
                    id="f-monthlyRent"
                    type="text"
                    inputMode="numeric"
                    value={report.residence.monthlyRent}
                    onChange={(e) => updateResidence('monthlyRent', e.target.value)}
                    placeholder="Monthly rent amount"
                    className={inputClass(Boolean(errMsg('residence', 'monthlyRent')), 'font-mono tabular-nums')}
                  />
                  {errMsg('residence', 'monthlyRent') && (
                    <p className="mt-1 text-[11px] text-red-600">{errMsg('residence', 'monthlyRent')}</p>
                  )}
                </div>

                <div>
                  <label htmlFor="f-typeOfResidence" className="block text-xs font-medium text-slate-700">
                    Type of Residence {isFieldInFormat('residence.typeOfResidence') && <span className="text-red-600">*</span>}
                  </label>
                  <select
                    id="f-typeOfResidence"
                    value={report.residence.typeOfResidence}
                    onChange={(e) =>
                      updateResidence(
                        'typeOfResidence',
                        e.target.value as FiReportData['residence']['typeOfResidence'],
                      )
                    }
                    className={inputClass(Boolean(errMsg('residence', 'typeOfResidence')))}
                  >
                    <option value="">Select property type</option>
                    <option value="Flat">Flat</option>
                    <option value="Independent House">Independent House</option>
                    <option value="Row House">Row House</option>
                    <option value="Builder Floor">Builder Floor</option>
                    <option value="Chawl">Chawl</option>
                  </select>
                  {errMsg('residence', 'typeOfResidence') && (
                    <p className="mt-1 text-[11px] text-red-600">{errMsg('residence', 'typeOfResidence')}</p>
                  )}
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label htmlFor="f-personContacted" className="block text-xs font-medium text-slate-700">
                      Person Contacted {isFieldInFormat('residence.personContacted') && <span className="text-red-600">*</span>}
                    </label>
                    <input
                      id="f-personContacted"
                      type="text"
                      value={report.residence.personContacted}
                      onChange={(e) => updateResidence('personContacted', e.target.value)}
                      placeholder="Name"
                      className={inputClass(Boolean(errMsg('residence', 'personContacted')))}
                    />
                    {errMsg('residence', 'personContacted') && (
                      <p className="mt-1 text-[11px] text-red-600">{errMsg('residence', 'personContacted')}</p>
                    )}
                  </div>
                  <div>
                    <label htmlFor="f-personRelation" className="block text-xs font-medium text-slate-700">
                      Relation
                    </label>
                    <input
                      id="f-personRelation"
                      type="text"
                      value={report.residence.personRelation}
                      onChange={(e) => updateResidence('personRelation', e.target.value)}
                      placeholder="Self / Wife / Father"
                      className={inputClass(false)}
                    />
                  </div>
                </div>

                <div>
                  <label htmlFor="f-localityType" className="block text-xs font-medium text-slate-700">
                    Locality Type
                  </label>
                  <select
                    id="f-localityType"
                    value={report.residence.localityType}
                    onChange={(e) =>
                      updateResidence('localityType', e.target.value as FiReportData['residence']['localityType'])
                    }
                    className={inputClass(false)}
                  >
                    <option value="">Select locality</option>
                    <option value="Posh">Posh</option>
                    <option value="Middle Class">Middle Class</option>
                    <option value="Lower Middle">Lower Middle</option>
                    <option value="Commercial">Commercial</option>
                    <option value="Rural">Rural</option>
                  </select>
                </div>

                <div>
                  <label htmlFor="f-livingStandard" className="block text-xs font-medium text-slate-700">
                    Living Standard
                  </label>
                  <select
                    id="f-livingStandard"
                    value={report.residence.livingStandard}
                    onChange={(e) =>
                      updateResidence('livingStandard', e.target.value as FiReportData['residence']['livingStandard'])
                    }
                    className={inputClass(false)}
                  >
                    <option value="">Select standard</option>
                    <option value="High">High</option>
                    <option value="Satisfactory">Satisfactory</option>
                    <option value="Average">Average</option>
                    <option value="Poor">Poor</option>
                  </select>
                </div>

                {/* Assets Seen */}
                <div className="sm:col-span-2">
                  <span className="block text-xs font-medium text-slate-700">Assets Seen at Premises</span>
                  <div className="mt-1.5 flex flex-wrap gap-2">
                    {ASSET_OPTIONS.map((asset) => {
                      const checked = report.residence.assetsSeen.includes(asset);
                      return (
                        <label
                          key={asset}
                          className={`inline-flex cursor-pointer items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors ${
                            checked
                              ? 'border-blue-600 bg-blue-50 text-blue-800'
                              : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
                          }`}
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => toggleAsset(asset)}
                            className="h-3.5 w-3.5 rounded border-slate-300 text-blue-700 focus:ring-blue-600"
                          />
                          {asset}
                        </label>
                      );
                    })}
                  </div>
                </div>

                <div className="sm:col-span-2">
                  <label htmlFor="f-vehicleDetails" className="block text-xs font-medium text-slate-700">
                    Vehicle Details
                  </label>
                  <input
                    id="f-vehicleDetails"
                    type="text"
                    value={report.residence.vehicleDetails}
                    onChange={(e) => updateResidence('vehicleDetails', e.target.value)}
                    placeholder="Vehicle model / registration details"
                    className={inputClass(false)}
                  />
                </div>

                <div>
                  <label htmlFor="f-totalFamily" className="block text-xs font-medium text-slate-700">
                    Total Family Members {isFieldInFormat('residence.totalFamilyMembers') && <span className="text-red-600">*</span>}
                  </label>
                  <input
                    id="f-totalFamily"
                    type="text"
                    inputMode="numeric"
                    value={report.residence.totalFamilyMembers}
                    onChange={(e) => updateResidence('totalFamilyMembers', e.target.value)}
                    className={inputClass(Boolean(errMsg('residence', 'totalFamilyMembers')), 'font-mono tabular-nums')}
                  />
                  {errMsg('residence', 'totalFamilyMembers') && (
                    <p className="mt-1 text-[11px] text-red-600">{errMsg('residence', 'totalFamilyMembers')}</p>
                  )}
                </div>

                <div>
                  <label htmlFor="f-earningMembers" className="block text-xs font-medium text-slate-700">
                    Earning Members {isFieldInFormat('residence.earningMembers') && <span className="text-red-600">*</span>}
                  </label>
                  <input
                    id="f-earningMembers"
                    type="text"
                    inputMode="numeric"
                    value={report.residence.earningMembers}
                    onChange={(e) => updateResidence('earningMembers', e.target.value)}
                    className={inputClass(Boolean(errMsg('residence', 'earningMembers')), 'font-mono tabular-nums')}
                  />
                  {errMsg('residence', 'earningMembers') && (
                    <p className="mt-1 text-[11px] text-red-600">{errMsg('residence', 'earningMembers')}</p>
                  )}
                </div>

                {/* Neighbour 1 */}
                <div>
                  <label htmlFor="f-neighbour1Name" className="block text-xs font-medium text-slate-700">
                    Neighbour 1 Name {isFieldInFormat('residence.neighbour1Name') && <span className="text-red-600">*</span>}
                  </label>
                  <input
                    id="f-neighbour1Name"
                    type="text"
                    value={report.residence.neighbour1Name}
                    onChange={(e) => updateResidence('neighbour1Name', e.target.value)}
                    placeholder="Name & Flat/House No."
                    className={inputClass(Boolean(errMsg('residence', 'neighbour1Name')))}
                  />
                  {errMsg('residence', 'neighbour1Name') && (
                    <p className="mt-1 text-[11px] text-red-600">{errMsg('residence', 'neighbour1Name')}</p>
                  )}
                </div>

                <div>
                  <label htmlFor="f-neighbour1Conf" className="block text-xs font-medium text-slate-700">
                    Neighbour 1 Confirmation
                  </label>
                  <select
                    id="f-neighbour1Conf"
                    value={report.residence.neighbour1Confirmation}
                    onChange={(e) =>
                      updateResidence(
                        'neighbour1Confirmation',
                        e.target.value as FiReportData['residence']['neighbour1Confirmation'],
                      )
                    }
                    className={inputClass(false)}
                  >
                    <option value="">Select confirmation</option>
                    <option value="Confirmed">Confirmed</option>
                    <option value="Not Confirmed">Not Confirmed</option>
                    <option value="Refused">Refused</option>
                  </select>
                </div>

                {/* Neighbour 2 */}
                <div>
                  <label htmlFor="f-neighbour2Name" className="block text-xs font-medium text-slate-700">
                    Neighbour 2 Name
                  </label>
                  <input
                    id="f-neighbour2Name"
                    type="text"
                    value={report.residence.neighbour2Name}
                    onChange={(e) => updateResidence('neighbour2Name', e.target.value)}
                    placeholder="Name & Flat/House No."
                    className={inputClass(false)}
                  />
                </div>

                <div>
                  <label htmlFor="f-neighbour2Conf" className="block text-xs font-medium text-slate-700">
                    Neighbour 2 Confirmation
                  </label>
                  <select
                    id="f-neighbour2Conf"
                    value={report.residence.neighbour2Confirmation}
                    onChange={(e) =>
                      updateResidence(
                        'neighbour2Confirmation',
                        e.target.value as FiReportData['residence']['neighbour2Confirmation'],
                      )
                    }
                    className={inputClass(false)}
                  >
                    <option value="">Select confirmation</option>
                    <option value="Confirmed">Confirmed</option>
                    <option value="Not Confirmed">Not Confirmed</option>
                    <option value="Refused">Refused</option>
                  </select>
                </div>

                {/* Verifier Remarks */}
                <div className="sm:col-span-2">
                  <div className="flex items-center justify-between">
                    <label htmlFor="f-residenceRemarks" className="block text-xs font-medium text-slate-700">
                      Verifier Remarks {isFieldInFormat('residence.verifierRemarks') && <span className="text-red-600">*</span>}
                    </label>
                    <button
                      type="button"
                      onClick={() =>
                        updateResidence('verifierRemarks', formatBankingRemarks(report.residence.verifierRemarks))
                      }
                      className="text-[11px] font-medium text-blue-700 hover:underline"
                    >
                      Format UPPERCASE
                    </button>
                  </div>
                  <textarea
                    id="f-residenceRemarks"
                    rows={4}
                    value={report.residence.verifierRemarks}
                    onChange={(e) => updateResidence('verifierRemarks', e.target.value)}
                    placeholder="Enter residence verification observations..."
                    className={textareaClass(Boolean(errMsg('residence', 'verifierRemarks')))}
                  />
                  {errMsg('residence', 'verifierRemarks') && (
                    <p className="mt-1 text-[11px] text-red-600">{errMsg('residence', 'verifierRemarks')}</p>
                  )}
                </div>

                <div>
                  <label htmlFor="f-supervisorName" className="block text-xs font-medium text-slate-700">
                    Supervisor Name {isFieldInFormat('residence.supervisorName') && <span className="text-red-600">*</span>}
                  </label>
                  <input
                    id="f-supervisorName"
                    type="text"
                    value={report.residence.supervisorName}
                    onChange={(e) => updateResidence('supervisorName', e.target.value)}
                    className={inputClass(Boolean(errMsg('residence', 'supervisorName')))}
                  />
                  {errMsg('residence', 'supervisorName') && (
                    <p className="mt-1 text-[11px] text-red-600">{errMsg('residence', 'supervisorName')}</p>
                  )}
                </div>

                <div>
                  <label htmlFor="f-residenceStatus" className="block text-xs font-medium text-slate-700">
                    Residence Status {isFieldInFormat('residence.status') && <span className="text-red-600">*</span>}
                  </label>
                  <select
                    id="f-residenceStatus"
                    value={report.residence.status}
                    onChange={(e) =>
                      updateResidence('status', e.target.value as FiReportData['residence']['status'])
                    }
                    className={inputClass(Boolean(errMsg('residence', 'status')), 'font-semibold')}
                  >
                    <option value="">Select status</option>
                    <option value="POSITIVE">POSITIVE</option>
                    <option value="NEGATIVE">NEGATIVE</option>
                    <option value="REFER">REFER</option>
                  </select>
                  {errMsg('residence', 'status') && (
                    <p className="mt-1 text-[11px] text-red-600">{errMsg('residence', 'status')}</p>
                  )}
                </div>
              </div>
            )}
          </div>
        )}

        {/* SECTION 3: BUSINESS / EMPLOYMENT VERIFICATION */}
        {(expandedAll || activeTab === 'business') && (
          <div className={expandedAll ? 'pt-5' : ''}>
            {expandedAll && (
              <button
                type="button"
                aria-expanded={isSectionOpen('business')}
                onClick={() => toggleSection('business')}
                className="mb-3 flex w-full items-center justify-between text-left"
              >
                <span className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                  {isSectionOpen('business') ? <ChevronDown className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}
                  3. Business / Employment Verification
                </span>
                {sectionErrorCounts.business > 0 && (
                  <span className="text-xs font-medium text-red-600 tabular-nums">
                    {sectionErrorCounts.business} missing
                  </span>
                )}
              </button>
            )}

            {isSectionOpen('business') && (
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="sm:col-span-2">
                  <label htmlFor="f-firmName" className="block text-xs font-medium text-slate-700">
                    Firm / Employer Name {isFieldInFormat('business.firmName') && <span className="text-red-600">*</span>}
                  </label>
                  <input
                    id="f-firmName"
                    type="text"
                    value={report.business.firmName}
                    onChange={(e) => updateBusiness('firmName', e.target.value)}
                    placeholder="Business name or employer company"
                    className={inputClass(Boolean(errMsg('business', 'firmName')))}
                  />
                  {errMsg('business', 'firmName') && (
                    <p className="mt-1 text-[11px] text-red-600">{errMsg('business', 'firmName')}</p>
                  )}
                </div>

                <div className="sm:col-span-2">
                  <label htmlFor="f-businessAddress" className="block text-xs font-medium text-slate-700">
                    Business / Office Address {isFieldInFormat('business.businessAddress') && <span className="text-red-600">*</span>}
                  </label>
                  <input
                    id="f-businessAddress"
                    type="text"
                    value={report.business.businessAddress}
                    onChange={(e) => updateBusiness('businessAddress', e.target.value)}
                    placeholder="Shop/Office No, Market/Complex, Locality, City, PIN"
                    className={inputClass(Boolean(errMsg('business', 'businessAddress')))}
                  />
                  {errMsg('business', 'businessAddress') && (
                    <p className="mt-1 text-[11px] text-red-600">{errMsg('business', 'businessAddress')}</p>
                  )}
                </div>

                <div>
                  <label htmlFor="f-bizOwnership" className="block text-xs font-medium text-slate-700">
                    Premises Ownership
                  </label>
                  <select
                    id="f-bizOwnership"
                    value={report.business.ownership}
                    onChange={(e) =>
                      updateBusiness('ownership', e.target.value as FiReportData['business']['ownership'])
                    }
                    className={inputClass(false)}
                  >
                    <option value="">Select ownership</option>
                    <option value="Owned">Owned</option>
                    <option value="Rented">Rented</option>
                    <option value="Leased">Leased</option>
                    <option value="Shared">Shared</option>
                  </select>
                </div>

                <div>
                  <label htmlFor="f-businessRent" className="block text-xs font-medium text-slate-700">
                    Business Monthly Rent (INR)
                  </label>
                  <input
                    id="f-businessRent"
                    type="text"
                    inputMode="numeric"
                    value={report.business.businessRent}
                    onChange={(e) => updateBusiness('businessRent', e.target.value)}
                    placeholder="Monthly business rent"
                    className={inputClass(false, 'font-mono tabular-nums')}
                  />
                </div>

                <div>
                  <label htmlFor="f-yearsInBusiness" className="block text-xs font-medium text-slate-700">
                    Years in Business / Service {isFieldInFormat('business.yearsInBusiness') && <span className="text-red-600">*</span>}
                  </label>
                  <input
                    id="f-yearsInBusiness"
                    type="text"
                    inputMode="numeric"
                    value={report.business.yearsInBusiness}
                    onChange={(e) => updateBusiness('yearsInBusiness', e.target.value)}
                    placeholder="Years of operation"
                    className={inputClass(Boolean(errMsg('business', 'yearsInBusiness')), 'font-mono tabular-nums')}
                  />
                  {errMsg('business', 'yearsInBusiness') && (
                    <p className="mt-1 text-[11px] text-red-600">{errMsg('business', 'yearsInBusiness')}</p>
                  )}
                </div>

                <div>
                  <label htmlFor="f-employeesCount" className="block text-xs font-medium text-slate-700">
                    Employees Count
                  </label>
                  <input
                    id="f-employeesCount"
                    type="text"
                    inputMode="numeric"
                    value={report.business.employeesCount}
                    onChange={(e) => updateBusiness('employeesCount', e.target.value)}
                    placeholder="Number of staff"
                    className={inputClass(false, 'font-mono tabular-nums')}
                  />
                </div>

                <div className="sm:col-span-2">
                  <label htmlFor="f-natureOfBusiness" className="block text-xs font-medium text-slate-700">
                    Nature of Business / Designation {isFieldInFormat('business.natureOfBusiness') && <span className="text-red-600">*</span>}
                  </label>
                  <input
                    id="f-natureOfBusiness"
                    type="text"
                    value={report.business.natureOfBusiness}
                    onChange={(e) => updateBusiness('natureOfBusiness', e.target.value)}
                    placeholder="Business activity or job designation"
                    className={inputClass(Boolean(errMsg('business', 'natureOfBusiness')))}
                  />
                  {errMsg('business', 'natureOfBusiness') && (
                    <p className="mt-1 text-[11px] text-red-600">{errMsg('business', 'natureOfBusiness')}</p>
                  )}
                </div>

                <div className="sm:col-span-2">
                  <div className="flex items-center justify-between">
                    <label htmlFor="f-businessRemarks" className="block text-xs font-medium text-slate-700">
                      Business / Office Remarks {isFieldInFormat('business.businessRemarks') && <span className="text-red-600">*</span>}
                    </label>
                    <button
                      type="button"
                      onClick={() =>
                        updateBusiness('businessRemarks', formatBankingRemarks(report.business.businessRemarks))
                      }
                      className="text-[11px] font-medium text-blue-700 hover:underline"
                    >
                      Format UPPERCASE
                    </button>
                  </div>
                  <textarea
                    id="f-businessRemarks"
                    rows={4}
                    value={report.business.businessRemarks}
                    onChange={(e) => updateBusiness('businessRemarks', e.target.value)}
                    placeholder="Enter business or employment verification observations..."
                    className={textareaClass(Boolean(errMsg('business', 'businessRemarks')))}
                  />
                  {errMsg('business', 'businessRemarks') && (
                    <p className="mt-1 text-[11px] text-red-600">{errMsg('business', 'businessRemarks')}</p>
                  )}
                </div>

                <div>
                  <label htmlFor="f-bizSupervisorStatus" className="block text-xs font-medium text-slate-700">
                    Business Supervisor Status {isFieldInFormat('business.supervisorStatus') && <span className="text-red-600">*</span>}
                  </label>
                  <select
                    id="f-bizSupervisorStatus"
                    value={report.business.supervisorStatus}
                    onChange={(e) =>
                      updateBusiness(
                        'supervisorStatus',
                        e.target.value as FiReportData['business']['supervisorStatus'],
                      )
                    }
                    className={inputClass(Boolean(errMsg('business', 'supervisorStatus')), 'font-semibold')}
                  >
                    <option value="">Select status</option>
                    <option value="POSITIVE">POSITIVE</option>
                    <option value="NEGATIVE">NEGATIVE</option>
                    <option value="REFER">REFER</option>
                  </select>
                  {errMsg('business', 'supervisorStatus') && (
                    <p className="mt-1 text-[11px] text-red-600">{errMsg('business', 'supervisorStatus')}</p>
                  )}
                </div>
              </div>
            )}
          </div>
        )}

        {/* SECTION 4: BANK & ITR VERIFICATION */}
        {(expandedAll || activeTab === 'bankItr') && (
          <div className={expandedAll ? 'pt-5' : ''}>
            {expandedAll && (
              <button
                type="button"
                aria-expanded={isSectionOpen('bankItr')}
                onClick={() => toggleSection('bankItr')}
                className="mb-3 flex w-full items-center justify-between text-left"
              >
                <span className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                  {isSectionOpen('bankItr') ? <ChevronDown className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}
                  4. Bank &amp; ITR Verification
                </span>
                {sectionErrorCounts.bankItr > 0 && (
                  <span className="text-xs font-medium text-red-600 tabular-nums">
                    {sectionErrorCounts.bankItr} missing
                  </span>
                )}
              </button>
            )}

            {isSectionOpen('bankItr') && (
              <div className="space-y-4">
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <label htmlFor="f-bankName" className="block text-xs font-medium text-slate-700">
                      Bank Name {isFieldInFormat('bankItr.bankName') && <span className="text-red-600">*</span>}
                    </label>
                    <input
                      id="f-bankName"
                      type="text"
                      value={report.bankItr.bankName}
                      onChange={(e) => updateBankItr('bankName', e.target.value)}
                      placeholder="Enter bank name"
                      className={inputClass(Boolean(errMsg('bankItr', 'bankName')))}
                    />
                    {errMsg('bankItr', 'bankName') && (
                      <p className="mt-1 text-[11px] text-red-600">{errMsg('bankItr', 'bankName')}</p>
                    )}
                  </div>

                  <div>
                    <label htmlFor="f-accountNo" className="block text-xs font-medium text-slate-700">
                      Account Number {isFieldInFormat('bankItr.accountNo') && <span className="text-red-600">*</span>}
                    </label>
                    <input
                      id="f-accountNo"
                      type="text"
                      value={report.bankItr.accountNo}
                      onChange={(e) => updateBankItr('accountNo', e.target.value)}
                      placeholder="Enter account number"
                      className={inputClass(Boolean(errMsg('bankItr', 'accountNo')), 'font-mono tabular-nums')}
                    />
                    {errMsg('bankItr', 'accountNo') && (
                      <p className="mt-1 text-[11px] text-red-600">{errMsg('bankItr', 'accountNo')}</p>
                    )}
                  </div>

                  <div>
                    <label htmlFor="f-statementTallied" className="block text-xs font-medium text-slate-700">
                      Bank Statement Tallied {isFieldInFormat('bankItr.statementTallied') && <span className="text-red-600">*</span>}
                    </label>
                    <select
                      id="f-statementTallied"
                      value={report.bankItr.statementTallied}
                      onChange={(e) =>
                        updateBankItr(
                          'statementTallied',
                          e.target.value as FiReportData['bankItr']['statementTallied'],
                        )
                      }
                      className={inputClass(Boolean(errMsg('bankItr', 'statementTallied')))}
                    >
                      <option value="">Select</option>
                      <option value="Yes">Yes</option>
                      <option value="No">No</option>
                    </select>
                    {errMsg('bankItr', 'statementTallied') && (
                      <p className="mt-1 text-[11px] text-red-600">{errMsg('bankItr', 'statementTallied')}</p>
                    )}
                  </div>

                  <div>
                    <label htmlFor="f-overallStatus" className="block text-xs font-medium text-slate-700">
                      Overall FI Report Status {isFieldInFormat('bankItr.overallStatus') && <span className="text-red-600">*</span>}
                    </label>
                    <select
                      id="f-overallStatus"
                      value={report.bankItr.overallStatus}
                      onChange={(e) =>
                        updateBankItr(
                          'overallStatus',
                          e.target.value as FiReportData['bankItr']['overallStatus'],
                        )
                      }
                      className={inputClass(Boolean(errMsg('bankItr', 'overallStatus')), 'font-semibold')}
                    >
                      <option value="">Select final decision</option>
                      <option value="POSITIVE">POSITIVE</option>
                      <option value="NEGATIVE">NEGATIVE</option>
                      <option value="REFER">REFER</option>
                    </select>
                    {errMsg('bankItr', 'overallStatus') && (
                      <p className="mt-1 text-[11px] text-red-600">{errMsg('bankItr', 'overallStatus')}</p>
                    )}
                  </div>
                </div>

                {/* 3 Years ITR Table */}
                <div>
                  <h3 className="text-xs font-semibold text-slate-700">
                    3-Year Income Tax Return (ITR) Verification
                  </h3>
                  <div className="mt-2 overflow-x-auto rounded-lg border border-slate-200">
                    <table className="w-full border-collapse text-left text-xs">
                      <thead>
                        <tr className="border-b border-slate-200 bg-slate-50 text-slate-600">
                          <th className="px-3 py-2 font-semibold">Assessment Year</th>
                          <th className="px-3 py-2 font-semibold">Filing Date</th>
                          <th className="px-3 py-2 font-semibold text-right">Total Income (INR)</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {([0, 1, 2] as const).map((idx) => {
                          const row = report.bankItr.itrRecords[idx];
                          return (
                            <tr key={idx}>
                              <td className="px-2.5 py-2">
                                <input
                                  aria-label={`ITR Year ${idx + 1} Assessment Year`}
                                  type="text"
                                  value={row.assessmentYear}
                                  onChange={(e) => updateItrRow(idx, 'assessmentYear', e.target.value)}
                                  placeholder="YYYY-YY"
                                  className="h-8 w-full rounded border border-slate-300 px-2 font-mono text-xs tabular-nums focus:border-blue-600 focus:outline-none"
                                />
                              </td>
                              <td className="px-2.5 py-2">
                                <input
                                  aria-label={`ITR Year ${idx + 1} Filing Date`}
                                  type="date"
                                  value={row.filingDate}
                                  onChange={(e) => updateItrRow(idx, 'filingDate', e.target.value)}
                                  className="h-8 w-full rounded border border-slate-300 px-2 font-mono text-xs tabular-nums focus:border-blue-600 focus:outline-none"
                                />
                              </td>
                              <td className="px-2.5 py-2">
                                <input
                                  aria-label={`ITR Year ${idx + 1} Total Income`}
                                  type="text"
                                  inputMode="numeric"
                                  value={row.totalIncome}
                                  onChange={(e) => updateItrRow(idx, 'totalIncome', e.target.value)}
                                  placeholder="Amount"
                                  className="h-8 w-full rounded border border-slate-300 px-2 text-right font-mono text-xs tabular-nums focus:border-blue-600 focus:outline-none"
                                />
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Export Engine Footer (Strict Custom-Format-Only Gate) */}
      <div className="border-t border-slate-200/90 bg-slate-50/70 px-6 py-4 rounded-b-xl space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
            {activeFormat ? (
              <span>
                Active Format:{' '}
                <strong className="text-slate-950">{activeFormat.fileName || activeFormat.name}</strong>
              </span>
            ) : (
              <span className="text-slate-500">
                No custom format loaded — upload a .docx or .txt format to enable export.
              </span>
            )}
            <span aria-hidden="true">·</span>
            <button
              type="button"
              onClick={() => formatFileRef.current?.click()}
              className="inline-flex items-center gap-1 font-semibold text-blue-700 hover:underline"
            >
              <FileUp className="h-3.5 w-3.5" aria-hidden="true" />
              {activeFormat ? 'Change Format' : 'Upload Custom Format'}
            </button>
            <input
              ref={formatFileRef}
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
          </div>

          {activeFormat && (
            <button
              type="button"
              onClick={onValidateNow}
              className="font-medium text-slate-700 hover:text-slate-950 hover:underline"
            >
              Validate Format Fields
            </button>
          )}
        </div>

        {exportNotice && (
          <p className="text-xs font-medium text-emerald-700" role="status">
            {exportNotice}
          </p>
        )}

        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
          <button
            type="button"
            onClick={onExportPrimaryFormat}
            disabled={!activeFormat}
            className="inline-flex h-11 items-center justify-center gap-2 rounded-lg border border-slate-900 bg-white px-4 text-sm font-semibold text-slate-950 hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-45 transition-colors whitespace-nowrap"
          >
            <FileSpreadsheet className="h-4 w-4 text-blue-700" aria-hidden="true" />
            {activeFormat?.kind === 'text'
              ? 'Download Filled Format (.txt)'
              : 'Download Filled Word (.docx)'}
          </button>
          <button
            type="button"
            onClick={onExportPdf}
            disabled={!activeFormat}
            className="inline-flex h-11 items-center justify-center gap-2 rounded-lg bg-slate-950 px-4 text-sm font-semibold text-white hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-45 transition-colors whitespace-nowrap"
          >
            <FileDown className="h-4 w-4 text-sky-400" aria-hidden="true" />
            Download Custom Report (.pdf)
          </button>
        </div>
      </div>
    </section>
  );
};
