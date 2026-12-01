import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import { CustomFormatTemplate, FiReportData, UploadedAttachment } from '../types/fiReport';
import { formatPlaceholderLabel, renderCustomTextFormat } from './customFormatParser';
import { selectSitePhotosForAnnexure } from './docxEngine';
import { buildTemplateData } from './validation';

/**
 * Generates a PDF strictly from the user's provided custom format (never a built-in preset layout).
 * - For custom text formats: renders the user's exact filled text format.
 * - For custom .docx formats: renders a clean executive table of ONLY the placeholders present in the uploaded format.
 * Appends any attached geo-tagged site photographs in a clean 2x2 annexure grid.
 */
export function generateCustomFormatPdfReport(params: {
  format: CustomFormatTemplate;
  report: FiReportData;
  attachments: UploadedAttachment[];
}): void {
  const { format, report, attachments } = params;
  const data = buildTemplateData(report, format.name);
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 15;

  // Clean Executive Header (uses only the user's custom format name — zero hardcoded bank names)
  doc.setFillColor(15, 23, 42);
  doc.rect(0, 0, pageWidth, 22, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13);
  doc.text(format.name, margin, 11);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(203, 213, 225);
  const metaSubtitle = [
    report.caseReferenceNo ? `Ref: ${report.caseReferenceNo}` : '',
    report.visitDate ? `Visit Date: ${report.visitDate}` : '',
    `${format.placeholders.length} Format Fields`,
  ]
    .filter(Boolean)
    .join('  ·  ');
  doc.text(metaSubtitle, margin, 17.5);

  if (format.kind === 'text' && format.textTemplate) {
    const renderedText = renderCustomTextFormat(format.textTemplate, data);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(10);
    doc.setTextColor(15, 23, 42);

    const lines = doc.splitTextToSize(renderedText, pageWidth - margin * 2) as string[];
    let cursorY = 32;
    for (const line of lines) {
      if (cursorY > pageHeight - 18) {
        doc.addPage();
        cursorY = 18;
      }
      doc.text(line, margin, cursorY);
      cursorY += 5.4;
    }
  } else {
    const rows = format.placeholders.map((key) => [
      formatPlaceholderLabel(key),
      data[key] ?? '',
    ]);

    autoTable(doc, {
      startY: 30,
      margin: { left: margin, right: margin },
      theme: 'grid',
      headStyles: {
        fillColor: [15, 23, 42],
        textColor: [255, 255, 255],
        fontSize: 9,
        fontStyle: 'bold',
      },
      styles: {
        fontSize: 9,
        cellPadding: 3,
        textColor: [15, 23, 42],
        lineColor: [203, 213, 225],
      },
      columnStyles: {
        0: { fontStyle: 'bold', fillColor: [248, 250, 252], cellWidth: 58 },
        1: { cellWidth: pageWidth - margin * 2 - 58 },
      },
      head: [['Format Field', 'Verified Value']],
      body: rows.length > 0 ? rows : [['Format Fields', '']],
    });
  }

  // Geo-Tagged Site Photos Annexure (2x2 Grid)
  const sitePhotos = selectSitePhotosForAnnexure(attachments);
  if (sitePhotos.length > 0) {
    const perPage = 4;
    for (let start = 0; start < sitePhotos.length; start += perPage) {
      doc.addPage();
      doc.setFillColor(15, 23, 42);
      doc.rect(0, 0, pageWidth, 18, 'F');
      doc.setTextColor(255, 255, 255);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(11);
      doc.text('GEO-TAGGED SITE PHOTOGRAPH ANNEXURE', margin, 11.5);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8);
      doc.setTextColor(203, 213, 225);
      const photoHeaderRight = [report.general.applicantName, report.caseReferenceNo]
        .filter(Boolean)
        .join(' · ');
      if (photoHeaderRight) {
        doc.text(photoHeaderRight, pageWidth - margin, 11.5, { align: 'right' });
      }

      const batch = sitePhotos.slice(start, start + perPage);
      const cellW = (pageWidth - margin * 2 - 8) / 2;
      const cellH = 114;
      const imgH = 78;

      batch.forEach((photo, i) => {
        const col = i % 2;
        const row = Math.floor(i / 2);
        const x = margin + col * (cellW + 8);
        const y = 26 + row * (cellH + 10);

        doc.setDrawColor(203, 213, 225);
        doc.setFillColor(255, 255, 255);
        doc.rect(x, y, cellW, cellH, 'FD');

        try {
          const fmt = photo.mimeType.includes('png') ? 'PNG' : 'JPEG';
          doc.addImage(photo.dataUrl, fmt, x + 2.5, y + 2.5, cellW - 5, imgH, undefined, 'FAST');
        } catch {
          doc.setFontSize(8);
          doc.setTextColor(100, 116, 139);
          doc.text('Image preview unavailable', x + cellW / 2, y + imgH / 2, { align: 'center' });
        }

        const captionY = y + imgH + 8;
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(8.5);
        doc.setTextColor(15, 23, 42);
        doc.text(`${start + i + 1}. ${photo.category.replace(/_/g, ' ')}`, x + 3, captionY);

        doc.setFont('helvetica', 'normal');
        doc.setFontSize(7.5);
        doc.setTextColor(29, 78, 216);
        const gpsLine = photo.geo
          ? `GPS: ${photo.geo.latitude.toFixed(5)}, ${photo.geo.longitude.toFixed(5)} · ${photo.geo.capturedAt}`
          : `Captured: ${new Date(photo.addedAt).toLocaleString('en-IN')}`;
        doc.text(gpsLine, x + 3, captionY + 5.5, { maxWidth: cellW - 6 });

        doc.setTextColor(71, 85, 105);
        const addrText = photo.geo?.address || photo.name;
        doc.text(addrText, x + 3, captionY + 11, { maxWidth: cellW - 6 });
      });
    }
  }

  // Page footer
  const totalPages = doc.getNumberOfPages();
  for (let p = 1; p <= totalPages; p++) {
    doc.setPage(p);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(100, 116, 139);
    doc.text(format.name, margin, pageHeight - 8);
    doc.text(`Page ${p} of ${totalPages}`, pageWidth - margin, pageHeight - 8, { align: 'right' });
  }

  const safeFormat = format.name.replace(/[^a-zA-Z0-9]+/g, '_').replace(/^_|_$/g, '') || 'Custom_Format';
  const safeApplicant = (report.general.applicantName || '')
    .replace(/[^a-zA-Z0-9]+/g, '_')
    .replace(/^_|_$/g, '');
  const parts = [safeFormat, safeApplicant, report.visitDate].filter(Boolean);
  doc.save(`${parts.join('_')}.pdf`);
}
