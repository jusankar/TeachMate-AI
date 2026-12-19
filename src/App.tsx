import React, { useEffect, useState } from 'react';
import { onAuthStateChanged, User } from 'firebase/auth';
import {
  Award,
  BookOpen,
  BookPlus,
  ClipboardCheck,
  ClipboardList,
  Eye,
  FlaskConical,
  FolderGit2,
  FolderKanban,
  History,
  LayoutDashboard,
  Layers,
  LogOut,
  Menu,
  Moon,
  Play,
  Settings,
  Sun,
  User as UserIcon,
  Wrench,
  X,
} from 'lucide-react';
import { auth, signOutUser } from './lib/firebase';
import {
  addCopilotLog,
  addReferenceDoc,
  createCourse,
  createSummary,
  deleteAssessment,
  deleteCourse,
  deleteMeeting,
  deleteProgram,
  deleteReferenceDoc,
  deleteTopic,
  getOrCreateUserProfile,
  getProjectContext,
  listAssessments,
  listCopilotLogs,
  listCourses,
  listMeetings,
  listPresentations,
  listPrograms,
  listReferenceDocs,
  listSessionStates,
  listSummaries,
  listTopics,
  saveAssessment,
  saveMeeting,
  savePresentation,
  saveProgram,
  saveProjectContext,
  saveSessionState,
  saveTopic,
  updateCourse,
  updateUserProfile,
} from './lib/firestoreStore';
import { aiApi } from './lib/apiClient';
import { seedSampleCourseForUser } from './lib/sampleCourseSeed';
import { ErrorBoundary } from './components/ErrorBoundary';
import { AuthGate } from './components/AuthGate';
import { DashboardView } from './components/DashboardView';
import { ProgramsView } from './components/ProgramsView';
import { CourseLibraryView, CreateCourseView } from './components/CoursesView';
import { CoursePreviewView, CurriculumBuilderView } from './components/CurriculumBuilderView';
import { MeetingPrepView } from './components/MeetingPrepView';
import { LiveWorkspaceView } from './components/LiveWorkspaceView';
import { LabCoachView } from './components/LabCoachView';
import { TroubleshootingView } from './components/TroubleshootingView';
import { ProjectContextView } from './components/ProjectContextView';
import {
  MeetingHistoryView,
  SessionSummaryView,
} from './components/HistoryAndSummariesView';
import { AssessmentsView } from './components/AssessmentsView';
import { SettingsView, TrainerProfileView } from './components/ProfileSettingsView';
import { FloatingHud } from './components/FloatingHud';
import type {
  AppScreen,
  Assessment,
  CopilotLog,
  Course,
  FontSizeOption,
  Meeting,
  MeetingPresentation,
  Program,
  ProjectContext,
  ReferenceDoc,
  SessionState,
  SessionSummary,
  ThemeMode,
  Topic,
  UserProfile,
} from './types/teachmate';

const SCREEN_TITLES: Record<AppScreen, string> = {
  dashboard: 'Dashboard',
  programs: 'Program Management',
  courses: 'Course Library',
  create_course: 'Create Course',
  curriculum_builder: 'Curriculum Builder',
  course_preview: 'Course Preview',
  meeting_prep: 'Meeting Preparation',
  live_workspace: 'Live Teaching Workspace',
  lab_coach: 'Practical Lab Coach',
  troubleshooting: 'Practical Troubleshooting',
  project_context: 'Project Context Memory',
  meeting_history: 'Meeting History',
  session_summary: 'Session Summary',
  assessments: 'Assessments',
  profile: 'Trainer Profile',
  settings: 'Settings',
};

