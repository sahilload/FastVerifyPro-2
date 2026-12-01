import test from 'node:test';
import assert from 'node:assert/strict';
import { createEmptyReport } from '../data/bankTemplates';
import { ExtractedReportPayload, mergeExtractedReport } from './extractionMerge';

test('mergeExtractedReport fills empty fields and formats PAN, Aadhaar last-4, and UPPERCASE remarks', () => {
  const empty = createEmptyReport();
  const payload: ExtractedReportPayload = {
    general: {
      applicantName: 'Amit Kumar Verma',
      panNo: 'abkps4921m',
      aadhaarLast4: '4521 8932 9912',
    },
    residence: {
      fullAddress: 'Flat 12B, Rohini Sector 18, Delhi',
      monthlyRent: '15000',
      assetsSeen: ['TV', 'AC'],
      verifierRemarks: 'visit done at given address met applicant self.',
    },
    business: {
      firmName: 'Verma Hardware',
      businessRemarks: 'shop found open with regular customers.',
    },
    bankItr: {
      bankName: 'SBI',
      itrRecords: [{ assessmentYear: '2024-25', filingDate: '2024-07-15', totalIncome: '720000' }],
    },
  };

  const { mergedReport, filledFieldCount, preservedFieldCount, skippedUntargetedCount } =
    mergeExtractedReport(empty, payload);

  assert.equal(mergedReport.general.applicantName, 'Amit Kumar Verma');
  assert.equal(mergedReport.general.panNo, 'ABKPS4921M');
  assert.equal(mergedReport.general.aadhaarLast4, '9912');
  assert.equal(mergedReport.residence.fullAddress, 'Flat 12B, Rohini Sector 18, Delhi');
  assert.equal(mergedReport.residence.monthlyRent, '15000');
  assert.deepEqual(mergedReport.residence.assetsSeen, ['TV', 'AC']);
  assert.equal(mergedReport.residence.verifierRemarks, 'VISIT DONE AT GIVEN ADDRESS MET APPLICANT SELF.');
  assert.equal(mergedReport.business.firmName, 'Verma Hardware');
  assert.equal(mergedReport.business.businessRemarks, 'SHOP FOUND OPEN WITH REGULAR CUSTOMERS.');
  assert.equal(mergedReport.bankItr.bankName, 'SBI');
  assert.equal(mergedReport.bankItr.itrRecords[0].totalIncome, '720000');
  assert.ok(filledFieldCount >= 11);
  assert.equal(preservedFieldCount, 0);
  assert.equal(skippedUntargetedCount, 0);
});

test('mergeExtractedReport preserves existing filled fields without overwriting them', () => {
  const existing = createEmptyReport();
  existing.general.applicantName = 'PREFILLED APPLICANT';
  existing.residence.monthlyRent = '22000';
  existing.residence.assetsSeen = ['Fridge'];
  existing.business.firmName = 'EXISTING ENTERPRISES';
  existing.bankItr.itrRecords[0] = {
    assessmentYear: '2024-25',
    filingDate: '2024-07-01',
    totalIncome: '950000',
  };

  const payload: ExtractedReportPayload = {
    general: {
      applicantName: 'OVERWRITE ATTEMPT NAME',
      fatherOrHusbandName: 'Suresh Verma',
      panNo: 'ABCDE1234F',
    },
    residence: {
      monthlyRent: '15000',
      landmark: 'Near Metro Gate 2',
      assetsSeen: ['TV', 'Fridge'],
    },
    business: {
      firmName: 'NEW SHOP NAME',
      yearsInBusiness: '7',
    },
    bankItr: {
      bankName: 'HDFC Bank',
      itrRecords: [
        { assessmentYear: '2024-25', filingDate: '2024-07-29', totalIncome: '600000' },
        { assessmentYear: '2025-26', filingDate: '2025-07-20', totalIncome: '1050000' },
      ],
    },
  };

  const { mergedReport, filledFieldCount, preservedFieldCount } = mergeExtractedReport(existing, payload);

  // Existing filled fields MUST remain untouched
  assert.equal(mergedReport.general.applicantName, 'PREFILLED APPLICANT');
  assert.equal(mergedReport.residence.monthlyRent, '22000');
  assert.equal(mergedReport.business.firmName, 'EXISTING ENTERPRISES');
  assert.equal(mergedReport.bankItr.itrRecords[0].filingDate, '2024-07-01');
  assert.equal(mergedReport.bankItr.itrRecords[0].totalIncome, '950000');

  // Empty fields MUST be filled
  assert.equal(mergedReport.general.fatherOrHusbandName, 'Suresh Verma');
  assert.equal(mergedReport.general.panNo, 'ABCDE1234F');
  assert.equal(mergedReport.residence.landmark, 'Near Metro Gate 2');
  assert.equal(mergedReport.business.yearsInBusiness, '7');
  assert.equal(mergedReport.bankItr.bankName, 'HDFC Bank');
  assert.equal(mergedReport.bankItr.itrRecords[1].totalIncome, '1050000');

  // Assets union preserves existing and adds new
  assert.deepEqual(mergedReport.residence.assetsSeen, ['Fridge', 'TV']);
  assert.ok(filledFieldCount >= 7);
  assert.equal(preservedFieldCount, 5);
});

