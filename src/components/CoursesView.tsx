import React, { useState } from 'react';
import { BookPlus, Loader2, Search, Sparkles, Trash2, Upload } from 'lucide-react';
import { aiApi } from '../lib/apiClient';
import { ConfirmDialog } from './ConfirmDialog';
import type { AppScreen, Course, Meeting, Program, Topic } from '../types/teachmate';

interface LibraryProps {
  courses: Course[];
  programs: Program[];
  activeCourseId: string | null;
  onSelectCourse: (id: string) => void;
  onDeleteCourse: (id: string) => Promise<void>;
  onNavigate: (screen: AppScreen) => void;
}

export const CourseLibraryView: React.FC<LibraryProps> = ({
  courses,
  programs,
  activeCourseId,
  onSelectCourse,
  onDeleteCourse,
  onNavigate,
}) => {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'draft' | 'active' | 'completed'>('all');
  const [pendingDeleteCourse, setPendingDeleteCourse] = useState<Course | null>(null);

  const filtered = courses.filter((c) => {
    const matchesStatus = statusFilter === 'all' || c.status === statusFilter;
    const q = search.trim().toLowerCase();
    const matchesText =
      !q ||
      c.title.toLowerCase().includes(q) ||
      c.subject.toLowerCase().includes(q) ||
      (c.toolsAndLanguages || []).some((t) => t.toLowerCase().includes(q));
    return matchesStatus && matchesText;
  });

  return (
    <div className="max-w-6xl mx-auto space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold">Course Library</h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
            Manage courses across any subject, technical stack, and duration.
          </p>
        </div>
        <button
          type="button"
          onClick={() => onNavigate('create_course')}
          className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-lg bg-indigo-600 text-white hover:bg-indigo-700 transition-colors whitespace-nowrap"
        >
          <BookPlus className="w-4 h-4" />
          Create Course
        </button>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="relative flex-1 min-w-[240px] max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filter by course title, subject, or tool..."
            className="w-full pl-9 pr-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900"
          />
        </div>
        <div className="flex items-center gap-1 p-1 bg-slate-200/70 dark:bg-slate-800 rounded-lg">
          {(['all', 'active', 'draft', 'completed'] as const).map((tab) => (
            <button
              key={tab}
              type="button"
              onClick={() => setStatusFilter(tab)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md capitalize transition-colors ${
                statusFilter === tab
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              {tab}
            </button>
          ))}
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="p-10 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-center space-y-3">
          <p className="text-sm text-slate-600 dark:text-slate-400">
            No matching courses found.
          </p>
          <button
            type="button"
            onClick={() => onNavigate('create_course')}
            className="px-4 py-2 text-sm font-medium rounded-lg bg-indigo-600 text-white hover:bg-indigo-700 transition-colors"
          >
            Create New Course
          </button>
        </div>
      ) : (
        <div className="grid md:grid-cols-2 gap-4">
          {filtered.map((c) => {
            const prog = programs.find((p) => p.id === c.programId);
            const isSelected = c.id === activeCourseId;
            return (
              <div
                key={c.id}
                className={`p-5 rounded-xl bg-white dark:bg-slate-900 border transition-colors space-y-3 ${
                  isSelected
                    ? 'border-indigo-500'
                    : 'border-slate-200 dark:border-slate-800'
                }`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                      <span>{prog ? prog.title : 'Independent Course'}</span>
                      <span aria-hidden="true">·</span>
                      <span className="capitalize">{c.status}</span>
                      <span aria-hidden="true">·</span>
                      <span className="tabular-nums">{c.meetingCount} meetings</span>
                    </div>
                    <h2 className="text-base font-semibold text-slate-900 dark:text-white mt-1 truncate">
                      {c.title}
                    </h2>
                    <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
                      {c.subject} {c.durationLabel ? `· ${c.durationLabel}` : ''}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setPendingDeleteCourse(c)}
                    className="p-1.5 text-slate-400 hover:text-rose-600 rounded transition-colors shrink-0"
                    title="Delete Course"
                    aria-label={`Delete ${c.title}`}
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>

                {c.description && (
                  <p className="text-sm text-slate-600 dark:text-slate-300 line-clamp-2">
                    {c.description}
                  </p>
                )}

                {c.toolsAndLanguages && c.toolsAndLanguages.length > 0 && (
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Stack: {c.toolsAndLanguages.join(' · ')}
                  </p>
                )}

                <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-200 dark:border-slate-800">
                  <button
                    type="button"
                    onClick={() => {
                      onSelectCourse(c.id);
                      onNavigate('curriculum_builder');
                    }}
                    className="px-3 py-1.5 text-xs font-medium rounded-lg bg-indigo-600 text-white hover:bg-indigo-700 transition-colors"
                  >
                    Open Curriculum
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onSelectCourse(c.id);
                      onNavigate('course_preview');
                    }}
                    className="px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
                  >
                    Preview
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onSelectCourse(c.id);
                      onNavigate('project_context');
                    }}
                    className="px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
                  >
                    Project Memory
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      <ConfirmDialog
        open={Boolean(pendingDeleteCourse)}
        title="Delete Course?"
        description={
          pendingDeleteCourse
            ? `Are you sure you want to delete "${pendingDeleteCourse.title}" (${pendingDeleteCourse.meetingCount} meetings)? This action cannot be undone.`
            : ''
        }
        confirmLabel="Delete Course"
        onCancel={() => setPendingDeleteCourse(null)}
        onConfirm={async () => {
          if (!pendingDeleteCourse) return;
          await onDeleteCourse(pendingDeleteCourse.id);
          setPendingDeleteCourse(null);
        }}
      />
    </div>
  );
};

interface CreateProps {
  programs: Program[];
  onCreateCourseWithCurriculum: (
    courseInput: Omit<Course, 'id' | 'ownerId'>,
    generated?: {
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
          topicType: Topic['topicType'];
          isEssential: boolean;
        }>;
      }>;
    },
    refDocs?: Array<{ title: string; content: string }>
  ) => Promise<void>;
  onCancel: () => void;
}

