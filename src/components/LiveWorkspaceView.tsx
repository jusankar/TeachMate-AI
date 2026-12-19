import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Code2,
  ExternalLink,
  Eye,
  FlaskConical,
  Loader2,
  Maximize2,
  MessageSquare,
  Mic,
  MicOff,
  Minimize2,
  Pause,
  Play,
  Plus,
  Save,
  Send,
  Sparkles,
  Square,
  Type,
  Wrench,
} from 'lucide-react';
import { aiApi } from '../lib/apiClient';
import { CodeBlock } from './CodeBlock';
import { DiagramRenderer } from './DiagramRenderer';
import type {
  AppScreen,
  CopilotLog,
  Course,
  FontSizeOption,
  Meeting,
  ProjectContext,
  ReferenceDoc,
  SessionState,
  Topic,
} from '../types/teachmate';

interface Props {
  course: Course | null;
  meetings: Meeting[];
  activeMeetingId: string | null;
  topics: Topic[];
  sessionState: SessionState | null;
  projectContext: ProjectContext | null;
  referenceDocs: ReferenceDoc[];
  copilotLogs: CopilotLog[];
  fontSize: FontSizeOption;
  focusMode: boolean;
  showHud: boolean;
  onToggleFocusMode: () => void;
  onToggleHud: () => void;
  onChangeFontSize: (size: FontSizeOption) => void;
  onSaveSessionState: (
    meetingId: string,
    state: Omit<SessionState, 'ownerId' | 'courseId' | 'meetingId'>
  ) => Promise<void>;
  onSaveTopic: (t: Omit<Topic, 'ownerId' | 'courseId'>) => Promise<Topic>;
  onAddCopilotLog: (
    entry: Omit<CopilotLog, 'id' | 'ownerId' | 'courseId' | 'createdAt'>
  ) => Promise<void>;
  onNavigate: (screen: AppScreen, meetingId?: string, topicId?: string) => void;
  onEndAndSummarize: (meetingId: string, elapsedSeconds: number) => Promise<void>;
  onListeningChange?: (status: 'idle' | 'listening' | 'paused', latestQ?: string) => void;
}

