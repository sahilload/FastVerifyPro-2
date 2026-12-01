import { FiReportData, FormSectionKey, ItrRecord } from '../types/fiReport';
import { extractAadhaarLast4, formatBankingRemarks, formatPan } from './validation';

export const ALL_FORM_SECTIONS: FormSectionKey[] = ['general', 'residence', 'business', 'bankItr'];

export const FORM_SECTION_LABELS: Record<FormSectionKey, string> = {
  general: 'General',
  residence: 'Residence',
  business: 'Business',
  bankItr: 'Bank & ITR',
};

export interface ExtractedReportPayload {
  documentClassifications?: Array<{ id: string; category: string; summary: string }>;
  meta?: {
    caseReferenceNo?: string;
    visitDate?: string;
    verifierName?: string;
  };
  general?: Partial<FiReportData['general']>;
  residence?: Partial<FiReportData['residence']>;
  business?: Partial<FiReportData['business']>;
  bankItr?: {
    bankName?: string;
    accountNo?: string;
    statementTallied?: string;
    overallStatus?: string;
    itrRecords?: Array<{ assessmentYear?: string; filingDate?: string; totalIncome?: string }>;
  };
  /** Values extracted strictly for user-defined custom placeholders in their format */
  customFields?: Record<string, string>;
}

export interface MergeExtractionOptions {
  /**
   * Sections explicitly targeted for extraction.
   * Any section not listed here is strictly isolated and left 100% untouched.
   */
  targetSections?: FormSectionKey[];
  /**
   * Exact dotted field keys (e.g. "residence.monthlyRent", "general.panNo", "meta.caseReferenceNo")
   * derived from the user's custom format placeholders.
   * When provided, ONLY these exact fields may be filled.
   */
  targetFields?: string[];
  /**
   * Custom placeholder keys present in the user's custom format (e.g. "loan_product").
   * ONLY these keys may be merged into `report.customFields`.
   */
  customPlaceholders?: string[];
  /**
   * Optional dotted field keys the user explicitly authorized to overwrite
   * even when already populated. Defaults to none (existing values stay untouched).
   */
  allowOverwriteFields?: string[];
}

export interface MergeExtractionResult {
  mergedReport: FiReportData;
  filledFieldCount: number;
  preservedFieldCount: number;
  skippedUntargetedCount: number;
}

function countNonEmptyFields(obj: Record<string, unknown> | undefined): number {
  if (!obj) return 0;
  let count = 0;
  for (const val of Object.values(obj)) {
    if (typeof val === 'string' && val.trim().length > 0) {
      count += 1;
    } else if (Array.isArray(val) && val.length > 0) {
      const hasContent = val.some((entry) => {
        if (typeof entry === 'string') return entry.trim().length > 0;
        if (entry && typeof entry === 'object') {
          return Object.values(entry as Record<string, unknown>).some(
            (v) => typeof v === 'string' && v.trim().length > 0,
          );
        }
        return false;
      });
      if (hasContent) count += 1;
    }
  }
  return count;
}

/**
 * Merges Gemini-extracted FI fields into the existing report state with strict
 * custom-format & target-only isolation:
 * 1. Only sections in `targetSections` AND fields in `targetFields` (when provided) may be updated.
 * 2. Only custom placeholders explicitly listed in `customPlaceholders` may be updated in `customFields`.
 * 3. Untargeted sections/fields remain strictly untouched.
 * 4. Existing filled values are never overwritten unless explicitly listed in `allowOverwriteFields`.
 */
