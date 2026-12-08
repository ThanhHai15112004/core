import React, { useState } from 'react';
import { CalendarClock, Download, Play } from 'lucide-react';
import { toast } from 'sonner';
import { useAppMutation } from '@core/data';
import { useLocale } from '@core/i18n/index';
import { formatNumber } from '@core/lib/format';
import {
  Badge,
  Button,
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  Input,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@core/ui/primitives';
import {
  adminDataHubApi,
  type ReportDefinitionItem,
  type ReportExecutionResult,
} from '../../services/admin-data-hub.api';
import {
  EXPORT_FORMAT_OPTIONS,
  REPORT_FORMAT_NONE,
  REPORT_FREQUENCY_OPTIONS,
  dataSourceTone,
} from './data-hub-helpers';

/** Dialog chạy báo cáo trực tiếp hoặc xuất tệp theo định dạng. */
export const RunReportDialog: React.FC<{
  open: boolean;
  report: ReportDefinitionItem;
  onOpenChange: (open: boolean) => void;
  onExecuted: () => void;
}> = ({ open, report, onOpenChange, onExecuted }) => {
  const { t, locale } = useLocale();
  const [formatValue, setFormatValue] = useState(REPORT_FORMAT_NONE);
  const [forceRefresh, setForceRefresh] = useState(false);
  const [preferReplica, setPreferReplica] = useState(report.supportsReadReplica);
  const [result, setResult] = useState<ReportExecutionResult | null>(null);

  const { mutate: executeRun, isPending } = useAppMutation({
    mutationFn: () =>
      adminDataHubApi.runReport({
        reportCode: report.code,
        ...(formatValue !== REPORT_FORMAT_NONE
          ? { format: formatValue as 'xlsx' | 'csv' | 'pdf' }
          : {}),
        forceRefresh,
        preferReplica,
      }),
    success: false,
    onSuccess: (res) => {
      setResult(res);
      onExecuted();
    },
  });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Play className="size-4 text-primary" />
            <span>{t('admin.dataHub.reports.runDialog.title', { name: report.name })}</span>
          </DialogTitle>
          <DialogDescription>{t('admin.dataHub.reports.runDialog.description')}</DialogDescription>
        </DialogHeader>

        <DialogBody className="space-y-3">
          <div>
            <label className="mb-1.5 block text-xs font-medium text-fg">
              {t('admin.dataHub.reports.runDialog.formatLabel')}
            </label>
            <Select value={formatValue} onValueChange={setFormatValue}>
              <SelectTrigger className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={REPORT_FORMAT_NONE}>
                  {t('admin.dataHub.reports.runDialog.jsonOnly')}
                </SelectItem>
                {report.supportedFormats.map((fmt) => (
                  <SelectItem key={fmt} value={fmt}>
                    {fmt.toUpperCase()}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-2 rounded-lg border border-border bg-surface-subtle/40 p-3 text-xs">
            <label className="flex items-center gap-2 text-fg">
              <input
                type="checkbox"
                checked={forceRefresh}
                onChange={(e) => setForceRefresh(e.target.checked)}
                className="size-3.5 rounded border-border accent-primary"
              />
              <span>{t('admin.dataHub.reports.runDialog.forceRefresh')}</span>
            </label>
            {report.supportsReadReplica && (
              <label className="flex items-center gap-2 text-fg">
                <input
                  type="checkbox"
                  checked={preferReplica}
                  onChange={(e) => setPreferReplica(e.target.checked)}
                  className="size-3.5 rounded border-border accent-primary"
                />
                <span>{t('admin.dataHub.reports.runDialog.preferReplica')}</span>
              </label>
            )}
          </div>

          <div className="flex justify-end">
            <Button type="button" size="sm" disabled={isPending} onClick={() => executeRun()}>
              {isPending
                ? t('admin.dataHub.reports.runDialog.running')
                : t('admin.dataHub.reports.runDialog.submit')}
            </Button>
          </div>

          {result && (
            <div className="space-y-3 rounded-lg border border-border bg-surface-subtle/50 p-3 text-xs">
              <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                <div>
                  <div className="text-[11px] text-muted">
                    {t('admin.dataHub.reports.runDialog.totalRecords')}
                  </div>
                  <div className="mt-0.5 font-mono font-semibold text-fg">
                    {formatNumber(result.totalRecords, locale)}
                  </div>
                </div>
                <div>
                  <div className="text-[11px] text-muted">
                    {t('admin.dataHub.reports.runDialog.durationMs')}
                  </div>
                  <div className="mt-0.5 font-mono font-semibold text-fg">
                    {`${formatNumber(result.durationMs ?? 0, locale)} ms`}
                  </div>
                </div>
                <div>
                  <div className="text-[11px] text-muted">
                    {t('admin.dataHub.reports.runDialog.dataSource')}
                  </div>
                  <div className="mt-0.5">
                    <Badge variant="soft" tone={dataSourceTone(result.dataSourceUsed)}>
                      {t(`admin.dataHub.dataSources.${result.dataSourceUsed}`)}
                    </Badge>
                  </div>
                </div>
                <div>
                  <div className="text-[11px] text-muted">
                    {t('admin.dataHub.reports.runDialog.cacheHit')}
                  </div>
                  <div className="mt-0.5 font-medium text-fg">
                    {result.cacheHit
                      ? t('admin.dataHub.reports.runDialog.yes')
                      : t('admin.dataHub.reports.runDialog.no')}
                  </div>
                </div>
              </div>

              {result.downloadToken && (
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() =>
                    void adminDataHubApi.downloadReportByToken(result.downloadToken ?? '')
                  }
                >
                  <Download className="mr-1.5 size-3.5" />
                  {t('admin.dataHub.reports.runDialog.downloadFile')}
                </Button>
              )}
            </div>
          )}
        </DialogBody>

        <DialogFooter>
          <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>
            {t('admin.dataHub.common.close')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};

/** Dialog tạo lịch gửi báo cáo định kỳ. */
export const CreateReportScheduleDialog: React.FC<{
  open: boolean;
  reports: readonly ReportDefinitionItem[];
  onOpenChange: (open: boolean) => void;
  onCreated: () => void;
}> = ({ open, reports, onOpenChange, onCreated }) => {
  const { t } = useLocale();
  const [reportCode, setReportCode] = useState(reports[0]?.code ?? 'users.summary_dashboard');
  const [name, setName] = useState('');
  const [frequency, setFrequency] = useState<'DAILY' | 'WEEKLY' | 'MONTHLY'>('DAILY');
  const [format, setFormat] = useState<'xlsx' | 'csv' | 'pdf'>('xlsx');
  const [hour, setHour] = useState('8');
  const [minute, setMinute] = useState('0');
  const [emailsCsv, setEmailsCsv] = useState('');

  const { mutate: runCreate, isPending } = useAppMutation({
    mutationFn: () => {
      const recipientEmails = emailsCsv
        .split(',')
        .map((e) => e.trim())
        .filter(Boolean);
      return adminDataHubApi.createReportSchedule({
        reportCode,
        name: name.trim(),
        frequency,
        format,
        hour: Math.min(23, Math.max(0, Number(hour) || 0)),
        minute: Math.min(59, Math.max(0, Number(minute) || 0)),
        channels: recipientEmails.length > 0 ? ['EMAIL', 'IN_APP'] : ['IN_APP'],
        recipientEmails,
      });
    },
    success: false,
    onSuccess: () => {
      toast.success(t('admin.dataHub.reports.toast.scheduleCreated'));
      onOpenChange(false);
      onCreated();
    },
  });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <CalendarClock className="size-4 text-primary" />
            <span>{t('admin.dataHub.reports.scheduleDialog.title')}</span>
          </DialogTitle>
          <DialogDescription>
            {t('admin.dataHub.reports.scheduleDialog.description')}
          </DialogDescription>
        </DialogHeader>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (name.trim().length >= 2 && !isPending) runCreate();
          }}
        >
          <DialogBody className="space-y-3">
            <div>
              <label className="mb-1.5 block text-xs font-medium text-fg">
                {t('admin.dataHub.reports.scheduleDialog.reportLabel')}
              </label>
              <Select value={reportCode} onValueChange={setReportCode}>
                <SelectTrigger className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {reports.map((rep) => (
                    <SelectItem key={rep.code} value={rep.code}>
                      {rep.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-medium text-fg">
                {t('admin.dataHub.reports.scheduleDialog.nameLabel')}
              </label>
              <Input
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder={t('admin.dataHub.reports.scheduleDialog.namePlaceholder')}
                required
              />
            </div>

            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <div>
                <label className="mb-1.5 block text-xs font-medium text-fg">
                  {t('admin.dataHub.reports.scheduleDialog.frequencyLabel')}
                </label>
                <Select
                  value={frequency}
                  onValueChange={(v) => setFrequency(v as 'DAILY' | 'WEEKLY' | 'MONTHLY')}
                >
                  <SelectTrigger className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {REPORT_FREQUENCY_OPTIONS.map((opt) => (
                      <SelectItem key={opt} value={opt}>
                        {t(`admin.dataHub.frequencies.${opt}`)}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-medium text-fg">
                  {t('admin.dataHub.reports.scheduleDialog.formatLabel')}
                </label>
                <Select
                  value={format}
                  onValueChange={(v) => setFormat(v as 'xlsx' | 'csv' | 'pdf')}
                >
                  <SelectTrigger className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {EXPORT_FORMAT_OPTIONS.map((fmt) => (
                      <SelectItem key={fmt} value={fmt}>
                        {fmt.toUpperCase()}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-medium text-fg">
                  {t('admin.dataHub.reports.scheduleDialog.hourLabel')}
                </label>
                <Input type="number" min={0} max={23} value={hour} onChange={(e) => setHour(e.target.value)} />
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-medium text-fg">
                  {t('admin.dataHub.reports.scheduleDialog.minuteLabel')}
                </label>
                <Input
                  type="number"
                  min={0}
                  max={59}
                  value={minute}
                  onChange={(e) => setMinute(e.target.value)}
                />
              </div>
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-medium text-fg">
                {t('admin.dataHub.reports.scheduleDialog.emailsLabel')}
              </label>
              <Input
                value={emailsCsv}
                onChange={(e) => setEmailsCsv(e.target.value)}
                placeholder={t('admin.dataHub.reports.scheduleDialog.emailsPlaceholder')}
              />
            </div>
          </DialogBody>

          <DialogFooter>
            <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>
              {t('admin.dataHub.common.close')}
            </Button>
            <Button type="submit" disabled={name.trim().length < 2 || isPending}>
              {isPending
                ? t('admin.dataHub.reports.scheduleDialog.saving')
                : t('admin.dataHub.reports.scheduleDialog.submit')}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
};