export const CreateCourseView: React.FC<CreateProps> = ({
  programs,
  onCreateCourseWithCurriculum,
  onCancel,
}) => {
  const [title, setTitle] = useState('');
  const [programId, setProgramId] = useState('');
  const [description, setDescription] = useState('');
  const [subject, setSubject] = useState('');
  const [educationLevel, setEducationLevel] = useState('Undergraduate / Junior Developers');
  const [technicalBackground, setTechnicalBackground] = useState('');
  const [durationPreset, setDurationPreset] = useState('Multi-week course');
  const [meetingCount, setMeetingCount] = useState(6);
  const [moduleCount, setModuleCount] = useState(3);
  const [objectivesText, setObjectivesText] = useState('');
  const [toolsText, setToolsText] = useState('');
  const [teachingApproach, setTeachingApproach] = useState(
    'Conversational explanation paired with live practical demonstrations'
  );
  const [syllabusText, setSyllabusText] = useState('');
  const [referenceTitle, setReferenceTitle] = useState('');
  const [referenceContent, setReferenceContent] = useState('');
  const [additionalInstructions, setAdditionalInstructions] = useState('');
  const [autoGenerate, setAutoGenerate] = useState(true);
  const [uploadingTarget, setUploadingTarget] = useState<'syllabus' | 'reference' | null>(null);
  const [uploadNotice, setUploadNotice] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleFileUpload = async (
    e: React.ChangeEvent<HTMLInputElement>,
    target: 'syllabus' | 'reference'
  ) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setUploadingTarget(target);
    setError(null);
    setUploadNotice(null);

    try {
      const maxChars = target === 'syllabus' ? 12000 : 24000;
      const result = await aiApi.extractDocumentText(file, maxChars);
      if (target === 'syllabus') {
        if (result.text) setSyllabusText(result.text);
      } else {
        setReferenceTitle(file.name);
        if (result.text) setReferenceContent(result.text);
      }
      if (result.warning) {
        setUploadNotice(result.warning);
      } else if (file.name.toLowerCase().endsWith('.pdf')) {
        setUploadNotice(`Extracted text from ${file.name} (${result.totalPages} page${result.totalPages === 1 ? '' : 's'}).`);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to extract text from the selected file.');
    } finally {
      setUploadingTarget(null);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !subject.trim()) {
      setError('Please enter both a Course Name and a Subject or Technology.');
      return;
    }
    setSubmitting(true);
    setError(null);

    const learningObjectives = objectivesText
      .split('\n')
      .map((s) => s.trim())
      .filter(Boolean);
    const toolsAndLanguages = toolsText
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);

    try {
      let generated:
        | {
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
                topicType: Topic['topicType'];
                isEssential: boolean;
              }>;
            }>;
          }
        | undefined;

      if (autoGenerate) {
        const aiResult = await aiApi.generateCurriculum({
          title: title.trim(),
          description: description.trim(),
          subject: subject.trim(),
          educationLevel: educationLevel.trim(),
          technicalBackground: technicalBackground.trim(),
          durationLabel: durationPreset,
          meetingCount: Math.max(1, Number(meetingCount) || 1),
          moduleCount: Math.max(0, Number(moduleCount) || 0),
          learningObjectives,
          toolsAndLanguages,
          teachingApproach: teachingApproach.trim(),
          syllabusText: syllabusText.trim(),
          referenceSummary: referenceContent.slice(0, 3000),
          additionalInstructions: additionalInstructions.trim(),
        });
        generated = {
          modules: aiResult.modules,
          meetings: aiResult.meetings,
        };
      }

      const refDocs =
        referenceContent.trim().length > 0
          ? [{ title: referenceTitle.trim() || 'Course Reference', content: referenceContent.trim() }]
          : undefined;

      await onCreateCourseWithCurriculum(
        {
          programId,
          title: title.trim(),
          description: description.trim(),
          subject: subject.trim(),
          educationLevel: educationLevel.trim(),
          technicalBackground: technicalBackground.trim(),
          durationLabel: durationPreset,
          meetingCount: Math.max(1, Number(meetingCount) || 1),
          moduleCount: Math.max(0, Number(moduleCount) || 0),
          learningObjectives,
          toolsAndLanguages,
          teachingApproach: teachingApproach.trim(),
          additionalInstructions: additionalInstructions.trim(),
          syllabusText: syllabusText.trim(),
          modules: generated?.modules || [],
          status: 'active',
        },
        generated,
        refDocs
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create course.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      <div className="flex items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold">Create Course</h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
            Configure any subject, duration, custom meeting count, and syllabus—then generate an intelligent curriculum.
          </p>
        </div>
        <button
          type="button"
          onClick={onCancel}
          className="px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800"
        >
          Cancel
        </button>
      </div>

      {error && (
        <div className="p-4 rounded-xl border border-rose-200 dark:border-rose-900 bg-rose-50 dark:bg-rose-950/40 text-sm text-rose-700 dark:text-rose-300">
          {error}
        </div>
      )}

      <form
        onSubmit={handleSubmit}
        className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-6"
      >
        <div className="grid md:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
              Course Name *
            </label>
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. AI Agents, RAG & MCP Engineering"
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
              Subject or Technology *
            </label>
            <input
              type="text"
              required
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              placeholder="e.g. LLM Engineering, Python, Docker, Calculus..."
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
            />
          </div>
        </div>

        <div className="grid md:grid-cols-3 gap-4">
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
              Program (Optional)
            </label>
            <select
              value={programId}
              onChange={(e) => setProgramId(e.target.value)}
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
            >
              <option value="">Independent Course</option>
              {programs.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.title}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
              Course Duration Format
            </label>
            <select
              value={durationPreset}
              onChange={(e) => {
                setDurationPreset(e.target.value);
                if (e.target.value === 'Single meeting') setMeetingCount(1);
              }}
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
            >
              <option>Single meeting</option>
              <option>Multiple meetings</option>
              <option>Short training program</option>
              <option>Multi-week course</option>
              <option>Long-term bootcamp</option>
            </select>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                Meetings (1–200)
              </label>
              <input
                type="number"
                min={1}
                max={200}
                value={meetingCount}
                onChange={(e) => setMeetingCount(Number(e.target.value))}
                className="w-full px-3 py-2 text-sm font-mono tabular-nums rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                Modules (0–50)
              </label>
              <input
                type="number"
                min={0}
                max={50}
                value={moduleCount}
                onChange={(e) => setModuleCount(Number(e.target.value))}
                className="w-full px-3 py-2 text-sm font-mono tabular-nums rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            </div>
          </div>
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
            Course Description
          </label>
          <textarea
            rows={2}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Describe what students will master and build..."
            className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
          />
        </div>

        <div className="grid md:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
              Student Education Level
            </label>
            <input
              type="text"
              value={educationLevel}
              onChange={(e) => setEducationLevel(e.target.value)}
              placeholder="e.g. College Juniors, Working Engineers, Beginners"
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
              Student Technical Background
            </label>
            <input
              type="text"
              value={technicalBackground}
              onChange={(e) => setTechnicalBackground(e.target.value)}
              placeholder="e.g. Knows Python basics, new to APIs"
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
            />
          </div>
        </div>

        <div className="grid md:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
              Learning Objectives (one per line)
            </label>
            <textarea
              rows={3}
              value={objectivesText}
              onChange={(e) => setObjectivesText(e.target.value)}
              placeholder={"Build a vector-backed RAG pipeline\nImplement tool calling & MCP servers\nEvaluate LLM accuracy and token cost"}
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
            />
          </div>
          <div className="space-y-4">
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                Programming Languages or Tools (comma-separated)
              </label>
              <input
                type="text"
                value={toolsText}
                onChange={(e) => setToolsText(e.target.value)}
                placeholder="Python, TypeScript, FastAPI, Docker, PostgreSQL"
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                Preferred Teaching Approach
              </label>
              <input
                type="text"
                value={teachingApproach}
                onChange={(e) => setTeachingApproach(e.target.value)}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            </div>
          </div>
        </div>

        {uploadNotice && (
          <div className="p-3 rounded-lg border border-indigo-200 dark:border-indigo-900 bg-indigo-50/70 dark:bg-indigo-950/30 text-xs text-indigo-800 dark:text-indigo-300">
            {uploadNotice}
          </div>
        )}

        <div className="grid md:grid-cols-2 gap-4">
          <div>
            <div className="flex items-center justify-between mb-1">
              <label className="text-xs font-medium text-slate-600 dark:text-slate-300">
                Existing Syllabus / Curriculum (Paste or Upload .pdf/.txt)
              </label>
              <label className="inline-flex items-center gap-1 text-xs text-indigo-600 dark:text-indigo-400 cursor-pointer hover:underline">
                {uploadingTarget === 'syllabus' ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Upload className="w-3.5 h-3.5" />
                )}
                {uploadingTarget === 'syllabus' ? 'Reading...' : 'Upload PDF/TXT'}
                <input
                  type="file"
                  accept=".pdf,.txt,.md,.csv,.json,application/pdf,text/plain"
                  onChange={(e) => handleFileUpload(e, 'syllabus')}
                  disabled={uploadingTarget !== null}
                  className="hidden"
                />
              </label>
            </div>
            <textarea
              rows={3}
              value={syllabusText}
              onChange={(e) => setSyllabusText(e.target.value)}
              placeholder="Paste existing syllabus bullets or upload a PDF/TXT file..."
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
            />
          </div>

          <div>
            <div className="flex items-center justify-between mb-1">
              <label className="text-xs font-medium text-slate-600 dark:text-slate-300">
                Reference Document (Optional · PDF / TXT)
              </label>
              <label className="inline-flex items-center gap-1 text-xs text-indigo-600 dark:text-indigo-400 cursor-pointer hover:underline">
                {uploadingTarget === 'reference' ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Upload className="w-3.5 h-3.5" />
                )}
                {uploadingTarget === 'reference' ? 'Reading...' : 'Upload PDF/TXT'}
                <input
                  type="file"
                  accept=".pdf,.txt,.md,.csv,.json,application/pdf,text/plain"
                  onChange={(e) => handleFileUpload(e, 'reference')}
                  disabled={uploadingTarget !== null}
                  className="hidden"
                />
              </label>
            </div>
            <input
              type="text"
              value={referenceTitle}
              onChange={(e) => setReferenceTitle(e.target.value)}
              placeholder="Document title (e.g. Architecture Spec)"
              className="w-full px-3 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 mb-2"
            />
            <textarea
              rows={2}
              value={referenceContent}
              onChange={(e) => setReferenceContent(e.target.value)}
              placeholder="Paste notes or upload a .pdf/.txt reference document..."
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
            />
          </div>
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
            Additional Trainer Instructions
          </label>
          <input
            type="text"
            value={additionalInstructions}
            onChange={(e) => setAdditionalInstructions(e.target.value)}
            placeholder="e.g. Emphasize security pitfalls and real-world debugging checkpoints"
            className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
          />
        </div>

        <div className="flex flex-wrap items-center justify-between gap-4 pt-4 border-t border-slate-200 dark:border-slate-800">
          <label className="inline-flex items-center gap-2 text-sm text-slate-700 dark:text-slate-300 cursor-pointer">
            <input
              type="checkbox"
              checked={autoGenerate}
              onChange={(e) => setAutoGenerate(e.target.checked)}
              className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
            />
            <span>Generate complete AI curriculum & meeting-wise allocation immediately</span>
          </label>

          <button
            type="submit"
            disabled={submitting}
            className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold rounded-lg bg-indigo-600 text-white hover:bg-indigo-700 disabled:opacity-60 transition-colors"
          >
            {submitting ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                Generating Curriculum...
              </>
            ) : (
              <>
                <Sparkles className="w-4 h-4" />
                {autoGenerate ? 'Create & Generate Curriculum' : 'Create Empty Course'}
              </>
            )}
          </button>
        </div>
      </form>
    </div>
  );
};
