import PptxGenJS from 'pptxgenjs';
import { saveAs } from 'file-saver';

import { uploadReport } from '../reports';

import {
  getLogoBase64,
  LOGO_ASPECT_RATIO,
} from '../reports/logo';

import type {
  DeckSpec,
  SlideSpec,
} from '../reports/types';

/* =========================================================
   VIDWMS DOCK INTELLIGENCE
   Enterprise PowerPoint Reporting Engine
========================================================= */

const BRAND = {
  blue: '0055F5',
  electricBlue: '0066FF',
  darkBlue: '003DB8',
  lightBlue: 'EAF1FF',

  black: '050B16',
  navy: '071A38',
  deepNavy: '031126',

  white: 'FFFFFF',
  background: 'F5F8FC',
  text: '17243A',
  muted: '64748B',
  border: 'DCE5F0',

  success: '00C853',
  successDark: '15803D',
  successLight: 'DCFCE7',

  warning: 'F59E0B',
  warningDark: 'B45309',
  warningLight: 'FEF3C7',

  danger: 'DC2626',
  dangerLight: 'FEE2E2',

  neutral: '94A3B8',
};

const PRODUCT = {
  name: 'VIDWMS',
  division: 'DOCK INTELLIGENCE',
  tagline: 'Warehouse Management Made Visual.',
  website: 'dock.vidwms.com',
  platform: 'vidwms.com',
  dockPass: 'pass.vidwms.com',
};

const MASTER_NAME = 'VIDWMS_DOCK_MASTER';

const FONT = 'Arial';

const PAGE = {
  width: 13.333333,
  height: 7.5,

  margin: 0.55,

  headerHeight: 0.55,

  footerY: 7.05,

  contentX: 0.55,
  contentY: 1.55,

  contentWidth: 12.233333,
  contentHeight: 5.15,
};

const CHART_COLORS = [
  BRAND.blue,
  BRAND.navy,
  BRAND.successDark,
  '38BDF8',
  '64748B',
  '8B5CF6',
  'F59E0B',
  'DC2626',
];

/* =========================================================
   TYPES

   Derive the master object type directly from PptxGenJS.

   This fixes:
   TS2322: Type 'object[]' is not assignable...
========================================================= */

type MasterDefinition = Parameters<
  PptxGenJS['defineSlideMaster']
>[0];

type MasterObjects = NonNullable<
  MasterDefinition['objects']
>;

type PowerPointSlide = ReturnType<
  PptxGenJS['addSlide']
>;

type TextOptions = NonNullable<
  Parameters<PowerPointSlide['addText']>[1]
>;

type StatusStyle = {
  foreground: string;
  background: string;
};

/* =========================================================
   UTILITIES
========================================================= */

function cleanText(value: unknown): string {
  if (value === null || value === undefined) {
    return '';
  }

  return String(value)
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')
    .replace(/\u00A0/g, ' ')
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

  return (
    `VIDWMS_${sanitized || 'Dock_Report'}_${date}.pptx`
  );
}

function normalizeLogo(
  logoBase64?: string,
): string | undefined {
  if (!logoBase64) return undefined;

  const value = logoBase64.trim();

  if (!value) return undefined;

  if (/^data:image\//i.test(value)) {
    return value;
  }

  return `data:image/png;base64,${value}`;
}

function chunkArray<T>(
  items: T[],
  size: number,
): T[][] {
  const result: T[][] = [];

  const chunkSize = Math.max(
    1,
    Math.floor(size),
  );

  for (
    let index = 0;
    index < items.length;
    index += chunkSize
  ) {
    result.push(
      items.slice(
        index,
        index + chunkSize,
      ),
    );
  }

  return result;
}

function getContinuationTitle(
  title: string,
  index: number,
  total: number,
): string {
  if (total <= 1) {
    return title;
  }

  return `${title} (${index + 1}/${total})`;
}

function estimateTextLines(
  text: string,
  width: number,
  fontSize: number,
): number {
  const approximateCharacterWidth =
    fontSize * 0.52;

  const charactersPerLine = Math.max(
    1,
    Math.floor(
      (width * 72) /
        approximateCharacterWidth,
    ),
  );

  return cleanText(text)
    .split('\n')
    .reduce(
      (total, line) =>
        total +
        Math.max(
          1,
          Math.ceil(
            line.length /
              charactersPerLine,
          ),
        ),
      0,
    );
}

function splitLongText(
  value: string,
  maxCharacters = 320,
): string[] {
  const text = cleanText(value);

  if (!text) return [];

  if (text.length <= maxCharacters) {
    return [text];
  }

  const result: string[] = [];

  let remaining = text;

  while (
    remaining.length > maxCharacters
  ) {
    let splitAt = remaining.lastIndexOf(
      ' ',
      maxCharacters,
    );

    if (
      splitAt <
      maxCharacters * 0.5
    ) {
      splitAt = maxCharacters;
    }

    result.push(
      remaining
        .slice(0, splitAt)
        .trim(),
    );

    remaining = remaining
      .slice(splitAt)
      .trim();
  }

  if (remaining) {
    result.push(remaining);
  }

  return result;
}

function getStatusStyle(
  value: unknown,
): StatusStyle {
  const status = cleanText(value)
    .toLowerCase();

  if (
    /^(critical|critical risk|high|high risk|failed|blocked|rejected|expired|unverified|overdue|congested|delayed)$/.test(
      status,
    )
  ) {
    return {
      foreground: BRAND.danger,
      background: BRAND.dangerLight,
    };
  }

  if (
    /^(warning|moderate|moderate risk|pending|at risk|partial|in progress|waiting)$/.test(
      status,
    )
  ) {
    return {
      foreground: BRAND.warningDark,
      background: BRAND.warningLight,
    };
  }

  if (
    /^(success|safe|low|low risk|verified|completed|available|on time|approved|healthy|operational)$/.test(
      status,
    )
  ) {
    return {
      foreground: BRAND.successDark,
      background: BRAND.successLight,
    };
  }

  return {
    foreground: BRAND.text,
    background: BRAND.background,
  };
}

