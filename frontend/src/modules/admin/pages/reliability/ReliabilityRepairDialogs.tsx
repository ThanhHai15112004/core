import React, { useEffect, useState } from 'react';
import { AlertTriangle, CheckCircle2, Play, ShieldCheck, Wrench } from 'lucide-react';
import { toast } from 'sonner';
import { useAppMutation, useLiveQuery } from '@core/data';
import { useLocale } from '@core/i18n/index';
import {
  Badge,
  Button,
  Dialog,
  DialogBody,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  Input,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Sheet,
  SheetContent,
  SheetDescription,
  SheetTitle,
  Textarea,
} from '@core/ui/primitives';
import {
  adminReliabilityApi,
  type DataRepairHandlerMetadata,
  type DataRepairPreviewOutcome,
  type ReconciliationDiscrepancyItem,
} from '../../services/admin-reliability.api';
import {
  discrepancyStatusTone,
  getDiscrepancyStatusLabel,
  getDiscrepancyTypeLabel,
  getRepairModeLabel,
  getRepairStatusLabel,
  getSeverityLabel,
  parseJsonObject,
  repairStatusTone,
  severityTone,
} from './reliability-helpers';

/** Drawer xem chi tiết sai lệch đối soát & cập nhật trạng thái xử lý. */
export const DiscrepancyDetailDrawer: React.FC<{
  item: ReconciliationDiscrepancyItem | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  canManage: boolean;
  onUpdated: () => void;
}> = ({ item, open, onOpenChange, canManage, onUpdated }) => {
  const { t } = useLocale();
  const [nextStatus, setNextStatus] = useState('RESOLVED');
  const [note, setNote] = useState('');

  useEffect(() => {
    if (!open) return;
    setNextStatus('RESOLVED');
    setNote('');
  }, [open, item?.id]);

  const { mutate: runUpdate, isPending } = useAppMutation({
    mutationFn: () => {
      if (!item) throw new Error('NO_ITEM');
      return adminReliabilityApi.updateDiscrepancyStatus(item.id, nextStatus, note.trim());
    },
    success: false,
    onSuccess: () => {
      toast.success(t('admin.reliability.repairs.toasts.discrepancyUpdated'));
      setNote('');
      onUpdated();
      onOpenChange(false);
    },
  });

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="right" className="w-full overflow-y-auto sm:max-w-xl">
        <SheetTitle className="flex items-center gap-2 text-base font-semibold">
          <AlertTriangle className="size-4 text-warn" />
          <span>{item?.discrepancyCode ?? t('admin.reliability.repairs.discrepancies.drawer.title')}</span>
        </SheetTitle>
        <SheetDescription className="mt-1 font-mono text-xs text-muted">
          {item?.recordKey}
        </SheetDescription>

        {item && (
          <div className="mt-4 space-y-4 text-xs">
            <div className="flex flex-wrap items-center gap-1.5">
              <Badge tone="info" variant="outline">
                {getDiscrepancyTypeLabel(t, item.discrepancyTypeName)}
              </Badge>
              <Badge tone={severityTone(item.severityName)} variant="soft">
                {getSeverityLabel(t, item.severityName)}
              </Badge>
              <Badge tone={discrepancyStatusTone(item.statusName)} variant="soft">
                {getDiscrepancyStatusLabel(t, item.statusName)}
              </Badge>
            </div>

            <div>
              <div className="mb-1 font-medium text-fg">
                {t('admin.reliability.repairs.discrepancies.drawer.internalSnapshot')}
              </div>
              <pre className="max-h-40 overflow-auto rounded-lg border border-border bg-surface-subtle p-2.5 font-mono text-[11px]">
                {JSON.stringify(item.internalSnapshot ?? null, null, 2)}
              </pre>
            </div>

            <div>
              <div className="mb-1 font-medium text-fg">
                {t('admin.reliability.repairs.discrepancies.drawer.externalSnapshot')}
              </div>
              <pre className="max-h-40 overflow-auto rounded-lg border border-border bg-surface-subtle p-2.5 font-mono text-[11px]">
                {JSON.stringify(item.externalSnapshot ?? null, null, 2)}
              </pre>
            </div>

            {canManage && (
              <div className="space-y-2.5 rounded-xl border border-border bg-surface-subtle p-3">
                <div className="font-semibold text-fg">
                  {t('admin.reliability.repairs.discrepancies.drawer.updateStatusTitle')}
                </div>
                <Select value={nextStatus} onValueChange={setNextStatus}>
                  <SelectTrigger className="h-8 bg-surface text-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {['OPEN', 'RESOLVED', 'IGNORED'].map((st) => (
                      <SelectItem key={st} value={st}>
                        {getDiscrepancyStatusLabel(t, st)}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <Input
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder={t('admin.reliability.repairs.discrepancies.drawer.notePlaceholder')}
                  className="h-8 bg-surface text-xs"
                />
                <Button
                  size="sm"
                  disabled={isPending || note.trim().length < 3}
                  onClick={() => runUpdate()}
                  className="h-8 text-xs"
                >
                  {t('admin.reliability.repairs.discrepancies.drawer.submitStatus')}
                </Button>
              </div>
            )}
          </div>
        )}
      </SheetContent>
    </Sheet>
  );
};

