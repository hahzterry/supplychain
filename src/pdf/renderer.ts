import { jsPDF } from 'jspdf';
import { saveAs } from 'file-saver';

import { uploadReport } from '../reports';

import {
  getLogoBase64,
  LOGO_ASPECT_RATIO,
} from '../reports/logo';

import type {
  DocSpec,
  DocSection,
} from '../reports/types';

/* =========================================================
   VIDWMS DOCK INTELLIGENCE
   Enterprise PDF Reporting Engine
========================================================= */

type RGB = [number, number, number];

const BRAND = {
  navy: [15, 23, 42] as RGB,
  blue: [37, 99, 235] as RGB,
  darkBlue: [30, 64, 175] as RGB,
  lightBlue: [219, 234, 254] as RGB,

  white: [255, 255, 255] as RGB,

  text: [30, 41, 59] as RGB,
  muted: [100, 116, 139] as RGB,
  border: [226, 232, 240] as RGB,
  background: [248, 250, 252] as RGB,

  success: [21, 128, 61] as RGB,
  successBackground: [220, 252, 231] as RGB,

  warning: [180, 83, 9] as RGB,
  warningBackground: [254, 243, 199] as RGB,

  danger: [185, 28, 28] as RGB,
  dangerBackground: [254, 226, 226] as RGB,
};

const PRODUCT = {
  name: 'VIDWMS',
  division: 'DOCK INTELLIGENCE',
  tagline: 'Warehouse Management Made Visual.',
  website: 'dock.vidwms.com',
  platform: 'vidwms.com',
  dockPass: 'pass.vidwms.com',
};

const LAYOUT = {
  marginLeft: 18,
  marginRight: 18,
  marginTop: 25,
  marginBottom: 24,

  bodyFontSize: 10.5,
  bodyLineHeight: 5,

  tableFontSize: 9,
  tableLineHeight: 4.2,
  tablePadding: 2.5,
};

type RiskStatus =
  | 'critical'
  | 'high'
  | 'warning'
  | 'success'
  | 'neutral';

interface RiskStyle {
  foreground: RGB;
  background: RGB;
}

/* =========================================================
   UTILITIES
========================================================= */

function cleanText(value: unknown): string {
  if (value === null || value === undefined) {
    return '';
  }

  return String(value)
    .replace(/\u2018|\u2019/g, "'")
    .replace(/\u201C|\u201D/g, '"')
    .replace(/\u2013|\u2014/g, '-')
    .replace(/\u2026/g, '...')
    .replace(/\u00A0/g, ' ')
    .replace(/\u2192/g, '->')
    .replace(/\u2190/g, '<-')
    .replace(/\u2265/g, '>=')
    .replace(/\u2264/g, '<=')
    .replace(/\u2713|\u2705/g, 'Yes')
    .replace(/\u2717|\u274C/g, 'No')
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')
    .trim();
}

function safeFilename(title: string): string {
  const sanitized = cleanText(title)
    .replace(/[^a-zA-Z0-9_-]+/g, '_')
    .replace(/_+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 100);

  const date = new Date()
    .toISOString()
    .slice(0, 10);

  return `VIDWMS_${sanitized || 'Dock_Report'}_${date}.pdf`;
}

function generateReportId(): string {
  const date = new Date()
    .toISOString()
    .slice(0, 10)
    .replace(/-/g, '');

  const random = Math.random()
    .toString(36)
    .slice(2, 8)
    .toUpperCase();

  return `VD-${date}-${random}`;
}

function formatDate(value?: string): string {
  if (!value) {
    return new Date().toLocaleDateString('en-US', {
      year: 'numeric',
      month: 'long',
      day: 'numeric',
    });
  }

  const parsed = new Date(value);

  if (Number.isNaN(parsed.getTime())) {
    return cleanText(value);
  }

  return parsed.toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
    timeZone: 'UTC',
  });
}

