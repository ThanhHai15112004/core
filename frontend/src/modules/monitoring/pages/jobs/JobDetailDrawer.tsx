import React, { useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  ArrowUpRight,
  Clock,
  Eye,
  FileSearch,
  Lock,
  RotateCw,
  Trash2,
  XCircle,
} from 'lucide-react';
import { useAppMutation, useLiveQuery } from '@core/data';
import { useFormat } from '@core/hooks/useFormat';
import { useLocale } from '@core/i18n/index';
import { NO_VALUE } from '@core/lib/format';
import { Badge, Button, Hint } from '@core/ui/primitives';
import {
  CodeBlock,
  CopyButton,
  DetailSection,
  DetailSheet,
  JsonView,
  KeyValueGrid,
  LevelBadge,
  PanelState,
  Timeline,
  Truncate,
  UsageBar,
  type DetailTab,
  type TimelineItem,
} from '@core/ui/blocks';
import { useMonitoring } from '../../context/monitoring-context';
import { JOBS_OPS_KEYS, jobsOpsApi } from '../../services/jobs-ops.api';
import type {
  ActionStateDto,
  JobDetailDto,
  JobPayloadDto,
  JobTarget,
} from '../../types/jobs-ops.types';
import type { CancelJobTarget, RemoveJobTarget } from './JobActionDialogs';
import {
  attemptResultTone,
  computeStepGapMs,
  diagnosisTone,
  jobPriorityTone,
  jobStatusTone,
  lifecycleStepTone,
  toLogLevel,
} from './jobs-format';

interface JobDetailDrawerProps {
  target: JobTarget | null;
  open: boolean;
  retrying: boolean;
  cancelling: boolean;
  removing: boolean;
  onOpenChange: (open: boolean) => void;
  onSelectTarget: (target: JobTarget) => void;
  onRetry: (detail: JobDetailDto) => void;
  onRequestCancel: (target: CancelJobTarget) => void;
  onRequestRemove: (target: RemoveJobTarget) => void;
}

const ActionButtonWithReason: React.FC<{
  state: ActionStateDto;
  busy: boolean;
  variant: 'default' | 'secondary' | 'destructive';
  icon: React.ReactNode;
  label: string;
  onClick: () => void;
}> = ({ state, busy, variant, icon, label, onClick }) => {
  const { t } = useLocale();
  const disabled = !state.allowed || busy;
  const btn = (
    <Button size="xs" variant={variant} disabled={disabled} onClick={onClick}>
      {icon}
      <span>{label}</span>
    </Button>
  );

  if (!state.allowed && state.reason) {
    const key = `mon.jobs.drawer.actionReasons.${state.reason}`;
    const msg = t(key);
    return <Hint content={msg === key ? state.reason : msg}>{btn}</Hint>;
  }
  return btn;
};

