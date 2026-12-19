import { AsyncLocalStorage } from 'async_hooks';
import { GoogleGenAI } from '@google/genai';
import { formatCodeSnippet } from '../lib/codeFormat.ts';

const apiKey = process.env.GEMINI_API_KEY;

export const ai = new GoogleGenAI({
  apiKey: apiKey || '',
  httpOptions: {
    headers: {
      'User-Agent': 'aistudio-build',
    },
  },
});

export const liveAi = new GoogleGenAI({
  apiKey: apiKey || '',
  apiVersion: 'v1beta',
  httpOptions: {
    headers: {
      'User-Agent': 'aistudio-build',
    },
  },
});

export const FREE_TEXT_MODELS = [
  'gemini-helium',
  'gemini-3.5-flash-lite',
  'gemini-4-hydrogen',
] as const;

export type FreeTextModel = (typeof FREE_TEXT_MODELS)[number];
export type AiModelPreference = 'auto' | FreeTextModel;

export interface AiRequestPreferences {
  preferredModel: AiModelPreference;
  autoFallback: boolean;
}

const aiPrefsStorage = new AsyncLocalStorage<AiRequestPreferences>();
const modelCooldownUntil = new Map<string, number>();

export function normalizeAiModelPreference(raw: unknown): AiModelPreference {
  const val = String(raw || '').trim();
  if (val === 'auto') return 'auto';
  if ((FREE_TEXT_MODELS as readonly string[]).includes(val)) {
    return val as FreeTextModel;
  }
  return 'auto';
}

export function runWithAiPreferences<T>(
  prefs: Partial<AiRequestPreferences>,
  fn: () => T
): T {
  const normalized: AiRequestPreferences = {
    preferredModel: normalizeAiModelPreference(prefs.preferredModel),
    autoFallback: prefs.autoFallback !== false,
  };
  return aiPrefsStorage.run(normalized, fn);
}

function getCandidateModels(): FreeTextModel[] {
  const prefs = aiPrefsStorage.getStore() || {
    preferredModel: 'auto' as AiModelPreference,
    autoFallback: true,
  };

  const baseOrder: FreeTextModel[] =
    prefs.preferredModel === 'auto'
      ? [...FREE_TEXT_MODELS]
      : [
          prefs.preferredModel,
          ...FREE_TEXT_MODELS.filter((m) => m !== prefs.preferredModel),
        ];

  if (!prefs.autoFallback) {
    return [baseOrder[0]];
  }

  const now = Date.now();
  const ready = baseOrder.filter((m) => (modelCooldownUntil.get(m) || 0) <= now);
  const cooling = baseOrder.filter((m) => (modelCooldownUntil.get(m) || 0) > now);
  return [...ready, ...cooling];
}

function extractErrorStatus(err: unknown): number | undefined {
  if (!err || typeof err !== 'object') return undefined;
  const rec = err as { status?: unknown; code?: unknown; cause?: { status?: unknown } };
  if (typeof rec.status === 'number') return rec.status;
  if (typeof rec.code === 'number') return rec.code;
  if (rec.cause && typeof rec.cause.status === 'number') return rec.cause.status;
  const msg = err instanceof Error ? err.message : String(err);
  if (/\b429\b|RESOURCE_EXHAUSTED|rate limit|quota/i.test(msg)) return 429;
  if (/\b503\b|UNAVAILABLE|overloaded/i.test(msg)) return 503;
  return undefined;
}

function isFallbackEligibleError(err: unknown): { eligible: boolean; isRateLimit: boolean } {
  const status = extractErrorStatus(err);
  const msg = err instanceof Error ? err.message : String(err);
  const isRateLimit =
    status === 429 ||
    /429|RESOURCE_EXHAUSTED|rate limit|quota exceeded|too many requests/i.test(msg);
  const isTransient =
    status === 503 ||
    /503|UNAVAILABLE|overloaded|model is currently busy|temporarily unavailable/i.test(msg);
  return { eligible: isRateLimit || isTransient, isRateLimit };
}

function ensureApiKey() {
  if (!process.env.GEMINI_API_KEY) {
    const err = new Error(
      'GEMINI_API_KEY is not configured in environment secrets. Please set it in Settings > Secrets.'
    );
    (err as Error & { status?: number }).status = 503;
    throw err;
  }
}

async function runStructuredJson<T>(params: {
  systemInstruction: string;
  prompt: string;
  schema: Record<string, unknown>;
  thinkingLevel?: 'low' | 'medium' | 'high';
  imageBase64?: { data: string; mimeType: string };
}): Promise<T> {
  ensureApiKey();

  const input = params.imageBase64
    ? [
        {
          type: 'image' as const,
          mime_type: params.imageBase64.mimeType,
          data: params.imageBase64.data,
        },
        {
          type: 'text' as const,
          text: params.prompt,
        },
      ]
    : params.prompt;

  const candidates = getCandidateModels();
  let lastError: unknown = null;
  const rateLimitedModels: string[] = [];

  for (let i = 0; i < candidates.length; i++) {
    const model = candidates[i];
    // Only pass thinking_level to models that support low/medium/high levels explicitly
    const generationConfig =
      params.thinkingLevel && model !== 'gemini-3.5-flash-lite'
        ? { thinking_level: params.thinkingLevel }
        : undefined;

    try {
      const interaction = await ai.interactions.create({
        model,
        input,
        system_instruction: params.systemInstruction,
        generation_config: generationConfig,
        store: false,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: params.schema,
        },
      });

      const raw = interaction.output_text?.trim();
      if (!raw) {
        throw new Error(`Model ${model} returned an empty response.`);
      }

      // Clear any previous cooldown on success
      modelCooldownUntil.delete(model);
      return JSON.parse(raw) as T;
    } catch (err) {
      lastError = err;
      const { eligible, isRateLimit } = isFallbackEligibleError(err);
      if (isRateLimit) {
        rateLimitedModels.push(model);
        modelCooldownUntil.set(model, Date.now() + 5 * 60 * 1000);
      }

      const hasMoreCandidates = i < candidates.length - 1;
      if (eligible && hasMoreCandidates) {
        console.warn(
          `[TeachMate AI] Model "${model}" unavailable (${isRateLimit ? 'rate limit' : 'transient'}), falling back to "${candidates[i + 1]}"...`
        );
        continue;
      }

      break;
    }
  }

  if (rateLimitedModels.length > 0) {
    const rawMsg = lastError instanceof Error ? lastError.message : String(lastError || '');
    const err = new Error(
      rateLimitedModels.length === candidates.length && candidates.length > 1
        ? `Free-tier rate limit reached across all tried models (${rateLimitedModels.join(', ')}). Wait briefly, switch models in Settings, or upgrade your API tier.`
        : rawMsg || `Rate limit reached for ${rateLimitedModels.join(', ')}.`
    );
    (err as Error & { status?: number }).status = 429;
    throw err;
  }

  if (lastError instanceof Error) {
    const status = extractErrorStatus(lastError);
    if (status) {
      (lastError as Error & { status?: number }).status = status;
    }
    throw lastError;
  }

  throw new Error('Failed to generate AI response.');
}