test('strict targetSections isolation fills ONLY targeted section and ignores untargeted sections completely', () => {
  const existing = createEmptyReport();
  const payload: ExtractedReportPayload = {
    general: {
      applicantName: 'Should Not Fill General',
      panNo: 'ABCDE1234F',
    },
    residence: {
      fullAddress: 'Flat 402, Shanti Residency, Rohini',
      monthlyRent: '18500',
      assetsSeen: ['TV', 'Wi-Fi'],
    },
    business: {
      firmName: 'Should Not Fill Business',
      yearsInBusiness: '8',
    },
    bankItr: {
      bankName: 'Should Not Fill Bank',
      itrRecords: [{ assessmentYear: '2024-25', filingDate: '2024-07-10', totalIncome: '900000' }],
    },
  };

  const result = mergeExtractedReport(existing, payload, {
    targetSections: ['residence'],
  });

  // Targeted section filled
  assert.equal(result.mergedReport.residence.fullAddress, 'Flat 402, Shanti Residency, Rohini');
  assert.equal(result.mergedReport.residence.monthlyRent, '18500');
  assert.deepEqual(result.mergedReport.residence.assetsSeen, ['TV', 'Wi-Fi']);
  assert.equal(result.filledFieldCount, 3);

  // Untargeted sections strictly untouched (exact same references and empty values)
  assert.strictEqual(result.mergedReport.general, existing.general);
  assert.strictEqual(result.mergedReport.business, existing.business);
  assert.strictEqual(result.mergedReport.bankItr, existing.bankItr);
  assert.equal(result.mergedReport.general.applicantName, '');
  assert.equal(result.mergedReport.business.firmName, '');
  assert.equal(result.mergedReport.bankItr.bankName, '');
  assert.ok(result.skippedUntargetedCount >= 6);
});

test('strict targetFields isolation fills ONLY explicitly requested fields and respects allowOverwriteFields', () => {
  const existing = createEmptyReport();
  existing.residence.monthlyRent = '14000';
  existing.residence.landmark = 'Existing Landmark';

  const payload: ExtractedReportPayload = {
    residence: {
      fullAddress: 'Plot 21, Sector 14, Jaipur',
      monthlyRent: '19500',
      landmark: 'Overwritten Landmark Attempt',
      stayingSinceYears: '6',
      assetsSeen: ['AC'],
    },
  };

  const result = mergeExtractedReport(existing, payload, {
    targetSections: ['residence'],
    targetFields: ['residence.fullAddress', 'residence.monthlyRent', 'residence.landmark'],
    allowOverwriteFields: ['residence.monthlyRent'],
  });

  // Explicitly targeted empty field filled
  assert.equal(result.mergedReport.residence.fullAddress, 'Plot 21, Sector 14, Jaipur');
  // Explicitly authorized overwrite updated
  assert.equal(result.mergedReport.residence.monthlyRent, '19500');
  // Existing filled field NOT authorized for overwrite stays preserved
  assert.equal(result.mergedReport.residence.landmark, 'Existing Landmark');
  // Untargeted fields inside the same section stay completely untouched
  assert.equal(result.mergedReport.residence.stayingSinceYears, '');
  assert.deepEqual(result.mergedReport.residence.assetsSeen, []);
  assert.equal(result.filledFieldCount, 2);
  assert.equal(result.preservedFieldCount, 1);
  assert.equal(result.skippedUntargetedCount, 2);
});

test('strict customPlaceholders isolation merges ONLY requested custom keys and preserves existing custom values', () => {
  const existing = createEmptyReport();
  existing.customFields = { branch_code: 'EXISTING-01' };

  const payload: ExtractedReportPayload = {
    general: { applicantName: 'Should Not Fill' },
    customFields: {
      branch_code: 'OVERWRITE-99',
      loan_officer: 'R. K. VERMA',
      unrequested_extra_key: 'MUST BE IGNORED',
    },
  };

  const result = mergeExtractedReport(existing, payload, {
    targetSections: [],
    targetFields: [],
    customPlaceholders: ['branch_code', 'loan_officer'],
  });

  assert.equal(result.mergedReport.general.applicantName, '');
  assert.equal(result.mergedReport.customFields.branch_code, 'EXISTING-01');
  assert.equal(result.mergedReport.customFields.loan_officer, 'R. K. VERMA');
  assert.equal(result.mergedReport.customFields.unrequested_extra_key, undefined);
  assert.equal(result.filledFieldCount, 1);
  assert.equal(result.preservedFieldCount, 1);
  assert.ok(result.skippedUntargetedCount >= 2);
});
