import PptxGenJS from 'pptxgenjs';
import PDFDocument from 'pdfkit';
import { formatCodeSnippet, truncateFormattedCodeLines } from '../lib/codeFormat.ts';
import type { MeetingPresentation, PresentationSlide } from '../types/teachmate.ts';

function cleanHex(hex: string | undefined, fallback: string): string {
  const raw = (hex || '').replace(/[^0-9a-fA-F]/g, '');
  if (raw.length === 6) return raw.toUpperCase();
  return fallback;
}

function truncateText(text: string, maxChars: number): string {
  const t = (text || '').trim();
  if (t.length <= maxChars) return t;
  return `${t.slice(0, maxChars - 1)}…`;
}

function computeDiagramPositions(
  nodes: Array<{ id: string; label: string; subtitle?: string; layer?: number }>,
  boxX: number,
  boxY: number,
  boxW: number,
  boxH: number
) {
  const safeNodes = nodes.slice(0, 8);
  const layersMap = new Map<number, typeof safeNodes>();
  safeNodes.forEach((n, idx) => {
    const l = typeof n.layer === 'number' ? n.layer : Math.floor(idx / 2);
    const list = layersMap.get(l) || [];
    list.push(n);
    layersMap.set(l, list);
  });

  const layerKeys = Array.from(layersMap.keys()).sort((a, b) => a - b);
  const layerCount = Math.max(1, layerKeys.length);
  const rowGap = 0.25;
  const nodeH = Math.min(1.05, (boxH - rowGap * (layerCount - 1)) / layerCount);

  const positions = new Map<string, { x: number; y: number; w: number; h: number; label: string; subtitle?: string }>();

  layerKeys.forEach((layerKey, lIdx) => {
    const row = layersMap.get(layerKey) || [];
    const colGap = 0.3;
    const nodeW = Math.min(3.2, (boxW - colGap * (row.length - 1)) / Math.max(1, row.length));
    const totalRowW = row.length * nodeW + Math.max(0, row.length - 1) * colGap;
    const startX = boxX + (boxW - totalRowW) / 2;
    const y = boxY + lIdx * (nodeH + rowGap);

    row.forEach((node, cIdx) => {
      const x = startX + cIdx * (nodeW + colGap);
      positions.set(node.id, {
        x,
        y,
        w: nodeW,
        h: nodeH,
        label: truncateText(node.label, 38),
        subtitle: node.subtitle ? truncateText(node.subtitle, 44) : undefined,
      });
    });
  });

  return positions;
}

