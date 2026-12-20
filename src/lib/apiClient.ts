import type { FreeAiModelId } from '../types/teachmate';

let currentPreferredModel: FreeAiModelId = 'auto';
let currentAutoFallback = true;

function arrayBufferToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  const chunkSize = 0x8000;
  const parts: string[] = [];
  for (let i = 0; i < bytes.length; i += chunkSize) {
    parts.push(String.fromCharCode(...bytes.subarray(i, i + chunkSize)));
  }
  return btoa(parts.join(''));
}

async function postJson<T>(url: string, body: unknown): Promise<T> {
  const res = await fetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-ai-model': currentPreferredModel,
      'x-ai-auto-fallback': String(currentAutoFallback),
    },
    body: JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error((data as { error?: string }).error || `Request failed (${res.status})`);
  }
  return data as T;
}

export const aiApi = {
  setModelPreferences: (preferredModel?: FreeAiModelId, autoFallback?: boolean) => {
    currentPreferredModel = preferredModel || 'auto';
    currentAutoFallback = autoFallback ?? true;
  },
  checkHealth: async () => {
    const res = await fetch('/api/health');
    return (await res.json()) as {
      ok: boolean;
      aiConfigured: boolean;
      availableFreeModels?: string[];
    };
  },
  extractDocumentText: async (
    file: File,
    maxChars = 24000
  ): Promise<{ text: string; totalPages: number; truncated: boolean; warning?: string }> => {
    const maxBytes = 10 * 1024 * 1024;
    if (file.size > maxBytes) {
      throw new Error('File exceeds the 10 MB upload limit.');
    }
    const lowerName = file.name.toLowerCase();
    const isPdf = lowerName.endsWith('.pdf') || file.type === 'application/pdf';
    if (!isPdf) {
      const raw = (await file.text()).replace(/\r\n/g, '\n').trim();
      const truncated = raw.length > maxChars;
      return {
        text: raw.slice(0, maxChars),
        totalPages: 1,
        truncated,
        warning: truncated
          ? `Document was trimmed to ${maxChars.toLocaleString()} characters.`
          : undefined,
      };
    }

    const buffer = await file.arrayBuffer();
    const base64Data = arrayBufferToBase64(buffer);
    const res = await fetch('/api/documents/extract-text', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        fileName: file.name,
        mimeType: file.type || 'application/pdf',
        base64Data,
        maxChars,
      }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error((data as { error?: string }).error || 'Failed to read PDF document.');
    }
    return data as { text: string; totalPages: number; truncated: boolean; warning?: string };
  },
  generateCurriculum: (payload: unknown) =>
    postJson<{
      modules: Array<{ id: string; title: string; description: string; orderIndex: number }>;
      meetings: Array<{
        orderIndex: number;
        moduleTitle: string;
        title: string;
        objective: string;
        durationMinutes: number;
        recapFromPrevious: string;
        topics: Array<{
          orderIndex: number;
          title: string;
          durationMinutes: number;
          topicType: 'theory' | 'practical' | 'mixed' | 'recap';
          isEssential: boolean;
        }>;
      }>;
      expectedLearningOutcomes: string[];
    }>('/api/ai/generate-curriculum', payload),

  generateTopicContent: (payload: unknown) =>
    postJson<{
      sections: import('../types/teachmate').TopicSections;
      hasPracticalActivity: boolean;
      practicalActivity?: import('../types/teachmate').PracticalActivity;
    }>('/api/ai/generate-topic-content', payload),

  generatePracticalActivity: (payload: unknown) =>
    postJson<import('../types/teachmate').PracticalActivity>(
      '/api/ai/generate-practical-activity',
      payload
    ),

  troubleshoot: (payload: unknown) =>
    postJson<{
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
    }>('/api/ai/troubleshoot', payload),

  recalculateTimeline: (payload: unknown) =>
    postJson<{
      isBehindSchedule: boolean;
      varianceMinutes: number;
      statusSummary: string;
      recommendations: Array<{
        topicId: string;
        topicTitle: string;
        action: 'keep' | 'compress' | 'move_to_next_meeting' | 'prioritize_essential';
        suggestedDurationMinutes: number;
        rationale: string;
      }>;
    }>('/api/ai/recalculate-timeline', payload),

  copilot: (payload: unknown) =>
    postJson<{
      directAnswer: string;
      conversationalReply: string;
      detailedExplanation: string;
      realWorldExample?: string;
      codeExample?: { language: string; code: string; explanation: string };
      diagram?: import('../types/teachmate').VisualDiagram;
      officialSourcesCited?: string[];
    }>('/api/ai/copilot', payload),

  analyzeTranscript: (payload: unknown) =>
    postJson<{
      speakerGuess: 'trainer' | 'student' | 'uncertain';
      signalType:
        | 'student_question'
        | 'clarification_request'
        | 'confusion_signal'
        | 'technical_discussion'
        | 'routine';
      extractedQuestionOrConcern: string;
      suggestedTrainerReply: string;
      shouldSurfaceToCopilot: boolean;
    }>('/api/ai/analyze-transcript', payload),

  generateAssessment: (payload: unknown) =>
    postJson<Record<string, unknown>>('/api/ai/generate-assessment', payload),

  generateSummary: (payload: unknown) =>
    postJson<{
      topicsCovered: string[];
      practicalWorkCompleted: string[];
      questionsAsked: string[];
      problemsEncountered: string[];
      pendingActivities: string[];
      suggestedHomework: string[];
      nextMeetingPrepNotes: string;
      projectMemoryUpdates: {
        newlyCompletedFeatures: string[];
        remainingPendingFeatures: string[];
        newKnownIssues: string[];
      };
    }>('/api/ai/generate-summary', payload),

  generatePresentation: (payload: unknown) =>
    postJson<{
      title: string;
      subtitle: string;
      themeAccent?: string;
      generationNotes?: string;
      slides: import('../types/teachmate').PresentationSlide[];
    }>('/api/ai/generate-presentation', payload),

  downloadDeckFile: async (
    format: 'pptx' | 'pdf',
    deck: Pick<
      import('../types/teachmate').MeetingPresentation,
      'title' | 'subtitle' | 'themeAccent' | 'slides'
    >,
    courseTitle: string
  ): Promise<void> => {
    const res = await fetch(`/api/export/${format}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ deck, courseTitle }),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error((err as { error?: string }).error || `Failed to export ${format.toUpperCase()}.`);
    }
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const safeName =
      (deck.title || 'meeting-presentation')
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '')
        .slice(0, 60) || 'meeting-presentation';
    const a = document.createElement('a');
    a.href = url;
    a.download = `${safeName}.${format}`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  },

  downloadLabPdf: async (payload: {
    courseTitle: string;
    subject: string;
    toolsAndLanguages?: string[];
    meetingTitle: string;
    topic: import('../types/teachmate').Topic;
    projectName?: string;
  }): Promise<void> => {
    const res = await fetch('/api/export/lab-pdf', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error((err as { error?: string }).error || 'Failed to export Student Lab PDF.');
    }
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const safeName =
      (payload.topic.title || 'student-lab-guide')
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '')
        .slice(0, 60) || 'student-lab-guide';
    const a = document.createElement('a');
    a.href = url;
    a.download = `${safeName}-lab-guide.pdf`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  },
};