function isStatusColumn(
  header: string,
): boolean {
  return /^(status|risk|risk level|severity|priority|verification|verification status|dock status|carrier status)$/i.test(
    cleanText(header),
  );
}

/* =========================================================
   SHARED SHAPES
========================================================= */

function addRectangle(
  pptx: PptxGenJS,
  slide: PowerPointSlide,
  x: number,
  y: number,
  w: number,
  h: number,
  fill: string,
  border?: string,
) {
  slide.addShape(
    pptx.ShapeType.rect,
    {
      x,
      y,
      w,
      h,

      fill: {
        color: fill,
      },

      line: {
        color: border || fill,
        width: border ? 0.8 : 0,
      },
    },
  );
}

function addText(
  slide: PowerPointSlide,
  value: unknown,
  options: TextOptions,
) {
  slide.addText(
    cleanText(value),
    {
      fontFace: FONT,
      color: BRAND.text,
      margin: 0,
      breakLine: false,
      valign: 'mid',
      ...options,
    },
  );
}

/* =========================================================
   VIDWMS LOGO

   White VID + electric blue WMS.
   Matches the supplied VIDWMS visual identity.
========================================================= */

function renderWordmark(
  slide: PowerPointSlide,
  x: number,
  y: number,
  w: number,
  h: number,
  fontSize: number,
  darkBackground = true,
) {
  slide.addText(
    [
      {
        text: 'VID',
        options: {
          bold: true,
          italic: true,
          color: darkBackground
            ? BRAND.white
            : BRAND.black,
        },
      },
      {
        text: 'WMS',
        options: {
          bold: true,
          italic: true,
          color: BRAND.blue,
        },
      },
    ],
    {
      x,
      y,
      w,
      h,
      fontFace: FONT,
      fontSize,
      margin: 0,
      valign: 'mid',
    },
  );
}

function renderLogo(
  slide: PowerPointSlide,
  logoBase64: string | undefined,
  x: number,
  y: number,
  maxWidth: number,
  maxHeight: number,
  darkBackground = true,
) {
  const logo = normalizeLogo(
    logoBase64,
  );

  if (
    logo &&
    Number.isFinite(
      LOGO_ASPECT_RATIO,
    ) &&
    LOGO_ASPECT_RATIO > 0
  ) {
    try {
      const width = Math.min(
        maxWidth,
        maxHeight *
          LOGO_ASPECT_RATIO,
      );

      const height =
        width /
        LOGO_ASPECT_RATIO;

      slide.addImage({
        data: logo,
        x,
        y:
          y +
          (maxHeight - height) /
            2,
        w: width,
        h: height,
      });

      return;
    } catch (error: unknown) {
      console.warn(
        '[VIDWMS PPTX] Logo rendering failed.',
        error,
      );
    }
  }

  renderWordmark(
    slide,
    x,
    y,
    maxWidth,
    maxHeight,
    Math.min(
      36,
      maxHeight * 48,
    ),
    darkBackground,
  );
}

/* =========================================================
   MASTER SLIDE

   Typed master objects resolve the original
   TypeScript build error.
========================================================= */

function setupMaster(
  pptx: PptxGenJS,
) {
  const objects: MasterObjects = [
    {
      rect: {
        x: 0,
        y: 0,
        w: PAGE.width,
        h: PAGE.headerHeight,

        fill: {
          color: BRAND.black,
        },

        line: {
          color: BRAND.black,
          width: 0,
        },
      },
    },

    {
      rect: {
        x: 0,
        y: PAGE.headerHeight,
        w: PAGE.width,
        h: 0.045,

        fill: {
          color: BRAND.blue,
        },

        line: {
          color: BRAND.blue,
          width: 0,
        },
      },
    },

    {
      text: {
        text: 'VIDWMS',

        options: {
          x: 0.55,
          y: 0.1,
          w: 1.55,
          h: 0.32,

          fontFace: FONT,
          fontSize: 16,

          color: BRAND.white,
          bold: true,
          italic: true,

          margin: 0,
        },
      },
    },

    {
      text: {
        text: PRODUCT.division,

        options: {
          x: 2.1,
          y: 0.13,
          w: 4,
          h: 0.25,

          fontFace: FONT,
          fontSize: 9,

          color: BRAND.white,
          bold: true,

          margin: 0,
        },
      },
    },

    {
      text: {
        text: PRODUCT.website,

        options: {
          x: 9.5,
          y: 0.12,
          w: 3.25,
          h: 0.27,

          fontFace: FONT,
          fontSize: 10,

          color: BRAND.white,
          align: 'right',

          margin: 0,
        },
      },
    },

    {
      rect: {
        x: 0,
        y: PAGE.footerY,
        w: PAGE.width,
        h:
          PAGE.height -
          PAGE.footerY,

        fill: {
          color: BRAND.black,
        },

        line: {
          color: BRAND.black,
          width: 0,
        },
      },
    },

    {
      rect: {
        x: 0,
        y: PAGE.footerY,
        w: 2.7,
        h: 0.045,

        fill: {
          color: BRAND.blue,
        },

        line: {
          color: BRAND.blue,
          width: 0,
        },
      },
    },

    {
      text: {
        text: PRODUCT.tagline,

        options: {
          x: 0.55,
          y: 7.16,
          w: 6.2,
          h: 0.2,

          fontFace: FONT,
          fontSize: 9,

          color: BRAND.white,

          margin: 0,
        },
      },
    },

    {
      text: {
        text: 'VIDWMS | Operational Intelligence',

        options: {
          x: 8,
          y: 7.16,
          w: 4.2,
          h: 0.2,

          fontFace: FONT,
          fontSize: 8,

          color: BRAND.white,
          align: 'right',

          margin: 0,
        },
      },
    },
  ];

  pptx.defineSlideMaster({
    title: MASTER_NAME,

    background: {
      color: BRAND.white,
    },

    objects,

    slideNumber: {
      x: 12.45,
      y: 7.12,

      w: 0.4,
      h: 0.25,

      fontSize: 9,
      color: BRAND.white,

      align: 'right',
    },
  });
}

