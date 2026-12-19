const FOUR_SPACE_LANGUAGES = new Set([
  'python',
  'java',
  'csharp',
  'cpp',
  'c',
  'go',
  'rust',
  'php',
  'kotlin',
  'swift',
  'sql',
]);

const BRACE_LANGUAGES = new Set([
  'javascript',
  'typescript',
  'jsx',
  'tsx',
  'java',
  'csharp',
  'cpp',
  'c',
  'go',
  'rust',
  'css',
  'scss',
  'less',
  'php',
  'kotlin',
  'swift',
  'dart',
]);

const VOID_HTML_TAGS = new Set([
  'area',
  'base',
  'br',
  'col',
  'embed',
  'hr',
  'img',
  'input',
  'link',
  'meta',
  'param',
  'source',
  'track',
  'wbr',
]);

export function normalizeCodeLanguage(language?: string): string {
  const raw = (language || '').trim().toLowerCase();
  if (!raw) return '';

  if (/\b(python|py|fastapi|django|flask|pydantic)\b/.test(raw)) return 'python';
  if (/\b(tsx)\b/.test(raw)) return 'tsx';
  if (/\b(jsx)\b/.test(raw)) return 'jsx';
  if (/\b(typescript|ts)\b/.test(raw)) return 'typescript';
  if (/\b(javascript|js|node|nodejs|express)\b/.test(raw)) return 'javascript';
  if (/\b(c#|csharp|\.net)\b/.test(raw) || raw === 'cs') return 'csharp';
  if (/\b(c\+\+|cpp)\b/.test(raw)) return 'cpp';
  if (raw === 'c') return 'c';
  if (/\b(java)\b/.test(raw) && !raw.includes('javascript')) return 'java';
  if (/\b(golang|go)\b/.test(raw)) return 'go';
  if (/\b(rust|rs)\b/.test(raw)) return 'rust';
  if (/\b(sql|postgres|postgresql|mysql|sqlite|tsql)\b/.test(raw)) return 'sql';
  if (/\b(bash|zsh|sh|shell|terminal|cli|powershell|cmd)\b/.test(raw)) return 'shell';
  if (/\b(html|xml|svg)\b/.test(raw)) return 'html';
  if (/\b(json)\b/.test(raw)) return 'json';
  if (/\b(css|scss|less)\b/.test(raw)) return raw.includes('scss') ? 'scss' : raw.includes('less') ? 'less' : 'css';
  if (/\b(php)\b/.test(raw)) return 'php';
  if (/\b(kotlin|kt)\b/.test(raw)) return 'kotlin';
  if (/\b(swift)\b/.test(raw)) return 'swift';
  if (/\b(dart|flutter)\b/.test(raw)) return 'dart';
  if (/\b(yaml|yml)\b/.test(raw)) return 'yaml';

  return raw;
}

function inferLanguageFromContent(code: string): string {
  const trimmed = code.trim();
  if (!trimmed) return '';

  if (/^[\[{][\s\S]*[\]}]$/.test(trimmed)) {
    try {
      JSON.parse(trimmed);
      return 'json';
    } catch {
      // not strict JSON
    }
  }

  if (
    /^\s*(SELECT|INSERT\s+INTO|UPDATE\s+\w+|DELETE\s+FROM|WITH\s+\w+\s+AS|CREATE\s+TABLE|ALTER\s+TABLE)\b/i.test(
      trimmed
    )
  ) {
    return 'sql';
  }

  if (/^\s*<(!DOCTYPE|html|head|body|div|section|main|header|footer|ul|ol|table|form|p|h[1-6]|span)\b/i.test(trimmed)) {
    return 'html';
  }

  if (
    /(?:^|[;\s])(def |async def |from \S+ import |import [a-zA-Z_][\w.]*|elif |except\b|finally:)/.test(
      trimmed
    ) &&
    !/[;{}]\s*(const|let|var|function)\b/.test(trimmed)
  ) {
    return 'python';
  }

  if (
    /^\s*(mkdir|cd|npm|npx|pnpm|yarn|pip|pip3|python3?|uvicorn|docker|git|curl|export|source)\b/.test(
      trimmed
    ) &&
    !trimmed.includes('{')
  ) {
    return 'shell';
  }

  if (trimmed.includes('{') && (trimmed.includes('}') || trimmed.includes(';'))) {
    return 'javascript';
  }

  return '';
}

function getIndentSize(lang: string): number {
  return FOUR_SPACE_LANGUAGES.has(lang) ? 4 : 2;
}

function stripOuterCodeFences(raw: string): string {
  const trimmed = raw.trim();
  const fenceMatch = trimmed.match(/^```[a-zA-Z0-9_+#.-]*\r?\n([\s\S]*?)\r?\n```\s*$/);
  if (fenceMatch) {
    return fenceMatch[1];
  }
  const singleLineFence = trimmed.match(/^```[a-zA-Z0-9_+#.-]*\s+([\s\S]*?)\s*```$/);
  if (singleLineFence) {
    return singleLineFence[1];
  }
  return raw;
}

/**
 * Unescapes literal \n / \r\n / \t sequences outside string quotes when AI JSON
 * payloads double-escape newlines onto a single line (or mostly a single line).
 */
function unescapeLiteralNewlinesOutsideQuotes(code: string): string {
  if (!code.includes('\\n')) {
    return code;
  }

  let out = '';
  let quote: '"' | "'" | '`' | null = null;
  let unescapedCount = 0;

  for (let i = 0; i < code.length; i++) {
    const ch = code[i];
    const next = code[i + 1];

    if (quote) {
      if (ch === '\\' && i + 1 < code.length) {
        out += ch + code[i + 1];
        i++;
        continue;
      }
      if (ch === quote) {
        quote = null;
      }
      out += ch;
      continue;
    }

    if (ch === '"' || ch === "'" || ch === '`') {
      quote = ch;
      out += ch;
      continue;
    }

    // Handle double-escaped \\n outside quotes
    if (ch === '\\' && next === '\\' && code[i + 2] === 'n') {
      out += '\n';
      unescapedCount++;
      i += 2;
      continue;
    }

    if (ch === '\\' && next === 'r' && code[i + 2] === '\\' && code[i + 3] === 'n') {
      out += '\n';
      unescapedCount++;
      i += 3;
      continue;
    }

    if (ch === '\\' && next === 'n') {
      out += '\n';
      unescapedCount++;
      i++;
      continue;
    }

    if (ch === '\\' && next === 't') {
      out += '\t';
      i++;
      continue;
    }

    out += ch;
  }

  const realNewlineCount = (code.match(/\n/g) || []).length;
  if (unescapedCount > 0 && (realNewlineCount === 0 || unescapedCount >= 2 || realNewlineCount <= 1)) {
    return out;
  }

  return code;
}

function dedentLines(lines: string[], indentSize: number): string[] {
  const expanded = lines.map((line) => {
    const match = line.match(/^([\t ]*)(.*)$/);
    if (!match) return line.trimEnd();
    const ws = match[1].replace(/\t/g, ' '.repeat(indentSize));
    return (ws + match[2]).trimEnd();
  });

  while (expanded.length > 0 && expanded[0].trim() === '') expanded.shift();
  while (expanded.length > 0 && expanded[expanded.length - 1].trim() === '') expanded.pop();

  let minIndent = Infinity;
  for (const line of expanded) {
    if (line.trim().length === 0) continue;
    const leading = line.match(/^ */)?.[0].length ?? 0;
    if (leading < minIndent) minIndent = leading;
  }

  if (!Number.isFinite(minIndent) || minIndent === 0) {
    return expanded;
  }

  return expanded.map((line) => (line.trim().length === 0 ? '' : line.slice(minIndent)));
}

function hasExistingIndentation(lines: string[]): boolean {
  let indentedCount = 0;
  for (const line of lines) {
    if (/^ {2,}\S/.test(line)) indentedCount++;
  }
  return indentedCount > 0;
}

/**
 * Checks whether an upcoming `{ ... }` block at `openIndex` is a compact inline
 * object literal or destructuring pattern (e.g. `const { a, b } = props` or
 * `return { ok: true }`) that looks cleaner on one line.
 */
function findCompactInlineBraceEnd(code: string, openIndex: number, outSoFar: string): number {
  const prefix = outSoFar.trimEnd();
  const isInlineContext =
    /(?:=|return|import|export|from|const|let|var|:|\(|\[|,)$/.test(prefix);
  if (!isInlineContext) return -1;

  let quote: '"' | "'" | '`' | null = null;
  let depth = 0;

  for (let i = openIndex; i < code.length; i++) {
    const ch = code[i];
    if (quote) {
      if (ch === '\\' && i + 1 < code.length) {
        i++;
        continue;
      }
      if (ch === quote) quote = null;
      continue;
    }

    if (ch === '"' || ch === "'" || ch === '`') {
      quote = ch;
      continue;
    }

    if (ch === '{') {
      depth++;
      if (depth > 1) return -1; // Nested braces should expand
      continue;
    }

    if (ch === ';') {
      return -1; // Contains statements -> expand
    }

    if (ch === '}') {
      depth--;
      if (depth === 0) {
        const span = i - openIndex;
        return span <= 44 ? i : -1;
      }
    }
  }

  return -1;
}

function expandCompressedBraceCode(code: string): string {
  let out = '';
  let quote: '"' | "'" | '`' | null = null;
  let parenDepth = 0;

  for (let i = 0; i < code.length; i++) {
    const ch = code[i];

    if (quote) {
      if (ch === '\\' && i + 1 < code.length) {
        out += ch + code[i + 1];
        i++;
        continue;
      }
      if (ch === quote) quote = null;
      out += ch;
      continue;
    }

    if (ch === '"' || ch === "'" || ch === '`') {
      quote = ch;
      out += ch;
      continue;
    }

    if (ch === '(') parenDepth++;
    else if (ch === ')' && parenDepth > 0) parenDepth--;

    if (ch === '{') {
      const compactEnd = findCompactInlineBraceEnd(code, i, out);
      if (compactEnd !== -1) {
        out += code.slice(i, compactEnd + 1);
        i = compactEnd;
        continue;
      }
      out += '{\n';
      while (code[i + 1] === ' ') i++;
      continue;
    }

    if (ch === '}') {
      if (!out.endsWith('\n')) out += '\n';
      out += '}';
      const rest = code.slice(i + 1);
      const restTrimmed = rest.trimStart();
      if (
        restTrimmed.length > 0 &&
        !restTrimmed.startsWith(';') &&
        !restTrimmed.startsWith(',') &&
        !restTrimmed.startsWith(')') &&
        !restTrimmed.startsWith('else') &&
        !restTrimmed.startsWith('catch') &&
        !restTrimmed.startsWith('finally')
      ) {
        out += '\n';
      } else if (restTrimmed.startsWith('else') || restTrimmed.startsWith('catch') || restTrimmed.startsWith('finally')) {
        out += ' ';
        while (code[i + 1] === ' ') i++;
      }
      continue;
    }

    if (ch === ';' && parenDepth === 0) {
      out += ';';
      if (code.slice(i + 1).trim().length > 0) {
        out += '\n';
      }
      while (code[i + 1] === ' ') i++;
      continue;
    }

    out += ch;
  }

  return out;
}

function reindentBraceLines(lines: string[], indentSize: number): string[] {
  let depth = 0;
  const result: string[] = [];

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) {
      if (result.length > 0 && result[result.length - 1] !== '') {
        result.push('');
      }
      continue;
    }

    const structural = line
      .replace(/(["'`])(?:\\.|(?!\1).)*\1/g, '')
      .replace(/\/\/.*$/, '');

    const leadingCloseMatch = structural.match(/^[}\])]+/);
    const leadingCloses = leadingCloseMatch ? leadingCloseMatch[0].length : 0;
    const lineDepth = Math.max(0, depth - leadingCloses);

    result.push(`${' '.repeat(lineDepth * indentSize)}${line}`);

    const opens = (structural.match(/[{([]/g) || []).length;
    const closes = (structural.match(/[})\]]/g) || []).length;
    const delta = opens - closes;
    if (delta > 0) {
      // Treat multiple openers on the same line (e.g. `app.get('/x', (req, res) => {`) as one indentation level
      depth += 1;
    } else if (delta < 0) {
      depth = Math.max(0, depth + delta);
    }
  }

  return result;
}

const PYTHON_HEADER_RE =
  /^(def\s|async\s+def\s|class\s|if\s|elif\s|else\s*:|for\s|async\s+for\s|while\s|with\s|async\s+with\s|try\s*:|except\b|finally\s*:|match\s|case\s)/;

function expandSingleLinePython(code: string): string {
  const trimmed = code.trim();
  if (!trimmed) return trimmed;

  // Pass 1: split `;` at depth 0 outside quotes, and split inline `: <stmt>` for compound headers
  let out = '';
  let quote: '"' | "'" | null = null;
  let tripleQuote: '"""' | "'''" | null = null;
  let parenDepth = 0;
  let bracketDepth = 0;
  let braceDepth = 0;
  let lineStart = 0;

  for (let i = 0; i < trimmed.length; i++) {
    const ch = trimmed[i];

    if (tripleQuote) {
      out += ch;
      if (trimmed.slice(i - 2, i + 1) === tripleQuote) {
        tripleQuote = null;
      }
      continue;
    }

    if (quote) {
      if (ch === '\\' && i + 1 < trimmed.length) {
        out += ch + trimmed[i + 1];
        i++;
        continue;
      }
      out += ch;
      if (ch === quote) quote = null;
      continue;
    }

    if (trimmed.slice(i, i + 3) === '"""' || trimmed.slice(i, i + 3) === "'''") {
      tripleQuote = trimmed.slice(i, i + 3) as '"""' | "'''";
      out += tripleQuote;
      i += 2;
      continue;
    }

    if (ch === '"' || ch === "'") {
      quote = ch;
      out += ch;
      continue;
    }

    if (ch === '#') {
      out += trimmed.slice(i);
      break;
    }

    if (ch === '(') parenDepth++;
    else if (ch === ')' && parenDepth > 0) parenDepth--;
    else if (ch === '[') bracketDepth++;
    else if (ch === ']' && bracketDepth > 0) bracketDepth--;
    else if (ch === '{') braceDepth++;
    else if (ch === '}' && braceDepth > 0) braceDepth--;

    const atDepthZero = parenDepth === 0 && bracketDepth === 0 && braceDepth === 0;

    if (atDepthZero && ch === ';') {
      if (trimmed.slice(i + 1).trim().length > 0) {
        out += '\n';
        lineStart = out.length;
      }
      while (trimmed[i + 1] === ' ') i++;
      continue;
    }

    if (atDepthZero && ch === ':') {
      const currentLine = out.slice(lineStart).trimStart();
      const rest = trimmed.slice(i + 1).trimStart();
      if (PYTHON_HEADER_RE.test(currentLine + ':') && rest.length > 0 && !rest.startsWith('#')) {
        out += ':\n';
        lineStart = out.length;
        while (trimmed[i + 1] === ' ') i++;
        continue;
      }
    }

    // Split concatenated top-level clauses separated by spaces (e.g. `@app.get("/") def home(): ...`)
    if (atDepthZero && ch === ' ' && i + 1 < trimmed.length) {
      const currentLine = out.slice(lineStart).trim();
      const upcoming = trimmed.slice(i + 1);
      const looksLikeNewClause =
        /^(@[a-zA-Z_]|def\s+[a-zA-Z_]|async\s+def\s+[a-zA-Z_]|class\s+[a-zA-Z_]|from\s+[a-zA-Z_.]+\s+import\s|elif\s|else\s*:|except\b|finally\s*:)/.test(
          upcoming
        );

      const endsPrevTokenCleanly =
        currentLine.length > 0 &&
        /[a-zA-Z0-9_)\]}"']$/.test(currentLine) &&
        !/\b(async|from|import|return|yield|await|and|or|not|is|in|lambda)$/.test(currentLine);

      const endsImportStatement =
        /^(?:from\s+[a-zA-Z_.]+\s+import\s+[a-zA-Z0-9_*, ]+|import\s+[a-zA-Z0-9_., ]+)$/.test(
          currentLine
        ) &&
        !currentLine.endsWith(',') &&
        !/^(?:,|as\b|import\b|#)/.test(upcoming) &&
        /^[a-zA-Z_@][a-zA-Z0-9_]*\s*(?:=|\(|:|\.|@|$)/.test(upcoming);

      if ((looksLikeNewClause && endsPrevTokenCleanly) || endsImportStatement) {
        out += '\n';
        lineStart = out.length;
        while (trimmed[i + 1] === ' ') i++;
        continue;
      }
    }

    out += ch;
  }

  return out;
}

function reindentPythonLines(lines: string[], indentSize: number): string[] {
  let depth = 0;
  const result: string[] = [];

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trim();
    if (!line) {
      if (result.length > 0 && result[result.length - 1] !== '') {
        result.push('');
      }
      continue;
    }

    if (/^(elif\b|else\s*:|except\b|finally\s*:)/.test(line)) {
      depth = Math.max(0, depth - 1);
    }

    result.push(`${' '.repeat(depth * indentSize)}${line}`);

    const noComment = line.replace(/#.*$/, '').trimEnd();
    if (noComment.endsWith(':') && !noComment.startsWith('@')) {
      depth++;
    } else if (/^(return|break|continue|pass|raise)\b/.test(noComment) && i + 1 < lines.length) {
      const nextTrim = lines[i + 1].trim();
      if (nextTrim && /^(def |async def |class |@|elif\b|else:|except\b|finally:)/.test(nextTrim)) {
        depth = Math.max(0, depth - 1);
        if (/^(def |async def |class |@)/.test(nextTrim)) {
          depth = 0;
        }
      }
    }
  }

  return result;
}

function formatSqlIfCompressed(code: string): string {
  if (code.includes('\n')) return code;
  let formatted = code.trim();

  // Split multiple SQL statements separated by `;`
  if (formatted.includes(';')) {
    let quote: '"' | "'" | null = null;
    let splitOut = '';
    for (let i = 0; i < formatted.length; i++) {
      const ch = formatted[i];
      if (quote) {
        if (ch === '\\' && i + 1 < formatted.length) {
          splitOut += ch + formatted[i + 1];
          i++;
          continue;
        }
        if (ch === quote) quote = null;
        splitOut += ch;
        continue;
      }
      if (ch === '"' || ch === "'") {
        quote = ch;
        splitOut += ch;
        continue;
      }
      if (ch === ';' && formatted.slice(i + 1).trim().length > 0) {
        splitOut += ';\n';
        while (formatted[i + 1] === ' ') i++;
        continue;
      }
      splitOut += ch;
    }
    formatted = splitOut;
  }

  const keywords = [
    'SELECT',
    'FROM',
    'WHERE',
    'INNER JOIN',
    'LEFT JOIN',
    'RIGHT JOIN',
    'FULL JOIN',
    'JOIN',
    'GROUP BY',
    'HAVING',
    'ORDER BY',
    'LIMIT',
    'OFFSET',
    'VALUES',
    'SET',
    'ON CONFLICT',
    'RETURNING',
  ];

  // Require at least 2 SQL clause keywords before splitting
  const alternation = keywords.join('|');
  const clauseMatchCount = (formatted.match(new RegExp(`(?:^|\\s)(?:${alternation})\\b`, 'gi')) || []).length;
  if (clauseMatchCount < 2 && !formatted.includes('\n')) return formatted;

  // Single-pass replacement ordered longest-first so compound clauses like INNER JOIN stay on one line
  formatted = formatted.replace(
    new RegExp(`\\s+(${alternation})\\b`, 'gi'),
    (_, matched: string) => `\n${matched.toUpperCase()}`
  );
  formatted = formatted.replace(/\s+(AND|OR)\b/gi, (_, matched: string) => `\n  ${matched.toUpperCase()}`);
  return formatted;
}

function formatHtmlIfSingleLine(code: string): string {
  const trimmed = code.trim();
  if (trimmed.includes('\n') || !/></.test(trimmed)) {
    return code;
  }

  let out = '';
  let quote: '"' | "'" | null = null;
  for (let i = 0; i < trimmed.length; i++) {
    const ch = trimmed[i];
    if (quote) {
      out += ch;
      if (ch === quote) quote = null;
      continue;
    }
    if (ch === '"' || ch === "'") {
      quote = ch;
      out += ch;
      continue;
    }
    if (ch === '>' && trimmed.slice(i + 1).trimStart().startsWith('<')) {
      out += '>\n';
      while (trimmed[i + 1] === ' ') i++;
      continue;
    }
    out += ch;
  }

  const lines = out.split('\n').map((l) => l.trim()).filter(Boolean);
  let depth = 0;
  return lines
    .map((line) => {
      const isClosing = /^<\//.test(line);
      if (isClosing) depth = Math.max(0, depth - 1);
      const indented = `${'  '.repeat(depth)}${line}`;
      const openMatch = line.match(/^<([a-zA-Z0-9-]+)(?:[\s>]|$)/);
      if (
        openMatch &&
        !isClosing &&
        !line.endsWith('/>') &&
        !line.startsWith('<!') &&
        !VOID_HTML_TAGS.has(openMatch[1].toLowerCase()) &&
        !new RegExp(`</${openMatch[1]}>\\s*$`, 'i').test(line)
      ) {
        depth++;
      }
      return indented;
    })
    .join('\n');
}

function formatShellIfMultiCommand(code: string): string {
  const trimmed = code.trim();
  if (!trimmed || trimmed.includes('\n')) return code;

  // Split chained shell commands outside quotes
  let out = '';
  let quote: '"' | "'" | null = null;
  let splitCount = 0;

  for (let i = 0; i < trimmed.length; i++) {
    const ch = trimmed[i];
    if (quote) {
      if (ch === '\\' && quote === '"' && i + 1 < trimmed.length) {
        out += ch + trimmed[i + 1];
        i++;
        continue;
      }
      if (ch === quote) quote = null;
      out += ch;
      continue;
    }

    if (ch === '"' || ch === "'") {
      quote = ch;
      out += ch;
      continue;
    }

    if (trimmed.slice(i, i + 4) === ' && ') {
      out += ' && \\\n  ';
      splitCount++;
      i += 3;
      continue;
    }

    if (trimmed.slice(i, i + 4) === ' || ') {
      out += ' || \\\n  ';
      splitCount++;
      i += 3;
      continue;
    }

    if (ch === ';' && trimmed.slice(i + 1).trim().length > 0) {
      out += '\n';
      splitCount++;
      while (trimmed[i + 1] === ' ') i++;
      continue;
    }

    out += ch;
  }

  if (splitCount > 0) return out;

  // Wrap long single CLI commands (e.g. curl with multiple flags) onto continuation lines
  if (trimmed.length > 72 && /\s-{1,2}[a-zA-Z]/.test(trimmed)) {
    let flagOut = '';
    let fQuote: '"' | "'" | null = null;
    let flagBreaks = 0;

    for (let i = 0; i < trimmed.length; i++) {
      const ch = trimmed[i];
      if (fQuote) {
        if (ch === '\\' && fQuote === '"' && i + 1 < trimmed.length) {
          flagOut += ch + trimmed[i + 1];
          i++;
          continue;
        }
        if (ch === fQuote) fQuote = null;
        flagOut += ch;
        continue;
      }
      if (ch === '"' || ch === "'") {
        fQuote = ch;
        flagOut += ch;
        continue;
      }
      if (ch === ' ' && /^-[a-zA-Z-]/.test(trimmed.slice(i + 1)) && flagOut.trim().length > 10) {
        flagOut += ' \\\n  ';
        flagBreaks++;
        continue;
      }
      flagOut += ch;
    }

    if (flagBreaks >= 2) return flagOut;
  }

  return code;
}

export function formatCodeSnippet(rawCode: string, language?: string): string {
  if (!rawCode) return '';

  const explicitLang = normalizeCodeLanguage(language);

  let code = stripOuterCodeFences(rawCode).replace(/\r\n/g, '\n');
  code = unescapeLiteralNewlinesOutsideQuotes(code);

  const lang = explicitLang || inferLanguageFromContent(code);
  const indentSize = getIndentSize(lang);

  // Format valid JSON cleanly
  if (lang === 'json' || (!lang && /^\s*[\[{][\s\S]*[\]}]\s*$/.test(code))) {
    try {
      const parsed = JSON.parse(code.trim());
      return JSON.stringify(parsed, null, 2);
    } catch {
      // Fall through if pseudo-JSON or JS object literal
    }
  }

  if (lang === 'sql') {
    code = formatSqlIfCompressed(code);
  } else if (lang === 'html') {
    code = formatHtmlIfSingleLine(code);
  } else if (lang === 'shell') {
    code = formatShellIfMultiCommand(code);
  }

  let lines = dedentLines(code.split('\n'), indentSize);

  // Expand single-line Python code
  if (lines.length === 1 && lang === 'python') {
    const expandedPy = expandSingleLinePython(lines[0]);
    if (expandedPy.includes('\n')) {
      lines = reindentPythonLines(dedentLines(expandedPy.split('\n'), 4), 4);
      return lines.join('\n');
    }
  }

  // Expand single-line compressed brace / semicolon code (no arbitrary min length cutoff)
  const hasMultipleSemicolons = (lines[0]?.match(/;/g) || []).length >= 2;
  const hasTrailingAfterSemicolon =
    lines.length === 1 && /;\s*\S/.test(lines[0].replace(/(["'`])(?:\\.|(?!\1).)*\1/g, ''));

  const isSingleLineCompressedBraceOrSemi =
    lines.length === 1 &&
    (BRACE_LANGUAGES.has(lang) || !lang) &&
    ((lines[0].includes('{') && (lines[0].includes('}') || lines[0].includes(';'))) ||
      hasMultipleSemicolons ||
      hasTrailingAfterSemicolon);

  if (isSingleLineCompressedBraceOrSemi) {
    const expanded = expandCompressedBraceCode(lines[0]);
    if (expanded.includes('\n')) {
      lines = reindentBraceLines(dedentLines(expanded.split('\n'), indentSize), indentSize);
      return lines.join('\n');
    }
  }

  // Re-indent existing multi-line code when newlines exist but indentation was stripped
  const looksLikeBraceCode =
    BRACE_LANGUAGES.has(lang) ||
    (!lang && lines.some((l) => l.includes('{') && l.includes(';')));

  if (looksLikeBraceCode && lines.length > 1 && !hasExistingIndentation(lines)) {
    const hasBraces = lines.some((l) => l.includes('{') || l.includes('}'));
    if (hasBraces) {
      lines = reindentBraceLines(lines, indentSize);
    }
  } else if (lang === 'python' && lines.length > 1 && !hasExistingIndentation(lines)) {
    const hasColons = lines.some((l) => PYTHON_HEADER_RE.test(l.trim()));
    if (hasColons) {
      lines = reindentPythonLines(lines, 4);
    }
  }

  return lines.join('\n');
}

/**
 * Truncates formatted multi-line code along line boundaries so indentation and syntax remain clean.
 */
export function truncateFormattedCodeLines(
  code: string,
  maxLines: number,
  maxChars: number
): string {
  const lines = code.split('\n').slice(0, maxLines);
  const kept: string[] = [];
  let charCount = 0;

  for (const line of lines) {
    if (charCount + line.length + 1 > maxChars && kept.length > 0) {
      kept.push('// ...');
      break;
    }
    kept.push(line);
    charCount += line.length + 1;
  }

  return kept.join('\n');
}