export interface CurriculumGenerationInput {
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
  syllabusText?: string;
  referenceSummary?: string;
  additionalInstructions?: string;
}

export async function generateCurriculum(input: CurriculumGenerationInput) {
  const schema = {
    type: 'object',
    properties: {
      modules: {
        type: 'array',
        items: {
          type: 'object',
          properties: {
            id: { type: 'string' },
            title: { type: 'string' },
            description: { type: 'string' },
            orderIndex: { type: 'integer' },
          },
          required: ['id', 'title', 'description', 'orderIndex'],
        },
      },
      meetings: {
        type: 'array',
        items: {
          type: 'object',
          properties: {
            orderIndex: { type: 'integer' },
            moduleTitle: { type: 'string' },
            title: { type: 'string' },
            objective: { type: 'string' },
            durationMinutes: { type: 'integer' },
            recapFromPrevious: { type: 'string' },
            topics: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  orderIndex: { type: 'integer' },
                  title: { type: 'string' },
                  durationMinutes: { type: 'integer' },
                  topicType: {
                    type: 'string',
                    enum: ['theory', 'practical', 'mixed', 'recap'],
                  },
                  isEssential: { type: 'boolean' },
                },
                required: [
                  'orderIndex',
                  'title',
                  'durationMinutes',
                  'topicType',
                  'isEssential',
                ],
              },
            },
          },
          required: [
            'orderIndex',
            'moduleTitle',
            'title',
            'objective',
            'durationMinutes',
            'recapFromPrevious',
            'topics',
          ],
        },
      },
      expectedLearningOutcomes: {
        type: 'array',
        items: { type: 'string' },
      },
    },
    required: ['modules', 'meetings', 'expectedLearningOutcomes'],
  };

  const prompt = `Design a complete, realistic, prerequisite-ordered curriculum for the following course:
Course Title: ${input.title}
Subject / Technology: ${input.subject}
Description: ${input.description || 'N/A'}
Student Education Level: ${input.educationLevel || 'Intermediate / Professional'}
Student Technical Background: ${input.technicalBackground || 'General technical literacy'}
Course Duration: ${input.durationLabel || 'Custom'}
Exact Number of Meetings Required: ${input.meetingCount}
Suggested Number of Modules: ${input.moduleCount || 'As appropriate'}
Learning Objectives: ${(input.learningObjectives || []).join('; ') || 'Comprehensive mastery'}
Tools & Languages: ${(input.toolsAndLanguages || []).join(', ') || 'Subject-appropriate tools'}
Preferred Teaching Approach: ${input.teachingApproach || 'Balanced theory + live practical labs'}
Existing Syllabus / Outline: ${input.syllabusText || 'None provided'}
Reference Context: ${input.referenceSummary || 'None provided'}
Additional Instructions: ${input.additionalInstructions || 'None'}

CRITICAL RULES:
1. Generate EXACTLY ${input.meetingCount} meetings (orderIndex 0 to ${input.meetingCount - 1}).
2. Each meeting should contain multiple focused topics (e.g. recap if meeting > 0, core concepts, practical demonstrations/labs, Q&A/wrap-up) based on complexity and prerequisites.
3. DO NOT force equal time allocation across topics — allocate realistic minutes per topic (e.g. 10 min recap, 20 min theory, 35 min practical build, 15 min debugging/Q&A).
4. Support any subject (AI engineering like RAG/MCP/Agents, software engineering, cloud/DevOps, data science, mathematics, design, business, etc.).
5. Mark core foundational topics as isEssential: true, and optional enrichment or deep dives as isEssential: false.`;

  return runStructuredJson({
    systemInstruction:
      'You are an expert technical curriculum architect and master instructor. Produce well-paced, practical, realistic multi-topic meeting curricula.',
    prompt,
    schema,
    thinkingLevel: 'medium',
  });
}

