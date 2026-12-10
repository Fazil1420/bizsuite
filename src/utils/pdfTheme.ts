import type jsPDF from 'jspdf';

interface BasicProfile {
  name?: string;
  address?: string;
  phone?: string;
  taxId?: string;
  logoDataUrl?: string | null;
}

export const PDF_TABLE_STYLES = {
  theme: 'plain' as const,
  headStyles: {
    fillColor: [245, 166, 35] as [number, number, number],
    textColor: [255, 255, 255] as [number, number, number],
    fontStyle: 'bold' as const,
    cellPadding: 3.5,
  },
  alternateRowStyles: {
    fillColor: [243, 244, 246] as [number, number, number],
  },
  styles: {
    fontSize: 9,
    cellPadding: 3,
    textColor: [55, 65, 81] as [number, number, number],
  },
};

export function drawPdfHeader(
  doc: jsPDF,
  profile: BasicProfile,
  title: string,
  metaLines: string[]
) {
  // Yellow angled accent behind the dark banner
  doc.setFillColor(245, 166, 35);
  doc.rect(0, 0, 118, 34, 'F');
  doc.triangle(118, 0, 140, 0, 118, 34, 'F');

  // Dark charcoal top-left banner
  doc.setFillColor(30, 30, 30);
  doc.rect(0, 0, 112, 34, 'F');
  doc.triangle(112, 0, 134, 0, 112, 34, 'F');

  // Logo + Shop Name in white
  let textX = 14;
  if (profile.logoDataUrl) {
    try {
      doc.addImage(profile.logoDataUrl, 'PNG', 12, 7, 18, 18);
      textX = 34;
    } catch {
      // ignore invalid image
    }
  }

  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(15);
  doc.text(profile.name || 'My Store', textX, 17);

  if (profile.taxId) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(209, 213, 219);
    doc.text(`GSTIN: ${profile.taxId}`, textX, 23);
  }

  // Right side: Big Amber Title + Meta lines
  doc.setTextColor(245, 166, 35);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(20);
  doc.text(title, 196, 16, { align: 'right' });

  doc.setTextColor(75, 85, 99);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  metaLines.forEach((line, i) => {
    doc.text(line, 196, 22 + i * 4.5, { align: 'right' });
  });
}

export function drawPdfFooter(
  doc: jsPDF,
  profile: BasicProfile,
  showSignature = false
) {
  if (showSignature) {
    doc.setDrawColor(180, 180, 180);
    doc.line(150, 265, 196, 265);
    doc.setTextColor(75, 85, 99);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    doc.text('Authorised Sign', 173, 270, { align: 'center' });
  }

  // Bottom dark strip (left)
  doc.setFillColor(30, 30, 30);
  doc.rect(0, 281, 130, 16, 'F');
  doc.triangle(130, 281, 146, 297, 130, 297, 'F');

  // Bottom yellow strip (right)
  doc.setFillColor(245, 166, 35);
  doc.rect(138, 289, 72, 8, 'F');
  doc.triangle(138, 289, 130, 297, 138, 297, 'F');

  // Contact info in white
  doc.setTextColor(229, 231, 235);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  const footerLine = [profile.phone, profile.address].filter(Boolean).join('  |  ');
  if (footerLine) {
    doc.text(footerLine.slice(0, 75), 12, 290);
  }
}