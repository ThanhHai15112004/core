import React from 'react';
import { ArrowUpRight, Info } from 'lucide-react';
import { useLiveQuery } from '@core/data';
import { useLocale } from '@core/i18n/index';
import { Button } from '@core/ui/primitives';
import { ConfigItems, ConfigSheet, QueryView } from '@core/ui/blocks';
import { useMonitoring } from '../../context/monitoring-context';
import { JOBS_OPS_KEYS, jobsOpsApi } from '../../services/jobs-ops.api';

interface JobsConfigDrawerProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export const JobsConfigDrawer: React.FC<JobsConfigDrawerProps> = ({ open, onOpenChange }) => {
  const { t } = useLocale();
  const { navigate } = useMonitoring();

  const configQuery = useLiveQuery(JOBS_OPS_KEYS.config, jobsOpsApi.getConfig, {
    enabled: open,
  });

  return (
    <ConfigSheet
      open={open}
      onOpenChange={onOpenChange}
      title={t('mon.jobs.config.title')}
      subtitle={t('mon.jobs.config.subtitle')}
    >
      <div className="mb-4 flex flex-col gap-2 rounded-lg border border-border bg-panel-2 p-3 text-xs text-muted">
        <div className="flex items-start gap-2">
          <Info className="mt-0.5 size-4 shrink-0 text-info-fg" />
          <span>{t('mon.jobs.config.readOnlyNotice')}</span>
        </div>
        <div>
          <Button
            size="xs"
            variant="secondary"
            onClick={() => {
              onOpenChange(false);
              navigate('workers');
            }}
          >
            <span>{t('mon.jobs.config.openWorkersSettingsBtn')}</span>
            <ArrowUpRight className="size-3.5" />
          </Button>
        </div>
      </div>

      <QueryView query={configQuery} skeleton="rows">
        {(data) => (
          <ConfigItems
            items={data.items}
            groupLabel={(g) => t(`mon.jobs.config.groups.${g}`)}
            itemLabel={(k) => t(`mon.jobs.config.items.${k}`)}
          />
        )}
      </QueryView>
    </ConfigSheet>
  );
};
