import React, { useEffect, useState } from 'react';
import { AlertTriangle, CheckCircle2, Rocket } from 'lucide-react';
import { useLocale } from '@core/i18n/index';
import { useAppMutation, useLiveQuery } from '@core/data';
import { cn } from '@core/lib/cn';
import { Badge, Button, Switch } from '@core/ui/primitives';
import { CodeBlock, ConfirmDialog, DetailSection, DetailSheet, PanelState } from '@core/ui/blocks';
import { SYSTEM_OPS_KEYS, systemOpsApi } from '../../services/system-ops.api';
import type { RollbackGuideDto, UpgradePreviewDto, UpgradeTargetType } from '../../types/system-ops.types';

export interface UpgradeWizardTarget {
  targetType: UpgradeTargetType;
  targetName: string;
  toVersion?: string;
}

export interface RollbackGuideTarget {
  targetType: UpgradeTargetType;
  targetName: string;
  fromVersion: string;
  toVersion: string;
}

interface UpgradeWizardDrawerProps {
  target: UpgradeWizardTarget | null;
  onClose: () => void;
}

const RollbackGuideView: React.FC<{ guide: RollbackGuideDto }> = ({ guide }) => {
  const { t } = useLocale();
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-2 text-xs">
        <Badge tone="info" size="xs">
          <span>{t('mon.releases.upgrades.rollbackStrategy')}</span>
          <span className="font-mono">{guide.strategy}</span>
        </Badge>
        <span className="font-mono text-muted">{`v${guide.toVersion} → v${guide.fromVersion}`}</span>
      </div>

      {guide.schemaImpactWarning && (
        <div className="flex items-start gap-2.5 rounded-xl border border-warn-border/60 border-l-[3px] border-l-warn bg-warn-bg/60 p-3.5 text-xs text-warn-fg shadow-sm">
          <AlertTriangle className="mt-0.5 size-4 shrink-0" />
          <span className="leading-relaxed">{guide.schemaImpactWarning}</span>
        </div>
      )}

      <DetailSection title={t('mon.releases.upgrades.rollbackSteps')}>
        <ol className="flex flex-col gap-2.5">
          {guide.steps.map((step) => (
            <li key={step.order} className="rounded-xl border border-border bg-panel-2/60 p-3.5 text-xs shadow-sm">
              <div className="font-semibold text-fg">{`${step.order}. ${step.title}`}</div>
              <p className="mt-1 leading-relaxed text-muted">{step.detail}</p>
              {step.command && <CodeBlock code={step.command} wrap className="mt-2.5" />}
            </li>
          ))}
        </ol>
      </DetailSection>

      {guide.verificationCommands.length > 0 && (
        <DetailSection title={t('mon.releases.upgrades.rollbackVerify')}>
          <CodeBlock code={guide.verificationCommands.join('\n')} wrap />
        </DetailSection>
      )}
    </div>
  );
};

