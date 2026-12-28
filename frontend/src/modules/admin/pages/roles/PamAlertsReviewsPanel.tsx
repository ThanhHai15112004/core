import React, { useState } from 'react';
import { BellRing, Check, ClipboardCheck, Plus, X } from 'lucide-react';
import { useAppMutation, useLiveQuery } from '@core/data';
import { useLocale } from '@core/i18n/index';
import { RelativeTime } from '@core/ui/blocks';
import {
  Button,
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  Input,
  Sheet,
  SheetContent,
  SheetDescription,
  SheetTitle,
  toast,
  Table,
  TableHeader,
  TableBody,
  TableRow,
  TableHead,
  TableCell,
} from '@core/ui/primitives';
import { useAdminAuth } from '../../context/admin-auth-context';
import { adminRolesApi } from '../../services/admin-roles.api';
import { PamStatusPill } from './role-badges';

interface PamAlertsReviewsPanelProps {
  stepUpToken: string;
  onChanged: () => void;
}

export const PamAlertsReviewsPanel: React.FC<PamAlertsReviewsPanelProps> = ({
  stepUpToken,
  onChanged,
}) => {
  const { t } = useLocale();
  const { hasPermission } = useAdminAuth();
  const canManage = hasPermission('privileged-access.manage');

  const [createOpen, setCreateOpen] = useState(false);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [dueDays, setDueDays] = useState('14');
  const [selectedReviewId, setSelectedReviewId] = useState<number | null>(null);

  const { data: alerts, refetch: refetchAlerts } = useLiveQuery(
    ['admin', 'roles', 'pam-alerts'],
    () => adminRolesApi.listAlerts(),
  );

  const { data: reviews, refetch: refetchReviews } = useLiveQuery(
    ['admin', 'roles', 'pam-reviews'],
    () => adminRolesApi.listReviews(),
  );

  const { data: reviewDetail, refetch: refetchDetail } = useLiveQuery(
    ['admin', 'roles', 'pam-review-detail', selectedReviewId],
    () => adminRolesApi.getReviewDetail(selectedReviewId!),
    { enabled: selectedReviewId !== null, keepPrevious: false },
  );

  const { mutate: ackAlert } = useAppMutation({
    mutationFn: (id: number) =>
      adminRolesApi.acknowledgeAlert(id, undefined, stepUpToken || undefined),
    success: false,
    onSuccess: () => {
      toast.success(t('admin.roles.toast.alertAcked'));
      void refetchAlerts();
      onChanged();
    },
  });

  const { mutate: createReview, isPending: creatingReview } = useAppMutation({
    mutationFn: () =>
      adminRolesApi.createReview(
        {
          title: title.trim(),
          ...(description.trim() ? { description: description.trim() } : {}),
          dueDays: Math.max(1, Number(dueDays) || 14),
        },
        stepUpToken || undefined,
      ),
    success: false,
    onSuccess: (created) => {
      toast.success(t('admin.roles.toast.reviewCreated'));
      setCreateOpen(false);
      setTitle('');
      setDescription('');
      setSelectedReviewId(created.id);
      void refetchReviews();
      onChanged();
    },
  });

  const { mutate: decideItem, isPending: deciding } = useAppMutation({
    mutationFn: ({ itemId, decision }: { itemId: number; decision: 'KEEP' | 'REVOKE' }) =>
      adminRolesApi.decideReviewItem(
        selectedReviewId!,
        itemId,
        { decision },
        stepUpToken || undefined,
      ),
    success: false,
    onSuccess: () => {
      toast.success(t('admin.roles.toast.reviewDecided'));
      void refetchDetail();
      void refetchReviews();
      onChanged();
    },
  });

  const { mutate: closeCampaign, isPending: closing } = useAppMutation({
    mutationFn: () =>
      adminRolesApi.closeReview(selectedReviewId!, stepUpToken || undefined),
    success: false,
    onSuccess: () => {
      toast.success(t('admin.roles.toast.reviewClosed'));
      void refetchDetail();
      void refetchReviews();
      onChanged();
    },
  });

  const alertList = alerts ?? [];
  const reviewList = reviews ?? [];

  return (
    <div className="space-y-5">
      {/* Alerts Table */}
      <div className="space-y-2.5">
        <div className="flex items-center gap-2 text-xs font-semibold text-fg">
          <BellRing className="size-4 text-warn-fg" />
          <span>{t('admin.roles.pam.alerts.title')}</span>
        </div>

        <div className="overflow-x-auto rounded-2xl border border-border bg-panel">
          <Table className="w-full border-collapse text-left text-xs">
            <TableHeader>
              <TableRow className="border-b border-border bg-bg text-muted">
                <TableHead className="px-3 py-2.5">{t('admin.roles.pam.alerts.event')}</TableHead>
                <TableHead className="px-3 py-2.5">{t('admin.roles.pam.alerts.actor')}</TableHead>
                <TableHead className="px-3 py-2.5">{t('admin.roles.pam.alerts.target')}</TableHead>
                <TableHead className="px-3 py-2.5">{t('admin.roles.pam.alerts.time')}</TableHead>
                <TableHead className="px-3 py-2.5 text-right" />
              </TableRow>
            </TableHeader>
            <TableBody className="divide-y divide-border">
              {alertList.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={5} className="py-8 text-center text-xs text-muted">
                    {t('admin.roles.pam.alerts.empty')}
                  </TableCell>
                </TableRow>
              ) : (
                alertList.map((a) => (
                  <TableRow key={a.id} className="hover:bg-panel-2">
                    <TableCell className="px-3 py-2.5">
                      <div className="font-medium text-fg">{a.eventType}</div>
                      <div className="truncate text-2xs text-muted">{a.action}</div>
                    </TableCell>
                    <TableCell className="px-3 py-2.5 text-fg-2">
                      {a.actorUsername || a.actorUserId || '—'}
                    </TableCell>
                    <TableCell className="px-3 py-2.5 font-mono text-2xs text-fg">
                      {a.targetCode || '—'}
                    </TableCell>
                    <TableCell className="px-3 py-2.5 whitespace-nowrap text-muted">
                      <RelativeTime value={a.createdAt} />
                    </TableCell>
                    <TableCell className="px-3 py-2.5 text-right whitespace-nowrap">
                      {a.acknowledgedAt ? (
                        <span className="rounded-full bg-pastel-mint-bg px-2 py-0.5 text-2xs font-medium text-pastel-mint-fg">
                          {t('admin.roles.pam.alerts.acked')}
                        </span>
                      ) : canManage ? (
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          className="h-7 px-2 text-2xs"
                          onClick={() => ackAlert(a.id)}
                        >
                          {t('admin.roles.pam.alerts.ack')}
                        </Button>
                      ) : null}
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </div>
      </div>

      {/* Periodic Reviews */}
      <div className="space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-xs font-semibold text-fg">
            <ClipboardCheck className="size-4 text-primary" />
            <span>{t('admin.roles.pam.reviews.title')}</span>
          </div>
          {canManage && (
            <Button type="button" variant="default" size="sm" onClick={() => setCreateOpen(true)}>
              <Plus />
              <span>{t('admin.roles.pam.reviews.createBtn')}</span>
            </Button>
          )}
        </div>

        <div className="overflow-x-auto rounded-2xl border border-border bg-panel">
          <Table className="w-full border-collapse text-left text-xs">
            <TableHeader>
              <TableRow className="border-b border-border bg-bg text-muted">
                <TableHead className="px-3 py-2.5">{t('admin.roles.pam.reviews.code')}</TableHead>
                <TableHead className="px-3 py-2.5">{t('admin.roles.pam.reviews.progress')}</TableHead>
                <TableHead className="px-3 py-2.5">{t('admin.roles.pam.reviews.due')}</TableHead>
                <TableHead className="px-3 py-2.5">{t('admin.roles.pam.reviews.status')}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody className="divide-y divide-border">
              {reviewList.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={4} className="py-8 text-center text-xs text-muted">
                    {t('admin.roles.pam.reviews.empty')}
                  </TableCell>
                </TableRow>
              ) : (
                reviewList.map((rev) => (
                  <TableRow
                    key={rev.id}
                    onClick={() => setSelectedReviewId(rev.id)}
                    className="cursor-pointer hover:bg-panel-2"
                  >
                    <TableCell className="px-3 py-2.5">
                      <div className="font-semibold text-fg">{rev.title}</div>
                      <div className="font-mono text-2xs text-muted">{rev.reviewCode}</div>
                    </TableCell>
                    <TableCell className="px-3 py-2.5 font-mono text-2xs tabular-nums text-fg-2">
                      {`${rev.decidedItems}/${rev.totalItems}`}
                    </TableCell>
                    <TableCell className="px-3 py-2.5 whitespace-nowrap text-muted">
                      <RelativeTime value={rev.dueAt} />
                    </TableCell>
                    <TableCell className="px-3 py-2.5">
                      <PamStatusPill statusName={rev.statusName} />
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </div>
      </div>

      {/* Create Review Dialog */}
      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent className="max-w-md bg-panel">
          <DialogHeader>
            <DialogTitle>{t('admin.roles.pam.reviews.createTitle')}</DialogTitle>
            <DialogDescription>{t('admin.roles.pam.reviews.createDesc')}</DialogDescription>
          </DialogHeader>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!title.trim()) return;
              createReview(undefined);
            }}
          >
            <DialogBody className="space-y-3">
              <div className="space-y-1">
                <label className="text-xs font-medium text-fg-2">
                  {t('admin.roles.pam.reviews.reviewTitle')}
                </label>
                <Input required value={title} onChange={(e) => setTitle(e.target.value)} />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-medium text-fg-2">
                  {t('admin.roles.pam.reviews.dueDays')}
                </label>
                <Input
                  type="number"
                  min={1}
                  value={dueDays}
                  onChange={(e) => setDueDays(e.target.value)}
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-medium text-fg-2">
                  {t('admin.roles.form.description')}
                </label>
                <Input value={description} onChange={(e) => setDescription(e.target.value)} />
              </div>
            </DialogBody>
            <DialogFooter>
              <Button type="button" variant="ghost" onClick={() => setCreateOpen(false)}>
                {t('admin.roles.actions.cancel')}
              </Button>
              <Button type="submit" variant="default" disabled={creatingReview}>
                {t('admin.roles.pam.reviews.createBtn')}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Review Detail Sheet */}
      <Sheet
        open={selectedReviewId !== null}
        onOpenChange={(open) => {
          if (!open) setSelectedReviewId(null);
        }}
      >
        <SheetContent className="flex w-full flex-col gap-0 bg-panel p-0 sm:max-w-[680px]">
          <div className="flex items-start justify-between gap-3 border-b border-border px-6 py-4 pr-12">
            <div>
              <SheetTitle className="text-base font-semibold text-fg">
                {reviewDetail?.title ?? t('admin.roles.pam.reviews.detailTitle')}
              </SheetTitle>
              <SheetDescription className="mt-0.5 font-mono text-xs text-muted">
                {reviewDetail?.reviewCode ?? ''}
              </SheetDescription>
            </div>
            {canManage && reviewDetail?.statusName === 'OPEN' && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={closing}
                onClick={() => closeCampaign(undefined)}
              >
                {t('admin.roles.pam.reviews.closeCampaign')}
              </Button>
            )}
          </div>

          <div className="flex-1 space-y-2.5 overflow-y-auto px-6 py-4">
            {(reviewDetail?.items ?? []).map((item) => (
              <div
                key={item.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-bg p-3 text-xs"
              >
                <div className="min-w-0">
                  <div className="font-semibold text-fg">{item.username}</div>
                  <div className="font-mono text-2xs text-muted">
                    {`${item.grantSource} · ${item.targetCode}`}
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <PamStatusPill statusName={item.decisionName} />
                  {canManage && reviewDetail?.statusName === 'OPEN' && (
                    <>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        className="h-7 px-2 text-2xs"
                        disabled={deciding}
                        onClick={() => decideItem({ itemId: item.id, decision: 'KEEP' })}
                      >
                        <Check className="size-3 text-ok-fg" />
                        <span>{t('admin.roles.pam.reviews.keep')}</span>
                      </Button>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        className="h-7 px-2 text-2xs text-crit-fg"
                        disabled={deciding}
                        onClick={() => decideItem({ itemId: item.id, decision: 'REVOKE' })}
                      >
                        <X className="size-3" />
                        <span>{t('admin.roles.pam.reviews.revoke')}</span>
                      </Button>
                    </>
                  )}
                </div>
              </div>
            ))}
          </div>
        </SheetContent>
      </Sheet>
    </div>
  );
};
