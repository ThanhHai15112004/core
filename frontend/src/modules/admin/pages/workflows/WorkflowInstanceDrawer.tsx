import React, { useState } from 'react';
import { ArrowRight, CheckCircle2, Clock, GitBranch, History, RotateCcw, Send, UserCheck, XCircle } from 'lucide-react';
import { toast } from 'sonner';
import { useAppMutation, useLiveQuery } from '@core/data';
import { useLocale } from '@core/i18n/index';
import { cn } from '@core/lib/cn';
import { RelativeTime } from '@core/ui/blocks';
import {
  Badge,
  Button,
  Input,
  Sheet,
  SheetContent,
  SheetDescription,
  SheetTitle,
} from '@core/ui/primitives';
import { useAdminAuth } from '../../context/admin-auth-context';
import {
  adminWorkflowsApi,
  type WorkflowInstanceDetail,
} from '../../services/admin-workflows.api';
import { statusTone } from './workflow-helpers';

type DrawerTab = 'overview' | 'approvals' | 'history';

const DrawerBody: React.FC<{
  detail: WorkflowInstanceDetail;
  onUpdated: () => void;
}> = ({ detail, onUpdated }) => {
  const { t } = useLocale();
  const { isSuperAdmin, hasPermission } = useAdminAuth();
  const canExecute = isSuperAdmin || hasPermission('workflows.execute');
  const canCancel = isSuperAdmin || hasPermission('workflows.cancel');
  const canDecide = isSuperAdmin || hasPermission('approvals.decide');
  const canDelegate = isSuperAdmin || hasPermission('approvals.delegate');

  const [activeTab, setActiveTab] = useState<DrawerTab>('overview');
  const [transitionReason, setTransitionReason] = useState('');
  const [cancelReason, setCancelReason] = useState('');
  const [decisionComment, setDecisionComment] = useState('');
  const [delegateUserId, setDelegateUserId] = useState('');
  const [delegateReason, setDelegateReason] = useState('');

  const { mutate: runTransition, isPending: isTransitioning } = useAppMutation({
    mutationFn: (transitionCode: string) =>
      adminWorkflowsApi.executeTransition(detail.id, {
        transitionCode,
        reason: transitionReason.trim() || null,
      }),
    success: false,
    onSuccess: (_res, code) => {
      toast.success(t('admin.workflows.toast.transitioned', { code }));
      setTransitionReason('');
      onUpdated();
    },
  });

  const { mutate: runCancel, isPending: isCancelling } = useAppMutation({
    mutationFn: () =>
      adminWorkflowsApi.cancelInstance(detail.id, {
        reason: cancelReason.trim(),
        action: 'CANCEL',
      }),
    success: false,
    onSuccess: () => {
      toast.success(t('admin.workflows.toast.cancelled'));
      setCancelReason('');
      onUpdated();
    },
  });

  const { mutate: runDecision, isPending: isDeciding } = useAppMutation({
    mutationFn: (decision: 'APPROVED' | 'REJECTED' | 'RETURNED') =>
      adminWorkflowsApi.decideApproval(detail.id, {
        decision,
        comment: decisionComment.trim() || null,
      }),
    success: false,
    onSuccess: () => {
      toast.success(t('admin.workflows.toast.decided'));
      setDecisionComment('');
      onUpdated();
    },
  });

  const { mutate: runDelegate, isPending: isDelegating } = useAppMutation({
    mutationFn: (toUserId: number) =>
      adminWorkflowsApi.delegateApproval(detail.id, {
        toUserId,
        reason: delegateReason.trim() || null,
      }),
    success: false,
    onSuccess: (_res, toUserId) => {
      toast.success(t('admin.workflows.toast.delegatedStep', { userId: toUserId }));
      setDelegateUserId('');
      setDelegateReason('');
      onUpdated();
    },
  });

  const handleDecisionClick = (decision: 'APPROVED' | 'REJECTED' | 'RETURNED') => {
    if ((decision === 'REJECTED' || decision === 'RETURNED') && decisionComment.trim().length < 2) {
      toast.error(t('admin.workflows.drawer.commentRequired'));
      return;
    }
    runDecision(decision);
  };

  const handleDelegateSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const uid = Number(delegateUserId);
    if (!Number.isInteger(uid) || uid < 1) {
      toast.error(t('admin.workflows.drawer.invalidUserId'));
      return;
    }
    runDelegate(uid);
  };

  const innerTabs: ReadonlyArray<{ id: DrawerTab; label: string }> = [
    { id: 'overview', label: t('admin.workflows.drawer.tabOverview') },
    {
      id: 'approvals',
      label: t('admin.workflows.drawer.tabApprovals', { count: detail.approvalSteps.length }),
    },
    {
      id: 'history',
      label: t('admin.workflows.drawer.tabHistory', { count: detail.histories.length }),
    },
  ];

  const isRunning = detail.statusName === 'RUNNING';

  return (
    <div className="flex flex-1 flex-col overflow-hidden text-xs">
      <div className="flex items-center gap-4 border-b border-border px-6 pt-2">
        {innerTabs.map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setActiveTab(tab.id)}
            className={cn(
              'border-b-2 pb-2.5 text-xs font-medium transition-colors',
              activeTab === tab.id
                ? 'border-primary font-semibold text-fg'
                : 'border-transparent text-muted hover:text-fg',
            )}
          >
            {tab.label}
          </button>
        ))}
      </div>

      <div className="flex-1 space-y-4 overflow-y-auto px-6 py-5">
        {activeTab === 'overview' && (
          <>
            <div className="grid grid-cols-1 gap-3 rounded-xl border border-border bg-bg p-3.5 sm:grid-cols-2">
              <div>
                <div className="text-2xs text-muted">{t('admin.workflows.drawer.metaWorkflow')}</div>
                <div className="mt-0.5 font-mono font-medium text-fg">
                  {`${detail.workflowCode} v${detail.workflowVersion}`}
                </div>
              </div>
              <div>
                <div className="text-2xs text-muted">{t('admin.workflows.drawer.metaEntity')}</div>
                <div className="mt-0.5 font-mono text-fg-2">
                  {`${detail.entityType} #${detail.entityId}`}
                </div>
              </div>
              <div>
                <div className="text-2xs text-muted">{t('admin.workflows.drawer.metaState')}</div>
                <div className="mt-1 flex flex-wrap items-center gap-1.5">
                  <Badge size="xs" tone="info">
                    {detail.currentStateName || detail.currentStateCode}
                  </Badge>
                  <Badge size="xs" tone={statusTone(detail.statusName)}>
                    {t(`admin.workflows.statuses.${detail.statusName}`)}
                  </Badge>
                </div>
              </div>
              <div>
                <div className="text-2xs text-muted">
                  {t('admin.workflows.drawer.metaInitiator')}
                </div>
                <div className="mt-0.5 text-fg-2">
                  {detail.initiatorFullName ||
                    (detail.initiatorUserId ? `#${detail.initiatorUserId}` : '—')}
                </div>
              </div>
              {detail.dueAt && (
                <div>
                  <div className="text-2xs text-muted">{t('admin.workflows.drawer.metaDueAt')}</div>
                  <div className="mt-0.5 flex items-center gap-1.5 text-fg-2">
                    <RelativeTime value={detail.dueAt} />
                    {detail.isOverdue && (
                      <Badge size="xs" tone="crit">
                        {t('admin.workflows.instances.overdueBadge')}
                      </Badge>
                    )}
                  </div>
                </div>
              )}
              {detail.cancelReason && (
                <div className="sm:col-span-2">
                  <div className="text-2xs text-muted">
                    {t('admin.workflows.drawer.metaCancelReason')}
                  </div>
                  <div className="mt-0.5 text-warn">{detail.cancelReason}</div>
                </div>
              )}
            </div>

            {isRunning && (
              <div className="space-y-3 rounded-xl border border-border bg-bg p-3.5">
                <div className="font-semibold text-fg">
                  {t('admin.workflows.drawer.transitionsTitle')}
                </div>
                {canExecute && detail.availableTransitions.length > 0 && (
                  <Input
                    value={transitionReason}
                    onChange={(e) => setTransitionReason(e.target.value)}
                    placeholder={t('admin.workflows.drawer.reasonPlaceholder')}
                    className="h-8 text-xs"
                  />
                )}
                {detail.availableTransitions.length === 0 ? (
                  <div className="text-muted">{t('admin.workflows.drawer.transitionsEmpty')}</div>
                ) : (
                  <div className="space-y-2">
                    {detail.availableTransitions.map((tr) => (
                      <div
                        key={tr.code}
                        className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border bg-panel p-2.5"
                      >
                        <div className="space-y-0.5">
                          <div className="flex items-center gap-1.5 font-medium text-fg">
                            <span>{tr.name}</span>
                            <ArrowRight className="size-3 text-muted" />
                            <span className="font-mono text-2xs text-muted">{tr.toStateCode}</span>
                          </div>
                          {!tr.allowed && tr.blockedReasons.length > 0 && (
                            <div className="text-2xs text-warn">{tr.blockedReasons.join(' · ')}</div>
                          )}
                        </div>
                        {canExecute && (
                          <Button
                            type="button"
                            variant={tr.allowed ? 'primary' : 'outline'}
                            size="xs"
                            disabled={!tr.allowed || isTransitioning}
                            onClick={() => runTransition(tr.code)}
                          >
                            <Send />
                            <span>{tr.name}</span>
                          </Button>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {isRunning && canCancel && (
              <div className="space-y-2 rounded-xl border border-border bg-bg p-3.5">
                <div className="font-semibold text-fg">
                  {t('admin.workflows.drawer.cancelSectionTitle')}
                </div>
                <div className="flex gap-2">
                  <Input
                    value={cancelReason}
                    onChange={(e) => setCancelReason(e.target.value)}
                    placeholder={t('admin.workflows.drawer.cancelReasonPlaceholder')}
                    className="h-8 flex-1 text-xs"
                  />
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={isCancelling}
                    onClick={() => {
                      if (cancelReason.trim().length < 2) {
                        toast.error(t('admin.workflows.drawer.cancelReasonRequired'));
                        return;
                      }
                      runCancel(undefined);
                    }}
                  >
                    {t('admin.workflows.actions.cancelInstance')}
                  </Button>
                </div>
              </div>
            )}
          </>
        )}

        {activeTab === 'approvals' && (
          <>
            <div className="space-y-2.5">
              {detail.approvalSteps.length === 0 ? (
                <div className="py-10 text-center text-muted">
                  {t('admin.workflows.drawer.approvalsEmpty')}
                </div>
              ) : (
                detail.approvalSteps.map((step) => (
                  <div
                    key={step.id}
                    className="space-y-1.5 rounded-xl border border-border bg-bg p-3.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-2xs font-medium text-fg">
                        {t('admin.workflows.drawer.stepOrderLabel', {
                          order: step.stepOrder,
                          mode: step.approvalMode,
                        })}
                      </span>
                      <Badge size="xs" tone={statusTone(step.decision)}>
                        {step.decision}
                      </Badge>
                    </div>
                    <div className="text-fg-2">
                      {step.approverFullName ||
                        step.approverUsername ||
                        step.approverRoleCode ||
                        (step.approverUserId ? `#${step.approverUserId}` : '—')}
                    </div>
                    {step.comment && (
                      <div className="rounded bg-panel px-2.5 py-1.5 text-2xs text-muted">
                        {step.comment}
                      </div>
                    )}
                    {step.decidedAt && (
                      <RelativeTime value={step.decidedAt} className="block text-2xs text-muted" />
                    )}
                  </div>
                ))
              )}
            </div>

            {isRunning && canDecide && detail.approvalSteps.length > 0 && (
              <div className="space-y-3 rounded-xl border border-border bg-bg p-3.5">
                <div className="font-semibold text-fg">
                  {t('admin.workflows.drawer.decideTitle')}
                </div>
                <Input
                  value={decisionComment}
                  onChange={(e) => setDecisionComment(e.target.value)}
                  placeholder={t('admin.workflows.drawer.commentLabel')}
                  className="h-8 text-xs"
                />
                <div className="flex flex-wrap gap-2">
                  <Button
                    type="button"
                    variant="primary"
                    size="sm"
                    disabled={isDeciding}
                    onClick={() => handleDecisionClick('APPROVED')}
                  >
                    <CheckCircle2 />
                    <span>{t('admin.workflows.actions.approve')}</span>
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={isDeciding}
                    onClick={() => handleDecisionClick('RETURNED')}
                  >
                    <RotateCcw />
                    <span>{t('admin.workflows.actions.returnStep')}</span>
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={isDeciding}
                    onClick={() => handleDecisionClick('REJECTED')}
                  >
                    <XCircle />
                    <span>{t('admin.workflows.actions.reject')}</span>
                  </Button>
                </div>
              </div>
            )}

            {isRunning && canDelegate && detail.approvalSteps.length > 0 && (
              <form
                onSubmit={handleDelegateSubmit}
                className="space-y-2.5 rounded-xl border border-border bg-bg p-3.5"
              >
                <div className="flex items-center gap-1.5 font-semibold text-fg">
                  <UserCheck className="size-3.5 text-primary" />
                  <span>{t('admin.workflows.drawer.quickDelegateTitle')}</span>
                </div>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  <Input
                    type="number"
                    min={1}
                    value={delegateUserId}
                    onChange={(e) => setDelegateUserId(e.target.value)}
                    placeholder={t('admin.workflows.drawer.toUserIdLabel')}
                    className="h-8 text-xs"
                  />
                  <Input
                    value={delegateReason}
                    onChange={(e) => setDelegateReason(e.target.value)}
                    placeholder={t('admin.workflows.drawer.reasonPlaceholder')}
                    className="h-8 text-xs"
                  />
                </div>
                <Button type="submit" variant="outline" size="sm" disabled={isDelegating}>
                  <span>{t('admin.workflows.actions.delegateStep')}</span>
                </Button>
              </form>
            )}
          </>
        )}

        {activeTab === 'history' && (
          <div className="space-y-2.5">
            {detail.histories.length === 0 ? (
              <div className="py-10 text-center text-muted">
                {t('admin.workflows.drawer.historyEmpty')}
              </div>
            ) : (
              detail.histories.map((item) => (
                <div
                  key={item.id}
                  className="space-y-1.5 rounded-xl border border-border bg-bg p-3.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5">
                      <History className="size-3.5 text-primary" />
                      <Badge size="xs">{item.actionType}</Badge>
                    </div>
                    <RelativeTime value={item.createdAt} className="text-2xs text-muted" />
                  </div>
                  <div className="font-mono text-2xs text-fg-2">
                    {`${item.fromStateCode ?? 'START'} → ${item.toStateCode}`}
                  </div>
                  <div className="text-2xs text-muted">
                    {`${item.actorFullName || item.actorUsername || '—'}${item.reason ? ` · ${item.reason}` : ''}`}
                  </div>
                </div>
              ))
            )}
          </div>
        )}
      </div>
    </div>
  );
};

export const WorkflowInstanceDrawer: React.FC<{
  instanceId: number | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onMutated: () => void;
}> = ({ instanceId, open, onOpenChange, onMutated }) => {
  const { data: detail, refetch } = useLiveQuery(
    ['admin', 'workflows', 'instance', instanceId ?? 0],
    () => adminWorkflowsApi.getInstanceById(instanceId!),
    { enabled: open && instanceId !== null, keepPrevious: false },
  );

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent className="flex w-full flex-col gap-0 bg-panel p-0 sm:max-w-[640px]">
        <div className="border-b border-border px-6 py-4 pr-12">
          <div className="flex items-center gap-2">
            {detail?.isOverdue ? (
              <Clock className="size-4 text-crit" />
            ) : (
              <GitBranch className="size-4 text-primary" />
            )}
            <SheetTitle className="truncate text-base font-semibold text-fg">
              {detail?.title ?? ''}
            </SheetTitle>
          </div>
          <SheetDescription className="mt-0.5 font-mono text-xs text-muted">
            {detail ? `#${detail.id} · ${detail.workflowCode}` : ''}
          </SheetDescription>
        </div>
        {detail && (
          <DrawerBody
            key={`${detail.id}-${detail.updatedAt}`}
            detail={detail}
            onUpdated={() => {
              void refetch();
              onMutated();
            }}
          />
        )}
      </SheetContent>
    </Sheet>
  );
};