export async function generateTopicContent(params: {
  courseTitle: string;
  subject: string;
  educationLevel?: string;
  toolsAndLanguages?: string[];
  teachingApproach?: string;
  meetingTitle: string;
  topicTitle: string;
  topicType: string;
  durationMinutes: number;
  trainerProfile?: { displayName?: string; headline?: string; experienceSummary?: string };
  projectContextSummary?: string;
  referenceDocsSummary?: string;
  includePracticalActivity?: boolean;
}) {
  const schema = {
    type: 'object',
    properties: {
      sections: {
        type: 'object',
        properties: {
          trainerIntroduction: {
            type: 'object',
            properties: {
              professionalIntro: { type: 'string' },
              experienceHook: { type: 'string' },
              subjectIntro: { type: 'string' },
              learningObjectives: { type: 'array', items: { type: 'string' } },
            },
            required: ['professionalIntro', 'experienceHook', 'subjectIntro', 'learningObjectives'],
          },
          topicIntroduction: {
            type: 'object',
            properties: {
              whatIsIt: { type: 'string' },
              whyRequired: { type: 'string' },
              problemSolved: { type: 'string' },
              whereUsed: { type: 'string' },
              prerequisites: { type: 'array', items: { type: 'string' } },
            },
            required: ['whatIsIt', 'whyRequired', 'problemSolved', 'whereUsed', 'prerequisites'],
          },
          detailedTheory: {
            type: 'object',
            properties: {
              explanation: { type: 'string' },
              terminology: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    term: { type: 'string' },
                    definition: { type: 'string' },
                  },
                  required: ['term', 'definition'],
                },
              },
              analogies: { type: 'array', items: { type: 'string' } },
              realWorldScenarios: { type: 'array', items: { type: 'string' } },
              conceptRelationships: { type: 'string' },
              advantages: { type: 'array', items: { type: 'string' } },
              limitations: { type: 'array', items: { type: 'string' } },
              misconceptions: { type: 'array', items: { type: 'string' } },
              talkingPoints: { type: 'array', items: { type: 'string' } },
            },
            required: [
              'explanation',
              'terminology',
              'analogies',
              'realWorldScenarios',
              'conceptRelationships',
              'advantages',
              'limitations',
              'misconceptions',
              'talkingPoints',
            ],
          },
          conversationalNotes: {
            type: 'object',
            properties: {
              naturalIntro: { type: 'string' },
              coreScript: { type: 'string' },
              realWorldAnalogyScript: { type: 'string' },
              practicalExampleWalkthrough: { type: 'string' },
              pointsToEmphasize: { type: 'array', items: { type: 'string' } },
              transitionToNext: { type: 'string' },
            },
            required: [
              'naturalIntro',
              'coreScript',
              'realWorldAnalogyScript',
              'practicalExampleWalkthrough',
              'pointsToEmphasize',
              'transitionToNext',
            ],
          },
          practicalExamples: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                title: { type: 'string' },
                scenario: { type: 'string' },
                language: { type: 'string' },
                code: {
                  type: 'string',
                  description:
                    'Multi-line, runnable code snippet formatted across multiple lines with real \\n line breaks and consistent 2- or 4-space indentation. Never compress multi-statement code onto a single line.',
                },
                expectedOutput: { type: 'string' },
                stepByStepExplanation: { type: 'string' },
                commonMistakes: { type: 'array', items: { type: 'string' } },
                bestPractices: { type: 'array', items: { type: 'string' } },
              },
              required: [
                'title',
                'scenario',
                'language',
                'code',
                'expectedOutput',
                'stepByStepExplanation',
                'commonMistakes',
                'bestPractices',
              ],
            },
          },
          visualExplanations: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                diagramType: {
                  type: 'string',
                  enum: ['architecture', 'flowchart', 'hierarchy', 'sequence', 'process', 'concept_map'],
                },
                title: { type: 'string' },
                caption: { type: 'string' },
                nodes: {
                  type: 'array',
                  items: {
                    type: 'object',
                    properties: {
                      id: { type: 'string' },
                      label: { type: 'string' },
                      subtitle: { type: 'string' },
                      layer: { type: 'integer' },
                    },
                    required: ['id', 'label', 'layer'],
                  },
                },
                edges: {
                  type: 'array',
                  items: {
                    type: 'object',
                    properties: {
                      from: { type: 'string' },
                      to: { type: 'string' },
                      label: { type: 'string' },
                    },
                    required: ['from', 'to'],
                  },
                },
              },
              required: ['diagramType', 'title', 'caption', 'nodes', 'edges'],
            },
          },
          studentInteraction: {
            type: 'object',
            properties: {
              questionsToAsk: { type: 'array', items: { type: 'string' } },
              knowledgeChecks: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    question: { type: 'string' },
                    expectedAnswer: { type: 'string' },
                  },
                  required: ['question', 'expectedAnswer'],
                },
              },
              exercises: { type: 'array', items: { type: 'string' } },
              shortAssignments: { type: 'array', items: { type: 'string' } },
              discussionPoints: { type: 'array', items: { type: 'string' } },
            },
            required: [
              'questionsToAsk',
              'knowledgeChecks',
              'exercises',
              'shortAssignments',
              'discussionPoints',
            ],
          },
          summary: {
            type: 'object',
            properties: {
              importantConcepts: { type: 'array', items: { type: 'string' } },
              keyTakeaways: { type: 'array', items: { type: 'string' } },
              revisionQuestions: { type: 'array', items: { type: 'string' } },
              nextTopicIntro: { type: 'string' },
            },
            required: ['importantConcepts', 'keyTakeaways', 'revisionQuestions', 'nextTopicIntro'],
          },
        },
        required: [
          'trainerIntroduction',
          'topicIntroduction',
          'detailedTheory',
          'conversationalNotes',
          'practicalExamples',
          'visualExplanations',
          'studentInteraction',
          'summary',
        ],
      },
      hasPracticalActivity: { type: 'boolean' },
      practicalActivity: {
        type: 'object',
        properties: {
          title: { type: 'string' },
          objective: { type: 'string' },
          estimatedMinutes: { type: 'integer' },
          prerequisites: { type: 'array', items: { type: 'string' } },
          requiredTools: { type: 'array', items: { type: 'string' } },
          environmentSetup: { type: 'string' },
          fileNamesAndLocations: { type: 'array', items: { type: 'string' } },
          commandsToExecute: { type: 'array', items: { type: 'string' } },
          codeToWriteSummary: { type: 'string' },
          expectedOutput: { type: 'string' },
          verificationInstructions: { type: 'string' },
          commonErrors: { type: 'array', items: { type: 'string' } },
          troubleshootingGuidance: { type: 'string' },
          finalExpectedResult: { type: 'string' },
          steps: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                stepNumber: { type: 'integer' },
                stepTitle: { type: 'string' },
                goal: { type: 'string' },
                trainerInstruction: { type: 'string' },
                commandOrCode: {
                  type: 'string',
                  description:
                    'Command or multi-line code snippet formatted with real \\n line breaks and consistent 2- or 4-space indentation. Multi-statement code must never be compressed onto one line.',
                },
                codeLanguage: { type: 'string' },
                filePath: { type: 'string' },
                explanationForStudent: { type: 'string' },
                speakingNote: { type: 'string' },
                expectedResult: { type: 'string' },
                verificationInstruction: { type: 'string' },
                nextStepHint: { type: 'string' },
                alternativeApproach: { type: 'string' },
                safetyNote: { type: 'string' },
              },
              required: [
                'stepNumber',
                'stepTitle',
                'goal',
                'trainerInstruction',
                'commandOrCode',
                'explanationForStudent',
                'speakingNote',
                'expectedResult',
                'verificationInstruction',
                'nextStepHint',
                'alternativeApproach',
              ],
            },
          },
        },
        required: [
          'title',
          'objective',
          'estimatedMinutes',
          'prerequisites',
          'requiredTools',
          'environmentSetup',
          'fileNamesAndLocations',
          'commandsToExecute',
          'codeToWriteSummary',
          'expectedOutput',
          'verificationInstructions',
          'commonErrors',
          'troubleshootingGuidance',
          'finalExpectedResult',
          'steps',
        ],
      },
    },
    required: ['sections', 'hasPracticalActivity'],
  };

  const shouldIncludeLab =
    params.includePracticalActivity ??
    (params.topicType === 'practical' || params.topicType === 'mixed');

  const prompt = `Generate comprehensive, ready-to-teach material for this topic:
Course: ${params.courseTitle} (${params.subject})
Audience Level: ${params.educationLevel || 'Intermediate'}
Tools & Languages: ${(params.toolsAndLanguages || []).join(', ') || 'Subject-appropriate'}
Preferred Approach: ${params.teachingApproach || 'Practical & conversational'}
Meeting: ${params.meetingTitle}
Topic: ${params.topicTitle} (${params.topicType}, ${params.durationMinutes} min)
Trainer Profile: ${params.trainerProfile?.displayName || 'Lead Technical Trainer'} — ${params.trainerProfile?.headline || 'Senior Instructor'} (${params.trainerProfile?.experienceSummary || 'Production engineering & mentoring'})
Project Context Memory: ${params.projectContextSummary || 'No ongoing project context yet'}
Reference Documents: ${params.referenceDocsSummary || 'None'}

CRITICAL CONTENT GUIDELINES:
1. Conversational Speaking Notes (Section D) MUST read like an experienced human mentor talking live to students ("Okay, let's look at why this matters in a real system..." NOT stiff textbook prose!). Include natural intro, core explanation, real-world analogy script, practical example walkthrough, key points to emphasize, and a smooth transition.
2. Visual Explanations (Section F): Include 1–2 crisp structured diagrams with 4–7 nodes (layers 0, 1, 2...) and clear connecting edges so they render cleanly as architecture/flowchart/sequence/concept maps.
3. Practical Examples (Section E): Include concrete, runnable code or domain examples formatted across MULTIPLE lines using real \\n line breaks and proper 2- or 4-space indentation (NEVER single-line code for multi-statement examples), expected output, common mistakes, and best practices.
4. ${
    shouldIncludeLab
      ? 'Set hasPracticalActivity = true and populate practicalActivity with ALL 13 required fields plus 5–8 granular, actionable step-by-step cards in steps[] so the trainer can teach live step-by-step with clean multi-line, properly indented commands/code, speaking notes, verification checks, and alternative approaches.'
      : 'Set hasPracticalActivity = false unless a short hands-on demo makes sense.'
  }`;

  const result = await runStructuredJson<{
    sections?: {
      practicalExamples?: Array<{ language?: string; code?: string; [key: string]: unknown }>;
      [key: string]: unknown;
    };
    hasPracticalActivity: boolean;
    practicalActivity?: {
      steps?: Array<{ commandOrCode?: string; codeLanguage?: string; [key: string]: unknown }>;
      [key: string]: unknown;
    };
    [key: string]: unknown;
  }>({
    systemInstruction:
      'You are TeachMate AI, an experienced senior technical co-trainer preparing complete, deeply practical, conversational lesson material.',
    prompt,
    schema,
    thinkingLevel: 'medium',
  });

  if (Array.isArray(result.sections?.practicalExamples)) {
    result.sections.practicalExamples = result.sections.practicalExamples.map((ex) => ({
      ...ex,
      code: typeof ex.code === 'string' ? formatCodeSnippet(ex.code, ex.language) : ex.code,
    }));
  }

  if (Array.isArray(result.practicalActivity?.steps)) {
    result.practicalActivity.steps = result.practicalActivity.steps.map((step) => ({
      ...step,
      commandOrCode:
        typeof step.commandOrCode === 'string'
          ? formatCodeSnippet(step.commandOrCode, step.codeLanguage)
          : step.commandOrCode,
    }));
  }

  return result;
}