/** Dialog đề xuất sửa dữ liệu kèm Dry-Run preview. */
export const ProposeRepairDialog: React.FC<{
  open: boolean;
  onOpenChange: (open: boolean) => void;
  handlers: readonly DataRepairHandlerMetadata[];
  onProposed: () => void;
}> = ({ open, onOpenChange, handlers, onProposed }) => {
  const { t } = useLocale();
  const [handlerCode, setHandlerCode] = useState('');
  const [actionMode, setActionMode] = useState('');
  const [targetEntityType, setTargetEntityType] = useState('');
  const [targetEntityId, setTargetEntityId] = useState('');
  const [reason, setReason] = useState('');
  const [payloadJson, setPayloadJson] = useState('{}');
  const [preview, setPreview] = useState<DataRepairPreviewOutcome | null>(null);
  const [jsonError, setJsonError] = useState<string | null>(null);

  const supportedModes = handlers.find((h) => h.code === handlerCode)?.supportedModes ?? [];

  /** Chọn handler và chọn sẵn chế độ sửa đầu tiên mà handler đó hỗ trợ. */
  const selectHandler = (code: string) => {
    setHandlerCode(code);
    setActionMode(handlers.find((h) => h.code === code)?.supportedModes[0] ?? '');
  };

  // Kết quả chạy thử chỉ đúng với lựa chọn lúc chạy, nên đổi lựa chọn thì bỏ kết quả cũ
  useEffect(() => {
    setPreview(null);
  }, [handlerCode, actionMode, targetEntityType, targetEntityId, payloadJson]);

  useEffect(() => {
    if (!open) return;
    setHandlerCode(handlers[0]?.code ?? '');
    setActionMode(handlers[0]?.supportedModes[0] ?? '');
    setTargetEntityType('');
    setTargetEntityId('');
    setReason('');
    setPayloadJson('{}');
    setPreview(null);
    setJsonError(null);
  }, [open, handlers]);

  const { mutate: runDryRun, isPending: previewing } = useAppMutation({
    mutationFn: () => {
      const parsed = parseJsonObject(payloadJson);
      if (!parsed) {
        setJsonError(t('admin.reliability.common.jsonInvalid'));
        throw new Error('INVALID_JSON');
      }
      setJsonError(null);
      return adminReliabilityApi.previewRepair({
        handlerCode,
        actionMode,
        ...(targetEntityType.trim() ? { targetEntityType: targetEntityType.trim() } : {}),
        ...(targetEntityId.trim() ? { targetEntityId: targetEntityId.trim() } : {}),
        reason: reason.trim(),
        payload: parsed,
      });
    },
    success: false,
    onSuccess: (res) => {
      setPreview(res);
    },
  });

  const { mutate: runPropose, isPending: proposing } = useAppMutation({
    mutationFn: () => {
      const parsed = parseJsonObject(payloadJson);
      if (!parsed) {
        setJsonError(t('admin.reliability.common.jsonInvalid'));
        throw new Error('INVALID_JSON');
      }
      setJsonError(null);
      return adminReliabilityApi.proposeRepair({
        handlerCode,
        actionMode,
        ...(targetEntityType.trim() ? { targetEntityType: targetEntityType.trim() } : {}),
        ...(targetEntityId.trim() ? { targetEntityId: targetEntityId.trim() } : {}),
        reason: reason.trim(),
        payload: parsed,
      });
    },
    success: false,
    onSuccess: () => {
      toast.success(t('admin.reliability.repairs.toasts.repairProposed'));
      onProposed();
      onOpenChange(false);
    },
  });

  const canAct = Boolean(handlerCode) && reason.trim().length >= 3;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>{t('admin.reliability.repairs.repairsPanel.proposeDialog.title')}</DialogTitle>
        </DialogHeader>

        <DialogBody className="space-y-3">
          <div>
            <label className="mb-1 block text-xs font-medium text-fg">
              {t('admin.reliability.repairs.repairsPanel.proposeDialog.handlerCode')}
            </label>
            <Select value={handlerCode} onValueChange={selectHandler}>
              <SelectTrigger className="h-9 text-xs">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {handlers.map((h) => (
                  <SelectItem key={h.code} value={h.code}>
                    {h.name} ({h.code})
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-fg">
              {t('admin.reliability.repairs.repairsPanel.proposeDialog.actionMode')}
            </label>
            <Select value={actionMode} onValueChange={setActionMode}>
              <SelectTrigger className="h-9 text-xs">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {supportedModes.map((mode) => (
                  <SelectItem key={mode} value={mode}>
                    {getRepairModeLabel(t, mode)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium text-fg">
                {t('admin.reliability.repairs.repairsPanel.proposeDialog.targetEntityType')}
              </label>
              <Input
                value={targetEntityType}
                onChange={(e) => setTargetEntityType(e.target.value)}
                className="h-9 font-mono text-xs"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-fg">
                {t('admin.reliability.repairs.repairsPanel.proposeDialog.targetEntityId')}
              </label>
              <Input
                value={targetEntityId}
                onChange={(e) => setTargetEntityId(e.target.value)}
                className="h-9 font-mono text-xs"
              />
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-fg">
              {t('admin.reliability.repairs.repairsPanel.proposeDialog.reason')}
            </label>
            <Input
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              className="h-9 text-xs"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-fg">
              {t('admin.reliability.repairs.repairsPanel.proposeDialog.payloadJson')}
            </label>
            <Textarea
              rows={3}
              value={payloadJson}
              onChange={(e) => setPayloadJson(e.target.value)}
              placeholder={'{}'}
              className="font-mono text-xs"
            />
          </div>

          {jsonError && <p className="text-xs font-medium text-crit">{jsonError}</p>}

          {preview && (
            <div className="rounded-lg border border-border bg-surface-subtle p-2.5 text-xs">
              {t('admin.reliability.repairs.repairsPanel.proposeDialog.dryRunResult', {
                count: preview.affectedCount,
                summary: preview.summary,
              })}
            </div>
          )}
        </DialogBody>

        <DialogFooter>
          <Button variant="outline" size="sm" onClick={() => onOpenChange(false)}>
            {t('admin.reliability.common.cancel')}
          </Button>
          <Button
            variant="outline"
            size="sm"
            disabled={!canAct || previewing}
            onClick={() => runDryRun()}
          >
            {t('admin.reliability.repairs.repairsPanel.proposeDialog.dryRunButton')}
          </Button>
          <Button
            size="sm"
            disabled={!canAct || proposing}
            onClick={() => runPropose()}
          >
            {t('admin.reliability.repairs.repairsPanel.proposeDialog.submit')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};

/** Drawer xem chi tiết yêu cầu sửa dữ liệu + Maker-Checker (Approve / Reject / Apply). */
export const DataRepairDetailDrawer: React.FC<{
  repairId: number | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  canApprove: boolean;
  canExecute: boolean;
  onChanged: () => void;
}> = ({ repairId, open, onOpenChange, canApprove, canExecute, onChanged }) => {
  const { t } = useLocale();
  const [note, setNote] = useState('');
  const id = repairId ?? 0;

  const { data: detail, refetch } = useLiveQuery(
    ['admin', 'reliability', 'repair-detail', id],
    () => adminReliabilityApi.getRepairById(id),
    { enabled: open && id > 0 },
  );

  useEffect(() => {
    if (!open) setNote('');
  }, [open, id]);

  const { mutate: runApprove, isPending: approving } = useAppMutation({
    mutationFn: () => adminReliabilityApi.approveRepair(id, note.trim() || undefined),
    success: false,
    onSuccess: () => {
      toast.success(t('admin.reliability.repairs.toasts.repairApproved'));
      void refetch();
      onChanged();
    },
  });

  const { mutate: runReject, isPending: rejecting } = useAppMutation({
    mutationFn: () => adminReliabilityApi.rejectRepair(id, note.trim() || undefined),
    success: false,
    onSuccess: () => {
      toast.success(t('admin.reliability.repairs.toasts.repairRejected'));
      void refetch();
      onChanged();
    },
  });

  const { mutate: runApply, isPending: applying } = useAppMutation({
    mutationFn: () => adminReliabilityApi.applyRepair(id),
    success: false,
    onSuccess: () => {
      toast.success(t('admin.reliability.repairs.toasts.repairApplied'));
      void refetch();
      onChanged();
    },
  });

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="right" className="w-full overflow-y-auto sm:max-w-xl">
        <SheetTitle className="flex items-center gap-2 text-base font-semibold">
          <Wrench className="size-4 text-primary" />
          <span>{detail?.repairCode ?? t('admin.reliability.repairs.repairsPanel.drawer.title')}</span>
        </SheetTitle>
        <SheetDescription className="mt-1 font-mono text-xs text-muted">
          {detail?.handlerCode} · {detail?.targetEntityType}:{detail?.targetEntityId}
        </SheetDescription>

        {detail && (
          <div className="mt-4 space-y-4 text-xs">
            <div className="flex flex-wrap items-center gap-1.5">
              <Badge tone={repairStatusTone(detail.statusName)} variant="soft">
                {getRepairStatusLabel(t, detail.statusName)}
              </Badge>
              <Badge tone="info" variant="outline">
                {getRepairModeLabel(t, detail.actionMode)}
              </Badge>
              {detail.isSensitive && (
                <Badge tone="warn" variant="outline">
                  {t('admin.reliability.repairs.repairsPanel.sensitiveBadge')}
                </Badge>
              )}
            </div>

            <div className="rounded-lg border border-border p-2.5">
              <div className="text-[11px] text-muted">
                {t('admin.reliability.repairs.repairsPanel.drawer.reason')}
              </div>
              <div className="mt-0.5 text-fg">{detail.reason}</div>
            </div>

            {(detail.beforeSnapshot || detail.afterSnapshot) && (
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                <div>
                  <div className="mb-1 font-medium text-fg">
                    {t('admin.reliability.repairs.repairsPanel.drawer.beforeLabel')}
                  </div>
                  <pre className="max-h-40 overflow-auto rounded-lg border border-border bg-surface-subtle p-2 font-mono text-[11px]">
                    {JSON.stringify(detail.beforeSnapshot ?? null, null, 2)}
                  </pre>
                </div>
                <div>
                  <div className="mb-1 font-medium text-fg">
                    {t('admin.reliability.repairs.repairsPanel.drawer.afterLabel')}
                  </div>
                  <pre className="max-h-40 overflow-auto rounded-lg border border-border bg-surface-subtle p-2 font-mono text-[11px]">
                    {JSON.stringify(detail.afterSnapshot ?? null, null, 2)}
                  </pre>
                </div>
              </div>
            )}

            {(detail.statusName === 'PENDING_APPROVAL' || detail.statusName === 'APPROVED' || detail.statusName === 'DRAFT') && (
              <div className="space-y-2.5 rounded-xl border border-border bg-surface-subtle p-3">
                <div className="flex items-center gap-1.5 font-semibold text-fg">
                  <ShieldCheck className="size-3.5 text-primary" />
                  <span>{t('admin.reliability.repairs.repairsPanel.drawer.actionsTitle')}</span>
                </div>
                <Input
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder={t('admin.reliability.repairs.repairsPanel.drawer.notePlaceholder')}
                  className="h-8 bg-surface text-xs"
                />
                <div className="flex flex-wrap items-center gap-2">
                  {canApprove && detail.statusName === 'PENDING_APPROVAL' && (
                    <>
                      <Button
                        size="sm"
                        disabled={approving}
                        onClick={() => runApprove()}
                        className="h-8 gap-1 text-xs"
                      >
                        <CheckCircle2 className="size-3.5" />
                        <span>
                          {t('admin.reliability.repairs.repairsPanel.drawer.approveButton')}
                        </span>
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={rejecting}
                        onClick={() => runReject()}
                        className="h-8 text-xs text-crit"
                      >
                        {t('admin.reliability.repairs.repairsPanel.drawer.rejectButton')}
                      </Button>
                    </>
                  )}
                  {canExecute &&
                    (detail.statusName === 'APPROVED' ||
                      (!detail.isSensitive && detail.statusName === 'DRAFT')) && (
                      <Button
                        size="sm"
                        disabled={applying}
                        onClick={() => runApply()}
                        className="h-8 gap-1 text-xs"
                      >
                        <Play className="size-3.5" />
                        <span>
                          {t('admin.reliability.repairs.repairsPanel.drawer.applyButton')}
                        </span>
                      </Button>
                    )}
                </div>
              </div>
            )}
          </div>
        )}
      </SheetContent>
    </Sheet>
  );
};
