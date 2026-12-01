import test from 'node:test';
import assert from 'node:assert/strict';
import PizZip from 'pizzip';
import { createEmptyReport } from '../data/bankTemplates';
import { UploadedAttachment } from '../types/fiReport';
import {
  extractPlaceholdersFromDocxBase64,
  renderCustomTextFormat,
} from './customFormatParser';
import { fillDocxReportBuffer, selectSitePhotosForAnnexure } from './docxEngine';
import { buildTemplateData } from './validation';

// Minimal valid 1x1 JPEG base64 for deterministic annexure embedding test
const TINY_JPEG_DATA_URL =
  'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAP//////////////////////////////////////////////////////////////////////////////////////wgALCAABAAEBAREA/8QAFBABAAAAAAAAAAAAAAAAAAAAAP/aAAgBAQABPxA=';

function buildCustomUserDocxBase64(bodyXml: string): string {
  const zip = new PizZip();
  zip.file(
    '[Content_Types].xml',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>
</Types>`,
  );
  zip.file(
    '_rels/.rels',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>
</Relationships>`,
  );
  zip.file(
    'word/_rels/document.xml.rels',
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"></Relationships>',
  );
  zip.file(
    'word/document.xml',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:body>${bodyXml}</w:body>
</w:document>`,
  );
  return zip.generate({ type: 'base64' });
}

test('selectSitePhotosForAnnexure separates ID documents from House/Shop photos', () => {
  const attachments: UploadedAttachment[] = [
    {
      id: '1',
      name: 'pan_card.jpg',
      mimeType: 'image/jpeg',
      sizeBytes: 12000,
      dataUrl: TINY_JPEG_DATA_URL,
      category: 'ID_DOCUMENT',
      addedAt: '2026-11-24T10:00:00Z',
    },
    {
      id: '2',
      name: 'house_front.jpg',
      mimeType: 'image/jpeg',
      sizeBytes: 85000,
      dataUrl: TINY_JPEG_DATA_URL,
      category: 'RESIDENCE_PHOTO',
      geo: {
        latitude: 28.73294,
        longitude: 77.11991,
        address: 'Sector 18 Rohini, New Delhi',
        capturedAt: '24 Nov 2026, 11:30 AM',
      },
      addedAt: '2026-11-24T10:01:00Z',
    },
    {
      id: '3',
      name: 'shop_board.jpg',
      mimeType: 'image/jpeg',
      sizeBytes: 91000,
      dataUrl: TINY_JPEG_DATA_URL,
      category: 'BUSINESS_PHOTO',
      addedAt: '2026-11-24T10:02:00Z',
    },
  ];

  const selected = selectSitePhotosForAnnexure(attachments);
  assert.equal(selected.length, 2);
  assert.deepEqual(
    selected.map((s) => s.id),
    ['2', '3'],
  );
});

test('fillDocxReportBuffer rejects missing custom template (zero built-in preset fallback)', () => {
  const report = createEmptyReport();
  assert.throws(() => {
    fillDocxReportBuffer({
      customTemplateBase64: '',
      formatName: 'Missing Template',
      report,
      attachments: [],
    });
  }, /No custom \.docx format uploaded/);
});

test('fillDocxReportBuffer fills ONLY user custom .docx placeholders and appends geo-tagged site photos', () => {
  const base64 = buildCustomUserDocxBase64(`
    <w:p><w:r><w:t>Applicant: {applicant_name}</w:t></w:r></w:p>
    <w:p><w:r><w:t>PAN: {pan_no}</w:t></w:r></w:p>
    <w:p><w:r><w:t>Rented: {chk_rented} | Custom Branch: {branch_ref}</w:t></w:r></w:p>
  `);
  const placeholders = extractPlaceholdersFromDocxBase64(base64);
  assert.deepEqual(placeholders, ['applicant_name', 'pan_no', 'chk_rented', 'branch_ref']);

  const report = createEmptyReport();
  report.general.applicantName = 'RAJESH KUMAR SHARMA';
  report.general.panNo = 'ABKPS4921M';
  report.residence.natureOfResidence = 'Rented';
  report.customFields = { branch_ref: 'ROHINI-09' };

  const attachments: UploadedAttachment[] = [
    {
      id: 'photo_res',
      name: 'residence_geo.jpg',
      mimeType: 'image/jpeg',
      sizeBytes: 75000,
      dataUrl: TINY_JPEG_DATA_URL,
      category: 'RESIDENCE_PHOTO',
      geo: {
        latitude: 28.73294,
        longitude: 77.11991,
        address: 'Flat 402 Shanti Residency, Rohini',
        capturedAt: '24 Nov 2026, 11:35 AM',
      },
      addedAt: '2026-11-24T10:05:00Z',
    },
  ];

  const filledBytes = fillDocxReportBuffer({
    customTemplateBase64: base64,
    formatName: 'My Agency FI Form',
    report,
    attachments,
  });

  const zip = new PizZip(filledBytes);
  const docXml = zip.file('word/document.xml')?.asText() ?? '';
  const relsXml = zip.file('word/_rels/document.xml.rels')?.asText() ?? '';

  assert.ok(docXml.includes('RAJESH KUMAR SHARMA'));
  assert.ok(docXml.includes('ABKPS4921M'));
  assert.ok(docXml.includes('☑'));
  assert.ok(docXml.includes('ROHINI-09'));
  assert.ok(!docXml.includes('{applicant_name}'));
  assert.ok(docXml.includes('ANNEXURE — GEO-TAGGED SITE PHOTOGRAPHS'));
  assert.ok(docXml.includes('28.73294, 77.11991'));
  assert.ok(relsXml.includes('Target="media/fv_site_photo_1.jpg"'));
  assert.ok(zip.file('word/media/fv_site_photo_1.jpg') !== null);
});

test('renderCustomTextFormat replaces strictly template placeholders and leaves missing fields blank', () => {
  const report = createEmptyReport();
  report.general.applicantName = 'ANITA MEHTA';
  report.customFields = { branch_code: 'JPR-04' };

  const out = renderCustomTextFormat(
    'Name: {applicant_name}\nAddress: {residence_address}\nBranch: {branch_code}',
    buildTemplateData(report, 'Compact FI Summary'),
  );
  assert.equal(out, 'Name: ANITA MEHTA\nAddress: \nBranch: JPR-04');
});