const JobDetailContent: React.FC<{
  detail: JobDetailDto;
  onClose: () => void;
  onSelectTarget: (target: JobTarget) => void;
  tab: string;
}> = ({ detail, onClose, onSelectTarget, tab }) => {
  const { t } = useLocale();
  const f = useFormat();
  const { navigate } = useMonitoring();
  const [loadedPayload, setLoadedPayload] = useState<JobPayloadDto | null>(null);

  const payloadMut = useAppMutation({
    mutationFn: () => jobsOpsApi.getPayload(detail.job.id, detail.job.queue),
    success: false,
    error: t('mon.jobs.drawer.payloadTab.loadError'),
    onSuccess: (res) => setLoadedPayload(res),
  });

  const timelineItems = useMemo<TimelineItem[]>(() => {
    const list = detail.lifecycle;
    return list.map((step, idx) => {
      const prev = idx > 0 ? list[idx - 1] : null;
      const gapMs = prev ? computeStepGapMs(prev.at, step.at) : null;
      const meta = [
        step.attempt !== null
          ? t('mon.jobs.drawer.lifecycleStepMeta.attempt', { attempt: step.attempt })
          : null,
        step.runtime,
        step.instance,
        step.queue ? t('mon.jobs.drawer.lifecycleStepMeta.queue', { queue: step.queue }) : null,
        step.delayMs !== null
          ? t('mon.jobs.drawer.lifecycleStepMeta.delay', { delay: f.duration(step.delayMs) })
          : null,
        step.actor ? t('mon.jobs.drawer.lifecycleStepMeta.actor', { actor: step.actor }) : null,
      ].filter(Boolean);

      return {
        id: `${step.kind}-${step.at ?? idx}-${idx}`,
        tone: lifecycleStepTone(step.kind),
        time: step.at ? f.dateTime(step.at, true) : NO_VALUE,
        gap: gapMs ? f.duration(gapMs) : undefined,
        current: step.current,
        title: t(`mon.jobs.drawer.lifecycleKinds.${step.kind}`),
        detail:
          meta.length > 0 || step.error ? (
            <div className="flex flex-col gap-0.5">
              {meta.length > 0 && <span className="font-mono text-2xs">{meta.join(' · ')}</span>}
              {step.error && (
                <span className="font-mono text-2xs text-crit-fg">
                  {step.errorType ? `${step.errorType}: ${step.error}` : step.error}
                </span>
              )}
            </div>
          ) : undefined,
      };
    });
  }, [detail.lifecycle, f, t]);

  const { job, timing, correlation, handler, config, idempotency } = detail;

  if (tab === 'lifecycle') {
    return (
      <div className="flex flex-col gap-4">
        {/* Prominent Timing Diagnosis */}
        {timing.diagnosis && (
          <div className="flex flex-col gap-1.5 rounded-lg border border-warn-border bg-warn-bg px-3.5 py-2.5 text-xs">
            <div className="flex items-center gap-2">
              <Badge tone={diagnosisTone(timing.diagnosis)} size="xs">
                <Clock className="size-3" />
                <span>
                  {timing.diagnosis === 'wait'
                    ? t('mon.jobs.drawer.diagnosis.waitBadge')
                    : t('mon.jobs.drawer.diagnosis.processingBadge')}
                </span>
              </Badge>
            </div>
            <p className="text-fg-2">
              {timing.diagnosis === 'wait'
                ? t('mon.jobs.drawer.diagnosis.waitDesc', {
                    wait: f.duration(timing.waitMs),
                    avgWait: f.duration(timing.queueAvgWaitMs),
                    deviation: timing.waitDeviationPercent ?? 0,
                  })
                : t('mon.jobs.drawer.diagnosis.processingDesc', {
                    proc: f.duration(timing.processingMs),
                    typical: f.duration(timing.typicalMs),
                  })}
            </p>
          </div>
        )}

        {job.status === 'stalled' && detail.stalled.heartbeatAgeSec !== null && (
          <div className="flex items-center gap-2 rounded-lg border border-crit-border bg-crit-bg px-3.5 py-2 text-xs text-crit-fg">
            <AlertTriangle className="size-4 shrink-0" />
            <span>
              {t('mon.jobs.drawer.diagnosis.stalledAlert', {
                sec: detail.stalled.heartbeatAgeSec,
              })}
            </span>
          </div>
        )}

        {detail.longRunning.detected && (
          <div className="flex items-center gap-2 rounded-lg border border-warn-border bg-warn-bg px-3.5 py-2 text-xs text-warn-fg">
            <Activity className="size-4 shrink-0" />
            <span>
              {t('mon.jobs.drawer.diagnosis.longRunningAlert', {
                duration: f.duration(detail.longRunning.runningMs),
              })}
            </span>
          </div>
        )}

        <DetailSection title={t('mon.jobs.drawer.timingSection')}>
          <KeyValueGrid
            columns={3}
            items={[
              {
                label: t('mon.jobs.drawer.timing.waitMs'),
                value: f.duration(timing.waitMs),
                mono: true,
              },
              {
                label: t('mon.jobs.drawer.timing.queueAvgWaitMs'),
                value: f.duration(timing.queueAvgWaitMs),
                mono: true,
              },
              {
                label: t('mon.jobs.drawer.timing.waitDeviation'),
                value:
                  timing.waitDeviationPercent !== null
                    ? `${timing.waitDeviationPercent > 0 ? '+' : ''}${timing.waitDeviationPercent}%`
                    : NO_VALUE,
                mono: true,
              },
              {
                label: t('mon.jobs.drawer.timing.processingMs'),
                value: f.duration(timing.processingMs),
                mono: true,
              },
              {
                label: t('mon.jobs.drawer.timing.typicalMs'),
                value: f.duration(timing.typicalMs),
                mono: true,
              },
              {
                label: t('mon.jobs.drawer.timing.totalMs'),
                value: f.duration(timing.totalMs),
                mono: true,
              },
            ]}
          />

          {job.progress && (
            <div className="mt-3 flex flex-col gap-2 rounded-md border border-border bg-panel-2/60 p-3">
              <div className="flex items-center justify-between text-xs">
                <span className="font-medium text-fg">
                  {job.progress.step
                    ? t('mon.jobs.drawer.timing.progress', { step: job.progress.step })
                    : t('mon.jobs.drawer.timing.progressFallback')}
                </span>
                <span className="font-mono tabular-nums text-muted">
                  {job.progress.percent !== null ? f.percent(job.progress.percent) : NO_VALUE}
                </span>
              </div>
              {job.progress.percent !== null && (
                <UsageBar percent={job.progress.percent} showValue={false} />
              )}
            </div>
          )}
        </DetailSection>

        <DetailSection
          title={t('mon.jobs.drawer.lifecycleSection')}
          hint={
            !detail.lifecycleAvailable ? t('mon.jobs.drawer.lifecyclePartialHint') : undefined
          }
        >
          <Timeline
            items={timelineItems}
            emptyMessage={t('mon.jobs.drawer.lifecycleEmpty')}
          />
        </DetailSection>

        <DetailSection title={t('mon.jobs.drawer.correlationSection')}>
          <KeyValueGrid
            columns={2}
            items={[
              {
                label: t('mon.jobs.drawer.correlation.source'),
                value: (
                  <span className="inline-flex flex-wrap items-center gap-1.5">
                    <Badge size="xs">
                      <span>{t(`mon.jobs.source.${detail.source.kind}`)}</span>
                    </Badge>
                    {detail.source.name && (
                      <span className="font-mono text-xs text-muted">{detail.source.name}</span>
                    )}
                  </span>
                ),
              },
              {
                label: t('mon.jobs.drawer.correlation.correlationId'),
                value: correlation.correlationId ? (
                  <span className="inline-flex items-center gap-1 font-mono text-xs">
                    <Truncate text={correlation.correlationId} lines={1} className="max-w-44" />
                    <CopyButton value={correlation.correlationId} size="xs" />
                  </span>
                ) : (
                  NO_VALUE
                ),
              },
              {
                label: t('mon.jobs.drawer.correlation.requestId'),
                value: correlation.requestId ?? NO_VALUE,
                mono: true,
              },
              {
                label: t('mon.jobs.drawer.correlation.messageId'),
                value: correlation.messageId,
                mono: true,
              },
              {
                label: t('mon.jobs.drawer.correlation.schedulerExecutionId'),
                value: correlation.schedulerExecutionId ? (
                  <span className="inline-flex items-center gap-1.5">
                    <span className="font-mono text-xs">{correlation.schedulerExecutionId}</span>
                    <Button
                      size="xs"
                      variant="ghost"
                      onClick={() => {
                        onClose();
                        navigate('scheduler');
                      }}
                    >
                      <span>{t('mon.jobs.drawer.inspectSchedulerBtn')}</span>
                      <ArrowUpRight className="size-3" />
                    </Button>
                  </span>
                ) : (
                  NO_VALUE
                ),
              },
              {
                label: t('mon.jobs.drawer.correlation.parentJobId'),
                value: correlation.parentJobId ? (
                  <Button
                    size="xs"
                    variant="secondary"
                    onClick={() =>
                      onSelectTarget({
                        id: correlation.parentJobId!,
                        queue: correlation.parentQueue,
                      })
                    }
                  >
                    <span className="font-mono">{correlation.parentJobId}</span>
                    <ArrowUpRight className="size-3" />
                  </Button>
                ) : (
                  NO_VALUE
                ),
              },
            ]}
          />
        </DetailSection>

        {detail.children.length > 0 && (
          <DetailSection
            title={t('mon.jobs.drawer.childrenSection', { count: detail.children.length })}
          >
            <div className="flex flex-wrap gap-1.5">
              {detail.children.map((c) => (
                <Button
                  key={`${c.queue}|${c.id}`}
                  size="xs"
                  variant="secondary"
                  onClick={() => onSelectTarget({ id: c.id, queue: c.queue })}
                >
                  <span className="font-mono">{c.type}</span>
                  <Badge tone={jobStatusTone(c.status)} size="xs">
                    <span>{t(`mon.jobs.jobStatus.${c.status}`)}</span>
                  </Badge>
                </Button>
              ))}
            </div>
          </DetailSection>
        )}

        <DetailSection title={t('mon.jobs.drawer.handlerConfigSection')}>
          <KeyValueGrid
            columns={2}
            items={[
              {
                label: t('mon.jobs.drawer.handlerConfig.processors'),
                value:
                  handler.processors.length > 0 ? handler.processors.join(', ') : NO_VALUE,
                mono: true,
              },
              {
                label: t('mon.jobs.drawer.handlerConfig.runtimes'),
                value: handler.runtimes.length > 0 ? handler.runtimes.join(', ') : NO_VALUE,
                mono: true,
              },
              {
                label: t('mon.jobs.drawer.handlerConfig.instances'),
                value: f.number(handler.instances),
                mono: true,
              },
              {
                label: t('mon.jobs.drawer.handlerConfig.attempts'),
                value: `${job.attempts} / ${config.maxAttempts}`,
                mono: true,
              },
              {
                label: t('mon.jobs.drawer.handlerConfig.backoff'),
                value: config.backoff
                  ? `${config.backoff.type} (${f.duration(config.backoff.delayMs)})`
                  : NO_VALUE,
                mono: true,
              },
              {
                label: t('mon.jobs.drawer.handlerConfig.priority'),
                value: (
                  <Badge tone={jobPriorityTone(config.priorityLevel)} size="xs">
                    <span>
                      {t(`mon.jobs.priority.${config.priorityLevel}`)} ({config.priority})
                    </span>
                  </Badge>
                ),
              },
              {
                label: t('mon.jobs.drawer.handlerConfig.lockDurationMs'),
                value: f.duration(config.lockDurationMs),
                mono: true,
              },
              {
                label: t('mon.jobs.drawer.handlerConfig.retention'),
                value: `${config.removeOnComplete ?? NO_VALUE} / ${config.removeOnFail ?? NO_VALUE}`,
                mono: true,
              },
              {
                label: t('mon.jobs.drawer.handlerConfig.idempotencyKey'),
                value: idempotency.key ?? NO_VALUE,
                mono: true,
              },
              {
                label: t('mon.jobs.drawer.handlerConfig.idempotencyProtection'),
                value: (
                  <Badge
                    tone={
                      idempotency.protection === 'enabled'
                        ? 'ok'
                        : idempotency.protection === 'disabled'
                          ? 'warn'
                          : undefined
                    }
                    size="xs"
                  >
                    <span>
                      {t(`mon.jobs.drawer.idempotencyState.${idempotency.protection}`)}
                    </span>
                  </Badge>
                ),
              },
            ]}
          />
        </DetailSection>
      </div>
    );
  }

  if (tab === 'attempts') {
    return (
      <div className="flex flex-col gap-4">
        {detail.failure && (
          <DetailSection title={t('mon.jobs.drawer.attemptsTab.failureSection')}>
            <div className="flex flex-col gap-2 rounded-lg border border-crit-border bg-crit-bg p-3">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-mono text-xs font-semibold text-crit-fg">
                  {detail.failure.type}
                </span>
                <Badge size="xs">
                  <span>
                    {t('mon.jobs.drawer.attemptsTab.attemptBadge', {
                      attempt: detail.failure.attempt,
                      max: detail.failure.maxAttempts,
                    })}
                  </span>
                </Badge>
                {detail.failure.retryable !== null && (
                  <Badge tone={detail.failure.retryable ? 'ok' : 'crit'} size="xs">
                    <span>
                      {detail.failure.retryable
                        ? t('mon.jobs.failures.retryableYes')
                        : t('mon.jobs.failures.retryableNo')}
                    </span>
                  </Badge>
                )}
                {detail.failure.dependency && (
                  <Badge tone="warn" size="xs">
                    <span className="font-mono">{detail.failure.dependency}</span>
                  </Badge>
                )}
              </div>
              {detail.failure.message && (
                <div className="break-words font-mono text-xs text-fg">
                  {detail.failure.message}
                </div>
              )}
              {detail.failure.stack && (
                <div className="mt-1">
                  <CodeBlock code={detail.failure.stack} wrap maxHeight={220} />
                </div>
              )}
            </div>
          </DetailSection>
        )}

        <DetailSection
          title={t('mon.jobs.drawer.attemptsTab.attemptsSection', {
            count: detail.attempts.length,
          })}
        >
          {detail.attempts.length === 0 ? (
            <div className="text-xs text-muted">
              {t('mon.jobs.drawer.attemptsTab.attemptsEmpty')}
            </div>
          ) : (
            <div className="flex flex-col gap-2.5">
              {detail.attempts.map((a) => (
                <div
                  key={a.attempt}
                  className="flex flex-col gap-1.5 rounded-lg border border-border bg-panel-2/60 p-3"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="font-mono text-xs font-semibold text-fg">
                        #{a.attempt}
                      </span>
                      <Badge tone={attemptResultTone(a.result)} size="xs">
                        <span>{t(`mon.jobs.drawer.attemptResult.${a.result}`)}</span>
                      </Badge>
                      {a.manual && (
                        <Badge tone="info" size="xs">
                          <span>{t('mon.jobs.drawer.attemptsTab.manualBadge')}</span>
                        </Badge>
                      )}
                      {a.retryable === false && (
                        <Badge tone="crit" size="xs">
                          <span>{t('mon.jobs.failures.retryableNo')}</span>
                        </Badge>
                      )}
                    </div>
                    <div className="flex items-center gap-2 font-mono text-2xs text-muted">
                      {a.durationMs !== null && <span>{f.duration(a.durationMs)}</span>}
                      {a.startedAt && <span>{f.dateTime(a.startedAt, true)}</span>}
                    </div>
                  </div>
                  {(a.runtime || a.instance || a.backoffMs !== null) && (
                    <div className="flex flex-wrap gap-2 font-mono text-2xs text-muted">
                      {a.runtime && <span>{a.runtime}</span>}
                      {a.instance && <span>{a.instance}</span>}
                      {a.backoffMs !== null && (
                        <span>
                          {t('mon.jobs.drawer.attemptsTab.backoffNote', {
                            backoff: f.duration(a.backoffMs),
                          })}
                        </span>
                      )}
                    </div>
                  )}
                  {a.error && (
                    <div className="break-words font-mono text-xs text-crit-fg">
                      {a.errorType ? `${a.errorType}: ${a.error}` : a.error}
                    </div>
                  )}
                  {a.stack && <CodeBlock code={a.stack} wrap maxHeight={180} />}
                </div>
              ))}
            </div>
          )}
        </DetailSection>

        {detail.jobLogs.length > 0 && (
          <DetailSection title={t('mon.jobs.drawer.attemptsTab.jobLogsSection')}>
            <CodeBlock code={detail.jobLogs.join('\n')} wrap maxHeight={240} />
          </DetailSection>
        )}

        <DetailSection
          title={t('mon.jobs.drawer.attemptsTab.relatedLogsSection')}
          actions={
            <div className="flex items-center gap-2">
              {detail.logsMatchedBy && (
                <Badge tone="info" size="xs">
                  <span>
                    {detail.logsMatchedBy === 'job'
                      ? t('mon.jobs.drawer.attemptsTab.matchedByJob')
                      : t('mon.jobs.drawer.attemptsTab.matchedByCorrelation')}
                  </span>
                </Badge>
              )}
              {(correlation.correlationId || job.id) && (
                <Button
                  size="xs"
                  variant="ghost"
                  onClick={() => {
                    onClose();
                    navigate('logs', {
                      ...(correlation.correlationId
                        ? { correlationId: correlation.correlationId }
                        : { search: job.id }),
                    });
                  }}
                >
                  <FileSearch className="size-3" />
                  <span>{t('mon.jobs.drawer.actions.openLogs')}</span>
                </Button>
              )}
            </div>
          }
        >
          {detail.logs.length === 0 ? (
            <div className="text-xs text-muted">
              {t('mon.jobs.drawer.attemptsTab.relatedLogsEmpty')}
            </div>
          ) : (
            <div className="flex max-h-72 flex-col divide-y divide-border overflow-y-auto rounded-md border border-border bg-panel-2/40">
              {detail.logs.map((l, idx) => (
                <div key={`${l.t}-${idx}`} className="flex items-start gap-2 px-3 py-2 text-xs">
                  <span className="shrink-0 font-mono text-2xs tabular-nums text-faint">
                    {f.dateTime(l.t, true)}
                  </span>
                  <LevelBadge level={toLogLevel(l.level)} />
                  {l.context && (
                    <span className="shrink-0 font-mono text-2xs text-info-fg">
                      {l.context}
                    </span>
                  )}
                  <span className="min-w-0 flex-1 break-words font-mono text-fg-2">
                    {l.message}
                  </span>
                </div>
              ))}
            </div>
          )}
        </DetailSection>
      </div>
    );
  }

  /* Payload & Result Tab */
  return (
    <div className="flex flex-col gap-4">
      <DetailSection title={t('mon.jobs.drawer.payloadTab.metaSection')}>
        <KeyValueGrid
          columns={2}
          items={[
            {
              label: t('mon.jobs.drawer.payloadTab.fields.sizeBytes'),
              value: f.bytes(detail.payload.sizeBytes),
              mono: true,
            },
            {
              label: t('mon.jobs.drawer.payloadTab.fields.contentType'),
              value: detail.payload.contentType,
              mono: true,
            },
            {
              label: t('mon.jobs.drawer.payloadTab.fields.schema'),
              value: detail.payload.schema ?? NO_VALUE,
              mono: true,
            },
            {
              label: t('mon.jobs.drawer.payloadTab.fields.fieldCount'),
              value: detail.payload.fields !== null ? f.number(detail.payload.fields) : NO_VALUE,
              mono: true,
            },
            {
              label: t('mon.jobs.drawer.payloadTab.fields.malformed'),
              value: (
                <Badge tone={detail.payload.malformed ? 'crit' : 'ok'} size="xs">
                  <span>
                    {detail.payload.malformed
                      ? t('mon.jobs.drawer.payloadTab.malformedYes')
                      : t('mon.jobs.drawer.payloadTab.malformedOk')}
                  </span>
                </Badge>
              ),
            },
            {
              label: t('mon.jobs.drawer.payloadTab.fields.index'),
              value:
                Object.keys(detail.payload.index).length > 0
                  ? Object.entries(detail.payload.index)
                      .map(([k, v]) => `${k}=${v}`)
                      .join(', ')
                  : NO_VALUE,
              mono: true,
            },
          ]}
        />
      </DetailSection>

      {/* CRITICAL: Audited payload MUST NOT auto-load on open! Explicit click only. */}
      <DetailSection title={t('mon.jobs.drawer.payloadTab.payloadSection')}>
        {!detail.actions.payload.allowed ? (
          <div className="flex items-start gap-2 rounded-lg border border-border bg-panel-2 px-3 py-2.5 text-xs text-muted">
            <Lock className="mt-0.5 size-4 shrink-0" />
            <span>
              {detail.actions.payload.reason
                ? t(`mon.jobs.drawer.actionReasons.${detail.actions.payload.reason}`)
                : t('mon.jobs.drawer.actionReasons.disabled')}
            </span>
          </div>
        ) : loadedPayload ? (
          <div className="flex flex-col gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <Badge tone="warn" size="xs">
                <span>{t('mon.jobs.drawer.payloadTab.redactedBadge')}</span>
              </Badge>
              {loadedPayload.malformed && (
                <Badge tone="crit" size="xs">
                  <span>{t('mon.jobs.drawer.payloadTab.malformedYes')}</span>
                </Badge>
              )}
            </div>
            <JsonView value={loadedPayload.payload} />
          </div>
        ) : (
          <div className="flex flex-col gap-3 rounded-xl border border-border bg-panel-2/60 p-3.5">
            <p className="text-xs text-muted">{t('mon.jobs.drawer.payloadTab.auditNotice')}</p>
            <div>
              <Button
                size="sm"
                variant="secondary"
                disabled={payloadMut.isPending}
                onClick={() => payloadMut.mutate()}
              >
                <Eye className="size-3.5" />
                <span>
                  {payloadMut.isPending
                    ? t('mon.jobs.drawer.payloadTab.loadingBtn')
                    : t('mon.jobs.drawer.payloadTab.loadBtn')}
                </span>
              </Button>
            </div>
          </div>
        )}
      </DetailSection>

      <DetailSection title={t('mon.jobs.drawer.payloadTab.resultSection')}>
        {!detail.result ? (
          <div className="text-xs text-muted">
            {t('mon.jobs.drawer.payloadTab.resultEmpty')}
          </div>
        ) : detail.result.truncated ? (
          <div className="rounded-lg border border-warn-border bg-warn-bg px-3 py-2 text-xs text-warn-fg">
            {t('mon.jobs.drawer.payloadTab.resultTruncated', {
              size: f.bytes(detail.result.sizeBytes),
            })}
          </div>
        ) : (
          <div className="flex flex-col gap-2">
            <span className="font-mono text-2xs text-muted">
              {t('mon.jobs.drawer.payloadTab.resultSize', {
                size: f.bytes(detail.result.sizeBytes),
              })}
            </span>
            <JsonView value={detail.result.summary} />
          </div>
        )}
      </DetailSection>
    </div>
  );
};

