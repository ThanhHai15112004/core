import React from 'react';
import { ArrowRight } from 'lucide-react';
import { useLocale } from '@core/i18n/index';
import { toneOf, type Tone } from '@core/theme';
import { Badge, Button, Skeleton } from '@core/ui/primitives';
import { StatusDot } from '@core/ui/blocks';
import { useMonitoringAuth } from '../../context/monitoring-auth-context';
import { useMonitoring } from '../../context/monitoring-context';

function getGreetingKey():
  | 'mon.overview.greetingMorning'
  | 'mon.overview.greetingAfternoon'
  | 'mon.overview.greetingEvening' {
  const hour = new Date().getHours();
  if (hour < 12) return 'mon.overview.greetingMorning';
  if (hour < 18) return 'mon.overview.greetingAfternoon';
  return 'mon.overview.greetingEvening';
}

/** Hero header gọn cho trang Tổng quan: lời chào + badge trạng thái + mô tả ngắn. */
export const OverviewStatusStrip: React.FC = () => {
  const { t } = useLocale();
  const { user } = useMonitoringAuth();
  const { overview, overviewLoading, navigate } = useMonitoring();

  if (overviewLoading && !overview) {
    return <Skeleton className="mb-5 h-14 w-full rounded-xl" />;
  }

  const health = overview?.overallHealth;
  const status = health?.status ?? 'unknown';
  const tone: Tone = toneOf(status);
  const operatorName = user?.fullName?.trim() || user?.username?.trim() || t('mon.auth.defaultOperatorName');

  return (
    <section className="mb-5 flex flex-wrap items-center justify-between gap-3">
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2.5">
          <h1 className="text-xl font-bold tracking-tight text-fg">
            {t(getGreetingKey(), { name: operatorName })}
          </h1>
          <Badge tone={tone} variant={tone === 'crit' ? 'solid' : 'soft'} size="sm" className="font-semibold">
            <StatusDot tone={tone} size="xs" pulse={tone === 'ok'} />
            <span>{t(`mon.status.${status}`)}</span>
          </Badge>
        </div>
        <p className="mt-1 text-sm text-muted">{t('mon.overview.greetingSubtitle')}</p>
      </div>

      {health?.actionSection && status !== 'healthy' && (
        <Button size="sm" variant="primary" className="rounded-lg shadow-sm" onClick={() => navigate(health.actionSection!)}>
          <span>{t('mon.overview.inspectIssue')}</span>
          <ArrowRight />
        </Button>
      )}
    </section>
  );
};
