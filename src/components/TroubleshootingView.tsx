import React, { useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ImagePlus,
  Loader2,
  RefreshCw,
  ShieldAlert,
  Wrench,
  XCircle,
} from 'lucide-react';
import { aiApi } from '../lib/apiClient';
import { makeId } from '../lib/firestoreStore';
import { CodeBlock } from './CodeBlock';
import type {
  Course,
  ErrorAttemptRecord,
  Meeting,
  SessionState,
  Topic,
} from '../types/teachmate';

interface Props {
  course: Course | null;
  meetings: Meeting[];
  topics: Topic[];
  activeMeetingId: string | null;
  activeTopicId: string | null;
  sessionStates: SessionState[];
  onSaveSessionState: (
    meetingId: string,
    state: Omit<SessionState, 'ownerId' | 'courseId' | 'meetingId'>
  ) => Promise<void>;
}

export const TroubleshootingView: React.FC<Props> = ({
  course,
  meetings,
  topics,
  activeMeetingId,
  activeTopicId,
  sessionStates,
  onSaveSessionState,
}) => {
  const meeting = meetings.find((m) => m.id === activeMeetingId) || meetings[0] || null;
  const topic =
    topics.find((t) => t.id === activeTopicId) ||
    topics.find((t) => (meeting ? t.meetingId === meeting.id : true)) ||
    null;

  const sessionState = meeting
    ? sessionStates.find((s) => s.meetingId === meeting.id)
    : undefined;

  const [errorInput, setErrorInput] = useState('');
  const [terminalOutput, setTerminalOutput] = useState('');
  const [codeSnippet, setCodeSnippet] = useState('');
  const [imageBase64, setImageBase64] = useState<{ data: string; mimeType: string; name: string } | null>(null);
  const [analyzing, setAnalyzing] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const errorHistory = sessionState?.errorHistory || [];
  const [activeRecord, setActiveRecord] = useState<ErrorAttemptRecord | null>(
    errorHistory[0] || null
  );

  if (!course || !meeting) {
    return (
      <div className="max-w-3xl mx-auto p-10 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-center text-sm text-slate-500">
        Select a course and meeting to troubleshoot practical issues.
      </div>
    );
  }

  const stepIndex = sessionState?.currentStepIndex || 0;
  const currentStepTitle =
    topic?.practicalActivity?.steps?.[stepIndex]?.stepTitle || topic?.title || 'Live Demonstration';

  const handleImageSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = typeof reader.result === 'string' ? reader.result : '';
      const base64 = dataUrl.split(',')[1] || '';
      if (base64) {
        setImageBase64({
          data: base64,
          mimeType: file.type || 'image/png',
          name: file.name,
        });
      }
    };
    reader.readAsDataURL(file);
  };

  const runDiagnosis = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!errorInput.trim() && !terminalOutput.trim() && !imageBase64) {
      setErrorMsg('Provide an error message, terminal output, code snippet, or screenshot.');
      return;
    }

    setAnalyzing(true);
    setErrorMsg(null);
    try {
      const completedSteps = (sessionState?.completedStepIndices || []).map(
        (idx) => topic?.practicalActivity?.steps?.[idx]?.stepTitle || `Step ${idx + 1}`
      );

      const res = await aiApi.troubleshoot({
        courseTitle: course.title,
        subject: course.subject,
        activityTitle: topic?.practicalActivity?.title || topic?.title || meeting.title,
        currentStepTitle,
        completedSteps,
        errorInput: errorInput.trim() || 'See attached terminal output / screenshot.',
        terminalOutput: terminalOutput.trim(),
        codeSnippet: codeSnippet.trim(),
        previousAttempts: errorHistory.map((h) => ({
          recommendedCorrection: h.recommendedCorrection,
          outcome: h.outcome,
        })),
        imageBase64: imageBase64
          ? { data: imageBase64.data, mimeType: imageBase64.mimeType }
          : undefined,
      });

      const newRecord: ErrorAttemptRecord = {
        id: makeId('err'),
        timestamp: new Date().toISOString(),
        stepIndex,
        stepTitle: currentStepTitle,
        errorInput: errorInput.trim() || '(Screenshot/Logs)',
        errorIdentification: res.errorIdentification,
        likelyRootCause: res.likelyRootCause,
        confirmedVsPossible: res.confirmedVsPossible,
        simpleExplanation: res.simpleExplanation,
        recommendedCorrection: res.recommendedCorrection,
        correctedCommandOrCode: res.correctedCommandOrCode,
        whyItWorks: res.whyItWorks,
        verificationInstructions: res.verificationInstructions,
        nextPracticalStep: res.nextPracticalStep,
        safetyWarning: res.safetyWarning,
        outcome: 'pending_verification',
      };

      const nextHistory = [newRecord, ...errorHistory].slice(0, 50);
      setActiveRecord(newRecord);

      await onSaveSessionState(meeting.id, {
        sessionStatus: sessionState?.sessionStatus || 'in_progress',
        currentTopicId: topic?.id || '',
        currentSectionKey: sessionState?.currentSectionKey || 'troubleshooting',
        completedTopicIds: sessionState?.completedTopicIds || [],
        completedSectionKeys: sessionState?.completedSectionKeys || [],
        elapsedSeconds: sessionState?.elapsedSeconds || 0,
        activePracticalTopicId: topic?.id || sessionState?.activePracticalTopicId,
        currentStepIndex: stepIndex,
        completedStepIndices: sessionState?.completedStepIndices || [],
        skippedStepIndices: sessionState?.skippedStepIndices || [],
        errorHistory: nextHistory,
        liveTrainerNotes: sessionState?.liveTrainerNotes || '',
      });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Troubleshooting failed.');
    } finally {
      setAnalyzing(false);
    }
  };

  const updateAttemptOutcome = async (
    recordId: string,
    outcome: 'resolved' | 'failed'
  ) => {
    const nextHistory = errorHistory.map((r) =>
      r.id === recordId ? { ...r, outcome } : r
    );
    const updated = nextHistory.find((r) => r.id === recordId) || null;
    setActiveRecord(updated);

    await onSaveSessionState(meeting.id, {
      sessionStatus: sessionState?.sessionStatus || 'in_progress',
      currentTopicId: topic?.id || '',
      currentSectionKey: sessionState?.currentSectionKey || 'troubleshooting',
      completedTopicIds: sessionState?.completedTopicIds || [],
      completedSectionKeys: sessionState?.completedSectionKeys || [],
      elapsedSeconds: sessionState?.elapsedSeconds || 0,
      activePracticalTopicId: topic?.id || sessionState?.activePracticalTopicId,
      currentStepIndex: stepIndex,
      completedStepIndices: sessionState?.completedStepIndices || [],
      skippedStepIndices: sessionState?.skippedStepIndices || [],
      errorHistory: nextHistory,
      liveTrainerNotes: sessionState?.liveTrainerNotes || '',
    });

    if (outcome === 'failed') {
      await runDiagnosis();
    }
  };

  return (
    <div className="max-w-6xl mx-auto space-y-6">
      <div>
        <h1 className="text-2xl font-bold flex items-center gap-2">
          <Wrench className="w-5 h-5 text-rose-600 dark:text-rose-400" />
          Intelligent Troubleshooting & Error Recovery
        </h1>
        <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
          Context: {meeting.title} · {currentStepTitle}. AI never assumes a fix worked until you verify it, and never repeats failed suggestions.
        </p>
      </div>

      <div className="grid lg:grid-cols-12 gap-6 items-start">
        {/* Left: Input Form */}
        <form
          onSubmit={runDiagnosis}
          className="lg:col-span-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4"
        >
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
              Error Message / Issue Description
            </label>
            <textarea
              rows={2}
              value={errorInput}
              onChange={(e) => setErrorInput(e.target.value)}
              placeholder="e.g. ModuleNotFoundError: No module named 'fastapi'"
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
              Terminal Output / Logs / API Response
            </label>
            <textarea
              rows={3}
              value={terminalOutput}
              onChange={(e) => setTerminalOutput(e.target.value)}
              placeholder="Paste stack trace, server log, or HTTP response..."
              className="w-full px-3 py-2 text-xs font-mono rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
              Code or Config Snippet (Optional)
            </label>
            <textarea
              rows={3}
              value={codeSnippet}
              onChange={(e) => setCodeSnippet(e.target.value)}
              placeholder="Paste relevant main.py, package.json, Dockerfile..."
              className="w-full px-3 py-2 text-xs font-mono rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
            />
          </div>

          <div className="flex items-center justify-between gap-2">
            <label className="inline-flex items-center gap-1.5 text-xs font-medium text-indigo-600 dark:text-indigo-400 cursor-pointer hover:underline">
              <ImagePlus className="w-4 h-4" />
              {imageBase64 ? `Screenshot: ${imageBase64.name}` : 'Attach Screenshot'}
              <input
                type="file"
                accept="image/*"
                onChange={handleImageSelect}
                className="hidden"
              />
            </label>
            {imageBase64 && (
              <button
                type="button"
                onClick={() => setImageBase64(null)}
                className="text-xs text-slate-400 hover:text-rose-500"
              >
                Clear
              </button>
            )}
          </div>

          {errorMsg && (
            <p className="text-xs text-rose-600 dark:text-rose-400">{errorMsg}</p>
          )}

          <button
            type="submit"
            disabled={analyzing}
            className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold rounded-lg bg-indigo-600 text-white hover:bg-indigo-700 disabled:opacity-60"
          >
            {analyzing ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Wrench className="w-4 h-4" />
            )}
            {analyzing ? 'Diagnosing Root Cause...' : 'Analyze & Recommend Fix'}
          </button>

          {errorHistory.length > 0 && (
            <div className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-2">
              <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                Attempt History ({errorHistory.length})
              </p>
              <div className="space-y-1.5 max-h-48 overflow-y-auto">
                {errorHistory.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setActiveRecord(item)}
                    className={`w-full text-left p-2 rounded-lg border text-xs ${
                      activeRecord?.id === item.id
                        ? 'border-indigo-500 bg-indigo-50/40 dark:bg-indigo-950/30'
                        : 'border-slate-200 dark:border-slate-800'
                    }`}
                  >
                    <p className="font-medium truncate">{item.errorIdentification}</p>
                    <p className="text-[11px] text-slate-500 capitalize">
                      {item.outcome.replace('_', ' ')}
                    </p>
                  </button>
                ))}
              </div>
            </div>
          )}
        </form>

        {/* Right: 8-Point Structured Diagnosis */}
        <div className="lg:col-span-7 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6">
          {!activeRecord ? (
            <div className="py-16 text-center text-sm text-slate-500 dark:text-slate-400">
              Submit an error message, terminal log, or screenshot on the left to receive a verified step-by-step recovery plan.
            </div>
          ) : (
            <div className="space-y-5 text-sm leading-relaxed">
              <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-200 dark:border-slate-800 pb-4">
                <div>
                  <span className="text-xs font-mono text-slate-500">
                    {activeRecord.stepTitle} · {activeRecord.outcome.replace('_', ' ')}
                  </span>
                  <h2 className="text-lg font-bold text-slate-900 dark:text-white mt-0.5">
                    {activeRecord.errorIdentification}
                  </h2>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => updateAttemptOutcome(activeRecord.id, 'resolved')}
                    className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold rounded-lg bg-emerald-600 text-white hover:bg-emerald-700"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    Verified Resolved
                  </button>
                  <button
                    type="button"
                    disabled={analyzing}
                    onClick={() => updateAttemptOutcome(activeRecord.id, 'failed')}
                    className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold rounded-lg border border-rose-300 dark:border-rose-800 text-rose-700 dark:text-rose-300 hover:bg-rose-50 dark:hover:bg-rose-950/30"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    Still Failing (Try Alt)
                  </button>
                </div>
              </div>

              {activeRecord.safetyWarning && (
                <div className="p-4 rounded-xl border border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/40 text-xs text-rose-800 dark:text-rose-200 flex items-start gap-2.5">
                  <ShieldAlert className="w-5 h-5 shrink-0" />
                  <div>
                    <p className="font-semibold">Safety Confirmation Required</p>
                    <p className="mt-1">{activeRecord.safetyWarning}</p>
                  </div>
                </div>
              )}

              <div className="grid md:grid-cols-2 gap-4">
                <div className="p-3.5 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
                  <h3 className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                    Likely Root Cause
                  </h3>
                  <p className="mt-1">{activeRecord.likelyRootCause}</p>
                </div>
                <div className="p-3.5 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
                  <h3 className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                    Confirmed vs Possible Causes
                  </h3>
                  <p className="mt-1">{activeRecord.confirmedVsPossible}</p>
                </div>
              </div>

              <div className="p-4 rounded-xl bg-indigo-50/50 dark:bg-indigo-950/25 border border-indigo-200/70 dark:border-indigo-900/50">
                <h3 className="text-xs font-semibold text-indigo-700 dark:text-indigo-300">
                  Simple Explanation to Share with Students
                </h3>
                <p className="mt-1 text-slate-900 dark:text-slate-100">
                  {activeRecord.simpleExplanation}
                </p>
              </div>

              <div className="space-y-2">
                <h3 className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                  Recommended Correction
                </h3>
                <p>{activeRecord.recommendedCorrection}</p>
                {activeRecord.correctedCommandOrCode && (
                  <CodeBlock
                    code={activeRecord.correctedCommandOrCode}
                    language="bash"
                    title="Corrected Command / Code"
                  />
                )}
              </div>

              <div className="space-y-2">
                <h3 className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                  Why This Correction Works
                </h3>
                <p>{activeRecord.whyItWorks}</p>
              </div>

              <div className="grid md:grid-cols-2 gap-4 pt-2 border-t border-slate-200 dark:border-slate-800">
                <div>
                  <h3 className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                    Verification Instructions
                  </h3>
                  <p className="mt-1">{activeRecord.verificationInstructions}</p>
                </div>
                <div>
                  <h3 className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                    Next Practical Step
                  </h3>
                  <p className="mt-1">{activeRecord.nextPracticalStep}</p>
                </div>
              </div>

              {activeRecord.outcome === 'failed' && (
                <div className="flex items-center gap-2 text-xs text-rose-600 dark:text-rose-400">
                  <XCircle className="w-4 h-4" />
                  <span>Marked failed — AI will propose a different root-cause approach next.</span>
                </div>
              )}
              {activeRecord.outcome === 'pending_verification' && (
                <div className="flex items-center gap-2 text-xs text-amber-600 dark:text-amber-400">
                  <AlertTriangle className="w-4 h-4" />
                  <span>Execute the correction in your terminal/IDE, verify output, then click Verified Resolved.</span>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
