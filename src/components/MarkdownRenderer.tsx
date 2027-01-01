import React, { useState } from 'react';
import { Check, Code2, Copy, Loader2, Play } from 'lucide-react';
import { useI18n } from '../i18n';

interface MarkdownRendererProps {
  content: string;
  canRunCode?: boolean;
  onRunCode?: (code: string) => Promise<void> | void;
  onInsertCode?: (code: string) => void;
}

const CodeBlock: React.FC<{
  language: string;
  code: string;
  canRunCode?: boolean;
  onRunCode?: (code: string) => Promise<void> | void;
  onInsertCode?: (code: string) => void;
}> = ({ language, code, canRunCode, onRunCode, onInsertCode }) => {
  const { locale } = useI18n();
  const isDe = locale === 'de';
  const [copied, setCopied] = useState(false);
  const [running, setRunning] = useState(false);
  const [ranOk, setRanOk] = useState(false);

  const isRunnableLang = /^(py|python|micropython|mpy)$/i.test(language.trim());

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Ignore clipboard failures
    }
  };

  const handleRun = async () => {
    if (!onRunCode || running) return;
    setRunning(true);
    try {
      await onRunCode(code);
      setRanOk(true);
      window.setTimeout(() => setRanOk(false), 2000);
    } finally {
      setRunning(false);
    }
  };

  return (
    <div className="md-code-block">
      <div className="md-code-header">
        <span>{language || 'code'}</span>
        <div className="flex-row" style={{ gap: 4 }}>
          {isRunnableLang && onInsertCode && (
            <button
              type="button"
              className="btn btn-sm btn-ghost"
              style={{ height: 22, padding: '0 7px', fontSize: 11 }}
              onClick={() => onInsertCode(code)}
              title={isDe ? 'In Code-Editor laden' : 'Load into Code Editor'}
            >
              <Code2 size={11} />
              <span>{isDe ? 'Editor' : 'Editor'}</span>
            </button>
          )}
          {isRunnableLang && onRunCode && (
            <button
              type="button"
              className={`btn btn-sm ${ranOk ? 'btn-ok' : 'btn-active'}`}
              style={{ height: 22, padding: '0 7px', fontSize: 11 }}
              disabled={!canRunCode || running}
              onClick={() => void handleRun()}
              title={
                !canRunCode
                  ? isDe
                    ? 'Board verbinden oder Simulation starten'
                    : 'Connect board or start Simulation'
                  : isDe
                    ? 'Skript direkt auf dem Board ausführen'
                    : 'Run script directly on board'
              }
            >
              {running ? (
                <Loader2 size={11} className="icon-spin" />
              ) : ranOk ? (
                <Check size={11} />
              ) : (
                <Play size={10} />
              )}
              <span>
                {running
                  ? '...'
                  : ranOk
                    ? isDe
                      ? 'Ausgeführt'
                      : 'Ran'
                    : isDe
                      ? 'Ausführen'
                      : 'Run'}
              </span>
            </button>
          )}
          <button
            type="button"
            className="btn btn-sm btn-ghost"
            style={{ height: 22, padding: '0 7px', fontSize: 11 }}
            onClick={() => void handleCopy()}
          >
            {copied ? <Check size={11} /> : <Copy size={11} />}
            <span>{copied ? (isDe ? 'Kopiert' : 'Copied') : isDe ? 'Kopieren' : 'Copy'}</span>
          </button>
        </div>
      </div>
      <pre className="md-code-pre">
        <code>{code}</code>
      </pre>
    </div>
  );
};

function sanitizeHref(raw: string): string | null {
  const trimmed = raw.trim();
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  return null;
}

