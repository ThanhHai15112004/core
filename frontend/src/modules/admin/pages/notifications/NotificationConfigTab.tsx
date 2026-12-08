import React, { useState } from 'react';
import { Save, Shield, SlidersHorizontal } from 'lucide-react';
import { toast } from 'sonner';
import { useAppMutation, useLiveQuery } from '@core/data';
import { useLocale } from '@core/i18n/index';
import { Badge, Button, Input } from '@core/ui/primitives';
import { useAdminAuth } from '../../context/admin-auth-context';
import {
  adminNotificationsApi,
  type NotificationRuntimeConfig,
} from '../../services/admin-notifications.api';

const ConfigFormBody: React.FC<{
  initialConfig: NotificationRuntimeConfig;
  canManage: boolean;
  onSaved: () => void;
}> = ({ initialConfig, canManage, onSaved }) => {
  const { t } = useLocale();
  const [form, setForm] = useState<NotificationRuntimeConfig>(initialConfig);

  const { mutate: runSave, isPending } = useAppMutation({
    mutationFn: () =>
      adminNotificationsApi.updateConfig({
        enabled: form.enabled,
        inAppFeatureEnabled: form.inAppFeatureEnabled,
        emailFeatureEnabled: form.emailFeatureEnabled,
        smsFeatureEnabled: form.smsFeatureEnabled,
        pushFeatureEnabled: form.pushFeatureEnabled,
        orgUnitTargetingEnabled: form.orgUnitTargetingEnabled,
        roleTargetingEnabled: form.roleTargetingEnabled,
        allowUserCustomization: form.allowUserCustomization,
        lockSecurityInApp: form.lockSecurityInApp,
        autoReadOnOpen: form.autoReadOnOpen,
        retryEnabled: form.retryEnabled,
        autoSuppressOnPermanentFailure: form.autoSuppressOnPermanentFailure,
        quotaHardStopOnExceed: form.quotaHardStopOnExceed,
        retentionDays: form.retentionDays,
        maxRecipientsPerBatch: form.maxRecipientsPerBatch,
        retryMaxAttempts: form.retryMaxAttempts ?? 3,
        retryBaseDelaySec: form.retryBaseDelaySec ?? 30,
        emailDailyQuota: form.emailDailyQuota ?? 0,
        smsDailyQuota: form.smsDailyQuota ?? 0,
        smsMonthlyBudget: form.smsMonthlyBudget ?? 0,
        pushDailyQuota: form.pushDailyQuota ?? 0,
      }),
    success: false,
    onSuccess: () => {
      toast.success(t('admin.notifications.toast.configSaved'));
      onSaved();
    },
  });

  const toggleItems: ReadonlyArray<{
    key:
      | 'enabled'
      | 'inAppFeatureEnabled'
      | 'emailFeatureEnabled'
      | 'smsFeatureEnabled'
      | 'pushFeatureEnabled'
      | 'orgUnitTargetingEnabled'
      | 'roleTargetingEnabled'
      | 'allowUserCustomization'
      | 'lockSecurityInApp'
      | 'autoReadOnOpen'
      | 'retryEnabled'
      | 'autoSuppressOnPermanentFailure'
      | 'quotaHardStopOnExceed';
    label: string;
  }> = [
    { key: 'enabled', label: t('admin.notifications.config.enabledSwitch') },
    { key: 'inAppFeatureEnabled', label: t('admin.notifications.config.inAppSwitch') },
    { key: 'emailFeatureEnabled', label: t('admin.notifications.config.emailSwitch') },
    { key: 'smsFeatureEnabled', label: t('admin.notifications.config.smsSwitch') },
    { key: 'pushFeatureEnabled', label: t('admin.notifications.config.pushSwitch') },
    { key: 'orgUnitTargetingEnabled', label: t('admin.notifications.config.orgTargetingSwitch') },
    { key: 'roleTargetingEnabled', label: t('admin.notifications.config.roleTargetingSwitch') },
    { key: 'allowUserCustomization', label: t('admin.notifications.config.allowUserCustomSwitch') },
    { key: 'lockSecurityInApp', label: t('admin.notifications.config.lockSecuritySwitch') },
    { key: 'autoReadOnOpen', label: t('admin.notifications.config.autoReadSwitch') },
    { key: 'retryEnabled', label: t('admin.notifications.config.retryEnabledSwitch') },
    {
      key: 'autoSuppressOnPermanentFailure',
      label: t('admin.notifications.config.autoSuppressSwitch'),
    },
    { key: 'quotaHardStopOnExceed', label: t('admin.notifications.config.hardStopSwitch') },
  ];

  const numberItems: ReadonlyArray<{
    key:
      | 'retentionDays'
      | 'maxRecipientsPerBatch'
      | 'retryMaxAttempts'
      | 'retryBaseDelaySec'
      | 'emailDailyQuota'
      | 'smsDailyQuota'
      | 'smsMonthlyBudget'
      | 'pushDailyQuota';
    label: string;
  }> = [
    { key: 'retentionDays', label: t('admin.notifications.config.retentionDays') },
    { key: 'maxRecipientsPerBatch', label: t('admin.notifications.config.maxRecipients') },
    { key: 'retryMaxAttempts', label: t('admin.notifications.config.retryMaxAttempts') },
    { key: 'retryBaseDelaySec', label: t('admin.notifications.config.retryBaseDelay') },
    { key: 'emailDailyQuota', label: t('admin.notifications.config.emailDailyQuota') },
    { key: 'smsDailyQuota', label: t('admin.notifications.config.smsDailyQuota') },
    { key: 'smsMonthlyBudget', label: t('admin.notifications.config.smsMonthlyBudget') },
    { key: 'pushDailyQuota', label: t('admin.notifications.config.pushDailyQuota') },
  ];

  return (
    <form
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        if (canManage && !isPending) runSave();
      }}
    >
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <section className="space-y-3 rounded-xl border border-border bg-surface p-4 shadow-xs">
          <div className="flex items-center gap-2 text-sm font-semibold text-fg">
            <SlidersHorizontal className="size-4 text-primary" />
            <span>{t('admin.notifications.config.featuresCard')}</span>
          </div>

          <div className="divide-y divide-border">
            {toggleItems.map((item) => (
              <label
                key={item.key}
                className="flex items-center justify-between gap-3 py-2 text-xs text-fg"
              >
                <span>{item.label}</span>
                <input
                  type="checkbox"
                  checked={Boolean(form[item.key])}
                  disabled={!canManage}
                  onChange={(e) =>
                    setForm((prev) => ({
                      ...prev,
                      [item.key]: e.target.checked,
                    }))
                  }
                  className="size-4 rounded border-border accent-primary"
                />
              </label>
            ))}
          </div>
        </section>

        <section className="space-y-4 rounded-xl border border-border bg-surface p-4 shadow-xs">
          <div className="flex items-center gap-2 text-sm font-semibold text-fg">
            <Shield className="size-4 text-ok" />
            <span>{t('admin.notifications.config.quotasCard')}</span>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {numberItems.map((field) => (
              <div key={field.key}>
                <label className="mb-1.5 block text-xs font-medium text-fg">{field.label}</label>
                <Input
                  type="number"
                  min={0}
                  disabled={!canManage}
                  value={String(form[field.key] ?? 0)}
                  onChange={(e) =>
                    setForm((prev) => ({
                      ...prev,
                      [field.key]: Math.max(0, Number(e.target.value) || 0),
                    }))
                  }
                />
              </div>
            ))}
          </div>

          <div className="border-t border-border pt-3">
            <div className="mb-2 text-[11px] font-medium text-muted">
              {t('admin.notifications.config.providersSection')}
            </div>
            <div className="flex flex-wrap gap-1.5">
              {initialConfig.emailProvider && (
                <Badge variant="outline" tone="info">
                  {`${t('admin.notifications.channels.EMAIL')}: ${initialConfig.emailProvider}`}
                </Badge>
              )}
              {initialConfig.smsProvider && (
                <Badge variant="outline" tone="info">
                  {`${t('admin.notifications.channels.SMS')}: ${initialConfig.smsProvider}`}
                </Badge>
              )}
              {initialConfig.pushProvider && (
                <Badge variant="outline" tone="info">
                  {`${t('admin.notifications.channels.PUSH')}: ${initialConfig.pushProvider}`}
                </Badge>
              )}
            </div>
          </div>

          {canManage && (
            <div className="flex justify-end border-t border-border pt-3">
              <Button type="submit" size="sm" disabled={isPending}>
                <Save className="mr-1.5 size-3.5" />
                {isPending
                  ? t('admin.notifications.config.saving')
                  : t('admin.notifications.config.save')}
              </Button>
            </div>
          )}
        </section>
      </div>
    </form>
  );
};

export const NotificationConfigTab: React.FC = () => {
  const { t } = useLocale();
  const { isSuperAdmin, hasPermission } = useAdminAuth();
  const canManage = isSuperAdmin || hasPermission('notifications.manage');

  const {
    data: config,
    isLoading,
    refetch,
  } = useLiveQuery(['admin', 'notifications', 'config'], () => adminNotificationsApi.getConfig());

  if (isLoading || !config) {
    return (
      <div className="flex min-h-[200px] items-center justify-center rounded-xl border border-border bg-surface text-xs text-muted">
        {t('admin.notifications.config.loading')}
      </div>
    );
  }

  return (
    <ConfigFormBody
      key={JSON.stringify(config.enabledChannels)}
      initialConfig={config}
      canManage={canManage}
      onSaved={() => void refetch()}
    />
  );
};
