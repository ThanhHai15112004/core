import React from 'react';
import { Download } from 'lucide-react';
import { useAppMutation } from '@core/data';
import { useLocale } from '@core/i18n/index';
import {
  Button,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
  Hint,
} from '@core/ui/primitives';
import { logsOpsApi } from '../../services/logs-ops.api';
import type { ExportFormat, LogSearchParams } from '../../types/logs-ops.types';

interface LogExportMenuProps {
  searchParams: LogSearchParams;
  exportEnabled: boolean;
  exportMax: number;
}

const FORMATS: readonly ExportFormat[] = ['json', 'csv', 'ndjson'];

export const LogExportMenu: React.FC<LogExportMenuProps> = ({
  searchParams,
  exportEnabled,
  exportMax,
}) => {
  const { t } = useLocale();

  const exportMut = useAppMutation({
    mutationFn: (format: ExportFormat) => logsOpsApi.exportLogs(searchParams, format, exportMax),
    success: (res) =>
      t('mon.logs.toolbar.exportSuccess', {
        count: res.count,
        file: res.fileName,
      }),
    error: t('mon.logs.toolbar.exportError'),
  });

  const trigger = (
    <Button size="sm" variant="secondary" disabled={!exportEnabled || exportMut.isPending}>
      <Download className="size-3.5" />
      <span>{t('mon.logs.toolbar.exportBtn')}</span>
    </Button>
  );

  if (!exportEnabled) {
    return <Hint content={t('mon.logs.toolbar.exportDisabled')}>{trigger}</Hint>;
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>{trigger}</DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        {FORMATS.map((fmt) => (
          <DropdownMenuItem key={fmt} onClick={() => exportMut.mutate(fmt)}>
            <span>{t(`mon.logs.toolbar.exportFormat.${fmt}`)}</span>
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
};