export async function generatePracticalActivityOnly(params: {
  courseTitle: string;
  subject: string;
  topicTitle: string;
  objectiveHint?: string;
  toolsAndLanguages?: string[];
  projectContextSummary?: string;
}) {
  const schema = {
    type: 'object',
    properties: {
      title: { type: 'string' },
      objective: { type: 'string' },
      estimatedMinutes: { type: 'integer' },
      prerequisites: { type: 'array', items: { type: 'string' } },
      requiredTools: { type: 'array', items: { type: 'string' } },
      environmentSetup: { type: 'string' },
      fileNamesAndLocations: { type: 'array', items: { type: 'string' } },
      commandsToExecute: { type: 'array', items: { type: 'string' } },
      codeToWriteSummary: { type: 'string' },
      expectedOutput: { type: 'string' },
      verificationInstructions: { type: 'string' },
      commonErrors: { type: 'array', items: { type: 'string' } },
      troubleshootingGuidance: { type: 'string' },
      finalExpectedResult: { type: 'string' },
      steps: {
        type: 'array',
        items: {
          type: 'object',
          properties: {
            stepNumber: { type: 'integer' },
            stepTitle: { type: 'string' },
            goal: { type: 'string' },
            trainerInstruction: { type: 'string' },
            commandOrCode: {
              type: 'string',
              description:
                'Command or multi-line code snippet formatted with real \\n line breaks and consistent 2- or 4-space indentation. Never compress multi-statement code onto one line.',
            },
            codeLanguage: { type: 'string' },
            filePath: { type: 'string' },
            explanationForStudent: { type: 'string' },
            speakingNote: { type: 'string' },
            expectedResult: { type: 'string' },
            verificationInstruction: { type: 'string' },
            nextStepHint: { type: 'string' },
            alternativeApproach: { type: 'string' },
            safetyNote: { type: 'string' },
          },
          required: [
            'stepNumber',
            'stepTitle',
            'goal',
            'trainerInstruction',
            'commandOrCode',
            'explanationForStudent',
            'speakingNote',
            'expectedResult',
            'verificationInstruction',
            'nextStepHint',
            'alternativeApproach',
          ],
        },
      },
    },
    required: [
      'title',
      'objective',
      'estimatedMinutes',
      'prerequisites',
      'requiredTools',
      'environmentSetup',
      'fileNamesAndLocations',
      'commandsToExecute',
      'codeToWriteSummary',
      'expectedOutput',
      'verificationInstructions',
      'commonErrors',
      'troubleshootingGuidance',
      'finalExpectedResult',
      'steps',
    ],
  };

  const prompt = `Build a complete step-by-step Practical Lab Coach exercise for:
Course: ${params.courseTitle} (${params.subject})
Topic: ${params.topicTitle}
Objective / Goal: ${params.objectiveHint || 'Build and verify a working real-world implementation live with students'}
Tools & Languages: ${(params.toolsAndLanguages || []).join(', ') || 'Standard stack'}
Project Context: ${params.projectContextSummary || 'Standalone lab'}

Include all 13 preparation elements and 6–9 clear sequential steps. Every step must explain BOTH what the trainer should execute AND how to explain that step conversationally to students. Always format multi-line code in commandOrCode with real newlines and consistent 2- or 4-space indentation.`;

  const result = await runStructuredJson<{
    steps?: Array<{ commandOrCode?: string; codeLanguage?: string; [key: string]: unknown }>;
    [key: string]: unknown;
  }>({
    systemInstruction:
      'You are TeachMate AI Practical Lab Coach. Generate clear, verified, live-demo-ready step-by-step technical lab instructions.',
    prompt,
    schema,
    thinkingLevel: 'medium',
  });

  if (Array.isArray(result.steps)) {
    result.steps = result.steps.map((step) => ({
      ...step,
      commandOrCode:
        typeof step.commandOrCode === 'string'
          ? formatCodeSnippet(step.commandOrCode, step.codeLanguage)
          : step.commandOrCode,
    }));
  }

  return result;
}