export const UpgradeWizardDrawer: React.FC<UpgradeWizardDrawerProps> = ({ target, onClose }) => {
  const { t } = useLocale();
  const [preview, setPreview] = useState<UpgradePreviewDto | null>(null);
  const [allowBreaking, setAllowBreaking] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);

  const previewMut = useAppMutation({
    mutationFn: (payload: UpgradeWizardTarget) => systemOpsApi.previewUpgrade(payload),
    success: false,
    onSuccess: (data) => setPreview(data),
  });

  const applyMut = useAppMutation({
    mutationFn: (payload: {
      targetType: UpgradeTargetType;
      targetName: string;
      toVersion?: string;
      confirm: 'UPGRADE';
      allowBreaking?: boolean;
    }) => systemOpsApi.applyUpgrade(payload),
    invalidate: [
      SYSTEM_OPS_KEYS.updates,
      SYSTEM_OPS_KEYS.matrix,
      SYSTEM_OPS_KEYS.history,
      SYSTEM_OPS_KEYS.modules,
    ],
    success: t('mon.releases.upgrades.wizardAppliedSuccess'),
    onSuccess: () => {
      setConfirmOpen(false);
      onClose();
    },
  });

  const { mutate: runPreview } = previewMut;

  useEffect(() => {
    if (!target) {
      setPreview(null);
      setAllowBreaking(false);
      return;
    }
    setPreview(null);
    setAllowBreaking(false);
    runPreview(target);
  }, [target, runPreview]);

  if (!target) return null;

  const canApply = Boolean(
    preview && preview.canUpgrade && (!preview.hasBreakingChanges || allowBreaking),
  );

  const impactTab = previewMut.isPending ? (
    <PanelState status="loading" skeleton="rows" />
  ) : previewMut.isError && !preview ? (
    <PanelState status="error" error={previewMut.error} onRetry={() => runPreview(target)} />
  ) : !preview ? null : (
    <div className="flex flex-col gap-4">
      <div
        className={cn(
          'flex items-center justify-between gap-2 rounded-xl border border-l-[3px] p-3.5 text-xs shadow-sm',
          preview.canUpgrade
            ? 'border-border border-l-ok bg-panel-2/60'
            : 'border-crit-border/60 border-l-crit bg-crit-bg/60',
        )}
      >
        <div className="flex items-center gap-2">
          {preview.canUpgrade ? (
            <CheckCircle2 className="size-4 shrink-0 text-ok-fg" />
          ) : (
            <AlertTriangle className="size-4 shrink-0 text-crit-fg" />
          )}
          <span className="font-semibold text-fg">
            {t(preview.canUpgrade ? 'mon.releases.upgrades.wizardCanUpgrade' : 'mon.releases.upgrades.wizardBlocked')}
          </span>
        </div>
        <Badge tone="info" size="xs" className="font-mono">
          {`v${preview.currentVersion} → v${preview.targetVersion}`}
        </Badge>
      </div>

      {preview.blockers.length > 0 && (
        <ul className="flex flex-col gap-1.5 rounded-xl border border-crit-border/60 border-l-[3px] border-l-crit bg-crit-bg/60 p-3.5 text-xs text-crit-fg shadow-sm">
          {preview.blockers.map((b, i) => (
            <li key={i}>{b}</li>
          ))}
        </ul>
      )}

      {preview.warnings.length > 0 && (
        <ul className="flex flex-col gap-1.5 rounded-xl border border-warn-border/60 border-l-[3px] border-l-warn bg-warn-bg/60 p-3.5 text-xs text-warn-fg shadow-sm">
          {preview.warnings.map((w, i) => (
            <li key={i}>{w}</li>
          ))}
        </ul>
      )}

      <DetailSection title={t('mon.releases.upgrades.wizardPreflight')}>
        <div className="rounded-xl border border-border bg-panel-2/60 px-3.5 py-2.5 font-mono text-xs text-fg-2">
          {preview.migrationPreflightSummary}
        </div>
      </DetailSection>

      {preview.migrations.length > 0 && (
        <DetailSection title={t('mon.releases.upgrades.wizardMigrations', { count: preview.migrations.length })}>
          <ul className="flex flex-col gap-1 rounded-xl border border-border bg-panel-2/60 p-3 font-mono text-xs text-fg-2">
            {preview.migrations.map((m) => (
              <li key={m} className="truncate">
                {m}
              </li>
            ))}
          </ul>
        </DetailSection>
      )}

      {preview.configChanges.length > 0 && (
        <DetailSection title={t('mon.releases.upgrades.wizardConfigChanges', { count: preview.configChanges.length })}>
          <ul className="flex flex-col gap-2">
            {preview.configChanges.map((cfg) => (
              <li key={cfg.key} className="rounded-xl border border-border bg-panel-2/60 p-3 text-xs shadow-sm">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono font-semibold text-fg">{cfg.key}</span>
                  <Badge tone={cfg.required ? 'warn' : 'info'} size="xs" className="font-mono">
                    {cfg.action}
                  </Badge>
                </div>
                {cfg.description && <p className="mt-1 leading-relaxed text-muted">{cfg.description}</p>}
              </li>
            ))}
          </ul>
        </DetailSection>
      )}

      {preview.hasBreakingChanges && (
        <DetailSection title={t('mon.releases.upgrades.wizardBreaking', { count: preview.breakingChanges.length })}>
          <ul className="mb-2.5 flex flex-col gap-1.5 rounded-xl border border-crit-border/60 border-l-[3px] border-l-crit bg-crit-bg/60 p-3 text-xs text-crit-fg shadow-sm">
            {preview.breakingChanges.map((bc, idx) => (
              <li key={idx}>{bc}</li>
            ))}
          </ul>
          <label
            htmlFor="upgrade-allow-breaking-switch"
            className="flex cursor-pointer items-center justify-between gap-3 rounded-xl border border-crit-border/50 bg-crit-bg/40 p-3 text-xs text-fg-2"
          >
            <span>{t('mon.releases.upgrades.wizardAllowBreaking')}</span>
            <Switch
              id="upgrade-allow-breaking-switch"
              checked={allowBreaking}
              onCheckedChange={setAllowBreaking}
            />
          </label>
        </DetailSection>
      )}
    </div>
  );

  return (
    <>
      <DetailSheet
        open={Boolean(target)}
        onOpenChange={(open) => {
          if (!open) onClose();
        }}
        title={t('mon.releases.upgrades.wizardTitle', { target: target.targetName })}
        subtitle={preview ? `v${preview.currentVersion} → v${preview.targetVersion}` : t('mon.releases.upgrades.wizardStepPreview')}
        width="lg"
        actions={
          preview && (
            <Button
              size="sm"
              variant="primary"
              disabled={!canApply || applyMut.isPending}
              onClick={() => setConfirmOpen(true)}
            >
              <Rocket />
              <span>{t('mon.releases.upgrades.wizardApplyBtn')}</span>
            </Button>
          )
        }
        tabs={[
          { id: 'impact', label: t('mon.releases.upgrades.wizardTabImpact'), content: impactTab },
          {
            id: 'rollback',
            label: t('mon.releases.upgrades.wizardTabRollback'),
            content: preview ? <RollbackGuideView guide={preview.rollbackGuide} /> : <PanelState status="loading" skeleton="rows" />,
          },
        ]}
      />

      <ConfirmDialog
        open={confirmOpen}
        onOpenChange={setConfirmOpen}
        title={t('mon.releases.upgrades.wizardConfirmTitle')}
        description={
          preview
            ? t('mon.releases.upgrades.wizardConfirmDesc', {
                target: preview.targetName,
                from: preview.currentVersion,
                to: preview.targetVersion,
              })
            : undefined
        }
        tone="danger"
        typeToConfirm="UPGRADE"
        confirmLabel={t('mon.releases.upgrades.wizardApplyBtn')}
        loading={applyMut.isPending}
        onConfirm={() => {
          if (preview) {
            applyMut.mutate({
              targetType: preview.targetType,
              targetName: preview.targetName,
              toVersion: preview.targetVersion,
              confirm: 'UPGRADE',
              allowBreaking,
            });
          }
        }}
      />
    </>
  );
};

