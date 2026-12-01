import React, { useMemo, useState } from 'react';
import { Filter } from 'lucide-react';
import { useLocale } from '@core/i18n/index';
import { NO_VALUE } from '@core/lib/format';
import { cn } from '@core/lib/cn';
import { Badge } from '@core/ui/primitives';
import { CopyButton, DataTable, Panel, PanelState, type ColumnDef } from '@core/ui/blocks';
import type { SecretItemMetaDto } from '../../types/system-ops.types';

interface SecretsTabProps {
  secrets: SecretItemMetaDto[] | undefined;
  loading: boolean;
  error: unknown;
  onRetry: () => void;
}

export const SecretsTab: React.FC<SecretsTabProps> = ({ secrets, loading, error, onRetry }) => {
  const { t } = useLocale();
  const [onlyMissing, setOnlyMissing] = useState(false);

  const missingCount = useMemo(() => (secrets ?? []).filter((s) => !s.present).length, [secrets]);
  const rows = useMemo(() => {
    const list = secrets ?? [];
    return onlyMissing ? list.filter((s) => !s.present) : list;
  }, [secrets, onlyMissing]);

  const columns: ColumnDef<SecretItemMetaDto>[] = useMemo(
    () => [
      {
        accessorKey: 'key',
        header: t('mon.security.secrets.colKey'),
        cell: ({ row }) => (
          <div className="flex items-center gap-1.5">
            <span className="font-mono text-xs font-medium text-fg">{row.original.key}</span>
            <CopyButton value={row.original.key} />
          </div>
        ),
      },
      {
        accessorKey: 'driver',
        header: t('mon.security.secrets.colDriver'),
        meta: { mono: true, width: '110px' },
      },
      {
        accessorKey: 'length',
        header: t('mon.security.secrets.colLength'),
        meta: { align: 'right', mono: true, width: '120px' },
        cell: ({ row }) =>
          row.original.present && row.original.length
            ? t('mon.security.secrets.chars', { count: row.original.length })
            : NO_VALUE,
      },
      {
        accessorKey: 'present',
        header: t('mon.security.secrets.colStatus'),
        meta: { align: 'right', width: '110px' },
        cell: ({ row }) => (
          <Badge
            tone={row.original.present ? 'ok' : 'crit'}
            variant={row.original.present ? 'soft' : 'solid'}
            size="xs"
            className="font-mono font-semibold"
          >
            {t(row.original.present ? 'mon.security.secrets.statusSet' : 'mon.security.secrets.statusMissing')}
          </Badge>
        ),
      },
    ],
    [t],
  );

  return (
    <Panel
      flush
      title={t('mon.security.secrets.title')}
      hint={t('mon.security.secrets.hint')}
      actions={
        <button
          type="button"
          aria-pressed={onlyMissing}
          onClick={() => setOnlyMissing((v) => !v)}
          className={cn(
            'inline-flex h-7 items-center gap-1.5 rounded-md border px-2 text-xs transition-colors',
            onlyMissing
              ? 'border-crit-border bg-crit-bg text-crit-fg'
              : 'border-border bg-bg text-muted hover:text-fg',
          )}
        >
          <Filter className="size-3" />
          <span>{t('mon.security.secrets.onlyMissing', { count: missingCount })}</span>
        </button>
      }
    >
      {loading && !secrets ? (
        <div className="p-3">
          <PanelState status="loading" skeleton="rows" />
        </div>
      ) : error && !secrets ? (
        <div className="p-3">
          <PanelState status="error" error={error} onRetry={onRetry} />
        </div>
      ) : (
        <DataTable
          data={rows}
          columns={columns}
          getRowId={(r) => r.key}
          rowTone={(r) => (r.present ? undefined : 'crit')}
          emptyMessage={t('mon.security.secrets.empty')}
        />
      )}
    </Panel>
  );
};
