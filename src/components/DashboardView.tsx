import React, { useState } from 'react';
import {
  ArrowRight,
  BookOpen,
  CheckCircle2,
  Clock,
  FlaskConical,
  PauseCircle,
  Play,
  Plus,
  Sparkles,
} from 'lucide-react';
import type {
  AppScreen,
  Course,
  Meeting,
  SessionState,
  Topic,
  UserProfile,
} from '../types/teachmate';

interface Props {
  profile: UserProfile | null;
  courses: Course[];
  activeCourse: Course | null;
  meetings: Meeting[];
  topics: Topic[];
  sessionStates: SessionState[];
  onSelectCourse: (courseId: string) => void;
  onNavigate: (screen: AppScreen, meetingId?: string, topicId?: string) => void;
  onSeedSample: () => Promise<void>;
}

export const DashboardView: React.FC<Props> = ({
  profile,
  courses,
  activeCourse,
  meetings,
  topics,
  sessionStates,
  onSelectCourse,
  onNavigate,
  onSeedSample,
}) => {
  const [seeding, setSeeding] = useState(false);

  const handleSeed = async () => {
    setSeeding(true);
    try {
      await onSeedSample();
    } finally {
      setSeeding(false);
    }
  };

  const pausedSession = sessionStates.find(
    (s) => s.sessionStatus === 'paused' || s.sessionStatus === 'in_progress'
  );
  const pausedMeeting = pausedSession
    ? meetings.find((m) => m.id === pausedSession.meetingId)
    : undefined;
  const readyMeetings = meetings.filter((m) => m.isReady && m.status !== 'completed');
  const completedMeetings = meetings.filter((m) => m.status === 'completed');
  const practicalTopics = topics.filter((t) => Boolean(t.practicalActivity));

  return (
    <div className="max-w-6xl mx-auto space-y-8">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white">
            Welcome back, {profile?.displayName || 'Trainer'}
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
            {activeCourse
              ? `${activeCourse.title} · ${activeCourse.subject}`
              : 'Create a course or load a sample workspace to begin preparing sessions.'}
          </p>
        </div>
        <div className="flex items-center gap-3 shrink-0">
          {courses.length === 0 && (
            <button
              type="button"
              onClick={handleSeed}
              disabled={seeding}
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap"
            >
              <Sparkles className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
              {seeding ? 'Loading Sample...' : 'Load Sample Course'}
            </button>
          )}
          <button
            type="button"
            onClick={() => onNavigate('create_course')}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-lg bg-indigo-600 text-white hover:bg-indigo-700 transition-colors whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            New Course
          </button>
        </div>
      </div>

      {/* Resumable Session Banner */}
      {pausedSession && pausedMeeting && (
        <div className="p-5 rounded-xl bg-white dark:bg-slate-900 border border-indigo-200 dark:border-indigo-900/60 flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2 text-xs font-medium text-indigo-600 dark:text-indigo-400">
              <PauseCircle className="w-4 h-4" />
              <span>Session Continuity Available</span>
            </div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-white">
              Resume {pausedMeeting.title}
            </h2>
            <p className="text-xs text-slate-600 dark:text-slate-400 tabular-nums">
              Elapsed: {Math.floor(pausedSession.elapsedSeconds / 60)} min · Completed topics:{' '}
              {pausedSession.completedTopicIds?.length || 0}
              {pausedSession.activePracticalTopicId
                ? ` · Lab step ${(pausedSession.currentStepIndex || 0) + 1}`
                : ''}
            </p>
          </div>
          <div className="flex items-center gap-3">
            {pausedSession.activePracticalTopicId && (
              <button
                type="button"
                onClick={() =>
                  onNavigate('lab_coach', pausedMeeting.id, pausedSession.activePracticalTopicId)
                }
                className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap"
              >
                <FlaskConical className="w-4 h-4" />
                Resume Practical Lab
              </button>
            )}
            <button
              type="button"
              onClick={() => onNavigate('live_workspace', pausedMeeting.id)}
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-lg bg-indigo-600 text-white hover:bg-indigo-700 transition-colors whitespace-nowrap"
            >
              <Play className="w-4 h-4" />
              Resume Live Teaching
            </button>
          </div>
        </div>
      )}

      {/* Key Metrics */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
          <p className="text-xs text-slate-500 dark:text-slate-400">Courses</p>
          <p className="text-2xl font-bold font-mono tabular-nums mt-1">{courses.length}</p>
        </div>
        <div className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
          <p className="text-xs text-slate-500 dark:text-slate-400">Meetings Ready</p>
          <p className="text-2xl font-bold font-mono tabular-nums mt-1">
            {readyMeetings.length} / {meetings.length}
          </p>
        </div>
        <div className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
          <p className="text-xs text-slate-500 dark:text-slate-400">Completed Sessions</p>
          <p className="text-2xl font-bold font-mono tabular-nums mt-1">{completedMeetings.length}</p>
        </div>
        <div className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
          <p className="text-xs text-slate-500 dark:text-slate-400">Practical Labs</p>
          <p className="text-2xl font-bold font-mono tabular-nums mt-1">{practicalTopics.length}</p>
        </div>
      </div>

      {courses.length === 0 ? (
        <div className="p-10 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-center space-y-4">
          <BookOpen className="w-8 h-8 text-indigo-600 dark:text-indigo-400 mx-auto" />
          <div className="space-y-1 max-w-md mx-auto">
            <h2 className="text-lg font-semibold">No courses yet</h2>
            <p className="text-sm text-slate-600 dark:text-slate-400">
              Create your first course in any subject with custom meeting counts, or load our sample FastAPI Backend course to explore Meeting Prep, Live Mode, and the Practical Lab Coach.
            </p>
          </div>
          <div className="flex items-center justify-center gap-3 pt-2">
            <button
              type="button"
              onClick={handleSeed}
              disabled={seeding}
              className="px-4 py-2 text-sm font-medium rounded-lg border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
            >
              {seeding ? 'Creating Sample...' : 'Load Sample Course'}
            </button>
            <button
              type="button"
              onClick={() => onNavigate('create_course')}
              className="px-4 py-2 text-sm font-medium rounded-lg bg-indigo-600 text-white hover:bg-indigo-700 transition-colors"
            >
              Create Custom Course
            </button>
          </div>
        </div>
      ) : (
        <div className="grid lg:grid-cols-12 gap-6">
          {/* Active Course Meetings */}
          <div className="lg:col-span-8 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-4">
              <div>
                <h2 className="text-base font-semibold">Active Course Meetings</h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Prepare material before class or launch Live Teaching Mode on your extended monitor
                </p>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('curriculum_builder')}
                className="text-xs font-medium text-indigo-600 dark:text-indigo-400 hover:underline whitespace-nowrap"
              >
                Edit Curriculum
              </button>
            </div>
            <div className="divide-y divide-slate-200 dark:divide-slate-800">
              {meetings.length === 0 ? (
                <div className="p-6 text-sm text-slate-500 dark:text-slate-400">
                  No meetings yet for this course. Open Curriculum Builder to add or generate meetings.
                </div>
              ) : (
                meetings.map((mtg) => {
                  const mtgTopics = topics.filter((t) => t.meetingId === mtg.id);
                  const state = sessionStates.find((s) => s.meetingId === mtg.id);
                  return (
                    <div
                      key={mtg.id}
                      className="p-4 flex flex-wrap items-center justify-between gap-4 hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition-colors"
                    >
                      <div className="space-y-1 min-w-0 flex-1">
                        <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                          <span>{mtg.moduleTitle || 'Session'}</span>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono tabular-nums">{mtg.durationMinutes} min</span>
                          <span aria-hidden="true">·</span>
                          <span className="tabular-nums">{mtgTopics.length} topics</span>
                          <span aria-hidden="true">·</span>
                          {mtg.status === 'completed' ? (
                            <span className="inline-flex items-center gap-1 text-emerald-600 dark:text-emerald-400 font-medium">
                              <CheckCircle2 className="w-3.5 h-3.5" /> Completed
                            </span>
                          ) : mtg.isReady ? (
                            <span className="inline-flex items-center gap-1 text-indigo-600 dark:text-indigo-400 font-medium">
                              <Clock className="w-3.5 h-3.5" /> Ready
                            </span>
                          ) : (
                            <span>Draft</span>
                          )}
                        </div>
                        <p className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                          {mtg.title}
                        </p>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => onNavigate('meeting_prep', mtg.id)}
                          className="px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors whitespace-nowrap"
                        >
                          Prepare Meeting
                        </button>
                        <button
                          type="button"
                          onClick={() => onNavigate('live_workspace', mtg.id)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg bg-indigo-600 text-white hover:bg-indigo-700 transition-colors whitespace-nowrap"
                        >
                          <Play className="w-3.5 h-3.5" />
                          {state?.sessionStatus === 'paused' ? 'Resume' : 'Go Live'}
                        </button>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>

          {/* Course Switcher & Quick Links */}
          <div className="lg:col-span-4 space-y-6">
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-semibold">Your Courses</h2>
                <button
                  type="button"
                  onClick={() => onNavigate('courses')}
                  className="text-xs text-indigo-600 dark:text-indigo-400 hover:underline"
                >
                  View All
                </button>
              </div>
              <div className="space-y-2">
                {courses.map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => onSelectCourse(c.id)}
                    className={`w-full text-left p-3 rounded-lg border transition-colors ${
                      c.id === activeCourse?.id
                        ? 'border-indigo-500 bg-indigo-50/50 dark:bg-indigo-950/30'
                        : 'border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/50'
                    }`}
                  >
                    <p className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate">
                      {c.title}
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400 truncate mt-0.5 tabular-nums">
                      {c.subject} · {c.meetingCount} meetings
                    </p>
                  </button>
                ))}
              </div>
            </div>

            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-2">
              <h2 className="text-sm font-semibold mb-2">Trainer Tools</h2>
              {[
                { label: 'Practical Lab Coach', screen: 'lab_coach' as AppScreen },
                { label: 'Error Troubleshooting', screen: 'troubleshooting' as AppScreen },
                { label: 'Project Context Memory', screen: 'project_context' as AppScreen },
                { label: 'Assessments & Rubrics', screen: 'assessments' as AppScreen },
              ].map((item) => (
                <button
                  key={item.screen}
                  type="button"
                  onClick={() => onNavigate(item.screen)}
                  className="w-full flex items-center justify-between px-3 py-2 text-sm rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors text-slate-700 dark:text-slate-300"
                >
                  <span>{item.label}</span>
                  <ArrowRight className="w-4 h-4 text-slate-400" />
                </button>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