export const RollbackGuideDrawer: React.FC<{
  target: RollbackGuideTarget | null;
  onClose: () => void;
}> = ({ target, onClose }) => {
  const { t } = useLocale();
  const guideQuery = useLiveQuery(
    SYSTEM_OPS_KEYS.rollbackGuide(
      target?.targetType ?? 'CORE',
      target?.targetName ?? 'core',
      target?.fromVersion ?? '0.0.0',
      target?.toVersion ?? '0.0.0',
    ),
    () =>
      systemOpsApi.getRollbackGuide({
        targetType: target!.targetType,
        targetName: target!.targetName,
        fromVersion: target!.fromVersion,
        toVersion: target!.toVersion,
      }),
    { tier: 'static', enabled: Boolean(target) },
  );

  if (!target) return null;

  return (
    <DetailSheet
      open={Boolean(target)}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
      title={t('mon.releases.upgrades.rollbackBtn')}
      subtitle={`${target.targetName} · v${target.toVersion} → v${target.fromVersion}`}
      width="lg"
    >
      {guideQuery.isPending && !guideQuery.data ? (
        <PanelState status="loading" skeleton="rows" />
      ) : guideQuery.isError && !guideQuery.data ? (
        <PanelState status="error" error={guideQuery.error} onRetry={() => void guideQuery.refetch()} />
      ) : guideQuery.data ? (
        <RollbackGuideView guide={guideQuery.data} />
      ) : null}
    </DetailSheet>
  );
};
