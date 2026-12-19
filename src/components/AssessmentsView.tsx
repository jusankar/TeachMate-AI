import React, { useState } from 'react';
import { Award, Loader2, Save, Sparkles, Trash2 } from 'lucide-react';
import { aiApi } from '../lib/apiClient';
import { ConfirmDialog } from './ConfirmDialog';
import type { Assessment, AssessmentPolicy, Course, Meeting } from '../types/teachmate';

interface Props {
  course: Course | null;
  meetings: Meeting[];
  assessments: Assessment[];
  onUpdateCoursePolicy: (policy: AssessmentPolicy) => Promise<void>;
  onSaveAssessment: (a: Omit<Assessment, 'ownerId' | 'courseId'>) => Promise<void>;
  onDeleteAssessment: (id: string) => Promise<void>;
}

export const AssessmentsView: React.FC<Props> = ({
  course,
  meetings,
  assessments,
  onUpdateCoursePolicy,
  onSaveAssessment,
  onDeleteAssessment,
}) => {
  const defaultPolicy: AssessmentPolicy = course?.assessmentPolicy || {
    mcqWeight: 20,
    codingWeight: 35,
    practicalWeight: 35,
    participationWeight: 10,
    passingThreshold: 70,
    notes: 'Course-specific formative assessment weights (no fixed certification imposed).',
  };

  const [policy, setPolicy] = useState<AssessmentPolicy>(defaultPolicy);
  const [assessmentType, setAssessmentType] = useState<Assessment['assessmentType']>('coding_assignment');
  const [focusTitle, setFocusTitle] = useState(meetings[0]?.title || '');
  const [scoringWeight, setScoringWeight] = useState(25);
  const [generating, setGenerating] = useState(false);
  const [policyMsg, setPolicyMsg] = useState('');
  const [pendingDelete, setPendingDelete] = useState<Assessment | null>(null);

  if (!course) {
    return (
      <div className="max-w-3xl mx-auto p-10 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-center text-sm text-slate-500">
        Select a course to configure assessment weights and generate student exercises.
      </div>
    );
  }

  const handleSavePolicy = async (e: React.FormEvent) => {
    e.preventDefault();
    await onUpdateCoursePolicy(policy);
    setPolicyMsg('Course assessment weights saved.');
    setTimeout(() => setPolicyMsg(''), 2500);
  };

  const handleGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!focusTitle.trim()) return;
    setGenerating(true);
    try {
      const payload = await aiApi.generateAssessment({
        courseTitle: course.title,
        subject: course.subject,
        topicOrMeetingTitle: focusTitle.trim(),
        assessmentType,
        toolsAndLanguages: course.toolsAndLanguages,
        difficulty: course.educationLevel,
      });
      await onSaveAssessment({
        id: '',
        meetingId: meetings[0]?.id || '',
        title: (payload.title as string) || `${focusTitle} (${assessmentType})`,
        assessmentType,
        scoringWeight,
        payload,
      });
    } finally {
      setGenerating(false);
    }
  };

  return (
    <div className="max-w-6xl mx-auto space-y-8">
      <div>
        <h1 className="text-2xl font-bold flex items-center gap-2">
          <Award className="w-5 h-5 text-indigo-600 dark:text-indigo-400" />
          Assessments & Student Understanding
        </h1>
        <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
          Configure scoring policies per course and generate coding assignments, quizzes, code-review checklists, and rubrics.
        </p>
      </div>

      {/* Configurable Course Assessment Policy */}
      <form
        onSubmit={handleSavePolicy}
        className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4"
      >
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold">Course Scoring Policy ({course.title})</h2>
          <button
            type="submit"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800"
          >
            <Save className="w-3.5 h-3.5" />
            Save Policy
          </button>
        </div>
        {policyMsg && (
          <p className="text-xs text-emerald-600 dark:text-emerald-400">{policyMsg}</p>
        )}
        <div className="grid grid-cols-2 md:grid-cols-5 gap-3 text-xs">
          {[
            { key: 'mcqWeight', label: 'Quizzes / MCQ %' },
            { key: 'codingWeight', label: 'Coding Tasks %' },
            { key: 'practicalWeight', label: 'Practical Labs %' },
            { key: 'participationWeight', label: 'Oral / Participation %' },
            { key: 'passingThreshold', label: 'Mastery Target %' },
          ].map((item) => (
            <div key={item.key}>
              <label className="block text-slate-500 mb-1">{item.label}</label>
              <input
                type="number"
                min={0}
                max={100}
                value={policy[item.key as keyof AssessmentPolicy] as number}
                onChange={(e) =>
                  setPolicy({
                    ...policy,
                    [item.key]: Math.max(0, Math.min(100, Number(e.target.value))),
                  })
                }
                className="w-full px-2.5 py-1.5 font-mono tabular-nums rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            </div>
          ))}
        </div>
      </form>

      {/* Assessment Generator */}
      <form
        onSubmit={handleGenerate}
        className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 flex flex-wrap items-end gap-3"
      >
        <div className="flex-1 min-w-[200px]">
          <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
            Topic or Meeting Focus
          </label>
          <input
            type="text"
            required
            value={focusTitle}
            onChange={(e) => setFocusTitle(e.target.value)}
            placeholder="e.g. FastAPI CRUD & Pydantic validation"
            className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
          />
        </div>
        <div>
          <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
            Assessment Type
          </label>
          <select
            value={assessmentType}
            onChange={(e) => setAssessmentType(e.target.value as Assessment['assessmentType'])}
            className="px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
          >
            <option value="coding_assignment">Coding Assignment (I/O, Tests, Edge Cases)</option>
            <option value="mcq">Multiple-Choice Quiz</option>
            <option value="knowledge_check">Knowledge Check / Oral Questions</option>
            <option value="practical_assignment">Practical Assignment</option>
            <option value="homework">Homework</option>
            <option value="code_review_checklist">Code Review Checklist</option>
            <option value="rubric">Project Evaluation Rubric</option>
          </select>
        </div>
        <div className="w-24">
          <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
            Weight %
          </label>
          <input
            type="number"
            min={0}
            max={100}
            value={scoringWeight}
            onChange={(e) => setScoringWeight(Number(e.target.value))}
            className="w-full px-3 py-2 text-sm font-mono tabular-nums rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
          />
        </div>
        <button
          type="submit"
          disabled={generating}
          className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-semibold rounded-lg bg-indigo-600 text-white hover:bg-indigo-700 disabled:opacity-60"
        >
          {generating ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
          {generating ? 'Generating...' : 'Generate Assessment'}
        </button>
      </form>

      {/* Assessment Cards */}
      <div className="space-y-4">
        {assessments.map((asm) => {
          const p = asm.payload as {
            instructions?: string;
            questions?: Array<{
              prompt: string;
              options?: string[];
              correctAnswer: string;
              explanation: string;
            }>;
            programmingSpec?: {
              problemStatement: string;
              inputOutputExamples: string[];
              constraints: string[];
              testCases: string[];
              edgeCases: string[];
              evaluationCriteria: string[];
              trainerSolutionExplanation: string;
            };
            rubricOrChecklist?: Array<{
              criterion: string;
              weightPoints: number;
              expectations: string;
            }>;
          };
          return (
            <div
              key={asm.id}
              className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4 text-sm"
            >
              <div className="flex items-start justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-3">
                <div>
                  <span className="text-xs text-slate-500 capitalize">
                    {asm.assessmentType.replace(/_/g, ' ')} · Weight {asm.scoringWeight}%
                  </span>
                  <h3 className="text-base font-bold text-slate-900 dark:text-white mt-0.5">
                    {asm.title}
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setPendingDelete(asm)}
                  className="p-1.5 text-slate-400 hover:text-rose-600"
                  title="Delete Assessment"
                  aria-label={`Delete ${asm.title}`}
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>

              {p.instructions && <p className="text-slate-600 dark:text-slate-300">{p.instructions}</p>}

              {p.questions && p.questions.length > 0 && (
                <div className="space-y-3">
                  {p.questions.map((q, i) => (
                    <div
                      key={i}
                      className="p-3.5 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-1.5"
                    >
                      <p className="font-semibold">
                        Q{i + 1}. {q.prompt}
                      </p>
                      {q.options && q.options.length > 0 && (
                        <ul className="list-disc pl-5 text-xs text-slate-600 dark:text-slate-400">
                          {q.options.map((opt, oi) => (
                            <li key={oi}>{opt}</li>
                          ))}
                        </ul>
                      )}
                      <p className="text-xs text-emerald-700 dark:text-emerald-400">
                        <strong>Answer:</strong> {q.correctAnswer} — {q.explanation}
                      </p>
                    </div>
                  ))}
                </div>
              )}

              {p.programmingSpec && (
                <div className="space-y-3">
                  <p>
                    <strong>Problem:</strong> {p.programmingSpec.problemStatement}
                  </p>
                  <div className="grid md:grid-cols-2 gap-4 text-xs">
                    <div>
                      <strong>I/O Examples:</strong>
                      <ul className="list-disc pl-4 mt-1 space-y-0.5">
                        {p.programmingSpec.inputOutputExamples.map((x, i) => (
                          <li key={i}>{x}</li>
                        ))}
                      </ul>
                    </div>
                    <div>
                      <strong>Test & Edge Cases:</strong>
                      <ul className="list-disc pl-4 mt-1 space-y-0.5">
                        {[...p.programmingSpec.testCases, ...p.programmingSpec.edgeCases].map(
                          (x, i) => (
                            <li key={i}>{x}</li>
                          )
                        )}
                      </ul>
                    </div>
                  </div>
                  <div className="p-3 rounded-lg bg-indigo-50/50 dark:bg-indigo-950/20 border border-indigo-200/70 dark:border-indigo-900/50 text-xs">
                    <strong>Trainer Solution Explanation:</strong>{' '}
                    {p.programmingSpec.trainerSolutionExplanation}
                  </div>
                </div>
              )}

              {p.rubricOrChecklist && p.rubricOrChecklist.length > 0 && (
                <div className="divide-y divide-slate-200 dark:divide-slate-800">
                  {p.rubricOrChecklist.map((r, i) => (
                    <div key={i} className="py-2 flex items-start justify-between gap-4 text-xs">
                      <div>
                        <p className="font-semibold">{r.criterion}</p>
                        <p className="text-slate-600 dark:text-slate-400">{r.expectations}</p>
                      </div>
                      <span className="font-mono tabular-nums shrink-0">{r.weightPoints} pts</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          );
        })}
      </div>

      <ConfirmDialog
        open={Boolean(pendingDelete)}
        title="Delete Assessment?"
        description={
          pendingDelete
            ? `Are you sure you want to delete "${pendingDelete.title}"? This assessment and its questions or rubric will be permanently removed.`
            : ''
        }
        confirmLabel="Delete Assessment"
        onCancel={() => setPendingDelete(null)}
        onConfirm={async () => {
          if (!pendingDelete) return;
          await onDeleteAssessment(pendingDelete.id);
          setPendingDelete(null);
        }}
      />
    </div>
  );
};