export async function buildPptxBuffer(
  deck: Pick<MeetingPresentation, 'title' | 'subtitle' | 'themeAccent' | 'slides'>,
  courseTitle: string
): Promise<Buffer> {
  const pptx = new PptxGenJS();
  pptx.layout = 'LAYOUT_WIDE'; // 13.333 x 7.5 inches
  pptx.author = 'TeachMate AI';
  pptx.title = deck.title;
  pptx.subject = courseTitle;

  const accent = cleanHex(deck.themeAccent, '4F46E5');
  const darkBg = '0F172A';
  const lightBg = 'F8FAFC';
  const cardBg = 'FFFFFF';
  const cardBorder = 'CBD5E1';
  const textDark = '0F172A';
  const textMuted = '475569';
  const totalSlides = deck.slides.length;

  for (const slideData of deck.slides) {
    const slide = pptx.addSlide();
    const isHero = slideData.layout === 'hero' || slideData.kind === 'title_agenda';

    if (isHero) {
      slide.background = { color: darkBg };
      slide.addShape(pptx.ShapeType.rect, {
        x: 0,
        y: 0,
        w: 0.22,
        h: 7.5,
        fill: { color: accent },
        line: { color: accent, width: 0 },
      });

      slide.addText(truncateText(courseTitle, 70), {
        x: 0.85,
        y: 0.75,
        w: 11.4,
        h: 0.4,
        fontFace: 'Calibri',
        fontSize: 14,
        bold: true,
        color: 'A5B4FC',
      });

      slide.addText(truncateText(slideData.title || deck.title, 95), {
        x: 0.85,
        y: 1.25,
        w: 11.5,
        h: 1.35,
        fontFace: 'Calibri',
        fontSize: 34,
        bold: true,
        color: 'FFFFFF',
        valign: 'top',
      });

      if (slideData.subtitle || deck.subtitle) {
        slide.addText(truncateText(slideData.subtitle || deck.subtitle || '', 150), {
          x: 0.85,
          y: 2.65,
          w: 11.2,
          h: 0.65,
          fontFace: 'Calibri',
          fontSize: 17,
          color: 'CBD5E1',
        });
      }

      if (slideData.bullets && slideData.bullets.length > 0) {
        slide.addShape(pptx.ShapeType.roundRect, {
          x: 0.85,
          y: 3.55,
          w: 11.6,
          h: 3.05,
          fill: { color: '1E293B' },
          line: { color: '334155', width: 1 },
          rectRadius: 0.12,
        });
        slide.addText('Session Agenda & Objectives', {
          x: 1.15,
          y: 3.72,
          w: 11.0,
          h: 0.35,
          fontFace: 'Calibri',
          fontSize: 14,
          bold: true,
          color: 'A5B4FC',
        });
        slide.addText(
          slideData.bullets.slice(0, 6).map((b) => ({
            text: truncateText(b, 115),
            options: { bullet: true, breakLine: true },
          })),
          {
            x: 1.15,
            y: 4.15,
            w: 10.9,
            h: 2.25,
            fontFace: 'Calibri',
            fontSize: 15,
            color: 'F1F5F9',
            paraSpaceAfter: 8,
            valign: 'top',
          }
        );
      }

      slide.addText(`Slide ${slideData.slideNumber} of ${totalSlides}`, {
        x: 10.6,
        y: 6.95,
        w: 2.1,
        h: 0.3,
        fontFace: 'Calibri',
        fontSize: 10,
        color: '94A3B8',
        align: 'right',
      });
      continue;
    }

    // Standard Light Content Slide
    slide.background = { color: lightBg };

    // Top Accent Bar
    slide.addShape(pptx.ShapeType.rect, {
      x: 0,
      y: 0,
      w: 13.333,
      h: 0.1,
      fill: { color: accent },
      line: { color: accent, width: 0 },
    });

    // Header
    slide.addText(truncateText(slideData.title, 85), {
      x: 0.7,
      y: 0.35,
      w: 10.6,
      h: 0.55,
      fontFace: 'Calibri',
      fontSize: 24,
      bold: true,
      color: textDark,
    });

    slide.addText(slideData.kind.replace(/_/g, ' ').toUpperCase(), {
      x: 11.1,
      y: 0.42,
      w: 1.55,
      h: 0.35,
      fontFace: 'Calibri',
      fontSize: 10,
      bold: true,
      color: accent,
      align: 'right',
    });

    if (slideData.subtitle) {
      slide.addText(truncateText(slideData.subtitle, 130), {
        x: 0.7,
        y: 0.92,
        w: 11.9,
        h: 0.35,
        fontFace: 'Calibri',
        fontSize: 13,
        color: textMuted,
      });
    }

    const contentTop = slideData.subtitle ? 1.4 : 1.15;
    const calloutHeight = slideData.callout ? 0.75 : 0;
    const contentHeight = 6.75 - contentTop - calloutHeight;

    // 1. Table Focus
    if ((slideData.layout === 'table_focus' || slideData.table) && slideData.table?.headers?.length) {
      const headers = slideData.table.headers.slice(0, 5);
      const rows = slideData.table.rows.slice(0, 7).map((r) => {
        const rowCells = Array.isArray(r) ? r : Array.isArray(r?.cells) ? r.cells : [];
        return headers.map((_, idx) => truncateText(String(rowCells[idx] || ''), 75));
      });

      const tableRows: PptxGenJS.TableRow[] = [
        headers.map((h) => ({
          text: truncateText(h, 45),
          options: {
            bold: true,
            color: 'FFFFFF',
            fill: { color: accent },
            fontFace: 'Calibri',
            fontSize: 12,
          },
        })),
        ...rows.map((r, rIdx) =>
          r.map((cell) => ({
            text: cell,
            options: {
              color: textDark,
              fill: { color: rIdx % 2 === 0 ? 'FFFFFF' : 'F1F5F9' },
              fontFace: 'Calibri',
              fontSize: 11.5,
            },
          }))
        ),
      ];

      slide.addTable(tableRows, {
        x: 0.7,
        y: contentTop,
        w: 11.9,
        colW: Array(headers.length).fill(11.9 / headers.length),
        border: { type: 'solid', color: cardBorder, pt: 1 },
        margin: [6, 8, 6, 8],
        valign: 'middle',
      });
    }
    // 2. Code Focus
    else if ((slideData.layout === 'code_focus' || slideData.codeBlock) && slideData.codeBlock?.code) {
      const hasBullets = slideData.bullets && slideData.bullets.length > 0;
      const codeW = hasBullets ? 7.4 : 11.9;

      slide.addShape(pptx.ShapeType.roundRect, {
        x: 0.7,
        y: contentTop,
        w: codeW,
        h: contentHeight,
        fill: { color: '0F172A' },
        line: { color: '334155', width: 1 },
        rectRadius: 0.1,
      });
      slide.addText(
        `${(slideData.codeBlock.language || 'code').toUpperCase()}${slideData.codeBlock.caption ? ` — ${truncateText(slideData.codeBlock.caption, 55)}` : ''}`,
        {
          x: 0.9,
          y: contentTop + 0.12,
          w: codeW - 0.4,
          h: 0.3,
          fontFace: 'Calibri',
          fontSize: 10.5,
          bold: true,
          color: '94A3B8',
        }
      );
      const formattedCode = truncateFormattedCodeLines(
        formatCodeSnippet(slideData.codeBlock.code, slideData.codeBlock.language),
        18,
        1150
      );
      const pptxCodeRuns = formattedCode.split('\n').map((line) => {
        const leadingMatch = line.match(/^( +)(.*)$/);
        const preservedLine = leadingMatch
          ? `${'\u00A0'.repeat(leadingMatch[1].length)}${leadingMatch[2]}`
          : line || ' ';
        return {
          text: preservedLine,
          options: { breakLine: true },
        };
      });
      slide.addText(pptxCodeRuns, {
        x: 0.9,
        y: contentTop + 0.48,
        w: codeW - 0.4,
        h: contentHeight - 0.65,
        fontFace: 'Consolas',
        fontSize: 10.5,
        color: 'E2E8F0',
        valign: 'top',
      });

      if (hasBullets) {
        slide.addShape(pptx.ShapeType.roundRect, {
          x: 8.35,
          y: contentTop,
          w: 4.25,
          h: contentHeight,
          fill: { color: cardBg },
          line: { color: cardBorder, width: 1 },
          rectRadius: 0.1,
        });
        slide.addText('Key Code Takeaways', {
          x: 8.55,
          y: contentTop + 0.16,
          w: 3.85,
          h: 0.35,
          fontFace: 'Calibri',
          fontSize: 13,
          bold: true,
          color: accent,
        });
        slide.addText(
          slideData.bullets.slice(0, 6).map((b) => ({
            text: truncateText(b, 90),
            options: { bullet: true, breakLine: true },
          })),
          {
            x: 8.55,
            y: contentTop + 0.58,
            w: 3.85,
            h: contentHeight - 0.75,
            fontFace: 'Calibri',
            fontSize: 13,
            color: textDark,
            paraSpaceAfter: 8,
            valign: 'top',
          }
        );
      }
    }
    // 3. Diagram Focus
    else if ((slideData.layout === 'diagram_focus' || slideData.diagram) && slideData.diagram?.nodes?.length) {
      const hasBullets = slideData.bullets && slideData.bullets.length > 0;
      const diagW = hasBullets ? 8.1 : 11.9;
      const diagH = contentHeight - 0.35;

      slide.addShape(pptx.ShapeType.roundRect, {
        x: 0.7,
        y: contentTop,
        w: diagW,
        h: diagH,
        fill: { color: cardBg },
        line: { color: cardBorder, width: 1 },
        rectRadius: 0.1,
      });

      const positions = computeDiagramPositions(
        slideData.diagram.nodes,
        0.95,
        contentTop + 0.25,
        diagW - 0.5,
        diagH - 0.5
      );

      for (const edge of slideData.diagram.edges.slice(0, 10)) {
        const fromPos = positions.get(edge.from);
        const toPos = positions.get(edge.to);
        if (!fromPos || !toPos) continue;
        const x1 = fromPos.x + fromPos.w / 2;
        const y1 = fromPos.y + fromPos.h;
        const x2 = toPos.x + toPos.w / 2;
        const y2 = toPos.y;
        slide.addShape(pptx.ShapeType.line, {
          x: Math.min(x1, x2),
          y: Math.min(y1, y2),
          w: Math.max(0.02, Math.abs(x2 - x1)),
          h: Math.max(0.02, Math.abs(y2 - y1)),
          line: {
            color: accent,
            width: 1.5,
            endArrowType: 'triangle',
          },
          flipH: x2 < x1,
          flipV: y2 < y1,
        });
      }

      for (const pos of positions.values()) {
        slide.addShape(pptx.ShapeType.roundRect, {
          x: pos.x,
          y: pos.y,
          w: pos.w,
          h: pos.h,
          fill: { color: 'EEF2FF' },
          line: { color: accent, width: 1.25 },
          rectRadius: 0.08,
        });
        slide.addText(
          pos.subtitle ? `${pos.label}\n${pos.subtitle}` : pos.label,
          {
            x: pos.x + 0.08,
            y: pos.y + 0.06,
            w: pos.w - 0.16,
            h: pos.h - 0.12,
            fontFace: 'Calibri',
            fontSize: 11,
            bold: true,
            color: textDark,
            align: 'center',
            valign: 'middle',
          }
        );
      }

      slide.addText(truncateText(slideData.diagram.caption, 110), {
        x: 0.7,
        y: contentTop + diagH + 0.06,
        w: diagW,
        h: 0.28,
        fontFace: 'Calibri',
        fontSize: 10.5,
        italic: true,
        color: textMuted,
      });

      if (hasBullets) {
        slide.addShape(pptx.ShapeType.roundRect, {
          x: 9.05,
          y: contentTop,
          w: 3.55,
          h: diagH,
          fill: { color: cardBg },
          line: { color: cardBorder, width: 1 },
          rectRadius: 0.1,
        });
        slide.addText(
          slideData.bullets.slice(0, 6).map((b) => ({
            text: truncateText(b, 85),
            options: { bullet: true, breakLine: true },
          })),
          {
            x: 9.25,
            y: contentTop + 0.22,
            w: 3.15,
            h: diagH - 0.4,
            fontFace: 'Calibri',
            fontSize: 12.5,
            color: textDark,
            paraSpaceAfter: 8,
            valign: 'top',
          }
        );
      }
    }
    // 4. Two-Column Layout
    else if (
      slideData.layout === 'two_column' &&
      ((slideData.leftColumnBullets && slideData.leftColumnBullets.length > 0) ||
        (slideData.rightColumnBullets && slideData.rightColumnBullets.length > 0))
    ) {
      const colW = 5.75;
      // Left Card
      slide.addShape(pptx.ShapeType.roundRect, {
        x: 0.7,
        y: contentTop,
        w: colW,
        h: contentHeight,
        fill: { color: cardBg },
        line: { color: cardBorder, width: 1 },
        rectRadius: 0.1,
      });
      slide.addText(truncateText(slideData.leftColumnTitle || 'Core Concepts', 50), {
        x: 0.95,
        y: contentTop + 0.2,
        w: colW - 0.5,
        h: 0.4,
        fontFace: 'Calibri',
        fontSize: 15,
        bold: true,
        color: accent,
      });
      slide.addText(
        (slideData.leftColumnBullets || slideData.bullets).slice(0, 6).map((b) => ({
          text: truncateText(b, 100),
          options: { bullet: true, breakLine: true },
        })),
        {
          x: 0.95,
          y: contentTop + 0.68,
          w: colW - 0.5,
          h: contentHeight - 0.85,
          fontFace: 'Calibri',
          fontSize: 14,
          color: textDark,
          paraSpaceAfter: 10,
          valign: 'top',
        }
      );

      // Right Card
      slide.addShape(pptx.ShapeType.roundRect, {
        x: 6.85,
        y: contentTop,
        w: colW,
        h: contentHeight,
        fill: { color: cardBg },
        line: { color: cardBorder, width: 1 },
        rectRadius: 0.1,
      });
      slide.addText(truncateText(slideData.rightColumnTitle || 'Application & Practice', 50), {
        x: 7.1,
        y: contentTop + 0.2,
        w: colW - 0.5,
        h: 0.4,
        fontFace: 'Calibri',
        fontSize: 15,
        bold: true,
        color: accent,
      });
      slide.addText(
        (slideData.rightColumnBullets || []).slice(0, 6).map((b) => ({
          text: truncateText(b, 100),
          options: { bullet: true, breakLine: true },
        })),
        {
          x: 7.1,
          y: contentTop + 0.68,
          w: colW - 0.5,
          h: contentHeight - 0.85,
          fontFace: 'Calibri',
          fontSize: 14,
          color: textDark,
          paraSpaceAfter: 10,
          valign: 'top',
        }
      );
    }
    // 5. Quiz Cards or Standard Bullets
    else {
      slide.addShape(pptx.ShapeType.roundRect, {
        x: 0.7,
        y: contentTop,
        w: 11.9,
        h: contentHeight,
        fill: { color: cardBg },
        line: { color: cardBorder, width: 1 },
        rectRadius: 0.1,
      });
      slide.addText(
        (slideData.bullets || []).slice(0, 7).map((b, i) => ({
          text:
            slideData.layout === 'quiz_cards'
              ? `Q${i + 1}. ${truncateText(b, 125)}`
              : truncateText(b, 125),
          options: {
            bullet: slideData.layout !== 'quiz_cards',
            breakLine: true,
          },
        })),
        {
          x: 1.0,
          y: contentTop + 0.28,
          w: 11.3,
          h: contentHeight - 0.5,
          fontFace: 'Calibri',
          fontSize: 16,
          color: textDark,
          paraSpaceAfter: 12,
          valign: 'top',
        }
      );
    }

    // Bottom Callout Banner
    if (slideData.callout) {
      slide.addShape(pptx.ShapeType.roundRect, {
        x: 0.7,
        y: 6.22,
        w: 11.9,
        h: 0.58,
        fill: { color: 'EEF2FF' },
        line: { color: 'C7D2FE', width: 1 },
        rectRadius: 0.08,
      });
      slide.addText(truncateText(slideData.callout, 145), {
        x: 0.9,
        y: 6.28,
        w: 11.5,
        h: 0.45,
        fontFace: 'Calibri',
        fontSize: 12.5,
        bold: true,
        color: '3730A3',
        valign: 'middle',
      });
    }

    // Footer
    slide.addText(`${truncateText(courseTitle, 55)} · ${truncateText(deck.title, 45)}`, {
      x: 0.7,
      y: 6.98,
      w: 8.8,
      h: 0.28,
      fontFace: 'Calibri',
      fontSize: 10,
      color: '64748B',
    });
    slide.addText(`Slide ${slideData.slideNumber} of ${totalSlides}`, {
      x: 10.6,
      y: 6.98,
      w: 2.0,
      h: 0.28,
      fontFace: 'Calibri',
      fontSize: 10,
      color: '64748B',
      align: 'right',
    });
  }

  const out = await pptx.write({ outputType: 'nodebuffer' });
  return Buffer.isBuffer(out) ? out : Buffer.from(out as ArrayBuffer);
}

