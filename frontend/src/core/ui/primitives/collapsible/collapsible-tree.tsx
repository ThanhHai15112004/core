import type React from 'react';
import { useState } from 'react';
import { ChevronRight } from 'lucide-react';
import { cn } from '../../../lib/cn';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from './collapsible';

export interface CollapsibleTreeNode {
  id: string;
  label: React.ReactNode;
  icon?: React.ReactNode;
  badge?: React.ReactNode;
  disabled?: boolean;
  children?: readonly CollapsibleTreeNode[];
}

export interface CollapsibleTreeProps {
  nodes: readonly CollapsibleTreeNode[];
  value?: string;
  defaultValue?: string;
  onValueChange?: (id: string) => void;
  defaultExpandedIds?: readonly string[];
  className?: string;
}

function TreeBranch({
  node,
  depth,
  activeId,
  expanded,
  onToggle,
  onSelect,
}: {
  node: CollapsibleTreeNode;
  depth: number;
  activeId: string | undefined;
  expanded: ReadonlySet<string>;
  onToggle: (id: string) => void;
  onSelect: (id: string) => void;
}) {
  const hasChildren = Boolean(node.children && node.children.length > 0);
  const isOpen = expanded.has(node.id);
  const isActive = activeId === node.id;
  const padLeft = depth * 18 + 12;

  if (!hasChildren) {
    return (
      <button
        type="button"
        disabled={node.disabled}
        aria-current={isActive ? 'page' : undefined}
        onClick={() => onSelect(node.id)}
        style={{ paddingLeft: `${padLeft}px` }}
        className={cn(
          'flex w-full items-center gap-2.5 rounded-xl py-2 pr-3 text-left text-sm transition-[background-color,color] duration-[var(--duration-fast)] outline-none focus-visible:ring-2 focus-visible:ring-focus disabled:pointer-events-none disabled:opacity-45 [&_svg]:size-4 [&_svg]:shrink-0',
          isActive
            ? 'bg-panel-2 font-medium text-fg [&_svg]:text-fg'
            : 'text-fg-2 hover:bg-panel-2/65 hover:text-fg [&_svg]:text-muted',
        )}
      >
        {node.icon}
        <span className="min-w-0 flex-1 truncate">{node.label}</span>
        {node.badge && <span className="shrink-0">{node.badge}</span>}
      </button>
    );
  }

  return (
    <Collapsible open={isOpen} onOpenChange={() => onToggle(node.id)}>
      <CollapsibleTrigger asChild>
        <button
          type="button"
          disabled={node.disabled}
          style={{ paddingLeft: `${padLeft}px` }}
          className={cn(
            'group/branch flex w-full items-center gap-2.5 rounded-xl py-2 pr-3 text-left text-sm font-medium text-fg-2 transition-[background-color,color] duration-[var(--duration-fast)] outline-none hover:bg-panel-2/65 hover:text-fg focus-visible:ring-2 focus-visible:ring-focus disabled:pointer-events-none disabled:opacity-45 [&_svg]:shrink-0',
            isOpen && 'text-fg',
          )}
        >
          {node.icon && <span className="inline-flex text-muted [&_svg]:size-4">{node.icon}</span>}
          <span className="min-w-0 flex-1 truncate">{node.label}</span>
          {node.badge && <span className="shrink-0">{node.badge}</span>}
          <ChevronRight
            className={cn(
              'size-3.5 text-muted transition-[rotate,transform,color] duration-200 ease-[var(--ease-spring-smooth)] group-hover/branch:text-fg',
              isOpen && 'rotate-90',
            )}
          />
        </button>
      </CollapsibleTrigger>
      <CollapsibleContent className="space-y-0.5 pt-0.5">
        {node.children!.map((child) => (
          <TreeBranch
            key={child.id}
            node={child}
            depth={depth + 1}
            activeId={activeId}
            expanded={expanded}
            onToggle={onToggle}
            onSelect={onSelect}
          />
        ))}
      </CollapsibleContent>
    </Collapsible>
  );
}

/**
 * Cây điều hướng thu gọn đa cấp (`CollapsibleTree`):
 * - Hỗ trợ lồng nhiều tầng, mũi tên xoay 90° mượt và highlight mục đang chọn.
 */
export function CollapsibleTree({
  nodes,
  value: controlledValue,
  defaultValue,
  onValueChange,
  defaultExpandedIds = [],
  className,
}: CollapsibleTreeProps) {
  const [uncontrolledValue, setUncontrolledValue] = useState<string | undefined>(defaultValue);
  const [expanded, setExpanded] = useState<Set<string>>(() => new Set(defaultExpandedIds));

  const activeId = controlledValue ?? uncontrolledValue;

  const handleToggle = (id: string) => {
    setExpanded((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const handleSelect = (id: string) => {
    if (controlledValue === undefined) setUncontrolledValue(id);
    onValueChange?.(id);
  };

  return (
    <nav
      data-slot="collapsible-tree"
      className={cn('space-y-0.5 rounded-2xl border border-border bg-panel p-2.5 shadow-sm', className)}
    >
      {nodes.map((node) => (
        <TreeBranch
          key={node.id}
          node={node}
          depth={0}
          activeId={activeId}
          expanded={expanded}
          onToggle={handleToggle}
          onSelect={handleSelect}
        />
      ))}
    </nav>
  );
}
