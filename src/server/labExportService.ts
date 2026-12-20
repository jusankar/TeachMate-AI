import PDFDocument from 'pdfkit';
import { formatCodeSnippet } from '../lib/codeFormat.ts';
import type { Topic } from '../types/teachmate.ts';

export interface StudentLabPdfPayload {
  courseTitle: string;
  subject: string;
  toolsAndLanguages?: string[];
  meetingTitle: string;
  topic: Topic;
  projectName?: string;
}

const PAGE_W = 595.28; // A4 portrait width
const PAGE_H = 841.89; // A4 portrait height
const MARGIN_X = 46;
const TOP_Y = 52;
const BOTTOM_Y = 786;
const CONTENT_W = PAGE_W - MARGIN_X * 2; // ~503.28pt

/**
 * Normalizes characters outside WinAnsiEncoding so built-in PDFKit Helvetica/Courier
 * fonts never emit garbled glyph boxes.
 */
function pdfText(raw: string | undefined | null): string {
  if (!raw) return '';
  return String(raw)
    .replace(/\r\n/g, '\n')
    .replace(/→|➜|➔/g, '->')
    .replace(/←/g, '<-')
    .replace(/↔/g, '<->')
    .replace(/⇒/g, '=>')
    .replace(/[✓✔]/g, '[OK]')
    .replace(/[✗✘]/g, '[X]')
    .replace(/•/g, '-')
    .replace(/\u00a0/g, ' ')
    // Strip surrogate pairs / non-WinAnsi symbols while preserving standard Latin + punctuation
    .replace(/[^\x09\x0A\x20-\x7E\xA1-\xFF\u2013\u2014\u2018\u2019\u201C\u201D\u2022\u2026]/g, '');
}

interface WrappedCodeLine {
  lineNum?: number;
  indentSpaces: number;
  text: string;
}

function wrapFormattedCodeForPdf(formatted: string, maxCols = 74): WrappedCodeLine[] {
  const rawLines = formatted.split('\n');
  const wrapped: WrappedCodeLine[] = [];

  rawLines.forEach((rawLine, idx) => {
    const match = rawLine.match(/^( *)(.*)$/);
    const indentSpaces = match ? Math.min(20, match[1].length) : 0;
    const body = pdfText(match ? match[2] : rawLine);
    const availableCols = Math.max(30, maxCols - indentSpaces);

    if (body.length <= availableCols) {
      wrapped.push({ lineNum: idx + 1, indentSpaces, text: body });
      return;
    }

    let offset = 0;
    let first = true;
    while (offset < body.length) {
      const slice = body.slice(offset, offset + availableCols);
      wrapped.push({
        lineNum: first ? idx + 1 : undefined,
        indentSpaces: first ? indentSpaces : Math.min(22, indentSpaces + 2),
        text: slice,
      });
      offset += availableCols;
      first = false;
    }
  });

  return wrapped;
}