export async function troubleshootError(params: {
  courseTitle: string;
  subject: string;
  activityTitle: string;
  currentStepTitle: string;
  completedSteps: string[];
  errorInput: string;
  terminalOutput?: string;
  codeSnippet?: string;
  previousAttempts?: Array<{ recommendedCorrection: string; outcome: string }>;
  imageBase64?: { data: string; mimeType: string };
}) {
  const schema = {
    type: 'object',
    properties: {
      errorIdentification: { type: 'string' },
      likelyRootCause: { type: 'string' },
      confirmedVsPossible: { type: 'string' },
      simpleExplanation: { type: 'string' },
      recommendedCorrection: { type: 'string' },
      correctedCommandOrCode: {
        type: 'string',
        description:
          'Corrected command or multi-line code snippet formatted with real \\n line breaks and proper indentation.',
      },
      whyItWorks: { type: 'string' },
      verificationInstructions: { type: 'string' },
      nextPracticalStep: { type: 'string' },
      safetyWarning: { type: 'string' },
    },
    required: [
      'errorIdentification',
      'likelyRootCause',
      'confirmedVsPossible',
      'simpleExplanation',
      'recommendedCorrection',
      'correctedCommandOrCode',
      'whyItWorks',
      'verificationInstructions',
      'nextPracticalStep',
    ],
  };

  const prevText =
    params.previousAttempts && params.previousAttempts.length > 0
      ? params.previousAttempts
          .map((a, idx) => `${idx + 1}. Tried: ${a.recommendedCorrection} -> Outcome: ${a.outcome}`)
          .join('\n')
      : 'None yet';

  const prompt = `Analyze this error encountered during live practical teaching:
Course: ${params.courseTitle} (${params.subject})
Practical Activity: ${params.activityTitle}
Current Step: ${params.currentStepTitle}
Completed Steps: ${params.completedSteps.join(', ') || 'None'}
Error Message / Description: ${params.errorInput}
Terminal / Logs / API Output: ${params.terminalOutput || 'N/A'}
Code / Config Snippet: ${params.codeSnippet || 'N/A'}
Previously Attempted Corrections (DO NOT repeat unsuccessful solutions):
${prevText}

INSTRUCTIONS:
1. Distinguish confirmed causes from possible causes explicitly.
2. Provide a simple explanation the trainer can say out loud to students.
3. Never repeat a failed correction from previous attempts; offer a distinct alternative root-cause fix.
4. If any suggested command could delete data, modify infrastructure, expose credentials, or cause irreversible changes, populate safetyWarning with impact, backup advice, and safe diagnostic commands first. Otherwise leave safetyWarning empty.
5. Include explicit verification instructions — do not assume the fix worked without verification.`;

  const result = await runStructuredJson<{
    correctedCommandOrCode?: string;
    [key: string]: unknown;
  }>({
    systemInstruction:
      'You are TeachMate AI Troubleshooting Engine. Diagnose practical lab errors accurately, explain root causes clearly, and prioritize safe verification.',
    prompt,
    schema,
    thinkingLevel: 'high',
    imageBase64: params.imageBase64,
  });

  if (typeof result.correctedCommandOrCode === 'string') {
    result.correctedCommandOrCode = formatCodeSnippet(result.correctedCommandOrCode);
  }

  return result;
}

export async function recalculateMeetingTimeline(params: {
  meetingTitle: string;
  totalDurationMinutes: number;
  elapsedMinutes: number;
  impromptuMinutesAdded?: number;
  impromptuReason?: string;
  topics: Array<{
    id: string;
    title: string;
    durationMinutes: number;
    isEssential: boolean;
    isCompleted: boolean;
  }>;
}) {
  const schema = {
    type: 'object',
    properties: {
      isBehindSchedule: { type: 'boolean' },
      varianceMinutes: { type: 'integer' },
      statusSummary: { type: 'string' },
      recommendations: {
        type: 'array',
        items: {
          type: 'object',
          properties: {
            topicId: { type: 'string' },
            topicTitle: { type: 'string' },
            action: {
              type: 'string',
              enum: ['keep', 'compress', 'move_to_next_meeting', 'prioritize_essential'],
            },
            suggestedDurationMinutes: { type: 'integer' },
            rationale: { type: 'string' },
          },
          required: ['topicId', 'topicTitle', 'action', 'suggestedDurationMinutes', 'rationale'],
        },
      },
    },
    required: ['isBehindSchedule', 'varianceMinutes', 'statusSummary', 'recommendations'],
  };

  const prompt = `Recalculate the remaining meeting timeline:
Meeting: ${params.meetingTitle}
Scheduled Duration: ${params.totalDurationMinutes} min
Elapsed Time: ${params.elapsedMinutes} min
Remaining Time: ${Math.max(0, params.totalDurationMinutes - params.elapsedMinutes)} min
Unplanned Addition: ${params.impromptuMinutesAdded || 0} min (${params.impromptuReason || 'None'})
Topics:
${params.topics
  .map(
    (t) =>
      `- [${t.id}] "${t.title}" | planned: ${t.durationMinutes}m | essential: ${t.isEssential} | completed: ${t.isCompleted}`
  )
  .join('\n')}

Rules:
- Never silently remove essential content.
- Recommend which remaining non-essential topics can be compressed or moved to the next meeting, and which essential concepts must finish today.`;

  return runStructuredJson({
    systemInstruction:
      'You are TeachMate AI Dynamic Time Manager. Help trainers stay on schedule without sacrificing core learning objectives.',
    prompt,
    schema,
    thinkingLevel: 'low',
  });
}

