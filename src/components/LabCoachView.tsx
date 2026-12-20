import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Download,
  FlaskConical,
  HelpCircle,
  Loader2,
  RotateCcw,
  SkipForward,
  Sparkles,
} from 'lucide-react';
import { aiApi } from '../lib/apiClient';
import { CodeBlock } from './CodeBlock';
import type {
  AppScreen,
  Course,
  Meeting,
  ProjectContext,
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
  projectContext: ProjectContext | null;
  onSelectTopic: (meetingId: string, topicId: string) => void;
  onSaveTopic: (t: Omit<Topic, 'ownerId' | 'courseId'>) => Promise<Topic>;
  onSaveSessionState: (
    meetingId: string,
    state: Omit<SessionState, 'ownerId' | 'courseId' | 'meetingId'>
  ) => Promise<void>;
  onNavigate: (screen: AppScreen, meetingId?: string, topicId?: string) => void;
}

export const LabCoachView: React.FC<Props> = ({
  course,
  meetings,
  topics,
  activeMeetingId,
  activeTopicId,
  sessionStates,
  projectContext,
  onSelectTopic,
  onSaveTopic,
  onSaveSessionState,
  onNavigate,
}) => {
  const labTopics = topics.filter((t) => Boolean(t.practicalActivity));
  const selectedTopic =
    topics.find((t) => t.id === activeTopicId) ||
    labTopics.find((t) => (activeMeetingId ? t.meetingId === activeMeetingId : true)) ||
    labTopics[0] ||
    topics[0] ||
    null;

  const meeting = selectedTopic
    ? meetings.find((m) => m.id === selectedTopic.meetingId) || meetings[0]
    : meetings[0] || null;

  const existingState = meeting
    ? sessionStates.find((s) => s.meetingId === meeting.id)
    : undefined;

  const [stepIndex, setStepIndex] = useState<number>(existingState?.currentStepIndex || 0);
  const [completedSteps, setCompletedSteps] = useState<number[]>(
    existingState?.completedStepIndices || []
  );
  const [skippedSteps, setSkippedSteps] = useState<number[]>(
    existingState?.skippedStepIndices || []
  );
  const [showOverview, setShowOverview] = useState(false);
  const [showAlt, setShowAlt] = useState(false);
  const [extraExplanation, setExtraExplanation] = useState<string | null>(null);
  const [askAiInput, setAskAiInput] = useState('');
  const [askAiReply, setAskAiReply] = useState<string | null>(null);
  const [loadingAi, setLoadingAi] = useState(false);
  const [generatingLab, setGeneratingLab] = useState(false);
  const [downloadingPdf, setDownloadingPdf] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (existingState) {
      setStepIndex(existingState.currentStepIndex || 0);
      setCompletedSteps(existingState.completedStepIndices || []);
      setSkippedSteps(existingState.skippedStepIndices || []);
    } else {
      setStepIndex(0);
      setCompletedSteps([]);
      setSkippedSteps([]);
    }
    setExtraExplanation(null);
    setAskAiReply(null);
    setShowAlt(false);
  }, [selectedTopic?.id]);

  if (!course || !selectedTopic || !meeting) {
    return (
      <div className="max-w-3xl mx-auto p-10 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-center space-y-3">
        <p className="text-sm text-slate-500">
          Select or create a course with at least one topic to use the Practical Lab Coach.
        </p>
        <button
          type="button"
          onClick={() => onNavigate('curriculum_builder')}
          className="px-4 py-2 text-sm font-medium rounded-lg bg-indigo-600 text-white hover:bg-indigo-700"
        >
          Open Curriculum Builder
        </button>
      </div>
    );
  }

  const activity = selectedTopic.practicalActivity;
  const steps = activity?.steps || [];
  const currentStep = steps[stepIndex] || null;

  const persistLabState = async (
    nextIdx: number,
    nextCompleted: number[],
    nextSkipped: number[]
  ) => {
    await onSaveSessionState(meeting.id, {
      sessionStatus: existingState?.sessionStatus || 'in_progress',
      currentTopicId: selectedTopic.id,
      currentSectionKey: existingState?.currentSectionKey || 'practical',
      completedTopicIds: existingState?.completedTopicIds || [],
      completedSectionKeys: existingState?.completedSectionKeys || [],
      elapsedSeconds: existingState?.elapsedSeconds || 0,
      activePracticalTopicId: selectedTopic.id,
      currentStepIndex: nextIdx,
      completedStepIndices: nextCompleted,
      skippedStepIndices: nextSkipped,
      errorHistory: existingState?.errorHistory || [],
      liveTrainerNotes: existingState?.liveTrainerNotes || '',
    });
  };

  const handleGenerateLab = async () => {
    setGeneratingLab(true);
    setError(null);
    try {
      const generated = await aiApi.generatePracticalActivity({
        courseTitle: course.title,
        subject: course.subject,
        topicTitle: selectedTopic.title,
        toolsAndLanguages: course.toolsAndLanguages,
        projectContextSummary: projectContext
          ? `${projectContext.projectName}: ${(projectContext.completedFeatures || []).join(', ')}`
          : undefined,
      });
      await onSaveTopic({
        ...selectedTopic,
        practicalActivity: generated,
        isApproved: true,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to generate practical lab.');
    } finally {
      setGeneratingLab(false);
    }
  };

  const handleDownloadLabPdf = async () => {
    setDownloadingPdf(true);
    setError(null);
    try {
      await aiApi.downloadLabPdf({
        courseTitle: course.title,
        subject: course.subject,
        toolsAndLanguages: course.toolsAndLanguages,
        meetingTitle: meeting.title,
        topic: selectedTopic,
        projectName: projectContext?.projectName,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to download Student Lab PDF.');
    } finally {
      setDownloadingPdf(false);
    }
  };

  const handleMarkStepComplete = async () => {
    const nextCompleted = completedSteps.includes(stepIndex)
      ? completedSteps
      : [...completedSteps, stepIndex];
    const nextIdx = stepIndex < steps.length - 1 ? stepIndex + 1 : stepIndex;
    setCompletedSteps(nextCompleted);
    setStepIndex(nextIdx);
    setExtraExplanation(null);
    setShowAlt(false);
    await persistLabState(nextIdx, nextCompleted, skippedSteps);
  };

  const handleSkipStep = async () => {
    const nextSkipped = skippedSteps.includes(stepIndex)
      ? skippedSteps
      : [...skippedSteps, stepIndex];
    const nextIdx = stepIndex < steps.length - 1 ? stepIndex + 1 : stepIndex;
    setSkippedSteps(nextSkipped);
    setStepIndex(nextIdx);
    setExtraExplanation(null);
    setShowAlt(false);
    await persistLabState(nextIdx, completedSteps, nextSkipped);
  };

  const handleJumpStep = async (idx: number) => {
    setStepIndex(idx);
    setExtraExplanation(null);
    setShowAlt(false);
    await persistLabState(idx, completedSteps, skippedSteps);
  };

  const handleAskStepAi = async (prompt: string, isMoreExplanation = false) => {
    if (!currentStep) return;
    setLoadingAi(true);
    setError(null);
    try {
      const res = await aiApi.copilot({
        mode: isMoreExplanation ? 'explain_depth' : 'ask_ai',
        query: prompt,
        context: {
          courseTitle: course.title,
          subject: course.subject,
          meetingTitle: meeting.title,
          topicTitle: selectedTopic.title,
          practicalStep: `Step ${currentStep.stepNumber}: ${currentStep.stepTitle} | Command: ${currentStep.commandOrCode}`,
          projectContext: projectContext?.projectName,
        },
      });
      if (isMoreExplanation) {
        setExtraExplanation(`${res.conversationalReply}\n\n${res.detailedExplanation}`);
      } else {
        setAskAiReply(`${res.conversationalReply}\n\n${res.detailedExplanation}`);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'AI assistant error.');
    } finally {
      setLoadingAi(false);
    }
  };

  const resolvedErrors = (existingState?.errorHistory || []).filter(
    (e) => e.outcome === 'resolved'
  );

  return (
    <div className="max-w-6xl mx-auto space-y-6">
      {/* Header & Topic Switcher */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-xs font-medium text-indigo-600 dark:text-indigo-400">
            <FlaskConical className="w-4 h-4" />
            <span>Practical Lab Coach</span>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <select
              value={selectedTopic.id}
              onChange={(e) => {
                const t = topics.find((item) => item.id === e.target.value);
                if (t) onSelectTopic(t.meetingId, t.id);
              }}
              className="px-3 py-1.5 text-sm font-semibold rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
            >
              {topics.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.title} {t.practicalActivity ? `(${t.practicalActivity.steps.length} steps)` : '(No lab yet)'}
                </option>
              ))}
            </select>
            {activity && (
              <span className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
                Completed {completedSteps.length} / {steps.length} steps · ~{activity.estimatedMinutes} min
              </span>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {activity && (
            <button
              type="button"
              onClick={() => setShowOverview(!showOverview)}
              className="px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
            >
              {showOverview ? 'Hide 13-Point Overview' : '13-Point Lab Overview'}
            </button>
          )}
          {(activity || selectedTopic.sections) && (
            <button
              type="button"
              disabled={downloadingPdf}
              onClick={handleDownloadLabPdf}
              title="Download well-documented Theory, Lab Steps & Code Snippets PDF for students"
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold rounded-lg bg-indigo-600 text-white hover:bg-indigo-700 disabled:opacity-60 transition-colors whitespace-nowrap shrink-0"
            >
              {downloadingPdf ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Download className="w-3.5 h-3.5" />
              )}
              {downloadingPdf ? 'Preparing PDF...' : 'Download Student PDF'}
            </button>
          )}
          <button
            type="button"
            onClick={() => onNavigate('live_workspace', meeting.id, selectedTopic.id)}
            className="px-3.5 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
          >
            Back to Live Mode
          </button>
        </div>
      </div>

      {/* Resumption & Previous Error Continuity */}
      {(completedSteps.length > 0 || resolvedErrors.length > 0) && activity && (
        <div className="p-4 rounded-xl bg-slate-100/80 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-4 text-xs">
          <div className="space-y-0.5">
            <p className="font-semibold text-slate-900 dark:text-white flex items-center gap-1.5">
              <RotateCcw className="w-3.5 h-3.5 text-indigo-500" />
              Saved Practical State Restored
            </p>
            <p className="text-slate-600 dark:text-slate-400 tabular-nums">
              Last completed: Step{' '}
              {completedSteps.length > 0 ? Math.max(...completedSteps) + 1 : 'None'} · Current
              pending: Step {stepIndex + 1} · Previous resolved issues: {resolvedErrors.length}
            </p>
          </div>
        </div>
      )}

      {error && (
        <div className="p-4 rounded-xl border border-rose-200 dark:border-rose-900 bg-rose-50 dark:bg-rose-950/40 text-sm text-rose-700 dark:text-rose-300">
          {error}
        </div>
      )}

      {!activity ? (
        <div className="p-10 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-center space-y-4">
          <FlaskConical className="w-8 h-8 text-indigo-600 dark:text-indigo-400 mx-auto" />
          <div className="space-y-1 max-w-md mx-auto">
            <h2 className="text-lg font-semibold">Generate Practical Lab Activity</h2>
            <p className="text-sm text-slate-600 dark:text-slate-400">
              Create a 13-part practical specification and step-by-step live trainer guidance for "{selectedTopic.title}".
            </p>
          </div>
          <button
            type="button"
            disabled={generatingLab}
            onClick={handleGenerateLab}
            className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold rounded-lg bg-indigo-600 text-white hover:bg-indigo-700 disabled:opacity-60"
          >
            {generatingLab ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Sparkles className="w-4 h-4" />
            )}
            {generatingLab ? 'Generating Lab Steps...' : 'Generate Practical Activity'}
          </button>
        </div>
      ) : (
        <>
          {/* 13-Point Lab Specification Drawer */}
          {showOverview && (
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 grid md:grid-cols-2 gap-5 text-sm">
              <div className="space-y-2">
                <p><strong>1. Objective:</strong> {activity.objective}</p>
                <p><strong>2. Prerequisites:</strong> {activity.prerequisites.join(', ')}</p>
                <p><strong>3. Required Tools:</strong> {activity.requiredTools.join(', ')}</p>
                <p><strong>4. Environment Setup:</strong> {activity.environmentSetup}</p>
                <p><strong>5. Files & Locations:</strong> {activity.fileNamesAndLocations.join(', ')}</p>
                <p><strong>6. Code Summary:</strong> {activity.codeToWriteSummary}</p>
              </div>
              <div className="space-y-2">
                <p><strong>7. Expected Output:</strong> <span className="font-mono text-xs">{activity.expectedOutput}</span></p>
                <p><strong>8. Verification:</strong> {activity.verificationInstructions}</p>
                <p><strong>9. Common Errors:</strong> {activity.commonErrors.join(' · ')}</p>
                <p><strong>10. Troubleshooting:</strong> {activity.troubleshootingGuidance}</p>
                <p><strong>11. Final Result:</strong> {activity.finalExpectedResult}</p>
              </div>
            </div>
          )}

          {/* Main Step-by-Step Layout */}
          <div className="grid lg:grid-cols-12 gap-6 items-start">
            {/* Step Navigator (Manual non-rigid navigation) */}
            <aside className="lg:col-span-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
              <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
                <h2 className="text-sm font-semibold">Lab Steps</h2>
                <span className="text-xs font-mono tabular-nums text-slate-500">
                  {steps.length} total
                </span>
              </div>
              <div className="divide-y divide-slate-200 dark:divide-slate-800">
                {steps.map((st, idx) => {
                  const isDone = completedSteps.includes(idx);
                  const isSkipped = skippedSteps.includes(idx);
                  const isActive = idx === stepIndex;
                  return (
                    <button
                      key={st.stepNumber}
                      type="button"
                      onClick={() => handleJumpStep(idx)}
                      className={`w-full text-left px-4 py-3 flex items-start gap-3 transition-colors ${
                        isActive
                          ? 'bg-indigo-50/70 dark:bg-indigo-950/30'
                          : 'hover:bg-slate-50 dark:hover:bg-slate-800/40'
                      }`}
                    >
                      <span
                        className={`mt-0.5 text-xs font-mono tabular-nums font-semibold ${
                          isDone
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : isActive
                              ? 'text-indigo-600 dark:text-indigo-400'
                              : 'text-slate-400'
                        }`}
                      >
                        {String(idx + 1).padStart(2, '0')}
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
                          {st.stepTitle}
                        </p>
                        <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                          {isDone ? 'Completed' : isSkipped ? 'Skipped' : isActive ? 'Active step' : 'Pending'}
                        </p>
                      </div>
                      {isDone && (
                        <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5" />
                      )}
                    </button>
                  );
                })}
              </div>
            </aside>

            {/* Primary Step Card (One step at a time) */}
            {currentStep && (
              <div className="lg:col-span-8 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-6">
                <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-4">
                  <div>
                    <p className="text-xs font-mono tabular-nums text-indigo-600 dark:text-indigo-400">
                      Step {currentStep.stepNumber} of {steps.length}
                    </p>
                    <h2 className="text-xl font-bold text-slate-900 dark:text-white mt-0.5">
                      {currentStep.stepTitle}
                    </h2>
                    <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
                      <strong>Goal:</strong> {currentStep.goal}
                    </p>
                  </div>
                </div>

                {currentStep.safetyNote && (
                  <div className="p-3.5 rounded-lg border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/30 text-xs text-amber-800 dark:text-amber-300 flex items-start gap-2">
                    <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>{currentStep.safetyNote}</span>
                  </div>
                )}

                <div className="space-y-4 text-sm leading-relaxed">
                  <div>
                    <h3 className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                      1. Trainer Instruction (What to do now)
                    </h3>
                    <p className="text-slate-900 dark:text-slate-100 mt-1">
                      {currentStep.trainerInstruction}
                    </p>
                    {currentStep.filePath && (
                      <p className="text-xs font-mono text-slate-500 mt-1">
                        File: {currentStep.filePath}
                      </p>
                    )}
                  </div>

                  {currentStep.commandOrCode && (
                    <div>
                      <h3 className="text-xs font-semibold text-slate-500 dark:text-slate-400 mb-1.5">
                        2. Command or Code to Execute
                      </h3>
                      <CodeBlock
                        code={currentStep.commandOrCode}
                        language={currentStep.codeLanguage || 'bash'}
                        title={currentStep.filePath || currentStep.codeLanguage || 'Command'}
                      />
                    </div>
                  )}

                  <div className="p-4 rounded-xl bg-indigo-50/50 dark:bg-indigo-950/25 border border-indigo-200/70 dark:border-indigo-900/50 space-y-1.5">
                    <h3 className="text-xs font-semibold text-indigo-700 dark:text-indigo-300">
                      3. How to Explain This to Students
                    </h3>
                    <p className="text-slate-900 dark:text-slate-100">
                      {currentStep.speakingNote}
                    </p>
                    <p className="text-xs text-slate-600 dark:text-slate-400">
                      {currentStep.explanationForStudent}
                    </p>
                  </div>

                  <div className="grid md:grid-cols-2 gap-4">
                    <div className="p-3.5 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
                      <h3 className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                        4. Expected Result
                      </h3>
                      <p className="mt-1 text-slate-800 dark:text-slate-200">
                        {currentStep.expectedResult}
                      </p>
                    </div>
                    <div className="p-3.5 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
                      <h3 className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                        5. Verification Checkpoint
                      </h3>
                      <p className="mt-1 text-slate-800 dark:text-slate-200">
                        {currentStep.verificationInstruction}
                      </p>
                    </div>
                  </div>

                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    <strong>Next Step Preview:</strong> {currentStep.nextStepHint}
                  </p>

                  {showAlt && (
                    <div className="p-3.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs">
                      <strong>Alternative Approach:</strong> {currentStep.alternativeApproach}
                    </div>
                  )}

                  {extraExplanation && (
                    <div className="p-3.5 rounded-lg border border-indigo-200 dark:border-indigo-900 bg-indigo-50/40 dark:bg-indigo-950/20 text-xs whitespace-pre-wrap">
                      <strong>Deeper Teaching Explanation:</strong>
                      <p className="mt-1">{extraExplanation}</p>
                    </div>
                  )}

                  {askAiReply && (
                    <div className="p-3.5 rounded-lg border border-indigo-200 dark:border-indigo-900 bg-white dark:bg-slate-950 text-xs whitespace-pre-wrap">
                      <strong>Lab Coach AI Answer:</strong>
                      <p className="mt-1">{askAiReply}</p>
                    </div>
                  )}
                </div>

                {/* All 8 Required Practical Lab Controls */}
                <div className="pt-4 border-t border-slate-200 dark:border-slate-800 space-y-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      disabled={stepIndex <= 0}
                      onClick={() => handleJumpStep(stepIndex - 1)}
                      className="inline-flex items-center gap-1 px-3 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 disabled:opacity-40"
                    >
                      <ChevronLeft className="w-4 h-4" />
                      Previous Step
                    </button>
                    <button
                      type="button"
                      onClick={handleMarkStepComplete}
                      className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg bg-emerald-600 text-white hover:bg-emerald-700"
                    >
                      <CheckCircle2 className="w-4 h-4" />
                      Mark Completed
                    </button>
                    <button
                      type="button"
                      disabled={stepIndex >= steps.length - 1}
                      onClick={() => handleJumpStep(stepIndex + 1)}
                      className="inline-flex items-center gap-1 px-3 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 disabled:opacity-40"
                    >
                      Next Step
                      <ChevronRight className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={handleSkipStep}
                      className="inline-flex items-center gap-1 px-3 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700"
                    >
                      <SkipForward className="w-3.5 h-3.5" />
                      Skip Step
                    </button>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      disabled={loadingAi}
                      onClick={() =>
                        handleAskStepAi(
                          `Give me a deeper pedagogical explanation and common pitfalls for step "${currentStep.stepTitle}".`,
                          true
                        )
                      }
                      className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800"
                    >
                      <HelpCircle className="w-3.5 h-3.5" />
                      Show More Explanation
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowAlt(!showAlt)}
                      className="px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800"
                    >
                      Show Alternative Approach
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        onNavigate('troubleshooting', meeting.id, selectedTopic.id)
                      }
                      className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold rounded-lg border border-rose-200 dark:border-rose-900 text-rose-700 dark:text-rose-300 hover:bg-rose-50 dark:hover:bg-rose-950/30"
                    >
                      <AlertTriangle className="w-3.5 h-3.5" />
                      Report an Error
                    </button>
                  </div>

                  {/* Inline Ask AI for this step */}
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      if (!askAiInput.trim()) return;
                      handleAskStepAi(askAiInput.trim(), false);
                      setAskAiInput('');
                    }}
                    className="flex items-center gap-2 pt-1"
                  >
                    <input
                      type="text"
                      value={askAiInput}
                      onChange={(e) => setAskAiInput(e.target.value)}
                      placeholder="Ask AI about this practical step..."
                      className="flex-1 px-3 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                    />
                    <button
                      type="submit"
                      disabled={loadingAi}
                      className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium rounded-lg bg-indigo-600 text-white hover:bg-indigo-700 disabled:opacity-50"
                    >
                      {loadingAi ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
                      Ask AI
                    </button>
                  </form>
                </div>
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
};
