import PizZip from 'pizzip';
import { FormSectionKey } from '../types/fiReport';

/**
 * Maps standard {placeholder} tags found inside a user's custom .docx or text format
 * to the exact FiReportData field keys allowed to be filled.
 */
export const PLACEHOLDER_TO_REPORT_FIELDS: Record<string, string[]> = {
  // Metadata (root-level)
  case_ref: ['meta.caseReferenceNo'],
  visit_date: ['meta.visitDate'],
  verifier_name: ['meta.verifierName'],

  // General
  applicant_name: ['general.applicantName'],
  father_name: ['general.fatherOrHusbandName'],
  gender: ['general.gender'],
  resident_status: ['general.residentStatus'],
  pan_no: ['general.panNo'],
  aadhaar_masked: ['general.aadhaarLast4'],
  aadhaar_last4: ['general.aadhaarLast4'],
  dob: ['general.dob'],
  qualification: ['general.qualification'],
  marital_status: ['general.maritalStatus'],
  spouse_working: ['general.spouseWorking'],
  employment_type: ['general.employmentType'],
  chk_salaried: ['general.employmentType'],
  chk_business: ['general.employmentType'],

  // Residence
  address_tallied: ['residence.addressTallied'],
  chk_addr_yes: ['residence.addressTallied'],
  chk_addr_no: ['residence.addressTallied'],
  residence_address: ['residence.fullAddress'],
  landmark: ['residence.landmark'],
  staying_since: ['residence.stayingSinceYears'],
  name_plate_seen: ['residence.namePlateSeen'],
  chk_nameplate_yes: ['residence.namePlateSeen'],
  chk_nameplate_no: ['residence.namePlateSeen'],
  nature_of_residence: ['residence.natureOfResidence'],
  chk_owned: ['residence.natureOfResidence'],
  chk_rented: ['residence.natureOfResidence'],
  chk_family: ['residence.natureOfResidence'],
  chk_pg: ['residence.natureOfResidence'],
  chk_company_provided: ['residence.natureOfResidence'],
  rent_amount: ['residence.monthlyRent', 'residence.natureOfResidence'],
  type_of_residence: ['residence.typeOfResidence'],
  chk_flat: ['residence.typeOfResidence'],
  chk_independent: ['residence.typeOfResidence'],
  person_contacted: ['residence.personContacted', 'residence.personRelation'],
  person_relation: ['residence.personRelation'],
  locality_type: ['residence.localityType'],
  living_standard: ['residence.livingStandard'],
  assets_seen: ['residence.assetsSeen'],
  chk_tv: ['residence.assetsSeen'],
  chk_ac: ['residence.assetsSeen'],
  chk_fridge: ['residence.assetsSeen'],
  chk_wm: ['residence.assetsSeen'],
  chk_sofa: ['residence.assetsSeen'],
  chk_laptop: ['residence.assetsSeen'],
  chk_wifi: ['residence.assetsSeen'],
  vehicle_details: ['residence.vehicleDetails'],
  total_family_members: ['residence.totalFamilyMembers'],
  earning_members: ['residence.earningMembers'],
  neighbour_name: [
    'residence.neighbour1Name',
    'residence.neighbour1Confirmation',
    'residence.neighbour2Name',
    'residence.neighbour2Confirmation',
  ],
  neighbour_1_name: ['residence.neighbour1Name'],
  neighbour_1_status: ['residence.neighbour1Confirmation'],
  neighbour_2_name: ['residence.neighbour2Name'],
  neighbour_2_status: ['residence.neighbour2Confirmation'],
  residence_remarks: ['residence.verifierRemarks'],
  supervisor_name: ['residence.supervisorName'],
  residence_status: ['residence.status'],
  chk_res_positive: ['residence.status'],
  chk_res_negative: ['residence.status'],

  // Business
  firm_name: ['business.firmName'],
  business_address: ['business.businessAddress'],
  business_ownership: ['business.ownership'],
  chk_biz_owned: ['business.ownership'],
  chk_biz_rented: ['business.ownership'],
  business_rent: ['business.businessRent', 'business.ownership'],
  years_in_business: ['business.yearsInBusiness'],
  employees_count: ['business.employeesCount'],
  nature_of_business: ['business.natureOfBusiness'],
  business_remarks: ['business.businessRemarks'],
  business_status: ['business.supervisorStatus'],

  // Bank & ITR
  bank_name: ['bankItr.bankName'],
  account_no: ['bankItr.accountNo'],
  statement_tallied: ['bankItr.statementTallied'],
  chk_stmt_yes: ['bankItr.statementTallied'],
  chk_stmt_no: ['bankItr.statementTallied'],
  itr_ay_1: ['bankItr.itrRecords'],
  itr_date_1: ['bankItr.itrRecords'],
  itr_income_1: ['bankItr.itrRecords'],
  itr_ay_2: ['bankItr.itrRecords'],
  itr_date_2: ['bankItr.itrRecords'],
  itr_income_2: ['bankItr.itrRecords'],
  itr_ay_3: ['bankItr.itrRecords'],
  itr_date_3: ['bankItr.itrRecords'],
  itr_income_3: ['bankItr.itrRecords'],
  overall_status: ['bankItr.overallStatus'],
  chk_positive: ['bankItr.overallStatus'],
  chk_negative: ['bankItr.overallStatus'],
  chk_refer: ['bankItr.overallStatus'],
};

