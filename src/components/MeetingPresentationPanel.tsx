import React, { useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  FileText,
  Loader2,
  RefreshCw,
  SlidersHorizontal,
} from 'lucide-react';
import { aiApi } from '../lib/apiClient';
import { computeMeetingContentHash } from '../lib/presentationHash';
import type {
  Course,
  Meeting,
  MeetingPresentation,
  PresentationSlide,
  Topic,
} from '../types/teachmate';

interface Props {
  course: Course;
  meeting: Meeting;
  topics: Topic[];
  presentation: MeetingPresentation | null;
  variant?: 'compact' | 'full';
  onSavePresentation: (
    meetingId: string,
    deck: Omit<MeetingPresentation, 'id' | 'ownerId' | 'courseId' | 'meetingId'>
  ) => Promise<MeetingPresentation>;
}

function buildTopicsPayload(topics: Topic[]) {
  return [...topics]
    .sort((a, b) => a.orderIndex - b.orderIndex)
    .map((t) => ({
      title: t.title,
      durationMinutes: t.durationMinutes,
      topicType: t.topicType,
      sectionsSummary: t.sections
        ? {
            whatIsIt: t.sections.topicIntroduction.whatIsIt,
            whyRequired: t.sections.topicIntroduction.whyRequired,
            keyTheoryPoints: [
              ...(t.sections.detailedTheory.talkingPoints || []),
              ...(t.sections.detailedTheory.advantages || []),
            ].slice(0, 6),
            terminology: (t.sections.detailedTheory.terminology || []).slice(0, 6),
            realWorldScenarios: (t.sections.detailedTheory.realWorldScenarios || []).slice(0, 4),
            examples: (t.sections.practicalExamples || []).slice(0, 3).map((ex) => ({
              title: ex.title,
              language: ex.language,
              code: ex.code,
              expectedOutput: ex.expectedOutput,
            })),
            diagrams: (t.sections.visualExplanations || []).slice(0, 2).map((d) => ({
              diagramType: d.diagramType,
              title: d.title,
              caption: d.caption,
              nodes: d.nodes,
              edges: d.edges,
            })),
            knowledgeChecks: (t.sections.studentInteraction.knowledgeChecks || []).slice(0, 4),
            keyTakeaways: (t.sections.summary.keyTakeaways || []).slice(0, 6),
          }
        : undefined,
      practicalActivity: t.practicalActivity
        ? {
            title: t.practicalActivity.title,
            objective: t.practicalActivity.objective,
            requiredTools: t.practicalActivity.requiredTools,
            commandsToExecute: t.practicalActivity.commandsToExecute.slice(0, 6),
            finalExpectedResult: t.practicalActivity.finalExpectedResult,
            stepsSummary: t.practicalActivity.steps.map(
              (s) => `Step ${s.stepNumber}: ${s.stepTitle} — ${s.goal}`
            ),
          }
        : undefined,
    }));
}

