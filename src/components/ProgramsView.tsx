import React, { useState } from 'react';
import { FolderKanban, Plus, Trash2 } from 'lucide-react';
import { ConfirmDialog } from './ConfirmDialog';
import type { Course, Program } from '../types/teachmate';

interface Props {
  programs: Program[];
  courses: Course[];
  onSaveProgram: (p: Omit<Program, 'ownerId'>) => Promise<void>;
  onDeleteProgram: (id: string) => Promise<void>;
  onSelectCourse: (courseId: string) => void;
}

export const ProgramsView: React.FC<Props> = ({
  programs,
  courses,
  onSaveProgram,
  onDeleteProgram,
  onSelectCourse,
}) => {
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [targetAudience, setTargetAudience] = useState('');
  const [saving, setSaving] = useState(false);
  const [pendingDelete, setPendingDelete] = useState<{ program: Program; linkedCount: number } | null>(null);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    setSaving(true);
    try {
      await onSaveProgram({
        id: '',
        title: title.trim(),
        description: description.trim(),
        targetAudience: targetAudience.trim(),
      });
      setTitle('');
      setDescription('');
      setTargetAudience('');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="max-w-5xl mx-auto space-y-8">
      <div>
        <h1 className="text-2xl font-bold">Program Management</h1>
        <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
          Optional top-level container to group related courses (Program → Course → Modules → Meetings → Topics).
        </p>
      </div>

      <form
        onSubmit={handleCreate}
        className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4"
      >
        <h2 className="text-base font-semibold">Create Program</h2>
        <div className="grid md:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
              Program Name
            </label>
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Full Stack AI Engineering Track"
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
              Target Audience
            </label>
            <input
              type="text"
              value={targetAudience}
              onChange={(e) => setTargetAudience(e.target.value)}
              placeholder="e.g. University seniors, backend engineers"
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
            />
          </div>
        </div>
        <div>
          <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
            Program Description
          </label>
          <textarea
            rows={2}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Overall curriculum goals and outcomes..."
            className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
          />
        </div>
        <button
          type="submit"
          disabled={saving}
          className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-lg bg-indigo-600 text-white hover:bg-indigo-700 disabled:opacity-60 transition-colors"
        >
          <Plus className="w-4 h-4" />
          {saving ? 'Saving...' : 'Add Program'}
        </button>
      </form>

      {programs.length === 0 ? (
        <div className="p-8 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-center text-sm text-slate-500 dark:text-slate-400">
          No programs created yet. Courses can be created independently or linked to a program.
        </div>
      ) : (
        <div className="grid md:grid-cols-2 gap-4">
          {programs.map((prog) => {
            const linked = courses.filter((c) => c.programId === prog.id);
            return (
              <div
                key={prog.id}
                className="p-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-3"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-2.5">
                    <FolderKanban className="w-5 h-5 text-indigo-600 dark:text-indigo-400 shrink-0" />
                    <div>
                      <h3 className="text-base font-semibold">{prog.title}</h3>
                      {prog.targetAudience && (
                        <p className="text-xs text-slate-500 dark:text-slate-400">
                          {prog.targetAudience}
                        </p>
                      )}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setPendingDelete({ program: prog, linkedCount: linked.length })}
                    className="p-1.5 text-slate-400 hover:text-rose-600 rounded transition-colors"
                    title="Delete Program"
                    aria-label={`Delete ${prog.title}`}
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
                {prog.description && (
                  <p className="text-sm text-slate-600 dark:text-slate-300">{prog.description}</p>
                )}
                <div className="pt-2 border-t border-slate-200 dark:border-slate-800 space-y-1.5">
                  <p className="text-xs font-medium text-slate-500 dark:text-slate-400 tabular-nums">
                    Linked Courses ({linked.length})
                  </p>
                  {linked.map((c) => (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => onSelectCourse(c.id)}
                      className="block w-full text-left text-xs font-medium text-indigo-600 dark:text-indigo-400 hover:underline"
                    >
                      {c.title}
                    </button>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      )}

      <ConfirmDialog
        open={Boolean(pendingDelete)}
        title="Delete Program?"
        description={
          pendingDelete
            ? `Are you sure you want to delete "${pendingDelete.program.title}"?${
                pendingDelete.linkedCount > 0
                  ? ` Its ${pendingDelete.linkedCount} linked course(s) will remain in your Course Library.`
                  : ''
              } This action cannot be undone.`
            : ''
        }
        confirmLabel="Delete Program"
        onCancel={() => setPendingDelete(null)}
        onConfirm={async () => {
          if (!pendingDelete) return;
          await onDeleteProgram(pendingDelete.program.id);
          setPendingDelete(null);
        }}
      />
    </div>
  );
};