/* =========================================================
   CONTENT SLIDE
========================================================= */

function createContentSlide(
  pptx: PptxGenJS,
  title: string,
): PowerPointSlide {
  const slide = pptx.addSlide({
    masterName: MASTER_NAME,
  });

  addRectangle(
    pptx,
    slide,
    PAGE.margin,
    0.86,
    0.065,
    0.5,
    BRAND.blue,
  );

  const fontSize =
    title.length > 100
      ? 20
      : title.length > 65
        ? 24
        : 28;

  addText(
    slide,
    title,
    {
      x: PAGE.margin + 0.2,
      y: 0.76,
      w: PAGE.contentWidth - 0.2,
      h: 0.65,

      fontSize,
      bold: true,

      color: BRAND.navy,
      fit: 'shrink',
    },
  );

  return slide;
}

function addSpeakerNotes(
  slide: PowerPointSlide,
  spec: SlideSpec,
  additionalNotes?: string,
) {
  const notes = [
    cleanText(spec.speaker_notes),
    cleanText(additionalNotes),
  ]
    .filter(Boolean)
    .join('\n\n');

  if (notes) {
    slide.addNotes(notes);
  }
}

function addEmptyState(
  pptx: PptxGenJS,
  slide: PowerPointSlide,
  message: string,
) {
  addRectangle(
    pptx,
    slide,
    PAGE.contentX,
    PAGE.contentY,
    PAGE.contentWidth,
    1.15,
    BRAND.background,
    BRAND.border,
  );

  addText(
    slide,
    message,
    {
      x: PAGE.contentX + 0.3,
      y: PAGE.contentY + 0.2,
      w: PAGE.contentWidth - 0.6,
      h: 0.75,

      fontSize: 16,
      color: BRAND.muted,

      align: 'center',
    },
  );
}

/* =========================================================
   TITLE SLIDE
========================================================= */

function renderTitleSlide(
  pptx: PptxGenJS,
  spec: SlideSpec,
  logoBase64?: string,
): number {
  const slide = pptx.addSlide();

  slide.background = {
    color: BRAND.black,
  };

  addRectangle(
    pptx,
    slide,
    9.8,
    0,
    PAGE.width - 9.8,
    PAGE.height,
    BRAND.navy,
  );

  addRectangle(
    pptx,
    slide,
    9.8,
    0,
    0.1,
    PAGE.height,
    BRAND.blue,
  );

  addRectangle(
    pptx,
    slide,
    10.25,
    0.65,
    2.55,
    0.08,
    BRAND.blue,
  );

  renderLogo(
    slide,
    logoBase64,
    0.75,
    0.65,
    4.6,
    0.9,
    true,
  );

  addText(
    slide,
    PRODUCT.division,
    {
      x: 0.8,
      y: 1.72,
      w: 8.3,
      h: 0.35,

      fontSize: 13,
      bold: true,

      charSpacing: 2,

      color: BRAND.electricBlue,
    },
  );

  addRectangle(
    pptx,
    slide,
    0.8,
    2.2,
    1.5,
    0.07,
    BRAND.blue,
  );

  addText(
    slide,
    spec.title ||
      'Dock Operations Report',
    {
      x: 0.8,
      y: 2.55,
      w: 8.45,
      h: 1.75,

      fontSize: 38,
      bold: true,

      color: BRAND.white,

      fit: 'shrink',
      valign: 'mid',
    },
  );

  addText(
    slide,
    spec.subtitle || '',
    {
      x: 0.8,
      y: 4.45,
      w: 8.3,
      h: 0.85,

      fontSize: 18,

      color: 'A8C8FF',

      fit: 'shrink',
    },
  );

  addText(
    slide,
    PRODUCT.tagline,
    {
      x: 0.8,
      y: 6.15,
      w: 8.3,
      h: 0.4,

      fontSize: 14,

      color: BRAND.white,
    },
  );

  addText(
    slide,
    PRODUCT.website,
    {
      x: 0.8,
      y: 6.65,
      w: 8.3,
      h: 0.3,

      fontSize: 12,

      color: BRAND.electricBlue,

      hyperlink: {
        url: `https://${PRODUCT.website}`,
      },
    },
  );

  const modules = [
    {
      number: '01',
      title: 'VISUAL WMS',
      description:
        'Location-specific video intelligence',
    },
    {
      number: '02',
      title: 'DOCK INTELLIGENCE',
      description:
        'Dock capacity and trailer operations',
    },
    {
      number: '03',
      title: 'DOCKPASS',
      description:
        'Digital freight verification',
    },
  ];

  modules.forEach(
    (module, index) => {
      const y =
        1.3 + index * 1.65;

      addText(
        slide,
        module.number,
        {
          x: 10.25,
          y,
          w: 2.4,
          h: 0.4,

          fontSize: 23,
          bold: true,

          color: BRAND.electricBlue,
        },
      );

      addText(
        slide,
        module.title,
        {
          x: 10.25,
          y: y + 0.45,
          w: 2.6,
          h: 0.35,

          fontSize: 12,
          bold: true,

          color: BRAND.white,

          fit: 'shrink',
        },
      );

      addText(
        slide,
        module.description,
        {
          x: 10.25,
          y: y + 0.85,
          w: 2.6,
          h: 0.55,

          fontSize: 11,

          color: 'B6C8E2',

          fit: 'shrink',
        },
      );
    },
  );

  addSpeakerNotes(
    slide,
    spec,
  );

  return 1;
}

