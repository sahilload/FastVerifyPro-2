import {
  FieldValidationError,
  FiReportData,
  FormSectionKey,
} from '../types/fiReport';

const PAN_REGEX = /^[A-Z]{5}[0-9]{4}[A-Z]$/;

/**
 * Extracts only the last 4 digits from any Aadhaar input string and masks it
 * for Indian banking privacy compliance (XXXX-XXXX-1234).
 */
export function extractAadhaarLast4(input: string): string {
  const digits = input.replace(/\D/g, '');
  if (!digits) return '';
  return digits.slice(-4);
}

export function maskAadhaar(last4OrRaw: string): string {
  const last4 = extractAadhaarLast4(last4OrRaw);
  if (!last4) return '';
  return `XXXX-XXXX-${last4.padStart(4, 'X')}`;
}

export function formatPan(input: string): string {
  return input.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 10);
}

export function formatBankingRemarks(text: string): string {
  return text.replace(/\s+/g, ' ').trim().toUpperCase();
}

export function formatInr(value: string): string {
  const clean = String(value ?? '').trim();
  if (!clean) return '';
  const num = Number(clean.replace(/[^\d.]/g, ''));
  if (Number.isNaN(num)) return clean;
  return `Rs. ${num.toLocaleString('en-IN')}/-`;
}

/**
 * Validates fields in the report. When `scopedFields` is provided (from the user's custom format),
 * validates ONLY the fields present in the user's format rather than forcing unrelated fields.
 */
export function validateFiReport(
  report: FiReportData,
  scopedFields?: string[],
): FieldValidationError[] {
  const errors: FieldValidationError[] = [];
  const scopeSet = scopedFields && scopedFields.length > 0 ? new Set(scopedFields) : null;

  const isInScope = (section: FormSectionKey, field: string) =>
    !scopeSet || scopeSet.has(`${section}.${field}`);

  const req = (
    section: FormSectionKey,
    field: string,
    label: string,
    value: string | undefined,
    customMessage?: string,
  ) => {
    if (!isInScope(section, field)) return;
    if (!value || !value.trim()) {
      errors.push({
        section,
        field,
        label,
        message: customMessage ?? `${label} is required`,
      });
    }
  };

  // 1. General Details
  req('general', 'applicantName', 'Applicant Name', report.general.applicantName);
  req('general', 'fatherOrHusbandName', 'Father / Husband Name', report.general.fatherOrHusbandName);
  req('general', 'gender', 'Gender', report.general.gender);
  req('general', 'panNo', 'PAN Number', report.general.panNo);
  if (
    isInScope('general', 'panNo') &&
    report.general.panNo.trim() &&
    !PAN_REGEX.test(report.general.panNo.trim().toUpperCase())
  ) {
    errors.push({
      section: 'general',
      field: 'panNo',
      label: 'PAN Number',
      message: 'PAN must follow 10-char format (e.g. ABCDE1234F)',
    });
  }
  if (isInScope('general', 'aadhaarLast4')) {
    const last4 = extractAadhaarLast4(report.general.aadhaarLast4);
    if (last4.length !== 4) {
      errors.push({
        section: 'general',
        field: 'aadhaarLast4',
        label: 'Aadhaar (Last 4 Digits)',
        message: 'Enter exactly the last 4 digits of Aadhaar',
      });
    }
  }
  req('general', 'dob', 'Date of Birth', report.general.dob);
  req('general', 'employmentType', 'Employment Type', report.general.employmentType);

  // 2. Residence Verification
  req('residence', 'addressTallied', 'Address Tallied', report.residence.addressTallied);
  req('residence', 'fullAddress', 'Residence Address', report.residence.fullAddress);
  req('residence', 'landmark', 'Landmark', report.residence.landmark);
  req('residence', 'stayingSinceYears', 'Staying Since (Years)', report.residence.stayingSinceYears);
  req('residence', 'natureOfResidence', 'Nature of Residence', report.residence.natureOfResidence);
  if (
    isInScope('residence', 'monthlyRent') &&
    report.residence.natureOfResidence === 'Rented' &&
    !report.residence.monthlyRent.trim()
  ) {
    errors.push({
      section: 'residence',
      field: 'monthlyRent',
      label: 'Monthly Rent',
      message: 'Monthly rent is mandatory for rented residences',
    });
  }
  req('residence', 'typeOfResidence', 'Type of Residence', report.residence.typeOfResidence);
  req('residence', 'personContacted', 'Person Contacted', report.residence.personContacted);
  req('residence', 'totalFamilyMembers', 'Total Family Members', report.residence.totalFamilyMembers);
  req('residence', 'earningMembers', 'Earning Members', report.residence.earningMembers);
  req('residence', 'neighbour1Name', 'Neighbour 1 Name', report.residence.neighbour1Name);
  req('residence', 'verifierRemarks', 'Residence Verifier Remarks', report.residence.verifierRemarks);
  req('residence', 'supervisorName', 'Supervisor Name', report.residence.supervisorName);
  req('residence', 'status', 'Residence Status', report.residence.status);

  // 3. Business / Employment Verification
  req('business', 'firmName', 'Firm / Employer Name', report.business.firmName);
  req('business', 'businessAddress', 'Business / Office Address', report.business.businessAddress);
  req('business', 'yearsInBusiness', 'Years in Business / Service', report.business.yearsInBusiness);
  req('business', 'natureOfBusiness', 'Nature of Business / Role', report.business.natureOfBusiness);
  req('business', 'businessRemarks', 'Business Remarks', report.business.businessRemarks);
  req('business', 'supervisorStatus', 'Business Supervisor Status', report.business.supervisorStatus);

  // 4. Bank & ITR Verification
  req('bankItr', 'bankName', 'Bank Name', report.bankItr.bankName);
  req('bankItr', 'accountNo', 'Account Number', report.bankItr.accountNo);
  req('bankItr', 'statementTallied', 'Statement Tallied', report.bankItr.statementTallied);
  req('bankItr', 'overallStatus', 'Overall Report Status', report.bankItr.overallStatus);

  return errors;
}