export async function buildStudentLabPdfBuffer(
  payload: StudentLabPdfPayload
): Promise<Buffer> {
  const { courseTitle, subject, toolsAndLanguages, meetingTitle, topic, projectName } = payload;
  const sections = topic.sections;
  const activity = topic.practicalActivity;

  return new Promise<Buffer>((resolve, reject) => {
    const doc = new PDFDocument({
      size: 'A4',
      margin: 0,
      bufferPages: true,
      info: {
        Title: pdfText(`${topic.title} - Student Lab Guide`),
        Author: 'TeachMate AI',
        Subject: pdfText(`${courseTitle} (${subject})`),
      },
    });

    const chunks: Buffer[] = [];
    doc.on('data', (chunk: Buffer) => chunks.push(chunk));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    let cursorY = TOP_Y;

    const drawRunningChrome = () => {
      doc.rect(0, 0, PAGE_W, 5).fill('#4F46E5');
      doc
        .fillColor('#64748B')
        .font('Helvetica')
        .fontSize(8.5)
        .text(
          pdfText(`${courseTitle}  ·  ${topic.title}`),
          MARGIN_X,
          22,
          { width: CONTENT_W - 100, lineBreak: false, ellipsis: true }
        );
      doc
        .fillColor('#94A3B8')
        .font('Helvetica')
        .fontSize(8.5)
        .text('Student Lab Guide', PAGE_W - MARGIN_X - 100, 22, {
          width: 100,
          align: 'right',
        });
      doc
        .moveTo(MARGIN_X, 36)
        .lineTo(PAGE_W - MARGIN_X, 36)
        .lineWidth(0.5)
        .strokeColor('#E2E8F0')
        .stroke();
    };

    const addNewPage = () => {
      doc.addPage({ size: 'A4', margin: 0 });
      drawRunningChrome();
      cursorY = TOP_Y;
    };

    const ensureSpace = (neededHeight: number) => {
      if (cursorY + neededHeight > BOTTOM_Y) {
        addNewPage();
      }
    };

    const drawSectionHeading = (badge: string, title: string) => {
      ensureSpace(44);
      cursorY += 6;
      doc.rect(MARGIN_X, cursorY + 2, 4, 16).fill('#4F46E5');
      doc
        .fillColor('#4F46E5')
        .font('Helvetica-Bold')
        .fontSize(9)
        .text(pdfText(badge.toUpperCase()), MARGIN_X + 12, cursorY + 1);
      doc
        .fillColor('#0F172A')
        .font('Helvetica-Bold')
        .fontSize(14)
        .text(pdfText(title), MARGIN_X + 12, cursorY + 12, { width: CONTENT_W - 12 });
      cursorY += 32;
      doc
        .moveTo(MARGIN_X, cursorY)
        .lineTo(PAGE_W - MARGIN_X, cursorY)
        .lineWidth(0.75)
        .strokeColor('#E2E8F0')
        .stroke();
      cursorY += 10;
    };

    const drawLabeledParagraph = (label: string, text: string, gapAfter = 8) => {
      const safe = pdfText(text).trim();
      if (!safe) return;
      doc.font('Helvetica-Bold').fontSize(10);
      const labelH = doc.heightOfString(pdfText(label), { width: CONTENT_W });
      doc.font('Helvetica').fontSize(10);
      const bodyH = doc.heightOfString(safe, { width: CONTENT_W, lineGap: 2.5 });

      // If reasonably sized, keep label + body together
      if (labelH + bodyH + 10 < 240) {
        ensureSpace(labelH + bodyH + gapAfter + 4);
      } else {
        ensureSpace(48);
      }

      doc
        .fillColor('#334155')
        .font('Helvetica-Bold')
        .fontSize(10)
        .text(pdfText(label), MARGIN_X, cursorY, { width: CONTENT_W });
      cursorY += labelH + 3;

      doc
        .fillColor('#1E293B')
        .font('Helvetica')
        .fontSize(10)
        .text(safe, MARGIN_X, cursorY, { width: CONTENT_W, lineGap: 2.5 });
      cursorY += doc.heightOfString(safe, { width: CONTENT_W, lineGap: 2.5 }) + gapAfter;
    };

    const drawBulletList = (label: string, items: string[] | undefined, gapAfter = 8) => {
      const clean = (items || []).map((item) => pdfText(item).trim()).filter(Boolean);
      if (clean.length === 0) return;

      ensureSpace(34);
      doc
        .fillColor('#334155')
        .font('Helvetica-Bold')
        .fontSize(10)
        .text(pdfText(label), MARGIN_X, cursorY, { width: CONTENT_W });
      cursorY += doc.heightOfString(pdfText(label), { width: CONTENT_W }) + 4;

      for (const item of clean) {
        doc.font('Helvetica').fontSize(9.75);
        const h = doc.heightOfString(item, { width: CONTENT_W - 14, lineGap: 2 });
        ensureSpace(h + 6);
        doc.fillColor('#4F46E5').font('Helvetica-Bold').fontSize(10).text('•', MARGIN_X + 2, cursorY);
        doc
          .fillColor('#1E293B')
          .font('Helvetica')
          .fontSize(9.75)
          .text(item, MARGIN_X + 14, cursorY, { width: CONTENT_W - 14, lineGap: 2 });
        cursorY += h + 4;
      }
      cursorY += gapAfter;
    };

    const drawCalloutBox = (opts: {
      title: string;
      body: string;
      bgColor?: string;
      borderColor?: string;
      titleColor?: string;
      bodyColor?: string;
      monoBody?: boolean;
    }) => {
      const safeTitle = pdfText(opts.title).trim();
      const safeBody = pdfText(opts.body).trim();
      if (!safeBody) return;

      const padX = 12;
      const padY = 10;
      const innerW = CONTENT_W - padX * 2;
      doc.font('Helvetica-Bold').fontSize(9.5);
      const titleH = doc.heightOfString(safeTitle, { width: innerW });
      doc.font(opts.monoBody ? 'Courier' : 'Helvetica').fontSize(opts.monoBody ? 9 : 9.75);
      const bodyH = doc.heightOfString(safeBody, { width: innerW, lineGap: 2 });
      const totalH = padY * 2 + titleH + 4 + bodyH;

      ensureSpace(Math.min(totalH + 8, 260));
      doc
        .roundedRect(MARGIN_X, cursorY, CONTENT_W, totalH, 6)
        .fillAndStroke(opts.bgColor || '#F8FAFC', opts.borderColor || '#CBD5E1');

      doc
        .fillColor(opts.titleColor || '#334155')
        .font('Helvetica-Bold')
        .fontSize(9.5)
        .text(safeTitle, MARGIN_X + padX, cursorY + padY, { width: innerW });

      doc
        .fillColor(opts.bodyColor || '#0F172A')
        .font(opts.monoBody ? 'Courier' : 'Helvetica')
        .fontSize(opts.monoBody ? 9 : 9.75)
        .text(safeBody, MARGIN_X + padX, cursorY + padY + titleH + 4, {
          width: innerW,
          lineGap: 2,
        });

      cursorY += totalH + 8;
    };

    const drawCodeBlock = (title: string, language: string | undefined, rawCode: string) => {
      const formatted = formatCodeSnippet(rawCode, language);
      if (!formatted.trim()) return;

      const lines = wrapFormattedCodeForPdf(formatted, 74);
      const lineH = 13;
      const headerH = 24;
      const padBottom = 10;

      let idx = 0;
      let chunkIndex = 0;

      while (idx < lines.length) {
        const minNeeded = headerH + lineH * Math.min(4, lines.length - idx) + padBottom + 6;
        ensureSpace(minNeeded);

        const availHeight = BOTTOM_Y - cursorY - headerH - padBottom - 4;
        const maxLinesFit = Math.max(1, Math.floor(availHeight / lineH));
        const slice = lines.slice(idx, idx + maxLinesFit);
        const boxH = headerH + slice.length * lineH + padBottom;

        // Dark slate code block container
        doc.roundedRect(MARGIN_X, cursorY, CONTENT_W, boxH, 6).fill('#0F172A');
        doc.roundedRect(MARGIN_X, cursorY, CONTENT_W, headerH, 6).fill('#1E293B');
        // Square off bottom corners of header bar
        doc.rect(MARGIN_X, cursorY + headerH - 6, CONTENT_W, 6).fill('#1E293B');

        const langLabel = (language || 'code').toUpperCase();
        const titleSuffix = chunkIndex > 0 ? `${title} (cont.)` : title;
        doc
          .fillColor('#A5B4FC')
          .font('Helvetica-Bold')
          .fontSize(8.5)
          .text(pdfText(`${langLabel}  ·  ${titleSuffix}`), MARGIN_X + 12, cursorY + 7, {
            width: CONTENT_W - 24,
            lineBreak: false,
            ellipsis: true,
          });

        let lineY = cursorY + headerH + 6;
        for (const item of slice) {
          if (item.lineNum !== undefined) {
            doc
              .fillColor('#64748B')
              .font('Courier')
              .fontSize(8.5)
              .text(String(item.lineNum).padStart(2, ' '), MARGIN_X + 8, lineY, {
                width: 18,
                align: 'right',
                lineBreak: false,
              });
          }

          const codeX = MARGIN_X + 34 + item.indentSpaces * 5.4;
          doc
            .fillColor('#E2E8F0')
            .font('Courier')
            .fontSize(9)
            .text(item.text || ' ', codeX, lineY, {
              width: CONTENT_W - 42 - item.indentSpaces * 5.4,
              lineBreak: false,
            });

          lineY += lineH;
        }

        cursorY += boxH + 10;
        idx += slice.length;
        chunkIndex++;
      }
    };

    // ==================== PAGE 1 COVER HEADER ====================
    doc.rect(0, 0, PAGE_W, 5).fill('#4F46E5');

    const safeTitle = pdfText(topic.title);
    doc.font('Helvetica-Bold').fontSize(20);
    const titleH = doc.heightOfString(safeTitle, { width: CONTENT_W - 36 });
    const toolsText = Array.from(
      new Set([...(toolsAndLanguages || []), ...(activity?.requiredTools || [])])
    )
      .filter(Boolean)
      .join(', ');
    const metaLine = pdfText(
      `Session: ${meetingTitle}  ·  Est. Duration: ${
        activity?.estimatedMinutes || topic.durationMinutes
      } min${activity?.steps?.length ? `  ·  ${activity.steps.length} Practical Steps` : ''}`
    );
    const headerBoxH = 22 + 16 + titleH + 10 + 18 + (toolsText ? 16 : 0) + 18;

    doc.roundedRect(MARGIN_X, 24, CONTENT_W, headerBoxH, 8).fill('#0F172A');
    doc.rect(MARGIN_X, 24, 8, headerBoxH).fill('#4F46E5');

    doc
      .fillColor('#A5B4FC')
      .font('Helvetica-Bold')
      .fontSize(9.5)
      .text(
        pdfText(
          `${courseTitle}  ·  ${subject}${projectName ? `  ·  Project: ${projectName}` : ''}`
        ),
        MARGIN_X + 22,
        40,
        { width: CONTENT_W - 36 }
      );

    doc
      .fillColor('#FFFFFF')
      .font('Helvetica-Bold')
      .fontSize(20)
      .text(safeTitle, MARGIN_X + 22, 57, { width: CONTENT_W - 36 });

    doc
      .fillColor('#CBD5E1')
      .font('Helvetica')
      .fontSize(10)
      .text(metaLine, MARGIN_X + 22, 57 + titleH + 8, { width: CONTENT_W - 36 });

    if (toolsText) {
      doc
        .fillColor('#94A3B8')
        .font('Helvetica')
        .fontSize(9)
        .text(pdfText(`Tools & Stack: ${toolsText}`), MARGIN_X + 22, 57 + titleH + 26, {
          width: CONTENT_W - 36,
        });
    }

    cursorY = 24 + headerBoxH + 18;

    // ==================== PART 1: SIMPLE THEORY EXPLANATION ====================
    drawSectionHeading('Part 1', 'Simple Theory & Core Concepts');

    if (sections) {
      const ti = sections.topicIntroduction;
      const dt = sections.detailedTheory;

      drawLabeledParagraph('What Is This Concept?', ti.whatIsIt);
      drawLabeledParagraph('Why Do We Need It?', `${ti.whyRequired} ${ti.problemSolved}`.trim());
      drawLabeledParagraph('Where Is It Used?', ti.whereUsed);
      drawBulletList('Prerequisites', ti.prerequisites);

      if (dt.analogies?.length) {
        drawCalloutBox({
          title: 'Simple Real-World Analogy',
          body: dt.analogies[0],
          bgColor: '#EEF2FF',
          borderColor: '#C7D2FE',
          titleColor: '#3730A3',
          bodyColor: '#1E1B4B',
        });
      }

      drawLabeledParagraph('Detailed Explanation', dt.explanation);

      if (dt.terminology?.length) {
        ensureSpace(36);
        doc
          .fillColor('#334155')
          .font('Helvetica-Bold')
          .fontSize(10)
          .text('Key Terminology', MARGIN_X, cursorY, { width: CONTENT_W });
        cursorY += 16;

        for (const item of dt.terminology) {
          const lineText = `${pdfText(item.term)}: ${pdfText(item.definition)}`;
          doc.font('Helvetica').fontSize(9.5);
          const h = doc.heightOfString(lineText, { width: CONTENT_W - 16, lineGap: 2 });
          ensureSpace(h + 10);
          doc
            .roundedRect(MARGIN_X, cursorY, CONTENT_W, h + 10, 4)
            .fillAndStroke('#F8FAFC', '#E2E8F0');
          doc
            .fillColor('#0F172A')
            .font('Helvetica-Bold')
            .fontSize(9.5)
            .text(`${pdfText(item.term)}: `, MARGIN_X + 8, cursorY + 5, {
              continued: true,
              width: CONTENT_W - 16,
            })
            .font('Helvetica')
            .fillColor('#334155')
            .text(pdfText(item.definition), { lineGap: 2 });
          cursorY += h + 14;
        }
      }

      drawBulletList('Real-World Scenarios', dt.realWorldScenarios);
      drawBulletList('Key Advantages', dt.advantages);
      drawBulletList('Limitations & Watch-Outs', dt.limitations);
      drawBulletList('Common Misconceptions to Avoid', dt.misconceptions);
    } else if (activity) {
      drawLabeledParagraph('Concept & Practice Objective', activity.objective);
      drawBulletList('Prerequisites', activity.prerequisites);
    }

    // ==================== PART 2: CODE EXAMPLES ====================
    if (sections?.practicalExamples?.length) {
      drawSectionHeading('Part 2', 'Annotated Code Examples');

      sections.practicalExamples.forEach((ex, i) => {
        ensureSpace(70);
        doc
          .fillColor('#0F172A')
          .font('Helvetica-Bold')
          .fontSize(11.5)
          .text(pdfText(`Example ${i + 1}: ${ex.title}`), MARGIN_X, cursorY, {
            width: CONTENT_W,
          });
        cursorY += doc.heightOfString(pdfText(`Example ${i + 1}: ${ex.title}`), {
          width: CONTENT_W,
        }) + 3;

        if (ex.scenario) {
          doc
            .fillColor('#475569')
            .font('Helvetica')
            .fontSize(9.75)
            .text(pdfText(ex.scenario), MARGIN_X, cursorY, { width: CONTENT_W, lineGap: 2 });
          cursorY +=
            doc.heightOfString(pdfText(ex.scenario), { width: CONTENT_W, lineGap: 2 }) + 8;
        }

        if (ex.code) {
          drawCodeBlock(ex.title, ex.language, ex.code);
        }

        if (ex.expectedOutput) {
          drawCalloutBox({
            title: 'Expected Output',
            body: ex.expectedOutput,
            bgColor: '#F1F5F9',
            borderColor: '#CBD5E1',
            titleColor: '#334155',
            bodyColor: '#0F172A',
            monoBody: true,
          });
        }

        drawLabeledParagraph('How This Code Works', ex.stepByStepExplanation);
        drawBulletList('Best Practices', ex.bestPractices);
        drawBulletList('Common Mistakes', ex.commonMistakes, 12);
      });
    }

    // ==================== PART 3: PRACTICAL LAB GUIDE ====================
    if (activity) {
      drawSectionHeading('Part 3', `Practical Lab: ${activity.title}`);

      drawLabeledParagraph('Lab Objective', activity.objective);
      drawBulletList('Prerequisites', activity.prerequisites);
      drawBulletList('Required Tools & Software', activity.requiredTools);
      drawLabeledParagraph('Environment Setup', activity.environmentSetup);
      drawBulletList('Files & Locations', activity.fileNamesAndLocations);

      if (activity.commandsToExecute?.length) {
        drawCodeBlock(
          'Commands Overview',
          'bash',
          activity.commandsToExecute.join('\n')
        );
      }

      if (activity.codeToWriteSummary) {
        drawLabeledParagraph('What You Will Build', activity.codeToWriteSummary);
      }

      // Step-by-Step Lab Walkthrough
      if (activity.steps?.length) {
        drawSectionHeading('Part 4', 'Step-by-Step Lab Instructions');

        for (const step of activity.steps) {
          ensureSpace(85);
          doc
            .roundedRect(MARGIN_X, cursorY, CONTENT_W, 24, 5)
            .fillAndStroke('#EEF2FF', '#C7D2FE');
          doc
            .fillColor('#3730A3')
            .font('Helvetica-Bold')
            .fontSize(10.5)
            .text(
              pdfText(`Step ${step.stepNumber}: ${step.stepTitle}`),
              MARGIN_X + 10,
              cursorY + 6,
              { width: CONTENT_W - 20 }
            );
          cursorY += 32;

          drawLabeledParagraph('Goal', step.goal, 6);
          drawLabeledParagraph('Instructions', step.trainerInstruction, 6);

          if (step.filePath) {
            drawLabeledParagraph('Target File', step.filePath, 6);
          }

          if (step.commandOrCode) {
            drawCodeBlock(
              step.filePath || step.codeLanguage || `Step ${step.stepNumber}`,
              step.codeLanguage || 'bash',
              step.commandOrCode
            );
          }

          if (step.explanationForStudent) {
            drawCalloutBox({
              title: 'Why This Step Matters',
              body: step.explanationForStudent,
              bgColor: '#F8FAFC',
              borderColor: '#CBD5E1',
              titleColor: '#4F46E5',
              bodyColor: '#1E293B',
            });
          }

          if (step.safetyNote) {
            drawCalloutBox({
              title: 'Safety Note',
              body: step.safetyNote,
              bgColor: '#FFFBEB',
              borderColor: '#FDE68A',
              titleColor: '#92400E',
              bodyColor: '#78350F',
            });
          }

          drawLabeledParagraph('Expected Result', step.expectedResult, 6);
          drawLabeledParagraph('How to Verify', step.verificationInstruction, 6);

          if (step.alternativeApproach) {
            drawLabeledParagraph('Alternative Approach', step.alternativeApproach, 10);
          } else {
            cursorY += 4;
          }
        }
      }

      // Troubleshooting & Final Verification
      drawSectionHeading('Part 5', 'Verification & Troubleshooting Guide');
      drawLabeledParagraph('Final Expected Result', activity.finalExpectedResult);
      drawLabeledParagraph('Final Verification Checklist', activity.verificationInstructions);
      drawCalloutBox({
        title: 'Overall Expected Output',
        body: activity.expectedOutput,
        bgColor: '#F1F5F9',
        borderColor: '#CBD5E1',
        titleColor: '#334155',
        bodyColor: '#0F172A',
        monoBody: true,
      });
      drawBulletList('Common Errors to Watch For', activity.commonErrors);
      drawLabeledParagraph('Troubleshooting Tips', activity.troubleshootingGuidance);
    }

    // ==================== PART 6: PRACTICE & REVISION ====================
    if (sections?.summary || sections?.studentInteraction) {
      drawSectionHeading('Summary', 'Key Takeaways & Practice Check');
      drawBulletList('Key Takeaways', sections.summary?.keyTakeaways);
      drawBulletList('Important Concepts', sections.summary?.importantConcepts);

      if (sections.studentInteraction?.knowledgeChecks?.length) {
        ensureSpace(36);
        doc
          .fillColor('#334155')
          .font('Helvetica-Bold')
          .fontSize(10)
          .text('Self-Check Questions', MARGIN_X, cursorY, { width: CONTENT_W });
        cursorY += 16;

        sections.studentInteraction.knowledgeChecks.forEach((kc, idx) => {
          const qText = `Q${idx + 1}. ${pdfText(kc.question)}`;
          const aText = `Answer: ${pdfText(kc.expectedAnswer)}`;
          doc.font('Helvetica-Bold').fontSize(9.5);
          const qh = doc.heightOfString(qText, { width: CONTENT_W });
          doc.font('Helvetica').fontSize(9.25);
          const ah = doc.heightOfString(aText, { width: CONTENT_W });
          ensureSpace(qh + ah + 12);

          doc.fillColor('#0F172A').font('Helvetica-Bold').fontSize(9.5).text(qText, MARGIN_X, cursorY, {
            width: CONTENT_W,
          });
          cursorY += qh + 2;
          doc.fillColor('#475569').font('Helvetica').fontSize(9.25).text(aText, MARGIN_X, cursorY, {
            width: CONTENT_W,
          });
          cursorY += ah + 8;
        });
      }

      drawBulletList('Practice Exercises', sections.studentInteraction?.exercises);
      drawBulletList('Short Assignments / Homework', sections.studentInteraction?.shortAssignments);
    }

    // Stamp page numbers across all buffered pages
    const range = doc.bufferedPageRange();
    const totalPages = range.count;
    for (let i = 0; i < totalPages; i++) {
      doc.switchToPage(range.start + i);
      doc
        .moveTo(MARGIN_X, PAGE_H - 42)
        .lineTo(PAGE_W - MARGIN_X, PAGE_H - 42)
        .lineWidth(0.5)
        .strokeColor('#E2E8F0')
        .stroke();

      doc
        .fillColor('#64748B')
        .font('Helvetica')
        .fontSize(8.5)
        .text(
          pdfText(`TeachMate AI Student Lab Guide  ·  ${topic.title}`),
          MARGIN_X,
          PAGE_H - 32,
          { width: CONTENT_W - 100, lineBreak: false, ellipsis: true }
        );
      doc
        .fillColor('#64748B')
        .font('Helvetica')
        .fontSize(8.5)
        .text(`Page ${i + 1} of ${totalPages}`, PAGE_W - MARGIN_X - 100, PAGE_H - 32, {
          width: 100,
          align: 'right',
        });
    }

    doc.end();
  });
}