function getRiskStatus(value: string): RiskStatus {
  const normalized = cleanText(value).toLowerCase();

  if (
    [
      'critical',
      'critical risk',
      'failed',
      'blocked',
      'rejected',
      'expired',
      'unverified',
    ].includes(normalized)
  ) {
    return 'critical';
  }

  if (
    [
      'high',
      'high risk',
      'overdue',
      'congested',
      'delayed',
      'unavailable',
    ].includes(normalized)
  ) {
    return 'high';
  }

  if (
    [
      'warning',
      'moderate',
      'moderate risk',
      'pending',
      'at risk',
      'partial',
      'in progress',
    ].includes(normalized)
  ) {
    return 'warning';
  }

  if (
    [
      'success',
      'safe',
      'low',
      'low risk',
      'verified',
      'completed',
      'available',
      'on time',
      'approved',
      'healthy',
    ].includes(normalized)
  ) {
    return 'success';
  }

  return 'neutral';
}

function getRiskStyle(status: RiskStatus): RiskStyle {
  switch (status) {
    case 'critical':
    case 'high':
      return {
        foreground: BRAND.danger,
        background: BRAND.dangerBackground,
      };

    case 'warning':
      return {
        foreground: BRAND.warning,
        background: BRAND.warningBackground,
      };

    case 'success':
      return {
        foreground: BRAND.success,
        background: BRAND.successBackground,
      };

    default:
      return {
        foreground: BRAND.text,
        background: BRAND.background,
      };
  }
}

function isStatusColumn(header: string): boolean {
  return /^(risk|risk level|status|severity|priority|verification|verification status|dock status|carrier status|feasibility)$/i.test(
    cleanText(header),
  );
}

/* =========================================================
   PDF BUILDER
========================================================= */

class PDFBuilder {
  private readonly doc: jsPDF;

  private readonly pageWidth: number;

  private readonly pageHeight: number;

  private readonly contentWidth: number;

  private readonly reportId: string;

  private readonly footerText: string;

  private readonly reportTitle: string;

  private y: number;

  private finalized = false;

  constructor(
    footerText: string,
    reportTitle: string,
  ) {
    this.doc = new jsPDF({
      orientation: 'portrait',
      unit: 'mm',
      format: 'letter',
      compress: true,
    });

    this.pageWidth =
      this.doc.internal.pageSize.getWidth();

    this.pageHeight =
      this.doc.internal.pageSize.getHeight();

    this.contentWidth =
      this.pageWidth -
      LAYOUT.marginLeft -
      LAYOUT.marginRight;

    this.y = LAYOUT.marginTop;

    this.reportId = generateReportId();

    this.reportTitle =
      cleanText(reportTitle) ||
      'Dock Operations Report';

    this.footerText =
      cleanText(footerText) ||
      'VIDWMS Dock Intelligence';

    this.doc.setProperties({
      title: this.reportTitle,

      subject:
        'VIDWMS Dock Operations and Warehouse Intelligence',

      author: 'VIDWMS Dock Intelligence',

      creator: 'VIDWMS Reporting Engine',

      keywords: [
        'VIDWMS',
        'Dock Management',
        'Warehouse Management',
        'Trailer Management',
        'Dock Scheduling',
        'Carrier Performance',
        'DockPass',
        'Warehouse Intelligence',
      ].join(', '),
    });
  }

  /* =======================================================
     PAGE HELPERS
  ======================================================= */

  private get bottomLimit(): number {
    return this.pageHeight - LAYOUT.marginBottom;
  }

  private get remainingSpace(): number {
    return this.bottomLimit - this.y;
  }

  private get currentPage(): number {
    return this.doc.getNumberOfPages();
  }

  private setBodyFont() {
    this.doc.setFont('helvetica', 'normal');

    this.doc.setFontSize(LAYOUT.bodyFontSize);

    this.doc.setTextColor(...BRAND.text);
  }

  private wrapText(
    value: unknown,
    width: number,
  ): string[] {
    const text = cleanText(value);

    if (!text) {
      return [''];
    }

    const lines = this.doc.splitTextToSize(
      text,
      Math.max(1, width),
    ) as string[];

    return lines.length ? lines : [''];
  }

  private addPage() {
    this.doc.addPage();

    this.y = LAYOUT.marginTop;

    this.renderPageHeader();

    this.setBodyFont();
  }

  private checkPageBreak(requiredSpace: number) {
    if (requiredSpace > this.remainingSpace) {
      this.addPage();
    }
  }

