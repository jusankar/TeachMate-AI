export type ThemeMode = 'light' | 'dark';
export type FontSizeOption = 'sm' | 'md' | 'lg' | 'xl';
export type TranscriptRetention = 'none' | 'session_only' | 'save_to_history';
export type PreferredTone = 'conversational' | 'structured' | 'hands-on' | 'academic';
export type FreeAiModelId =
  | 'auto'
  | 'gemini-helium'
  | 'gemini-3.5-flash-lite'
  | 'gemini-4-hydrogen';

export interface UserProfile {
  uid: string;
  displayName: string;
  email: string;
  headline?: string;
  experienceSummary?: string;
  preferredTone?: PreferredTone;
  defaultTheme: ThemeMode;
  liveDefaultDark: boolean;
  transcriptRetention: TranscriptRetention;
  fontSize: FontSizeOption;
  preferredModel?: FreeAiModelId;
  autoFallbackModel?: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Program {
  id: string;
  ownerId: string;
  title: string;
  description: string;
  targetAudience?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface ModuleOutline {
  id: string;
  title: string;
  description: string;
  orderIndex: number;
}

export interface AssessmentPolicy {
  mcqWeight: number;
  codingWeight: number;
  practicalWeight: number;
  participationWeight: number;
  passingThreshold: number;
  notes: string;
}

export interface Course {
  id: string;
  ownerId: string;
  programId?: string;
  title: string;
  description?: string;
  subject: string;
  educationLevel?: string;
  technicalBackground?: string;
  durationLabel?: string;
  meetingCount: number;
  moduleCount?: number;
  learningObjectives?: string[];
  toolsAndLanguages?: string[];
  teachingApproach?: string;
  additionalInstructions?: string;
  syllabusText?: string;
  modules?: ModuleOutline[];
  assessmentPolicy?: AssessmentPolicy;
  status: 'draft' | 'active' | 'completed';
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Meeting {
  id: string;
  ownerId: string;
  courseId: string;
  moduleTitle?: string;
  orderIndex: number;
  title: string;
  objective?: string;
  durationMinutes: number;
  status: 'draft' | 'ready' | 'in_progress' | 'paused' | 'completed';
  isReady: boolean;
  recapFromPrevious?: string;
  trainerNotes?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface DiagramNode {
  id: string;
  label: string;
  subtitle?: string;
  layer?: number;
}

export interface DiagramEdge {
  from: string;
  to: string;
  label?: string;
}

export interface VisualDiagram {
  diagramType: 'architecture' | 'flowchart' | 'hierarchy' | 'sequence' | 'process' | 'concept_map';
  title: string;
  caption: string;
  nodes: DiagramNode[];
  edges: DiagramEdge[];
}

export interface PracticalExampleItem {
  title: string;
  scenario: string;
  language: string;
  code: string;
  expectedOutput: string;
  stepByStepExplanation: string;
  commonMistakes: string[];
  bestPractices: string[];
}

export interface TopicSections {
  trainerIntroduction: {
    professionalIntro: string;
    experienceHook: string;
    subjectIntro: string;
    learningObjectives: string[];
  };
  topicIntroduction: {
    whatIsIt: string;
    whyRequired: string;
    problemSolved: string;
    whereUsed: string;
    prerequisites: string[];
  };
  detailedTheory: {
    explanation: string;
    terminology: Array<{ term: string; definition: string }>;
    analogies: string[];
    realWorldScenarios: string[];
    conceptRelationships: string;
    advantages: string[];
    limitations: string[];
    misconceptions: string[];
    talkingPoints: string[];
  };
  conversationalNotes: {
    naturalIntro: string;
    coreScript: string;
    realWorldAnalogyScript: string;
    practicalExampleWalkthrough: string;
    pointsToEmphasize: string[];
    transitionToNext: string;
  };
  practicalExamples: PracticalExampleItem[];
  visualExplanations: VisualDiagram[];
  studentInteraction: {
    questionsToAsk: string[];
    knowledgeChecks: Array<{ question: string; expectedAnswer: string }>;
    exercises: string[];
    shortAssignments: string[];
    discussionPoints: string[];
  };
  summary: {
    importantConcepts: string[];
    keyTakeaways: string[];
    revisionQuestions: string[];
    nextTopicIntro: string;
  };
}

export interface PracticalStep {
  stepNumber: number;
  stepTitle: string;
  goal: string;
  trainerInstruction: string;
  commandOrCode: string;
  codeLanguage?: string;
  filePath?: string;
  explanationForStudent: string;
  speakingNote: string;
  expectedResult: string;
  verificationInstruction: string;
  nextStepHint: string;
  alternativeApproach: string;
  safetyNote?: string;
}

export interface PracticalActivity {
  title: string;
  objective: string;
  estimatedMinutes: number;
  prerequisites: string[];
  requiredTools: string[];
  environmentSetup: string;
  fileNamesAndLocations: string[];
  commandsToExecute: string[];
  codeToWriteSummary: string;
  expectedOutput: string;
  verificationInstructions: string;
  commonErrors: string[];
  troubleshootingGuidance: string;
  finalExpectedResult: string;
  steps: PracticalStep[];
}

export interface Topic {
  id: string;
  ownerId: string;
  courseId: string;
  meetingId: string;
  orderIndex: number;
  title: string;
  durationMinutes: number;
  topicType: 'theory' | 'practical' | 'mixed' | 'recap' | 'impromptu';
  isEssential: boolean;
  isApproved: boolean;
  sections?: TopicSections;
  practicalActivity?: PracticalActivity;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface ErrorAttemptRecord {
  id: string;
  timestamp: string;
  stepIndex: number;
  stepTitle: string;
  errorInput: string;
  errorIdentification: string;
  likelyRootCause: string;
  confirmedVsPossible: string;
  simpleExplanation: string;
  recommendedCorrection: string;
  correctedCommandOrCode: string;
  whyItWorks: string;
  verificationInstructions: string;
  nextPracticalStep: string;
  safetyWarning?: string;
  outcome: 'pending_verification' | 'resolved' | 'failed';
}

export interface SessionState {
  ownerId: string;
  courseId: string;
  meetingId: string;
  sessionStatus: 'not_started' | 'in_progress' | 'paused' | 'completed';
  currentTopicId?: string;
  currentSectionKey?: string;
  completedTopicIds?: string[];
  completedSectionKeys?: string[];
  elapsedSeconds: number;
  activePracticalTopicId?: string;
  currentStepIndex: number;
  completedStepIndices?: number[];
  skippedStepIndices?: number[];
  errorHistory?: ErrorAttemptRecord[];
  liveTrainerNotes?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface ProjectSnippet {
  title: string;
  language: string;
  code: string;
  meetingLabel?: string;
}

export interface ProjectContext {
  id: string;
  ownerId: string;
  courseId: string;
  projectName: string;
  objectives?: string;
  architectureDecisions?: string[];
  technologyChoices?: string[];
  completedFeatures?: string[];
  pendingFeatures?: string[];
  importantSnippets?: ProjectSnippet[];
  knownIssues?: string[];
  testingStatus?: string;
  deploymentStatus?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface ReferenceDoc {
  id: string;
  ownerId: string;
  courseId: string;
  title: string;
  docType: 'syllabus' | 'documentation' | 'architecture' | 'cheatsheet' | 'other';
  content: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface CopilotLog {
  id: string;
  ownerId: string;
  courseId: string;
  meetingId?: string;
  topicId?: string;
  category: 'chat' | 'student_question' | 'transcript' | 'troubleshooting' | 'code_assist';
  prompt: string;
  response: string;
  metadata?: Record<string, unknown>;
  createdAt?: unknown;
}

export interface Assessment {
  id: string;
  ownerId: string;
  courseId: string;
  meetingId?: string;
  title: string;
  assessmentType:
    | 'mcq'
    | 'knowledge_check'
    | 'coding_assignment'
    | 'practical_assignment'
    | 'homework'
    | 'code_review_checklist'
    | 'rubric';
  scoringWeight: number;
  payload: Record<string, unknown>;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface SessionSummary {
  id: string;
  ownerId: string;
  courseId: string;
  meetingId: string;
  meetingTitle: string;
  actualDurationMinutes: number;
  topicsCovered?: string[];
  practicalWorkCompleted?: string[];
  questionsAsked?: string[];
  problemsEncountered?: string[];
  pendingActivities?: string[];
  suggestedHomework?: string[];
  nextMeetingPrepNotes?: string;
  createdAt?: unknown;
}

export type SlideKind =
  | 'title_agenda'
  | 'recap'
  | 'topic_overview'
  | 'concept'
  | 'example'
  | 'diagram'
  | 'code'
  | 'table'
  | 'practical'
  | 'knowledge_check'
  | 'summary_homework';

export interface SlideTableRow {
  cells: string[];
}

export interface SlideTableData {
  headers: string[];
  rows: Array<SlideTableRow | string[]>;
}

export interface SlideCodeData {
  language: string;
  code: string;
  caption?: string;
}

export interface SlideDiagramData {
  diagramType: 'architecture' | 'flowchart' | 'hierarchy' | 'sequence' | 'process' | 'concept_map';
  caption: string;
  nodes: Array<{ id: string; label: string; subtitle?: string; layer?: number }>;
  edges: Array<{ from: string; to: string; label?: string }>;
}

export interface PresentationSlide {
  id: string;
  slideNumber: number;
  kind: SlideKind;
  title: string;
  subtitle?: string;
  layout:
    | 'hero'
    | 'bullets'
    | 'two_column'
    | 'code_focus'
    | 'diagram_focus'
    | 'table_focus'
    | 'quiz_cards';
  bullets: string[];
  leftColumnTitle?: string;
  leftColumnBullets?: string[];
  rightColumnTitle?: string;
  rightColumnBullets?: string[];
  callout?: string;
  codeBlock?: SlideCodeData;
  diagram?: SlideDiagramData;
  table?: SlideTableData;
}

export interface MeetingPresentation {
  id: string;
  ownerId: string;
  courseId: string;
  meetingId: string;
  title: string;
  subtitle?: string;
  themeAccent?: string;
  slides: PresentationSlide[];
  sourceContentHash: string;
  isApproved: boolean;
  generationNotes?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export type AppScreen =
  | 'dashboard'
  | 'programs'
  | 'courses'
  | 'create_course'
  | 'curriculum_builder'
  | 'course_preview'
  | 'meeting_prep'
  | 'live_workspace'
  | 'lab_coach'
  | 'troubleshooting'
  | 'project_context'
  | 'meeting_history'
  | 'session_summary'
  | 'assessments'
  | 'profile'
  | 'settings';