export async function runCopilotQuery(params: {
  mode:
    | 'ask_ai'
    | 'student_question'
    | 'explain_simply'
    | 'explain_depth'
    | 'another_example'
    | 'show_code'
    | 'show_diagram'
    | 'coding_assistant'
    | 'technical_reference';
  query: string;
  languageHint?: string;
  context: {
    courseTitle: string;
    subject: string;
    meetingTitle?: string;
    topicTitle?: string;
    sectionSummary?: string;
    practicalStep?: string;
    projectContext?: string;
    referenceDocs?: string;
    recentQuestions?: string[];
  };
  history?: Array<{ role: 'user' | 'assistant'; text: string }>;
}) {
  const schema = {
    type: 'object',
    properties: {
      directAnswer: { type: 'string' },
      conversationalReply: { type: 'string' },
      detailedExplanation: { type: 'string' },
      realWorldExample: { type: 'string' },
      codeExample: {
        type: 'object',
        properties: {
          language: { type: 'string' },
          code: {
            type: 'string',
            description:
              'Multi-line code snippet formatted with real \\n line breaks and consistent 2- or 4-space indentation. Never compress multi-statement code onto one line.',
          },
          explanation: { type: 'string' },
        },
        required: ['language', 'code', 'explanation'],
      },
      diagram: {
        type: 'object',
        properties: {
          diagramType: {
            type: 'string',
            enum: ['architecture', 'flowchart', 'hierarchy', 'sequence', 'process', 'concept_map'],
          },
          title: { type: 'string' },
          caption: { type: 'string' },
          nodes: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                id: { type: 'string' },
                label: { type: 'string' },
                subtitle: { type: 'string' },
                layer: { type: 'integer' },
              },
              required: ['id', 'label', 'layer'],
            },
          },
          edges: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                from: { type: 'string' },
                to: { type: 'string' },
                label: { type: 'string' },
              },
              required: ['from', 'to'],
            },
          },
        },
        required: ['diagramType', 'title', 'caption', 'nodes', 'edges'],
      },
      officialSourcesCited: {
        type: 'array',
        items: { type: 'string' },
      },
    },
    required: ['directAnswer', 'conversationalReply', 'detailedExplanation'],
  };

  const historyText = (params.history || [])
    .slice(-6)
    .map((h) => `${h.role === 'user' ? 'Trainer' : 'Copilot'}: ${h.text}`)
    .join('\n');

  const prompt = `Copilot Mode: ${params.mode}
Active Context:
- Course: ${params.context.courseTitle} (${params.context.subject})
- Meeting: ${params.context.meetingTitle || 'N/A'}
- Topic: ${params.context.topicTitle || 'N/A'}
- Current Section: ${params.context.sectionSummary || 'N/A'}
- Practical Step: ${params.context.practicalStep || 'N/A'}
- Project Context: ${params.context.projectContext || 'N/A'}
- Reference Docs: ${params.context.referenceDocs || 'N/A'}
- Recent Student Questions: ${(params.context.recentQuestions || []).join(' | ') || 'None'}
${historyText ? `\nRecent Conversation:\n${historyText}\n` : ''}
Trainer / Student Query (${params.languageHint || 'auto'}): ${params.query}

Respond with:
- directAnswer: concise 2-3 sentence answer
- conversationalReply: natural phrasing the trainer can immediately speak aloud to the class
- detailedExplanation: deeper technical breakdown
- realWorldExample: practical analogy or scenario
- codeExample (include if coding/show_code/technical_reference or helpful; format multi-line code with real newlines and proper 2- or 4-space indentation)
- diagram (include if show_diagram or architecture/flow explanation helps)
- officialSourcesCited: official documentation references when acting as Technical Reference Assistant`;

  const result = await runStructuredJson<{
    codeExample?: { language?: string; code?: string; explanation?: string };
    [key: string]: unknown;
  }>({
    systemInstruction:
      'You are TeachMate AI Live Copilot sitting beside a technical trainer during a live session. Be accurate, fast, conversational, and deeply context-aware.',
    prompt,
    schema,
    thinkingLevel: 'low',
  });

  if (result.codeExample && typeof result.codeExample.code === 'string') {
    result.codeExample = {
      ...result.codeExample,
      code: formatCodeSnippet(result.codeExample.code, result.codeExample.language),
    };
  }

  return result;
}

export async function analyzeLiveTranscriptSnippet(params: {
  transcript: string;
  courseTitle: string;
  topicTitle?: string;
}) {
  const schema = {
    type: 'object',
    properties: {
      speakerGuess: { type: 'string', enum: ['trainer', 'student', 'uncertain'] },
      signalType: {
        type: 'string',
        enum: [
          'student_question',
          'clarification_request',
          'confusion_signal',
          'technical_discussion',
          'routine',
        ],
      },
      extractedQuestionOrConcern: { type: 'string' },
      suggestedTrainerReply: { type: 'string' },
      shouldSurfaceToCopilot: { type: 'boolean' },
    },
    required: [
      'speakerGuess',
      'signalType',
      'extractedQuestionOrConcern',
      'suggestedTrainerReply',
      'shouldSurfaceToCopilot',
    ],
  };

  return runStructuredJson({
    systemInstruction:
      'Analyze a short live-class audio transcript snippet. Estimate whether it sounds like a student question, clarification request, or confusion signal without claiming certainty on speaker identity.',
    prompt: `Course: ${params.courseTitle}\nActive Topic: ${params.topicTitle || 'General'}\nTranscript: "${params.transcript}"`,
    schema,
    thinkingLevel: 'low',
  });
}

