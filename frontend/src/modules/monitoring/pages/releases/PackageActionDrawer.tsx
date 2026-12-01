import React, { useState } from 'react';
import { Play, ShieldAlert } from 'lucide-react';
import { toast } from 'sonner';
import { useLocale } from '@core/i18n/index';
import { useAppMutation } from '@core/data';
import { toneOf } from '@core/theme';
import { Badge, Button } from '@core/ui/primitives';
import { ConfirmDialog, DetailSection, DetailSheet, KeyValueGrid } from '@core/ui/blocks';
import { SYSTEM_OPS_KEYS, systemOpsApi } from '../../services/system-ops.api';
import { MONITORING_KEYS } from '../../context/monitoring-context';
import type { PackageActionDescriptorDto, PackageSummaryDto } from '../../types/system-ops.types';

interface PackageActionDrawerProps {
  pkg: PackageSummaryDto | null;
  onClose: () => void;
}

function formatMetricValue(v: unknown): string {
  if (v === null || v === undefined) return '—';
  if (typeof v === 'boolean') return v ? 'true' : 'false';
  if (typeof v === 'number' || typeof v === 'string') return String(v);
  try {
    return JSON.stringify(v);
  } catch {
    return String(v);
  }
}

export const PackageActionDrawer: React.FC<PackageActionDrawerProps> = ({ pkg, onClose }) => {
  const { t } = useLocale();
  const [confirmAction, setConfirmAction] = useState<PackageActionDescriptorDto | null>(null);

  const mutation = useAppMutation({
    mutationFn: ({ packageId, actionId }: { packageId: string; actionId: string }) =>
      systemOpsApi.executePackageAction(packageId, actionId),
    invalidate: [SYSTEM_OPS_KEYS.packages, MONITORING_KEYS.overview],
    success: false,
    onSuccess: (res) => {
      if (res.success) {
        toast.success(res.message || t('mon.releases.packages.actionSuccess'));
      } else {
        toast.error(res.message);
      }
      setConfirmAction(null);
    },
  });

  if (!pkg) return null;

  const tone = toneOf(pkg.statusReport.status);
  const metricItems = Object.entries(pkg.statusReport.metrics ?? {}).map(([key, val]) => ({
    label: key,
    value: formatMetricValue(val),
    mono: true,
  }));

  const triggerAction = (action: PackageActionDescriptorDto) => {
    if (action.isDanger) {
      setConfirmAction(action);
    } else {
      mutation.mutate({ packageId: pkg.packageId, actionId: action.id });
    }
  };

  return (
    <>
      <DetailSheet
        open={Boolean(pkg)}
        onOpenChange={(open) => {
          if (!open) onClose();
        }}
        title={pkg.displayName}
        subtitle={`${pkg.packageId} · ${pkg.statusReport.summary}`}
        status={{ tone, label: t(`mon.status.${pkg.statusReport.status === 'error' ? 'critical' : pkg.statusReport.status === 'idle' ? 'unknown' : pkg.statusReport.status}`) }}
        width="md"
      >
        <DetailSection title={t('mon.releases.packages.metricsTitle')}>
          {metricItems.length === 0 ? (
            <div className="text-xs text-muted">{t('ui.empty.noData')}</div>
          ) : (
            <KeyValueGrid items={metricItems} columns={2} />
          )}
        </DetailSection>

        <DetailSection title={t('mon.releases.packages.actionsTitle')}>
          {pkg.actions.length === 0 ? (
            <div className="rounded-md border border-dashed border-border px-3 py-4 text-center text-xs text-muted">
              {t('mon.releases.packages.noActions')}
            </div>
          ) : (
            <ul className="flex flex-col gap-2">
              {pkg.actions.map((action) => (
                <li
                  key={action.id}
                  className="flex items-start justify-between gap-3 rounded-md border border-border bg-bg p-3"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-medium text-fg">{action.label}</span>
                      {action.isDanger && (
                        <Badge tone="crit" size="xs" className="font-mono">
                          <ShieldAlert className="size-3" />
                        </Badge>
                      )}
                    </div>
                    {action.description && (
                      <p className="mt-0.5 text-xs text-muted">{action.description}</p>
                    )}
                  </div>
                  <Button
                    size="xs"
                    variant={action.isDanger ? 'danger-outline' : 'secondary'}
                    onClick={() => triggerAction(action)}
                    disabled={mutation.isPending}
                    className="shrink-0"
                  >
                    <Play />
                    <span>{t('mon.releases.packages.runAction')}</span>
                  </Button>
                </li>
              ))}
            </ul>
          )}
        </DetailSection>
      </DetailSheet>

      <ConfirmDialog
        open={Boolean(confirmAction)}
        onOpenChange={(open) => {
          if (!open) setConfirmAction(null);
        }}
        title={t('mon.releases.packages.dangerTitle')}
        description={
          confirmAction
            ? t('mon.releases.packages.dangerDesc', {
                action: confirmAction.label,
                pkg: pkg.displayName,
              })
            : undefined
        }
        tone="danger"
        typeToConfirm={pkg.packageId}
        confirmLabel={t('mon.releases.packages.runAction')}
        loading={mutation.isPending}
        onConfirm={() => {
          if (confirmAction) {
            mutation.mutate({ packageId: pkg.packageId, actionId: confirmAction.id });
          }
        }}
      />
    </>
  );
};