function pcmToBase64(float32: Float32Array): string {
  const int16 = new Int16Array(float32.length);
  for (let i = 0; i < float32.length; i++) {
    const s = Math.max(-1, Math.min(1, float32[i]));
    int16[i] = s < 0 ? s * 0x8000 : s * 0x7fff;
  }
  const bytes = new Uint8Array(int16.buffer);
  let binary = '';
  for (let i = 0; i < bytes.byteLength; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

function formatClock(totalSeconds: number) {
  const hrs = Math.floor(totalSeconds / 3600);
  const mins = Math.floor((totalSeconds % 3600) / 60);
  const secs = totalSeconds % 60;
  if (hrs > 0) {
    return `${hrs}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export const LiveWorkspaceView: React.FC<Props> = ({
  course,
  meetings,
  activeMeetingId,
  topics,
  sessionState,
  projectContext,
  referenceDocs,
  copilotLogs,
  fontSize,
  focusMode,
  showHud,
  onToggleFocusMode,
  onToggleHud,
  onChangeFontSize,
  onSaveSessionState,
  onSaveTopic,
  onAddCopilotLog,
  onNavigate,
  onEndAndSummarize,
  onListeningChange,
}) => {
  const meeting = meetings.find((m) => m.id === activeMeetingId) || meetings[0] || null;
  const mtgTopics = useMemo(
    () =>
      meeting
        ? topics
            .filter((t) => t.meetingId === meeting.id)
            .sort((a, b) => a.orderIndex - b.orderIndex)
        : [],
    [meeting, topics]
  );

  const [sessionStatus, setSessionStatus] = useState<SessionState['sessionStatus']>(
    sessionState?.sessionStatus || 'not_started'
  );
  const [elapsedSeconds, setElapsedSeconds] = useState<number>(
    sessionState?.elapsedSeconds || 0
  );
  const [selectedTopicId, setSelectedTopicId] = useState<string>(
    sessionState?.currentTopicId || mtgTopics[0]?.id || ''
  );
  const [completedTopicIds, setCompletedTopicIds] = useState<string[]>(
    sessionState?.completedTopicIds || []
  );
  const [expandAllSections, setExpandAllSections] = useState(true);
  const [showOpeningBrief, setShowOpeningBrief] = useState(true);

  // Right Copilot State
  const [copilotTab, setCopilotTab] = useState<
    'chat' | 'audio' | 'student_qa' | 'coding' | 'reference'
  >('chat');
  const [askInput, setAskInput] = useState('');
  const [codeLang, setCodeLang] = useState('Python');
  const [copilotLoading, setCopilotLoading] = useState(false);
  const [latestAnswer, setLatestAnswer] = useState<{
    directAnswer: string;
    conversationalReply: string;
    detailedExplanation: string;
    realWorldExample?: string;
    codeExample?: { language: string; code: string; explanation: string };
    diagram?: import('../types/teachmate').VisualDiagram;
    officialSourcesCited?: string[];
  } | null>(null);
  const [latestQuestionText, setLatestQuestionText] = useState('');
  const [copilotError, setCopilotError] = useState<string | null>(null);

  // Live Audio Listening (Gemini Live Transcription)
  const [listeningStatus, setListeningStatus] = useState<'idle' | 'listening' | 'paused'>('idle');
  const [interimTranscript, setInterimTranscript] = useState('');
  const [transcriptLines, setTranscriptLines] = useState<
    Array<{ id: string; text: string; signal?: string; speakerGuess?: string; reply?: string }>
  >([]);
  const [audioError, setAudioError] = useState<string | null>(null);
  const wsRef = useRef<WebSocket | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const pausedRef = useRef(false);

  // Dynamic Time Management & Impromptu Topic Modal
  const [showTimePlanner, setShowTimePlanner] = useState(false);
  const [impromptuTitle, setImpromptuTitle] = useState('');
  const [impromptuMinutes, setImpromptuMinutes] = useState(15);
  const [recalcResult, setRecalcResult] = useState<{
    isBehindSchedule: boolean;
    varianceMinutes: number;
    statusSummary: string;
    recommendations: Array<{
      topicId: string;
      topicTitle: string;
      action: string;
      suggestedDurationMinutes: number;
      rationale: string;
    }>;
  } | null>(null);
  const [recalcLoading, setRecalcLoading] = useState(false);
  const [endingSession, setEndingSession] = useState(false);

  const currentTopicIndex = Math.max(
    0,
    mtgTopics.findIndex((t) => t.id === selectedTopicId)
  );
  const currentTopic = mtgTopics[currentTopicIndex] || mtgTopics[0] || null;
  const nextTopic = mtgTopics[currentTopicIndex + 1] || null;

  const stopListening = () => {
    pausedRef.current = false;
    try {
      wsRef.current?.close();
      audioCtxRef.current?.close();
      mediaStreamRef.current?.getTracks().forEach((t) => t.stop());
    } catch {
      // ignore cleanup errors
    }
    wsRef.current = null;
    audioCtxRef.current = null;
    mediaStreamRef.current = null;
    setListeningStatus('idle');
    setInterimTranscript('');
    onListeningChange?.('idle', latestQuestionText);
  };

  const persistProgress = async (
    nextStatus: SessionState['sessionStatus'] = sessionStatus,
    nextElapsed: number = elapsedSeconds,
    nextCompleted: string[] = completedTopicIds,
    nextTopicId: string = currentTopic?.id || ''
  ) => {
    if (!meeting) return;
    await onSaveSessionState(meeting.id, {
      sessionStatus: nextStatus,
      currentTopicId: nextTopicId,
      currentSectionKey: 'all',
      completedTopicIds: nextCompleted,
      completedSectionKeys: sessionState?.completedSectionKeys || [],
      elapsedSeconds: nextElapsed,
      activePracticalTopicId:
        currentTopic?.practicalActivity ? currentTopic.id : sessionState?.activePracticalTopicId,
      currentStepIndex: sessionState?.currentStepIndex || 0,
      completedStepIndices: sessionState?.completedStepIndices || [],
      skippedStepIndices: sessionState?.skippedStepIndices || [],
      errorHistory: sessionState?.errorHistory || [],
      liveTrainerNotes: sessionState?.liveTrainerNotes || meeting.trainerNotes || '',
    });
  };

  // Sync from incoming sessionState when switching meetings
  useEffect(() => {
    if (sessionState) {
      setSessionStatus(sessionState.sessionStatus);
      setElapsedSeconds(sessionState.elapsedSeconds || 0);
      setCompletedTopicIds(sessionState.completedTopicIds || []);
      if (sessionState.currentTopicId) setSelectedTopicId(sessionState.currentTopicId);
    } else if (mtgTopics[0]) {
      setSelectedTopicId(mtgTopics[0].id);
      setSessionStatus('not_started');
      setElapsedSeconds(0);
      setCompletedTopicIds([]);
    }
  }, [meeting?.id]);

  // Live timer tick
  useEffect(() => {
    if (sessionStatus !== 'in_progress') return;
    const timer = setInterval(() => {
      setElapsedSeconds((prev) => prev + 1);
    }, 1000);
    return () => clearInterval(timer);
  }, [sessionStatus]);

  // Periodic autosave every 15s while live
  useEffect(() => {
    if (!meeting || sessionStatus !== 'in_progress') return;
    const auto = setInterval(() => {
      persistProgress('in_progress', elapsedSeconds);
    }, 15000);
    return () => clearInterval(auto);
  }, [meeting?.id, sessionStatus, elapsedSeconds, selectedTopicId, completedTopicIds]);

  useEffect(() => {
    return () => {
      stopListening();
    };
  }, []);

  if (!course || !meeting) {
    return (
      <div className="max-w-3xl mx-auto p-10 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-center space-y-3">
        <p className="text-sm text-slate-600 dark:text-slate-400">
          Select a course and meeting before entering Live Teaching Mode.
        </p>
        <button
          type="button"
          onClick={() => onNavigate('dashboard')}
          className="px-4 py-2 text-sm font-medium rounded-lg bg-indigo-600 text-white hover:bg-indigo-700"
        >
          Back to Dashboard
        </button>
      </div>
    );
  }

  const handleSessionControl = async (next: SessionState['sessionStatus']) => {
    setSessionStatus(next);
    await persistProgress(next);
  };

  const handleMarkTopicCompleted = async () => {
    if (!currentTopic) return;
    const updated = completedTopicIds.includes(currentTopic.id)
      ? completedTopicIds
      : [...completedTopicIds, currentTopic.id];
    setCompletedTopicIds(updated);
    const advanceTo = nextTopic ? nextTopic.id : currentTopic.id;
    setSelectedTopicId(advanceTo);
    await persistProgress(sessionStatus, elapsedSeconds, updated, advanceTo);
  };

  const askCopilot = async (
    mode:
      | 'ask_ai'
      | 'student_question'
      | 'explain_simply'
      | 'explain_depth'
      | 'another_example'
      | 'show_code'
      | 'show_diagram'
      | 'coding_assistant'
      | 'technical_reference',
    queryText: string
  ) => {
    if (!queryText.trim()) return;
    setCopilotLoading(true);
    setCopilotError(null);
    if (mode === 'student_question' || mode === 'ask_ai') {
      setLatestQuestionText(queryText.trim());
    }
    try {
      const res = await aiApi.copilot({
        mode,
        query: queryText.trim(),
        languageHint: codeLang,
        context: {
          courseTitle: course.title,
          subject: course.subject,
          meetingTitle: meeting.title,
          topicTitle: currentTopic?.title,
          sectionSummary: currentTopic?.sections?.topicIntroduction.whatIsIt,
          projectContext: projectContext
            ? `${projectContext.projectName} — Completed: ${(projectContext.completedFeatures || []).join(', ')}`
            : undefined,
          referenceDocs: referenceDocs.map((d) => `${d.title}: ${d.content.slice(0, 400)}`).join('\n'),
          recentQuestions: copilotLogs
            .filter((l) => l.category === 'student_question')
            .slice(0, 5)
            .map((l) => l.prompt),
        },
        history: copilotLogs
          .slice(0, 6)
          .reverse()
          .map((l) => ({ role: 'user' as const, text: l.prompt })),
      });
      setLatestAnswer(res);
      await onAddCopilotLog({
        meetingId: meeting.id,
        topicId: currentTopic?.id,
        category:
          mode === 'student_question'
            ? 'student_question'
            : mode === 'coding_assistant'
              ? 'code_assist'
              : 'chat',
        prompt: queryText.trim(),
        response: res.conversationalReply || res.directAnswer,
      });
      onListeningChange?.(listeningStatus, queryText.trim());
    } catch (err) {
      setCopilotError(err instanceof Error ? err.message : 'Copilot failed to respond.');
    } finally {
      setCopilotLoading(false);
    }
  };

  // Explicit Mic Permission & Gemini Live Transcription
  const startListening = async () => {
    setAudioError(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      mediaStreamRef.current = stream;

      const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const ws = new WebSocket(`${protocol}//${window.location.host}/ws/live-transcribe`);
      wsRef.current = ws;

      ws.onopen = () => {
        pausedRef.current = false;
        setListeningStatus('listening');
        onListeningChange?.('listening', latestQuestionText);
      };

      ws.onmessage = async (event) => {
        const msg = JSON.parse(event.data) as {
          type: string;
          text?: string;
          message?: string;
        };
        if (msg.type === 'interim' && msg.text) {
          setInterimTranscript(msg.text);
        } else if (msg.type === 'final' && msg.text) {
          setInterimTranscript('');
          const lineText = msg.text.trim();
          if (!lineText) return;
          const lineId = `tr_${Date.now()}`;
          setTranscriptLines((prev) => [{ id: lineId, text: lineText }, ...prev.slice(0, 30)]);

          try {
            const analysis = await aiApi.analyzeTranscript({
              transcript: lineText,
              courseTitle: course.title,
              topicTitle: currentTopic?.title,
            });
            setTranscriptLines((prev) =>
              prev.map((l) =>
                l.id === lineId
                  ? {
                      ...l,
                      signal: analysis.signalType,
                      speakerGuess: analysis.speakerGuess,
                      reply: analysis.suggestedTrainerReply,
                    }
                  : l
              )
            );
            if (analysis.shouldSurfaceToCopilot) {
              setLatestQuestionText(analysis.extractedQuestionOrConcern || lineText);
              onListeningChange?.(
                'listening',
                analysis.extractedQuestionOrConcern || lineText
              );
            }
          } catch {
            // keep raw transcript even if classifier fails
          }
        } else if (msg.type === 'error') {
          setAudioError(msg.message || 'Live audio transcription error.');
          stopListening();
        }
      };

      ws.onerror = () => {
        setAudioError('WebSocket connection for live transcription failed.');
        stopListening();
      };

      const audioCtx = new AudioContext({ sampleRate: 16000 });
      audioCtxRef.current = audioCtx;
      const source = audioCtx.createMediaStreamSource(stream);
      const processor = audioCtx.createScriptProcessor(4096, 1, 1);
      source.connect(processor);
      processor.connect(audioCtx.destination);
      processor.onaudioprocess = (e) => {
        if (pausedRef.current || ws.readyState !== WebSocket.OPEN) return;
        const base64 = pcmToBase64(e.inputBuffer.getChannelData(0));
        ws.send(JSON.stringify({ audio: base64 }));
      };
    } catch (err) {
      setAudioError(
        err instanceof Error
          ? err.message
          : 'Microphone permission denied or unavailable in this browser.'
      );
      setListeningStatus('idle');
    }
  };

  const pauseListening = () => {
    pausedRef.current = true;
    setListeningStatus('paused');
    onListeningChange?.('paused', latestQuestionText);
  };

  const resumeListening = () => {
    pausedRef.current = false;
    setListeningStatus('listening');
    onListeningChange?.('listening', latestQuestionText);
  };

  const handleRecalculateTimeline = async (addImpromptu: boolean) => {
    setRecalcLoading(true);
    try {
      let updatedTopics = mtgTopics;
      if (addImpromptu && impromptuTitle.trim()) {
        const added = await onSaveTopic({
          id: '',
          meetingId: meeting.id,
          orderIndex: currentTopicIndex + 1,
          title: impromptuTitle.trim(),
          durationMinutes: Math.max(5, Number(impromptuMinutes) || 15),
          topicType: 'impromptu',
          isEssential: false,
          isApproved: true,
        });
        updatedTopics = [...mtgTopics, added];
        setImpromptuTitle('');
      }

      const res = await aiApi.recalculateTimeline({
        meetingTitle: meeting.title,
        totalDurationMinutes: meeting.durationMinutes,
        elapsedMinutes: Math.floor(elapsedSeconds / 60),
        impromptuMinutesAdded: addImpromptu ? impromptuMinutes : 0,
        impromptuReason: addImpromptu ? impromptuTitle : 'Schedule check',
        topics: updatedTopics.map((t) => ({
          id: t.id,
          title: t.title,
          durationMinutes: t.durationMinutes,
          isEssential: t.isEssential,
          isCompleted: completedTopicIds.includes(t.id),
        })),
      });
      setRecalcResult(res);
    } finally {
      setRecalcLoading(false);
    }
  };

  const remainingSeconds = Math.max(0, meeting.durationMinutes * 60 - elapsedSeconds);
  const isOvertime = elapsedSeconds > meeting.durationMinutes * 60;
  const fontSizeClass =
    fontSize === 'sm'
      ? 'text-sm'
      : fontSize === 'lg'
        ? 'text-lg'
        : fontSize === 'xl'
          ? 'text-xl'
          : 'text-base';

  const popoutUrl = `${window.location.origin}/?view=live&courseId=${encodeURIComponent(course.id)}&meetingId=${encodeURIComponent(meeting.id)}`;

  return (
    <div className="space-y-4">
      {/* Top Control Bar */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl px-4 py-3 flex flex-wrap items-center justify-between gap-4">
        <div className="min-w-0">
          <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
            <span className="truncate max-w-[200px]">{course.title}</span>
            <span aria-hidden="true">·</span>
            <span className="truncate max-w-[240px]">{meeting.title}</span>
          </div>
          <div className="flex items-center gap-3 mt-1">
            <span className="font-mono text-sm font-semibold tabular-nums text-slate-900 dark:text-white">
              Elapsed {formatClock(elapsedSeconds)}
            </span>
            <span className="text-slate-300 dark:text-slate-700">|</span>
            <span
              className={`font-mono text-xs tabular-nums ${
                isOvertime
                  ? 'text-rose-600 dark:text-rose-400 font-semibold'
                  : 'text-slate-500 dark:text-slate-400'
              }`}
            >
              {isOvertime ? 'Overtime' : `Remaining ${formatClock(remainingSeconds)}`}
            </span>
            <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
              · {completedTopicIds.length}/{mtgTopics.length} topics done
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {sessionStatus === 'not_started' || sessionStatus === 'paused' ? (
            <button
              type="button"
              onClick={() => handleSessionControl('in_progress')}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg bg-emerald-600 text-white hover:bg-emerald-700 whitespace-nowrap"
            >
              <Play className="w-3.5 h-3.5" />
              {sessionStatus === 'paused' ? 'Resume' : 'Start Meeting'}
            </button>
          ) : (
            <button
              type="button"
              onClick={() => handleSessionControl('paused')}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg bg-amber-600 text-white hover:bg-amber-700 whitespace-nowrap"
            >
              <Pause className="w-3.5 h-3.5" />
              Pause
            </button>
          )}
          <button
            type="button"
            onClick={() => persistProgress()}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
          >
            <Save className="w-3.5 h-3.5" />
            Save
          </button>
          <button
            type="button"
            disabled={endingSession}
            onClick={async () => {
              setEndingSession(true);
              try {
                await persistProgress('completed');
                await onEndAndSummarize(meeting.id, elapsedSeconds);
              } finally {
                setEndingSession(false);
              }
            }}
            className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium rounded-lg border border-rose-200 dark:border-rose-900 text-rose-700 dark:text-rose-300 hover:bg-rose-50 dark:hover:bg-rose-950/30 whitespace-nowrap"
          >
            {endingSession ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Square className="w-3.5 h-3.5" />
            )}
            End & Summarize
          </button>
          <button
            type="button"
            onClick={() => setShowTimePlanner(!showTimePlanner)}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
          >
            <Clock className="w-3.5 h-3.5" />
            Time Manager
          </button>
          <button
            type="button"
            onClick={onToggleHud}
            className={`px-2.5 py-1.5 text-xs font-medium rounded-lg border whitespace-nowrap ${
              showHud
                ? 'border-indigo-500 text-indigo-600 dark:text-indigo-400'
                : 'border-slate-200 dark:border-slate-700'
            }`}
          >
            HUD
          </button>
          <button
            type="button"
            onClick={onToggleFocusMode}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
            title="Toggle Focus Mode"
          >
            {focusMode ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
            Focus
          </button>
          <a
            href={popoutUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
            title="Open Live Workspace in a separate browser window for your extended monitor"
          >
            <ExternalLink className="w-3.5 h-3.5" />
            Extended Window
          </a>
        </div>
      </div>

      {/* Dynamic Time Management Drawer */}
      {showTimePlanner && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <h2 className="text-sm font-semibold">Dynamic Time Management & Impromptu Topics</h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Add an unplanned topic or ask AI to rebalance remaining meeting time without silently dropping essential material.
              </p>
            </div>
            <button
              type="button"
              disabled={recalcLoading}
              onClick={() => handleRecalculateTimeline(false)}
              className="px-3 py-1.5 text-xs font-medium rounded-lg bg-indigo-600 text-white hover:bg-indigo-700 disabled:opacity-50"
            >
              {recalcLoading ? 'Recalculating...' : 'Recalculate Remaining Time'}
            </button>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <input
              type="text"
              value={impromptuTitle}
              onChange={(e) => setImpromptuTitle(e.target.value)}
              placeholder="Add impromptu topic or extra practical exercise..."
              className="flex-1 min-w-[220px] px-3 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
            />
            <input
              type="number"
              min={5}
              max={120}
              value={impromptuMinutes}
              onChange={(e) => setImpromptuMinutes(Number(e.target.value))}
              className="w-20 px-2 py-1.5 text-xs font-mono tabular-nums rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
            />
            <button
              type="button"
              disabled={recalcLoading || !impromptuTitle.trim()}
              onClick={() => handleRecalculateTimeline(true)}
              className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              <Plus className="w-3.5 h-3.5" />
              Add & Rebalance
            </button>
          </div>
          {recalcResult && (
            <div className="p-4 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-2 text-xs">
              <p className="font-semibold text-slate-900 dark:text-white">
                {recalcResult.isBehindSchedule ? 'Running Behind Schedule' : 'On Schedule'} (
                {recalcResult.varianceMinutes} min variance) — {recalcResult.statusSummary}
              </p>
              <div className="divide-y divide-slate-200 dark:divide-slate-800">
                {recalcResult.recommendations.map((rec) => (
                  <div key={rec.topicId} className="py-2 flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <span className="font-medium text-slate-900 dark:text-slate-100">
                        {rec.topicTitle}
                      </span>
                      <p className="text-slate-500 dark:text-slate-400">{rec.rationale}</p>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="font-mono">{rec.action.replace(/_/g, ' ')}</span>
                      <span className="font-mono tabular-nums">({rec.suggestedDurationMinutes}m)</span>
                      <button
                        type="button"
                        onClick={async () => {
                          const target = mtgTopics.find((t) => t.id === rec.topicId);
                          if (target) {
                            await onSaveTopic({
                              ...target,
                              durationMinutes: Math.max(1, rec.suggestedDurationMinutes),
                            });
                          }
                        }}
                        className="px-2 py-1 rounded bg-indigo-600 text-white hover:bg-indigo-700"
                      >
                        Approve
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* 75% Left Teaching Content / 25% Right AI Copilot */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* LEFT 75% (9 cols) */}
        <div className="lg:col-span-9 space-y-4">
          {/* Topic Selector & Typography Bar */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-3 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2 overflow-x-auto pb-1 sm:pb-0">
              {mtgTopics.map((t, idx) => {
                const isDone = completedTopicIds.includes(t.id);
                const isCurrent = t.id === currentTopic?.id;
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setSelectedTopicId(t.id)}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg whitespace-nowrap transition-colors ${
                      isCurrent
                        ? 'bg-indigo-600 text-white'
                        : isDone
                          ? 'bg-emerald-50 dark:bg-emerald-950/30 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-900'
                          : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                    }`}
                  >
                    <span className="font-mono tabular-nums">{idx + 1}.</span>
                    <span className="truncate max-w-[160px]">{t.title}</span>
                  </button>
                );
              })}
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <div className="flex items-center gap-1 border border-slate-200 dark:border-slate-700 rounded-lg px-2 py-1">
                <Type className="w-3.5 h-3.5 text-slate-400" />
                {(['sm', 'md', 'lg', 'xl'] as FontSizeOption[]).map((sz) => (
                  <button
                    key={sz}
                    type="button"
                    onClick={() => onChangeFontSize(sz)}
                    className={`px-1.5 py-0.5 text-xs rounded uppercase ${
                      fontSize === sz
                        ? 'bg-indigo-600 text-white'
                        : 'text-slate-500 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    {sz}
                  </button>
                ))}
              </div>
              <button
                type="button"
                onClick={() => setExpandAllSections(!expandAllSections)}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700"
              >
                <Eye className="w-3.5 h-3.5" />
                {expandAllSections ? 'Compact' : 'Expand All'}
              </button>
            </div>
          </div>

          {/* Meeting Opening Context */}
          {showOpeningBrief && (
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-2">
              <div className="flex items-center justify-between">
                <h2 className="text-xs font-semibold text-indigo-600 dark:text-indigo-400">
                  Session Opening & Agenda
                </h2>
                <button
                  type="button"
                  onClick={() => setShowOpeningBrief(false)}
                  className="text-xs text-slate-400 hover:text-slate-600"
                >
                  Hide
                </button>
              </div>
              <p className="text-sm text-slate-700 dark:text-slate-300">
                <strong>Objective:</strong> {meeting.objective || 'Lead the planned topics and hands-on lab.'}
              </p>
              {meeting.recapFromPrevious && (
                <p className="text-sm text-slate-600 dark:text-slate-400">
                  <strong>Recap:</strong> {meeting.recapFromPrevious}
                </p>
              )}
              {meeting.trainerNotes && (
                <p className="text-xs text-amber-700 dark:text-amber-300">
                  <strong>Private Trainer Cue:</strong> {meeting.trainerNotes}
                </p>
              )}
            </div>
          )}

          {/* Main Active Topic Reading Surface */}
          {currentTopic ? (
            <div className={`bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-6 ${fontSizeClass}`}>
              <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-4">
                <div>
                  <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                    <span className="capitalize">{currentTopic.topicType}</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono tabular-nums">{currentTopic.durationMinutes} min</span>
                    {nextTopic && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span>Next: {nextTopic.title}</span>
                      </>
                    )}
                  </div>
                  <h1 className="text-2xl font-bold text-slate-900 dark:text-white mt-1">
                    {currentTopic.title}
                  </h1>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  {currentTopic.practicalActivity && (
                    <button
                      type="button"
                      onClick={() => onNavigate('lab_coach', meeting.id, currentTopic.id)}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg bg-emerald-600 text-white hover:bg-emerald-700 transition-colors"
                    >
                      <FlaskConical className="w-4 h-4" />
                      Launch Practical Lab Coach
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={handleMarkTopicCompleted}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg bg-indigo-600 text-white hover:bg-indigo-700 transition-colors"
                  >
                    <CheckCircle2 className="w-4 h-4" />
                    Mark Completed
                  </button>
                </div>
              </div>

              {!currentTopic.sections ? (
                <div className="p-6 text-center space-y-3">
                  <p className="text-sm text-slate-500 dark:text-slate-400">
                    No prepared material yet for this topic. Open Meeting Preparation or ask the Copilot on the right for live talking points.
                  </p>
                  <button
                    type="button"
                    onClick={() => onNavigate('meeting_prep', meeting.id)}
                    className="px-4 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700"
                  >
                    Open Meeting Preparation
                  </button>
                </div>
              ) : (
                <div className="space-y-6 leading-relaxed">
                  {/* Conversational Speaking Notes */}
                  <section className="p-5 rounded-xl bg-indigo-50/50 dark:bg-indigo-950/25 border border-indigo-200/70 dark:border-indigo-900/50 space-y-3">
                    <h2 className="text-xs font-semibold text-indigo-700 dark:text-indigo-300">
                      Conversational Speaking Notes — Read & Explain Naturally
                    </h2>
                    <p className="text-slate-900 dark:text-slate-100">
                      {currentTopic.sections.conversationalNotes.naturalIntro}
                    </p>
                    <p className="text-slate-800 dark:text-slate-200">
                      {currentTopic.sections.conversationalNotes.coreScript}
                    </p>
                    <p className="text-slate-700 dark:text-slate-300">
                      <strong>Real-World Analogy:</strong>{' '}
                      {currentTopic.sections.conversationalNotes.realWorldAnalogyScript}
                    </p>
                    <p className="text-slate-700 dark:text-slate-300">
                      <strong>Walkthrough:</strong>{' '}
                      {currentTopic.sections.conversationalNotes.practicalExampleWalkthrough}
                    </p>
                    <div className="pt-2 border-t border-indigo-200/50 dark:border-indigo-900/40 text-xs text-slate-600 dark:text-slate-400">
                      <strong>Emphasize:</strong>{' '}
                      {currentTopic.sections.conversationalNotes.pointsToEmphasize.join(' · ')}
                    </div>
                  </section>

                  {expandAllSections && (
                    <>
                      {/* Concept Intro & Detailed Theory */}
                      <section className="space-y-3">
                        <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                          Concept & Theory Reference
                        </h2>
                        <p className="text-slate-700 dark:text-slate-300">
                          {currentTopic.sections.topicIntroduction.whatIsIt}
                        </p>
                        <p className="text-slate-700 dark:text-slate-300">
                          {currentTopic.sections.detailedTheory.explanation}
                        </p>
                        {currentTopic.sections.detailedTheory.terminology.length > 0 && (
                          <div className="grid sm:grid-cols-2 gap-3 pt-1">
                            {currentTopic.sections.detailedTheory.terminology.map((term, i) => (
                              <div
                                key={i}
                                className="p-3 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs"
                              >
                                <span className="font-semibold text-slate-900 dark:text-white">
                                  {term.term}:
                                </span>{' '}
                                <span className="text-slate-600 dark:text-slate-300">
                                  {term.definition}
                                </span>
                              </div>
                            ))}
                          </div>
                        )}
                      </section>

                      {/* Code Examples */}
                      {currentTopic.sections.practicalExamples.length > 0 && (
                        <section className="space-y-3 pt-4 border-t border-slate-200 dark:border-slate-800">
                          <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                            Live Code & Practical Examples
                          </h2>
                          {currentTopic.sections.practicalExamples.map((ex, i) => (
                            <div key={i} className="space-y-2">
                              <p className="text-sm font-medium">{ex.title}</p>
                              <CodeBlock
                                code={ex.code}
                                language={ex.language}
                                title={ex.title}
                                onExplainInCopilot={(code, lang) => {
                                  setCopilotTab('coding');
                                  askCopilot(
                                    'coding_assistant',
                                    `Explain this ${lang || ''} code line by line for students:\n${code}`
                                  );
                                }}
                              />
                              <div className="text-xs text-slate-500 dark:text-slate-400 space-y-1">
                                <span className="font-medium">Expected output:</span>
                                <pre className="font-mono whitespace-pre-wrap bg-slate-100 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg px-3 py-2 text-slate-700 dark:text-slate-300">
                                  {ex.expectedOutput}
                                </pre>
                              </div>
                            </div>
                          ))}
                        </section>
                      )}

                      {/* Diagrams */}
                      {currentTopic.sections.visualExplanations.length > 0 && (
                        <section className="space-y-3 pt-4 border-t border-slate-200 dark:border-slate-800">
                          <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                            Visual Explanations
                          </h2>
                          {currentTopic.sections.visualExplanations.map((d, i) => (
                            <DiagramRenderer key={i} diagram={d} />
                          ))}
                        </section>
                      )}

                      {/* Student Interaction & Summary */}
                      <section className="grid md:grid-cols-2 gap-4 pt-4 border-t border-slate-200 dark:border-slate-800">
                        <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-2">
                          <h3 className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                            Questions to Ask Students
                          </h3>
                          <ul className="list-disc pl-4 space-y-1 text-sm text-slate-700 dark:text-slate-300">
                            {currentTopic.sections.studentInteraction.questionsToAsk.map((q, i) => (
                              <li key={i}>{q}</li>
                            ))}
                          </ul>
                        </div>
                        <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-2">
                          <h3 className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                            Topic Wrap-Up & Transition
                          </h3>
                          <ul className="list-disc pl-4 space-y-1 text-sm text-slate-700 dark:text-slate-300">
                            {currentTopic.sections.summary.keyTakeaways.map((k, i) => (
                              <li key={i}>{k}</li>
                            ))}
                          </ul>
                          <p className="text-xs text-indigo-600 dark:text-indigo-400 pt-1">
                            {currentTopic.sections.conversationalNotes.transitionToNext}
                          </p>
                        </div>
                      </section>
                    </>
                  )}
                </div>
              )}

              {/* Bottom Navigation */}
              <div className="flex items-center justify-between pt-4 border-t border-slate-200 dark:border-slate-800">
                <button
                  type="button"
                  disabled={currentTopicIndex <= 0}
                  onClick={() => setSelectedTopicId(mtgTopics[currentTopicIndex - 1].id)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 disabled:opacity-40"
                >
                  <ChevronLeft className="w-4 h-4" />
                  Previous Topic
                </button>
                <button
                  type="button"
                  disabled={currentTopicIndex >= mtgTopics.length - 1}
                  onClick={() => setSelectedTopicId(mtgTopics[currentTopicIndex + 1].id)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 disabled:opacity-40"
                >
                  Next Topic
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          ) : null}
        </div>

        {/* RIGHT 25% LIVE AI COPILOT (3 cols) */}
        <aside className="lg:col-span-3 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden flex flex-col lg:sticky lg:top-4 lg:max-h-[calc(100vh-8rem)]">
          <div className="px-3.5 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-indigo-500" />
              <h2 className="text-sm font-semibold">Live AI Copilot</h2>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('troubleshooting', meeting.id, currentTopic?.id)}
              className="inline-flex items-center gap-1 text-xs text-rose-600 dark:text-rose-400 hover:underline"
              title="Open Error Troubleshooter"
            >
              <Wrench className="w-3.5 h-3.5" />
              Debug
            </button>
          </div>

          {/* Copilot Mode Tabs */}
          <div className="grid grid-cols-5 border-b border-slate-200 dark:border-slate-800 text-[11px] font-medium">
            {[
              { id: 'chat', label: 'Ask AI' },
              { id: 'audio', label: 'Audio' },
              { id: 'student_qa', label: 'Q&A' },
              { id: 'coding', label: 'Code' },
              { id: 'reference', label: 'Docs' },
            ].map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setCopilotTab(t.id as typeof copilotTab)}
                className={`py-2 text-center transition-colors ${
                  copilotTab === t.id
                    ? 'bg-indigo-50 dark:bg-indigo-950/40 text-indigo-600 dark:text-indigo-400 border-b-2 border-indigo-600'
                    : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          <div className="p-3.5 flex-1 overflow-y-auto space-y-3 text-xs">
            {/* Audio Transcription Controls */}
            {copilotTab === 'audio' && (
              <div className="space-y-3">
                <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold flex items-center gap-1.5">
                      {listeningStatus === 'listening' ? (
                        <Mic className="w-3.5 h-3.5 text-emerald-500" />
                      ) : (
                        <MicOff className="w-3.5 h-3.5 text-slate-400" />
                      )}
                      Live Mic Transcription
                    </span>
                    <span className="text-[11px] text-slate-500">
                      {listeningStatus === 'listening'
                        ? 'Active'
                        : listeningStatus === 'paused'
                          ? 'Paused'
                          : 'Off'}
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    Requires explicit mic permission. No hidden recording or raw audio storage. Speaker labels are best-effort estimates.
                  </p>
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    {listeningStatus === 'idle' && (
                      <button
                        type="button"
                        onClick={startListening}
                        className="px-2.5 py-1.5 rounded-md bg-emerald-600 text-white font-medium hover:bg-emerald-700"
                      >
                        Start Listening
                      </button>
                    )}
                    {listeningStatus === 'listening' && (
                      <button
                        type="button"
                        onClick={pauseListening}
                        className="px-2.5 py-1.5 rounded-md bg-amber-600 text-white font-medium hover:bg-amber-700"
                      >
                        Pause
                      </button>
                    )}
                    {listeningStatus === 'paused' && (
                      <button
                        type="button"
                        onClick={resumeListening}
                        className="px-2.5 py-1.5 rounded-md bg-emerald-600 text-white font-medium hover:bg-emerald-700"
                      >
                        Resume
                      </button>
                    )}
                    {listeningStatus !== 'idle' && (
                      <button
                        type="button"
                        onClick={stopListening}
                        className="px-2.5 py-1.5 rounded-md border border-slate-300 dark:border-slate-700"
                      >
                        Stop
                      </button>
                    )}
                  </div>
                </div>

                {audioError && (
                  <div className="p-2.5 rounded-lg border border-rose-200 dark:border-rose-900 bg-rose-50 dark:bg-rose-950/30 text-rose-700 dark:text-rose-300">
                    {audioError}
                  </div>
                )}

                {interimTranscript && (
                  <div className="p-2.5 rounded-lg border border-indigo-200 dark:border-indigo-900 bg-indigo-50/40 dark:bg-indigo-950/20 italic text-slate-600 dark:text-slate-300">
                    {interimTranscript}
                  </div>
                )}

                <div className="space-y-2">
                  {transcriptLines.map((line) => (
                    <div
                      key={line.id}
                      className="p-2.5 rounded-lg border border-slate-200 dark:border-slate-800 space-y-1"
                    >
                      <div className="flex items-center justify-between text-[10px] text-slate-500">
                        <span>Speaker est: {line.speakerGuess || 'analyzing...'}</span>
                        <span>{line.signal?.replace('_', ' ') || ''}</span>
                      </div>
                      <p className="text-slate-800 dark:text-slate-200">{line.text}</p>
                      {line.reply && (
                        <button
                          type="button"
                          onClick={() => {
                            setCopilotTab('student_qa');
                            askCopilot('student_question', line.text);
                          }}
                          className="text-[11px] font-medium text-indigo-600 dark:text-indigo-400 hover:underline"
                        >
                          Generate Full Answer →
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Quick Prompt Presets */}
            {copilotTab === 'chat' && (
              <div className="flex flex-wrap gap-1.5">
                {[
                  'Explain in simpler language',
                  'Give a real-world example',
                  'What should I explain next?',
                  'Questions I can ask students',
                ].map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => askCopilot('ask_ai', preset)}
                    className="px-2 py-1 rounded-md border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-[11px]"
                  >
                    {preset}
                  </button>
                ))}
              </div>
            )}

            {copilotTab === 'coding' && (
              <div className="flex items-center gap-2">
                <Code2 className="w-3.5 h-3.5 text-slate-400" />
                <select
                  value={codeLang}
                  onChange={(e) => setCodeLang(e.target.value)}
                  className="flex-1 px-2 py-1 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                >
                  {['Python', 'TypeScript', 'JavaScript', 'Java', 'C#', 'C++', 'SQL'].map((l) => (
                    <option key={l}>{l}</option>
                  ))}
                </select>
              </div>
            )}

            {copilotTab === 'student_qa' && latestQuestionText && (
              <div className="space-y-2">
                <div className="p-2.5 rounded-lg bg-amber-50/60 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900/50">
                  <p className="font-semibold text-amber-800 dark:text-amber-300">
                    Active Student Question
                  </p>
                  <p className="mt-0.5 text-slate-800 dark:text-slate-200">{latestQuestionText}</p>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {[
                    { mode: 'explain_simply' as const, label: 'Explain Simply' },
                    { mode: 'explain_depth' as const, label: 'In Depth' },
                    { mode: 'another_example' as const, label: 'Another Example' },
                    { mode: 'show_code' as const, label: 'Show Code' },
                    { mode: 'show_diagram' as const, label: 'Show Diagram' },
                  ].map((btn) => (
                    <button
                      key={btn.mode}
                      type="button"
                      onClick={() => askCopilot(btn.mode, latestQuestionText)}
                      className="px-2 py-1 rounded border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-[11px]"
                    >
                      {btn.label}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {copilotError && (
              <div className="p-2.5 rounded-lg border border-rose-200 dark:border-rose-900 bg-rose-50 dark:bg-rose-950/30 text-rose-700 dark:text-rose-300 flex items-start gap-2">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{copilotError}</span>
              </div>
            )}

            {copilotLoading && (
              <div className="py-6 flex items-center justify-center gap-2 text-slate-500">
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>Thinking with course context...</span>
              </div>
            )}

            {latestAnswer && !copilotLoading && copilotTab !== 'audio' && (
              <div className="space-y-3 p-3 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
                <div>
                  <p className="font-semibold text-indigo-600 dark:text-indigo-400">
                    Say to Students:
                  </p>
                  <p className="text-slate-900 dark:text-slate-100 mt-1 leading-relaxed">
                    {latestAnswer.conversationalReply}
                  </p>
                </div>
                <div className="pt-2 border-t border-slate-200 dark:border-slate-800">
                  <p className="font-semibold text-slate-700 dark:text-slate-300">Details</p>
                  <p className="text-slate-600 dark:text-slate-400 mt-1 leading-relaxed">
                    {latestAnswer.detailedExplanation}
                  </p>
                </div>
                {latestAnswer.realWorldExample && (
                  <p className="text-slate-600 dark:text-slate-400">
                    <strong>Example:</strong> {latestAnswer.realWorldExample}
                  </p>
                )}
                {latestAnswer.codeExample?.code && (
                  <CodeBlock
                    code={latestAnswer.codeExample.code}
                    language={latestAnswer.codeExample.language}
                  />
                )}
                {latestAnswer.diagram && latestAnswer.diagram.nodes?.length > 0 && (
                  <DiagramRenderer diagram={latestAnswer.diagram} />
                )}
                {latestAnswer.officialSourcesCited &&
                  latestAnswer.officialSourcesCited.length > 0 && (
                    <p className="text-[11px] text-slate-500">
                      Sources: {latestAnswer.officialSourcesCited.join(' · ')}
                    </p>
                  )}
              </div>
            )}

            {/* Recent History */}
            {copilotTab === 'chat' && copilotLogs.length > 0 && (
              <div className="pt-2 border-t border-slate-200 dark:border-slate-800 space-y-2">
                <p className="text-[11px] font-medium text-slate-500">Recent Session Prompts</p>
                {copilotLogs.slice(0, 4).map((log) => (
                  <div
                    key={log.id}
                    className="p-2 rounded border border-slate-200 dark:border-slate-800 text-[11px]"
                  >
                    <p className="font-medium text-slate-800 dark:text-slate-200 truncate">
                      {log.prompt}
                    </p>
                    <p className="text-slate-500 dark:text-slate-400 line-clamp-2 mt-0.5">
                      {log.response}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Ask AI Input Bar */}
          {copilotTab !== 'audio' && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                const mode =
                  copilotTab === 'student_qa'
                    ? 'student_question'
                    : copilotTab === 'coding'
                      ? 'coding_assistant'
                      : copilotTab === 'reference'
                        ? 'technical_reference'
                        : 'ask_ai';
                askCopilot(mode, askInput);
                setAskInput('');
              }}
              className="p-3 border-t border-slate-200 dark:border-slate-800 flex items-center gap-2"
            >
              <MessageSquare className="w-4 h-4 text-slate-400 shrink-0" />
              <input
                type="text"
                value={askInput}
                onChange={(e) => setAskInput(e.target.value)}
                placeholder={
                  copilotTab === 'student_qa'
                    ? 'Enter student question...'
                    : copilotTab === 'coding'
                      ? `Ask ${codeLang} coding help...`
                      : copilotTab === 'reference'
                        ? 'Look up API / docs...'
                        : 'Ask AI Copilot...'
                }
                className="flex-1 min-w-0 px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
              <button
                type="submit"
                disabled={copilotLoading || !askInput.trim()}
                className="p-2 rounded-lg bg-indigo-600 text-white hover:bg-indigo-700 disabled:opacity-50"
              >
                <Send className="w-3.5 h-3.5" />
              </button>
            </form>
          )}
        </aside>
      </div>
    </div>
  );
};
