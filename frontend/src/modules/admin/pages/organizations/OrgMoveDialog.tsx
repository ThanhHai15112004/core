import React, { useEffect, useMemo, useState } from 'react';
import { AlertTriangle, GitBranch } from 'lucide-react';
import { toast } from 'sonner';
import { useAppMutation, useLiveQuery } from '@core/data';
import { useLocale } from '@core/i18n/index';
import {
  Button,
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@core/ui/primitives';
import type { OrganizationTreeNode } from '../../../organizations/types/organizations.types';
import { adminOrganizationsApi } from '../../services/admin-organizations.api';
import { collectSubtreeIds, flattenOrgTree } from './org-helpers';

const ROOT_PARENT = '__root__';

interface OrgMoveDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  unit: OrganizationTreeNode | null;
  tree: readonly OrganizationTreeNode[];
  onMoved: () => void;
}

export const OrgMoveDialog: React.FC<OrgMoveDialogProps> = ({
  open,
  onOpenChange,
  unit,
  tree,
  onMoved,
}) => {
  const { t } = useLocale();
  const [targetParent, setTargetParent] = useState<string>(ROOT_PARENT);

  useEffect(() => {
    if (!open || !unit) return;
    setTargetParent(unit.parentId ? String(unit.parentId) : ROOT_PARENT);
  }, [open, unit]);

  const forbiddenIds = useMemo(
    () => (unit ? collectSubtreeIds(unit) : new Set<number>()),
    [unit],
  );

  const candidateParents = useMemo(
    () => flattenOrgTree(tree).filter((n) => !forbiddenIds.has(n.id)),
    [tree, forbiddenIds],
  );

  const parsedNewParentId = targetParent === ROOT_PARENT ? null : Number(targetParent);

  const { data: impact } = useLiveQuery(
    ['admin', 'organizations', 'move-impact', unit?.id ?? 0, parsedNewParentId],
    () => adminOrganizationsApi.assessMoveImpact(unit!.id, parsedNewParentId),
    { enabled: open && unit !== null, keepPrevious: false },
  );

  const { mutate: runMove, isPending } = useAppMutation({
    mutationFn: () =>
      adminOrganizationsApi.moveUnit(unit!.id, {
        newParentId: parsedNewParentId,
      }),
    success: false,
    onSuccess: () => {
      toast.success(t('admin.organizations.toast.moved'));
      onMoved();
      onOpenChange(false);
    },
  });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg bg-panel">
        <DialogHeader>
          <DialogTitle>{t('admin.organizations.move.title')}</DialogTitle>
          <DialogDescription>
            {t('admin.organizations.move.desc', { name: unit?.name ?? '' })}
          </DialogDescription>
        </DialogHeader>

        <DialogBody className="space-y-4">
          <div className="space-y-1.5">
            <label className="text-xs font-medium text-fg-2">
              {t('admin.organizations.move.newParent')}
            </label>
            <Select value={targetParent} onValueChange={setTargetParent}>
              <SelectTrigger className="w-full text-xs [&>span]:truncate">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={ROOT_PARENT}>
                  {t('admin.organizations.detail.rootUnit')}
                </SelectItem>
                {candidateParents.map((p) => (
                  <SelectItem key={p.id} value={String(p.id)}>
                    {`${p.name} (${p.code})`}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {impact && (
            <div className="space-y-2.5 rounded-xl border border-border bg-bg p-3.5 text-xs">
              <div className="flex items-center gap-2 font-semibold text-fg">
                <GitBranch className="size-4 text-primary" />
                <span>{t('admin.organizations.move.impactTitle')}</span>
              </div>

              <div className="space-y-1 text-2xs">
                <div className="text-muted">{t('admin.organizations.move.pathTransition')}</div>
                <div className="rounded bg-panel px-2.5 py-1.5 font-mono text-fg">
                  {`${impact.oldPath}  →  ${impact.newPath}`}
                </div>
              </div>

              <div className="flex flex-wrap gap-2">
                <span className="rounded-md bg-panel px-2.5 py-1 text-2xs font-medium text-fg-2">
                  {t('admin.organizations.move.affectedUnits', {
                    count: impact.affectedUnitCount,
                  })}
                </span>
                <span className="rounded-md bg-panel px-2.5 py-1 text-2xs font-medium text-fg-2">
                  {t('admin.organizations.move.affectedUsers', {
                    count: impact.affectedUserCount,
                  })}
                </span>
              </div>

              {impact.requiresPermissionScopeRefresh && (
                <div className="flex items-start gap-2 rounded-lg bg-warn-bg px-3 py-2 text-2xs text-warn-fg">
                  <AlertTriangle className="mt-0.5 size-3.5 shrink-0" />
                  <span>{t('admin.organizations.move.scopeRefreshWarn')}</span>
                </div>
              )}
            </div>
          )}
        </DialogBody>

        <DialogFooter>
          <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>
            {t('admin.organizations.actions.cancel')}
          </Button>
          <Button
            type="button"
            variant="primary"
            disabled={isPending || !unit}
            onClick={() => runMove(undefined)}
          >
            {t('admin.organizations.move.confirmBtn')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};
