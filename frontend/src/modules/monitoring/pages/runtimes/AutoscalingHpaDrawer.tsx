import React, { useMemo, useState } from 'react';
import { Copy, Download } from 'lucide-react';
import { toast } from 'sonner';
import { useLiveQuery } from '@core/data';
import { useLocale } from '@core/i18n/index';
import { cn } from '@core/lib/cn';
import { Badge, Button, Input } from '@core/ui/primitives';
import { CodeBlock, DetailSheet, PanelState } from '@core/ui/blocks';
import { RUNTIMES_KEYS, runtimesApi } from '../../services/runtimes.api';
import type { AutoscalingTarget } from '../../types/runtimes.types';

const K8S_NAME_RE = /^[a-z0-9]([-a-z0-9]*[a-z0-9])?$/;

function validateK8sName(raw: string): boolean {
  const trimmed = raw.trim();
  if (!trimmed) return true;
  return trimmed.length <= 63 && K8S_NAME_RE.test(trimmed);
}

interface AutoscalingHpaDrawerProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  target: AutoscalingTarget;
  onTargetChange: (target: AutoscalingTarget) => void;
}

export const AutoscalingHpaDrawer: React.FC<AutoscalingHpaDrawerProps> = ({
  open,
  onOpenChange,
  target,
  onTargetChange,
}) => {
  const { t } = useLocale();
  const [namespace, setNamespace] = useState('');
  const [deploymentName, setDeploymentName] = useState('');

  const nsValid = validateK8sName(namespace);
  const depValid = validateK8sName(deploymentName);
  const queryValid = nsValid && depValid;

  const trimmedNs = namespace.trim();
  const trimmedDep = deploymentName.trim();

  const hpaQuery = useLiveQuery(
    RUNTIMES_KEYS.hpa(target, trimmedNs, trimmedDep),
    () =>
      runtimesApi.getAutoscalingHpa({
        target,
        ...(trimmedNs ? { namespace: trimmedNs } : {}),
        ...(trimmedDep ? { deploymentName: trimmedDep } : {}),
      }),
    { enabled: open && queryValid, tier: 'slow' },
  );

  const data = hpaQuery.data;

  const policyLabel = useMemo(() => {
    if (!data) return null;
    return t('mon.runtimes.hpa.policyBadge', {
      min: data.policy.minReplicas,
      max: data.policy.maxReplicas,
    });
  }, [data, t]);

  const handleCopy = async () => {
    if (!data?.yaml) return;
    try {
      await navigator.clipboard.writeText(data.yaml);
      toast.success(t('mon.runtimes.hpa.copiedYaml'));
    } catch {
      toast.error(t('ui.toast.failed'));
    }
  };

  const handleDownload = () => {
    if (!data?.yaml) return;
    const blob = new Blob([data.yaml], { type: 'text/yaml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = data.filename || `hpa-${target}.yaml`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  return (
    <DetailSheet
      open={open}
      onOpenChange={onOpenChange}
      width="lg"
      title={t('mon.runtimes.hpa.title')}
      subtitle={t('mon.runtimes.hpa.subtitle')}
      actions={
        <div className="flex flex-wrap items-center gap-2">
          {data && (
            <Badge size="xs" className="font-mono">
              {data.filename}
            </Badge>
          )}
          {policyLabel && (
            <Badge tone="info" size="xs">
              {policyLabel}
            </Badge>
          )}
          <Button size="xs" variant="secondary" disabled={!data?.yaml} onClick={() => void handleCopy()}>
            <Copy />
            <span>{t('mon.runtimes.hpa.copyYaml')}</span>
          </Button>
          <Button size="xs" variant="primary" disabled={!data?.yaml} onClick={handleDownload}>
            <Download />
            <span>{t('mon.runtimes.hpa.downloadYaml')}</span>
          </Button>
        </div>
      }
    >
      <div className="flex flex-col gap-4">
        {/* Form Inputs */}
        <div className="grid grid-cols-1 gap-3 rounded-xl border border-border bg-panel-2/60 p-3.5 sm:grid-cols-3">
          <div className="flex flex-col gap-1.5">
            <span className="text-xs font-medium text-muted">
              {t('mon.runtimes.hpa.targetLabel')}
            </span>
            <div className="inline-flex h-9 items-center rounded-lg border border-border-strong bg-panel p-0.5">
              {(['api', 'worker'] as const).map((item) => (
                <button
                  key={item}
                  type="button"
                  onClick={() => onTargetChange(item)}
                  className={cn(
                    'flex-1 rounded-md px-2.5 py-1 text-xs font-medium transition-colors',
                    target === item
                      ? 'bg-primary text-primary-fg shadow-sm'
                      : 'text-muted hover:text-fg',
                  )}
                >
                  {t(item === 'api' ? 'mon.runtimes.common.apiTarget' : 'mon.runtimes.common.workerTarget')}
                </button>
              ))}
            </div>
          </div>

          <div className="flex flex-col gap-1.5">
            <label htmlFor="hpa-namespace-input" className="text-xs font-medium text-muted">
              {t('mon.runtimes.hpa.namespaceLabel')}
            </label>
            <Input
              id="hpa-namespace-input"
              value={namespace}
              onChange={(e) => setNamespace(e.target.value)}
              placeholder={t('mon.runtimes.hpa.namespacePlaceholder')}
              className={cn('font-mono text-xs', !nsValid && 'border-crit focus-visible:border-crit')}
            />
            {!nsValid && (
              <span className="text-2xs text-crit-fg">{t('mon.runtimes.hpa.invalidK8sName')}</span>
            )}
          </div>

          <div className="flex flex-col gap-1.5">
            <label htmlFor="hpa-deployment-input" className="text-xs font-medium text-muted">
              {t('mon.runtimes.hpa.deploymentLabel')}
            </label>
            <Input
              id="hpa-deployment-input"
              value={deploymentName}
              onChange={(e) => setDeploymentName(e.target.value)}
              placeholder={t('mon.runtimes.hpa.deploymentPlaceholder')}
              className={cn('font-mono text-xs', !depValid && 'border-crit focus-visible:border-crit')}
            />
            {!depValid && (
              <span className="text-2xs text-crit-fg">{t('mon.runtimes.hpa.invalidK8sName')}</span>
            )}
          </div>
        </div>

        {/* YAML Output */}
        {hpaQuery.isPending && !data ? (
          <PanelState status="loading" skeleton="block" />
        ) : hpaQuery.error ? (
          <PanelState status="error" error={hpaQuery.error} onRetry={() => void hpaQuery.refetch()} />
        ) : data ? (
          <CodeBlock code={data.yaml} maxHeight={520} copy={false} />
        ) : null}
      </div>
    </DetailSheet>
  );
};