/* =========================================================
   SECTION HEADER
========================================================= */

function renderSectionHeader(
  pptx: PptxGenJS,
  spec: SlideSpec,
  logoBase64?: string,
): number {
  const slide = pptx.addSlide();

  slide.background = {
    color: BRAND.navy,
  };

  addRectangle(
    pptx,
    slide,
    0,
    0,
    0.16,
    PAGE.height,
    BRAND.blue,
  );

  renderLogo(
    slide,
    logoBase64,
    0.8,
    0.55,
    3.1,
    0.65,
    true,
  );

  addText(
    slide,
    'OPERATIONAL INTELLIGENCE',
    {
      x: 0.85,
      y: 2.05,
      w: 11.6,
      h: 0.35,

      fontSize: 13,
      bold: true,

      color: BRAND.electricBlue,

      charSpacing: 2,
    },
  );

  addText(
    slide,
    spec.title,
    {
      x: 0.85,
      y: 2.65,
      w: 11.6,
      h: 1.4,

      fontSize: 36,
      bold: true,

      color: BRAND.white,

      fit: 'shrink',
    },
  );

  addText(
    slide,
    spec.subtitle || '',
    {
      x: 0.85,
      y: 4.3,
      w: 11.6,
      h: 0.8,

      fontSize: 19,

      color: 'B6C8E2',

      fit: 'shrink',
    },
  );

  addRectangle(
    pptx,
    slide,
    0.85,
    5.5,
    2,
    0.07,
    BRAND.blue,
  );

  addText(
    slide,
    PRODUCT.website,
    {
      x: 0.85,
      y: 6.65,
      w: 11.6,
      h: 0.3,

      fontSize: 11,

      color: BRAND.white,
    },
  );

  addSpeakerNotes(
    slide,
    spec,
  );

  return 1;
}

/* =========================================================
   BULLET PAGINATION
========================================================= */

function paginateBullets(
  bullets: string[],
  width: number,
  fontSize: number,
  availableHeight: number,
): string[][] {
  const pages: string[][] = [];

  let currentPage: string[] = [];

  let usedHeight = 0;

  const expanded = bullets.flatMap(
    bullet =>
      splitLongText(
        cleanText(bullet),
        320,
      ),
  );

  for (const bullet of expanded) {
    const lines = estimateTextLines(
      bullet,
      width,
      fontSize,
    );

    const requiredHeight =
      Math.max(
        0.55,
        lines *
          (fontSize / 72) *
          1.35,
      ) + 0.2;

    if (
      currentPage.length > 0 &&
      usedHeight +
        requiredHeight >
        availableHeight
    ) {
      pages.push(currentPage);

      currentPage = [];
      usedHeight = 0;
    }

    currentPage.push(bullet);

    usedHeight += requiredHeight;
  }

  if (currentPage.length) {
    pages.push(currentPage);
  }

  return pages.length
    ? pages
    : [[]];
}

function drawBulletList(
  pptx: PptxGenJS,
  slide: PowerPointSlide,
  bullets: string[],
  x: number,
  y: number,
  width: number,
  fontSize: number,
) {
  let currentY = y;

  bullets.forEach(bullet => {
    const lines = estimateTextLines(
      bullet,
      width - 0.4,
      fontSize,
    );

    const height = Math.max(
      0.55,
      lines *
        (fontSize / 72) *
        1.35,
    );

    slide.addShape(
      pptx.ShapeType.ellipse,
      {
        x,
        y: currentY + 0.14,

        w: 0.12,
        h: 0.12,

        fill: {
          color: BRAND.blue,
        },

        line: {
          color: BRAND.blue,
          width: 0,
        },
      },
    );

    addText(
      slide,
      bullet,
      {
        x: x + 0.3,
        y: currentY,
        w: width - 0.3,
        h: height,

        fontSize,

        color: BRAND.text,

        valign: 'top',
        fit: 'shrink',
      },
    );

    currentY += height + 0.2;
  });
}

/* =========================================================
   BULLET SLIDES
========================================================= */

function renderBullets(
  pptx: PptxGenJS,
  spec: SlideSpec,
): number {
  const bullets =
    spec.content?.bullets || [];

  const pages = paginateBullets(
    bullets,
    PAGE.contentWidth - 0.7,
    19,
    4.95,
  );

  pages.forEach(
    (items, index) => {
      const slide =
        createContentSlide(
          pptx,
          getContinuationTitle(
            spec.title,
            index,
            pages.length,
          ),
        );

      if (!items.length) {
        addEmptyState(
          pptx,
          slide,
          'No operational findings were provided.',
        );
      } else {
        drawBulletList(
          pptx,
          slide,
          items,
          PAGE.contentX + 0.15,
          PAGE.contentY + 0.1,
          PAGE.contentWidth - 0.4,
          19,
        );
      }

      addSpeakerNotes(
        slide,
        spec,
      );
    },
  );

  return pages.length;
}

