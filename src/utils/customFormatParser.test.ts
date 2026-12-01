import test from 'node:test';
import assert from 'node:assert/strict';
import PizZip from 'pizzip';
import {
  extractPlaceholdersFromDocxBase64,
  extractPlaceholdersFromText,
  formatPlaceholderLabel,
  renderCustomTextFormat,
  resolveFormatScope,
} from './customFormatParser';

function buildDocxWithParts(documentXml: string, headerXml?: string): string {
  const zip = new PizZip();
  zip.file(
    'word/document.xml',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:body>${documentXml}</w:body>
</w:document>`,
  );
  if (headerXml) {
    zip.file(
      'word/header1.xml',
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:hdr xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  ${headerXml}
</w:hdr>`,
    );
  }
  return zip.generate({ type: 'base64' });
}

test('extractPlaceholdersFromText extracts unique placeholders in document order', () => {
  const text = `
    Applicant: {applicant_name}
    Address: { residence_address }
    Repeat: {applicant_name}
    Branch Code: {loan_branch_code}
  `;
  assert.deepEqual(extractPlaceholdersFromText(text), [
    'applicant_name',
    'residence_address',
    'loan_branch_code',
  ]);
});

test('extractPlaceholdersFromDocxBase64 reassembles split Word XML runs and scans headers', () => {
  const base64 = buildDocxWithParts(
    `
      <w:p>
        <w:r><w:t>Name: {applicant</w:t></w:r>
        <w:r><w:t>_name}</w:t></w:r>
      </w:p>
      <w:p>
        <w:r><w:t>Rent: {rent_amount} | Custom: {branch</w:t></w:r>
        <w:r><w:t>_code}</w:t></w:r>
      </w:p>
    `,
    `<w:p><w:r><w:t>Ref: {case_ref}</w:t></w:r></w:p>`,
  );

  const placeholders = extractPlaceholdersFromDocxBase64(base64);
  assert.ok(placeholders.includes('applicant_name'));
  assert.ok(placeholders.includes('rent_amount'));
  assert.ok(placeholders.includes('branch_code'));
  assert.ok(placeholders.includes('case_ref'));
});

test('resolveFormatScope separates standard FI fields from custom placeholders', () => {
  const scope = resolveFormatScope([
    'case_ref',
    'applicant_name',
    'residence_address',
    'rent_amount',
    'loan_product',
  ]);

  assert.deepEqual(scope.targetSections, ['general', 'residence']);
  assert.ok(scope.targetFields.includes('meta.caseReferenceNo'));
  assert.ok(scope.targetFields.includes('general.applicantName'));
  assert.ok(scope.targetFields.includes('residence.fullAddress'));
  assert.ok(scope.targetFields.includes('residence.monthlyRent'));
  assert.deepEqual(scope.mappedPlaceholders, [
    'case_ref',
    'applicant_name',
    'residence_address',
    'rent_amount',
  ]);
  assert.deepEqual(scope.customPlaceholders, ['loan_product']);
});

test('renderCustomTextFormat substitutes only provided template placeholders and leaves missing values blank', () => {
  const tpl = 'Applicant: {applicant_name}\nAddress: {residence_address}\nProduct: {loan_product}';
  const rendered = renderCustomTextFormat(tpl, {
    applicant_name: 'ANITA MEHTA',
    loan_product: 'HOME LOAN',
  });
  assert.equal(rendered, 'Applicant: ANITA MEHTA\nAddress: \nProduct: HOME LOAN');
  assert.equal(formatPlaceholderLabel('loan_product'), 'Loan Product');
  assert.equal(formatPlaceholderLabel('chk_rented'), 'Checkbox: Rented');
});
