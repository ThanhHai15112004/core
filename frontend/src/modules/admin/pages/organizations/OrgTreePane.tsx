import React from 'react';
import { Building2, ChevronDown, ChevronRight, FolderTree, Plus } from 'lucide-react';
import { useLocale } from '@core/i18n/index';
import { cn } from '@core/lib/cn';
import { formatNumber } from '@core/lib/format';
import { Button, Hint } from '@core/ui/primitives';
import { ORG_UNIT_STATUS } from '../../../organizations/enum/organizations.enum';
import type { OrganizationTreeNode } from '../../../organizations/types/organizations.types';

interface OrgTreePaneProps {
  tree: readonly OrganizationTreeNode[];
  selectedId: number | null;
  expandedIds: ReadonlySet<number>;
  canManage: boolean;
  onSelect: (id: number) => void;
  onToggleExpand: (id: number) => void;
  onExpandAll: () => void;
  onCollapseAll: () => void;
  onAddChild: (parentId: number) => void;
}

export const OrgTreePane: React.FC<OrgTreePaneProps> = ({
  tree,
  selectedId,
  expandedIds,
  canManage,
  onSelect,
  onToggleExpand,
  onExpandAll,
  onCollapseAll,
  onAddChild,
}) => {
  const { t, locale } = useLocale();

  const renderNodes = (nodes: readonly OrganizationTreeNode[], level: number): React.ReactNode =>
    nodes.map((node) => {
      const hasChildren = node.children.length > 0;
      const expanded = expandedIds.has(node.id);
      const selected = selectedId === node.id;
      const isInactive = node.status !== ORG_UNIT_STATUS.ACTIVE;

      return (
        <div key={node.id}>
          <div
            onClick={() => onSelect(node.id)}
            style={{ paddingLeft: `${level * 16 + 10}px` }}
            className={cn(
              'group flex cursor-pointer items-center justify-between gap-2 rounded-xl py-2 pr-2.5 text-xs transition-colors',
              selected ? 'bg-accent-soft text-accent-soft-fg' : 'text-fg hover:bg-panel-2',
            )}
          >
            <div className="flex min-w-0 items-center gap-1.5">
              {hasChildren ? (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onToggleExpand(node.id);
                  }}
                  aria-label={t('admin.organizations.tree.title')}
                  className="flex size-5 shrink-0 items-center justify-center rounded-md text-muted hover:bg-panel"
                >
                  {expanded ? (
                    <ChevronDown className="size-3.5" />
                  ) : (
                    <ChevronRight className="size-3.5" />
                  )}
                </button>
              ) : (
                <span className="size-5 shrink-0" />
              )}

              <Building2 className="size-3.5 shrink-0 text-primary" />

              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  <span className={cn('truncate font-medium', selected && 'font-semibold')}>
                    {node.name}
                  </span>
                  {isInactive && <span className="size-1.5 shrink-0 rounded-full bg-warn" />}
                </div>
                <div className="truncate font-mono text-2xs text-muted">{node.code}</div>
              </div>
            </div>

            <div className="flex shrink-0 items-center gap-1">
              {hasChildren && (
                <span className="rounded-md bg-bg px-1.5 py-0.5 text-2xs font-medium text-muted tabular-nums">
                  {formatNumber(node.childrenCount, locale)}
                </span>
              )}

              {canManage && (
                <Hint content={t('admin.organizations.tree.addChild')}>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-xs"
                    className="opacity-0 transition-opacity group-hover:opacity-100"
                    onClick={(e) => {
                      e.stopPropagation();
                      onAddChild(node.id);
                    }}
                    aria-label={t('admin.organizations.tree.addChild')}
                  >
                    <Plus />
                  </Button>
                </Hint>
              )}
            </div>
          </div>

          {hasChildren && expanded && (
            <div className="space-y-0.5">{renderNodes(node.children, level + 1)}</div>
          )}
        </div>
      );
    });

  return (
    <div className="overflow-hidden rounded-2xl border border-border bg-panel">
      <div className="flex items-center justify-between gap-2 border-b border-border px-4 py-3">
        <div className="flex items-center gap-2 text-xs font-semibold text-fg">
          <FolderTree className="size-4 text-primary" />
          <span>{t('admin.organizations.tree.title')}</span>
        </div>

        <div className="flex items-center gap-1">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="h-7 px-2 text-2xs text-muted"
            onClick={onExpandAll}
          >
            {t('admin.organizations.tree.expandAll')}
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="h-7 px-2 text-2xs text-muted"
            onClick={onCollapseAll}
          >
            {t('admin.organizations.tree.collapseAll')}
          </Button>
        </div>
      </div>

      <div className="max-h-[640px] space-y-0.5 overflow-y-auto p-2.5">
        {tree.length === 0 ? (
          <div className="py-12 text-center text-xs text-muted">
            {t('admin.organizations.tree.empty')}
          </div>
        ) : (
          renderNodes(tree, 0)
        )}
      </div>
    </div>
  );
};