  private renderPageHeader() {
    this.doc.setFillColor(...BRAND.navy);

    this.doc.rect(
      0,
      0,
      this.pageWidth,
      15,
      'F',
    );

    this.doc.setFillColor(...BRAND.blue);

    this.doc.rect(
      0,
      15,
      this.pageWidth,
      1.2,
      'F',
    );

    this.doc.setFont('helvetica', 'bold');

    this.doc.setFontSize(11);

    this.doc.setTextColor(...BRAND.white);

    this.doc.text(
      PRODUCT.name,
      LAYOUT.marginLeft,
      9,
    );

    this.doc.setFont('helvetica', 'normal');

    this.doc.setFontSize(8);

    this.doc.text(
      PRODUCT.division,
      LAYOUT.marginLeft + 22,
      9,
    );

    this.doc.setFontSize(8);

    this.doc.text(
      PRODUCT.website,
      this.pageWidth - LAYOUT.marginRight,
      9,
      {
        align: 'right',
      },
    );
  }

  /* =======================================================
     FOOTERS
  ======================================================= */

  private renderFooter(
    page: number,
    totalPages: number,
  ) {
    const footerY = this.pageHeight - 16;

    this.doc.setDrawColor(...BRAND.border);

    this.doc.setLineWidth(0.3);

    this.doc.line(
      LAYOUT.marginLeft,
      footerY - 4,
      this.pageWidth - LAYOUT.marginRight,
      footerY - 4,
    );

    this.doc.setFont('helvetica', 'normal');

    this.doc.setFontSize(7);

    this.doc.setTextColor(...BRAND.muted);

    const footerLines = this.wrapText(
      this.footerText,
      this.contentWidth - 35,
    ).slice(0, 2);

    this.doc.text(
      footerLines,
      LAYOUT.marginLeft,
      footerY,
    );

    this.doc.text(
      `Page ${page} of ${totalPages}`,
      this.pageWidth - LAYOUT.marginRight,
      footerY,
      {
        align: 'right',
      },
    );

    this.doc.setFontSize(6.5);

    this.doc.text(
      `Report ID: ${this.reportId}`,
      LAYOUT.marginLeft,
      this.pageHeight - 7,
    );

    this.doc.text(
      PRODUCT.website,
      this.pageWidth - LAYOUT.marginRight,
      this.pageHeight - 7,
      {
        align: 'right',
      },
    );

    this.doc.setFillColor(...BRAND.navy);

    this.doc.rect(
      0,
      this.pageHeight - 3,
      this.pageWidth,
      3,
      'F',
    );

    this.doc.setFillColor(...BRAND.blue);

    this.doc.rect(
      0,
      this.pageHeight - 3,
      this.pageWidth * 0.25,
      3,
      'F',
    );
  }

  /* =======================================================
     TITLE PAGE
  ======================================================= */

