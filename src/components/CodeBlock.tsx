import React, { useMemo, useState } from 'react';
import { Check, Copy, Sparkles } from 'lucide-react';
import { formatCodeSnippet } from '../lib/codeFormat';

interface Props {
  code: string;
  language?: string;
  title?: string;
  onExplainInCopilot?: (code: string, language?: string) => void;
}

export const CodeBlock: React.FC<Props> = ({ code, language, title, onExplainInCopilot }) => {
  const [copied, setCopied] = useState(false);

  const formattedCode = useMemo(
    () => formatCodeSnippet(code, language),
    [code, language]
  );

  const lines = useMemo(() => formattedCode.split('\n'), [formattedCode]);
  const isMultiline = lines.length > 1;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(formattedCode);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // ignore clipboard errors
    }
  };

  return (
    <div className="border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden bg-slate-950 text-slate-100">
      <div className="flex items-center justify-between gap-4 px-4 py-2 bg-slate-900 border-b border-slate-800 text-xs">
        <div className="flex items-center gap-2 text-slate-300 font-mono truncate">
          <span>{title || language || 'code'}</span>
          {title && language && (
            <span className="text-[10px] uppercase tracking-wide text-slate-400">
              · {language}
            </span>
          )}
        </div>
        <div className="flex items-center gap-2 shrink-0">
          {onExplainInCopilot && (
            <button
              type="button"
              onClick={() => onExplainInCopilot(formattedCode, language)}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium text-indigo-300 hover:bg-slate-800 transition-colors whitespace-nowrap"
            >
              <Sparkles className="w-3.5 h-3.5" />
              Explain
            </button>
          )}
          <button
            type="button"
            onClick={handleCopy}
            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium text-slate-300 hover:bg-slate-800 transition-colors whitespace-nowrap"
          >
            {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
            {copied ? 'Copied' : 'Copy'}
          </button>
        </div>
      </div>
      <div className="p-4 overflow-x-auto text-xs sm:text-sm font-mono leading-relaxed text-slate-100">
        {isMultiline ? (
          <div className="min-w-max">
            {lines.map((line, idx) => (
              <div key={idx} className="flex items-start">
                <span
                  aria-hidden="true"
                  className="select-none w-8 pr-4 text-right text-slate-600 tabular-nums shrink-0"
                >
                  {idx + 1}
                </span>
                <span className="whitespace-pre text-slate-100">
                  {line.length > 0 ? line : ' '}
                </span>
              </div>
            ))}
          </div>
        ) : (
          <pre className="m-0 whitespace-pre">
            <code>{formattedCode}</code>
          </pre>
        )}
      </div>
    </div>
  );
};
