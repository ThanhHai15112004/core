import React, { useEffect, useState } from 'react';
import { CalendarClock, CheckCircle2, XCircle } from 'lucide-react';
import { useLiveQuery } from '@core/data';
import { useFormat } from '@core/hooks/useFormat';
import { useLocale } from '@core/i18n/index';
import {
  Badge,
  Button,
  Input,
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@core/ui/primitives';
import { PanelState, RelativeTime } from '@core/ui/blocks';
import { SCHEDULER_OPS_KEYS, schedulerOpsApi } from '../../services/scheduler-ops.api';

const CRON_PRESETS = ['*/5 * * * *', '0 * * * *', '0 2 * * *', '0 0 * * 1'] as const;

interface CronInspectorPopoverProps {
  defaultTimezone?: string | null;
}

export const CronInspectorPopover: React.FC<CronInspectorPopoverProps> = ({
  defaultTimezone,
}) => {
  const { t } = useLocale();
  const f = useFormat();

  const [open, setOpen] = useState(false);
  const [expression, setExpression] = useState('*/5 * * * *');
  const [timezone, setTimezone] = useState(defaultTimezone ?? '');
  const [debouncedExpr, setDebouncedExpr] = useState(expression);
  const [debouncedTz, setDebouncedTz] = useState(timezone);

  useEffect(() => {
    const id = setTimeout(() => {
      setDebouncedExpr(expression.trim());
      setDebouncedTz(timezone.trim());
    }, 250);
    return () => clearTimeout(id);
  }, [expression, timezone]);

  const query = useLiveQuery(
    SCHEDULER_OPS_KEYS.cron(debouncedExpr, debouncedTz || null),
    () => schedulerOpsApi.inspectCron(debouncedExpr, debouncedTz || null),
    { tier: 'static', enabled: open && debouncedExpr.length > 0 },
  );

  const result = query.data;

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button size="xs" variant="secondary">
          <CalendarClock className="size-3.5" />
          <span>{t('mon.scheduler.header.cronInspectorBtn')}</span>
        </Button>
      </PopoverTrigger>
      <PopoverContent
        align="end"
        className="w-[380px] max-w-[calc(100vw-2rem)] rounded-xl border-border bg-panel p-4 shadow-lg"
      >
        <div className="flex flex-col gap-3">
          <div>
            <div className="text-sm font-semibold text-fg">
              {t('mon.scheduler.cronInspector.title')}
            </div>
            <div className="text-xs text-muted">
              {t('mon.scheduler.cronInspector.subtitle')}
            </div>
          </div>

          <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
            <div className="sm:col-span-2">
              <label
                htmlFor="cron-inspector-expr"
                className="mb-1 block text-2xs font-semibold uppercase tracking-wide text-muted"
              >
                {t('mon.scheduler.cronInspector.exprLabel')}
              </label>
              <Input
                id="cron-inspector-expr"
                value={expression}
                onChange={(e) => setExpression(e.target.value)}
                placeholder={t('mon.scheduler.cronInspector.exprPlaceholder')}
                className="h-8 font-mono text-xs"
              />
            </div>

            <div>
              <label
                htmlFor="cron-inspector-tz"
                className="mb-1 block text-2xs font-semibold uppercase tracking-wide text-muted"
              >
                {t('mon.scheduler.cronInspector.tzLabel')}
              </label>
              <Input
                id="cron-inspector-tz"
                value={timezone}
                onChange={(e) => setTimezone(e.target.value)}
                placeholder={defaultTimezone ?? t('mon.scheduler.cronInspector.tzPlaceholder')}
                className="h-8 font-mono text-xs"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-2xs text-muted">
              {t('mon.scheduler.cronInspector.presetsLabel')}
            </span>
            {CRON_PRESETS.map((preset) => (
              <button
                key={preset}
                type="button"
                onClick={() => setExpression(preset)}
                className="rounded-md border border-border bg-panel-2 px-1.5 py-0.5 font-mono text-2xs text-fg-2 transition-colors hover:border-primary/60 hover:text-fg"
              >
                {preset}
              </button>
            ))}
          </div>

          {!debouncedExpr ? (
            <div className="rounded-lg border border-border bg-panel-2/50 p-3 text-xs text-muted">
              {t('mon.scheduler.cronInspector.emptyPrompt')}
            </div>
          ) : query.isPending && !result ? (
            <PanelState status="loading" skeleton="rows" compact />
          ) : query.isError ? (
            <PanelState status="error" error={query.error} compact onRetry={() => void query.refetch()} />
          ) : result ? (
            <div className="flex flex-col gap-2.5 rounded-xl border border-border bg-panel-2/60 p-3 text-xs">
              <div className="flex items-center justify-between gap-2">
                <Badge tone={result.valid ? 'ok' : 'crit'} size="xs">
                  {result.valid ? (
                    <CheckCircle2 className="size-3" />
                  ) : (
                    <XCircle className="size-3" />
                  )}
                  <span>
                    {t(
                      result.valid
                        ? 'mon.scheduler.cronInspector.validBadge'
                        : 'mon.scheduler.cronInspector.invalidBadge',
                    )}
                  </span>
                </Badge>
                <span className="font-mono text-2xs text-muted">
                  {`${result.timezone} (${result.utcOffset})`}
                </span>
              </div>

              {result.valid ? (
                <>
                  {result.description && (
                    <div className="text-xs text-fg">
                      <span className="mr-1.5 text-muted">
                        {t('mon.scheduler.cronInspector.descriptionLabel')}
                      </span>
                      <span className="font-medium">{result.description}</span>
                    </div>
                  )}
                  <div>
                    <div className="mb-1 text-2xs font-semibold uppercase tracking-wide text-muted">
                      {t('mon.scheduler.cronInspector.nextRunsTitle')}
                    </div>
                    <ul className="divide-y divide-border/50 rounded-lg border border-border bg-panel">
                      {result.next.map((iso, idx) => (
                        <li
                          key={`${iso}-${idx}`}
                          className="flex items-center justify-between gap-2 px-2.5 py-1.5 font-mono text-2xs tabular-nums"
                        >
                          <span className="text-fg">{f.dateTime(iso, true, result.timezone)}</span>
                          <RelativeTime value={iso} className="text-muted" />
                        </li>
                      ))}
                    </ul>
                  </div>
                </>
              ) : (
                <div className="font-mono text-xs text-crit-fg">{result.error}</div>
              )}
            </div>
          ) : null}
        </div>
      </PopoverContent>
    </Popover>
  );
};
