import React, { useState } from 'react';
import {
  CheckCircle2,
  Edit3,
  FlaskConical,
  Loader2,
  Play,
  Plus,
  RefreshCw,
  Save,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { aiApi } from '../lib/apiClient';
import { CodeBlock } from './CodeBlock';
import { ConfirmDialog } from './ConfirmDialog';
import { DiagramRenderer } from './DiagramRenderer';
import { MeetingPresentationPanel } from './MeetingPresentationPanel';
import type {
  AppScreen,
  Course,
  Meeting,
  MeetingPresentation,
  ProjectContext,
  ReferenceDoc,
  Topic,
  UserProfile,
} from '../types/teachmate';

interface Props {
  course: Course | null;
  meetings: Meeting[];
  activeMeetingId: string | null;
  topics: Topic[];
  presentations: MeetingPresentation[];
  profile: UserProfile | null;
  projectContext: ProjectContext | null;
  referenceDocs: ReferenceDoc[];
  onSelectMeeting: (meetingId: string) => void;
  onSaveMeeting: (m: Omit<Meeting, 'ownerId' | 'courseId'>) => Promise<Meeting>;
  onSaveTopic: (t: Omit<Topic, 'ownerId' | 'courseId'>) => Promise<Topic>;
  onDeleteTopic: (topicId: string) => Promise<void>;
  onSavePresentation: (
    meetingId: string,
    deck: Omit<MeetingPresentation, 'id' | 'ownerId' | 'courseId' | 'meetingId'>
  ) => Promise<MeetingPresentation>;
  onNavigate: (screen: AppScreen, meetingId?: string, topicId?: string) => void;
}

export const MeetingPrepView: React.FC<Props> = ({
  course,
  meetings,
  activeMeetingId,
  topics,
  presentations,
  profile,
  projectContext,
  referenceDocs,
  onSelectMeeting,
  onSaveMeeting,
  onSaveTopic,
  onDeleteTopic,
  onSavePresentation,
  onNavigate,
}) => {
  const meeting = meetings.find((m) => m.id === activeMeetingId) || meetings[0] || null;
  const mtgTopics = meeting
    ? topics.filter((t) => t.meetingId === meeting.id).sort((a, b) => a.orderIndex - b.orderIndex)
    : [];

  const [trainerNotesDraft, setTrainerNotesDraft] = useState(meeting?.trainerNotes || '');
  const [recapDraft, setRecapDraft] = useState(meeting?.recapFromPrevious || '');
  const [notesSavedMsg, setNotesSavedMsg] = useState('');
  const [editingTopicId, setEditingTopicId] = useState<string | null>(null);
  const [scriptDraft, setScriptDraft] = useState('');
  const [introDraft, setIntroDraft] = useState('');
  const [generatingTopicId, setGeneratingTopicId] = useState<string | null>(null);
  const [newTopicTitle, setNewTopicTitle] = useState('');
  const [newTopicDuration, setNewTopicDuration] = useState(20);
  const [previewAll, setPreviewAll] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pendingDeleteTopic, setPendingDeleteTopic] = useState<Topic | null>(null);

  if (!course || !meeting) {
    return (
      <div className="max-w-3xl mx-auto p-10 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-center space-y-3">
        <p className="text-sm text-slate-600 dark:text-slate-400">
          Select a course and meeting to enter Meeting Preparation Mode.
        </p>
        <button
          type="button"
          onClick={() => onNavigate('curriculum_builder')}
          className="px-4 py-2 text-sm font-medium rounded-lg bg-indigo-600 text-white hover:bg-indigo-700"
        >
          Go to Curriculum Builder
        </button>
      </div>
    );
  }

  const syncMeetingDrafts = (m: Meeting) => {
    setTrainerNotesDraft(m.trainerNotes || '');
    setRecapDraft(m.recapFromPrevious || '');
  };

  const handleSaveMeetingMeta = async (markReady?: boolean) => {
    const nextReady = markReady !== undefined ? markReady : meeting.isReady;
    await onSaveMeeting({
      ...meeting,
      trainerNotes: trainerNotesDraft,
      recapFromPrevious: recapDraft,
      isReady: nextReady,
      status: nextReady && meeting.status === 'draft' ? 'ready' : meeting.status,
    });
    setNotesSavedMsg(nextReady ? 'Meeting marked ready for teaching.' : 'Preparation notes saved.');
    setTimeout(() => setNotesSavedMsg(''), 2500);
  };

  const handleRegenerateTopic = async (topic: Topic) => {
    setGeneratingTopicId(topic.id);
    setError(null);
    try {
      const res = await aiApi.generateTopicContent({
        courseTitle: course.title,
        subject: course.subject,
        educationLevel: course.educationLevel,
        toolsAndLanguages: course.toolsAndLanguages,
        teachingApproach: course.teachingApproach,
        meetingTitle: meeting.title,
        topicTitle: topic.title,
        topicType: topic.topicType,
        durationMinutes: topic.durationMinutes,
        trainerProfile: profile
          ? {
              displayName: profile.displayName,
              headline: profile.headline,
              experienceSummary: profile.experienceSummary,
            }
          : undefined,
        projectContextSummary: projectContext
          ? `${projectContext.projectName}: Completed [${(projectContext.completedFeatures || []).join(', ')}]`
          : undefined,
        referenceDocsSummary: referenceDocs
          .map((d) => `${d.title}: ${d.content.slice(0, 500)}`)
          .join('\n'),
        includePracticalActivity:
          topic.topicType === 'practical' || topic.topicType === 'mixed',
      });

      await onSaveTopic({
        ...topic,
        sections: res.sections,
        practicalActivity: res.hasPracticalActivity
          ? res.practicalActivity
          : topic.practicalActivity,
        isApproved: true,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to generate teaching content.');
    } finally {
      setGeneratingTopicId(null);
    }
  };

  const handleSaveInlineEdit = async (topic: Topic) => {
    if (!topic.sections) return;
    await onSaveTopic({
      ...topic,
      sections: {
        ...topic.sections,
        conversationalNotes: {
          ...topic.sections.conversationalNotes,
          coreScript: scriptDraft,
        },
        topicIntroduction: {
          ...topic.sections.topicIntroduction,
          whatIsIt: introDraft,
        },
      },
      isApproved: true,
    });
    setEditingTopicId(null);
  };

  const handleAddTopic = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTopicTitle.trim()) return;
    await onSaveTopic({
      id: '',
      meetingId: meeting.id,
      orderIndex: mtgTopics.length,
      title: newTopicTitle.trim(),
      durationMinutes: Math.max(5, Number(newTopicDuration) || 20),
      topicType: 'mixed',
      isEssential: true,
      isApproved: false,
    });
    setNewTopicTitle('');
  };

  const totalTopicMinutes = mtgTopics.reduce((acc, t) => acc + t.durationMinutes, 0);

  return (
    <div className="max-w-5xl mx-auto space-y-6">
      {/* Header & Meeting Switcher */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-1">
            <p className="text-xs font-medium text-indigo-600 dark:text-indigo-400">
              Meeting Preparation Mode · {course.title}
            </p>
            <div className="flex flex-wrap items-center gap-3">
              <select
                value={meeting.id}
                onChange={(e) => {
                  const found = meetings.find((m) => m.id === e.target.value);
                  onSelectMeeting(e.target.value);
                  if (found) syncMeetingDrafts(found);
                }}
                className="px-3 py-1.5 text-base font-semibold rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
              >
                {meetings.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.title}
                  </option>
                ))}
              </select>
              <span className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
                Topics: {totalTopicMinutes}m / Meeting: {meeting.durationMinutes}m
              </span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setPreviewAll(!previewAll)}
              className="px-3 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              {previewAll ? 'Editing View' : 'Preview Full Script'}
            </button>
            <button
              type="button"
              onClick={() => handleSaveMeetingMeta(!meeting.isReady)}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg border transition-colors ${
                meeting.isReady
                  ? 'border-emerald-300 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/30 text-emerald-700 dark:text-emerald-300'
                  : 'border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800'
              }`}
            >
              <CheckCircle2 className="w-4 h-4" />
              {meeting.isReady ? 'Marked Ready' : 'Mark Ready for Teaching'}
            </button>
            <button
              type="button"
              onClick={() => onNavigate('live_workspace', meeting.id)}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg bg-indigo-600 text-white hover:bg-indigo-700 transition-colors"
            >
              <Play className="w-4 h-4" />
              Start Live Teaching
            </button>
          </div>
        </div>

        {notesSavedMsg && (
          <p className="text-xs font-medium text-emerald-600 dark:text-emerald-400">
            {notesSavedMsg}
          </p>
        )}

        {!previewAll && (
          <div className="grid md:grid-cols-2 gap-4 pt-2 border-t border-slate-200 dark:border-slate-800">
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                Previous Meeting Recap
              </label>
              <textarea
                rows={2}
                value={recapDraft}
                onChange={(e) => setRecapDraft(e.target.value)}
                placeholder="Key concepts from last session to recap at the start..."
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            </div>
            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="text-xs font-medium text-slate-600 dark:text-slate-300">
                  Private Trainer Notes (never shared with students)
                </label>
                <button
                  type="button"
                  onClick={() => handleSaveMeetingMeta()}
                  className="inline-flex items-center gap-1 text-xs font-medium text-indigo-600 dark:text-indigo-400 hover:underline"
                >
                  <Save className="w-3.5 h-3.5" />
                  Save Notes
                </button>
              </div>
              <textarea
                rows={2}
                value={trainerNotesDraft}
                onChange={(e) => setTrainerNotesDraft(e.target.value)}
                placeholder="Reminders, pacing cues, students to check in with..."
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            </div>
          </div>
        )}
      </div>

      {error && (
        <div className="p-4 rounded-xl border border-rose-200 dark:border-rose-900 bg-rose-50 dark:bg-rose-950/40 text-sm text-rose-700 dark:text-rose-300">
          {error}
        </div>
      )}

      {/* Student-Facing PowerPoint (.pptx / .pdf) Export */}
      <MeetingPresentationPanel
        course={course}
        meeting={meeting}
        topics={topics}
        presentation={presentations.find((p) => p.meetingId === meeting.id) || null}
        variant="full"
        onSavePresentation={onSavePresentation}
      />

      {/* Topics Reading & Editing Flow */}
      <div className="space-y-6">
        {mtgTopics.map((topic, index) => {
          const sec = topic.sections;
          const isEditing = editingTopicId === topic.id;

          return (
            <article
              key={topic.id}
              className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden"
            >
              <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                    <span className="font-mono tabular-nums">Topic {index + 1}</span>
                    <span aria-hidden="true">·</span>
                    <span className="capitalize">{topic.topicType}</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono tabular-nums">{topic.durationMinutes} min</span>
                    <span aria-hidden="true">·</span>
                    <span>{topic.isApproved ? 'Approved' : 'Draft'}</span>
                  </div>
                  <h2 className="text-lg font-bold text-slate-900 dark:text-white mt-0.5">
                    {topic.title}
                  </h2>
                </div>

                {!previewAll && (
                  <div className="flex flex-wrap items-center gap-2">
                    <input
                      type="number"
                      min={1}
                      max={480}
                      value={topic.durationMinutes}
                      onChange={(e) =>
                        onSaveTopic({
                          ...topic,
                          durationMinutes: Math.max(1, Number(e.target.value) || 5),
                        })
                      }
                      className="w-16 px-2 py-1 text-xs font-mono tabular-nums rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                      title="Adjust Duration (min)"
                    />
                    {sec && (
                      <button
                        type="button"
                        onClick={() => {
                          if (isEditing) {
                            setEditingTopicId(null);
                          } else {
                            setEditingTopicId(topic.id);
                            setScriptDraft(sec.conversationalNotes.coreScript);
                            setIntroDraft(sec.topicIntroduction.whatIsIt);
                          }
                        }}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                        {isEditing ? 'Cancel Edit' : 'Edit'}
                      </button>
                    )}
                    <button
                      type="button"
                      disabled={generatingTopicId === topic.id}
                      onClick={() => handleRegenerateTopic(topic)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-50"
                    >
                      {generatingTopicId === topic.id ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <RefreshCw className="w-3.5 h-3.5" />
                      )}
                      {sec ? 'Regenerate Section' : 'Generate Content'}
                    </button>
                    {topic.practicalActivity && (
                      <button
                        type="button"
                        onClick={() => onNavigate('lab_coach', meeting.id, topic.id)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-lg text-indigo-600 dark:text-indigo-400 border border-indigo-200 dark:border-indigo-900 hover:bg-indigo-50 dark:hover:bg-indigo-950/30"
                      >
                        <FlaskConical className="w-3.5 h-3.5" />
                        Review Lab ({topic.practicalActivity.steps.length} steps)
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setPendingDeleteTopic(topic)}
                      className="p-1.5 text-slate-400 hover:text-rose-600"
                      title="Delete Topic"
                      aria-label={`Delete ${topic.title}`}
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                )}
              </div>

              {!sec ? (
                <div className="p-6 text-center space-y-3">
                  <p className="text-sm text-slate-500 dark:text-slate-400">
                    Detailed teaching notes have not been generated for this topic yet.
                  </p>
                  <button
                    type="button"
                    disabled={generatingTopicId === topic.id}
                    onClick={() => handleRegenerateTopic(topic)}
                    className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-lg bg-indigo-600 text-white hover:bg-indigo-700 disabled:opacity-50"
                  >
                    {generatingTopicId === topic.id ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <Sparkles className="w-4 h-4" />
                    )}
                    Generate Sections A–H & Practical Notes
                  </button>
                </div>
              ) : (
                <div className="p-6 space-y-6 text-sm leading-relaxed">
                  {isEditing && (
                    <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-3">
                      <div>
                        <label className="block text-xs font-medium mb-1">
                          Topic Introduction (What is the concept?)
                        </label>
                        <textarea
                          rows={2}
                          value={introDraft}
                          onChange={(e) => setIntroDraft(e.target.value)}
                          className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-medium mb-1">
                          Conversational Speaking Script
                        </label>
                        <textarea
                          rows={4}
                          value={scriptDraft}
                          onChange={(e) => setScriptDraft(e.target.value)}
                          className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
                        />
                      </div>
                      <button
                        type="button"
                        onClick={() => handleSaveInlineEdit(topic)}
                        className="inline-flex items-center gap-1.5 px-4 py-1.5 text-xs font-medium rounded-lg bg-indigo-600 text-white hover:bg-indigo-700"
                      >
                        <Save className="w-3.5 h-3.5" />
                        Save Approved Edits
                      </button>
                    </div>
                  )}

                  {/* D. Conversational Speaking Notes First for Trainer Readability */}
                  <section className="p-4 rounded-xl bg-indigo-50/50 dark:bg-indigo-950/20 border border-indigo-200/70 dark:border-indigo-900/50 space-y-2">
                    <h3 className="text-xs font-semibold text-indigo-700 dark:text-indigo-300">
                      D. Conversational Speaking Notes
                    </h3>
                    <p className="text-slate-800 dark:text-slate-200">
                      {sec.conversationalNotes.naturalIntro}
                    </p>
                    <p className="text-slate-800 dark:text-slate-200">
                      {sec.conversationalNotes.coreScript}
                    </p>
                    <p className="text-slate-700 dark:text-slate-300 italic">
                      Analogy: {sec.conversationalNotes.realWorldAnalogyScript}
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Transition: {sec.conversationalNotes.transitionToNext}
                    </p>
                  </section>

                  {/* A & B. Trainer & Topic Introduction */}
                  <div className="grid md:grid-cols-2 gap-6">
                    <section className="space-y-2">
                      <h3 className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                        A. Trainer Introduction
                      </h3>
                      <p>{sec.trainerIntroduction.professionalIntro}</p>
                      <p className="text-slate-600 dark:text-slate-400">
                        {sec.trainerIntroduction.experienceHook}
                      </p>
                    </section>
                    <section className="space-y-2">
                      <h3 className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                        B. Topic Introduction
                      </h3>
                      <p>{sec.topicIntroduction.whatIsIt}</p>
                      <p className="text-slate-600 dark:text-slate-400">
                        <strong>Why required:</strong> {sec.topicIntroduction.whyRequired}
                      </p>
                    </section>
                  </div>

                  {/* C. Detailed Theory */}
                  <section className="space-y-2 pt-4 border-t border-slate-200 dark:border-slate-800">
                    <h3 className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                      C. Detailed Theory
                    </h3>
                    <p>{sec.detailedTheory.explanation}</p>
                    {sec.detailedTheory.misconceptions.length > 0 && (
                      <p className="text-xs text-amber-700 dark:text-amber-300">
                        Common Misconception: {sec.detailedTheory.misconceptions.join(' · ')}
                      </p>
                    )}
                  </section>

                  {/* E. Practical Examples */}
                  {sec.practicalExamples && sec.practicalExamples.length > 0 && (
                    <section className="space-y-3 pt-4 border-t border-slate-200 dark:border-slate-800">
                      <h3 className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                        E. Practical Examples
                      </h3>
                      {sec.practicalExamples.map((ex, i) => (
                        <div key={i} className="space-y-2">
                          <p className="font-semibold text-slate-900 dark:text-white">
                            {ex.title} — {ex.scenario}
                          </p>
                          <CodeBlock code={ex.code} language={ex.language} title={ex.title} />
                          <div className="text-xs text-slate-600 dark:text-slate-400 space-y-1">
                            <span className="font-medium">Expected Output:</span>
                            <pre className="font-mono whitespace-pre-wrap bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg px-3 py-2 text-slate-700 dark:text-slate-300">
                              {ex.expectedOutput}
                            </pre>
                          </div>
                        </div>
                      ))}
                    </section>
                  )}

                  {/* F. Visual Explanations */}
                  {sec.visualExplanations && sec.visualExplanations.length > 0 && (
                    <section className="space-y-3 pt-4 border-t border-slate-200 dark:border-slate-800">
                      <h3 className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                        F. Visual Explanations
                      </h3>
                      <div className="space-y-4">
                        {sec.visualExplanations.map((diag, i) => (
                          <DiagramRenderer key={i} diagram={diag} />
                        ))}
                      </div>
                    </section>
                  )}

                  {/* G & H. Student Interaction & Summary */}
                  <div className="grid md:grid-cols-2 gap-6 pt-4 border-t border-slate-200 dark:border-slate-800">
                    <section className="space-y-1.5">
                      <h3 className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                        G. Student Interaction
                      </h3>
                      <ul className="list-disc pl-5 space-y-1 text-slate-700 dark:text-slate-300">
                        {sec.studentInteraction.questionsToAsk.map((q, i) => (
                          <li key={i}>{q}</li>
                        ))}
                      </ul>
                    </section>
                    <section className="space-y-1.5">
                      <h3 className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                        H. Summary & Takeaways
                      </h3>
                      <ul className="list-disc pl-5 space-y-1 text-slate-700 dark:text-slate-300">
                        {sec.summary.keyTakeaways.map((k, i) => (
                          <li key={i}>{k}</li>
                        ))}
                      </ul>
                    </section>
                  </div>
                </div>
              )}
            </article>
          );
        })}
      </div>

      {/* Add Topic Quick Form */}
      {!previewAll && (
        <form
          onSubmit={handleAddTopic}
          className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex flex-wrap items-center gap-3"
        >
          <input
            type="text"
            value={newTopicTitle}
            onChange={(e) => setNewTopicTitle(e.target.value)}
            placeholder="Add another topic to this meeting..."
            className="flex-1 min-w-[220px] px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
          />
          <input
            type="number"
            min={5}
            max={240}
            value={newTopicDuration}
            onChange={(e) => setNewTopicDuration(Number(e.target.value))}
            className="w-20 px-2.5 py-2 text-sm font-mono tabular-nums rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
          />
          <button
            type="submit"
            className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900"
          >
            <Plus className="w-4 h-4" />
            Add Topic
          </button>
        </form>
      )}

      <ConfirmDialog
        open={Boolean(pendingDeleteTopic)}
        title="Delete Topic?"
        description={
          pendingDeleteTopic
            ? `Are you sure you want to delete "${pendingDeleteTopic.title}"?${
                pendingDeleteTopic.sections
                  ? ' All teaching notes, code examples, and practical lab steps for this topic will be permanently removed.'
                  : ''
              }`
            : ''
        }
        confirmLabel="Delete Topic"
        onCancel={() => setPendingDeleteTopic(null)}
        onConfirm={async () => {
          if (!pendingDeleteTopic) return;
          await onDeleteTopic(pendingDeleteTopic.id);
          setPendingDeleteTopic(null);
        }}
      />
    </div>
  );
};
