import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from './firebase';
import type {
  Assessment,
  CopilotLog,
  Course,
  Meeting,
  MeetingPresentation,
  Program,
  ProjectContext,
  ReferenceDoc,
  SessionState,
  SessionSummary,
  Topic,
  UserProfile,
} from '../types/teachmate';

export function makeId(prefix = 'id'): string {
  const rand = Math.random().toString(36).slice(2, 10);
  return `${prefix}_${Date.now().toString(36)}_${rand}`;
}

function clampStr(val: string | undefined, max: number): string {
  if (!val) return '';
  return val.slice(0, max);
}

function toEpochMs(val: unknown): number {
  if (!val) return 0;
  if (typeof val === 'number') return val;
  if (typeof val === 'string') return Date.parse(val) || 0;
  if (typeof val === 'object' && val !== null) {
    const rec = val as { toMillis?: () => number; seconds?: number };
    if (typeof rec.toMillis === 'function') return rec.toMillis();
    if (typeof rec.seconds === 'number') return rec.seconds * 1000;
  }
  return 0;
}

// --- User Profile ---
export async function getOrCreateUserProfile(user: {
  uid: string;
  displayName: string | null;
  email: string | null;
}): Promise<UserProfile> {
  const path = `users/${user.uid}`;
  try {
    const ref = doc(db, 'users', user.uid);
    const snap = await getDoc(ref);
    if (snap.exists()) {
      return snap.data() as UserProfile;
    }
    const profile: UserProfile = {
      uid: user.uid,
      displayName: clampStr(user.displayName || 'Technical Trainer', 120),
      email: clampStr(user.email || 'trainer@teachmate.local', 200),
      headline: 'Senior Technical Trainer & Mentor',
      experienceSummary: '',
      preferredTone: 'conversational',
      defaultTheme: 'light',
      liveDefaultDark: true,
      transcriptRetention: 'session_only',
      fontSize: 'md',
      preferredModel: 'auto',
      autoFallbackModel: true,
    };
    await setDoc(ref, {
      ...profile,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return profile;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function updateUserProfile(
  uid: string,
  updates: Partial<
    Pick<
      UserProfile,
      | 'displayName'
      | 'email'
      | 'headline'
      | 'experienceSummary'
      | 'preferredTone'
      | 'defaultTheme'
      | 'liveDefaultDark'
      | 'transcriptRetention'
      | 'fontSize'
      | 'preferredModel'
      | 'autoFallbackModel'
    >
  >
): Promise<void> {
  const path = `users/${uid}`;
  try {
    const clean: Record<string, unknown> = { updatedAt: serverTimestamp() };
    if (updates.displayName !== undefined) clean.displayName = clampStr(updates.displayName, 120) || 'Trainer';
    if (updates.email !== undefined) clean.email = clampStr(updates.email, 200);
    if (updates.headline !== undefined) clean.headline = clampStr(updates.headline, 200);
    if (updates.experienceSummary !== undefined) clean.experienceSummary = clampStr(updates.experienceSummary, 2000);
    if (updates.preferredTone !== undefined) clean.preferredTone = updates.preferredTone;
    if (updates.defaultTheme !== undefined) clean.defaultTheme = updates.defaultTheme;
    if (updates.liveDefaultDark !== undefined) clean.liveDefaultDark = updates.liveDefaultDark;
    if (updates.transcriptRetention !== undefined) clean.transcriptRetention = updates.transcriptRetention;
    if (updates.fontSize !== undefined) clean.fontSize = updates.fontSize;
    if (updates.preferredModel !== undefined) clean.preferredModel = updates.preferredModel;
    if (updates.autoFallbackModel !== undefined) clean.autoFallbackModel = Boolean(updates.autoFallbackModel);
    await updateDoc(doc(db, 'users', uid), clean);
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

// --- Programs ---
export async function listPrograms(uid: string): Promise<Program[]> {
  const path = 'programs';
  try {
    const q = query(collection(db, 'programs'), where('ownerId', '==', uid), limit(50));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Program, 'id'>) }));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function saveProgram(uid: string, program: Omit<Program, 'ownerId'>): Promise<Program> {
  const id = program.id || makeId('prog');
  const path = `programs/${id}`;
  try {
    const ref = doc(db, 'programs', id);
    const existing = await getDoc(ref);
    const payload = {
      ownerId: uid,
      title: clampStr(program.title, 160) || 'Untitled Program',
      description: clampStr(program.description, 2000),
      targetAudience: clampStr(program.targetAudience, 300),
      updatedAt: serverTimestamp(),
    };
    if (existing.exists()) {
      await updateDoc(ref, payload);
    } else {
      await setDoc(ref, { ...payload, createdAt: serverTimestamp() });
    }
    return { id, ...payload };
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function deleteProgram(programId: string): Promise<void> {
  const path = `programs/${programId}`;
  try {
    await deleteDoc(doc(db, 'programs', programId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

// --- Courses ---
export async function listCourses(uid: string): Promise<Course[]> {
  const path = 'courses';
  try {
    const q = query(collection(db, 'courses'), where('ownerId', '==', uid), limit(100));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Course, 'id'>) }));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function createCourse(uid: string, course: Omit<Course, 'id' | 'ownerId'>): Promise<Course> {
  const id = makeId('crs');
  const path = `courses/${id}`;
  try {
    const payload = {
      ownerId: uid,
      programId: clampStr(course.programId, 128),
      title: clampStr(course.title, 180) || 'Untitled Course',
      description: clampStr(course.description, 3000),
      subject: clampStr(course.subject, 160) || 'General Technical',
      educationLevel: clampStr(course.educationLevel, 120),
      technicalBackground: clampStr(course.technicalBackground, 300),
      durationLabel: clampStr(course.durationLabel, 120),
      meetingCount: Math.max(1, Math.min(200, Math.round(course.meetingCount || 1))),
      moduleCount: Math.max(0, Math.min(50, Math.round(course.moduleCount || 0))),
      learningObjectives: (course.learningObjectives || []).slice(0, 30),
      toolsAndLanguages: (course.toolsAndLanguages || []).slice(0, 30),
      teachingApproach: clampStr(course.teachingApproach, 500),
      additionalInstructions: clampStr(course.additionalInstructions, 2000),
      syllabusText: clampStr(course.syllabusText, 12000),
      modules: (course.modules || []).slice(0, 50),
      assessmentPolicy: course.assessmentPolicy || {
        mcqWeight: 20,
        codingWeight: 35,
        practicalWeight: 35,
        participationWeight: 10,
        passingThreshold: 70,
        notes: 'Flexible formative mastery checks.',
      },
      status: course.status || 'draft',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    await setDoc(doc(db, 'courses', id), payload);
    return { id, ...payload };
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function updateCourse(courseId: string, updates: Partial<Course>): Promise<void> {
  const path = `courses/${courseId}`;
  try {
    const clean: Record<string, unknown> = { updatedAt: serverTimestamp() };
    if (updates.programId !== undefined) clean.programId = clampStr(updates.programId, 128);
    if (updates.title !== undefined) clean.title = clampStr(updates.title, 180);
    if (updates.description !== undefined) clean.description = clampStr(updates.description, 3000);
    if (updates.subject !== undefined) clean.subject = clampStr(updates.subject, 160);
    if (updates.educationLevel !== undefined) clean.educationLevel = clampStr(updates.educationLevel, 120);
    if (updates.technicalBackground !== undefined) clean.technicalBackground = clampStr(updates.technicalBackground, 300);
    if (updates.durationLabel !== undefined) clean.durationLabel = clampStr(updates.durationLabel, 120);
    if (updates.meetingCount !== undefined) clean.meetingCount = Math.max(1, Math.min(200, Math.round(updates.meetingCount)));
    if (updates.moduleCount !== undefined) clean.moduleCount = Math.max(0, Math.min(50, Math.round(updates.moduleCount)));
    if (updates.learningObjectives !== undefined) clean.learningObjectives = updates.learningObjectives.slice(0, 30);
    if (updates.toolsAndLanguages !== undefined) clean.toolsAndLanguages = updates.toolsAndLanguages.slice(0, 30);
    if (updates.teachingApproach !== undefined) clean.teachingApproach = clampStr(updates.teachingApproach, 500);
    if (updates.additionalInstructions !== undefined) clean.additionalInstructions = clampStr(updates.additionalInstructions, 2000);
    if (updates.syllabusText !== undefined) clean.syllabusText = clampStr(updates.syllabusText, 12000);
    if (updates.modules !== undefined) clean.modules = updates.modules.slice(0, 50);
    if (updates.assessmentPolicy !== undefined) clean.assessmentPolicy = updates.assessmentPolicy;
    if (updates.status !== undefined) clean.status = updates.status;
    await updateDoc(doc(db, 'courses', courseId), clean);
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function deleteCourse(courseId: string): Promise<void> {
  const path = `courses/${courseId}`;
  try {
    await deleteDoc(doc(db, 'courses', courseId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

// --- Meetings ---
export async function listMeetings(uid: string, courseId: string): Promise<Meeting[]> {
  const path = `courses/${courseId}/meetings`;
  try {
    const q = query(
      collection(db, 'courses', courseId, 'meetings'),
      where('ownerId', '==', uid),
      limit(200)
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<Meeting, 'id'>) }))
      .sort((a, b) => a.orderIndex - b.orderIndex);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function saveMeeting(
  uid: string,
  courseId: string,
  meeting: Omit<Meeting, 'ownerId' | 'courseId'>
): Promise<Meeting> {
  const id = meeting.id || makeId('mtg');
  const path = `courses/${courseId}/meetings/${id}`;
  try {
    const ref = doc(db, 'courses', courseId, 'meetings', id);
    const existing = await getDoc(ref);
    const payload = {
      ownerId: uid,
      courseId,
      moduleTitle: clampStr(meeting.moduleTitle, 180),
      orderIndex: Math.max(0, Math.round(meeting.orderIndex)),
      title: clampStr(meeting.title, 180) || 'Untitled Meeting',
      objective: clampStr(meeting.objective, 1000),
      durationMinutes: Math.max(5, Math.min(600, Math.round(meeting.durationMinutes || 60))),
      status: meeting.status || 'draft',
      isReady: Boolean(meeting.isReady),
      recapFromPrevious: clampStr(meeting.recapFromPrevious, 2000),
      trainerNotes: clampStr(meeting.trainerNotes, 8000),
      updatedAt: serverTimestamp(),
    };
    if (existing.exists()) {
      await updateDoc(ref, payload);
    } else {
      await setDoc(ref, { ...payload, createdAt: serverTimestamp() });
    }
    return { id, ...payload };
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function deleteMeeting(courseId: string, meetingId: string): Promise<void> {
  const path = `courses/${courseId}/meetings/${meetingId}`;
  try {
    await deleteDoc(doc(db, 'courses', courseId, 'meetings', meetingId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

// --- Topics (Approved Teaching Content + Practical Labs) ---
export async function listTopics(uid: string, courseId: string): Promise<Topic[]> {
  const path = `courses/${courseId}/topics`;
  try {
    const q = query(
      collection(db, 'courses', courseId, 'topics'),
      where('ownerId', '==', uid),
      limit(500)
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<Topic, 'id'>) }))
      .sort((a, b) => a.orderIndex - b.orderIndex);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function saveTopic(
  uid: string,
  courseId: string,
  topic: Omit<Topic, 'ownerId' | 'courseId'>
): Promise<Topic> {
  const id = topic.id || makeId('top');
  const path = `courses/${courseId}/topics/${id}`;
  try {
    const ref = doc(db, 'courses', courseId, 'topics', id);
    const existing = await getDoc(ref);
    const payload: Record<string, unknown> = {
      ownerId: uid,
      courseId,
      meetingId: topic.meetingId,
      orderIndex: Math.max(0, Math.round(topic.orderIndex)),
      title: clampStr(topic.title, 200) || 'Untitled Topic',
      durationMinutes: Math.max(1, Math.min(480, Math.round(topic.durationMinutes || 15))),
      topicType: topic.topicType || 'theory',
      isEssential: Boolean(topic.isEssential),
      isApproved: Boolean(topic.isApproved),
      updatedAt: serverTimestamp(),
    };
    if (topic.sections !== undefined) payload.sections = topic.sections;
    if (topic.practicalActivity !== undefined) payload.practicalActivity = topic.practicalActivity;

    if (existing.exists()) {
      await updateDoc(ref, payload);
    } else {
      await setDoc(ref, { ...payload, createdAt: serverTimestamp() });
    }
    return {
      ...topic,
      id,
      ownerId: uid,
      courseId,
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function deleteTopic(courseId: string, topicId: string): Promise<void> {
  const path = `courses/${courseId}/topics/${topicId}`;
  try {
    await deleteDoc(doc(db, 'courses', courseId, 'topics', topicId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

// --- Session State (Separated from lesson content!) ---
export async function listSessionStates(uid: string, courseId: string): Promise<SessionState[]> {
  const path = `courses/${courseId}/sessionStates`;
  try {
    const q = query(
      collection(db, 'courses', courseId, 'sessionStates'),
      where('ownerId', '==', uid),
      limit(200)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as SessionState);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function saveSessionState(
  uid: string,
  courseId: string,
  meetingId: string,
  state: Omit<SessionState, 'ownerId' | 'courseId' | 'meetingId'>
): Promise<void> {
  const path = `courses/${courseId}/sessionStates/${meetingId}`;
  try {
    const ref = doc(db, 'courses', courseId, 'sessionStates', meetingId);
    const existing = await getDoc(ref);
    const payload = {
      ownerId: uid,
      courseId,
      meetingId,
      sessionStatus: state.sessionStatus,
      currentTopicId: clampStr(state.currentTopicId, 128),
      currentSectionKey: clampStr(state.currentSectionKey, 64),
      completedTopicIds: (state.completedTopicIds || []).slice(0, 100),
      completedSectionKeys: (state.completedSectionKeys || []).slice(0, 500),
      elapsedSeconds: Math.max(0, Math.min(86400, Math.round(state.elapsedSeconds || 0))),
      activePracticalTopicId: clampStr(state.activePracticalTopicId, 128),
      currentStepIndex: Math.max(0, Math.min(100, Math.round(state.currentStepIndex || 0))),
      completedStepIndices: (state.completedStepIndices || []).slice(0, 100),
      skippedStepIndices: (state.skippedStepIndices || []).slice(0, 100),
      errorHistory: (state.errorHistory || []).slice(0, 100),
      liveTrainerNotes: clampStr(state.liveTrainerNotes, 8000),
      updatedAt: serverTimestamp(),
    };
    if (existing.exists()) {
      await updateDoc(ref, payload);
    } else {
      await setDoc(ref, { ...payload, createdAt: serverTimestamp() });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

// --- Project Context Memory ---
export async function getProjectContext(courseId: string): Promise<ProjectContext | null> {
  const path = `courses/${courseId}/projectContext/main`;
  try {
    const snap = await getDoc(doc(db, 'courses', courseId, 'projectContext', 'main'));
    if (!snap.exists()) return null;
    return { id: snap.id, ...(snap.data() as Omit<ProjectContext, 'id'>) };
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, path);
  }
}

export async function saveProjectContext(
  uid: string,
  courseId: string,
  ctx: Omit<ProjectContext, 'id' | 'ownerId' | 'courseId'>
): Promise<ProjectContext> {
  const path = `courses/${courseId}/projectContext/main`;
  try {
    const ref = doc(db, 'courses', courseId, 'projectContext', 'main');
    const existing = await getDoc(ref);
    const payload = {
      ownerId: uid,
      courseId,
      projectName: clampStr(ctx.projectName, 180) || 'Course Project',
      objectives: clampStr(ctx.objectives, 2000),
      architectureDecisions: (ctx.architectureDecisions || []).slice(0, 50),
      technologyChoices: (ctx.technologyChoices || []).slice(0, 50),
      completedFeatures: (ctx.completedFeatures || []).slice(0, 100),
      pendingFeatures: (ctx.pendingFeatures || []).slice(0, 100),
      importantSnippets: (ctx.importantSnippets || []).slice(0, 30),
      knownIssues: (ctx.knownIssues || []).slice(0, 50),
      testingStatus: clampStr(ctx.testingStatus, 500),
      deploymentStatus: clampStr(ctx.deploymentStatus, 500),
      updatedAt: serverTimestamp(),
    };
    if (existing.exists()) {
      await updateDoc(ref, payload);
    } else {
      await setDoc(ref, { ...payload, createdAt: serverTimestamp() });
    }
    return { id: 'main', ...payload };
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

// --- Reference Documents ---
export async function listReferenceDocs(uid: string, courseId: string): Promise<ReferenceDoc[]> {
  const path = `courses/${courseId}/referenceDocs`;
  try {
    const q = query(
      collection(db, 'courses', courseId, 'referenceDocs'),
      where('ownerId', '==', uid),
      limit(50)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<ReferenceDoc, 'id'>) }));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function addReferenceDoc(
  uid: string,
  courseId: string,
  docData: Omit<ReferenceDoc, 'id' | 'ownerId' | 'courseId'>
): Promise<ReferenceDoc> {
  const id = makeId('ref');
  const path = `courses/${courseId}/referenceDocs/${id}`;
  try {
    const payload = {
      ownerId: uid,
      courseId,
      title: clampStr(docData.title, 180) || 'Reference Document',
      docType: docData.docType || 'documentation',
      content: clampStr(docData.content, 24000) || ' ',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    await setDoc(doc(db, 'courses', courseId, 'referenceDocs', id), payload);
    return { id, ...payload };
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function deleteReferenceDoc(courseId: string, docId: string): Promise<void> {
  const path = `courses/${courseId}/referenceDocs/${docId}`;
  try {
    await deleteDoc(doc(db, 'courses', courseId, 'referenceDocs', docId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

// --- Copilot Logs ---
export async function listCopilotLogs(uid: string, courseId: string): Promise<CopilotLog[]> {
  const path = `courses/${courseId}/copilotLogs`;
  try {
    const q = query(
      collection(db, 'courses', courseId, 'copilotLogs'),
      where('ownerId', '==', uid),
      limit(100)
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<CopilotLog, 'id'>) }))
      .sort((a, b) => toEpochMs(b.createdAt) - toEpochMs(a.createdAt));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function addCopilotLog(
  uid: string,
  courseId: string,
  entry: Omit<CopilotLog, 'id' | 'ownerId' | 'courseId' | 'createdAt'>
): Promise<CopilotLog> {
  const id = makeId('log');
  const path = `courses/${courseId}/copilotLogs/${id}`;
  try {
    const payload = {
      ownerId: uid,
      courseId,
      meetingId: clampStr(entry.meetingId, 128),
      topicId: clampStr(entry.topicId, 128),
      category: entry.category,
      prompt: clampStr(entry.prompt, 4000),
      response: clampStr(entry.response, 12000),
      metadata: entry.metadata || {},
      createdAt: serverTimestamp(),
    };
    await setDoc(doc(db, 'courses', courseId, 'copilotLogs', id), payload);
    return { id, ...payload };
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

// --- Assessments ---
export async function listAssessments(uid: string, courseId: string): Promise<Assessment[]> {
  const path = `courses/${courseId}/assessments`;
  try {
    const q = query(
      collection(db, 'courses', courseId, 'assessments'),
      where('ownerId', '==', uid),
      limit(100)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Assessment, 'id'>) }));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function saveAssessment(
  uid: string,
  courseId: string,
  assessment: Omit<Assessment, 'ownerId' | 'courseId'>
): Promise<Assessment> {
  const id = assessment.id || makeId('asm');
  const path = `courses/${courseId}/assessments/${id}`;
  try {
    const ref = doc(db, 'courses', courseId, 'assessments', id);
    const existing = await getDoc(ref);
    const payload = {
      ownerId: uid,
      courseId,
      meetingId: clampStr(assessment.meetingId, 128),
      title: clampStr(assessment.title, 180) || 'Assessment',
      assessmentType: assessment.assessmentType,
      scoringWeight: Math.max(0, Math.min(100, Number(assessment.scoringWeight || 0))),
      payload: assessment.payload || {},
      updatedAt: serverTimestamp(),
    };
    if (existing.exists()) {
      await updateDoc(ref, payload);
    } else {
      await setDoc(ref, { ...payload, createdAt: serverTimestamp() });
    }
    return { id, ...payload };
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function deleteAssessment(courseId: string, assessmentId: string): Promise<void> {
  const path = `courses/${courseId}/assessments/${assessmentId}`;
  try {
    await deleteDoc(doc(db, 'courses', courseId, 'assessments', assessmentId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

// --- Session Summaries ---
export async function listSummaries(uid: string, courseId: string): Promise<SessionSummary[]> {
  const path = `courses/${courseId}/summaries`;
  try {
    const q = query(
      collection(db, 'courses', courseId, 'summaries'),
      where('ownerId', '==', uid),
      limit(100)
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<SessionSummary, 'id'>) }))
      .sort((a, b) => toEpochMs(b.createdAt) - toEpochMs(a.createdAt));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function createSummary(
  uid: string,
  courseId: string,
  summary: Omit<SessionSummary, 'id' | 'ownerId' | 'courseId' | 'createdAt'>
): Promise<SessionSummary> {
  const id = makeId('sum');
  const path = `courses/${courseId}/summaries/${id}`;
  try {
    const payload = {
      ownerId: uid,
      courseId,
      meetingId: summary.meetingId,
      meetingTitle: clampStr(summary.meetingTitle, 180) || 'Meeting Summary',
      actualDurationMinutes: Math.max(0, Math.min(1440, Math.round(summary.actualDurationMinutes || 0))),
      topicsCovered: (summary.topicsCovered || []).slice(0, 100),
      practicalWorkCompleted: (summary.practicalWorkCompleted || []).slice(0, 100),
      questionsAsked: (summary.questionsAsked || []).slice(0, 100),
      problemsEncountered: (summary.problemsEncountered || []).slice(0, 100),
      pendingActivities: (summary.pendingActivities || []).slice(0, 100),
      suggestedHomework: (summary.suggestedHomework || []).slice(0, 100),
      nextMeetingPrepNotes: clampStr(summary.nextMeetingPrepNotes, 4000),
      createdAt: serverTimestamp(),
    };
    await setDoc(doc(db, 'courses', courseId, 'summaries', id), payload);
    return { id, ...payload };
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

// --- Meeting Presentations (Student-facing PPTX metadata & slides) ---
export async function listPresentations(
  uid: string,
  courseId: string
): Promise<MeetingPresentation[]> {
  const path = `courses/${courseId}/presentations`;
  try {
    const q = query(
      collection(db, 'courses', courseId, 'presentations'),
      where('ownerId', '==', uid),
      limit(200)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({
      id: d.id,
      ...(d.data() as Omit<MeetingPresentation, 'id'>),
    }));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

function sanitizeSlidesForFirestore(slides: MeetingPresentation['slides']): MeetingPresentation['slides'] {
  const stripUndefinedAndNested = (value: unknown, insideArray = false): unknown => {
    if (value === undefined) return undefined;
    if (value === null || typeof value !== 'object') return value;
    if (Array.isArray(value)) {
      const mapped = value
        .map((item) => stripUndefinedAndNested(item, true))
        .filter((item) => item !== undefined);
      // Firestore rejects nested arrays directly inside arrays
      if (insideArray) {
        return { cells: mapped.map((c) => (typeof c === 'string' ? c : JSON.stringify(c))) };
      }
      return mapped;
    }
    const cleanObj: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value)) {
      const sanitized = stripUndefinedAndNested(v, false);
      if (sanitized !== undefined) {
        cleanObj[k] = sanitized;
      }
    }
    return cleanObj;
  };

  return (slides || []).slice(0, 60).map((slide) => {
    const normalized = {
      ...slide,
      ...(slide.table
        ? {
            table: {
              headers: Array.isArray(slide.table.headers)
                ? slide.table.headers.map((h) => String(h ?? ''))
                : [],
              rows: Array.isArray(slide.table.rows)
                ? slide.table.rows.map((r) => ({
                    cells: Array.isArray(r)
                      ? r.map((c) => String(c ?? ''))
                      : Array.isArray(r?.cells)
                      ? r.cells.map((c) => String(c ?? ''))
                      : [],
                  }))
                : [],
            },
          }
        : {}),
    };
    return stripUndefinedAndNested(normalized, false) as MeetingPresentation['slides'][number];
  });
}

export async function savePresentation(
  uid: string,
  courseId: string,
  meetingId: string,
  presentation: Omit<MeetingPresentation, 'id' | 'ownerId' | 'courseId' | 'meetingId'>
): Promise<MeetingPresentation> {
  const path = `courses/${courseId}/presentations/${meetingId}`;
  try {
    const ref = doc(db, 'courses', courseId, 'presentations', meetingId);
    const existing = await getDoc(ref);
    const payload = {
      ownerId: uid,
      courseId,
      meetingId,
      title: clampStr(presentation.title, 180) || 'Meeting Presentation',
      subtitle: clampStr(presentation.subtitle, 300),
      themeAccent: clampStr(presentation.themeAccent, 32) || '4F46E5',
      slides: sanitizeSlidesForFirestore(presentation.slides || []),
      sourceContentHash: clampStr(presentation.sourceContentHash, 64) || 'h_00000000',
      isApproved: Boolean(presentation.isApproved),
      generationNotes: clampStr(presentation.generationNotes, 1000),
      updatedAt: serverTimestamp(),
    };
    if (existing.exists()) {
      await updateDoc(ref, payload);
    } else {
      await setDoc(ref, { ...payload, createdAt: serverTimestamp() });
    }
    return {
      id: meetingId,
      ...payload,
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}
