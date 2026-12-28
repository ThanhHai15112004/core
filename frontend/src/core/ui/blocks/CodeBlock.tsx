import React, { useMemo } from 'react';
import { FileCode2 } from 'lucide-react';
import { cn } from '../../lib/cn';
import { CopyButton } from './CopyButton';

export interface CodeBlockProps {
  code: string;
  /** Tên file hoặc tiêu đề hiển thị trên thanh đầu khối mã. */
  filename?: string;
  /** Nhãn ngôn ngữ (ts, json, sql, bash…). */
  language?: string;
  /** Hiện cột số dòng bên trái. */
  showLineNumbers?: boolean;
  /** Các số dòng (1-indexed) cần nhấn mạnh nền nhẹ. */
  highlightLines?: number[];
  /** Xuống dòng thay vì cuộn ngang. */
  wrap?: boolean;
  maxHeight?: number | string;
  copy?: boolean;
  headerActions?: React.ReactNode;
  className?: string;
  children?: React.ReactNode;
}

/** Khối mã / stack trace / payload chuẩn toàn hệ thống (header, language badge, line numbers, highlight, copy). */
export function CodeBlock({
  code,
  filename,
  language,
  showLineNumbers = false,
  highlightLines,
  wrap = false,
  maxHeight = 360,
  copy = true,
  headerActions,
  className,
  children,
}: CodeBlockProps) {
  const highlightSet = useMemo(() => new Set(highlightLines ?? []), [highlightLines]);
  const lines = useMemo(() => (showLineNumbers && !children ? code.split('\n') : null), [code, showLineNumbers, children]);
  const hasHeader = Boolean(filename || language || headerActions);

  return (
    <div
      data-slot="code-block"
      className={cn('group relative overflow-hidden rounded-xl border border-border bg-code-bg', className)}
    >
      {hasHeader && (
        <div className="flex items-center justify-between gap-2 border-b border-border bg-panel/60 px-3 py-1.5">
          <div className="flex min-w-0 items-center gap-2">
            {filename && (
              <span className="inline-flex min-w-0 items-center gap-1.5 truncate font-mono text-xs font-medium text-fg">
                <FileCode2 className="size-3.5 shrink-0 text-muted" />
                <span className="truncate">{filename}</span>
              </span>
            )}
            {language && (
              <span className="rounded bg-panel-2 px-1.5 py-0.5 font-mono text-2xs uppercase text-muted">
                {language}
              </span>
            )}
          </div>
          <div className="flex shrink-0 items-center gap-1">
            {headerActions}
            {copy && <CopyButton value={code} />}
          </div>
        </div>
      )}

      {!hasHeader && copy && (
        <div className="absolute right-1.5 top-1.5 z-10 opacity-60 transition-opacity group-hover:opacity-100">
          <CopyButton value={code} />
        </div>
      )}

      <pre
        className={cn(
          'overflow-auto p-3 font-mono text-xs leading-relaxed text-code',
          !hasHeader && copy && 'pr-10',
          wrap ? 'whitespace-pre-wrap break-words' : 'whitespace-pre',
        )}
        style={{ maxHeight }}
      >
        {children ??
          (lines ? (
            <code className="block min-w-full">
              {lines.map((line, idx) => {
                const lineNo = idx + 1;
                const highlighted = highlightSet.has(lineNo);
                return (
                  <span
                    key={lineNo}
                    className={cn(
                      'flex gap-3 px-1',
                      highlighted && 'border-l-2 border-primary bg-accent-soft/60',
                    )}
                  >
                    <span className="w-7 shrink-0 select-none text-right tabular-nums text-faint">
                      {lineNo}
                    </span>
                    <span className="min-w-0 flex-1">{line || ' '}</span>
                  </span>
                );
              })}
            </code>
          ) : (
            code
          ))}
      </pre>
    </div>
  );
}
