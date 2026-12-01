import React from 'react';
import { ArrowLeft, FileText } from 'lucide-react';
import { useLocale } from '@core/i18n/index';
import { Badge, Button } from '@core/ui/primitives';
import { Panel } from '@core/ui/blocks';
import type { MonitoringPageDef } from '../constants/navigation';
import { useMonitoring } from '../context/monitoring-context';

export const ModulePlaceholderPage: React.FC<{ page: MonitoringPageDef }> = ({ page }) => {
  const { t } = useLocale();
  const { navigate } = useMonitoring();
  const Icon = page.icon;

  return (
    <div className="mx-auto max-w-3xl py-6">
      <Panel
        title={
          <span className="flex items-center gap-2">
            <Icon className="size-4 text-info-fg" />
            <span>{t(`mon.nav.page.${page.id}`)}</span>
          </span>
        }
        actions={
          <Badge tone="info" variant="soft">
            {t('mon.placeholder.readyTag')}
          </Badge>
        }
      >
        <div className="flex flex-col gap-4 py-2">
          <p className="text-sm text-fg-2">{t('mon.placeholder.desc')}</p>
          <div className="inline-flex items-center gap-2 self-start rounded-md border border-border bg-code-bg px-3 py-1.5 font-mono text-xs text-code">
            <FileText className="size-3.5 text-muted" />
            <span>{`.agents/task/monitoring/${page.specFile}`}</span>
          </div>
          <div>
            <Button variant="secondary" size="sm" onClick={() => navigate('overview')}>
              <ArrowLeft />
              <span>{t('mon.placeholder.backOverview')}</span>
            </Button>
          </div>
        </div>
      </Panel>
    </div>
  );
};