export function countErrorsBySection(errors: FieldValidationError[]): Record<FormSectionKey, number> {
  const counts: Record<FormSectionKey, number> = {
    general: 0,
    residence: 0,
    business: 0,
    bankItr: 0,
  };
  for (const err of errors) {
    counts[err.section] += 1;
  }
  return counts;
}

export function getFieldError(
  errors: FieldValidationError[],
  section: FormSectionKey,
  field: string,
): string | undefined {
  return errors.find((e) => e.section === section && e.field === field)?.message;
}

const chk = (condition: boolean): string => (condition ? '☑' : '☐');

/**
 * Builds the flat placeholder dictionary consumed by docxtemplater and custom text formats.
 * Strictly avoids fabricating preset defaults or "N/A" placeholders for blank fields.
 */
export function buildTemplateData(
  report: FiReportData,
  formatName = '',
): Record<string, string> {
  const g = report.general;
  const r = report.residence;
  const b = report.business;
  const bi = report.bankItr;
  const [itr1, itr2, itr3] = bi.itrRecords;

  const neighboursCombined = [
    r.neighbour1Name
      ? `${r.neighbour1Name}${r.neighbour1Confirmation ? ` (${r.neighbour1Confirmation})` : ''}`
      : '',
    r.neighbour2Name
      ? `${r.neighbour2Name}${r.neighbour2Confirmation ? ` (${r.neighbour2Confirmation})` : ''}`
      : '',
  ]
    .filter(Boolean)
    .join('; ');

  const assets = new Set(r.assetsSeen.map((a) => a.toLowerCase()));

  const standardData: Record<string, string> = {
    // Metadata
    format_name: formatName,
    case_ref: report.caseReferenceNo,
    visit_date: report.visitDate,
    verifier_name: report.verifierName,

    // General Details
    applicant_name: g.applicantName,
    father_name: g.fatherOrHusbandName,
    gender: g.gender,
    resident_status: g.residentStatus,
    pan_no: formatPan(g.panNo),
    aadhaar_masked: maskAadhaar(g.aadhaarLast4),
    aadhaar_last4: extractAadhaarLast4(g.aadhaarLast4),
    dob: g.dob,
    qualification: g.qualification,
    marital_status: g.maritalStatus,
    spouse_working: g.spouseWorking,
    employment_type: g.employmentType,

    // Residence Verification
    address_tallied: r.addressTallied,
    residence_address: r.fullAddress,
    landmark: r.landmark,
    staying_since: r.stayingSinceYears ? `${r.stayingSinceYears} Years` : '',
    name_plate_seen: r.namePlateSeen,
    nature_of_residence: r.natureOfResidence,
    rent_amount: r.monthlyRent ? formatInr(r.monthlyRent) : '',
    type_of_residence: r.typeOfResidence,
    person_contacted: r.personContacted
      ? `${r.personContacted}${r.personRelation ? ` (${r.personRelation})` : ''}`
      : '',
    person_relation: r.personRelation,
    locality_type: r.localityType,
    living_standard: r.livingStandard,
    assets_seen: r.assetsSeen.length > 0 ? r.assetsSeen.join(', ') : '',
    vehicle_details: r.vehicleDetails,
    total_family_members: r.totalFamilyMembers,
    earning_members: r.earningMembers,
    neighbour_name: neighboursCombined,
    neighbour_1_name: r.neighbour1Name,
    neighbour_1_status: r.neighbour1Confirmation,
    neighbour_2_name: r.neighbour2Name,
    neighbour_2_status: r.neighbour2Confirmation,
    residence_remarks: r.verifierRemarks ? formatBankingRemarks(r.verifierRemarks) : '',
    supervisor_name: r.supervisorName,
    residence_status: r.status,

    // Business Verification
    firm_name: b.firmName,
    business_address: b.businessAddress,
    business_ownership: b.ownership,
    business_rent: b.businessRent ? formatInr(b.businessRent) : '',
    years_in_business: b.yearsInBusiness ? `${b.yearsInBusiness} Years` : '',
    employees_count: b.employeesCount,
    nature_of_business: b.natureOfBusiness,
    business_remarks: b.businessRemarks ? formatBankingRemarks(b.businessRemarks) : '',
    business_status: b.supervisorStatus,

    // Bank & ITR Verification
    bank_name: bi.bankName,
    account_no: bi.accountNo,
    statement_tallied: bi.statementTallied,
    itr_ay_1: itr1?.assessmentYear || '',
    itr_date_1: itr1?.filingDate || '',
    itr_income_1: itr1?.totalIncome ? formatInr(itr1.totalIncome) : '',
    itr_ay_2: itr2?.assessmentYear || '',
    itr_date_2: itr2?.filingDate || '',
    itr_income_2: itr2?.totalIncome ? formatInr(itr2.totalIncome) : '',
    itr_ay_3: itr3?.assessmentYear || '',
    itr_date_3: itr3?.filingDate || '',
    itr_income_3: itr3?.totalIncome ? formatInr(itr3.totalIncome) : '',
    overall_status: bi.overallStatus,

    // Checkbox Tags (☑ / ☐)
    chk_owned: chk(r.natureOfResidence === 'Owned'),
    chk_rented: chk(r.natureOfResidence === 'Rented'),
    chk_family: chk(r.natureOfResidence === 'Family'),
    chk_pg: chk(r.natureOfResidence === 'PG'),
    chk_company_provided: chk(r.natureOfResidence === 'Company Provided'),
    chk_flat: chk(r.typeOfResidence === 'Flat'),
    chk_independent: chk(r.typeOfResidence === 'Independent House'),
    chk_salaried: chk(g.employmentType === 'Salaried'),
    chk_business: chk(g.employmentType === 'Business' || g.employmentType === 'Self-Employed Professional'),
    chk_addr_yes: chk(r.addressTallied === 'Yes'),
    chk_addr_no: chk(r.addressTallied === 'No'),
    chk_nameplate_yes: chk(r.namePlateSeen === 'Yes'),
    chk_nameplate_no: chk(r.namePlateSeen === 'No'),
    chk_biz_owned: chk(b.ownership === 'Owned'),
    chk_biz_rented: chk(b.ownership === 'Rented' || b.ownership === 'Leased'),
    chk_stmt_yes: chk(bi.statementTallied === 'Yes'),
    chk_stmt_no: chk(bi.statementTallied === 'No'),
    chk_positive: chk(bi.overallStatus === 'POSITIVE'),
    chk_negative: chk(bi.overallStatus === 'NEGATIVE'),
    chk_refer: chk(bi.overallStatus === 'REFER'),
    chk_res_positive: chk(r.status === 'POSITIVE'),
    chk_res_negative: chk(r.status === 'NEGATIVE'),
    chk_tv: chk(assets.has('tv')),
    chk_ac: chk(assets.has('ac')),
    chk_fridge: chk(assets.has('fridge')),
    chk_wm: chk(assets.has('washing machine')),
    chk_sofa: chk(assets.has('sofa')),
    chk_laptop: chk(assets.has('laptop')),
    chk_wifi: chk(assets.has('wi-fi')),
  };

  // Overlay user-defined custom placeholder values without overriding standard keys
  return {
    ...(report.customFields ?? {}),
    ...standardData,
  };
}