export const JobDetailDrawer: React.FC<JobDetailDrawerProps> = ({
  target,
  open,
  retrying,
  cancelling,
  removing,
  onOpenChange,
  onSelectTarget,
  onRetry,
  onRequestCancel,
  onRequestRemove,
}) => {
  const { t } = useLocale();
  const { navigate } = useMonitoring();

  const detailQuery = useLiveQuery(
    JOBS_OPS_KEYS.detail(target?.id ?? '', target?.queue ?? null),
    () => jobsOpsApi.getDetail(target!.id, target?.queue ?? null),
    { enabled: Boolean(open && target) },
  );

  const detail = detailQuery.data;

  const tabs = useMemo<DetailTab[] | undefined>(() => {
    if (!detail) return undefined;
    const contentKey = `${detail.job.queue}|${detail.job.id}`;
    return [
      {
        id: 'lifecycle',
        label: t('mon.jobs.drawer.tabs.lifecycle'),
        content: (
          <JobDetailContent
            key={`${contentKey}-lifecycle`}
            detail={detail}
            onClose={() => onOpenChange(false)}
            onSelectTarget={onSelectTarget}
            tab="lifecycle"
          />
        ),
      },
      {
        id: 'attempts',
        label: t('mon.jobs.drawer.tabs.attempts'),
        content: (
          <JobDetailContent
            key={`${contentKey}-attempts`}
            detail={detail}
            onClose={() => onOpenChange(false)}
            onSelectTarget={onSelectTarget}
            tab="attempts"
          />
        ),
      },
      {
        id: 'payload',
        label: t('mon.jobs.drawer.tabs.payload'),
        content: (
          <JobDetailContent
            key={`${contentKey}-payload`}
            detail={detail}
            onClose={() => onOpenChange(false)}
            onSelectTarget={onSelectTarget}
            tab="payload"
          />
        ),
      },
    ];
  }, [detail, onOpenChange, onSelectTarget, t]);

  return (
    <DetailSheet
      open={open}
      onOpenChange={onOpenChange}
      width="xl"
      title={target ? t('mon.jobs.drawer.title', { id: target.id }) : NO_VALUE}
      subtitle={
        detail
          ? t('mon.jobs.drawer.subtitle', {
              type: detail.job.type,
              queue: detail.job.queue,
            })
          : undefined
      }
      status={
        detail
          ? {
              tone: jobStatusTone(detail.job.status),
              label: t(`mon.jobs.jobStatus.${detail.job.status}`),
            }
          : undefined
      }
      actions={
        detail ? (
          <>
            <ActionButtonWithReason
              state={detail.actions.retry}
              busy={retrying}
              variant="default"
              icon={<RotateCw className="size-3.5" />}
              label={t('mon.jobs.drawer.actions.retry')}
              onClick={() => onRetry(detail)}
            />
            <ActionButtonWithReason
              state={detail.actions.cancel}
              busy={cancelling}
              variant="secondary"
              icon={<XCircle className="size-3.5" />}
              label={t('mon.jobs.drawer.actions.cancel')}
              onClick={() =>
                onRequestCancel({
                  id: detail.job.id,
                  queue: detail.job.queue,
                  type: detail.job.type,
                  mode: detail.actions.cancel.mode,
                })
              }
            />
            <ActionButtonWithReason
              state={detail.actions.remove}
              busy={removing}
              variant="destructive"
              icon={<Trash2 className="size-3.5" />}
              label={t('mon.jobs.drawer.actions.remove')}
              onClick={() =>
                onRequestRemove({
                  id: detail.job.id,
                  queue: detail.job.queue,
                  type: detail.job.type,
                })
              }
            />
            <Button
              size="xs"
              variant="secondary"
              onClick={() => {
                onOpenChange(false);
                navigate('workers');
              }}
            >
              <span>{t('mon.jobs.drawer.actions.openWorkers')}</span>
              <ArrowUpRight className="size-3.5" />
            </Button>
          </>
        ) : undefined
      }
      tabs={tabs}
    >
      {detailQuery.isPending && !detail ? (
        <PanelState status="loading" skeleton="rows" />
      ) : detailQuery.error && !detail ? (
        <PanelState
          status="error"
          error={detailQuery.error}
          onRetry={() => void detailQuery.refetch()}
        />
      ) : null}
    </DetailSheet>
  );
};
