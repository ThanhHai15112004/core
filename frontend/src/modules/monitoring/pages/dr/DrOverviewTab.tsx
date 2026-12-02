import React from 'react';
import {
  Activity,
  ArrowLeftRight,
  CalendarClock,
  CheckCircle2,
  Database,
  GitCompare,
  Lock,
  Pencil,
  Play,
  RefreshCw,
  ShieldCheck,
  Unlock,
} from 'lucide-react';
import { useLocale } from '@core/i18n/index';
import { NO_VALUE } from '@core/lib/format';
import { Badge, Button } from '@core/ui/primitives';
import {
  KeyValueGrid,
  Panel,
  RelativeTime,
  StatGrid,
  StatTile,
} from '@core/ui/blocks';
import { useMonitoring } from '../../context/monitoring-context';
import type { DrOverviewView } from '../../types/dr-ops.types';
import {
  drReconcileStatusTone,
  drSyncStatusTone,
  formatSecondsCompact,
} from './dr-format';

interface DrOverviewTabProps {
  overview: DrOverviewView | undefined;
  loading: boolean;
  onEditProfile: () => void;
  onRunSync: () => void;
  onRunReconciliation: () => void;
  onRunDrill: () => void;
  onJumpToTab: (tab: 'sync' | 'switchover' | 'drills') => void;
}