export const MeetingPresentationPanel: React.FC<Props> = ({
  course,
  meeting,
  topics,
  presentation,
  variant = 'full',
  onSavePresentation,
}) => {
  const mtgTopics = topics
    .filter((t) => t.meetingId === meeting.id)
    .sort((a, b) => a.orderIndex - b.orderIndex);

  const currentHash = computeMeetingContentHash(meeting, mtgTopics);
  const isOutOfSync = Boolean(presentation && presentation.sourceContentHash !== currentHash);

  const [generating, setGenerating] = useState(false);
  const [downloadingFormat, setDownloadingFormat] = useState<'pptx' | 'pdf' | null>(null);
  const [manageOpen, setManageOpen] = useState(false);
  const [selectedNumbers, setSelectedNumbers] = useState<number[]>([]);
  const [refinementNote, setRefinementNote] = useState('');
  const [pendingOverwriteAction, setPendingOverwriteAction] = useState<
    null | 'full' | 'selected'
  >(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const executeGeneration = async (mode: 'full' | 'selected') => {
    setGenerating(true);
    setError(null);
    setStatusMessage(null);
    setPendingOverwriteAction(null);
    try {
      const res = await aiApi.generatePresentation({
        courseTitle: course.title,
        subject: course.subject,
        educationLevel: course.educationLevel,
        toolsAndLanguages: course.toolsAndLanguages,
        meetingTitle: meeting.title,
        meetingObjective: meeting.objective,
        durationMinutes: meeting.durationMinutes,
        recapFromPrevious: meeting.recapFromPrevious,
        topics: buildTopicsPayload(mtgTopics),
        ...(mode === 'selected' && presentation && selectedNumbers.length > 0
          ? {
              selectedSlideNumbers: selectedNumbers,
              existingSlides: presentation.slides.map((s) => ({
                slideNumber: s.slideNumber,
                kind: s.kind,
                title: s.title,
                subtitle: s.subtitle,
                bullets: s.bullets,
              })),
              refinementInstruction: refinementNote.trim() || undefined,
            }
          : {}),
      });

      let finalSlides: PresentationSlide[] = res.slides;
      if (mode === 'selected' && presentation && selectedNumbers.length > 0) {
        const replacedByNum = new Map<number, PresentationSlide>(
          res.slides.map((s) => [s.slideNumber, s])
        );
        finalSlides = presentation.slides.map(
          (existing) => replacedByNum.get(existing.slideNumber) || existing
        );
      }

      const normalizedSlides: PresentationSlide[] = finalSlides.map((s, idx) => ({
        ...s,
        id: s.id || `slide_${idx + 1}`,
        slideNumber: idx + 1,
        bullets: Array.isArray(s.bullets) ? s.bullets : [],
        ...(s.table
          ? {
              table: {
                headers: Array.isArray(s.table.headers) ? s.table.headers.map(String) : [],
                rows: Array.isArray(s.table.rows)
                  ? s.table.rows.map((r) => ({
                      cells: Array.isArray(r)
                        ? r.map((c) => String(c ?? ''))
                        : Array.isArray(r?.cells)
                        ? r.cells.map((c) => String(c ?? ''))
                        : [],
                    }))
                  : [],
              },
            }
          : {}),
      }));

      await onSavePresentation(meeting.id, {
        title: res.title || presentation?.title || meeting.title,
        subtitle: res.subtitle || presentation?.subtitle || course.title,
        themeAccent: res.themeAccent || presentation?.themeAccent || '4F46E5',
        slides: normalizedSlides,
        sourceContentHash: currentHash,
        isApproved: false,
        generationNotes: res.generationNotes || '',
      });

      setSelectedNumbers([]);
      setRefinementNote('');
      setStatusMessage(
        mode === 'selected'
          ? 'Selected slides regenerated and saved.'
          : `Presentation generated (${normalizedSlides.length} slides) and saved.`
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to generate presentation.');
    } finally {
      setGenerating(false);
    }
  };

  const requestGeneration = (mode: 'full' | 'selected') => {
    if (mode === 'selected' && selectedNumbers.length === 0) {
      setError('Select at least one slide number to regenerate.');
      return;
    }
    if (presentation?.isApproved) {
      setPendingOverwriteAction(mode);
      return;
    }
    void executeGeneration(mode);
  };

  const handleDownload = async (format: 'pptx' | 'pdf') => {
    if (!presentation) return;
    setDownloadingFormat(format);
    setError(null);
    try {
      await aiApi.downloadDeckFile(format, presentation, course.title);
    } catch (err) {
      setError(err instanceof Error ? err.message : `Failed to export ${format.toUpperCase()}.`);
    } finally {
      setDownloadingFormat(null);
    }
  };

  const handleToggleApproved = async () => {
    if (!presentation) return;
    await onSavePresentation(meeting.id, {
      ...presentation,
      isApproved: !presentation.isApproved,
    });
    setPendingOverwriteAction(null);
  };

  const toggleSlideSelection = (num: number) => {
    setSelectedNumbers((prev) =>
      prev.includes(num) ? prev.filter((n) => n !== num) : [...prev, num]
    );
  };

  const slideOutlineDrawer = presentation && manageOpen && (
    <div className="mt-3 p-4 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-3 text-xs">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="font-semibold text-slate-900 dark:text-white">
            Saved Deck Outline ({presentation.slides.length} slides)
          </p>
          <p className="text-slate-500 dark:text-slate-400">
            Select specific slides to regenerate or approve this deck to guard against accidental overwrites.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleToggleApproved}
            className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border font-medium ${
              presentation.isApproved
                ? 'border-emerald-300 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/30 text-emerald-700 dark:text-emerald-300'
                : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900'
            }`}
          >
            <CheckCircle2 className="w-3.5 h-3.5" />
            {presentation.isApproved ? 'Approved Deck' : 'Approve Deck'}
          </button>
          <button
            type="button"
            disabled={generating}
            onClick={() => requestGeneration('full')}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-50"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            Regenerate Full Deck
          </button>
        </div>
      </div>

      {pendingOverwriteAction && (
        <div className="p-3 rounded-lg border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/40 flex flex-wrap items-center justify-between gap-3">
          <p className="text-amber-900 dark:text-amber-200 font-medium">
            This presentation is marked as approved. Confirm overwriting the approved deck?
          </p>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => executeGeneration(pendingOverwriteAction)}
              className="px-3 py-1 rounded-lg bg-amber-600 text-white font-medium hover:bg-amber-700"
            >
              Confirm Overwrite
            </button>
            <button
              type="button"
              onClick={() => setPendingOverwriteAction(null)}
              className="px-2.5 py-1 rounded-lg border border-amber-300 dark:border-amber-700"
            >
              Cancel
            </button>
          </div>
        </div>
      )}

      <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-2 max-h-56 overflow-y-auto pr-1">
        {presentation.slides.map((s) => {
          const checked = selectedNumbers.includes(s.slideNumber);
          return (
            <label
              key={s.id || s.slideNumber}
              className={`flex items-start gap-2 p-2 rounded-lg border cursor-pointer transition-colors ${
                checked
                  ? 'border-indigo-500 bg-indigo-50/70 dark:bg-indigo-950/30'
                  : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900'
              }`}
            >
              <input
                type="checkbox"
                checked={checked}
                onChange={() => toggleSlideSelection(s.slideNumber)}
                className="mt-0.5 rounded border-slate-300"
              />
              <div className="min-w-0">
                <p className="font-medium text-slate-900 dark:text-slate-100 truncate">
                  <span className="font-mono tabular-nums">{s.slideNumber}.</span> {s.title}
                </p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 capitalize">
                  {s.kind.replace(/_/g, ' ')} · {s.layout.replace(/_/g, ' ')}
                </p>
              </div>
            </label>
          );
        })}
      </div>

      <div className="flex flex-wrap items-center gap-2 pt-1">
        <input
          type="text"
          value={refinementNote}
          onChange={(e) => setRefinementNote(e.target.value)}
          placeholder="Optional instructions for selected slides (e.g., simplify diagram, add comparison table)..."
          className="flex-1 min-w-[220px] px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
        />
        <button
          type="button"
          disabled={generating || selectedNumbers.length === 0}
          onClick={() => requestGeneration('selected')}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-indigo-600 text-white font-medium hover:bg-indigo-700 disabled:opacity-50"
        >
          {generating ? (
            <Loader2 className="w-3.5 h-3.5 animate-spin" />
          ) : (
            <RefreshCw className="w-3.5 h-3.5" />
          )}
          Regenerate Selected ({selectedNumbers.length})
        </button>
      </div>
    </div>
  );

  if (variant === 'compact') {
    return (
      <div className="w-full">
        <div className="flex flex-wrap items-center gap-2">
          {!presentation ? (
            <button
              type="button"
              disabled={generating || mtgTopics.length === 0}
              onClick={() => requestGeneration('full')}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-50"
              title={
                mtgTopics.length === 0
                  ? 'Add at least one topic first'
                  : 'Generate downloadable student PowerPoint (.pptx)'
              }
            >
              {generating ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <FileSpreadsheet className="w-3.5 h-3.5 text-indigo-500" />
              )}
              Generate PPT
            </button>
          ) : (
            <>
              <button
                type="button"
                disabled={downloadingFormat !== null}
                onClick={() => handleDownload('pptx')}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-lg border border-indigo-200 dark:border-indigo-800 text-indigo-700 dark:text-indigo-300 hover:bg-indigo-50 dark:hover:bg-indigo-950/40 disabled:opacity-50"
              >
                {downloadingFormat === 'pptx' ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Download className="w-3.5 h-3.5" />
                )}
                PPTX ({presentation.slides.length})
              </button>
              <button
                type="button"
                disabled={downloadingFormat !== null}
                onClick={() => handleDownload('pdf')}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-50"
              >
                {downloadingFormat === 'pdf' ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <FileText className="w-3.5 h-3.5" />
                )}
                PDF
              </button>
              {isOutOfSync && (
                <button
                  type="button"
                  disabled={generating}
                  onClick={() => requestGeneration('full')}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-lg border border-amber-300 dark:border-amber-800 text-amber-700 dark:text-amber-300 hover:bg-amber-50 dark:hover:bg-amber-950/30"
                  title="Meeting content changed since PPTX was generated"
                >
                  <AlertTriangle className="w-3.5 h-3.5" />
                  Sync PPT
                </button>
              )}
              <button
                type="button"
                onClick={() => setManageOpen(!manageOpen)}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800"
              >
                <SlidersHorizontal className="w-3.5 h-3.5" />
                {manageOpen ? 'Close' : 'Slides'}
              </button>
            </>
          )}
        </div>

        {error && (
          <p className="mt-2 text-xs text-rose-600 dark:text-rose-400">{error}</p>
        )}
        {statusMessage && (
          <p className="mt-2 text-xs text-emerald-600 dark:text-emerald-400">{statusMessage}</p>
        )}
        {slideOutlineDrawer}
      </div>
    );
  }

  // Full Card in Meeting Preparation Mode
  return (
    <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-2">
            <FileSpreadsheet className="w-4 h-4 text-indigo-500" />
            Student Presentation Export (.pptx / .pdf)
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            {presentation
              ? `${presentation.title} · ${presentation.slides.length} editable slides · ${presentation.isApproved ? 'Approved' : 'Draft'}`
              : 'Generate a separate student-facing PowerPoint deck from approved meeting topics, examples, diagrams, and labs.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {!presentation ? (
            <button
              type="button"
              disabled={generating || mtgTopics.length === 0}
              onClick={() => requestGeneration('full')}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg bg-indigo-600 text-white hover:bg-indigo-700 disabled:opacity-50"
            >
              {generating ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <FileSpreadsheet className="w-3.5 h-3.5" />
              )}
              Generate PPT
            </button>
          ) : (
            <>
              <button
                type="button"
                disabled={downloadingFormat !== null}
                onClick={() => handleDownload('pptx')}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg bg-indigo-600 text-white hover:bg-indigo-700 disabled:opacity-50"
              >
                {downloadingFormat === 'pptx' ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Download className="w-3.5 h-3.5" />
                )}
                Download PPTX
              </button>
              <button
                type="button"
                disabled={downloadingFormat !== null}
                onClick={() => handleDownload('pdf')}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-50"
              >
                {downloadingFormat === 'pdf' ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <FileText className="w-3.5 h-3.5" />
                )}
                Download PDF
              </button>
              <button
                type="button"
                onClick={() => setManageOpen(!manageOpen)}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800"
              >
                <SlidersHorizontal className="w-3.5 h-3.5" />
                {manageOpen ? 'Hide Slide Selection' : 'Manage & Regenerate'}
              </button>
            </>
          )}
        </div>
      </div>

      {isOutOfSync && (
        <div className="p-3 rounded-lg border border-amber-200 dark:border-amber-900 bg-amber-50 dark:bg-amber-950/30 flex flex-wrap items-center justify-between gap-3 text-xs">
          <p className="text-amber-800 dark:text-amber-200 flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            Meeting content has changed since this presentation was generated. Regenerate to keep slides synchronized.
          </p>
          <button
            type="button"
            disabled={generating}
            onClick={() => requestGeneration('full')}
            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-amber-600 text-white font-medium hover:bg-amber-700 disabled:opacity-50"
          >
            {generating ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <RefreshCw className="w-3.5 h-3.5" />
            )}
            Regenerate PPT to Sync
          </button>
        </div>
      )}

      {error && <p className="text-xs text-rose-600 dark:text-rose-400">{error}</p>}
      {statusMessage && (
        <p className="text-xs text-emerald-600 dark:text-emerald-400">{statusMessage}</p>
      )}
      {slideOutlineDrawer}
    </div>
  );
};