export async function buildPdfBuffer(
  deck: Pick<MeetingPresentation, 'title' | 'subtitle' | 'themeAccent' | 'slides'>,
  courseTitle: string
): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const W = 960;
    const H = 540;
    const doc = new PDFDocument({
      size: [W, H],
      margin: 0,
      info: {
        Title: deck.title,
        Author: 'TeachMate AI',
        Subject: courseTitle,
      },
    });

    const chunks: Buffer[] = [];
    doc.on('data', (c: Buffer) => chunks.push(c));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    const accentHex = `#${cleanHex(deck.themeAccent, '4F46E5')}`;
    const totalSlides = deck.slides.length;

    deck.slides.forEach((slideData: PresentationSlide, idx: number) => {
      if (idx > 0) doc.addPage({ size: [W, H], margin: 0 });
      const isHero = slideData.layout === 'hero' || slideData.kind === 'title_agenda';

      if (isHero) {
        doc.rect(0, 0, W, H).fill('#0F172A');
        doc.rect(0, 0, 16, H).fill(accentHex);

        doc
          .fillColor('#A5B4FC')
          .font('Helvetica-Bold')
          .fontSize(12)
          .text(truncateText(courseTitle, 75), 54, 52, { width: 840 });

        doc
          .fillColor('#FFFFFF')
          .font('Helvetica-Bold')
          .fontSize(28)
          .text(truncateText(slideData.title || deck.title, 95), 54, 84, { width: 840 });

        if (slideData.subtitle || deck.subtitle) {
          doc
            .fillColor('#CBD5E1')
            .font('Helvetica')
            .fontSize(14)
            .text(truncateText(slideData.subtitle || deck.subtitle || '', 150), 54, 178, {
              width: 820,
            });
        }

        if (slideData.bullets?.length) {
          doc.roundedRect(54, 240, 846, 230, 8).fill('#1E293B');
          doc
            .fillColor('#A5B4FC')
            .font('Helvetica-Bold')
            .fontSize(12)
            .text('Session Agenda & Objectives', 74, 256);

          let by = 282;
          doc.fillColor('#F1F5F9').font('Helvetica').fontSize(13);
          for (const b of slideData.bullets.slice(0, 6)) {
            doc.text(`•  ${truncateText(b, 110)}`, 74, by, { width: 800 });
            by += 28;
          }
        }

        doc
          .fillColor('#94A3B8')
          .font('Helvetica')
          .fontSize(10)
          .text(`Slide ${slideData.slideNumber} of ${totalSlides}`, 760, 502, {
            width: 145,
            align: 'right',
          });
        return;
      }

      // Standard Content Slide
      doc.rect(0, 0, W, H).fill('#F8FAFC');
      doc.rect(0, 0, W, 7).fill(accentHex);

      doc
        .fillColor('#0F172A')
        .font('Helvetica-Bold')
        .fontSize(20)
        .text(truncateText(slideData.title, 85), 48, 28, { width: 740 });

      doc
        .fillColor(accentHex)
        .font('Helvetica-Bold')
        .fontSize(9)
        .text(slideData.kind.replace(/_/g, ' ').toUpperCase(), 795, 34, {
          width: 117,
          align: 'right',
        });

      if (slideData.subtitle) {
        doc
          .fillColor('#475569')
          .font('Helvetica')
          .fontSize(11.5)
          .text(truncateText(slideData.subtitle, 130), 48, 66, { width: 860 });
      }

      const topY = slideData.subtitle ? 100 : 82;
      const bodyH = slideData.callout ? 330 : 386;

      if ((slideData.layout === 'table_focus' || slideData.table) && slideData.table?.headers?.length) {
        const headers = slideData.table.headers.slice(0, 5);
        const colW = 864 / headers.length;
        doc.rect(48, topY, 864, 30).fill(accentHex);
        doc.fillColor('#FFFFFF').font('Helvetica-Bold').fontSize(10.5);
        headers.forEach((h, i) => {
          doc.text(truncateText(h, 38), 56 + i * colW, topY + 9, { width: colW - 14 });
        });

        let ry = topY + 30;
        for (const [rIdx, r] of slideData.table.rows.slice(0, 7).entries()) {
          const rowCells = Array.isArray(r) ? r : Array.isArray(r?.cells) ? r.cells : [];
          doc.rect(48, ry, 864, 42).fill(rIdx % 2 === 0 ? '#FFFFFF' : '#F1F5F9');
          doc.fillColor('#0F172A').font('Helvetica').fontSize(10);
          headers.forEach((_, i) => {
            doc.text(truncateText(String(rowCells[i] || ''), 68), 56 + i * colW, ry + 8, { width: colW - 14 });
          });
          ry += 42;
        }
      } else if ((slideData.layout === 'code_focus' || slideData.codeBlock) && slideData.codeBlock?.code) {
        const hasBullets = slideData.bullets && slideData.bullets.length > 0;
        const codeW = hasBullets ? 535 : 864;
        doc.roundedRect(48, topY, codeW, bodyH, 8).fill('#0F172A');
        doc
          .fillColor('#94A3B8')
          .font('Helvetica-Bold')
          .fontSize(9.5)
          .text(
            `${(slideData.codeBlock.language || 'code').toUpperCase()}${slideData.codeBlock.caption ? ` — ${truncateText(slideData.codeBlock.caption, 50)}` : ''}`,
            64,
            topY + 12,
            { width: codeW - 32 }
          );
        const formattedPdfCode = truncateFormattedCodeLines(
          formatCodeSnippet(slideData.codeBlock.code, slideData.codeBlock.language),
          20,
          1100
        );
        doc.fillColor('#E2E8F0').font('Courier').fontSize(9.5);
        let codeY = topY + 36;
        const maxCodeY = topY + bodyH - 18;
        for (const rawLine of formattedPdfCode.split('\n')) {
          if (codeY > maxCodeY) break;
          const match = rawLine.match(/^( *)(.*)$/);
          const indentSpaces = match ? Math.min(24, match[1].length) : 0;
          const textBody = match ? match[2] : rawLine;
          const indentPx = indentSpaces * 5.7;
          doc.text(textBody || ' ', 64 + indentPx, codeY, {
            width: Math.max(120, codeW - 32 - indentPx),
            lineBreak: false,
          });
          codeY += 13.5;
        }

        if (hasBullets) {
          doc.roundedRect(602, topY, 310, bodyH, 8).fillAndStroke('#FFFFFF', '#CBD5E1');
          doc
            .fillColor(accentHex)
            .font('Helvetica-Bold')
            .fontSize(11)
            .text('Key Code Takeaways', 618, topY + 16);
          let by = topY + 42;
          doc.fillColor('#0F172A').font('Helvetica').fontSize(11);
          for (const b of slideData.bullets.slice(0, 6)) {
            doc.text(`•  ${truncateText(b, 85)}`, 618, by, { width: 278 });
            by += 44;
          }
        }
      } else if ((slideData.layout === 'diagram_focus' || slideData.diagram) && slideData.diagram?.nodes?.length) {
        const hasBullets = slideData.bullets && slideData.bullets.length > 0;
        const diagW = hasBullets ? 580 : 864;
        const diagH = bodyH - 22;
        doc.roundedRect(48, topY, diagW, diagH, 8).fillAndStroke('#FFFFFF', '#CBD5E1');

        const safeNodes = slideData.diagram.nodes.slice(0, 8);
        const layersMap = new Map<number, typeof safeNodes>();
        safeNodes.forEach((n, i) => {
          const l = typeof n.layer === 'number' ? n.layer : Math.floor(i / 2);
          const arr = layersMap.get(l) || [];
          arr.push(n);
          layersMap.set(l, arr);
        });
        const keys = Array.from(layersMap.keys()).sort((a, b) => a - b);
        const nodeH = Math.min(64, (diagH - 36 - (keys.length - 1) * 16) / Math.max(1, keys.length));
        const posMap = new Map<string, { x: number; y: number; w: number; h: number }>();

        keys.forEach((k, li) => {
          const row = layersMap.get(k) || [];
          const nodeW = Math.min(200, (diagW - 40 - (row.length - 1) * 16) / Math.max(1, row.length));
          const totalW = row.length * nodeW + Math.max(0, row.length - 1) * 16;
          const sx = 48 + (diagW - totalW) / 2;
          const ny = topY + 18 + li * (nodeH + 16);
          row.forEach((n, ci) => {
            const nx = sx + ci * (nodeW + 16);
            posMap.set(n.id, { x: nx, y: ny, w: nodeW, h: nodeH });
          });
        });

        // Draw edges
        doc.strokeColor(accentHex).lineWidth(1.2);
        for (const e of slideData.diagram.edges.slice(0, 10)) {
          const f = posMap.get(e.from);
          const t = posMap.get(e.to);
          if (!f || !t) continue;
          doc.moveTo(f.x + f.w / 2, f.y + f.h).lineTo(t.x + t.w / 2, t.y).stroke();
        }

        // Draw nodes
        for (const n of safeNodes) {
          const p = posMap.get(n.id);
          if (!p) continue;
          doc.roundedRect(p.x, p.y, p.w, p.h, 6).fillAndStroke('#EEF2FF', accentHex);
          doc
            .fillColor('#0F172A')
            .font('Helvetica-Bold')
            .fontSize(9.5)
            .text(truncateText(n.label, 34), p.x + 6, p.y + 8, {
              width: p.w - 12,
              align: 'center',
            });
        }

        doc
          .fillColor('#475569')
          .font('Helvetica-Oblique')
          .fontSize(9.5)
          .text(truncateText(slideData.diagram.caption, 105), 48, topY + diagH + 6, { width: diagW });

        if (hasBullets) {
          doc.roundedRect(646, topY, 266, diagH, 8).fillAndStroke('#FFFFFF', '#CBD5E1');
          let by = topY + 18;
          doc.fillColor('#0F172A').font('Helvetica').fontSize(11);
          for (const b of slideData.bullets.slice(0, 6)) {
            doc.text(`•  ${truncateText(b, 80)}`, 662, by, { width: 234 });
            by += 44;
          }
        }
      } else if (
        slideData.layout === 'two_column' &&
        (slideData.leftColumnBullets?.length || slideData.rightColumnBullets?.length)
      ) {
        doc.roundedRect(48, topY, 420, bodyH, 8).fillAndStroke('#FFFFFF', '#CBD5E1');
        doc
          .fillColor(accentHex)
          .font('Helvetica-Bold')
          .fontSize(12.5)
          .text(truncateText(slideData.leftColumnTitle || 'Core Concepts', 48), 66, topY + 18);
        let ly = topY + 48;
        doc.fillColor('#0F172A').font('Helvetica').fontSize(11.5);
        for (const b of (slideData.leftColumnBullets || slideData.bullets).slice(0, 6)) {
          doc.text(`•  ${truncateText(b, 95)}`, 66, ly, { width: 384 });
          ly += 44;
        }

        doc.roundedRect(492, topY, 420, bodyH, 8).fillAndStroke('#FFFFFF', '#CBD5E1');
        doc
          .fillColor(accentHex)
          .font('Helvetica-Bold')
          .fontSize(12.5)
          .text(truncateText(slideData.rightColumnTitle || 'Application & Practice', 48), 510, topY + 18);
        let ry = topY + 48;
        doc.fillColor('#0F172A').font('Helvetica').fontSize(11.5);
        for (const b of (slideData.rightColumnBullets || []).slice(0, 6)) {
          doc.text(`•  ${truncateText(b, 95)}`, 510, ry, { width: 384 });
          ry += 44;
        }
      } else {
        doc.roundedRect(48, topY, 864, bodyH, 8).fillAndStroke('#FFFFFF', '#CBD5E1');
        let by = topY + 24;
        doc.fillColor('#0F172A').font('Helvetica').fontSize(13);
        for (const [bIdx, b] of (slideData.bullets || []).slice(0, 7).entries()) {
          const line =
            slideData.layout === 'quiz_cards'
              ? `Q${bIdx + 1}.  ${truncateText(b, 120)}`
              : `•  ${truncateText(b, 120)}`;
          doc.text(line, 72, by, { width: 816 });
          by += 44;
        }
      }

      if (slideData.callout) {
        doc.roundedRect(48, 444, 864, 42, 6).fillAndStroke('#EEF2FF', '#C7D2FE');
        doc
          .fillColor('#3730A3')
          .font('Helvetica-Bold')
          .fontSize(11)
          .text(truncateText(slideData.callout, 140), 64, 458, { width: 832 });
      }

      doc
        .fillColor('#64748B')
        .font('Helvetica')
        .fontSize(9.5)
        .text(`${truncateText(courseTitle, 55)} · ${truncateText(deck.title, 45)}`, 48, 504, {
          width: 650,
        });
      doc
        .fillColor('#64748B')
        .font('Helvetica')
        .fontSize(9.5)
        .text(`Slide ${slideData.slideNumber} of ${totalSlides}`, 760, 504, {
          width: 152,
          align: 'right',
        });
    });

    doc.end();
  });
}