export async function generateAssessment(params: {
  courseTitle: string;
  subject: string;
  topicOrMeetingTitle: string;
  assessmentType:
    | 'mcq'
    | 'knowledge_check'
    | 'coding_assignment'
    | 'practical_assignment'
    | 'homework'
    | 'code_review_checklist'
    | 'rubric';
  toolsAndLanguages?: string[];
  difficulty?: string;
}) {
  const schema = {
    type: 'object',
    properties: {
      title: { type: 'string' },
      instructions: { type: 'string' },
      questions: {
        type: 'array',
        items: {
          type: 'object',
          properties: {
            prompt: { type: 'string' },
            options: { type: 'array', items: { type: 'string' } },
            correctAnswer: { type: 'string' },
            explanation: { type: 'string' },
          },
          required: ['prompt', 'correctAnswer', 'explanation'],
        },
      },
      programmingSpec: {
        type: 'object',
        properties: {
          problemStatement: { type: 'string' },
          inputOutputExamples: { type: 'array', items: { type: 'string' } },
          constraints: { type: 'array', items: { type: 'string' } },
          testCases: { type: 'array', items: { type: 'string' } },
          edgeCases: { type: 'array', items: { type: 'string' } },
          evaluationCriteria: { type: 'array', items: { type: 'string' } },
          trainerSolutionExplanation: { type: 'string' },
        },
        required: [
          'problemStatement',
          'inputOutputExamples',
          'constraints',
          'testCases',
          'edgeCases',
          'evaluationCriteria',
          'trainerSolutionExplanation',
        ],
      },
      rubricOrChecklist: {
        type: 'array',
        items: {
          type: 'object',
          properties: {
            criterion: { type: 'string' },
            weightPoints: { type: 'integer' },
            expectations: { type: 'string' },
          },
          required: ['criterion', 'weightPoints', 'expectations'],
        },
      },
    },
    required: ['title', 'instructions'],
  };

  return runStructuredJson({
    systemInstruction:
      'You are an expert technical educator creating clear, practical, non-rigid assessments and rubrics.',
    prompt: `Generate an assessment of type "${params.assessmentType}" for:
Course: ${params.courseTitle} (${params.subject})
Focus Area: ${params.topicOrMeetingTitle}
Tools/Languages: ${(params.toolsAndLanguages || []).join(', ') || 'Subject-appropriate'}
Difficulty: ${params.difficulty || 'Intermediate'}

Populate questions[] for mcq/knowledge_check/homework, programmingSpec for coding_assignment/practical_assignment, and rubricOrChecklist for code_review_checklist/rubric.`,
    schema,
    thinkingLevel: 'medium',
  });
}

export async function generateMeetingSummary(params: {
  courseTitle: string;
  meetingTitle: string;
  actualDurationMinutes: number;
  topicsCompleted: string[];
  topicsPending: string[];
  practicalStepsCompleted: string[];
  questionsAsked: string[];
  errorsEncountered: string[];
  trainerNotes?: string;
  currentProjectContext?: string;
}) {
  const schema = {
    type: 'object',
    properties: {
      topicsCovered: { type: 'array', items: { type: 'string' } },
      practicalWorkCompleted: { type: 'array', items: { type: 'string' } },
      questionsAsked: { type: 'array', items: { type: 'string' } },
      problemsEncountered: { type: 'array', items: { type: 'string' } },
      pendingActivities: { type: 'array', items: { type: 'string' } },
      suggestedHomework: { type: 'array', items: { type: 'string' } },
      nextMeetingPrepNotes: { type: 'string' },
      projectMemoryUpdates: {
        type: 'object',
        properties: {
          newlyCompletedFeatures: { type: 'array', items: { type: 'string' } },
          remainingPendingFeatures: { type: 'array', items: { type: 'string' } },
          newKnownIssues: { type: 'array', items: { type: 'string' } },
        },
        required: ['newlyCompletedFeatures', 'remainingPendingFeatures', 'newKnownIssues'],
      },
    },
    required: [
      'topicsCovered',
      'practicalWorkCompleted',
      'questionsAsked',
      'problemsEncountered',
      'pendingActivities',
      'suggestedHomework',
      'nextMeetingPrepNotes',
      'projectMemoryUpdates',
    ],
  };

  return runStructuredJson({
    systemInstruction:
      'You are TeachMate AI Session Continuity Engine. Summarize the completed teaching session accurately and prepare actionable continuity notes for the next meeting.',
    prompt: `Generate a structured end-of-meeting summary:
Course: ${params.courseTitle}
Meeting: ${params.meetingTitle}
Actual Duration: ${params.actualDurationMinutes} minutes
Topics Completed: ${params.topicsCompleted.join(', ') || 'None'}
Topics Pending: ${params.topicsPending.join(', ') || 'None'}
Practical Steps Completed: ${params.practicalStepsCompleted.join(', ') || 'None'}
Student Questions Asked: ${params.questionsAsked.join(' | ') || 'None'}
Problems / Errors Encountered: ${params.errorsEncountered.join(' | ') || 'None'}
Trainer Notes: ${params.trainerNotes || 'None'}
Current Project Context: ${params.currentProjectContext || 'N/A'}`,
    schema,
    thinkingLevel: 'low',
  });
}