  renderTitlePage(
    spec: DocSpec,
    logoBase64?: string,
  ) {
    this.doc.setFillColor(...BRAND.navy);

    this.doc.rect(
      0,
      0,
      this.pageWidth,
      62,
      'F',
    );

    this.doc.setFillColor(...BRAND.blue);

    this.doc.rect(
      0,
      62,
      this.pageWidth,
      2,
      'F',
    );

    // VIDWMS logo with text fallback.

    let logoRendered = false;

    if (
      logoBase64 &&
      Number.isFinite(LOGO_ASPECT_RATIO) &&
      LOGO_ASPECT_RATIO > 0
    ) {
      try {
        const logoWidth = Math.min(
          58,
          20 * LOGO_ASPECT_RATIO,
        );

        const logoHeight =
          logoWidth / LOGO_ASPECT_RATIO;

        this.doc.addImage(
          logoBase64,
          'PNG',
          LAYOUT.marginLeft,
          12,
          logoWidth,
          logoHeight,
        );

        logoRendered = true;
      } catch {
        logoRendered = false;
      }
    }

    if (!logoRendered) {
      this.doc.setFont('helvetica', 'bold');

      this.doc.setFontSize(30);

      this.doc.setTextColor(...BRAND.white);

      this.doc.text(
        PRODUCT.name,
        LAYOUT.marginLeft,
        26,
      );
    }

    this.doc.setFont('helvetica', 'bold');

    this.doc.setFontSize(11);

    this.doc.setTextColor(...BRAND.white);

    this.doc.text(
      PRODUCT.division,
      LAYOUT.marginLeft,
      43,
    );

    this.doc.setFont('helvetica', 'normal');

    this.doc.setFontSize(9);

    this.doc.text(
      PRODUCT.tagline,
      LAYOUT.marginLeft,
      51,
    );

    // Report classification.

    this.y = 79;

    this.doc.setFont('helvetica', 'bold');

    this.doc.setFontSize(9);

    this.doc.setTextColor(...BRAND.blue);

    this.doc.text(
      'OPERATIONS INTELLIGENCE REPORT',
      LAYOUT.marginLeft,
      this.y,
    );

    this.y += 12;

    // Report title.

    this.doc.setFont('helvetica', 'bold');

    this.doc.setFontSize(25);

    this.doc.setTextColor(...BRAND.navy);

    const titleLines = this.wrapText(
      this.reportTitle,
      this.contentWidth,
    );

    this.renderCoverLines(
      titleLines,
      10,
      LAYOUT.marginLeft,
    );

    this.y += 5;

    // Subtitle.

    if (spec.subtitle) {
      this.doc.setFont('helvetica', 'normal');

      this.doc.setFontSize(13);

      this.doc.setTextColor(...BRAND.muted);

      const subtitleLines = this.wrapText(
        spec.subtitle,
        this.contentWidth,
      );

      this.renderCoverLines(
        subtitleLines,
        6,
        LAYOUT.marginLeft,
      );

      this.y += 8;
    }

    // Accent line.

    this.checkPageBreak(10);

    this.doc.setFillColor(...BRAND.blue);

    this.doc.rect(
      LAYOUT.marginLeft,
      this.y,
      32,
      1.5,
      'F',
    );

    this.y += 13;

    // Report information.

    this.renderCoverInformation(
      'REPORT DATE',
      formatDate(spec.date),
    );

    this.renderCoverInformation(
      'PREPARED BY',
      cleanText(spec.author) ||
        'VIDWMS Dock Intelligence',
    );

    this.renderCoverInformation(
      'REPORT IDENTIFIER',
      this.reportId,
    );

    this.renderCoverInformation(
      'REPORTING PLATFORM',
      PRODUCT.website,
    );

    // Platform ecosystem.

    this.checkPageBreak(30);

    this.y += 4;

    this.doc.setFillColor(...BRAND.background);

    this.doc.roundedRect(
      LAYOUT.marginLeft,
      this.y,
      this.contentWidth,
      23,
      2,
      2,
      'F',
    );

    this.doc.setFont('helvetica', 'bold');

    this.doc.setFontSize(9);

    this.doc.setTextColor(...BRAND.darkBlue);

    this.doc.text(
      'THE VIDWMS ECOSYSTEM',
      LAYOUT.marginLeft + 5,
      this.y + 7,
    );

    this.doc.setFont('helvetica', 'normal');

    this.doc.setFontSize(8);

    this.doc.setTextColor(...BRAND.muted);

    this.doc.text(
      'Visual WMS | Dock Intelligence | Freight Verification',
      LAYOUT.marginLeft + 5,
      this.y + 13,
    );

    this.doc.text(
      `${PRODUCT.platform} | ${PRODUCT.website} | ${PRODUCT.dockPass}`,
      LAYOUT.marginLeft + 5,
      this.y + 18,
    );

    this.addPage();
  }

  private renderCoverLines(
    lines: string[],
    lineHeight: number,
    x: number,
  ) {
    const fontSize = this.doc.getFontSize();

    const font = this.doc.getFont();

    const textColor = this.doc.getTextColor();

    for (const line of lines) {
      this.checkPageBreak(lineHeight + 2);

      this.doc.setFont(
        font.fontName,
        font.fontStyle,
      );

      this.doc.setFontSize(fontSize);

      this.doc.setTextColor(textColor);

      this.doc.text(
        line,
        x,
        this.y,
      );

      this.y += lineHeight;
    }
  }

