import React, { useState } from 'react';
import { BookOpen, Code2, Cpu, Layers, Mic, ShieldCheck } from 'lucide-react';
import { signInWithGoogle } from '../lib/firebase';

export const AuthGate: React.FC = () => {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSignIn = async () => {
    setLoading(true);
    setError(null);
    try {
      await signInWithGoogle();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to sign in with Google.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex flex-col">
      <header className="flex items-center justify-between gap-8 px-6 lg:px-12 py-4 border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
        <span className="text-lg font-bold tracking-tight font-display whitespace-nowrap shrink-0">
          TeachMate AI
        </span>
        <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600 dark:text-slate-300">
          <a href="#lifecycle" className="hover:text-slate-900 dark:hover:text-white whitespace-nowrap shrink-0">
            Lifecycle
          </a>
          <a href="#lab-coach" className="hover:text-slate-900 dark:hover:text-white whitespace-nowrap shrink-0">
            Lab Coach
          </a>
          <a href="#workspace" className="hover:text-slate-900 dark:hover:text-white whitespace-nowrap shrink-0">
            Live Workspace
          </a>
        </nav>
        <button
          type="button"
          onClick={handleSignIn}
          disabled={loading}
          className="px-4 py-2 text-sm font-medium rounded-lg bg-indigo-600 text-white hover:bg-indigo-700 disabled:opacity-60 transition-colors whitespace-nowrap shrink-0"
        >
          {loading ? 'Signing in...' : 'Sign in with Google'}
        </button>
      </header>

      <main className="flex-1 max-w-6xl w-full mx-auto px-6 py-16 space-y-20">
        <section className="grid lg:grid-cols-12 gap-12 items-center">
          <div className="lg:col-span-7 space-y-6">
            <p className="text-sm font-medium text-indigo-600 dark:text-indigo-400">
              Private Extended-Monitor Teaching Copilot
            </p>
            <h1 className="text-4xl lg:text-5xl font-bold tracking-tight leading-tight text-slate-900 dark:text-white">
              Teach confidently. Explain clearly. Build together.
            </h1>
            <p className="text-base lg:text-lg text-slate-600 dark:text-slate-300 leading-relaxed max-w-2xl">
              Your private AI co-trainer for the extended monitor while you run Zoom, Meet, or Teams on your laptop. Plan multi-topic meetings, follow natural speaking notes, guide live practical labs step by step, and troubleshoot errors in real time.
            </p>
            {error && (
              <div className="p-3 rounded-lg border border-rose-200 dark:border-rose-900 bg-rose-50 dark:bg-rose-950/40 text-sm text-rose-700 dark:text-rose-300">
                {error}
              </div>
            )}
            <div className="flex flex-wrap items-center gap-4">
              <button
                type="button"
                onClick={handleSignIn}
                disabled={loading}
                className="px-6 py-3 text-sm font-semibold rounded-lg bg-indigo-600 text-white hover:bg-indigo-700 disabled:opacity-60 transition-colors"
              >
                {loading ? 'Connecting Workspace...' : 'Enter Trainer Workspace'}
              </button>
              <span className="text-xs text-slate-500 dark:text-slate-400">
                Persistent cloud saves · Private trainer notes · Zero laptop control
              </span>
            </div>
          </div>

          <div className="lg:col-span-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-3">
              <span className="text-sm font-semibold">Live Teaching Snapshot</span>
              <span className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
                75 / 25 Split
              </span>
            </div>
            <div className="space-y-3 text-sm">
              <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
                <p className="font-medium text-slate-900 dark:text-slate-100">
                  Conversational Speaking Notes
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                  Natural analogies and pacing cues instead of stiff textbook definitions.
                </p>
              </div>
              <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
                <p className="font-medium text-slate-900 dark:text-slate-100">
                  Practical Lab Coach
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                  One primary step at a time with commands, expected output, verification, and error recovery.
                </p>
              </div>
              <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
                <p className="font-medium text-slate-900 dark:text-slate-100">
                  Course & Project Context Memory
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                  Resume paused meetings and multi-session software projects seamlessly.
                </p>
              </div>
            </div>
          </div>
        </section>

        <section id="lifecycle" className="grid md:grid-cols-3 gap-6">
          <div className="p-6 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl space-y-2">
            <BookOpen className="w-5 h-5 text-indigo-600 dark:text-indigo-400" />
            <h2 className="text-base font-semibold">Any Subject, Any Duration</h2>
            <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
              Flexible Program → Course → Modules → Meetings → Topics hierarchy with custom meeting counts and multi-topic pacing.
            </p>
          </div>
          <div id="lab-coach" className="p-6 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl space-y-2">
            <Code2 className="w-5 h-5 text-indigo-600 dark:text-indigo-400" />
            <h2 className="text-base font-semibold">Step-by-Step Lab Guidance</h2>
            <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
              Commands, code, verification checkpoints, alternative approaches, and screenshot-aware troubleshooting.
            </p>
          </div>
          <div id="workspace" className="p-6 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl space-y-2">
            <Mic className="w-5 h-5 text-indigo-600 dark:text-indigo-400" />
            <h2 className="text-base font-semibold">Live Copilot & Audio Support</h2>
            <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
              Explicit mic controls for Gemini Live transcription, student question detection, coding help, and floating HUD.
            </p>
          </div>
        </section>

        <section className="flex flex-wrap items-center justify-between gap-6 border-t border-slate-200 dark:border-slate-800 pt-8 text-xs text-slate-500 dark:text-slate-400">
          <div className="flex items-center gap-6">
            <span className="inline-flex items-center gap-1.5">
              <Layers className="w-4 h-4" /> Prepared & Live Modes Separated
            </span>
            <span className="inline-flex items-center gap-1.5">
              <Cpu className="w-4 h-4" /> Server-Side Gemini AI
            </span>
            <span className="inline-flex items-center gap-1.5">
              <ShieldCheck className="w-4 h-4" /> Private Trainer Workspace
            </span>
          </div>
          <span>TeachMate AI</span>
        </section>
      </main>
    </div>
  );
};