export async function generateMeetingPresentation(params: {
  courseTitle: string;
  subject: string;
  educationLevel?: string;
  toolsAndLanguages?: string[];
  meetingTitle: string;
  meetingObjective?: string;
  durationMinutes: number;
  recapFromPrevious?: string;
  topics: Array<{
    title: string;
    durationMinutes: number;
    topicType: string;
    sectionsSummary?: {
      whatIsIt?: string;
      whyRequired?: string;
      keyTheoryPoints?: string[];
      terminology?: Array<{ term: string; definition: string }>;
      realWorldScenarios?: string[];
      examples?: Array<{
        title: string;
        language: string;
        code: string;
        expectedOutput: string;
      }>;
      diagrams?: Array<{
        diagramType: string;
        title: string;
        caption: string;
        nodes: Array<{ id: string; label: string; subtitle?: string; layer?: number }>;
        edges: Array<{ from: string; to: string; label?: string }>;
      }>;
      knowledgeChecks?: Array<{ question: string; expectedAnswer: string }>;
      keyTakeaways?: string[];
    };
    practicalActivity?: {
      title: string;
      objective: string;
      requiredTools: string[];
      commandsToExecute: string[];
      finalExpectedResult: string;
      stepsSummary: string[];
    };
  }>;
  selectedSlideNumbers?: number[];
  existingSlides?: Array<{
    slideNumber: number;
    kind: string;
    title: string;
    subtitle?: string;
    bullets: string[];
  }>;
  refinementInstruction?: string;
}) {
  const slideSchema = {
    type: 'object',
    properties: {
      id: { type: 'string' },
      slideNumber: { type: 'integer' },
      kind: {
        type: 'string',
        enum: [
          'title_agenda',
          'recap',
          'topic_overview',
          'concept',
          'example',
          'diagram',
          'code',
          'table',
          'practical',
          'knowledge_check',
          'summary_homework',
        ],
      },
      title: { type: 'string' },
      subtitle: { type: 'string' },
      layout: {
        type: 'string',
        enum: [
          'hero',
          'bullets',
          'two_column',
          'code_focus',
          'diagram_focus',
          'table_focus',
          'quiz_cards',
        ],
      },
      bullets: { type: 'array', items: { type: 'string' } },
      leftColumnTitle: { type: 'string' },
      leftColumnBullets: { type: 'array', items: { type: 'string' } },
      rightColumnTitle: { type: 'string' },
      rightColumnBullets: { type: 'array', items: { type: 'string' } },
      callout: { type: 'string' },
      codeBlock: {
        type: 'object',
        properties: {
          language: { type: 'string' },
          code: {
            type: 'string',
            description:
              'Multi-line code snippet formatted with real \\n line breaks and consistent 2- or 4-space indentation. Never put multi-statement code on one line.',
          },
          caption: { type: 'string' },
        },
        required: ['language', 'code'],
      },
      diagram: {
        type: 'object',
        properties: {
          diagramType: {
            type: 'string',
            enum: ['architecture', 'flowchart', 'hierarchy', 'sequence', 'process', 'concept_map'],
          },
          caption: { type: 'string' },
          nodes: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                id: { type: 'string' },
                label: { type: 'string' },
                subtitle: { type: 'string' },
                layer: { type: 'integer' },
              },
              required: ['id', 'label', 'layer'],
            },
          },
          edges: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                from: { type: 'string' },
                to: { type: 'string' },
                label: { type: 'string' },
              },
              required: ['from', 'to'],
            },
          },
        },
        required: ['diagramType', 'caption', 'nodes', 'edges'],
      },
      table: {
        type: 'object',
        properties: {
          headers: { type: 'array', items: { type: 'string' } },
          rows: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                cells: { type: 'array', items: { type: 'string' } },
              },
              required: ['cells'],
            },
          },
        },
        required: ['headers', 'rows'],
      },
    },
    required: ['id', 'slideNumber', 'kind', 'title', 'layout', 'bullets'],
  };

  const schema = {
    type: 'object',
    properties: {
      title: { type: 'string' },
      subtitle: { type: 'string' },
      themeAccent: { type: 'string' },
      generationNotes: { type: 'string' },
      slides: {
        type: 'array',
        items: slideSchema,
      },
    },
    required: ['title', 'subtitle', 'slides'],
  };

  const isSelective =
    Array.isArray(params.selectedSlideNumbers) &&
    params.selectedSlideNumbers.length > 0 &&
    Array.isArray(params.existingSlides) &&
    params.existingSlides.length > 0;

  const selectiveNote = isSelective
    ? `SELECTIVE SLIDE REGENERATION MODE:
Regenerate ONLY the slides with slideNumber in [${params.selectedSlideNumbers!.join(', ')}].
Return those updated slides inside slides[] keeping their exact slideNumber values.
Existing deck outline for continuity:
${JSON.stringify(params.existingSlides)}
Trainer refinement instruction: ${params.refinementInstruction || 'Make these selected slides clearer, cleaner, and more student-friendly.'}`
    : `FULL DECK GENERATION MODE:
Automatically determine the ideal slide count based on the meeting duration (${params.durationMinutes} min) and topic depth (typically 8–22 slides for a full session, fewer for short meetings, more for multi-topic deep dives). Do NOT pad or force a fixed slide count.
Cover where applicable:
1. Meeting title, agenda & learning objectives (layout: "hero")
2. Previous meeting recap (if recap provided)
3. Topic/subtopic overviews, concept explanations & comparisons (use "bullets", "two_column", or "table_focus")
4. Real-world examples & use cases
5. Architecture diagrams & workflows (layout: "diagram_focus" with clean 3-6 layered nodes & edges)
6. Code demonstrations (layout: "code_focus" with concise <= 14-line clean snippets using real line breaks and proper 2- or 4-space indentation)
7. Practical exercises (clear objective, setup/commands, verification criteria)
8. Student knowledge checks (layout: "quiz_cards" with concise prompt bullets)
9. Session summary, key takeaways & suggested homework`;

  const result = await runStructuredJson<{
    title: string;
    subtitle: string;
    themeAccent?: string;
    generationNotes?: string;
    slides: Array<Record<string, unknown>>;
  }>({
    systemInstruction: `You are TeachMate AI Presentation Architect.
Design clean, student-facing PowerPoint slide decks derived strictly from approved teaching material.
STRICT DESIGN RULES:
- Student-facing only: NEVER include private trainer cues, speaker scripts ("Say this..."), or raw notes.
- Avoid overcrowded slides and lengthy paragraphs: every bullet must be concise (<= 14 words), max 4-6 bullets per slide.
- Use rich visual variety: tables for comparisons/terminology, diagrams for architecture/workflows, code cards for code snippets, two-column comparisons where natural.
- Keep technical accuracy 100% consistent with the provided approved content.`,
    prompt: `Generate a student-facing PowerPoint slide deck JSON for:
Course: ${params.courseTitle} (${params.subject})
Education Level: ${params.educationLevel || 'Mixed technical learners'}
Tools / Languages: ${(params.toolsAndLanguages || []).join(', ') || 'Subject-appropriate'}
Meeting: ${params.meetingTitle} (${params.durationMinutes} minutes)
Meeting Objective: ${params.meetingObjective || 'Master today’s topics and practical work'}
Previous Recap: ${params.recapFromPrevious || 'None (first session or standalone)'}

Approved Topics & Teaching Content:
${JSON.stringify(params.topics)}

${selectiveNote}`,
    schema,
    thinkingLevel: 'medium',
  });

  if (Array.isArray(result.slides)) {
    result.slides = result.slides.map((slide) => {
      const cb = slide.codeBlock as { language?: string; code?: string; caption?: string } | undefined;
      if (cb && typeof cb.code === 'string') {
        return {
          ...slide,
          codeBlock: {
            ...cb,
            code: formatCodeSnippet(cb.code, cb.language),
          },
        };
      }
      return slide;
    });
  }

  return result;
}