  private renderCoverInformation(
    label: string,
    value: string,
  ) {
    this.checkPageBreak(18);

    this.doc.setFont('helvetica', 'bold');

    this.doc.setFontSize(8);

    this.doc.setTextColor(...BRAND.muted);

    this.doc.text(
      label,
      LAYOUT.marginLeft,
      this.y,
    );

    this.y += 5;

    this.doc.setFont('helvetica', 'normal');

    this.doc.setFontSize(11);

    this.doc.setTextColor(...BRAND.text);

    const lines = this.wrapText(
      value,
      this.contentWidth,
    );

    this.renderCoverLines(
      lines,
      5,
      LAYOUT.marginLeft,
    );

    this.y += 5;
  }

  /* =======================================================
     SECTION HEADINGS
  ======================================================= */

  private renderHeading(
    title: string,
    fontSize = 15,
  ) {
    this.doc.setFont('helvetica', 'bold');

    this.doc.setFontSize(fontSize);

    const lines = this.wrapText(
      title,
      this.contentWidth - 8,
    );

    this.checkPageBreak(
      Math.min(lines.length * 6 + 12, 30),
    );

    for (let index = 0; index < lines.length; index++) {
      this.checkPageBreak(8);

      this.doc.setFont('helvetica', 'bold');

      this.doc.setFontSize(fontSize);

      this.doc.setTextColor(...BRAND.navy);

      if (index === 0) {
        this.doc.setFillColor(...BRAND.blue);

        this.doc.rect(
          LAYOUT.marginLeft,
          this.y - 4.5,
          2,
          7,
          'F',
        );
      }

      this.doc.text(
        lines[index],
        LAYOUT.marginLeft + 6,
        this.y,
      );

      this.y += 6;
    }

    this.y += 4;

    this.setBodyFont();
  }

  /* =======================================================
     PARAGRAPH RENDERING
  ======================================================= */

  private renderParagraph(
    value: unknown,
    spacing = 4,
  ) {
    const text = cleanText(value);

    if (!text) return;

    this.setBodyFont();

    const lines = this.wrapText(
      text,
      this.contentWidth,
    );

    for (const line of lines) {
      this.checkPageBreak(
        LAYOUT.bodyLineHeight + 1,
      );

      this.setBodyFont();

      this.doc.text(
        line,
        LAYOUT.marginLeft,
        this.y,
      );

      this.y += LAYOUT.bodyLineHeight;
    }

    this.y += spacing;
  }

  /* =======================================================
     BULLET RENDERING
  ======================================================= */

  private renderBullet(value: unknown) {
    const text = cleanText(value);

    if (!text) return;

    this.setBodyFont();

    const indent = 6;

    const lines = this.wrapText(
      text,
      this.contentWidth - indent,
    );

    for (let index = 0; index < lines.length; index++) {
      this.checkPageBreak(
        LAYOUT.bodyLineHeight + 1,
      );

      this.setBodyFont();

      if (index === 0) {
        this.doc.setFillColor(...BRAND.blue);

        this.doc.circle(
          LAYOUT.marginLeft + 1.5,
          this.y - 1.2,
          0.8,
          'F',
        );
      }

      this.doc.text(
        lines[index],
        LAYOUT.marginLeft + indent,
        this.y,
      );

      this.y += LAYOUT.bodyLineHeight;
    }

    this.y += 2.5;
  }

  /* =======================================================
     EXECUTIVE SUMMARY
  ======================================================= */

  renderExecutiveSummary(text: string) {
    const summary = cleanText(text);

    if (!summary) return;

    this.renderHeading(
      'Executive Summary',
      18,
    );

    this.renderParagraph(summary, 7);
  }

  /* =======================================================
     REPORT SECTIONS
  ======================================================= */

  renderSection(section: DocSection) {
    if (!section) return;

    this.renderHeading(
      cleanText(section.title) ||
        'Operational Analysis',
    );

    for (const paragraph of section.paragraphs ?? []) {
      this.renderParagraph(paragraph);
    }

    for (const bullet of section.bullets ?? []) {
      this.renderBullet(bullet);
    }

    if (
      section.table &&
      Array.isArray(section.table.headers) &&
      section.table.headers.length > 0
    ) {
      this.renderTable(
        section.table.headers,
        section.table.rows ?? [],
      );
    }

    this.y += 5;
  }

