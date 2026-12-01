import Docxtemplater from 'docxtemplater';
import PizZip from 'pizzip';
import { FiReportData, UploadedAttachment } from '../types/fiReport';
import { buildTemplateData } from './validation';

function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function wParagraph(
  text: string,
  opts?: { bold?: boolean; size?: number; color?: string; align?: 'left' | 'center' | 'right'; spacingAfter?: number },
): string {
  const size = (opts?.size ?? 10) * 2;
  const align = opts?.align ? `<w:jc w:val="${opts.align}"/>` : '';
  const bold = opts?.bold ? '<w:b/>' : '';
  const color = opts?.color ? `<w:color w:val="${opts.color.replace('#', '')}"/>` : '';
  const after = opts?.spacingAfter ?? 80;
  return `<w:p><w:pPr>${align}<w:spacing w:after="${after}"/></w:pPr><w:r><w:rPr><w:rFonts w:ascii="Calibri" w:hAnsi="Calibri"/>${bold}${color}<w:sz w:val="${size}"/></w:rPr><w:t xml:space="preserve">${escapeXml(text)}</w:t></w:r></w:p>`;
}

function wSectionHeader(title: string, hexColor: string): string {
  const fill = hexColor.replace('#', '');
  return `<w:tbl>
    <w:tblPr><w:tblW w:w="9360" w:type="dxa"/><w:tblBorders><w:top w:val="none"/><w:left w:val="none"/><w:bottom w:val="none"/><w:right w:val="none"/><w:insideH w:val="none"/><w:insideV w:val="none"/></w:tblBorders></w:tblPr>
    <w:tr><w:tc>
      <w:tcPr><w:tcW w:w="9360" w:type="dxa"/><w:shd w:val="clear" w:color="auto" w:fill="${fill}"/><w:tcMar><w:top w:w="90" w:type="dxa"/><w:bottom w:w="90" w:type="dxa"/><w:left w:w="140" w:type="dxa"/><w:right w:w="140" w:type="dxa"/></w:tcMar></w:tcPr>
      ${wParagraph(title, { bold: true, size: 10.5, color: 'FFFFFF', spacingAfter: 0 })}
    </w:tc></w:tr>
  </w:tbl>`;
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

function ensureNamespaces(docXml: string): string {
  const required: Array<[string, string]> = [
    ['xmlns:r', 'http://schemas.openxmlformats.org/officeDocument/2006/relationships'],
    ['xmlns:wp', 'http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing'],
    ['xmlns:a', 'http://schemas.openxmlformats.org/drawingml/2006/main'],
    ['xmlns:pic', 'http://schemas.openxmlformats.org/drawingml/2006/picture'],
  ];

  return docXml.replace(/<w:document([^>]*)>/, (_match, attrs: string) => {
    let updated = attrs;
    for (const [ns, uri] of required) {
      if (!updated.includes(`${ns}=`)) {
        updated += ` ${ns}="${uri}"`;
      }
    }
    return `<w:document${updated}>`;
  });
}

function buildDrawingParagraph(rId: string, docPrId: number, name: string): string {
  const cx = 2700000;
  const cy = 1960000;
  const safeName = escapeXml(name);
  return `<w:p><w:pPr><w:jc w:val="center"/><w:spacing w:after="60"/></w:pPr><w:r><w:drawing><wp:inline distT="0" distB="0" distL="0" distR="0"><wp:extent cx="${cx}" cy="${cy}"/><wp:docPr id="${docPrId}" name="${safeName}"/><wp:cNvGraphicFramePr><a:graphicFrameLocks noChangeAspect="1"/></wp:cNvGraphicFramePr><a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:pic><pic:nvPicPr><pic:cNvPr id="${docPrId}" name="${safeName}"/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill><a:blip r:embed="${rId}"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill><pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${cx}" cy="${cy}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r></w:p>`;
}

/**
 * Appends a dedicated final page containing Geo-Tagged House/Shop photos
 * arranged in a clean 2x2 grid to a user's filled custom .docx archive.
 */
export function appendPhotoAnnexurePage(zip: PizZip, photos: UploadedAttachment[], accentHex = '#0F172A'): void {
  const imagePhotos = photos.filter((p) => p.mimeType.startsWith('image/'));
  if (imagePhotos.length === 0) return;

  const contentTypesFile = zip.file('[Content_Types].xml');
  if (contentTypesFile) {
    let ctXml = contentTypesFile.asText();
    if (!ctXml.includes('Extension="jpg"')) {
      ctXml = ctXml.replace('</Types>', '<Default Extension="jpg" ContentType="image/jpeg"/></Types>');
    }
    if (!ctXml.includes('Extension="jpeg"')) {
      ctXml = ctXml.replace('</Types>', '<Default Extension="jpeg" ContentType="image/jpeg"/></Types>');
    }
    zip.file('[Content_Types].xml', ctXml);
  }

  const relsPath = 'word/_rels/document.xml.rels';
  let relsXml =
    zip.file(relsPath)?.asText() ??
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"></Relationships>';

  const photoMeta: Array<{ photo: UploadedAttachment; rId: string; idx: number }> = [];

  imagePhotos.forEach((photo, idx) => {
    const fileName = `fv_site_photo_${idx + 1}.jpg`;
    const rId = `rIdFvPhoto${idx + 1}`;
    const bytes = base64ToUint8Array(photo.dataUrl);
    zip.file(`word/media/${fileName}`, bytes);

    const relTag = `<Relationship Id="${rId}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="media/${fileName}"/>`;
    if (!relsXml.includes(`Id="${rId}"`)) {
      relsXml = relsXml.replace('</Relationships>', `${relTag}</Relationships>`);
    }
    photoMeta.push({ photo, rId, idx });
  });

  zip.file(relsPath, relsXml);

  const rowsXml: string[] = [];
  for (let i = 0; i < photoMeta.length; i += 2) {
    const pair = [photoMeta[i], photoMeta[i + 1]];
    const cells = pair
      .map((entry) => {
        if (!entry) {
          return `<w:tc><w:tcPr><w:tcW w:w="4680" w:type="dxa"/></w:tcPr>${wParagraph('', { spacingAfter: 0 })}</w:tc>`;
        }
        const { photo, rId, idx } = entry;
        const catLabel = photo.category.replace(/_/g, ' ');
        const gpsLine = photo.geo
          ? `GPS: ${photo.geo.latitude.toFixed(5)}, ${photo.geo.longitude.toFixed(5)} · ${photo.geo.capturedAt}`
          : `Uploaded: ${new Date(photo.addedAt).toLocaleString('en-IN')}`;
        const addrLine = photo.geo?.address ? photo.geo.address : photo.name;

        return `<w:tc>
          <w:tcPr>
            <w:tcW w:w="4680" w:type="dxa"/>
            <w:tcMar><w:top w:w="100" w:type="dxa"/><w:bottom w:w="100" w:type="dxa"/><w:left w:w="100" w:type="dxa"/><w:right w:w="100" w:type="dxa"/></w:tcMar>
          </w:tcPr>
          ${buildDrawingParagraph(rId, 900 + idx, `SitePhoto_${idx + 1}`)}
          ${wParagraph(`${idx + 1}. ${catLabel}`, { bold: true, size: 8.5, color: '0F172A', align: 'center', spacingAfter: 20 })}
          ${wParagraph(gpsLine, { size: 7.5, color: '1D4ED8', align: 'center', spacingAfter: 20 })}
          ${wParagraph(addrLine, { size: 7.5, color: '475569', align: 'center', spacingAfter: 0 })}
        </w:tc>`;
      })
      .join('');
    rowsXml.push(`<w:tr>${cells}</w:tr>`);
  }

  const annexureXml = `
    <w:p><w:r><w:br w:type="page"/></w:r></w:p>
    ${wSectionHeader('ANNEXURE — GEO-TAGGED SITE PHOTOGRAPHS (2x2 GRID)', accentHex)}
    ${wParagraph('', { spacingAfter: 60 })}
    <w:tbl>
      <w:tblPr>
        <w:tblW w:w="9360" w:type="dxa"/>
        <w:tblBorders>
          <w:top w:val="single" w:sz="4" w:space="0" w:color="CBD5E1"/>
          <w:left w:val="single" w:sz="4" w:space="0" w:color="CBD5E1"/>
          <w:bottom w:val="single" w:sz="4" w:space="0" w:color="CBD5E1"/>
          <w:right w:val="single" w:sz="4" w:space="0" w:color="CBD5E1"/>
          <w:insideH w:val="single" w:sz="4" w:space="0" w:color="CBD5E1"/>
          <w:insideV w:val="single" w:sz="4" w:space="0" w:color="CBD5E1"/>
        </w:tblBorders>
      </w:tblPr>
      <w:tblGrid><w:gridCol w:w="4680"/><w:gridCol w:w="4680"/></w:tblGrid>
      ${rowsXml.join('')}
    </w:tbl>`;

  const docFile = zip.file('word/document.xml');
  if (!docFile) return;

  let docXml = ensureNamespaces(docFile.asText());
  if (docXml.includes('<w:sectPr')) {
    const lastSectIdx = docXml.lastIndexOf('<w:sectPr');
    docXml = `${docXml.slice(0, lastSectIdx)}${annexureXml}${docXml.slice(lastSectIdx)}`;
  } else {
    docXml = docXml.replace('</w:body>', `${annexureXml}</w:body>`);
  }
  zip.file('word/document.xml', docXml);
}

/**
 * Selects House/Shop/Geo-tagged site photographs for the report annexure
 * (keeping ID documents separated out of the site photograph page).
 */
export function selectSitePhotosForAnnexure(attachments: UploadedAttachment[]): UploadedAttachment[] {
  return attachments.filter(
    (a) =>
      a.mimeType.startsWith('image/') &&
      (a.category === 'RESIDENCE_PHOTO' || a.category === 'BUSINESS_PHOTO' || Boolean(a.geo)),
  );
}

/**
 * Strictly fills ONLY a user-uploaded custom .docx template (no built-in preset fallback).
 */
export function fillDocxReportBuffer(params: {
  customTemplateBase64: string;
  formatName: string;
  report: FiReportData;
  attachments: UploadedAttachment[];
}): Uint8Array {
  const { customTemplateBase64, formatName, report, attachments } = params;
  if (!customTemplateBase64 || !customTemplateBase64.trim()) {
    throw new Error('No custom .docx format uploaded. Upload your custom Word template first.');
  }

  const sourceBytes = base64ToUint8Array(customTemplateBase64);
  const zip = new PizZip(sourceBytes);
  const doc = new Docxtemplater(zip, {
    paragraphLoop: true,
    linebreaks: true,
    nullGetter: () => '',
  });

  const templateData = buildTemplateData(report, formatName);
  doc.render(templateData);

  const renderedZip = doc.getZip();
  const sitePhotos = selectSitePhotosForAnnexure(attachments);
  appendPhotoAnnexurePage(renderedZip, sitePhotos, '#0F172A');

  return renderedZip.generate({
    type: 'uint8array',
    mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  });
}

export function triggerFileDownload(data: BlobPart, fileName: string, mimeType: string): void {
  const blob = new Blob([data], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}
