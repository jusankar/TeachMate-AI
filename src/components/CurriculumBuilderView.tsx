import React, { useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  CheckCircle2,
  Loader2,
  Play,
  Plus,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { aiApi } from '../lib/apiClient';
import { ConfirmDialog } from './ConfirmDialog';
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

interface BuilderProps {
  course: Course | null;
  meetings: Meeting[];
  topics: Topic[];
  presentations: MeetingPresentation[];
  profile: UserProfile | null;
  projectContext: ProjectContext | null;
  referenceDocs: ReferenceDoc[];
  onSaveMeeting: (m: Omit<Meeting, 'ownerId' | 'courseId'>) => Promise<Meeting>;
  onDeleteMeeting: (meetingId: string) => Promise<void>;
  onSaveTopic: (t: Omit<Topic, 'ownerId' | 'courseId'>) => Promise<Topic>;
  onDeleteTopic: (topicId: string) => Promise<void>;
  onSavePresentation: (
    meetingId: string,
    deck: Omit<MeetingPresentation, 'id' | 'ownerId' | 'courseId' | 'meetingId'>
  ) => Promise<MeetingPresentation>;
  onNavigate: (screen: AppScreen, meetingId?: string) => void;
}

export const CurriculumBuilderView: React.FC<BuilderProps> = ({
  course,
  meetings,
  topics,
  presentations,
  profile,
  projectContext,
  referenceDocs,
  onSaveMeeting,
  onDeleteMeeting,
  onSaveTopic,
  onDeleteTopic,
  onSavePresentation,
  onNavigate,
}) => {
  const [newMeetingTitle, setNewMeetingTitle] = useState('');
  const [newMeetingDuration, setNewMeetingDuration] = useState(90);
  const [addingTopicFor, setAddingTopicFor] = useState<string | null>(null);
  const [newTopicTitle, setNewTopicTitle] = useState('');
  const [newTopicDuration, setNewTopicDuration] = useState(20);
  const [newTopicType, setNewTopicType] = useState<Topic['topicType']>('mixed');
  const [generatingTopicId, setGeneratingTopicId] = useState<string | null>(null);
  const [generatingMeetingId, setGeneratingMeetingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pendingDelete, setPendingDelete] = useState<
    | { kind: 'meeting'; meeting: Meeting; topicCount: number }
    | { kind: 'topic'; topic: Topic }
    | null
  >(null);

  if (!course) {
    return (
      <div className="max-w-3xl mx-auto p-10 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-center space-y-3">
        <p className="text-sm text-slate-600 dark:text-slate-400">
          Select or create a course to open the Curriculum Builder.
        </p>
        <button
          type="button"
          onClick={() => onNavigate('create_course')}
          className="px-4 py-2 text-sm font-medium rounded-lg bg-indigo-600 text-white hover:bg-indigo-700"
        >
          Create Course
        </button>
      </div>
    );
  }

  const handleAddMeeting = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newMeetingTitle.trim()) return;
    await onSaveMeeting({
      id: '',
      moduleTitle: course.modules?.[0]?.title || 'Course Session',
      orderIndex: meetings.length,
      title: newMeetingTitle.trim(),
      objective: 'Trainer-added session',
      durationMinutes: Math.max(10, Number(newMeetingDuration) || 60),
      status: 'draft',
      isReady: false,
    });
    setNewMeetingTitle('');
  };

  const handleAddTopic = async (meetingId: string) => {
    if (!newTopicTitle.trim()) return;
    const mtgTopics = topics.filter((t) => t.meetingId === meetingId);
    await onSaveTopic({
      id: '',
      meetingId,
      orderIndex: mtgTopics.length,
      title: newTopicTitle.trim(),
      durationMinutes: Math.max(5, Number(newTopicDuration) || 20),
      topicType: newTopicType,
      isEssential: true,
      isApproved: false,
    });
    setNewTopicTitle('');
    setAddingTopicFor(null);
  };

  const moveTopic = async (meetingTopics: Topic[], idx: number, dir: -1 | 1) => {
    const targetIdx = idx + dir;
    if (targetIdx < 0 || targetIdx >= meetingTopics.length) return;
    const a = meetingTopics[idx];
    const b = meetingTopics[targetIdx];
    await Promise.all([
      onSaveTopic({ ...a, orderIndex: targetIdx }),
      onSaveTopic({ ...b, orderIndex: idx }),
    ]);
  };

  const generateTopicMaterial = async (meeting: Meeting, topic: Topic) => {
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
          ? `${projectContext.projectName}: Completed [${(projectContext.completedFeatures || []).join(', ')}], Pending [${(projectContext.pendingFeatures || []).join(', ')}]`
          : undefined,
        referenceDocsSummary: referenceDocs
          .map((d) => `${d.title}: ${d.content.slice(0, 600)}`)
          .join('\n'),
        includePracticalActivity:
          topic.topicType === 'practical' || topic.topicType === 'mixed',
      });

      await onSaveTopic({
        ...topic,
        sections: res.sections,
        practicalActivity: res.hasPracticalActivity ? res.practicalActivity : topic.practicalActivity,
        isApproved: true,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to generate topic material.');
    } finally {
      setGeneratingTopicId(null);
    }
  };

  const generateEntireMeeting = async (meeting: Meeting) => {
    const mtgTopics = topics
      .filter((t) => t.meetingId === meeting.id)
      .sort((a, b) => a.orderIndex - b.orderIndex);
    setGeneratingMeetingId(meeting.id);
    setError(null);
    try {
      for (const t of mtgTopics) {
        if (!t.sections) {
          await generateTopicMaterial(meeting, t);
        }
      }
    } finally {
      setGeneratingMeetingId(null);
    }
  };

  return (
    <div className="max-w-6xl mx-auto space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold">Curriculum Builder</h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
            {course.title} · Review, reorder, adjust topic durations, and generate meeting-wise teaching materials.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => onNavigate('course_preview')}
            className="px-3.5 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800"
          >
            Course Preview
          </button>
        </div>
      </div>

      {error && (
        <div className="p-4 rounded-xl border border-rose-200 dark:border-rose-900 bg-rose-50 dark:bg-rose-950/40 text-sm text-rose-700 dark:text-rose-300">
          {error}
        </div>
      )}

      <div className="space-y-4">
        {meetings.map((meeting) => {
          const mtgTopics = topics
            .filter((t) => t.meetingId === meeting.id)
            .sort((a, b) => a.orderIndex - b.orderIndex);
          const plannedMins = mtgTopics.reduce((sum, t) => sum + t.durationMinutes, 0);
          const generatedCount = mtgTopics.filter((t) => Boolean(t.sections)).length;

          return (
            <div
              key={meeting.id}
              className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden"
            >
              <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-4">
                <div className="space-y-1">
                  <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                    <span>{meeting.moduleTitle || 'Module'}</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono tabular-nums">
                      Planned {plannedMins} / {meeting.durationMinutes} min
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="tabular-nums">
                      Content ready: {generatedCount}/{mtgTopics.length}
                    </span>
                  </div>
                  <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                    {meeting.title}
                  </h2>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={generatingMeetingId === meeting.id}
                    onClick={() => generateEntireMeeting(meeting)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-indigo-200 dark:border-indigo-800 text-indigo-700 dark:text-indigo-300 hover:bg-indigo-50 dark:hover:bg-indigo-950/40 disabled:opacity-50"
                  >
                    {generatingMeetingId === meeting.id ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Sparkles className="w-3.5 h-3.5" />
                    )}
                    Generate All Materials
                  </button>
                  <button
                    type="button"
                    onClick={() => onNavigate('meeting_prep', meeting.id)}
                    className="px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800"
                  >
                    Prepare Meeting
                  </button>
                  <button
                    type="button"
                    onClick={() => onNavigate('live_workspace', meeting.id)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg bg-indigo-600 text-white hover:bg-indigo-700"
                  >
                    <Play className="w-3.5 h-3.5" />
                    Live Mode
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setPendingDelete({ kind: 'meeting', meeting, topicCount: mtgTopics.length })
                    }
                    className="p-1.5 text-slate-400 hover:text-rose-600 rounded"
                    title="Delete Meeting"
                    aria-label={`Delete ${meeting.title}`}
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
                <div className="w-full pt-2 border-t border-slate-100 dark:border-slate-800/80">
                  <MeetingPresentationPanel
                    course={course}
                    meeting={meeting}
                    topics={topics}
                    presentation={presentations.find((p) => p.meetingId === meeting.id) || null}
                    variant="compact"
                    onSavePresentation={onSavePresentation}
                  />
                </div>
              </div>

              <div className="divide-y divide-slate-200 dark:divide-slate-800">
                {mtgTopics.map((topic, idx) => (
                  <div
                    key={topic.id}
                    className="px-5 py-3 flex flex-wrap items-center justify-between gap-3 hover:bg-slate-50/70 dark:hover:bg-slate-800/30"
                  >
                    <div className="flex items-center gap-3 min-w-0 flex-1">
                      <div className="flex flex-col">
                        <button
                          type="button"
                          disabled={idx === 0}
                          onClick={() => moveTopic(mtgTopics, idx, -1)}
                          className="text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 disabled:opacity-30"
                          title="Move Up"
                        >
                          <ArrowUp className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          disabled={idx === mtgTopics.length - 1}
                          onClick={() => moveTopic(mtgTopics, idx, 1)}
                          className="text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 disabled:opacity-30"
                          title="Move Down"
                        >
                          <ArrowDown className="w-3.5 h-3.5" />
                        </button>
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate">
                            {topic.title}
                          </span>
                          {topic.sections && (
                            <span title="Teaching material generated" className="inline-flex shrink-0">
                              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-slate-500 dark:text-slate-400">
                          {topic.topicType} · {topic.isEssential ? 'Essential' : 'Optional'}
                          {topic.practicalActivity ? ' · Includes Lab Coach Steps' : ''}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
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
                        className="w-16 px-2 py-1 text-xs font-mono tabular-nums text-right rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                        title="Minutes"
                      />
                      <span className="text-xs text-slate-400">min</span>
                      <button
                        type="button"
                        onClick={() =>
                          onSaveTopic({ ...topic, isEssential: !topic.isEssential })
                        }
                        className="px-2 py-1 text-xs rounded border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800"
                      >
                        {topic.isEssential ? 'Essential' : 'Optional'}
                      </button>
                      <button
                        type="button"
                        disabled={generatingTopicId === topic.id}
                        onClick={() => generateTopicMaterial(meeting, topic)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-50"
                      >
                        {generatingTopicId === topic.id ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <Sparkles className="w-3.5 h-3.5 text-indigo-500" />
                        )}
                        {topic.sections ? 'Regenerate' : 'Generate Notes'}
                      </button>
                      <button
                        type="button"
                        onClick={() => setPendingDelete({ kind: 'topic', topic })}
                        className="p-1 text-slate-400 hover:text-rose-600"
                        title="Delete Topic"
                        aria-label={`Delete ${topic.title}`}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}

                {addingTopicFor === meeting.id ? (
                  <div className="p-4 bg-slate-50 dark:bg-slate-950 flex flex-wrap items-center gap-2">
                    <input
                      type="text"
                      value={newTopicTitle}
                      onChange={(e) => setNewTopicTitle(e.target.value)}
                      placeholder="New topic title..."
                      className="flex-1 min-w-[200px] px-3 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
                    />
                    <input
                      type="number"
                      min={5}
                      max={240}
                      value={newTopicDuration}
                      onChange={(e) => setNewTopicDuration(Number(e.target.value))}
                      className="w-20 px-2 py-1.5 text-xs font-mono tabular-nums rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
                    />
                    <select
                      value={newTopicType}
                      onChange={(e) => setNewTopicType(e.target.value as Topic['topicType'])}
                      className="px-2 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
                    >
                      <option value="theory">Theory</option>
                      <option value="practical">Practical</option>
                      <option value="mixed">Mixed</option>
                      <option value="recap">Recap</option>
                      <option value="impromptu">Impromptu</option>
                    </select>
                    <button
                      type="button"
                      onClick={() => handleAddTopic(meeting.id)}
                      className="px-3 py-1.5 text-xs font-medium rounded-lg bg-indigo-600 text-white hover:bg-indigo-700"
                    >
                      Add
                    </button>
                    <button
                      type="button"
                      onClick={() => setAddingTopicFor(null)}
                      className="px-3 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700"
                    >
                      Cancel
                    </button>
                  </div>
                ) : (
                  <div className="px-5 py-2.5">
                    <button
                      type="button"
                      onClick={() => setAddingTopicFor(meeting.id)}
                      className="inline-flex items-center gap-1.5 text-xs font-medium text-indigo-600 dark:text-indigo-400 hover:underline"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      Add Topic to Meeting
                    </button>
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* Add Extra Meeting */}
      <form
        onSubmit={handleAddMeeting}
        className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex flex-wrap items-center gap-3"
      >
        <input
          type="text"
          value={newMeetingTitle}
          onChange={(e) => setNewMeetingTitle(e.target.value)}
          placeholder="Add another meeting title..."
          className="flex-1 min-w-[220px] px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
        />
        <div className="flex items-center gap-2">
          <input
            type="number"
            min={10}
            max={600}
            value={newMeetingDuration}
            onChange={(e) => setNewMeetingDuration(Number(e.target.value))}
            className="w-20 px-2.5 py-2 text-sm font-mono tabular-nums rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
          />
          <span className="text-xs text-slate-500">min</span>
        </div>
        <button
          type="submit"
          className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 hover:opacity-90"
        >
          <Plus className="w-4 h-4" />
          Add Meeting
        </button>
      </form>

      <ConfirmDialog
        open={Boolean(pendingDelete)}
        title={pendingDelete?.kind === 'meeting' ? 'Delete Meeting?' : 'Delete Topic?'}
        description={
          pendingDelete?.kind === 'meeting'
            ? `Are you sure you want to delete "${pendingDelete.meeting.title}"${
                pendingDelete.topicCount > 0
                  ? ` and its ${pendingDelete.topicCount} curriculum topic(s)`
                  : ''
              }? This action cannot be undone.`
            : pendingDelete?.kind === 'topic'
              ? `Are you sure you want to delete "${pendingDelete.topic.title}"?${
                  pendingDelete.topic.sections
                    ? ' All generated teaching material and lab steps for this topic will be permanently removed.'
                    : ''
                }`
              : ''
        }
        confirmLabel={pendingDelete?.kind === 'meeting' ? 'Delete Meeting' : 'Delete Topic'}
        onCancel={() => setPendingDelete(null)}
        onConfirm={async () => {
          if (!pendingDelete) return;
          if (pendingDelete.kind === 'meeting') {
            await onDeleteMeeting(pendingDelete.meeting.id);
          } else {
            await onDeleteTopic(pendingDelete.topic.id);
          }
          setPendingDelete(null);
        }}
      />
    </div>
  );
};

interface PreviewProps {
  course: Course | null;
  meetings: Meeting[];
  topics: Topic[];
  presentations: MeetingPresentation[];
  onSavePresentation: (
    meetingId: string,
    deck: Omit<MeetingPresentation, 'id' | 'ownerId' | 'courseId' | 'meetingId'>
  ) => Promise<MeetingPresentation>;
  onNavigate: (screen: AppScreen, meetingId?: string) => void;
}

export const CoursePreviewView: React.FC<PreviewProps> = ({
  course,
  meetings,
  topics,
  presentations,
  onSavePresentation,
  onNavigate,
}) => {
  if (!course) {
    return (
      <div className="max-w-3xl mx-auto p-10 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-center">
        <p className="text-sm text-slate-500">Select a course to preview its full outline.</p>
      </div>
    );
  }

  return (
    <div className="max-w-5xl mx-auto space-y-6">
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="text-xs font-medium text-indigo-600 dark:text-indigo-400">
              {course.subject} · {course.durationLabel || `${meetings.length} meetings`}
            </p>
            <h1 className="text-2xl font-bold mt-1">{course.title}</h1>
            {course.description && (
              <p className="text-sm text-slate-600 dark:text-slate-300 mt-2 max-w-3xl">
                {course.description}
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={() => onNavigate('curriculum_builder')}
            className="px-4 py-2 text-xs font-medium rounded-lg bg-indigo-600 text-white hover:bg-indigo-700"
          >
            Edit Curriculum
          </button>
        </div>

        {course.learningObjectives && course.learningObjectives.length > 0 && (
          <div className="pt-4 border-t border-slate-200 dark:border-slate-800">
            <h2 className="text-xs font-semibold text-slate-500 dark:text-slate-400 mb-2">
              Learning Objectives
            </h2>
            <ul className="grid md:grid-cols-2 gap-1.5 text-sm text-slate-700 dark:text-slate-300 list-disc pl-5">
              {course.learningObjectives.map((obj, idx) => (
                <li key={idx}>{obj}</li>
              ))}
            </ul>
          </div>
        )}
      </div>

      <div className="space-y-4">
        {meetings.map((m) => {
          const mTopics = topics
            .filter((t) => t.meetingId === m.id)
            .sort((a, b) => a.orderIndex - b.orderIndex);
          return (
            <div
              key={m.id}
              className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3"
            >
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {m.moduleTitle || 'Session'} · {m.durationMinutes} min
                  </p>
                  <h3 className="text-base font-semibold">{m.title}</h3>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => onNavigate('meeting_prep', m.id)}
                    className="px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800"
                  >
                    Prepare
                  </button>
                  <button
                    type="button"
                    onClick={() => onNavigate('live_workspace', m.id)}
                    className="px-3 py-1.5 text-xs font-medium rounded-lg bg-indigo-600 text-white hover:bg-indigo-700"
                  >
                    Teach Live
                  </button>
                </div>
              </div>
              <MeetingPresentationPanel
                course={course}
                meeting={m}
                topics={topics}
                presentation={presentations.find((p) => p.meetingId === m.id) || null}
                variant="compact"
                onSavePresentation={onSavePresentation}
              />
              {m.objective && (
                <p className="text-sm text-slate-600 dark:text-slate-400">{m.objective}</p>
              )}
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {mTopics.map((t) => (
                  <div
                    key={t.id}
                    className="py-2 flex items-center justify-between text-sm"
                  >
                    <span className="text-slate-800 dark:text-slate-200">
                      {t.title}
                      {t.practicalActivity ? ' (Includes Practical Lab)' : ''}
                    </span>
                    <span className="text-xs font-mono tabular-nums text-slate-500">
                      {t.durationMinutes} min
                    </span>
                  </div>
                ))}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
