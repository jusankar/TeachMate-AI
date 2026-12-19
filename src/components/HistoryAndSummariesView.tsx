import React, { useState } from 'react';
import { CheckCircle2, ClipboardList, History, Loader2, Play, Sparkles } from 'lucide-react';
import type {
  AppScreen,
  Course,
  Meeting,
  SessionState,
  SessionSummary,
  Topic,
} from '../types/teachmate';

interface HistoryProps {
  course: Course | null;
  meetings: Meeting[];
  topics: Topic[];
  sessionStates: SessionState[];
  summaries: SessionSummary[];
  onNavigate: (screen: AppScreen, meetingId?: string) => void;
}

export const MeetingHistoryView: React.FC<HistoryProps> = ({
  course,
  meetings,
  topics,
  sessionStates,
  summaries,
  onNavigate,
}) => {
  if (!course) {
    return (
      <div className="max-w-3xl mx-auto p-10 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-center text-sm text-slate-500">
        Select a course to view meeting history.
      </div>
    );
  }

  return (
    <div className="max-w-5xl mx-auto space-y-6">
      <div>
        <h1 className="text-2xl font-bold flex items-center gap-2">
          <History className="w-5 h-5 text-indigo-600 dark:text-indigo-400" />
          Meeting History ({course.title})
        </h1>
        <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
          Track elapsed duration, topic coverage, and resume or review past teaching sessions.
        </p>
      </div>

      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-xs text-slate-500 dark:text-slate-400">
            <tr>
              <th className="px-4 py-3 font-medium">Meeting</th>
              <th className="px-4 py-3 font-medium">Status</th>
              <th className="px-4 py-3 font-medium text-right">Planned</th>
              <th className="px-4 py-3 font-medium text-right">Elapsed</th>
              <th className="px-4 py-3 font-medium text-right">Topics Done</th>
              <th className="px-4 py-3 font-medium text-right">Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
            {meetings.map((m) => {
              const st = sessionStates.find((s) => s.meetingId === m.id);
              const mtgTopics = topics.filter((t) => t.meetingId === m.id);
              const hasSummary = summaries.some((sum) => sum.meetingId === m.id);
              return (
                <tr key={m.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                  <td className="px-4 py-3">
                    <p className="font-medium text-slate-900 dark:text-white">{m.title}</p>
                    <p className="text-xs text-slate-500">{m.moduleTitle || 'Session'}</p>
                  </td>
                  <td className="px-4 py-3 text-xs capitalize">
                    {st?.sessionStatus?.replace('_', ' ') || m.status}
                  </td>
                  <td className="px-4 py-3 text-right font-mono tabular-nums text-xs">
                    {m.durationMinutes}m
                  </td>
                  <td className="px-4 py-3 text-right font-mono tabular-nums text-xs">
                    {st ? `${Math.floor(st.elapsedSeconds / 60)}m` : '0m'}
                  </td>
                  <td className="px-4 py-3 text-right font-mono tabular-nums text-xs">
                    {st?.completedTopicIds?.length || 0} / {mtgTopics.length}
                  </td>
                  <td className="px-4 py-3 text-right space-x-2 whitespace-nowrap">
                    {hasSummary && (
                      <button
                        type="button"
                        onClick={() => onNavigate('session_summary', m.id)}
                        className="text-xs font-medium text-indigo-600 dark:text-indigo-400 hover:underline"
                      >
                        Summary
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => onNavigate('live_workspace', m.id)}
                      className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium rounded-md border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800"
                    >
                      <Play className="w-3 h-3" />
                      Open
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
};

interface SummaryProps {
  course: Course | null;
  meetings: Meeting[];
  activeMeetingId: string | null;
  summaries: SessionSummary[];
  sessionStates: SessionState[];
  onGenerateSummary: (meetingId: string, elapsedSeconds: number) => Promise<void>;
}

export const SessionSummaryView: React.FC<SummaryProps> = ({
  course,
  meetings,
  activeMeetingId,
  summaries,
  sessionStates,
  onGenerateSummary,
}) => {
  const [selectedMeetingId, setSelectedMeetingId] = useState(
    activeMeetingId || meetings[0]?.id || ''
  );
  const [generating, setGenerating] = useState(false);

  if (!course) {
    return (
      <div className="max-w-3xl mx-auto p-10 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-center text-sm text-slate-500">
        Select a course to view or generate session summaries.
      </div>
    );
  }

  const handleGenerate = async () => {
    if (!selectedMeetingId) return;
    setGenerating(true);
    try {
      const st = sessionStates.find((s) => s.meetingId === selectedMeetingId);
      await onGenerateSummary(selectedMeetingId, st?.elapsedSeconds || 0);
    } finally {
      setGenerating(false);
    }
  };

  return (
    <div className="max-w-5xl mx-auto space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold flex items-center gap-2">
            <ClipboardList className="w-5 h-5 text-indigo-600 dark:text-indigo-400" />
            Session Summaries & Continuity
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
            Post-meeting recap, pending practical steps, suggested homework, and next-session preparation notes.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <select
            value={selectedMeetingId}
            onChange={(e) => setSelectedMeetingId(e.target.value)}
            className="px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
          >
            {meetings.map((m) => (
              <option key={m.id} value={m.id}>
                {m.title}
              </option>
            ))}
          </select>
          <button
            type="button"
            disabled={generating || !selectedMeetingId}
            onClick={handleGenerate}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg bg-indigo-600 text-white hover:bg-indigo-700 disabled:opacity-50"
          >
            {generating ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Sparkles className="w-3.5 h-3.5" />
            )}
            Generate Summary
          </button>
        </div>
      </div>

      {summaries.length === 0 ? (
        <div className="p-10 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-center text-sm text-slate-500">
          No session summaries yet. End a meeting in Live Teaching Mode or click Generate Summary above.
        </div>
      ) : (
        <div className="space-y-5">
          {summaries.map((sum) => (
            <div
              key={sum.id}
              className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4 text-sm"
            >
              <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-3">
                <div>
                  <h2 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 text-emerald-500" />
                    {sum.meetingTitle}
                  </h2>
                  <p className="text-xs text-slate-500 font-mono tabular-nums mt-0.5">
                    Actual duration: {sum.actualDurationMinutes} min
                  </p>
                </div>
              </div>

              <div className="grid md:grid-cols-2 gap-5">
                <div>
                  <h3 className="text-xs font-semibold text-slate-500 dark:text-slate-400 mb-1">
                    Topics Covered
                  </h3>
                  <ul className="list-disc pl-5 space-y-1">
                    {(sum.topicsCovered || []).map((t, i) => (
                      <li key={i}>{t}</li>
                    ))}
                  </ul>
                </div>
                <div>
                  <h3 className="text-xs font-semibold text-slate-500 dark:text-slate-400 mb-1">
                    Practical Work Completed
                  </h3>
                  <ul className="list-disc pl-5 space-y-1">
                    {(sum.practicalWorkCompleted || []).map((p, i) => (
                      <li key={i}>{p}</li>
                    ))}
                  </ul>
                </div>
                <div>
                  <h3 className="text-xs font-semibold text-slate-500 dark:text-slate-400 mb-1">
                    Questions Asked & Problems Encountered
                  </h3>
                  <ul className="list-disc pl-5 space-y-1">
                    {[...(sum.questionsAsked || []), ...(sum.problemsEncountered || [])].map(
                      (q, i) => (
                        <li key={i}>{q}</li>
                      )
                    )}
                  </ul>
                </div>
                <div>
                  <h3 className="text-xs font-semibold text-slate-500 dark:text-slate-400 mb-1">
                    Pending Activities & Suggested Homework
                  </h3>
                  <ul className="list-disc pl-5 space-y-1">
                    {[...(sum.pendingActivities || []), ...(sum.suggestedHomework || [])].map(
                      (h, i) => (
                        <li key={i}>{h}</li>
                      )
                    )}
                  </ul>
                </div>
              </div>

              {sum.nextMeetingPrepNotes && (
                <div className="p-4 rounded-xl bg-indigo-50/50 dark:bg-indigo-950/25 border border-indigo-200/70 dark:border-indigo-900/50">
                  <h3 className="text-xs font-semibold text-indigo-700 dark:text-indigo-300">
                    Next Meeting Preparation Notes
                  </h3>
                  <p className="mt-1 text-slate-800 dark:text-slate-200">
                    {sum.nextMeetingPrepNotes}
                  </p>
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
