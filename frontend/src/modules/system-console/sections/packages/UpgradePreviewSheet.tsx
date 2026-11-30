import { useLocale } from '@core/i18n/index';
import { useAppMutation } from '@core/data';
import { Badge, Button } from '@core/ui/primitives';
import { DetailSection, DetailSheet, KeyValueGrid, StatusBanner } from '@core/ui/blocks';
import { toast } from 'sonner';
import type { UpgradePreviewReport } from '../../types/packages.types';
import { applyUpgrade } from '../../services/packages.api';

interface Props {
  preview: UpgradePreviewReport | null;
  onClose: () => void;
  onUpgraded: () => void;
}

export function UpgradePreviewSheet({ preview, onClose, onUpgraded }: Props) {
  const { t } = useLocale();

  const upgradeMut = useAppMutation<
    UpgradePreviewReport,
    { upgradeCode: string; targetName: string; toVersion: string }
  >({
    mutationFn: (p) =>
      applyUpgrade({
        targetType: p.targetType,
        targetName: p.targetName,
        toVersion: p.targetVersion,
        allowBreaking: p.hasBreakingChanges,
        confirm: 'UPGRADE',
      }),
    success: false,
    error: t('gov.versioning.preview.applyFail'),
    onSuccess: (res) => {
      toast.success(
        t('gov.versioning.preview.applyDone', {
          target: res.targetName,
          version: res.toVersion,
        }),
      );
      onUpgraded();
      onClose();
    },
  });

  return (
    <DetailSheet
      open={Boolean(preview)}
      onOpenChange={(o) => !o && onClose()}
      title={
        preview
          ? t('gov.versioning.preview.title', { target: preview.targetName })
          : undefined
      }
      subtitle={
        preview
          ? t('gov.versioning.preview.subtitle', {
              from: preview.currentVersion,
              to: preview.targetVersion,
              bump: preview.bumpType,
            })
          : undefined
      }
      status={
        preview
          ? {
              tone: preview.canUpgrade ? 'ok' : 'crit',
              label: preview.canUpgrade
                ? t('gov.versioning.preview.compatible')
                : t('gov.versioning.preview.blocked'),
            }
          : undefined
      }
      actions={
        preview ? (
          <Button
            size="sm"
            variant={preview.hasBreakingChanges ? 'danger' : 'primary'}
            disabled={!preview.canUpgrade || upgradeMut.isPending}
            onClick={() => upgradeMut.mutate(preview)}
          >
            {t('gov.versioning.preview.apply')}
          </Button>
        ) : undefined
      }
    >
      {preview && (
        <>
          {preview.blockers.length > 0 && (
            <StatusBanner
              tone="crit"
              title={t('gov.versioning.preview.blockers')}
              reasons={preview.blockers.map((b, i) => ({ id: `blk-${i}`, text: b }))}
            />
          )}
          {preview.warnings.length > 0 && (
            <StatusBanner
              tone="warn"
              title={t('gov.versioning.preview.warnings')}
              reasons={preview.warnings.map((w, i) => ({ id: `wrn-${i}`, text: w }))}
            />
          )}

          <DetailSection title={t('gov.versioning.preview.configDiffs')}>
            {preview.configChanges.length === 0 ? (
              <p className="text-xs text-muted">{t('gov.versioning.preview.noChanges')}</p>
            ) : (
              <KeyValueGrid
                columns={1}
                items={preview.configChanges.map((c) => ({
                  label: `${c.action}: ${c.key}`,
                  value: `${c.description}${c.defaultValue ? ` (${c.defaultValue})` : ''}`,
                  mono: true,
                }))}
              />
            )}
          </DetailSection>

          <DetailSection title={t('gov.versioning.preview.migrations')}>
            {preview.migrations.length === 0 ? (
              <p className="text-xs text-muted">{t('gov.versioning.preview.noChanges')}</p>
            ) : (
              <div className="flex flex-col gap-1 text-xs">
                {preview.migrationPreflightSummary && (
                  <Badge tone={preview.migrationPreflightPassed ? 'ok' : 'warn'} size="xs">
                    {preview.migrationPreflightSummary}
                  </Badge>
                )}
                <ul className="list-disc pl-4 font-mono text-fg-2">
                  {preview.migrations.map((m) => (
                    <li key={m}>{m}</li>
                  ))}
                </ul>
              </div>
            )}
          </DetailSection>

          <DetailSection title={t('gov.versioning.preview.breaking')}>
            {preview.breakingChanges.length === 0 ? (
              <p className="text-xs text-muted">{t('gov.versioning.preview.noChanges')}</p>
            ) : (
              <ul className="list-disc pl-4 text-xs text-fg">
                {preview.breakingChanges.map((b) => (
                  <li key={b}>{b}</li>
                ))}
              </ul>
            )}
          </DetailSection>

          <DetailSection title={t('gov.versioning.preview.rollbackTitle')}>
            <div className="flex flex-col gap-2 text-xs">
              <div className="flex flex-wrap items-center gap-2">
                <Badge tone={preview.rollbackGuide.packageDowngradeSufficient ? 'ok' : 'warn'} size="xs">
                  {preview.rollbackGuide.strategy}
                </Badge>
                <span className="text-muted">
                  {t('gov.versioning.preview.downgradeWarning', {
                    sufficient: preview.rollbackGuide.packageDowngradeSufficient
                      ? t('gov.versioning.preview.yes')
                      : t('gov.versioning.preview.no'),
                  })}
                </span>
              </div>
              <p className="text-fg-2">{preview.rollbackGuide.schemaImpactWarning}</p>
              <ol className="flex list-decimal flex-col gap-1.5 pl-4">
                {preview.rollbackGuide.steps.map((s) => (
                  <li key={s.order}>
                    <div className="font-medium text-fg">{s.title}</div>
                    <div className="text-muted">{s.detail}</div>
                    {s.command && (
                      <code className="mt-0.5 block rounded bg-surface-2 px-2 py-1 font-mono text-2xs">
                        {s.command}
                      </code>
                    )}
                  </li>
                ))}
              </ol>
            </div>
          </DetailSection>
        </>
      )}
    </DetailSheet>
  );
}