function MainApp() {
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);

  const [screen, setScreen] = useState<AppScreen>('dashboard');
  const [theme, setTheme] = useState<ThemeMode>('light');
  const [fontSize, setFontSize] = useState<FontSizeOption>('md');
  const [focusMode, setFocusMode] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [showHud, setShowHud] = useState(false);
  const [hudListeningStatus, setHudListeningStatus] = useState<'idle' | 'listening' | 'paused'>('idle');
  const [hudLatestQuestion, setHudLatestQuestion] = useState<string>('');
  const [aiConfigured, setAiConfigured] = useState<boolean>(true);

  const [programs, setPrograms] = useState<Program[]>([]);
  const [courses, setCourses] = useState<Course[]>([]);
  const [activeCourseId, setActiveCourseId] = useState<string | null>(null);
  const [activeMeetingId, setActiveMeetingId] = useState<string | null>(null);
  const [activeTopicId, setActiveTopicId] = useState<string | null>(null);

  const [meetings, setMeetings] = useState<Meeting[]>([]);
  const [topics, setTopics] = useState<Topic[]>([]);
  const [sessionStates, setSessionStates] = useState<SessionState[]>([]);
  const [projectContext, setProjectContext] = useState<ProjectContext | null>(null);
  const [referenceDocs, setReferenceDocs] = useState<ReferenceDoc[]>([]);
  const [copilotLogs, setCopilotLogs] = useState<CopilotLog[]>([]);
  const [assessments, setAssessments] = useState<Assessment[]>([]);
  const [summaries, setSummaries] = useState<SessionSummary[]>([]);
  const [presentations, setPresentations] = useState<MeetingPresentation[]>([]);
  const [loadingData, setLoadingData] = useState(false);

  // Apply Tailwind v4 .dark class on <html>
  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
  }, [theme]);

  useEffect(() => {
    aiApi
      .checkHealth()
      .then((h) => setAiConfigured(h.aiConfigured))
      .catch(() => setAiConfigured(false));
  }, []);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (nextUser) => {
      setUser(nextUser);
      setAuthReady(true);
      if (nextUser) {
        await loadUserWorkspace(nextUser);
      } else {
        setProfile(null);
        setCourses([]);
        setPrograms([]);
      }
    });
    return unsub;
  }, []);

  const loadUserWorkspace = async (u: User) => {
    setLoadingData(true);
    try {
      const [prof, progs, crsList] = await Promise.all([
        getOrCreateUserProfile({
          uid: u.uid,
          displayName: u.displayName,
          email: u.email,
        }),
        listPrograms(u.uid),
        listCourses(u.uid),
      ]);
      setProfile(prof);
      setTheme(prof.defaultTheme || 'light');
      setFontSize(prof.fontSize || 'md');
      aiApi.setModelPreferences(prof.preferredModel || 'auto', prof.autoFallbackModel ?? true);
      setPrograms(progs);
      setCourses(crsList);

      // Check URL params for extended monitor popout (?view=live&courseId=...&meetingId=...)
      const params = new URLSearchParams(window.location.search);
      const urlView = params.get('view');
      const urlCourseId = params.get('courseId');
      const urlMeetingId = params.get('meetingId');

      const chosenCourseId =
        urlCourseId && crsList.some((c) => c.id === urlCourseId)
          ? urlCourseId
          : crsList[0]?.id || null;

      if (chosenCourseId) {
        await loadCourseChildren(u.uid, chosenCourseId, urlMeetingId);
      }

      if (urlView === 'live' && chosenCourseId) {
        setScreen('live_workspace');
        if (prof.liveDefaultDark) setTheme('dark');
        setFocusMode(true);
      }
    } finally {
      setLoadingData(false);
    }
  };

  const loadCourseChildren = async (
    uid: string,
    courseId: string,
    preferredMeetingId?: string | null
  ) => {
    setActiveCourseId(courseId);
    const [mtgs, tops, states, ctx, docs, logs, asms, sums, decks] = await Promise.all([
      listMeetings(uid, courseId),
      listTopics(uid, courseId),
      listSessionStates(uid, courseId),
      getProjectContext(courseId),
      listReferenceDocs(uid, courseId),
      listCopilotLogs(uid, courseId),
      listAssessments(uid, courseId),
      listSummaries(uid, courseId),
      listPresentations(uid, courseId),
    ]);
    setMeetings(mtgs);
    setTopics(tops);
    setSessionStates(states);
    setProjectContext(ctx);
    setReferenceDocs(docs);
    setCopilotLogs(logs);
    setAssessments(asms);
    setSummaries(sums);
    setPresentations(decks);

    const chosenMeeting =
      preferredMeetingId && mtgs.some((m) => m.id === preferredMeetingId)
        ? preferredMeetingId
        : mtgs[0]?.id || null;
    setActiveMeetingId(chosenMeeting);
    const firstTopic = tops.find((t) => t.meetingId === chosenMeeting) || tops[0];
    setActiveTopicId(firstTopic?.id || null);
  };

  const navigate = (nextScreen: AppScreen, meetingId?: string, topicId?: string) => {
    if (meetingId) setActiveMeetingId(meetingId);
    if (topicId) setActiveTopicId(topicId);
    if (nextScreen === 'live_workspace' && (profile?.liveDefaultDark ?? true)) {
      setTheme('dark');
    }
    if (nextScreen !== 'live_workspace') {
      setFocusMode(false);
    }
    setScreen(nextScreen);
    setMobileMenuOpen(false);
  };

  if (!authReady) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 dark:bg-slate-950 text-slate-500 text-sm">
        Initializing TeachMate AI workspace...
      </div>
    );
  }

  if (!user) {
    return <AuthGate />;
  }

  const activeCourse = courses.find((c) => c.id === activeCourseId) || null;
  const activeMeeting = meetings.find((m) => m.id === activeMeetingId) || meetings[0] || null;
  const activeSessionState = activeMeeting
    ? sessionStates.find((s) => s.meetingId === activeMeeting.id) || null
    : null;
  const activeTopic = topics.find((t) => t.id === activeTopicId) || null;

  const navGroups: Array<{
    heading: string;
    items: Array<{ id: AppScreen; label: string; icon: React.ReactNode }>;
  }> = [
    {
      heading: 'Overview',
      items: [
        { id: 'dashboard', label: 'Dashboard', icon: <LayoutDashboard className="w-4 h-4" /> },
        { id: 'programs', label: 'Programs', icon: <FolderKanban className="w-4 h-4" /> },
        { id: 'courses', label: 'Course Library', icon: <BookOpen className="w-4 h-4" /> },
        { id: 'create_course', label: 'Create Course', icon: <BookPlus className="w-4 h-4" /> },
      ],
    },
    {
      heading: 'Curriculum & Prep',
      items: [
        { id: 'curriculum_builder', label: 'Curriculum Builder', icon: <Layers className="w-4 h-4" /> },
        { id: 'course_preview', label: 'Course Preview', icon: <Eye className="w-4 h-4" /> },
        { id: 'meeting_prep', label: 'Meeting Prep', icon: <ClipboardCheck className="w-4 h-4" /> },
      ],
    },
    {
      heading: 'Live Teaching',
      items: [
        { id: 'live_workspace', label: 'Live Workspace', icon: <Play className="w-4 h-4" /> },
        { id: 'lab_coach', label: 'Practical Lab Coach', icon: <FlaskConical className="w-4 h-4" /> },
        { id: 'troubleshooting', label: 'Troubleshooting', icon: <Wrench className="w-4 h-4" /> },
      ],
    },
    {
      heading: 'Continuity & Admin',
      items: [
        { id: 'project_context', label: 'Project Context', icon: <FolderGit2 className="w-4 h-4" /> },
        { id: 'meeting_history', label: 'Meeting History', icon: <History className="w-4 h-4" /> },
        { id: 'session_summary', label: 'Session Summary', icon: <ClipboardList className="w-4 h-4" /> },
        { id: 'assessments', label: 'Assessments', icon: <Award className="w-4 h-4" /> },
        { id: 'profile', label: 'Trainer Profile', icon: <UserIcon className="w-4 h-4" /> },
        { id: 'settings', label: 'Settings', icon: <Settings className="w-4 h-4" /> },
      ],
    },
  ];

  const handleEndAndSummarize = async (meetingId: string, elapsedSeconds: number) => {
    if (!activeCourse) return;
    const mtg = meetings.find((m) => m.id === meetingId);
    if (!mtg) return;
    const state = sessionStates.find((s) => s.meetingId === meetingId);
    const mtgTopics = topics.filter((t) => t.meetingId === meetingId);
    const completedIds = state?.completedTopicIds || [];

    const completedTitles = mtgTopics
      .filter((t) => completedIds.includes(t.id))
      .map((t) => t.title);
    const pendingTitles = mtgTopics
      .filter((t) => !completedIds.includes(t.id))
      .map((t) => t.title);

    const stepsCompleted = (state?.completedStepIndices || []).map((i) => `Step ${i + 1}`);
    const questions = copilotLogs
      .filter((l) => l.meetingId === meetingId && l.category === 'student_question')
      .map((l) => l.prompt);
    const errs = (state?.errorHistory || []).map((e) => e.errorIdentification);

    const aiSum = await aiApi.generateSummary({
      courseTitle: activeCourse.title,
      meetingTitle: mtg.title,
      actualDurationMinutes: Math.max(1, Math.round(elapsedSeconds / 60)),
      topicsCompleted: completedTitles,
      topicsPending: pendingTitles,
      practicalStepsCompleted: stepsCompleted,
      questionsAsked: questions,
      errorsEncountered: errs,
      trainerNotes: state?.liveTrainerNotes || mtg.trainerNotes,
      currentProjectContext: projectContext?.projectName,
    });

    const created = await createSummary(user.uid, activeCourse.id, {
      meetingId: mtg.id,
      meetingTitle: mtg.title,
      actualDurationMinutes: Math.max(1, Math.round(elapsedSeconds / 60)),
      topicsCovered: aiSum.topicsCovered,
      practicalWorkCompleted: aiSum.practicalWorkCompleted,
      questionsAsked: aiSum.questionsAsked,
      problemsEncountered: aiSum.problemsEncountered,
      pendingActivities: aiSum.pendingActivities,
      suggestedHomework: aiSum.suggestedHomework,
      nextMeetingPrepNotes: aiSum.nextMeetingPrepNotes,
    });

    await saveMeeting(user.uid, activeCourse.id, {
      ...mtg,
      status: 'completed',
    });

    if (projectContext && aiSum.projectMemoryUpdates) {
      const mergedCompleted = Array.from(
        new Set([
          ...(projectContext.completedFeatures || []),
          ...(aiSum.projectMemoryUpdates.newlyCompletedFeatures || []),
        ])
      );
      const updatedCtx = await saveProjectContext(user.uid, activeCourse.id, {
        ...projectContext,
        completedFeatures: mergedCompleted,
        pendingFeatures:
          aiSum.projectMemoryUpdates.remainingPendingFeatures.length > 0
            ? aiSum.projectMemoryUpdates.remainingPendingFeatures
            : projectContext.pendingFeatures,
        knownIssues: Array.from(
          new Set([
            ...(projectContext.knownIssues || []),
            ...(aiSum.projectMemoryUpdates.newKnownIssues || []),
          ])
        ),
      });
      setProjectContext(updatedCtx);
    }

    setSummaries((prev) => [created, ...prev]);
    setMeetings((prev) =>
      prev.map((m) => (m.id === mtg.id ? { ...m, status: 'completed' } : m))
    );
    setScreen('session_summary');
  };

  return (
    <div className="min-h-screen flex bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100">
      {/* Sidebar Navigation (Hidden in Focus Mode) */}
      {!focusMode && (
        <aside
          className={`${
            mobileMenuOpen ? 'fixed inset-y-0 left-0 z-40 flex' : 'hidden lg:flex'
          } w-60 flex-col border-r border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shrink-0`}
        >
          <div className="h-14 px-5 flex items-center justify-between border-b border-slate-200 dark:border-slate-800">
            <span className="text-base font-bold tracking-tight font-display">
              TeachMate AI
            </span>
            <button
              type="button"
              onClick={() => setMobileMenuOpen(false)}
              className="lg:hidden p-1 text-slate-400"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <nav className="flex-1 overflow-y-auto p-3 space-y-5">
            {navGroups.map((group) => (
              <div key={group.heading} className="space-y-1">
                <p className="px-3 text-[11px] font-semibold text-slate-400 dark:text-slate-500">
                  {group.heading}
                </p>
                {group.items.map((item) => {
                  const active = screen === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => navigate(item.id)}
                      className={`w-full flex items-center gap-2.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${
                        active
                          ? 'bg-indigo-50 dark:bg-indigo-950/50 text-indigo-700 dark:text-indigo-300'
                          : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                      }`}
                    >
                      {item.icon}
                      <span className="truncate">{item.label}</span>
                    </button>
                  );
                })}
              </div>
            ))}
          </nav>

          <div className="p-3 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2">
            <div className="min-w-0">
              <p className="text-xs font-medium truncate">{profile?.displayName || user.email}</p>
              <p className="text-[11px] text-slate-500 truncate">{user.email}</p>
            </div>
            <button
              type="button"
              onClick={() => signOutUser()}
              className="p-1.5 text-slate-400 hover:text-slate-900 dark:hover:text-white rounded"
              title="Sign Out"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </aside>
      )}

      {/* Main Content Shell */}
      <div className="flex-1 flex flex-col min-w-0">
        {!focusMode && (
          <header className="h-14 px-4 lg:px-6 border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex items-center justify-between gap-4 shrink-0">
            <div className="flex items-center gap-3 min-w-0">
              <button
                type="button"
                onClick={() => setMobileMenuOpen(true)}
                className="lg:hidden p-1.5 text-slate-500 hover:text-slate-900 dark:hover:text-white"
              >
                <Menu className="w-5 h-5" />
              </button>
              <div className="flex items-center gap-2 text-xs sm:text-sm min-w-0">
                <span className="text-slate-400 hidden sm:inline">Workspace</span>
                <span className="text-slate-300 hidden sm:inline">/</span>
                {activeCourse && (
                  <>
                    <select
                      value={activeCourse.id}
                      onChange={(e) => loadCourseChildren(user.uid, e.target.value)}
                      className="max-w-[180px] truncate text-xs sm:text-sm font-medium bg-transparent border border-slate-200 dark:border-slate-700 rounded-md px-2 py-1"
                    >
                      {courses.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.title}
                        </option>
                      ))}
                    </select>
                    <span className="text-slate-300">/</span>
                  </>
                )}
                <span className="font-semibold text-slate-900 dark:text-white truncate">
                  {SCREEN_TITLES[screen]}
                </span>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
                className="p-2 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
                title="Toggle Light / Dark Mode"
              >
                {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
              </button>
              <button
                type="button"
                onClick={() => navigate('live_workspace')}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold rounded-lg bg-indigo-600 text-white hover:bg-indigo-700 whitespace-nowrap"
              >
                <Play className="w-3.5 h-3.5" />
                Live Mode
              </button>
            </div>
          </header>
        )}

        {!aiConfigured && (
          <div className="mx-6 mt-4 p-3 rounded-lg border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/30 text-xs text-amber-800 dark:text-amber-300">
            AI Copilot requires <span className="font-mono">GEMINI_API_KEY</span> configured in Settings &gt; Secrets. Persistence and manual workspace tools remain fully active.
          </div>
        )}

        <main className={`flex-1 overflow-y-auto ${focusMode ? 'p-4' : 'p-6'}`}>
          {loadingData ? (
            <div className="max-w-4xl mx-auto py-16 text-center text-sm text-slate-500">
              Loading course workspace...
            </div>
          ) : (
            <>
              {screen === 'dashboard' && (
                <DashboardView
                  profile={profile}
                  courses={courses}
                  activeCourse={activeCourse}
                  meetings={meetings}
                  topics={topics}
                  sessionStates={sessionStates}
                  onSelectCourse={(id) => loadCourseChildren(user.uid, id)}
                  onNavigate={navigate}
                  onSeedSample={async () => {
                    const newCourseId = await seedSampleCourseForUser(
                      user.uid,
                      profile?.displayName || 'Lead Trainer'
                    );
                    const updatedCourses = await listCourses(user.uid);
                    const updatedProgs = await listPrograms(user.uid);
                    setCourses(updatedCourses);
                    setPrograms(updatedProgs);
                    await loadCourseChildren(user.uid, newCourseId);
                  }}
                />
              )}

              {screen === 'programs' && (
                <ProgramsView
                  programs={programs}
                  courses={courses}
                  onSaveProgram={async (p) => {
                    const saved = await saveProgram(user.uid, p);
                    setPrograms((prev) => {
                      const idx = prev.findIndex((item) => item.id === saved.id);
                      if (idx >= 0) {
                        const copy = [...prev];
                        copy[idx] = saved;
                        return copy;
                      }
                      return [saved, ...prev];
                    });
                  }}
                  onDeleteProgram={async (id) => {
                    await deleteProgram(id);
                    setPrograms((prev) => prev.filter((p) => p.id !== id));
                  }}
                  onSelectCourse={(id) => {
                    loadCourseChildren(user.uid, id);
                    navigate('curriculum_builder');
                  }}
                />
              )}

              {screen === 'courses' && (
                <CourseLibraryView
                  courses={courses}
                  programs={programs}
                  activeCourseId={activeCourseId}
                  onSelectCourse={(id) => loadCourseChildren(user.uid, id)}
                  onDeleteCourse={async (id) => {
                    await deleteCourse(id);
                    const next = courses.filter((c) => c.id !== id);
                    setCourses(next);
                    if (activeCourseId === id) {
                      if (next[0]) await loadCourseChildren(user.uid, next[0].id);
                      else {
                        setActiveCourseId(null);
                        setMeetings([]);
                        setTopics([]);
                      }
                    }
                  }}
                  onNavigate={navigate}
                />
              )}

              {screen === 'create_course' && (
                <CreateCourseView
                  programs={programs}
                  onCancel={() => navigate('courses')}
                  onCreateCourseWithCurriculum={async (courseInput, generated, refDocs) => {
                    const created = await createCourse(user.uid, courseInput);
                    if (refDocs) {
                      for (const d of refDocs) {
                        await addReferenceDoc(user.uid, created.id, {
                          title: d.title,
                          docType: 'documentation',
                          content: d.content,
                        });
                      }
                    }
                    if (generated) {
                      for (const gm of generated.meetings) {
                        const savedMtg = await saveMeeting(user.uid, created.id, {
                          id: '',
                          moduleTitle: gm.moduleTitle,
                          orderIndex: gm.orderIndex,
                          title: gm.title,
                          objective: gm.objective,
                          durationMinutes: gm.durationMinutes,
                          status: 'draft',
                          isReady: false,
                          recapFromPrevious: gm.recapFromPrevious,
                        });
                        for (const gt of gm.topics) {
                          await saveTopic(user.uid, created.id, {
                            id: '',
                            meetingId: savedMtg.id,
                            orderIndex: gt.orderIndex,
                            title: gt.title,
                            durationMinutes: gt.durationMinutes,
                            topicType: gt.topicType,
                            isEssential: gt.isEssential,
                            isApproved: false,
                          });
                        }
                      }
                    }
                    setCourses((prev) => [created, ...prev]);
                    await loadCourseChildren(user.uid, created.id);
                    navigate('curriculum_builder');
                  }}
                />
              )}

              {screen === 'curriculum_builder' && (
                <CurriculumBuilderView
                  course={activeCourse}
                  meetings={meetings}
                  topics={topics}
                  presentations={presentations}
                  profile={profile}
                  projectContext={projectContext}
                  referenceDocs={referenceDocs}
                  onSaveMeeting={async (m) => {
                    const saved = await saveMeeting(user.uid, activeCourse!.id, m);
                    setMeetings((prev) => {
                      const idx = prev.findIndex((item) => item.id === saved.id);
                      if (idx >= 0) {
                        const copy = [...prev];
                        copy[idx] = saved;
                        return copy.sort((a, b) => a.orderIndex - b.orderIndex);
                      }
                      return [...prev, saved].sort((a, b) => a.orderIndex - b.orderIndex);
                    });
                    return saved;
                  }}
                  onDeleteMeeting={async (meetingId) => {
                    const meetingTopics = topics.filter((t) => t.meetingId === meetingId);
                    await deleteMeeting(activeCourse!.id, meetingId);
                    for (const mt of meetingTopics) {
                      await deleteTopic(activeCourse!.id, mt.id);
                    }
                    setMeetings((prev) => prev.filter((m) => m.id !== meetingId));
                    setTopics((prev) => prev.filter((t) => t.meetingId !== meetingId));
                    if (activeMeetingId === meetingId) {
                      setActiveMeetingId(null);
                    }
                  }}
                  onSaveTopic={async (t) => {
                    const saved = await saveTopic(user.uid, activeCourse!.id, t);
                    setTopics((prev) => {
                      const idx = prev.findIndex((item) => item.id === saved.id);
                      if (idx >= 0) {
                        const copy = [...prev];
                        copy[idx] = saved;
                        return copy.sort((a, b) => a.orderIndex - b.orderIndex);
                      }
                      return [...prev, saved].sort((a, b) => a.orderIndex - b.orderIndex);
                    });
                    return saved;
                  }}
                  onDeleteTopic={async (topicId) => {
                    await deleteTopic(activeCourse!.id, topicId);
                    setTopics((prev) => prev.filter((t) => t.id !== topicId));
                  }}
                  onSavePresentation={async (meetingId, deck) => {
                    const saved = await savePresentation(user.uid, activeCourse!.id, meetingId, deck);
                    setPresentations((prev) => {
                      const idx = prev.findIndex((p) => p.meetingId === saved.meetingId);
                      if (idx >= 0) {
                        const copy = [...prev];
                        copy[idx] = saved;
                        return copy;
                      }
                      return [...prev, saved];
                    });
                    return saved;
                  }}
                  onNavigate={navigate}
                />
              )}

              {screen === 'course_preview' && (
                <CoursePreviewView
                  course={activeCourse}
                  meetings={meetings}
                  topics={topics}
                  presentations={presentations}
                  onSavePresentation={async (meetingId, deck) => {
                    const saved = await savePresentation(user.uid, activeCourse!.id, meetingId, deck);
                    setPresentations((prev) => {
                      const idx = prev.findIndex((p) => p.meetingId === saved.meetingId);
                      if (idx >= 0) {
                        const copy = [...prev];
                        copy[idx] = saved;
                        return copy;
                      }
                      return [...prev, saved];
                    });
                    return saved;
                  }}
                  onNavigate={navigate}
                />
              )}

              {screen === 'meeting_prep' && (
                <MeetingPrepView
                  course={activeCourse}
                  meetings={meetings}
                  activeMeetingId={activeMeetingId}
                  topics={topics}
                  presentations={presentations}
                  profile={profile}
                  projectContext={projectContext}
                  referenceDocs={referenceDocs}
                  onSelectMeeting={(id) => setActiveMeetingId(id)}
                  onSaveMeeting={async (m) => {
                    const saved = await saveMeeting(user.uid, activeCourse!.id, m);
                    setMeetings((prev) =>
                      prev.map((item) => (item.id === saved.id ? saved : item))
                    );
                    return saved;
                  }}
                  onSaveTopic={async (t) => {
                    const saved = await saveTopic(user.uid, activeCourse!.id, t);
                    setTopics((prev) => {
                      const idx = prev.findIndex((item) => item.id === saved.id);
                      if (idx >= 0) {
                        const copy = [...prev];
                        copy[idx] = saved;
                        return copy.sort((a, b) => a.orderIndex - b.orderIndex);
                      }
                      return [...prev, saved].sort((a, b) => a.orderIndex - b.orderIndex);
                    });
                    return saved;
                  }}
                  onDeleteTopic={async (topicId) => {
                    await deleteTopic(activeCourse!.id, topicId);
                    setTopics((prev) => prev.filter((t) => t.id !== topicId));
                  }}
                  onSavePresentation={async (meetingId, deck) => {
                    const saved = await savePresentation(user.uid, activeCourse!.id, meetingId, deck);
                    setPresentations((prev) => {
                      const idx = prev.findIndex((p) => p.meetingId === saved.meetingId);
                      if (idx >= 0) {
                        const copy = [...prev];
                        copy[idx] = saved;
                        return copy;
                      }
                      return [...prev, saved];
                    });
                    return saved;
                  }}
                  onNavigate={navigate}
                />
              )}

              {screen === 'live_workspace' && (
                <LiveWorkspaceView
                  course={activeCourse}
                  meetings={meetings}
                  activeMeetingId={activeMeetingId}
                  topics={topics}
                  sessionState={activeSessionState}
                  projectContext={projectContext}
                  referenceDocs={referenceDocs}
                  copilotLogs={copilotLogs}
                  fontSize={fontSize}
                  focusMode={focusMode}
                  showHud={showHud}
                  onToggleFocusMode={() => setFocusMode(!focusMode)}
                  onToggleHud={() => setShowHud(!showHud)}
                  onChangeFontSize={(sz) => setFontSize(sz)}
                  onSaveSessionState={async (meetingId, state) => {
                    await saveSessionState(user.uid, activeCourse!.id, meetingId, state);
                    setSessionStates((prev) => {
                      const nextItem: SessionState = {
                        ...state,
                        ownerId: user.uid,
                        courseId: activeCourse!.id,
                        meetingId,
                      };
                      const idx = prev.findIndex((s) => s.meetingId === meetingId);
                      if (idx >= 0) {
                        const copy = [...prev];
                        copy[idx] = nextItem;
                        return copy;
                      }
                      return [...prev, nextItem];
                    });
                  }}
                  onSaveTopic={async (t) => {
                    const saved = await saveTopic(user.uid, activeCourse!.id, t);
                    setTopics((prev) => {
                      const idx = prev.findIndex((item) => item.id === saved.id);
                      if (idx >= 0) {
                        const copy = [...prev];
                        copy[idx] = saved;
                        return copy.sort((a, b) => a.orderIndex - b.orderIndex);
                      }
                      return [...prev, saved].sort((a, b) => a.orderIndex - b.orderIndex);
                    });
                    return saved;
                  }}
                  onAddCopilotLog={async (entry) => {
                    const created = await addCopilotLog(user.uid, activeCourse!.id, entry);
                    setCopilotLogs((prev) => [created, ...prev]);
                  }}
                  onNavigate={navigate}
                  onEndAndSummarize={handleEndAndSummarize}
                  onListeningChange={(st, q) => {
                    setHudListeningStatus(st);
                    if (q) setHudLatestQuestion(q);
                  }}
                />
              )}

              {screen === 'lab_coach' && (
                <LabCoachView
                  course={activeCourse}
                  meetings={meetings}
                  topics={topics}
                  activeMeetingId={activeMeetingId}
                  activeTopicId={activeTopicId}
                  sessionStates={sessionStates}
                  projectContext={projectContext}
                  onSelectTopic={(mId, tId) => {
                    setActiveMeetingId(mId);
                    setActiveTopicId(tId);
                  }}
                  onSaveTopic={async (t) => {
                    const saved = await saveTopic(user.uid, activeCourse!.id, t);
                    setTopics((prev) =>
                      prev.map((item) => (item.id === saved.id ? saved : item))
                    );
                    return saved;
                  }}
                  onSaveSessionState={async (meetingId, state) => {
                    await saveSessionState(user.uid, activeCourse!.id, meetingId, state);
                    setSessionStates((prev) => {
                      const nextItem: SessionState = {
                        ...state,
                        ownerId: user.uid,
                        courseId: activeCourse!.id,
                        meetingId,
                      };
                      const idx = prev.findIndex((s) => s.meetingId === meetingId);
                      if (idx >= 0) {
                        const copy = [...prev];
                        copy[idx] = nextItem;
                        return copy;
                      }
                      return [...prev, nextItem];
                    });
                  }}
                  onNavigate={navigate}
                />
              )}

              {screen === 'troubleshooting' && (
                <TroubleshootingView
                  course={activeCourse}
                  meetings={meetings}
                  topics={topics}
                  activeMeetingId={activeMeetingId}
                  activeTopicId={activeTopicId}
                  sessionStates={sessionStates}
                  onSaveSessionState={async (meetingId, state) => {
                    await saveSessionState(user.uid, activeCourse!.id, meetingId, state);
                    setSessionStates((prev) => {
                      const nextItem: SessionState = {
                        ...state,
                        ownerId: user.uid,
                        courseId: activeCourse!.id,
                        meetingId,
                      };
                      const idx = prev.findIndex((s) => s.meetingId === meetingId);
                      if (idx >= 0) {
                        const copy = [...prev];
                        copy[idx] = nextItem;
                        return copy;
                      }
                      return [...prev, nextItem];
                    });
                  }}
                />
              )}

              {screen === 'project_context' && (
                <ProjectContextView
                  course={activeCourse}
                  projectContext={projectContext}
                  referenceDocs={referenceDocs}
                  onSaveProjectContext={async (ctx) => {
                    const saved = await saveProjectContext(user.uid, activeCourse!.id, ctx);
                    setProjectContext(saved);
                  }}
                  onAddReferenceDoc={async (docData) => {
                    const created = await addReferenceDoc(user.uid, activeCourse!.id, docData);
                    setReferenceDocs((prev) => [created, ...prev]);
                  }}
                  onDeleteReferenceDoc={async (docId) => {
                    await deleteReferenceDoc(activeCourse!.id, docId);
                    setReferenceDocs((prev) => prev.filter((d) => d.id !== docId));
                  }}
                />
              )}

              {screen === 'meeting_history' && (
                <MeetingHistoryView
                  course={activeCourse}
                  meetings={meetings}
                  topics={topics}
                  sessionStates={sessionStates}
                  summaries={summaries}
                  onNavigate={navigate}
                />
              )}

              {screen === 'session_summary' && (
                <SessionSummaryView
                  course={activeCourse}
                  meetings={meetings}
                  activeMeetingId={activeMeetingId}
                  summaries={summaries}
                  sessionStates={sessionStates}
                  onGenerateSummary={handleEndAndSummarize}
                />
              )}

              {screen === 'assessments' && (
                <AssessmentsView
                  course={activeCourse}
                  meetings={meetings}
                  assessments={assessments}
                  onUpdateCoursePolicy={async (policy) => {
                    await updateCourse(activeCourse!.id, { assessmentPolicy: policy });
                    setCourses((prev) =>
                      prev.map((c) =>
                        c.id === activeCourse!.id ? { ...c, assessmentPolicy: policy } : c
                      )
                    );
                  }}
                  onSaveAssessment={async (a) => {
                    const saved = await saveAssessment(user.uid, activeCourse!.id, a);
                    setAssessments((prev) => [saved, ...prev]);
                  }}
                  onDeleteAssessment={async (id) => {
                    await deleteAssessment(activeCourse!.id, id);
                    setAssessments((prev) => prev.filter((a) => a.id !== id));
                  }}
                />
              )}

              {screen === 'profile' && (
                <TrainerProfileView
                  profile={profile}
                  onSaveProfile={async (updates) => {
                    await updateUserProfile(user.uid, updates);
                    setProfile((prev) => (prev ? { ...prev, ...updates } : prev));
                  }}
                />
              )}

              {screen === 'settings' && (
                <SettingsView
                  profile={profile}
                  theme={theme}
                  onChangeTheme={setTheme}
                  onSaveSettings={async (updates) => {
                    await updateUserProfile(user.uid, updates);
                    const nextModel = updates.preferredModel ?? profile?.preferredModel ?? 'auto';
                    const nextFallback =
                      updates.autoFallbackModel ?? profile?.autoFallbackModel ?? true;
                    aiApi.setModelPreferences(nextModel, nextFallback);
                    setProfile((prev) => (prev ? { ...prev, ...updates } : prev));
                    if (updates.fontSize) setFontSize(updates.fontSize);
                  }}
                />
              )}
            </>
          )}
        </main>
      </div>

      {/* Movable Floating HUD */}
      {showHud && activeMeeting && (
        <FloatingHud
          meetingTitle={activeMeeting.title}
          topicTitle={activeTopic?.title || topics.find((t) => t.meetingId === activeMeeting.id)?.title || ''}
          elapsedSeconds={activeSessionState?.elapsedSeconds || 0}
          listeningStatus={hudListeningStatus}
          currentPracticalStepTitle={
            activeTopic?.practicalActivity?.steps?.[activeSessionState?.currentStepIndex || 0]
              ?.stepTitle
          }
          latestStudentQuestion={hudLatestQuestion}
          onQuickAsk={async (q) => {
            if (!activeCourse) return;
            const res = await aiApi.copilot({
              mode: 'ask_ai',
              query: q,
              context: {
                courseTitle: activeCourse.title,
                subject: activeCourse.subject,
                meetingTitle: activeMeeting.title,
                topicTitle: activeTopic?.title,
              },
            });
            setHudLatestQuestion(`${q} → ${res.directAnswer}`);
            const log = await addCopilotLog(user.uid, activeCourse.id, {
              meetingId: activeMeeting.id,
              topicId: activeTopic?.id,
              category: 'chat',
              prompt: q,
              response: res.conversationalReply || res.directAnswer,
            });
            setCopilotLogs((prev) => [log, ...prev]);
          }}
          onClose={() => setShowHud(false)}
        />
      )}
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <MainApp />
    </ErrorBoundary>
  );
}
