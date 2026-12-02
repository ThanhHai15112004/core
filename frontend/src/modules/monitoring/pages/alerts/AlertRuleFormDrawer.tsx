import React, { useState } from 'react';
import { Save } from 'lucide-react';
import { useAppMutation } from '@core/data';
import { useFormat } from '@core/hooks/useFormat';
import { useLocale } from '@core/i18n/index';
import { cn } from '@core/lib/cn';
import {
  Badge,
  Button,
  Input,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Switch,
  Textarea,
} from '@core/ui/primitives';
import { DetailSection, DetailSheet } from '@core/ui/blocks';
import { METRICS_OPS_KEYS, metricsOpsApi } from '../../services/metrics-ops.api';
import {
  ALL_ALERT_CHANNELS,
  ALL_ALERT_METRIC_KEYS,
  ALL_ALERT_OPERATORS,
  ALL_ALERT_SEVERITIES,
  type AlertChannel,
  type AlertMetricKey,
  type AlertOperator,
  type AlertRuleScope,
  type AlertRuleView,
  type AlertSeverity,
  type CreateAlertRuleInput,
  type UpdateAlertRuleInput,
} from '../../types/metrics-ops.types';
import {
  formatAlertMetricValue,
  formatSecondsShort,
  OPERATOR_SYMBOL,
} from './alerts-format';

interface AlertRuleFormDrawerProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  rule: AlertRuleView | null;
}

const CODE_REGEX = /^[A-Za-z0-9._-]+$/;