export const DrOverviewTab: React.FC<DrOverviewTabProps> = ({
  overview,
  loading,
  onEditProfile,
  onRunSync,
  onRunReconciliation,
  onRunDrill,
  onJumpToTab,
}) => {
  const { t } = useLocale();
  const { navigate } = useMonitoring();

  const profile = overview?.profile;
  const latestSync = overview?.latestSync;
  const latestRec = overview?.latestReconciliation;

  const syncTone = !latestSync
    ? 'unknown'
    : latestSync.storageFailedCount > 0 || latestSync.status === 'FAILED'
      ? 'crit'
      : drSyncStatusTone(latestSync.status);

  const recTone = !latestRec
    ? 'unknown'
    : latestRec.totalDiscrepancies > 0
      ? 'crit'
      : drReconcileStatusTone(latestRec.status);

  const drillTone = !overview
    ? 'unknown'
    : overview.drillOverdue
      ? 'crit'
      : profile?.nextDrillDueAt
        ? 'ok'
        : 'unknown';

  const readinessTone = !overview
    ? 'unknown'
    : overview.dbDrConfigured && overview.storageDrConfigured
      ? 'ok'
      : overview.dbDrConfigured || overview.storageDrConfigured
        ? 'warn'
        : 'unknown';

  const recMissing = latestRec
    ? latestRec.dbMissingCount + latestRec.storageMissingCount
    : 0;
  const recDup = latestRec
    ? latestRec.dbDuplicateCount + latestRec.storageDuplicateCount
    : 0;
  const recMismatch = latestRec
    ? latestRec.dbMismatchCount + latestRec.storageMismatchCount
    : 0;

  return (
    <div className="flex flex-col gap-4">
      {/* Top 4 KPI Tiles */}
      <StatGrid columns={4}>
        <StatTile
          icon={<RefreshCw className="size-4" />}
          iconTone={syncTone}
          tone={syncTone}
          label={t('mon.dr.overviewTab.kpi.latestSync')}
          value={
            latestSync
              ? formatSecondsCompact(latestSync.dbLagSeconds ?? latestSync.actualRpoSeconds)
              : NO_VALUE
          }
          inlineNote={
            latestSync ? t(`mon.dr.syncStatus.${latestSync.status}`) : undefined
          }
          inlineNoteTone={latestSync ? drSyncStatusTone(latestSync.status) : 'unknown'}
          sub={
            latestSync ? (
              <span className="inline-flex flex-wrap items-center gap-1.5">
                {latestSync.storageFailedCount > 0 ? (
                  <Badge tone="crit" size="xs">
                    {t('mon.dr.overviewTab.kpi.storageErrors', {
                      count: latestSync.storageFailedCount,
                    })}
                  </Badge>
                ) : (
                  <span>
                    {t('mon.dr.overviewTab.kpi.storageSynced', {
                      count: latestSync.storageSyncedCount,
                    })}
                  </span>
                )}
              </span>
            ) : (
              t('mon.dr.hero.neverSynced')
            )
          }
          loading={loading && !overview}
          onClick={() => onJumpToTab('sync')}
        />

        <StatTile
          icon={<GitCompare className="size-4" />}
          iconTone={recTone}
          tone={recTone}
          label={t('mon.dr.overviewTab.kpi.reconciliation')}
          value={
            latestRec
              ? latestRec.totalDiscrepancies === 0
                ? t('mon.dr.badge.zeroDiscrepancies')
                : t('mon.dr.badge.discrepancyCount', { count: latestRec.totalDiscrepancies })
              : NO_VALUE
          }
          sub={
            latestRec
              ? t('mon.dr.overviewTab.kpi.reconcileBreakdown', {
                  missing: recMissing,
                  dup: recDup,
                  mismatch: recMismatch,
                })
              : t('mon.dr.overviewTab.kpi.noReconcileYet')
          }
          loading={loading && !overview}
          onClick={() => onJumpToTab('sync')}
        />

        <StatTile
          icon={<CalendarClock className="size-4" />}
          iconTone={drillTone}
          tone={drillTone}
          label={t('mon.dr.overviewTab.kpi.nextDrill')}
          value={
            profile?.nextDrillDueAt ? (
              <RelativeTime value={profile.nextDrillDueAt} />
            ) : (
              NO_VALUE
            )
          }
          inlineNote={overview?.drillOverdue ? t('mon.dr.badge.overdue') : undefined}
          inlineNoteTone={overview?.drillOverdue ? 'crit' : 'ok'}
          sub={
            profile
              ? t('mon.dr.overviewTab.kpi.intervalDays', { days: profile.drillIntervalDays })
              : NO_VALUE
          }
          loading={loading && !overview}
          onClick={() => onJumpToTab('drills')}
        />

        <StatTile
          icon={<ShieldCheck className="size-4" />}
          iconTone={readinessTone}
          tone={readinessTone}
          label={t('mon.dr.overviewTab.kpi.readiness')}
          value={
            overview
              ? overview.liveSwitchEnabled
                ? t('mon.dr.overviewTab.envFields.on')
                : t('mon.dr.badge.standbyBadge')
              : NO_VALUE
          }
          sub={
            overview ? (
              <span className="inline-flex flex-wrap items-center gap-1.5">
                <Badge tone={overview.dbDrConfigured ? 'ok' : 'warn'} size="xs">
                  {overview.dbDrConfigured
                    ? t('mon.dr.overviewTab.kpi.dbReady')
                    : t('mon.dr.overviewTab.kpi.dbMissing')}
                </Badge>
                <Badge tone={overview.storageDrConfigured ? 'ok' : 'warn'} size="xs">
                  {overview.storageDrConfigured
                    ? t('mon.dr.overviewTab.kpi.storageReady')
                    : t('mon.dr.overviewTab.kpi.storageMissing')}
                </Badge>
              </span>
            ) : (
              NO_VALUE
            )
          }
          loading={loading && !overview}
        />
      </StatGrid>

      {/* Bento Row: Profile (7) + Quick Actions & Env Guardrails (5) */}
      <div className="grid grid-cols-1 items-start gap-4 xl:grid-cols-12">
        <Panel
          className="xl:col-span-7"
          title={t('mon.dr.overviewTab.profileTitle')}
          hint={t('mon.dr.overviewTab.profileHint')}
          icon={<Database className="size-4" />}
          actions={
            <div className="flex items-center gap-2">
              <Badge tone="ok" size="xs">
                {t('mon.dr.badge.hotEditable')}
              </Badge>
              <Button size="xs" variant="secondary" onClick={onEditProfile} disabled={!profile}>
                <Pencil className="size-3" />
                <span>{t('mon.dr.hero.editProfileBtn')}</span>
              </Button>
            </div>
          }
        >
          {profile && (
            <KeyValueGrid
              columns={2}
              items={[
                {
                  label: t('mon.dr.overviewTab.fields.code'),
                  value: profile.code,
                  mono: true,
                },
                {
                  label: t('mon.dr.overviewTab.fields.status'),
                  value: (
                    <Badge tone={profile.isEnabled ? 'ok' : 'unknown'} size="xs">
                      {profile.isEnabled
                        ? t('mon.dr.overviewTab.fields.enabled')
                        : t('mon.dr.overviewTab.fields.disabled')}
                    </Badge>
                  ),
                },
                {
                  label: t('mon.dr.overviewTab.fields.name'),
                  value: profile.name,
                },
                {
                  label: t('mon.dr.overviewTab.fields.topologyMode'),
                  value: t(`mon.dr.topologyMode.${profile.topologyMode}`),
                },
                {
                  label: t('mon.dr.overviewTab.fields.rpoTarget'),
                  value: `${formatSecondsCompact(profile.rpoTargetSeconds)} (${profile.rpoTargetSeconds}s)`,
                  mono: true,
                },
                {
                  label: t('mon.dr.overviewTab.fields.rtoTarget'),
                  value: `${formatSecondsCompact(profile.rtoTargetSeconds)} (${profile.rtoTargetSeconds}s)`,
                  mono: true,
                },
                {
                  label: t('mon.dr.overviewTab.fields.syncCron'),
                  value: profile.syncCron,
                  mono: true,
                },
                {
                  label: t('mon.dr.overviewTab.fields.drillInterval'),
                  value: t('mon.dr.overviewTab.fields.daysUnit', {
                    days: profile.drillIntervalDays,
                  }),
                },
                {
                  label: t('mon.dr.overviewTab.fields.primarySite'),
                  value: `${profile.primarySite.code} (${profile.primarySite.region})`,
                  mono: true,
                },
                {
                  label: t('mon.dr.overviewTab.fields.drSite'),
                  value: `${profile.drSite.code} (${profile.drSite.region})`,
                  mono: true,
                },
              ]}
            />
          )}
        </Panel>

        <div className="flex flex-col gap-4 xl:col-span-5">
          {/* Quick Actions */}
          <Panel
            title={t('mon.dr.overviewTab.quickActionsTitle')}
            icon={<Activity className="size-4" />}
          >
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              <Button variant="primary" size="sm" onClick={onRunSync} className="justify-start">
                <Play className="size-3.5" />
                <span>{t('mon.dr.overviewTab.quickActions.runSync')}</span>
              </Button>
              <Button
                variant="secondary"
                size="sm"
                onClick={onRunReconciliation}
                className="justify-start"
              >
                <GitCompare className="size-3.5" />
                <span>{t('mon.dr.overviewTab.quickActions.runReconciliation')}</span>
              </Button>
              <Button variant="secondary" size="sm" onClick={onRunDrill} className="justify-start">
                <CheckCircle2 className="size-3.5" />
                <span>{t('mon.dr.overviewTab.quickActions.runDrill')}</span>
              </Button>
              <Button
                variant="secondary"
                size="sm"
                onClick={() => onJumpToTab('switchover')}
                className="justify-start"
              >
                <ArrowLeftRight className="size-3.5" />
                <span>{t('mon.dr.overviewTab.quickActions.openSwitchover')}</span>
              </Button>
            </div>
          </Panel>

          {/* Read-only .env Guardrails */}
          <Panel
            title={t('mon.dr.overviewTab.envTitle')}
            hint={t('mon.dr.overviewTab.envHint')}
            icon={
              overview?.liveSwitchEnabled ? (
                <Unlock className="size-4" />
              ) : (
                <Lock className="size-4" />
              )
            }
            actions={
              <Badge tone="unknown" size="xs">
                {t('mon.dr.badge.readOnlyEnv')}
              </Badge>
            }
          >
            {overview && (
              <div className="flex flex-col gap-3">
                <KeyValueGrid
                  columns={1}
                  items={[
                    {
                      label: t('mon.dr.overviewTab.envFields.drEnabled'),
                      value: (
                        <Badge tone={overview.configEnabled ? 'ok' : 'unknown'} size="xs">
                          {overview.configEnabled
                            ? t('mon.dr.overviewTab.envFields.on')
                            : t('mon.dr.overviewTab.envFields.off')}
                        </Badge>
                      ),
                    },
                    {
                      label: t('mon.dr.overviewTab.envFields.liveSwitch'),
                      value: (
                        <Badge tone={overview.liveSwitchEnabled ? 'ok' : 'warn'} size="xs">
                          {overview.liveSwitchEnabled
                            ? t('mon.dr.overviewTab.envFields.on')
                            : t('mon.dr.overviewTab.envFields.off')}
                        </Badge>
                      ),
                    },
                    {
                      label: t('mon.dr.overviewTab.envFields.dbConfigured'),
                      value: (
                        <Badge tone={overview.dbDrConfigured ? 'ok' : 'warn'} size="xs">
                          {overview.dbDrConfigured
                            ? t('mon.dr.overviewTab.envFields.configured')
                            : t('mon.dr.overviewTab.envFields.notConfigured')}
                        </Badge>
                      ),
                    },
                    {
                      label: t('mon.dr.overviewTab.envFields.storageConfigured'),
                      value: (
                        <Badge tone={overview.storageDrConfigured ? 'ok' : 'warn'} size="xs">
                          {overview.storageDrConfigured
                            ? t('mon.dr.overviewTab.envFields.configured')
                            : t('mon.dr.overviewTab.envFields.notConfigured')}
                        </Badge>
                      ),
                    },
                  ]}
                />

                <div className="flex justify-end border-t border-border/60 pt-2">
                  <Button size="xs" variant="ghost" onClick={() => navigate('security')}>
                    <span>{t('mon.dr.overviewTab.openSecurityBtn')}</span>
                  </Button>
                </div>
              </div>
            )}
          </Panel>
        </div>
      </div>
    </div>
  );
};