function renderInline(text: string, keyPrefix: string): React.ReactNode[] {
  const nodes: React.ReactNode[] = [];
  // Order matters: inline code first, then links, bold+italic, bold, italic, strikethrough
  const tokenRegex =
    /(`[^`\n]+`)|(\[([^\]]+)\]\(([^)\s]+)\))|(\*\*\*([^*]+)\*\*\*)|(\*\*([^*\n]+)\*\*)|(__(?!_)([^_\n]+)__)|(\*([^*\n]+)\*)|(_([^_\n]+)_)|(~~([^~\n]+)~~)/g;

  let lastIndex = 0;
  let match: RegExpExecArray | null;
  let idx = 0;

  while ((match = tokenRegex.exec(text)) !== null) {
    if (match.index > lastIndex) {
      nodes.push(text.slice(lastIndex, match.index));
    }
    const key = `${keyPrefix}-${idx++}`;

    if (match[1]) {
      nodes.push(
        <code key={key} className="md-inline-code">
          {match[1].slice(1, -1)}
        </code>
      );
    } else if (match[2]) {
      const label = match[3] ?? '';
      const safeUrl = sanitizeHref(match[4] ?? '');
      if (safeUrl) {
        nodes.push(
          <a key={key} href={safeUrl} target="_blank" rel="noopener noreferrer">
            {renderInline(label, `${key}-l`)}
          </a>
        );
      } else {
        nodes.push(label);
      }
    } else if (match[5]) {
      nodes.push(
        <strong key={key}>
          <em>{renderInline(match[6] ?? '', `${key}-bi`)}</em>
        </strong>
      );
    } else if (match[7]) {
      nodes.push(<strong key={key}>{renderInline(match[8] ?? '', `${key}-b`)}</strong>);
    } else if (match[9]) {
      nodes.push(<strong key={key}>{renderInline(match[10] ?? '', `${key}-b2`)}</strong>);
    } else if (match[11]) {
      nodes.push(<em key={key}>{renderInline(match[12] ?? '', `${key}-i`)}</em>);
    } else if (match[13]) {
      nodes.push(<em key={key}>{renderInline(match[14] ?? '', `${key}-i2`)}</em>);
    } else if (match[15]) {
      nodes.push(<del key={key}>{renderInline(match[16] ?? '', `${key}-s`)}</del>);
    }

    lastIndex = tokenRegex.lastIndex;
  }

  if (lastIndex < text.length) {
    nodes.push(text.slice(lastIndex));
  }
  return nodes;
}

function splitTableCells(line: string): string[] {
  const trimmed = line.trim().replace(/^\|/, '').replace(/\|$/, '');
  return trimmed.split('|').map((c) => c.trim());
}

function isTableSeparator(line: string): boolean {
  const trimmed = line.trim();
  if (!trimmed.includes('-')) return false;
  const cells = splitTableCells(trimmed);
  return cells.length > 0 && cells.every((c) => /^:?-{3,}:?$/.test(c));
}

export const MarkdownRenderer: React.FC<MarkdownRendererProps> = ({
  content,
  canRunCode,
  onRunCode,
  onInsertCode,
}) => {
  const lines = content.replace(/\r\n/g, '\n').split('\n');
  const blocks: React.ReactNode[] = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i] ?? '';
    const trimmed = line.trim();

    if (!trimmed) {
      i += 1;
      continue;
    }

    // Fenced code block
    const fenceMatch = /^```([^\s`]*)\s*$/.exec(trimmed);
    if (fenceMatch) {
      const lang = fenceMatch[1] ?? '';
      const codeLines: string[] = [];
      i += 1;
      while (i < lines.length && !/^```\s*$/.test((lines[i] ?? '').trim())) {
        codeLines.push(lines[i] ?? '');
        i += 1;
      }
      if (i < lines.length) i += 1; // skip closing fence
      blocks.push(
        <CodeBlock
          key={`code-${i}`}
          language={lang}
          code={codeLines.join('\n')}
          canRunCode={canRunCode}
          onRunCode={onRunCode}
          onInsertCode={onInsertCode}
        />
      );
      continue;
    }

    // Horizontal rule
    if (/^(?:-{3,}|\*{3,}|_{3,})$/.test(trimmed)) {
      blocks.push(<hr key={`hr-${i}`} />);
      i += 1;
      continue;
    }

    // Headings (# .. ####)
    const headingMatch = /^(#{1,4})\s+(.+)$/.exec(trimmed);
    if (headingMatch) {
      const level = headingMatch[1]?.length ?? 3;
      const body = renderInline(headingMatch[2] ?? '', `h-${i}`);
      if (level === 1) blocks.push(<h1 key={`h-${i}`}>{body}</h1>);
      else if (level === 2) blocks.push(<h2 key={`h-${i}`}>{body}</h2>);
      else if (level === 3) blocks.push(<h3 key={`h-${i}`}>{body}</h3>);
      else blocks.push(<h4 key={`h-${i}`}>{body}</h4>);
      i += 1;
      continue;
    }

    // Blockquote
    if (trimmed.startsWith('>')) {
      const quoteLines: string[] = [];
      while (i < lines.length && (lines[i] ?? '').trim().startsWith('>')) {
        quoteLines.push((lines[i] ?? '').trim().replace(/^>\s?/, ''));
        i += 1;
      }
      blocks.push(
        <blockquote key={`bq-${i}`}>
          {quoteLines.map((ql, idx) => (
            <p key={idx}>{renderInline(ql, `bq-${i}-${idx}`)}</p>
          ))}
        </blockquote>
      );
      continue;
    }

    // GFM Table
    if (line.includes('|') && i + 1 < lines.length && isTableSeparator(lines[i + 1] ?? '')) {
      const headerCells = splitTableCells(line);
      i += 2; // skip header + separator
      const rows: string[][] = [];
      while (i < lines.length && (lines[i] ?? '').trim().includes('|')) {
        rows.push(splitTableCells(lines[i] ?? ''));
        i += 1;
      }
      blocks.push(
        <div key={`tbl-${i}`} className="md-table-wrap">
          <table className="md-table">
            <thead>
              <tr>
                {headerCells.map((cell, ci) => (
                  <th key={ci}>{renderInline(cell, `th-${i}-${ci}`)}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((row, ri) => (
                <tr key={ri}>
                  {headerCells.map((_, ci) => (
                    <td key={ci}>{renderInline(row[ci] ?? '', `td-${i}-${ri}-${ci}`)}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      );
      continue;
    }

    // Unordered list
    if (/^[-*+]\s+/.test(trimmed)) {
      const items: string[] = [];
      while (i < lines.length && /^[-*+]\s+/.test((lines[i] ?? '').trim())) {
        items.push((lines[i] ?? '').trim().replace(/^[-*+]\s+/, ''));
        i += 1;
      }
      blocks.push(
        <ul key={`ul-${i}`}>
          {items.map((item, idx) => (
            <li key={idx}>{renderInline(item, `uli-${i}-${idx}`)}</li>
          ))}
        </ul>
      );
      continue;
    }

    // Ordered list
    if (/^\d+\.\s+/.test(trimmed)) {
      const items: string[] = [];
      while (i < lines.length && /^\d+\.\s+/.test((lines[i] ?? '').trim())) {
        items.push((lines[i] ?? '').trim().replace(/^\d+\.\s+/, ''));
        i += 1;
      }
      blocks.push(
        <ol key={`ol-${i}`}>
          {items.map((item, idx) => (
            <li key={idx}>{renderInline(item, `oli-${i}-${idx}`)}</li>
          ))}
        </ol>
      );
      continue;
    }

    // Regular paragraph (merge consecutive non-special lines)
    const paraLines: string[] = [];
    while (i < lines.length) {
      const cur = lines[i] ?? '';
      const curTrim = cur.trim();
      if (
        !curTrim ||
        /^```/.test(curTrim) ||
        /^#{1,4}\s+/.test(curTrim) ||
        curTrim.startsWith('>') ||
        /^[-*+]\s+/.test(curTrim) ||
        /^\d+\.\s+/.test(curTrim) ||
        /^(?:-{3,}|\*{3,}|_{3,})$/.test(curTrim) ||
        (cur.includes('|') && i + 1 < lines.length && isTableSeparator(lines[i + 1] ?? ''))
      ) {
        break;
      }
      paraLines.push(curTrim);
      i += 1;
    }

    blocks.push(
      <p key={`p-${i}`}>
        {paraLines.map((pl, idx) => (
          <React.Fragment key={idx}>
            {idx > 0 && <br />}
            {renderInline(pl, `p-${i}-${idx}`)}
          </React.Fragment>
        ))}
      </p>
    );
  }

  return <div className="md-content">{blocks}</div>;
};
