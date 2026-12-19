import React, { useRef, useState } from 'react';
import { GripHorizontal, Maximize2, Minimize2, Mic, MicOff, Send, Sparkles, X } from 'lucide-react';

interface Props {
  meetingTitle: string;
  topicTitle: string;
  elapsedSeconds: number;
  listeningStatus: 'idle' | 'listening' | 'paused';
  currentPracticalStepTitle?: string;
  latestStudentQuestion?: string;
  onQuickAsk: (question: string) => void;
  onClose: () => void;
}

function formatTimer(seconds: number) {
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export const FloatingHud: React.FC<Props> = ({
  meetingTitle,
  topicTitle,
  elapsedSeconds,
  listeningStatus,
  currentPracticalStepTitle,
  latestStudentQuestion,
  onQuickAsk,
  onClose,
}) => {
  const [minimized, setMinimized] = useState(false);
  const [quickPrompt, setQuickPrompt] = useState('');
  const [pos, setPos] = useState({ x: 24, y: 84 });
  const dragRef = useRef<{ startX: number; startY: number; origX: number; origY: number } | null>(
    null
  );

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    dragRef.current = {
      startX: e.clientX,
      startY: e.clientY,
      origX: pos.x,
      origY: pos.y,
    };
    (e.currentTarget as HTMLDivElement).setPointerCapture(e.pointerId);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragRef.current) return;
    const dx = e.clientX - dragRef.current.startX;
    const dy = e.clientY - dragRef.current.startY;
    setPos({
      x: Math.max(12, Math.min(window.innerWidth - 320, dragRef.current.origX + dx)),
      y: Math.max(12, Math.min(window.innerHeight - 160, dragRef.current.origY + dy)),
    });
  };

  const handlePointerUp = () => {
    dragRef.current = null;
  };

  const submitQuickAsk = (e: React.FormEvent) => {
    e.preventDefault();
    if (!quickPrompt.trim()) return;
    onQuickAsk(quickPrompt.trim());
    setQuickPrompt('');
  };

  return (
    <div
      style={{ left: `${pos.x}px`, top: `${pos.y}px` }}
      className="fixed z-50 w-80 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-xl shadow-lg overflow-hidden"
    >
      <div
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        className="flex items-center justify-between gap-2 px-3 py-2 bg-slate-100 dark:bg-slate-800 border-b border-slate-200 dark:border-slate-700 cursor-grab active:cursor-grabbing select-none"
      >
        <div className="flex items-center gap-2 min-w-0">
          <GripHorizontal className="w-4 h-4 text-slate-400 shrink-0" />
          <span className="text-xs font-semibold text-slate-800 dark:text-slate-100 truncate">
            TeachMate HUD
          </span>
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          <span className="text-xs font-mono tabular-nums text-slate-700 dark:text-slate-200">
            {formatTimer(elapsedSeconds)}
          </span>
          <button
            type="button"
            onClick={() => setMinimized(!minimized)}
            className="p-1 text-slate-500 hover:text-slate-900 dark:hover:text-white rounded"
            title={minimized ? 'Expand HUD' : 'Minimize HUD'}
          >
            {minimized ? <Maximize2 className="w-3.5 h-3.5" /> : <Minimize2 className="w-3.5 h-3.5" />}
          </button>
          <button
            type="button"
            onClick={onClose}
            className="p-1 text-slate-500 hover:text-slate-900 dark:hover:text-white rounded"
            title="Hide HUD"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {!minimized && (
        <div className="p-3 space-y-2.5 text-xs">
          <div>
            <p className="text-slate-500 dark:text-slate-400 truncate">{meetingTitle}</p>
            <p className="font-semibold text-slate-900 dark:text-slate-100 truncate">
              {topicTitle || 'No topic selected'}
            </p>
          </div>

          <div className="flex items-center justify-between gap-2 py-1.5 px-2.5 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
            <span className="text-slate-600 dark:text-slate-300 flex items-center gap-1.5">
              {listeningStatus === 'listening' ? (
                <Mic className="w-3.5 h-3.5 text-emerald-500" />
              ) : (
                <MicOff className="w-3.5 h-3.5 text-slate-400" />
              )}
              Audio: {listeningStatus === 'listening' ? 'Listening' : listeningStatus === 'paused' ? 'Paused' : 'Off'}
            </span>
            {currentPracticalStepTitle && (
              <span className="text-indigo-600 dark:text-indigo-400 font-medium truncate max-w-[130px]">
                {currentPracticalStepTitle}
              </span>
            )}
          </div>

          {latestStudentQuestion && (
            <div className="p-2 rounded-lg bg-amber-50/70 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900/50">
              <p className="font-medium text-amber-800 dark:text-amber-300">Latest Question</p>
              <p className="text-slate-700 dark:text-slate-300 line-clamp-2 mt-0.5">
                {latestStudentQuestion}
              </p>
            </div>
          )}

          <form onSubmit={submitQuickAsk} className="flex items-center gap-1.5">
            <div className="relative flex-1">
              <Sparkles className="w-3.5 h-3.5 text-indigo-500 absolute left-2.5 top-2" />
              <input
                type="text"
                value={quickPrompt}
                onChange={(e) => setQuickPrompt(e.target.value)}
                placeholder="Quick Ask AI..."
                className="w-full pl-8 pr-2 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>
            <button
              type="submit"
              className="p-1.5 rounded-lg bg-indigo-600 text-white hover:bg-indigo-700 transition-colors"
              title="Send to Copilot"
            >
              <Send className="w-3.5 h-3.5" />
            </button>
          </form>
        </div>
      )}
    </div>
  );
};