/* =========================================================
   TWO-COLUMN COMPARISON

   Suitable for:
   - Baseline vs VIDWMS
   - Inbound vs outbound
   - Current vs projected
   - Manual verification vs DockPass
========================================================= */

function renderTwoColumn(
  pptx: PptxGenJS,
  spec: SlideSpec,
): number {
  const left =
    spec.content?.left_column;

  const right =
    spec.content?.right_column;

  const gap = 0.35;

  const width =
    (
      PAGE.contentWidth -
      gap
    ) / 2;

  const leftPages = paginateBullets(
    left?.bullets || [],
    width - 0.8,
    15,
    3.9,
  );

  const rightPages = paginateBullets(
    right?.bullets || [],
    width - 0.8,
    15,
    3.9,
  );

  const totalPages = Math.max(
    leftPages.length,
    rightPages.length,
  );

  for (
    let index = 0;
    index < totalPages;
    index++
  ) {
    const slide =
      createContentSlide(
        pptx,
        getContinuationTitle(
          spec.title,
          index,
          totalPages,
        ),
      );

    const columns = [
      {
        x: PAGE.contentX,

        heading:
          left?.heading ||
          'Current Operations',

        bullets:
          leftPages[index] || [],

        color: BRAND.navy,
      },
      {
        x:
          PAGE.contentX +
          width +
          gap,

        heading:
          right?.heading ||
          'VIDWMS Operations',

        bullets:
          rightPages[index] || [],

        color: BRAND.blue,
      },
    ];

    columns.forEach(column => {
      addRectangle(
        pptx,
        slide,
        column.x,
        PAGE.contentY,
        width,
        5.1,
        BRAND.background,
        BRAND.border,
      );

      addRectangle(
        pptx,
        slide,
        column.x,
        PAGE.contentY,
        width,
        0.7,
        column.color,
      );

      addText(
        slide,
        column.heading,
        {
          x: column.x + 0.25,
          y: PAGE.contentY + 0.1,
          w: width - 0.5,
          h: 0.5,

          fontSize: 17,
          bold: true,

          color: BRAND.white,

          fit: 'shrink',
        },
      );

      drawBulletList(
        pptx,
        slide,
        column.bullets,
        column.x + 0.25,
        PAGE.contentY + 0.95,
        width - 0.5,
        15,
      );
    });

    addSpeakerNotes(
      slide,
      spec,
    );
  }

  return totalPages;
}

/* =========================================================
   TABLE UTILITIES
========================================================= */

function calculateColumnWidths(
  headers: string[],
): number[] {
  const weights = headers.map(
    header => {
      if (
        /description|recommendation|action|notes|details|assessment/i.test(
          header,
        )
      ) {
        return 2.3;
      }

      if (
        /carrier|facility|shipment|appointment|trailer|supplier/i.test(
          header,
        )
      ) {
        return 1.5;
      }

      return 1;
    },
  );

  const totalWeight =
    weights.reduce(
      (sum, weight) =>
        sum + weight,
      0,
    );

  return weights.map(
    weight =>
      (weight / totalWeight) *
      PAGE.contentWidth,
  );
}

function paginateTableRows(
  rows: string[][],
  widths: number[],
): string[][][] {
  const pages: string[][][] = [];

  let currentPage: string[][] = [];

  let usedHeight = 0;

  const maximumHeight = 4.5;

  for (const row of rows) {
    const lines = Math.max(
      1,
      ...row.map(
        (cell, index) =>
          estimateTextLines(
            cell,
            Math.max(
              0.2,
              widths[index] - 0.2,
            ),
            11,
          ),
      ),
    );

    const rowHeight = Math.max(
      0.38,
      lines * 0.2 + 0.16,
    );

    if (
      currentPage.length > 0 &&
      (
        usedHeight +
          rowHeight >
          maximumHeight ||
        currentPage.length >= 10
      )
    ) {
      pages.push(currentPage);

      currentPage = [];
      usedHeight = 0;
    }

    currentPage.push(row);

    usedHeight += rowHeight;
  }

  if (currentPage.length) {
    pages.push(currentPage);
  }

  return pages.length
    ? pages
    : [[]];
}

/* =========================================================
   DATA TABLE SLIDES
========================================================= */