  /* =======================================================
     TABLE COLUMN WIDTHS

     Assigns additional space to operational descriptions
     and less space to short numeric/status columns.
  ======================================================= */

  private calculateColumnWidths(
    headers: string[],
    rows: string[][],
  ): number[] {
    const columnCount = headers.length;

    const minimumWidth = Math.min(
      18,
      this.contentWidth / columnCount,
    );

    const weights = headers.map((header, index) => {
      const normalized = cleanText(header).toLowerCase();

      let weight = 1;

      if (
        /description|recommendation|action|assessment|reason|notes|details/.test(
          normalized,
        )
      ) {
        weight = 2.5;
      } else if (
        /carrier|facility|shipment|appointment|trailer|supplier/.test(
          normalized,
        )
      ) {
        weight = 1.5;
      } else if (
        /status|risk|priority|door|rate|count|cost|minutes|hours|percent/.test(
          normalized,
        )
      ) {
        weight = 1;
      }

      const sampledRows = rows.slice(0, 30);

      const averageLength =
        sampledRows.length > 0
          ? sampledRows.reduce(
              (sum, row) =>
                sum +
                cleanText(row[index]).length,
              0,
            ) / sampledRows.length
          : 0;

      if (averageLength > 45) {
        weight = Math.max(weight, 2.2);
      }

      return weight;
    });

    const totalWeight = weights.reduce(
      (sum, weight) => sum + weight,
      0,
    );

    const distributableWidth = Math.max(
      0,
      this.contentWidth -
        minimumWidth * columnCount,
    );

    return weights.map(
      weight =>
        minimumWidth +
        (weight / totalWeight) *
          distributableWidth,
    );
  }

  /* =======================================================
     TABLE RENDERING

     - Dynamic row heights
     - Wrapped cell contents
     - Repeated headers
     - Long-row continuation
     - Risk and status highlighting
========================================================= */

