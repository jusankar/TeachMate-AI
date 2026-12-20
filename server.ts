import 'dotenv/config';
import express from 'express';
import http from 'http';
import path from 'path';
import { fileURLToPath } from 'url';
import { WebSocketServer, WebSocket } from 'ws';
import { LiveServerMessage, Modality } from '@google/genai';
import { createServer as createViteServer } from 'vite';
import {
  liveAi,
  FREE_TEXT_MODELS,
  runWithAiPreferences,
  normalizeAiModelPreference,
  generateCurriculum,
  generateTopicContent,
  generatePracticalActivityOnly,
  troubleshootError,
  recalculateMeetingTimeline,
  runCopilotQuery,
  analyzeLiveTranscriptSnippet,
  generateAssessment,
  generateMeetingSummary,
  generateMeetingPresentation,
} from './src/server/geminiService.ts';
import {
  buildPptxBuffer,
  buildPdfBuffer,
} from './src/server/presentationExportService.ts';
import { buildStudentLabPdfBuffer } from './src/server/labExportService.ts';
import { extractDocumentTextFromBase64 } from './src/server/documentExtractService.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '15mb' }));

  // Health & Config Check
  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      aiConfigured: Boolean(process.env.GEMINI_API_KEY),
      availableFreeModels: [...FREE_TEXT_MODELS],
    });
  });

  // Document Text Extraction (.pdf, .txt, .md, .csv, .json)
  app.post('/api/documents/extract-text', async (req, res) => {
    try {
      const { fileName, mimeType, base64Data, maxChars } = req.body as {
        fileName?: string;
        mimeType?: string;
        base64Data?: string;
        maxChars?: number;
      };
      const result = await extractDocumentTextFromBase64({
        fileName: String(fileName || ''),
        mimeType: mimeType ? String(mimeType) : undefined,
        base64Data: String(base64Data || ''),
        maxChars,
      });
      res.json(result);
    } catch (error) {
      const err = error as Error & { status?: number };
      res.status(err.status || 400).json({
        error: err.message || 'Failed to extract document text.',
      });
    }
  });

  // Apply trainer's preferred free model & auto-fallback settings to all /api/ai/* routes
  app.use('/api/ai', (req, _res, next) => {
    const preferredModel = normalizeAiModelPreference(req.header('x-ai-model'));
    const autoFallbackHeader = req.header('x-ai-auto-fallback');
    const autoFallback = autoFallbackHeader !== 'false';
    runWithAiPreferences({ preferredModel, autoFallback }, next);
  });

  // 1. Generate Curriculum
  app.post('/api/ai/generate-curriculum', async (req, res) => {
    try {
      const result = await generateCurriculum(req.body);
      res.json(result);
    } catch (error) {
      const err = error as Error & { status?: number };
      console.error('Curriculum generation error:', err);
      res.status(err.status || 500).json({ error: err.message || 'Failed to generate curriculum.' });
    }
  });

  // 2. Generate Topic Content (Sections A-H + Optional Practical Lab)
  app.post('/api/ai/generate-topic-content', async (req, res) => {
    try {
      const result = await generateTopicContent(req.body);
      res.json(result);
    } catch (error) {
      const err = error as Error & { status?: number };
      console.error('Topic content generation error:', err);
      res.status(err.status || 500).json({ error: err.message || 'Failed to generate topic content.' });
    }
  });

  // 3. Generate Dedicated Practical Lab Activity
  app.post('/api/ai/generate-practical-activity', async (req, res) => {
    try {
      const result = await generatePracticalActivityOnly(req.body);
      res.json(result);
    } catch (error) {
      const err = error as Error & { status?: number };
      console.error('Practical activity generation error:', err);
      res.status(err.status || 500).json({ error: err.message || 'Failed to generate practical activity.' });
    }
  });

  // 4. Intelligent Troubleshooting & Error Recovery
  app.post('/api/ai/troubleshoot', async (req, res) => {
    try {
      const result = await troubleshootError(req.body);
      res.json(result);
    } catch (error) {
      const err = error as Error & { status?: number };
      console.error('Troubleshooting error:', err);
      res.status(err.status || 500).json({ error: err.message || 'Failed to analyze error.' });
    }
  });

  // 5. Dynamic Time Management Recalculation
  app.post('/api/ai/recalculate-timeline', async (req, res) => {
    try {
      const result = await recalculateMeetingTimeline(req.body);
      res.json(result);
    } catch (error) {
      const err = error as Error & { status?: number };
      console.error('Timeline recalculation error:', err);
      res.status(err.status || 500).json({ error: err.message || 'Failed to recalculate timeline.' });
    }
  });

  // 6. Live AI Copilot (Ask AI, Student Questions, Coding Assistant, Technical Reference)
  app.post('/api/ai/copilot', async (req, res) => {
    try {
      const result = await runCopilotQuery(req.body);
      res.json(result);
    } catch (error) {
      const err = error as Error & { status?: number };
      console.error('Copilot query error:', err);
      res.status(err.status || 500).json({ error: err.message || 'Failed to answer copilot request.' });
    }
  });

  // 7. Live Transcript Analysis
  app.post('/api/ai/analyze-transcript', async (req, res) => {
    try {
      const result = await analyzeLiveTranscriptSnippet(req.body);
      res.json(result);
    } catch (error) {
      const err = error as Error & { status?: number };
      console.error('Transcript analysis error:', err);
      res.status(err.status || 500).json({ error: err.message || 'Failed to analyze transcript.' });
    }
  });

  // 8. Generate Configurable Assessment
  app.post('/api/ai/generate-assessment', async (req, res) => {
    try {
      const result = await generateAssessment(req.body);
      res.json(result);
    } catch (error) {
      const err = error as Error & { status?: number };
      console.error('Assessment generation error:', err);
      res.status(err.status || 500).json({ error: err.message || 'Failed to generate assessment.' });
    }
  });

  // 9. Generate End-of-Meeting Session Summary
  app.post('/api/ai/generate-summary', async (req, res) => {
    try {
      const result = await generateMeetingSummary(req.body);
      res.json(result);
    } catch (error) {
      const err = error as Error & { status?: number };
      console.error('Summary generation error:', err);
      res.status(err.status || 500).json({ error: err.message || 'Failed to generate meeting summary.' });
    }
  });

  // 10. Generate Student-Facing Meeting Presentation (Full or Selective Slides)
  app.post('/api/ai/generate-presentation', async (req, res) => {
    try {
      const result = await generateMeetingPresentation(req.body);
      res.json(result);
    } catch (error) {
      const err = error as Error & { status?: number };
      console.error('Presentation generation error:', err);
      res.status(err.status || 500).json({ error: err.message || 'Failed to generate presentation.' });
    }
  });

  // 11. Export Editable .pptx Binary
  app.post('/api/export/pptx', async (req, res) => {
    try {
      const { deck, courseTitle } = req.body as {
        deck?: { title?: string; subtitle?: string; themeAccent?: string; slides?: unknown[] };
        courseTitle?: string;
      };
      if (!deck || !Array.isArray(deck.slides) || deck.slides.length === 0) {
        res.status(400).json({ error: 'Valid presentation slides are required for PPTX export.' });
        return;
      }
      const buffer = await buildPptxBuffer(
        {
          title: String(deck.title || 'Meeting Presentation'),
          subtitle: deck.subtitle ? String(deck.subtitle) : undefined,
          themeAccent: deck.themeAccent ? String(deck.themeAccent) : undefined,
          slides: deck.slides.slice(0, 60) as import('./src/types/teachmate.ts').PresentationSlide[],
        },
        String(courseTitle || 'TeachMate AI Course')
      );
      const safeName = String(deck.title || 'meeting-slides')
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '')
        .slice(0, 60) || 'meeting-slides';

      res.setHeader(
        'Content-Type',
        'application/vnd.openxmlformats-officedocument.presentationml.presentation'
      );
      res.setHeader('Content-Disposition', `attachment; filename="${safeName}.pptx"`);
      res.send(buffer);
    } catch (error) {
      const err = error as Error;
      console.error('PPTX export error:', err);
      res.status(500).json({ error: err.message || 'Failed to export PPTX file.' });
    }
  });

  // 12. Export .pdf Binary
  app.post('/api/export/pdf', async (req, res) => {
    try {
      const { deck, courseTitle } = req.body as {
        deck?: { title?: string; subtitle?: string; themeAccent?: string; slides?: unknown[] };
        courseTitle?: string;
      };
      if (!deck || !Array.isArray(deck.slides) || deck.slides.length === 0) {
        res.status(400).json({ error: 'Valid presentation slides are required for PDF export.' });
        return;
      }
      const buffer = await buildPdfBuffer(
        {
          title: String(deck.title || 'Meeting Presentation'),
          subtitle: deck.subtitle ? String(deck.subtitle) : undefined,
          themeAccent: deck.themeAccent ? String(deck.themeAccent) : undefined,
          slides: deck.slides.slice(0, 60) as import('./src/types/teachmate.ts').PresentationSlide[],
        },
        String(courseTitle || 'TeachMate AI Course')
      );
      const safeName = String(deck.title || 'meeting-slides')
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '')
        .slice(0, 60) || 'meeting-slides';

      res.setHeader('Content-Type', 'application/pdf');
      res.setHeader('Content-Disposition', `attachment; filename="${safeName}.pdf"`);
      res.send(buffer);
    } catch (error) {
      const err = error as Error;
      console.error('PDF export error:', err);
      res.status(500).json({ error: err.message || 'Failed to export PDF file.' });
    }
  });

  // 13. Export Student Lab Guide .pdf Binary (Simple Theory + Lab Steps + Code Snippets)
  app.post('/api/export/lab-pdf', async (req, res) => {
    try {
      const { courseTitle, subject, toolsAndLanguages, meetingTitle, topic, projectName } =
        req.body as {
          courseTitle?: string;
          subject?: string;
          toolsAndLanguages?: string[];
          meetingTitle?: string;
          topic?: import('./src/types/teachmate.ts').Topic;
          projectName?: string;
        };

      if (!topic || (!topic.practicalActivity && !topic.sections)) {
        res
          .status(400)
          .json({ error: 'Topic must have practical lab steps or teaching sections to export.' });
        return;
      }

      const buffer = await buildStudentLabPdfBuffer({
        courseTitle: String(courseTitle || 'TeachMate AI Course'),
        subject: String(subject || 'Technical Training'),
        toolsAndLanguages: Array.isArray(toolsAndLanguages) ? toolsAndLanguages : [],
        meetingTitle: String(meetingTitle || 'Lab Session'),
        topic,
        projectName: projectName ? String(projectName) : undefined,
      });

      const safeName =
        String(topic.title || 'student-lab-guide')
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, '-')
          .replace(/^-|-$/g, '')
          .slice(0, 60) || 'student-lab-guide';

      res.setHeader('Content-Type', 'application/pdf');
      res.setHeader(
        'Content-Disposition',
        `attachment; filename="${safeName}-lab-guide.pdf"`
      );
      res.send(buffer);
    } catch (error) {
      const err = error as Error;
      console.error('Student Lab PDF export error:', err);
      res.status(500).json({ error: err.message || 'Failed to export Student Lab PDF.' });
    }
  });

  // Vite middleware in dev, static serving in production
  const isProd = process.env.NODE_ENV === 'production';
  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  const server = http.createServer(app);

  // WebSocket Server for Live Audio Transcription via Gemini Live API (gemini-3.5-transcribe-live)
  const wss = new WebSocketServer({ noServer: true });

  server.on('upgrade', (request, socket, head) => {
    const url = request.url || '';
    if (url.startsWith('/ws/live-transcribe')) {
      wss.handleUpgrade(request, socket, head, (ws) => {
        wss.emit('connection', ws, request);
      });
    } else {
      socket.destroy();
    }
  });

  wss.on('connection', async (clientWs: WebSocket) => {
    if (!process.env.GEMINI_API_KEY) {
      clientWs.send(
        JSON.stringify({
          type: 'error',
          message: 'GEMINI_API_KEY is not configured. Please add it in Settings > Secrets.',
        })
      );
      clientWs.close();
      return;
    }

    let liveSession: Awaited<ReturnType<typeof liveAi.live.connect>> | null = null;
    let isClosing = false;

    try {
      liveSession = await liveAi.live.connect({
        model: 'gemini-3.5-transcribe-live',
        config: {
          responseModalities: [Modality.TEXT],
          inputAudioTranscription: {
            languageCodes: [],
          },
        },
        callbacks: {
          onmessage: (message: LiveServerMessage) => {
            if (clientWs.readyState !== WebSocket.OPEN) return;
            const content = message.serverContent;
            if (content?.interimInputTranscription?.text) {
              clientWs.send(
                JSON.stringify({
                  type: 'interim',
                  text: content.interimInputTranscription.text,
                })
              );
            }
            if (content?.inputTranscription?.text) {
              clientWs.send(
                JSON.stringify({
                  type: 'final',
                  text: content.inputTranscription.text,
                })
              );
            }
          },
          onerror: (err: unknown) => {
            if (clientWs.readyState === WebSocket.OPEN) {
              clientWs.send(
                JSON.stringify({
                  type: 'error',
                  message: err instanceof Error ? err.message : 'Live transcription session error.',
                })
              );
            }
          },
          onclose: () => {
            if (!isClosing && clientWs.readyState === WebSocket.OPEN) {
              clientWs.send(JSON.stringify({ type: 'closed' }));
            }
          },
        },
      });

      if (clientWs.readyState === WebSocket.OPEN) {
        clientWs.send(JSON.stringify({ type: 'ready' }));
      }
    } catch (err) {
      console.error('Failed to connect Gemini Live Transcription:', err);
      if (clientWs.readyState === WebSocket.OPEN) {
        clientWs.send(
          JSON.stringify({
            type: 'error',
            message: err instanceof Error ? err.message : 'Unable to start Gemini Live transcription.',
          })
        );
        clientWs.close();
      }
      return;
    }

    clientWs.on('message', (raw) => {
      if (!liveSession) return;
      try {
        const payload = JSON.parse(raw.toString()) as { audio?: string; stop?: boolean };
        if (payload.audio) {
          liveSession.sendRealtimeInput({
            audio: { data: payload.audio, mimeType: 'audio/pcm;rate=16000' },
          });
        }
      } catch (err) {
        console.error('WS message parse error:', err);
      }
    });

    clientWs.on('close', () => {
      isClosing = true;
      try {
        liveSession?.close();
      } catch {
        // ignore close errors
      }
    });
  });

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`TeachMate AI server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