function renderDataTable(
  pptx: PptxGenJS,
  spec: SlideSpec,
): number {
  const table =
    spec.content?.table;

  if (
    !table ||
    !table.headers?.length
  ) {
    const slide =
      createContentSlide(
        pptx,
        spec.title,
      );

    addEmptyState(
      pptx,
      slide,
      'No dock operation records are available.',
    );

    addSpeakerNotes(
      slide,
      spec,
    );

    return 1;
  }

  const headers =
    table.headers.map(cleanText);

  const rows =
    (table.rows || []).map(
      row =>
        headers.map(
          (_, index) =>
            cleanText(row[index]),
        ),
    );

  /*
   * Split wide tables into groups.
   * Repeat the first column as the identifier.
   */

  const columnGroups: number[][] =
    [];

  if (headers.length <= 7) {
    columnGroups.push(
      headers.map(
        (_, index) => index,
      ),
    );
  } else {
    for (
      let start = 1;
      start < headers.length;
      start += 6
    ) {
      columnGroups.push([
        0,
        ...Array.from(
          {
            length: Math.min(
              6,
              headers.length -
                start,
            ),
          },
          (_, index) =>
            start + index,
        ),
      ]);
    }
  }

  let createdSlides = 0;

  columnGroups.forEach(
    (indices, groupIndex) => {
      const groupHeaders =
        indices.map(
          index => headers[index],
        );

      const groupRows =
        rows.map(row =>
          indices.map(
            index => row[index],
          ),
        );

      const widths =
        calculateColumnWidths(
          groupHeaders,
        );

      const pages =
        paginateTableRows(
          groupRows,
          widths,
        );

      pages.forEach(
        (pageRows, pageIndex) => {
          const title =
            columnGroups.length > 1
              ? `${spec.title} - Part ${groupIndex + 1}`
              : spec.title;

          const slide =
            createContentSlide(
              pptx,
              getContinuationTitle(
                title,
                pageIndex,
                pages.length,
              ),
            );

          const headerRow =
            groupHeaders.map(
              header => ({
                text: header,

                options: {
                  bold: true,

                  fill: {
                    color: BRAND.navy,
                  },

                  color: BRAND.white,

                  fontSize: 11,
                },
              }),
            );

          const dataRows =
            pageRows.map(
              (row, rowIndex) =>
                row.map(
                  (cell, columnIndex) => {
                    const status =
                      isStatusColumn(
                        groupHeaders[
                          columnIndex
                        ],
                      )
                        ? getStatusStyle(
                            cell,
                          )
                        : null;

                    return {
                      text: cell,

                      options: {
                        fontSize: 11,

                        color:
                          status?.foreground ||
                          BRAND.text,

                        fill: {
                          color:
                            status?.background ||
                            (
                              rowIndex % 2 === 0
                                ? BRAND.background
                                : BRAND.white
                            ),
                        },
                      },
                    };
                  },
                ),
            );

          if (!dataRows.length) {
            dataRows.push(
              groupHeaders.map(
                (_, index) => ({
                  text:
                    index === 0
                      ? 'No records available'
                      : '',

                  options: {
                    fontSize: 11,

                    color: BRAND.muted,

                    fill: {
                      color:
                        BRAND.background,
                    },
                  },
                }),
              ),
            );
          }

          slide.addTable(
            [
              headerRow,
              ...dataRows,
            ],
            {
              x: PAGE.contentX,
              y: PAGE.contentY,

              w: PAGE.contentWidth,

              colW: widths,

              fontFace: FONT,

              fontSize: 11,

              margin: 0.08,

              valign: 'mid',

              border: {
                type: 'solid',
                pt: 0.5,
                color: BRAND.border,
              },

              autoPage: false,
            },
          );

          addSpeakerNotes(
            slide,
            spec,
          );

          createdSlides++;
        },
      );
    },
  );

  return createdSlides;
}

/* =========================================================
   KPI CARD SLIDES

   Maximum six cards per slide.

   Suitable for:
   - Dock utilization
   - Trailer throughput
   - Average dwell time
   - Detention exposure
   - Operational dock doors
   - DockPass verification rate
========================================================= */

function renderKPICards(
  pptx: PptxGenJS,
  spec: SlideSpec,
): number {
  const kpis =
    spec.content?.kpis || [];

  const pages =
    chunkArray(kpis, 6);

  if (!pages.length) {
    const slide =
      createContentSlide(
        pptx,
        spec.title,
      );

    addEmptyState(
      pptx,
      slide,
      'No performance indicators were provided.',
    );

    addSpeakerNotes(
      slide,
      spec,
    );

    return 1;
  }

  pages.forEach(
    (items, pageIndex) => {
      const slide =
        createContentSlide(
          pptx,
          getContinuationTitle(
            spec.title,
            pageIndex,
            pages.length,
          ),
        );

      const columns = Math.min(
        items.length,
        3,
      );

      const gap = 0.3;

      const cardWidth =
        (
          PAGE.contentWidth -
          (columns - 1) *
            gap
        ) / columns;

      const cardHeight = 2.3;

      items.forEach(
        (kpi, index) => {
          const row =
            Math.floor(
              index / columns,
            );

          const column =
            index % columns;

          const x =
            PAGE.contentX +
            column *
              (
                cardWidth +
                gap
              );

          const y =
            PAGE.contentY +
            row *
              (
                cardHeight +
                gap
              );

          addRectangle(
            pptx,
            slide,
            x,
            y,
            cardWidth,
            cardHeight,
            BRAND.background,
            BRAND.border,
          );

          addRectangle(
            pptx,
            slide,
            x,
            y,
            cardWidth,
            0.07,
            BRAND.blue,
          );

          addText(
            slide,
            kpi.label,
            {
              x: x + 0.2,
              y: y + 0.25,

              w: cardWidth - 0.4,
              h: 0.55,

              fontSize: 14,
              bold: true,

              color: BRAND.muted,

              align: 'center',

              fit: 'shrink',
            },
          );

          addText(
            slide,
            kpi.value,
            {
              x: x + 0.2,
              y: y + 0.85,

              w: cardWidth - 0.4,
              h: 0.75,

              fontSize: 34,
              bold: true,

              color: BRAND.blue,

              align: 'center',

              fit: 'shrink',
            },
          );

          const trendStyle =
            getStatusStyle(
              kpi.trend,
            );

          addText(
            slide,
            kpi.trend || '',
            {
              x: x + 0.2,
              y: y + 1.7,

              w: cardWidth - 0.4,
              h: 0.4,

              fontSize: 12,

              color:
                trendStyle.foreground,

              align: 'center',

              fit: 'shrink',
            },
          );
        },
      );

      addSpeakerNotes(
        slide,
        spec,
      );
    },
  );

  return pages.length;
}

/* =========================================================
   EDITABLE POWERPOINT CHARTS
========================================================= */