  private renderTable(
    rawHeaders: string[],
    rawRows: string[][],
  ) {
    const headers = rawHeaders.map(header =>
      cleanText(header),
    );

    if (!headers.length) return;

    const rows = rawRows.map(row =>
      headers.map((_, index) =>
        cleanText(row[index]),
      ),
    );

    // Very wide tables are split into readable groups.
    // The first column is repeated as an identifier.

    if (headers.length > 7) {
      const groupSize = 6;

      for (
        let start = 1;
        start < headers.length;
        start += groupSize
      ) {
        const indices = [
          0,
          ...Array.from(
            {
              length: Math.min(
                groupSize,
                headers.length - start,
              ),
            },
            (_, index) => start + index,
          ),
        ];

        if (start > 1) {
          this.renderHeading(
            'Table Continued',
            11,
          );
        }

        this.renderTable(
          indices.map(index => headers[index]),
          rows.map(row =>
            indices.map(index => row[index]),
          ),
        );
      }

      return;
    }

    const widths = this.calculateColumnWidths(
      headers,
      rows,
    );

    const padding = LAYOUT.tablePadding;

    const lineHeight = LAYOUT.tableLineHeight;

    this.doc.setFont('helvetica', 'bold');

    this.doc.setFontSize(LAYOUT.tableFontSize);

    const headerLines = headers.map(
      (header, index) =>
        this.wrapText(
          header,
          widths[index] - padding * 2,
        ),
    );

    const maximumHeaderLines = Math.max(
      1,
      Math.floor(
        (
          this.bottomLimit -
          LAYOUT.marginTop -
          20
        ) / lineHeight,
      ),
    );

    const safeHeaderLines = headerLines.map(lines => {
      if (lines.length <= maximumHeaderLines) {
        return lines;
      }

      return [
        ...lines.slice(
          0,
          maximumHeaderLines - 1,
        ),
        '...',
      ];
    });

    const headerHeight = Math.max(
      9,
      Math.max(
        ...safeHeaderLines.map(lines => lines.length),
      ) *
        lineHeight +
        padding * 2,
    );

    const drawHeader = () => {
      this.doc.setFillColor(...BRAND.navy);

      this.doc.rect(
        LAYOUT.marginLeft,
        this.y,
        this.contentWidth,
        headerHeight,
        'F',
      );

      this.doc.setFont('helvetica', 'bold');

      this.doc.setFontSize(LAYOUT.tableFontSize);

      this.doc.setTextColor(...BRAND.white);

      let x = LAYOUT.marginLeft;

      safeHeaderLines.forEach((lines, index) => {
        lines.forEach((line, lineIndex) => {
          this.doc.text(
            line,
            x + padding,
            this.y +
              padding +
              3 +
              lineIndex * lineHeight,
          );
        });

        x += widths[index];
      });

      this.y += headerHeight;
    };

    const nextTablePage = () => {
      this.addPage();

      drawHeader();
    };

    this.checkPageBreak(
      headerHeight + 12,
    );

    drawHeader();

    if (rows.length === 0) {
      this.doc.setFont('helvetica', 'normal');

      this.doc.setFontSize(LAYOUT.tableFontSize);

      this.doc.setTextColor(...BRAND.muted);

      this.doc.text(
        'No records available.',
        LAYOUT.marginLeft + padding,
        this.y + 6,
      );

      this.y += 12;

      return;
    }

    rows.forEach((row, rowIndex) => {
      this.doc.setFont('helvetica', 'normal');

      this.doc.setFontSize(LAYOUT.tableFontSize);

      const cellLines = row.map(
        (cell, index) =>
          this.wrapText(
            cell,
            widths[index] - padding * 2,
          ),
      );

      const totalLines = Math.max(
        1,
        ...cellLines.map(lines => lines.length),
      );

      const fullRowHeight =
        totalLines * lineHeight +
        padding * 2;

      const freshPageCapacity =
        this.bottomLimit -
        LAYOUT.marginTop -
        headerHeight;

      // Keep ordinary rows together whenever possible.

      if (
        fullRowHeight <= freshPageCapacity &&
        fullRowHeight > this.remainingSpace
      ) {
        nextTablePage();
      }

      let offset = 0;

      while (offset < totalLines) {
        let availableLines = Math.floor(
          (
            this.remainingSpace -
            padding * 2
          ) / lineHeight,
        );

        if (availableLines < 1) {
          nextTablePage();

          availableLines = Math.floor(
            (
              this.remainingSpace -
              padding * 2
            ) / lineHeight,
          );
        }

        if (availableLines < 1) {
          throw new Error(
            'Insufficient PDF space for table content.',
          );
        }

        const linesToRender = Math.min(
          availableLines,
          totalLines - offset,
        );

        const segmentHeight =
          linesToRender * lineHeight +
          padding * 2;

        const background =
          rowIndex % 2 === 0
            ? BRAND.background
            : BRAND.white;

        this.doc.setFillColor(...background);

        this.doc.rect(
          LAYOUT.marginLeft,
          this.y,
          this.contentWidth,
          segmentHeight,
          'F',
        );

        let x = LAYOUT.marginLeft;

        cellLines.forEach((lines, columnIndex) => {
          const status = isStatusColumn(
            headers[columnIndex],
          )
            ? getRiskStatus(row[columnIndex])
            : 'neutral';

          const riskStyle = getRiskStyle(status);

          if (status !== 'neutral') {
            this.doc.setFillColor(
              ...riskStyle.background,
            );

            this.doc.rect(
              x,
              this.y,
              widths[columnIndex],
              segmentHeight,
              'F',
            );

            this.doc.setTextColor(
              ...riskStyle.foreground,
            );
          } else {
            this.doc.setTextColor(...BRAND.text);
          }

          this.doc.setFont(
            'helvetica',
            'normal',
          );

          this.doc.setFontSize(
            LAYOUT.tableFontSize,
          );

          const visibleLines = lines.slice(
            offset,
            offset + linesToRender,
          );

          visibleLines.forEach(
            (line, lineIndex) => {
              this.doc.text(
                line,
                x + padding,
                this.y +
                  padding +
                  3 +
                  lineIndex * lineHeight,
              );
            },
          );

          x += widths[columnIndex];
        });

        this.doc.setDrawColor(...BRAND.border);

        this.doc.setLineWidth(0.15);

        this.doc.line(
          LAYOUT.marginLeft,
          this.y + segmentHeight,
          this.pageWidth - LAYOUT.marginRight,
          this.y + segmentHeight,
        );

        this.y += segmentHeight;

        offset += linesToRender;

        if (offset < totalLines) {
          nextTablePage();
        }
      }
    });

    this.y += 6;

    this.setBodyFont();
  }

