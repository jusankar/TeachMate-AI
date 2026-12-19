import React, { useEffect, useState } from 'react';
import { FileText, FolderGit2, Loader2, Plus, Save, Trash2, Upload } from 'lucide-react';
import { CodeBlock } from './CodeBlock';
import { ConfirmDialog } from './ConfirmDialog';
import { aiApi } from '../lib/apiClient';
import type { Course, ProjectContext, ProjectSnippet, ReferenceDoc } from '../types/teachmate';

interface Props {
  course: Course | null;
  projectContext: ProjectContext | null;
  referenceDocs: ReferenceDoc[];
  onSaveProjectContext: (
    ctx: Omit<ProjectContext, 'id' | 'ownerId' | 'courseId'>
  ) => Promise<void>;
  onAddReferenceDoc: (
    docData: Omit<ReferenceDoc, 'id' | 'ownerId' | 'courseId'>
  ) => Promise<void>;
  onDeleteReferenceDoc: (docId: string) => Promise<void>;
}

export const ProjectContextView: React.FC<Props> = ({
  course,
  projectContext,
  referenceDocs,
  onSaveProjectContext,
  onAddReferenceDoc,
  onDeleteReferenceDoc,
}) => {
  const [projectName, setProjectName] = useState(projectContext?.projectName || '');
  const [objectives, setObjectives] = useState(projectContext?.objectives || '');
  const [archText, setArchText] = useState(
    (projectContext?.architectureDecisions || []).join('\n')
  );
  const [techText, setTechText] = useState(
    (projectContext?.technologyChoices || []).join(', ')
  );
  const [completedText, setCompletedText] = useState(
    (projectContext?.completedFeatures || []).join('\n')
  );
  const [pendingText, setPendingText] = useState(
    (projectContext?.pendingFeatures || []).join('\n')
  );
  const [issuesText, setIssuesText] = useState((projectContext?.knownIssues || []).join('\n'));
  const [testingStatus, setTestingStatus] = useState(projectContext?.testingStatus || '');
  const [deploymentStatus, setDeploymentStatus] = useState(
    projectContext?.deploymentStatus || ''
  );
  const [snippets, setSnippets] = useState<ProjectSnippet[]>(
    projectContext?.importantSnippets || []
  );

  const [newSnippetTitle, setNewSnippetTitle] = useState('');
  const [newSnippetLang, setNewSnippetLang] = useState('python');
  const [newSnippetCode, setNewSnippetCode] = useState('');

  const [refTitle, setRefTitle] = useState('');
  const [refType, setRefType] = useState<ReferenceDoc['docType']>('documentation');
  const [refContent, setRefContent] = useState('');
  const [uploadingRef, setUploadingRef] = useState(false);
  const [refNotice, setRefNotice] = useState<{ type: 'info' | 'error'; text: string } | null>(null);
  const [saving, setSaving] = useState(false);
  const [pendingDelete, setPendingDelete] = useState<
    | { kind: 'doc'; doc: ReferenceDoc }
    | { kind: 'snippet'; index: number; title: string }
    | null
  >(null);
  const [savedBanner, setSavedBanner] = useState('');

  useEffect(() => {
    setProjectName(projectContext?.projectName || (course ? `${course.title} Project` : ''));
    setObjectives(projectContext?.objectives || '');
    setArchText((projectContext?.architectureDecisions || []).join('\n'));
    setTechText((projectContext?.technologyChoices || []).join(', '));
    setCompletedText((projectContext?.completedFeatures || []).join('\n'));
    setPendingText((projectContext?.pendingFeatures || []).join('\n'));
    setIssuesText((projectContext?.knownIssues || []).join('\n'));
    setTestingStatus(projectContext?.testingStatus || '');
    setDeploymentStatus(projectContext?.deploymentStatus || '');
    setSnippets(projectContext?.importantSnippets || []);
  }, [projectContext?.id, course?.id]);

  if (!course) {
    return (
      <div className="max-w-3xl mx-auto p-10 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-center text-sm text-slate-500">
        Select a course to manage its cross-meeting Project Context Memory and Reference Documents.
      </div>
    );
  }

  const splitLines = (s: string) =>
    s
      .split('\n')
      .map((l) => l.trim())
      .filter(Boolean);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await onSaveProjectContext({
        projectName: projectName.trim() || `${course.title} Project`,
        objectives: objectives.trim(),
        architectureDecisions: splitLines(archText),
        technologyChoices: techText
          .split(',')
          .map((t) => t.trim())
          .filter(Boolean),
        completedFeatures: splitLines(completedText),
        pendingFeatures: splitLines(pendingText),
        knownIssues: splitLines(issuesText),
        importantSnippets: snippets,
        testingStatus: testingStatus.trim(),
        deploymentStatus: deploymentStatus.trim(),
      });
      setSavedBanner('Project context memory saved.');
      setTimeout(() => setSavedBanner(''), 2500);
    } finally {
      setSaving(false);
    }
  };

  const handleAddSnippet = () => {
    if (!newSnippetTitle.trim() || !newSnippetCode.trim()) return;
    setSnippets((prev) => [
      ...prev,
      { title: newSnippetTitle.trim(), language: newSnippetLang, code: newSnippetCode },
    ]);
    setNewSnippetTitle('');
    setNewSnippetCode('');
  };

  const handleUploadRef = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setUploadingRef(true);
    setRefNotice(null);
    try {
      const result = await aiApi.extractDocumentText(file, 24000);
      setRefTitle(file.name);
      if (result.text) {
        setRefContent(result.text);
      }
      if (result.warning) {
        setRefNotice({ type: 'info', text: result.warning });
      } else if (file.name.toLowerCase().endsWith('.pdf')) {
        setRefNotice({
          type: 'info',
          text: `Extracted text from ${file.name} (${result.totalPages} page${result.totalPages === 1 ? '' : 's'}).`,
        });
      }
    } catch (err) {
      setRefNotice({
        type: 'error',
        text: err instanceof Error ? err.message : 'Unable to extract text from file.',
      });
    } finally {
      setUploadingRef(false);
    }
  };

  const handleSaveRef = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!refTitle.trim() || !refContent.trim()) return;
    await onAddReferenceDoc({
      title: refTitle.trim(),
      docType: refType,
      content: refContent.trim(),
    });
    setRefTitle('');
    setRefContent('');
    setRefNotice(null);
  };

  return (
    <div className="max-w-6xl mx-auto space-y-8">
      <div>
        <h1 className="text-2xl font-bold flex items-center gap-2">
          <FolderGit2 className="w-5 h-5 text-indigo-600 dark:text-indigo-400" />
          Project Context Memory & Reference Docs
        </h1>
        <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
          Preserve architecture decisions, completed vs pending features, snippets, and reference documents across multi-session builds.
        </p>
      </div>

      <form
        onSubmit={handleSave}
        className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-5"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-base font-semibold">Project State ({course.title})</h2>
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg bg-indigo-600 text-white hover:bg-indigo-700 disabled:opacity-60"
          >
            <Save className="w-4 h-4" />
            {saving ? 'Saving...' : 'Save Project Context'}
          </button>
        </div>

        {savedBanner && (
          <p className="text-xs font-medium text-emerald-600 dark:text-emerald-400">
            {savedBanner}
          </p>
        )}

        <div className="grid md:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
              Project Name
            </label>
            <input
              type="text"
              value={projectName}
              onChange={(e) => setProjectName(e.target.value)}
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
              Technology Choices (comma-separated)
            </label>
            <input
              type="text"
              value={techText}
              onChange={(e) => setTechText(e.target.value)}
              placeholder="React, FastAPI, PostgreSQL, Docker"
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
            />
          </div>
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
            Project Objectives
          </label>
          <textarea
            rows={2}
            value={objectives}
            onChange={(e) => setObjectives(e.target.value)}
            className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
          />
        </div>

        <div className="grid md:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
              Completed Features (one per line)
            </label>
            <textarea
              rows={3}
              value={completedText}
              onChange={(e) => setCompletedText(e.target.value)}
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
              Pending Features (one per line)
            </label>
            <textarea
              rows={3}
              value={pendingText}
              onChange={(e) => setPendingText(e.target.value)}
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
            />
          </div>
        </div>

        <div className="grid md:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
              Architecture Decisions (one per line)
            </label>
            <textarea
              rows={3}
              value={archText}
              onChange={(e) => setArchText(e.target.value)}
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
              Known Issues (one per line)
            </label>
            <textarea
              rows={3}
              value={issuesText}
              onChange={(e) => setIssuesText(e.target.value)}
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
            />
          </div>
        </div>

        <div className="grid md:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
              Testing Status
            </label>
            <input
              type="text"
              value={testingStatus}
              onChange={(e) => setTestingStatus(e.target.value)}
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
              Deployment Status
            </label>
            <input
              type="text"
              value={deploymentStatus}
              onChange={(e) => setDeploymentStatus(e.target.value)}
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
            />
          </div>
        </div>

        {/* Important Snippets */}
        <div className="pt-4 border-t border-slate-200 dark:border-slate-800 space-y-3">
          <h3 className="text-sm font-semibold">Saved Project Code Snippets</h3>
          {snippets.map((sn, i) => (
            <div key={i} className="space-y-1">
              <div className="flex items-center justify-between text-xs">
                <span className="font-medium">{sn.title}</span>
                <button
                  type="button"
                  onClick={() => setPendingDelete({ kind: 'snippet', index: i, title: sn.title })}
                  className="text-rose-500 hover:underline"
                >
                  Remove
                </button>
              </div>
              <CodeBlock code={sn.code} language={sn.language} title={sn.title} />
            </div>
          ))}
          <div className="grid md:grid-cols-3 gap-2">
            <input
              type="text"
              value={newSnippetTitle}
              onChange={(e) => setNewSnippetTitle(e.target.value)}
              placeholder="Snippet title (e.g. DB Session Dependency)"
              className="md:col-span-2 px-3 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
            />
            <input
              type="text"
              value={newSnippetLang}
              onChange={(e) => setNewSnippetLang(e.target.value)}
              placeholder="Language"
              className="px-3 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
            />
          </div>
          <textarea
            rows={2}
            value={newSnippetCode}
            onChange={(e) => setNewSnippetCode(e.target.value)}
            placeholder="Paste important project code snippet..."
            className="w-full px-3 py-2 text-xs font-mono rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
          />
          <button
            type="button"
            onClick={handleAddSnippet}
            className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800"
          >
            <Plus className="w-3.5 h-3.5" />
            Add Snippet to Project Memory (click Save Project Context above to persist)
          </button>
        </div>
      </form>

      {/* Reference Documents */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-5">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-base font-semibold flex items-center gap-2">
              <FileText className="w-4 h-4 text-indigo-500" />
              Protected Reference Documents
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Used by AI Copilot and content generation as grounded course reference material.
            </p>
          </div>
          <label className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800">
            {uploadingRef ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Upload className="w-3.5 h-3.5" />
            )}
            {uploadingRef ? 'Extracting PDF/Text...' : 'Upload PDF / Text'}
            <input
              type="file"
              accept=".pdf,.txt,.md,.json,.csv,application/pdf,text/plain"
              onChange={handleUploadRef}
              disabled={uploadingRef}
              className="hidden"
            />
          </label>
        </div>

        {refNotice && (
          <div
            className={`p-3 rounded-lg text-xs border ${
              refNotice.type === 'error'
                ? 'border-rose-200 dark:border-rose-900 bg-rose-50 dark:bg-rose-950/30 text-rose-700 dark:text-rose-300'
                : 'border-indigo-200 dark:border-indigo-900 bg-indigo-50/70 dark:bg-indigo-950/30 text-indigo-800 dark:text-indigo-300'
            }`}
          >
            {refNotice.text}
          </div>
        )}

        <form onSubmit={handleSaveRef} className="space-y-3">
          <div className="grid md:grid-cols-3 gap-3">
            <input
              type="text"
              required
              value={refTitle}
              onChange={(e) => setRefTitle(e.target.value)}
              placeholder="Document title"
              className="md:col-span-2 px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
            />
            <select
              value={refType}
              onChange={(e) => setRefType(e.target.value as ReferenceDoc['docType'])}
              className="px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
            >
              <option value="documentation">Documentation</option>
              <option value="syllabus">Syllabus</option>
              <option value="architecture">Architecture</option>
              <option value="cheatsheet">Cheatsheet</option>
              <option value="other">Other</option>
            </select>
          </div>
          <textarea
            rows={3}
            required
            value={refContent}
            onChange={(e) => setRefContent(e.target.value)}
            placeholder="Paste documentation, API guide, or specification..."
            className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
          />
          <button
            type="submit"
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg bg-indigo-600 text-white hover:bg-indigo-700"
          >
            <Plus className="w-4 h-4" />
            Save Reference Document
          </button>
        </form>

        {referenceDocs.length > 0 && (
          <div className="divide-y divide-slate-200 dark:divide-slate-800 pt-2">
            {referenceDocs.map((docItem) => (
              <div key={docItem.id} className="py-3 flex items-start justify-between gap-4">
                <div className="min-w-0">
                  <p className="text-sm font-medium text-slate-900 dark:text-white">
                    {docItem.title}{' '}
                    <span className="text-xs text-slate-400 font-normal">
                      · {docItem.docType}
                    </span>
                  </p>
                  <p className="text-xs text-slate-600 dark:text-slate-400 line-clamp-2 mt-0.5">
                    {docItem.content}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setPendingDelete({ kind: 'doc', doc: docItem })}
                  className="p-1.5 text-slate-400 hover:text-rose-600 shrink-0"
                  title="Delete Document"
                  aria-label={`Delete ${docItem.title}`}
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      <ConfirmDialog
        open={Boolean(pendingDelete)}
        title={pendingDelete?.kind === 'doc' ? 'Delete Reference Document?' : 'Remove Code Snippet?'}
        description={
          pendingDelete?.kind === 'doc'
            ? `Are you sure you want to delete "${pendingDelete.doc.title}"? It will no longer be referenced by AI generation or Live Copilot.`
            : pendingDelete?.kind === 'snippet'
              ? `Are you sure you want to remove "${pendingDelete.title}" from saved project snippets?`
              : ''
        }
        confirmLabel={pendingDelete?.kind === 'doc' ? 'Delete Document' : 'Remove Snippet'}
        onCancel={() => setPendingDelete(null)}
        onConfirm={async () => {
          if (!pendingDelete) return;
          if (pendingDelete.kind === 'doc') {
            await onDeleteReferenceDoc(pendingDelete.doc.id);
          } else {
            setSnippets((prev) => prev.filter((_, idx) => idx !== pendingDelete.index));
          }
          setPendingDelete(null);
        }}
      />
    </div>
  );
};