const VALID_SECTION_SET = new Set<FormSectionKey>(['general', 'residence', 'business', 'bankItr']);

export interface ResolvedFormatScope {
  /** Standard sections referenced by the user's custom format */
  targetSections: FormSectionKey[];
  /** Exact dotted field keys referenced by the user's custom format (e.g. 'general.applicantName') */
  targetFields: string[];
  /** Placeholders recognized as standard FI fields */
  mappedPlaceholders: string[];
  /** Additional user-defined placeholders (e.g. 'loan_product', 'branch_code') not in standard FI fields */
  customPlaceholders: string[];
}

function base64ToUint8Array(base64: string): Uint8Array {
  const clean = base64.includes(',') ? base64.slice(base64.indexOf(',') + 1) : base64;
  if (typeof Buffer !== 'undefined') {
    return new Uint8Array(Buffer.from(clean, 'base64'));
  }
  const binary = atob(clean);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

/**
 * Extracts unique normalized {placeholder_name} keys from a custom text format.
 */
export function extractPlaceholdersFromText(text: string): string[] {
  const regex = /\{\s*([a-zA-Z][a-zA-Z0-9_]*)\s*\}/g;
  const seen = new Set<string>();
  const ordered: string[] = [];
  let match: RegExpExecArray | null = regex.exec(text);
  while (match) {
    const key = match[1].trim();
    if (key && !seen.has(key)) {
      seen.add(key);
      ordered.push(key);
    }
    match = regex.exec(text);
  }
  return ordered;
}

/**
 * Extracts unique {placeholder} tags from an uploaded .docx file (document, headers, footers),
 * safely joining XML runs that Word often splits mid-placeholder.
 */
export function extractPlaceholdersFromDocxBase64(base64: string): string[] {
  const bytes = base64ToUint8Array(base64);
  const zip = new PizZip(bytes);
  const xmlPaths = Object.keys(zip.files).filter(
    (name) =>
      name === 'word/document.xml' ||
      /^word\/header\d*\.xml$/.test(name) ||
      /^word\/footer\d*\.xml$/.test(name),
  );

  const seen = new Set<string>();
  const ordered: string[] = [];

  for (const xmlPath of xmlPaths) {
    const file = zip.file(xmlPath);
    if (!file) continue;
    // Extract and concatenate <w:t> nodes per <w:p> paragraph so split Word runs like
    // <w:r><w:t>{applicant</w:t></w:r>\n<w:r><w:t>_name}</w:t></w:r> reassemble cleanly
    const xml = file.asText();
    const paragraphs = xml.match(/<w:p\b[\s\S]*?<\/w:p>/g) ?? [xml];
    const plainText = paragraphs
      .map((para) => {
        const parts: string[] = [];
        const tRegex = /<w:t\b[^>]*>([\s\S]*?)<\/w:t>/g;
        let tMatch: RegExpExecArray | null = tRegex.exec(para);
        while (tMatch) {
          parts.push(tMatch[1]);
          tMatch = tRegex.exec(para);
        }
        return parts.join('');
      })
      .join('\n');
    for (const tag of extractPlaceholdersFromText(plainText)) {
      if (!seen.has(tag)) {
        seen.add(tag);
        ordered.push(tag);
      }
    }
  }

  return ordered;
}

/**
 * Resolves the exact sections, standard field keys, and custom placeholder keys
 * permitted to be filled for a user's custom format.
 */
export function resolveFormatScope(placeholders: string[]): ResolvedFormatScope {
  const sectionSet = new Set<FormSectionKey>();
  const fieldSet = new Set<string>();
  const mappedPlaceholders: string[] = [];
  const customPlaceholders: string[] = [];

  for (const rawKey of placeholders) {
    const key = rawKey.trim();
    if (!key) continue;
    const mapped = PLACEHOLDER_TO_REPORT_FIELDS[key];
    if (mapped && mapped.length > 0) {
      mappedPlaceholders.push(key);
      for (const fieldKey of mapped) {
        fieldSet.add(fieldKey);
        const [section] = fieldKey.split('.');
        if (VALID_SECTION_SET.has(section as FormSectionKey)) {
          sectionSet.add(section as FormSectionKey);
        }
      }
    } else {
      customPlaceholders.push(key);
    }
  }

  return {
    targetSections: Array.from(sectionSet),
    targetFields: Array.from(fieldSet),
    mappedPlaceholders,
    customPlaceholders,
  };
}

/**
 * Renders a user's custom plain-text format by substituting ONLY the {placeholders}
 * present in their template with corresponding values (never inventing extra fields).
 */
export function renderCustomTextFormat(
  textTemplate: string,
  templateData: Record<string, string>,
): string {
  return textTemplate.replace(/\{\s*([a-zA-Z][a-zA-Z0-9_]*)\s*\}/g, (_match, rawKey: string) => {
    const key = rawKey.trim();
    return templateData[key] ?? '';
  });
}

export function formatPlaceholderLabel(key: string): string {
  return key
    .replace(/^chk_/, 'Checkbox: ')
    .replace(/_/g, ' ')
    .replace(/\b\w/g, (ch) => ch.toUpperCase());
}