  /* =======================================================
     REPORT GOVERNANCE

     Prevents planning reports from being mistaken for
     live operational or verified financial records.
  ======================================================= */

  renderReportNotice() {
    this.renderHeading(
      'Report Usage & Data Governance',
      12,
    );

    this.renderParagraph(
      'This report was generated using the information ' +
        'provided to VIDWMS Dock Intelligence. Forecasts, ' +
        'capacity projections, detention estimates and ' +
        'operational recommendations should be validated ' +
        'against actual warehouse records before execution.',
    );

    this.renderParagraph(
      'References to VIDWMS Video or DockPass do not ' +
        'independently establish that a video was viewed, ' +
        'a shipment was authenticated, or a custody ' +
        'transfer was verified. Such events require ' +
        'supporting operational records.',
    );

    this.renderParagraph(
      'Distribution should follow the organization\'s ' +
        'data access, confidentiality and document ' +
        'retention policies.',
    );
  }

  /* =======================================================
     FINALIZE PDF
  ======================================================= */

  finalize(): Blob {
    if (!this.finalized) {
      const totalPages =
        this.doc.getNumberOfPages();

      for (
        let page = 1;
        page <= totalPages;
        page++
      ) {
        this.doc.setPage(page);

        this.renderFooter(
          page,
          totalPages,
        );
      }

      this.finalized = true;
    }

    return this.doc.output('blob');
  }

  getPageCount(): number {
    return this.currentPage;
  }
}

/* =========================================================
   PUBLIC PDF RENDERER

   Maintains compatibility with the existing reporting API.
========================================================= */

export async function renderPDF(
  spec: DocSpec,
): Promise<void> {
  if (!spec) {
    throw new Error(
      'A valid report specification is required.',
    );
  }

  const reportTitle =
    cleanText(spec.title) ||
    'VIDWMS Dock Operations Report';

  const builder = new PDFBuilder(
    spec.footer_text ||
      'VIDWMS Dock Intelligence | Operational Reporting',

    reportTitle,
  );

  let logoBase64: string | undefined;

  try {
    logoBase64 = await getLogoBase64();
  } catch (error: unknown) {
    console.warn(
      '[VIDWMS PDF] Logo unavailable. Using text branding.',
      error,
    );
  }

  try {
    builder.renderTitlePage(
      spec,
      logoBase64,
    );

    builder.renderExecutiveSummary(
      spec.executive_summary || '',
    );

    for (const section of spec.sections ?? []) {
      builder.renderSection(section);
    }

    builder.renderReportNotice();

    const blob = builder.finalize();

    const filename = safeFilename(reportTitle);

    if (blob.size === 0) {
      throw new Error(
        'The generated PDF is empty.',
      );
    }

    // Download the report to the user's device.

    saveAs(blob, filename);

    // Preserve the existing report upload contract.
    // The legacy template identifier is intentionally
    // retained for backend compatibility.

    try {
      await uploadReport(
        blob,
        filename,
        {
          name: reportTitle,
          template: 'hd_pdf',
          format: 'pdf',
          pages: builder.getPageCount(),
        },
      );
    } catch (error: unknown) {
      console.error(
        '[VIDWMS PDF] Local PDF generated, but report upload failed.',
        error,
      );

      throw new Error(
        'The PDF was generated locally, but uploading ' +
          'the report to the server failed.',
      );
    }
  } catch (error: unknown) {
    console.error(
      '[VIDWMS PDF] Report processing failed.',
      error,
    );

    throw error instanceof Error
      ? error
      : new Error(
          'Unable to process the VIDWMS PDF report.',
        );
  }
}