function renderChart(
  pptx: PptxGenJS,
  spec: SlideSpec,
): number {
  const chartData =
    spec.content?.chart_data;

  if (
    !chartData ||
    !chartData.labels?.length ||
    !chartData.series?.length
  ) {
    const slide =
      createContentSlide(
        pptx,
        spec.title,
      );

    addEmptyState(
      pptx,
      slide,
      'No chart data was provided.',
    );

    addSpeakerNotes(
      slide,
      spec,
    );

    return 1;
  }

  const labels =
    chartData.labels.map(
      cleanText,
    );

  /*
   * Split charts with many categories.
   * Keep each chart readable.
   */

  const categoryGroups =
    chunkArray(
      labels.map(
        (_, index) => index,
      ),
      12,
    );

  let createdSlides = 0;

  categoryGroups.forEach(
    (indices, pageIndex) => {
      const slide =
        createContentSlide(
          pptx,
          getContinuationTitle(
            spec.title,
            pageIndex,
            categoryGroups.length,
          ),
        );

      const data =
        chartData.series.map(
          series => ({
            name: cleanText(
              series.name,
            ),

            labels:
              indices.map(
                index =>
                  labels[index],
              ),

            values:
              indices.map(
                index => {
                  const value =
                    series.values[
                      index
                    ];

                  return (
                    typeof value ===
                      'number' &&
                    Number.isFinite(
                      value,
                    )
                  )
                    ? value
                    : null;
                },
              ),
          }),
        );

      const hasValidData =
        data.some(
          series =>
            series.values.some(
              value =>
                value !== null,
            ),
        );

      if (!hasValidData) {
        addEmptyState(
          pptx,
          slide,
          'No valid numeric chart values were available.',
        );

        addSpeakerNotes(
          slide,
          spec,
        );

        createdSlides++;

        return;
      }

      addRectangle(
        pptx,
        slide,
        PAGE.contentX,
        PAGE.contentY,
        PAGE.contentWidth,
        5.1,
        BRAND.white,
        BRAND.border,
      );

      slide.addChart(
        pptx.ChartType.bar,
        data,
        {
          x: PAGE.contentX + 0.2,
          y: PAGE.contentY + 0.2,

          w: PAGE.contentWidth - 0.4,
          h: 4.7,

          barDir: 'col',

          barGrouping: 'clustered',

          chartColors: CHART_COLORS,

          showLegend:
            data.length > 1,

          legendPos: 'b',

          legendFontSize: 11,

          catAxisLabelFontFace: FONT,
          catAxisLabelFontSize: 11,

          valAxisLabelFontFace: FONT,
          valAxisLabelFontSize: 11,

          showTitle: false,

          showValue: false,

          showCatName: false,

          showBorder: false,

          valGridLine: {
            color: BRAND.border,
            size: 0.5,
          },
        },
      );

      addSpeakerNotes(
        slide,
        spec,
        'Chart values are supplied by the report specification. Missing values are not treated as confirmed zero measurements.',
      );

      createdSlides++;
    },
  );

  return createdSlides;
}

/* =========================================================
   REPORT GOVERNANCE SLIDE
========================================================= */

function renderGovernanceSlide(
  pptx: PptxGenJS,
): number {
  const slide =
    createContentSlide(
      pptx,
      'Report Usage & Data Governance',
    );

  const items = [
    'Operational forecasts and capacity projections must be validated against actual warehouse records before execution.',

    'Estimated detention expenses depend on carrier-specific agreements, verified timestamps and applicable billing rules.',

    'References to VIDWMS Video or DockPass do not independently establish that a video was viewed or a shipment was authenticated.',

    'Warehouse data should be distributed according to organizational access, confidentiality and retention policies.',
  ];

  drawBulletList(
    pptx,
    slide,
    items,
    PAGE.contentX + 0.15,
    PAGE.contentY + 0.1,
    PAGE.contentWidth - 0.4,
    17,
  );

  slide.addNotes(
    'VIDWMS reporting supports operational decision-making. Planning estimates should not be presented as independently verified financial or operational records.',
  );

  return 1;
}

/* =========================================================
   CLOSING SLIDE
========================================================= */

function renderClosingSlide(
  pptx: PptxGenJS,
  logoBase64?: string,
): number {
  const slide = pptx.addSlide();

  slide.background = {
    color: BRAND.black,
  };

  addRectangle(
    pptx,
    slide,
    0,
    0,
    PAGE.width,
    0.12,
    BRAND.blue,
  );

  renderLogo(
    slide,
    logoBase64,
    0.8,
    0.65,
    4.2,
    0.85,
    true,
  );

  addText(
    slide,
    'Warehouse Management Made Visual.',
    {
      x: 0.8,
      y: 2.0,
      w: 11.7,
      h: 1.2,

      fontSize: 34,
      bold: true,

      color: BRAND.white,

      fit: 'shrink',
    },
  );

  addText(
    slide,
    'One warehouse. Three connected intelligence layers.',
    {
      x: 0.8,
      y: 3.2,
      w: 11.7,
      h: 0.55,

      fontSize: 18,

      color: 'B6C8E2',
    },
  );

  const modules = [
    {
      title: 'VIDWMS',
      website: PRODUCT.platform,
      description:
        'Visual warehouse management',
    },
    {
      title: 'VIDWMS DOCK',
      website: PRODUCT.website,
      description:
        'Dock operations intelligence',
    },
    {
      title: 'VIDWMS PASS',
      website: PRODUCT.dockPass,
      description:
        'Digital freight verification',
    },
  ];

  const gap = 0.3;

  const width =
    (
      PAGE.contentWidth -
      gap * 2
    ) / 3;

  modules.forEach(
    (module, index) => {
      const x =
        PAGE.contentX +
        index *
          (
            width +
            gap
          );

      addRectangle(
        pptx,
        slide,
        x,
        4.3,
        width,
        1.85,
        BRAND.navy,
      );

      addRectangle(
        pptx,
        slide,
        x,
        4.3,
        width,
        0.06,
        BRAND.blue,
      );

      addText(
        slide,
        module.title,
        {
          x: x + 0.2,
          y: 4.55,
          w: width - 0.4,
          h: 0.4,

          fontSize: 17,
          bold: true,

          color: BRAND.white,

          fit: 'shrink',
        },
      );

      addText(
        slide,
        module.description,
        {
          x: x + 0.2,
          y: 5.0,
          w: width - 0.4,
          h: 0.45,

          fontSize: 12,

          color: 'B6C8E2',

          fit: 'shrink',
        },
      );

      addText(
        slide,
        module.website,
        {
          x: x + 0.2,
          y: 5.55,
          w: width - 0.4,
          h: 0.3,

          fontSize: 12,
          bold: true,

          color: BRAND.electricBlue,

          hyperlink: {
            url:
              `https://${module.website}`,
          },
        },
      );
    },
  );

  addText(
    slide,
    'VIDWMS | Operational Intelligence',
    {
      x: 0.8,
      y: 6.85,
      w: 11.7,
      h: 0.3,

      fontSize: 10,

      color: BRAND.neutral,
    },
  );

  return 1;
}