const AlertRuleFormBody: React.FC<{
  rule: AlertRuleView | null;
  onClose: () => void;
}> = ({ rule, onClose }) => {
  const { t } = useLocale();
  const f = useFormat();
  const isEdit = Boolean(rule);

  const [code, setCode] = useState(rule?.code ?? '');
  const [name, setName] = useState(rule?.name ?? '');
  const [description, setDescription] = useState(rule?.description ?? '');
  const [severity, setSeverity] = useState<AlertSeverity>(rule?.severity ?? 'WARNING');
  const [isEnabled, setIsEnabled] = useState(rule?.isEnabled ?? true);
  const [metricKey, setMetricKey] = useState<AlertMetricKey>(
    rule?.metricKey ?? 'http.error_rate',
  );
  const [operator, setOperator] = useState<AlertOperator>(rule?.operator ?? 'gt');
  const [threshold, setThreshold] = useState(String(rule?.threshold ?? 5));

  const [scopeModule, setScopeModule] = useState(rule?.scope?.module ?? '');
  const [scopeVersion, setScopeVersion] = useState(rule?.scope?.version ?? '');
  const [scopeRoute, setScopeRoute] = useState(rule?.scope?.route ?? '');
  const [scopeInstance, setScopeInstance] = useState(rule?.scope?.instance ?? '');
  const [scopeRuntime, setScopeRuntime] = useState(rule?.scope?.runtime ?? '');
  const [scopeQueue, setScopeQueue] = useState(rule?.scope?.queue ?? '');
  const [scopeProvider, setScopeProvider] = useState(rule?.scope?.provider ?? '');

  const [windowSeconds, setWindowSeconds] = useState(String(rule?.windowSeconds ?? 300));
  const [forSeconds, setForSeconds] = useState(String(rule?.forSeconds ?? 0));
  const [cooldownSeconds, setCooldownSeconds] = useState(String(rule?.cooldownSeconds ?? 300));

  const [channels, setChannels] = useState<AlertChannel[]>(
    rule?.channels.length ? [...rule.channels] : ['log', 'notification'],
  );
  const [webhookUrl, setWebhookUrl] = useState(rule?.webhookUrl ?? '');
  const [roleCodesRaw, setRoleCodesRaw] = useState(
    rule?.notifyTargets?.roleCodes?.join(', ') ?? '',
  );
  const [userIdsRaw, setUserIdsRaw] = useState(
    rule?.notifyTargets?.userIds?.join(', ') ?? '',
  );
  const [formError, setFormError] = useState<string | null>(null);

  const createMut = useAppMutation({
    mutationFn: (payload: CreateAlertRuleInput) => metricsOpsApi.createRule(payload),
    invalidate: [METRICS_OPS_KEYS.all],
    success: t('mon.alerts.ruleForm.createSuccess'),
    error: t('mon.alerts.ruleForm.createError'),
    onSuccess: onClose,
  });

  const updateMut = useAppMutation({
    mutationFn: (payload: { id: number; data: UpdateAlertRuleInput }) =>
      metricsOpsApi.updateRule(payload.id, payload.data),
    invalidate: [METRICS_OPS_KEYS.all],
    success: t('mon.alerts.ruleForm.updateSuccess'),
    error: t('mon.alerts.ruleForm.updateError'),
    onSuccess: onClose,
  });

  const toggleChannel = (ch: AlertChannel) => {
    setChannels((prev) => (prev.includes(ch) ? prev.filter((c) => c !== ch) : [...prev, ch]));
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    const trimmedCode = code.trim();
    const trimmedName = name.trim();
    const numThreshold = Number(threshold);
    const numWindow = Number(windowSeconds);
    const numFor = Number(forSeconds);
    const numCooldown = Number(cooldownSeconds);

    if (!isEdit && (trimmedCode.length < 2 || trimmedCode.length > 80 || !CODE_REGEX.test(trimmedCode))) {
      setFormError(t('mon.alerts.ruleForm.validationCode'));
      return;
    }

    if (trimmedName.length < 2 || !Number.isFinite(numThreshold)) {
      setFormError(t('mon.alerts.ruleForm.validationRequired'));
      return;
    }

    if (
      !Number.isInteger(numWindow) ||
      numWindow < 60 ||
      numWindow > 86400 ||
      !Number.isInteger(numFor) ||
      numFor < 0 ||
      numFor > 86400 ||
      !Number.isInteger(numCooldown) ||
      numCooldown < 10 ||
      numCooldown > 86400
    ) {
      setFormError(t('mon.alerts.ruleForm.validationTiming'));
      return;
    }

    const scopeEntries: Array<[keyof AlertRuleScope, string]> = [
      ['module', scopeModule.trim()],
      ['version', scopeVersion.trim()],
      ['route', scopeRoute.trim()],
      ['instance', scopeInstance.trim()],
      ['runtime', scopeRuntime.trim()],
      ['queue', scopeQueue.trim()],
      ['provider', scopeProvider.trim()],
    ];
    const scopeObj: AlertRuleScope = {};
    let hasScope = false;
    for (const [k, v] of scopeEntries) {
      if (v) {
        scopeObj[k] = v;
        hasScope = true;
      }
    }

    const parsedRoles = roleCodesRaw
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    const parsedUserIds = userIdsRaw
      .split(',')
      .map((s) => Number(s.trim()))
      .filter((n) => Number.isInteger(n) && n > 0);
    const notifyTargets =
      parsedRoles.length > 0 || parsedUserIds.length > 0
        ? {
            roleCodes: parsedRoles.length ? parsedRoles : undefined,
            userIds: parsedUserIds.length ? parsedUserIds : undefined,
          }
        : null;

    const commonData = {
      name: trimmedName,
      description: description.trim() || null,
      isEnabled,
      metricKey,
      scope: hasScope ? scopeObj : null,
      operator,
      threshold: numThreshold,
      windowSeconds: numWindow,
      forSeconds: numFor,
      cooldownSeconds: numCooldown,
      severity,
      channels,
      webhookUrl: channels.includes('webhook') ? webhookUrl.trim() || null : null,
      notifyTargets: channels.includes('notification') ? notifyTargets : null,
    };

    if (rule) {
      updateMut.mutate({ id: rule.id, data: commonData });
    } else {
      createMut.mutate({ code: trimmedCode, ...commonData });
    }
  };

  const numThrPreview = Number(threshold);
  const numWinPreview = Number(windowSeconds);
  const exprPreview = `${metricKey} ${OPERATOR_SYMBOL[operator]} ${
    Number.isFinite(numThrPreview) ? formatAlertMetricValue(numThrPreview, metricKey, f) : threshold
  } · ${Number.isFinite(numWinPreview) && numWinPreview > 0 ? formatSecondsShort(numWinPreview) : `${windowSeconds}s`} · ${severity}`;

  const isPending = createMut.isPending || updateMut.isPending;

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-5">
      {formError && (
        <div className="rounded-xl border border-crit-border/70 border-l-[3px] border-l-crit bg-crit-bg/50 px-3.5 py-2.5 text-xs font-medium text-crit-fg">
          {formError}
        </div>
      )}

      {/* 1. Identity & Severity */}
      <DetailSection title={t('mon.alerts.ruleForm.sectionIdentity')}>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div className="flex flex-col gap-1">
            <label className="text-xs font-medium text-fg-2" htmlFor="alert-rule-code">
              {t('mon.alerts.ruleForm.codeLabel')}
            </label>
            <Input
              id="alert-rule-code"
              value={code}
              disabled={isEdit}
              onChange={(e) => setCode(e.target.value)}
              placeholder={t('mon.alerts.ruleForm.codePlaceholder')}
              className="font-mono text-xs"
            />
            {!isEdit && (
              <span className="text-2xs text-muted">{t('mon.alerts.ruleForm.codeHint')}</span>
            )}
          </div>

          <div className="flex flex-col gap-1">
            <label className="text-xs font-medium text-fg-2" htmlFor="alert-rule-severity">
              {t('mon.alerts.ruleForm.severityLabel')}
            </label>
            <Select value={severity} onValueChange={(v) => setSeverity(v as AlertSeverity)}>
              <SelectTrigger id="alert-rule-severity" size="sm">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {ALL_ALERT_SEVERITIES.map((s) => (
                  <SelectItem key={s} value={s}>
                    {t(`mon.alerts.severity.${s}`)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="flex flex-col gap-1 sm:col-span-2">
            <label className="text-xs font-medium text-fg-2" htmlFor="alert-rule-name">
              {t('mon.alerts.ruleForm.nameLabel')}
            </label>
            <Input
              id="alert-rule-name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder={t('mon.alerts.ruleForm.namePlaceholder')}
            />
          </div>

          <div className="flex flex-col gap-1 sm:col-span-2">
            <label className="text-xs font-medium text-fg-2" htmlFor="alert-rule-desc">
              {t('mon.alerts.ruleForm.descLabel')}
            </label>
            <Textarea
              id="alert-rule-desc"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder={t('mon.alerts.ruleForm.descPlaceholder')}
              rows={2}
            />
          </div>

          <label
            htmlFor="alert-rule-enabled"
            className="flex cursor-pointer items-center justify-between rounded-xl border border-border bg-panel-2 px-3 py-2 text-xs font-medium text-fg sm:col-span-2"
          >
            <span>{t('mon.alerts.ruleForm.enabledLabel')}</span>
            <Switch
              id="alert-rule-enabled"
              checked={isEnabled}
              onCheckedChange={setIsEnabled}
            />
          </label>
        </div>
      </DetailSection>

      {/* 2. Condition */}
      <DetailSection title={t('mon.alerts.ruleForm.sectionCondition')}>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-12">
          <div className="flex flex-col gap-1 sm:col-span-6">
            <label className="text-xs font-medium text-fg-2" htmlFor="alert-rule-metric">
              {t('mon.alerts.ruleForm.metricLabel')}
            </label>
            <Select value={metricKey} onValueChange={(v) => setMetricKey(v as AlertMetricKey)}>
              <SelectTrigger id="alert-rule-metric" size="sm">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {ALL_ALERT_METRIC_KEYS.map((m) => (
                  <SelectItem key={m} value={m}>
                    {t(`mon.alerts.metrics.${m}`)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="flex flex-col gap-1 sm:col-span-3">
            <label className="text-xs font-medium text-fg-2" htmlFor="alert-rule-operator">
              {t('mon.alerts.ruleForm.operatorLabel')}
            </label>
            <Select value={operator} onValueChange={(v) => setOperator(v as AlertOperator)}>
              <SelectTrigger id="alert-rule-operator" size="sm">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {ALL_ALERT_OPERATORS.map((op) => (
                  <SelectItem key={op} value={op}>
                    {t(`mon.alerts.operator.${op}`)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="flex flex-col gap-1 sm:col-span-3">
            <label className="text-xs font-medium text-fg-2" htmlFor="alert-rule-threshold">
              {t('mon.alerts.ruleForm.thresholdLabel')}
            </label>
            <Input
              id="alert-rule-threshold"
              type="number"
              step="any"
              value={threshold}
              onChange={(e) => setThreshold(e.target.value)}
              className="font-mono text-xs tabular-nums"
            />
          </div>
        </div>

        <div className="mt-2.5 flex items-center justify-between gap-2 rounded-lg border border-border/60 bg-panel-2 px-3 py-2 text-xs">
          <span className="text-muted">{t('mon.alerts.ruleForm.previewLabel')}</span>
          <Badge tone="info" size="xs" className="font-mono">
            {exprPreview}
          </Badge>
        </div>
      </DetailSection>

      {/* 3. Scope Filters */}
      <DetailSection title={t('mon.alerts.ruleForm.sectionScope')}>
        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
          <Input
            aria-label={t('mon.alerts.ruleForm.scopeModule')}
            placeholder={t('mon.alerts.ruleForm.scopeModule')}
            value={scopeModule}
            onChange={(e) => setScopeModule(e.target.value)}
            className="h-8 font-mono text-xs"
          />
          <Input
            aria-label={t('mon.alerts.ruleForm.scopeVersion')}
            placeholder={t('mon.alerts.ruleForm.scopeVersion')}
            value={scopeVersion}
            onChange={(e) => setScopeVersion(e.target.value)}
            className="h-8 font-mono text-xs"
          />
          <Input
            aria-label={t('mon.alerts.ruleForm.scopeRoute')}
            placeholder={t('mon.alerts.ruleForm.scopeRoute')}
            value={scopeRoute}
            onChange={(e) => setScopeRoute(e.target.value)}
            className="h-8 font-mono text-xs sm:col-span-2"
          />
          <Input
            aria-label={t('mon.alerts.ruleForm.scopeRuntime')}
            placeholder={t('mon.alerts.ruleForm.scopeRuntime')}
            value={scopeRuntime}
            onChange={(e) => setScopeRuntime(e.target.value)}
            className="h-8 font-mono text-xs"
          />
          <Input
            aria-label={t('mon.alerts.ruleForm.scopeInstance')}
            placeholder={t('mon.alerts.ruleForm.scopeInstance')}
            value={scopeInstance}
            onChange={(e) => setScopeInstance(e.target.value)}
            className="h-8 font-mono text-xs"
          />
          <Input
            aria-label={t('mon.alerts.ruleForm.scopeQueue')}
            placeholder={t('mon.alerts.ruleForm.scopeQueue')}
            value={scopeQueue}
            onChange={(e) => setScopeQueue(e.target.value)}
            className="h-8 font-mono text-xs"
          />
          <Input
            aria-label={t('mon.alerts.ruleForm.scopeProvider')}
            placeholder={t('mon.alerts.ruleForm.scopeProvider')}
            value={scopeProvider}
            onChange={(e) => setScopeProvider(e.target.value)}
            className="h-8 font-mono text-xs"
          />
        </div>
      </DetailSection>

      {/* 4. Timing */}
      <DetailSection title={t('mon.alerts.ruleForm.sectionTiming')}>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div className="flex flex-col gap-1">
            <label className="text-xs font-medium text-fg-2" htmlFor="alert-rule-window">
              {t('mon.alerts.ruleForm.windowLabel')}
            </label>
            <Input
              id="alert-rule-window"
              type="number"
              min={60}
              max={86400}
              value={windowSeconds}
              onChange={(e) => setWindowSeconds(e.target.value)}
              className="h-8 font-mono text-xs tabular-nums"
            />
          </div>
          <div className="flex flex-col gap-1">
            <label className="text-xs font-medium text-fg-2" htmlFor="alert-rule-for">
              {t('mon.alerts.ruleForm.forLabel')}
            </label>
            <Input
              id="alert-rule-for"
              type="number"
              min={0}
              max={86400}
              value={forSeconds}
              onChange={(e) => setForSeconds(e.target.value)}
              className="h-8 font-mono text-xs tabular-nums"
            />
          </div>
          <div className="flex flex-col gap-1">
            <label className="text-xs font-medium text-fg-2" htmlFor="alert-rule-cooldown">
              {t('mon.alerts.ruleForm.cooldownLabel')}
            </label>
            <Input
              id="alert-rule-cooldown"
              type="number"
              min={10}
              max={86400}
              value={cooldownSeconds}
              onChange={(e) => setCooldownSeconds(e.target.value)}
              className="h-8 font-mono text-xs tabular-nums"
            />
          </div>
        </div>
      </DetailSection>

      {/* 5. Channels */}
      <DetailSection title={t('mon.alerts.ruleForm.sectionChannels')}>
        <div className="flex flex-wrap gap-2">
          {ALL_ALERT_CHANNELS.map((ch) => {
            const active = channels.includes(ch);
            return (
              <button
                key={ch}
                type="button"
                aria-pressed={active}
                onClick={() => toggleChannel(ch)}
                className={cn(
                  'rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors',
                  active
                    ? 'border-primary bg-primary text-primary-fg shadow-sm'
                    : 'border-border bg-panel-2 text-muted hover:text-fg',
                )}
              >
                {t(`mon.alerts.channels.${ch}`)}
              </button>
            );
          })}
        </div>

        {channels.includes('webhook') && (
          <div className="mt-3 flex flex-col gap-1">
            <label className="text-xs font-medium text-fg-2" htmlFor="alert-rule-webhook">
              {t('mon.alerts.ruleForm.webhookUrlLabel')}
            </label>
            <Input
              id="alert-rule-webhook"
              value={webhookUrl}
              onChange={(e) => setWebhookUrl(e.target.value)}
              placeholder={t('mon.alerts.ruleForm.webhookUrlPlaceholder')}
              className="h-8 font-mono text-xs"
            />
          </div>
        )}

        {channels.includes('notification') && (
          <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="flex flex-col gap-1">
              <label className="text-xs font-medium text-fg-2" htmlFor="alert-rule-roles">
                {t('mon.alerts.ruleForm.roleCodesLabel')}
              </label>
              <Input
                id="alert-rule-roles"
                value={roleCodesRaw}
                onChange={(e) => setRoleCodesRaw(e.target.value)}
                placeholder={t('mon.alerts.ruleForm.roleCodesPlaceholder')}
                className="h-8 font-mono text-xs"
              />
            </div>
            <div className="flex flex-col gap-1">
              <label className="text-xs font-medium text-fg-2" htmlFor="alert-rule-users">
                {t('mon.alerts.ruleForm.userIdsLabel')}
              </label>
              <Input
                id="alert-rule-users"
                value={userIdsRaw}
                onChange={(e) => setUserIdsRaw(e.target.value)}
                placeholder={t('mon.alerts.ruleForm.userIdsPlaceholder')}
                className="h-8 font-mono text-xs"
              />
            </div>
          </div>
        )}
      </DetailSection>

      {/* Footer Actions */}
      <div className="flex items-center justify-end gap-2 border-t border-border pt-3">
        <Button type="button" size="sm" variant="secondary" onClick={onClose} disabled={isPending}>
          {t('mon.alerts.common.cancel')}
        </Button>
        <Button type="submit" size="sm" variant="primary" disabled={isPending}>
          <Save className="size-3.5" />
          <span>{t(isEdit ? 'mon.alerts.common.save' : 'mon.alerts.common.create')}</span>
        </Button>
      </div>
    </form>
  );
};

export const AlertRuleFormDrawer: React.FC<AlertRuleFormDrawerProps> = ({
  open,
  onOpenChange,
  rule,
}) => {
  const { t } = useLocale();
  return (
    <DetailSheet
      open={open}
      onOpenChange={onOpenChange}
      width="lg"
      title={
        rule
          ? t('mon.alerts.ruleForm.editTitle', { code: rule.code })
          : t('mon.alerts.ruleForm.createTitle')
      }
      subtitle={t('mon.alerts.ruleForm.subtitle')}
    >
      {open && (
        <AlertRuleFormBody
          key={rule ? `edit-${rule.id}` : 'create'}
          rule={rule}
          onClose={() => onOpenChange(false)}
        />
      )}
    </DetailSheet>
  );
};
