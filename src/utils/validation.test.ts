import test from 'node:test';
import assert from 'node:assert/strict';
import { createEmptyReport } from '../data/bankTemplates';
import { FiReportData } from '../types/fiReport';
import {
  buildTemplateData,
  countErrorsBySection,
  extractAadhaarLast4,
  formatBankingRemarks,
  formatPan,
  maskAadhaar,
  validateFiReport,
} from './validation';

function buildCompleteTestReport(): FiReportData {
  const r = createEmptyReport('Verifier A', 'Supervisor B');
  r.caseReferenceNo = 'CASE-101';
  r.visitDate = '2026-11-28';
  r.general = {
    applicantName: 'RAJESH KUMAR SHARMA',
    fatherOrHusbandName: 'MAHESH CHAND SHARMA',
    gender: 'Male',
    residentStatus: 'Resident Indian',
    panNo: 'ABKPS4921M',
    aadhaarLast4: '7842',
    dob: '1986-08-14',
    qualification: 'B.Com',
    maritalStatus: 'Married',
    spouseWorking: 'No',
    employmentType: 'Business',
  };
  r.residence = {
    addressTallied: 'Yes',
    fullAddress: 'Flat 402, Shanti Residency, Rohini',
    landmark: 'Near Metro Pillar 412',
    stayingSinceYears: '6',
    namePlateSeen: 'Yes',
    natureOfResidence: 'Rented',
    monthlyRent: '18500',
    typeOfResidence: 'Flat',
    personContacted: 'Rajesh Kumar Sharma',
    personRelation: 'Self',
    localityType: 'Middle Class',
    livingStandard: 'Satisfactory',
    assetsSeen: ['TV', 'AC'],
    vehicleDetails: 'Maruti Baleno',
    totalFamilyMembers: '4',
    earningMembers: '1',
    neighbour1Name: 'Mr. Arvind Gupta',
    neighbour1Confirmation: 'Confirmed',
    neighbour2Name: 'Mrs. Kavita Jain',
    neighbour2Confirmation: 'Confirmed',
    verifierRemarks: 'VISIT AT GIVEN ADDRESS POSITIVE.',
    supervisorName: 'Supervisor B',
    status: 'POSITIVE',
  };
  r.business = {
    firmName: 'SHARMA ELECTRICALS',
    businessAddress: 'Shop 12, Sector 16, Rohini',
    ownership: 'Rented',
    businessRent: '28000',
    yearsInBusiness: '8',
    employeesCount: '4',
    natureOfBusiness: 'Electrical Goods',
    businessRemarks: 'SHOP OPEN AND VERIFIED.',
    supervisorStatus: 'POSITIVE',
  };
  r.bankItr = {
    bankName: 'HDFC Bank',
    accountNo: '50100238941278',
    statementTallied: 'Yes',
    itrRecords: [
      { assessmentYear: '2024-25', filingDate: '2024-07-28', totalIncome: '845000' },
      { assessmentYear: '', filingDate: '', totalIncome: '' },
      { assessmentYear: '', filingDate: '', totalIncome: '' },
    ],
    overallStatus: 'POSITIVE',
  };
  r.customFields = { loan_branch_code: 'DEL-402' };
  return r;
}

test('createEmptyReport starts 100% blank with no pre-filled preset defaults', () => {
  const empty = createEmptyReport();
  assert.equal(empty.caseReferenceNo, '');
  assert.equal(empty.visitDate, '');
  assert.equal(empty.verifierName, '');
  assert.equal(empty.general.residentStatus, '');
  assert.equal(empty.bankItr.itrRecords[0].assessmentYear, '');
});

test('maskAadhaar preserves only last 4 digits for privacy', () => {
  assert.equal(extractAadhaarLast4('4521 8932 7842'), '7842');
  assert.equal(maskAadhaar('452189327842'), 'XXXX-XXXX-7842');
  assert.equal(maskAadhaar('7842'), 'XXXX-XXXX-7842');
  assert.equal(maskAadhaar(''), '');
});

test('formatPan uppercases and strips invalid symbols', () => {
  assert.equal(formatPan('abkps-4921m'), 'ABKPS4921M');
});

test('formatBankingRemarks normalizes whitespace and uppercases remarks', () => {
  assert.equal(
    formatBankingRemarks('  visit at given   address met applicant self. '),
    'VISIT AT GIVEN ADDRESS MET APPLICANT SELF.',
  );
});

test('validateFiReport scopes mandatory checks strictly to targetFields when custom template is active', () => {
  const empty = createEmptyReport();
  const scopedErrors = validateFiReport(empty, [
    'general.applicantName',
    'residence.fullAddress',
  ]);
  assert.equal(scopedErrors.length, 2);
  assert.deepEqual(
    scopedErrors.map((e) => `${e.section}.${e.field}`),
    ['general.applicantName', 'residence.fullAddress'],
  );

  // Full report without targetFields checks all 4 sections
  const allErrors = validateFiReport(empty);
  const bySection = countErrorsBySection(allErrors);
  assert.ok(bySection.general >= 6);
  assert.ok(bySection.residence >= 10);
  assert.ok(bySection.business >= 5);
  assert.ok(bySection.bankItr >= 4);
});

test('validateFiReport passes complete case and enforces conditional monthly rent for Rented homes', () => {
  const full = buildCompleteTestReport();
  assert.equal(validateFiReport(full).length, 0);

  const missingRent = {
    ...full,
    residence: { ...full.residence, natureOfResidence: 'Rented' as const, monthlyRent: '' },
  };
  const rentErrors = validateFiReport(missingRent);
  assert.equal(rentErrors.length, 1);
  assert.equal(rentErrors[0].field, 'monthlyRent');
});

test('buildTemplateData leaves empty fields genuinely blank (no fabricated N/A) and merges customFields', () => {
  const empty = createEmptyReport();
  const blankData = buildTemplateData(empty);
  assert.equal(blankData.applicant_name, '');
  assert.equal(blankData.residence_address, '');
  assert.equal(blankData.resident_status, '');
  assert.equal(blankData.verifier_name, '');

  const data = buildTemplateData(buildCompleteTestReport(), 'Client Custom FI');
  assert.equal(data.format_name, 'Client Custom FI');
  assert.equal(data.applicant_name, 'RAJESH KUMAR SHARMA');
  assert.equal(data.pan_no, 'ABKPS4921M');
  assert.equal(data.aadhaar_masked, 'XXXX-XXXX-7842');
  assert.equal(data.chk_rented, '☑');
  assert.equal(data.chk_owned, '☐');
  assert.equal(data.loan_branch_code, 'DEL-402');
});