/* =========================================================
   PUBLIC PRESENTATION RENDERER
========================================================= */

export async function renderDeck(
  spec: DeckSpec,
): Promise<void> {
  if (!spec) {
    throw new Error(
      'A valid presentation specification is required.',
    );
  }

  const pptx = new PptxGenJS();

  pptx.layout = 'LAYOUT_WIDE';

  const reportTitle =
    cleanText(spec.title) ||
    'VIDWMS Dock Operations Report';

  pptx.author =
    'VIDWMS Dock Intelligence';

  pptx.company =
    'VIDWMS';

  pptx.subject =
    'Warehouse and Dock Operations Intelligence';

  pptx.title =
    reportTitle;

  pptx.lang =
    'en-US';

  let logoBase64:
    | string
    | undefined;

  try {
    logoBase64 =
      await getLogoBase64();
  } catch (error: unknown) {
    console.warn(
      '[VIDWMS PPTX] Logo unavailable. Using wordmark fallback.',
      error,
    );
  }

  setupMaster(pptx);

  let totalSlides = 0;

  try {
    const slides =
      spec.slides || [];

    if (!slides.length) {
      throw new Error(
        'The presentation contains no slides.',
      );
    }

    for (const slide of slides) {
      switch (slide.layout) {
        case 'title':
          totalSlides +=
            renderTitleSlide(
              pptx,
              slide,
              logoBase64,
            );
          break;

        case 'section_header':
          totalSlides +=
            renderSectionHeader(
              pptx,
              slide,
              logoBase64,
            );
          break;

        case 'bullets':
          totalSlides +=
            renderBullets(
              pptx,
              slide,
            );
          break;

        case 'two_column':
          totalSlides +=
            renderTwoColumn(
              pptx,
              slide,
            );
          break;

        case 'data_table':
          totalSlides +=
            renderDataTable(
              pptx,
              slide,
            );
          break;

        case 'kpi_cards':
          totalSlides +=
            renderKPICards(
              pptx,
              slide,
            );
          break;

        case 'chart':
          totalSlides +=
            renderChart(
              pptx,
              slide,
            );
          break;

        default: {
          const fallback =
            createContentSlide(
              pptx,
              cleanText(
                slide.title,
              ) ||
                'Operational Analysis',
            );

          addEmptyState(
            pptx,
            fallback,
            'This slide layout is not supported by the current reporting engine.',
          );

          addSpeakerNotes(
            fallback,
            slide,
          );

          totalSlides++;
          break;
        }
      }
    }

    /*
     * Append standard enterprise reporting slides.
     */

    totalSlides +=
      renderGovernanceSlide(
        pptx,
      );

    totalSlides +=
      renderClosingSlide(
        pptx,
        logoBase64,
      );

    /*
     * Generate editable PowerPoint file.
     */

    const output =
      await pptx.write({
        outputType: 'blob',
      });

    if (!(output instanceof Blob)) {
      throw new Error(
        'The presentation engine did not return a valid file.',
      );
    }

    const blob = output;

    if (!blob.size) {
      throw new Error(
        'The generated presentation is empty.',
      );
    }

    const filename =
      safeFilename(reportTitle);

    /*
     * Download locally first.
     */

    saveAs(
      blob,
      filename,
    );

    /*
     * Preserve the original backend template
     * identifier for compatibility.
     *
     * Count actual generated slides rather
     * than the original specification length.
     */

    try {
      await uploadReport(
        blob,
        filename,
        {
          name: reportTitle,

          template:
            spec.metadata
              ?.generated_by ||
            'hd_deck',

          format: 'pptx',

          pages: totalSlides,
        },
      );
    } catch (error: unknown) {
      console.error(
        '[VIDWMS PPTX] Presentation generated, but upload failed.',
        error,
      );

      throw new Error(
        'The PowerPoint presentation was downloaded locally, but uploading it to the report server failed.',
      );
    }
  } catch (error: unknown) {
    console.error(
      '[VIDWMS PPTX] Presentation generation failed.',
      error,
    );

    throw error instanceof Error
      ? error
      : new Error(
          'Unable to generate the VIDWMS PowerPoint presentation.',
        );
  }
}