export function mergeExtractedReport(
  existing: FiReportData,
  extracted: ExtractedReportPayload,
  options: MergeExtractionOptions = {},
): MergeExtractionResult {
  const hasExplicitSections = options.targetSections !== undefined;
  const allowedSections = new Set<FormSectionKey>(
    hasExplicitSections ? options.targetSections : ALL_FORM_SECTIONS,
  );
  const hasExplicitFields = options.targetFields !== undefined;
  const allowedFields = hasExplicitFields ? new Set(options.targetFields) : null;
  const allowedCustomKeys = new Set(options.customPlaceholders ?? []);
  const overwriteFields = new Set(options.allowOverwriteFields ?? []);

  let filledFieldCount = 0;
  let preservedFieldCount = 0;
  let skippedUntargetedCount = 0;

  const isFieldTargeted = (section: FormSectionKey | 'meta', fieldKey: string): boolean => {
    if (section !== 'meta' && !allowedSections.has(section)) return false;
    if (allowedFields && !allowedFields.has(`${section}.${fieldKey}`)) return false;
    return true;
  };

  const mergeScalar = <T extends string>(
    section: FormSectionKey | 'meta',
    fieldKey: string,
    currentVal: T,
    incomingRaw: string | undefined,
    transform?: (v: string) => string,
  ): T => {
    const incomingClean = incomingRaw ? (transform ? transform(incomingRaw) : incomingRaw.trim()) : '';
    if (!incomingClean) {
      return currentVal;
    }
    if (!isFieldTargeted(section, fieldKey)) {
      skippedUntargetedCount += 1;
      return currentVal;
    }
    const dottedKey = `${section}.${fieldKey}`;
    const hasExisting = Boolean(currentVal && currentVal.trim().length > 0);
    if (hasExisting && !overwriteFields.has(dottedKey)) {
      if (currentVal.trim() !== incomingClean) {
        preservedFieldCount += 1;
      }
      return currentVal;
    }
    if (!hasExisting || currentVal.trim() !== incomingClean) {
      filledFieldCount += 1;
    }
    return incomingClean as T;
  };

  const em = extracted.meta ?? {};
  const eg = extracted.general ?? {};
  const er = extracted.residence ?? {};
  const eb = extracted.business ?? {};
  const ebi = extracted.bankItr ?? {};

  // --- Meta fields (only if targeted by format placeholders) ---
  const nextCaseRef = mergeScalar('meta', 'caseReferenceNo', existing.caseReferenceNo, em.caseReferenceNo);
  const nextVisitDate = mergeScalar('meta', 'visitDate', existing.visitDate, em.visitDate);
  const nextVerifierName = mergeScalar('meta', 'verifierName', existing.verifierName, em.verifierName);

  // --- General Section ---
  let nextGeneral = existing.general;
  if (allowedSections.has('general')) {
    nextGeneral = {
      applicantName: mergeScalar('general', 'applicantName', existing.general.applicantName, eg.applicantName),
      fatherOrHusbandName: mergeScalar(
        'general',
        'fatherOrHusbandName',
        existing.general.fatherOrHusbandName,
        eg.fatherOrHusbandName,
      ),
      gender: mergeScalar('general', 'gender', existing.general.gender, eg.gender),
      residentStatus: mergeScalar('general', 'residentStatus', existing.general.residentStatus, eg.residentStatus),
      panNo: mergeScalar('general', 'panNo', existing.general.panNo, eg.panNo, formatPan),
      aadhaarLast4: mergeScalar(
        'general',
        'aadhaarLast4',
        existing.general.aadhaarLast4,
        eg.aadhaarLast4,
        extractAadhaarLast4,
      ),
      dob: mergeScalar('general', 'dob', existing.general.dob, eg.dob),
      qualification: mergeScalar('general', 'qualification', existing.general.qualification, eg.qualification),
      maritalStatus: mergeScalar('general', 'maritalStatus', existing.general.maritalStatus, eg.maritalStatus),
      spouseWorking: mergeScalar('general', 'spouseWorking', existing.general.spouseWorking, eg.spouseWorking),
      employmentType: mergeScalar('general', 'employmentType', existing.general.employmentType, eg.employmentType),
    };
  } else {
    skippedUntargetedCount += countNonEmptyFields(eg as Record<string, unknown>);
  }

  // --- Residence Section ---
  let nextResidence = existing.residence;
  if (allowedSections.has('residence')) {
    const existingAssets = existing.residence.assetsSeen ?? [];
    const incomingAssets = Array.isArray(er.assetsSeen)
      ? er.assetsSeen.map((a) => a.trim()).filter(Boolean)
      : [];

    let nextAssets = existingAssets;
    if (incomingAssets.length > 0) {
      if (isFieldTargeted('residence', 'assetsSeen')) {
        const assetSet = new Set(existingAssets);
        let addedAssets = 0;
        for (const asset of incomingAssets) {
          if (!assetSet.has(asset)) {
            assetSet.add(asset);
            addedAssets += 1;
          }
        }
        if (addedAssets > 0) {
          filledFieldCount += 1;
          nextAssets = Array.from(assetSet);
        }
      } else {
        skippedUntargetedCount += 1;
      }
    }

    nextResidence = {
      addressTallied: mergeScalar('residence', 'addressTallied', existing.residence.addressTallied, er.addressTallied),
      fullAddress: mergeScalar('residence', 'fullAddress', existing.residence.fullAddress, er.fullAddress),
      landmark: mergeScalar('residence', 'landmark', existing.residence.landmark, er.landmark),
      stayingSinceYears: mergeScalar(
        'residence',
        'stayingSinceYears',
        existing.residence.stayingSinceYears,
        er.stayingSinceYears,
      ),
      namePlateSeen: mergeScalar('residence', 'namePlateSeen', existing.residence.namePlateSeen, er.namePlateSeen),
      natureOfResidence: mergeScalar(
        'residence',
        'natureOfResidence',
        existing.residence.natureOfResidence,
        er.natureOfResidence,
      ),
      monthlyRent: mergeScalar('residence', 'monthlyRent', existing.residence.monthlyRent, er.monthlyRent),
      typeOfResidence: mergeScalar(
        'residence',
        'typeOfResidence',
        existing.residence.typeOfResidence,
        er.typeOfResidence,
      ),
      personContacted: mergeScalar(
        'residence',
        'personContacted',
        existing.residence.personContacted,
        er.personContacted,
      ),
      personRelation: mergeScalar('residence', 'personRelation', existing.residence.personRelation, er.personRelation),
      localityType: mergeScalar('residence', 'localityType', existing.residence.localityType, er.localityType),
      livingStandard: mergeScalar('residence', 'livingStandard', existing.residence.livingStandard, er.livingStandard),
      assetsSeen: nextAssets,
      vehicleDetails: mergeScalar('residence', 'vehicleDetails', existing.residence.vehicleDetails, er.vehicleDetails),
      totalFamilyMembers: mergeScalar(
        'residence',
        'totalFamilyMembers',
        existing.residence.totalFamilyMembers,
        er.totalFamilyMembers,
      ),
      earningMembers: mergeScalar('residence', 'earningMembers', existing.residence.earningMembers, er.earningMembers),
      neighbour1Name: mergeScalar('residence', 'neighbour1Name', existing.residence.neighbour1Name, er.neighbour1Name),
      neighbour1Confirmation: mergeScalar(
        'residence',
        'neighbour1Confirmation',
        existing.residence.neighbour1Confirmation,
        er.neighbour1Confirmation,
      ),
      neighbour2Name: mergeScalar('residence', 'neighbour2Name', existing.residence.neighbour2Name, er.neighbour2Name),
      neighbour2Confirmation: mergeScalar(
        'residence',
        'neighbour2Confirmation',
        existing.residence.neighbour2Confirmation,
        er.neighbour2Confirmation,
      ),
      verifierRemarks: mergeScalar(
        'residence',
        'verifierRemarks',
        existing.residence.verifierRemarks,
        er.verifierRemarks,
        formatBankingRemarks,
      ),
      supervisorName: mergeScalar('residence', 'supervisorName', existing.residence.supervisorName, er.supervisorName),
      status: mergeScalar('residence', 'status', existing.residence.status, er.status),
    };
  } else {
    skippedUntargetedCount += countNonEmptyFields(er as Record<string, unknown>);
  }

  // --- Business Section ---
  let nextBusiness = existing.business;
  if (allowedSections.has('business')) {
    nextBusiness = {
      firmName: mergeScalar('business', 'firmName', existing.business.firmName, eb.firmName),
      businessAddress: mergeScalar('business', 'businessAddress', existing.business.businessAddress, eb.businessAddress),
      ownership: mergeScalar('business', 'ownership', existing.business.ownership, eb.ownership),
      businessRent: mergeScalar('business', 'businessRent', existing.business.businessRent, eb.businessRent),
      yearsInBusiness: mergeScalar('business', 'yearsInBusiness', existing.business.yearsInBusiness, eb.yearsInBusiness),
      employeesCount: mergeScalar('business', 'employeesCount', existing.business.employeesCount, eb.employeesCount),
      natureOfBusiness: mergeScalar(
        'business',
        'natureOfBusiness',
        existing.business.natureOfBusiness,
        eb.natureOfBusiness,
      ),
      businessRemarks: mergeScalar(
        'business',
        'businessRemarks',
        existing.business.businessRemarks,
        eb.businessRemarks,
        formatBankingRemarks,
      ),
      supervisorStatus: mergeScalar(
        'business',
        'supervisorStatus',
        existing.business.supervisorStatus,
        eb.supervisorStatus,
      ),
    };
  } else {
    skippedUntargetedCount += countNonEmptyFields(eb as Record<string, unknown>);
  }

  // --- Bank & ITR Section ---
  let nextBankItr = existing.bankItr;
  if (allowedSections.has('bankItr')) {
    const nextItr: [ItrRecord, ItrRecord, ItrRecord] = [
      { ...existing.bankItr.itrRecords[0] },
      { ...existing.bankItr.itrRecords[1] },
      { ...existing.bankItr.itrRecords[2] },
    ];

    if (Array.isArray(ebi.itrRecords) && ebi.itrRecords.length > 0) {
      if (isFieldTargeted('bankItr', 'itrRecords')) {
        ebi.itrRecords.slice(0, 3).forEach((rec, i) => {
          const idx = i as 0 | 1 | 2;
          const incomingAy = rec.assessmentYear?.trim() ?? '';
          const incomingDate = rec.filingDate?.trim() ?? '';
          const incomingIncome = rec.totalIncome?.trim() ?? '';

          const rowHasData = Boolean(nextItr[idx].filingDate.trim() || nextItr[idx].totalIncome.trim());
          if (incomingAy && (!nextItr[idx].assessmentYear.trim() || !rowHasData)) {
            nextItr[idx].assessmentYear = incomingAy;
          }
          nextItr[idx].filingDate = mergeScalar(
            'bankItr',
            'itrRecords',
            nextItr[idx].filingDate,
            incomingDate,
          );
          nextItr[idx].totalIncome = mergeScalar(
            'bankItr',
            'itrRecords',
            nextItr[idx].totalIncome,
            incomingIncome,
          );
        });
      } else {
        skippedUntargetedCount += 1;
      }
    }

    nextBankItr = {
      bankName: mergeScalar('bankItr', 'bankName', existing.bankItr.bankName, ebi.bankName),
      accountNo: mergeScalar('bankItr', 'accountNo', existing.bankItr.accountNo, ebi.accountNo),
      statementTallied: mergeScalar(
        'bankItr',
        'statementTallied',
        existing.bankItr.statementTallied,
        ebi.statementTallied,
      ),
      itrRecords: nextItr,
      overallStatus: mergeScalar('bankItr', 'overallStatus', existing.bankItr.overallStatus, ebi.overallStatus),
    };
  } else {
    skippedUntargetedCount += countNonEmptyFields(ebi as Record<string, unknown>);
  }

  // --- User-defined custom placeholders ---
  const existingCustom = existing.customFields ?? {};
  let nextCustom = existingCustom;
  if (extracted.customFields && typeof extracted.customFields === 'object') {
    let customMutated = false;
    const draftCustom = { ...existingCustom };
    for (const [key, rawVal] of Object.entries(extracted.customFields)) {
      const cleanVal = typeof rawVal === 'string' ? rawVal.trim() : '';
      if (!cleanVal) continue;
      if (!allowedCustomKeys.has(key)) {
        skippedUntargetedCount += 1;
        continue;
      }
      const existingVal = draftCustom[key] ?? '';
      const hasExisting = existingVal.trim().length > 0;
      const dottedKey = `custom.${key}`;
      if (hasExisting && !overwriteFields.has(dottedKey)) {
        if (existingVal.trim() !== cleanVal) {
          preservedFieldCount += 1;
        }
        continue;
      }
      draftCustom[key] = cleanVal;
      filledFieldCount += 1;
      customMutated = true;
    }
    if (customMutated) {
      nextCustom = draftCustom;
    }
  }

  return {
    mergedReport: {
      ...existing,
      caseReferenceNo: nextCaseRef,
      visitDate: nextVisitDate,
      verifierName: nextVerifierName,
      general: nextGeneral,
      residence: nextResidence,
      business: nextBusiness,
      bankItr: nextBankItr,
      customFields: nextCustom,
    },
    filledFieldCount,
    preservedFieldCount,
    skippedUntargetedCount,
  };
}
