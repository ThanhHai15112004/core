import React, { useState } from 'react';
import { BellRing, Clock, Flame, KeyRound, ShieldAlert, ShieldCheck } from 'lucide-react';
import { toast } from 'sonner';
import { useAppMutation, useLiveQuery } from '@core/data';
import { useLocale } from '@core/i18n/index';
import { cn } from '@core/lib/cn';
import { formatNumber } from '@core/lib/format';
import {
  Button,
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  Input,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@core/ui/primitives';
import { useAdminAuth } from '../../context/admin-auth-context';
import { adminRolesApi } from '../../services/admin-roles.api';
import { PamAlertsReviewsPanel } from './PamAlertsReviewsPanel';
import { PamBreakGlassPanel } from './PamBreakGlassPanel';
import { PamGrantsPanel } from './PamGrantsPanel';
import { PamTargetsPanel } from './PamTargetsPanel';

type PamSubTabId = 'targets' | 'grants' | 'break-glass' | 'alerts-reviews';

export const PrivilegedAccessTab: React.FC = () => {
  const { t, locale } = useLocale();
  const { hasPermission } = useAdminAuth();
  const canReadPam = hasPermission('privileged-access.read');

  const [subTab, setSubTab] = useState<PamSubTabId>('targets');
  const [stepUpToken, setStepUpToken] = useState('');
  const [stepUpOpen, setStepUpOpen] = useState(false);
  const [stepUpMode, setStepUpMode] = useState<'TOTP' | 'PASSWORD'>('TOTP');
  const [otpCode, setOtpCode] = useState('');
  const [password, setPassword] = useState('');

  const { data: overview, refetch: refetchOverview } = useLiveQuery(
    ['admin', 'roles', 'pam-overview'],
    () => adminRolesApi.getOverview(),
    { enabled: canReadPam },
  );

  const { mutate: submitStepUp, isPending: verifying } = useAppMutation({
    mutationFn: () =>
      adminRolesApi.verifyStepUp(
        stepUpMode === 'TOTP'
          ? { code: otpCode.trim(), method: 'TOTP', action: 'privileged-access' }
          : { password, action: 'privileged-access' },
      ),
    success: false,
    onSuccess: (res) => {
      setStepUpToken(res.stepUpToken);
      setStepUpOpen(false);
      setOtpCode('');
      setPassword('');
      toast.success(t('admin.roles.pam.stepUpSuccess'));
    },
  });

  if (!canReadPam) {
    return (
      <div className="flex flex-col items-center justify-center gap-2 rounded-2xl border border-border bg-panel p-12 text-center">
        <ShieldAlert className="size-8 text-warn-fg" />
        <div className="text-sm font-semibold text-fg">
          {t('admin.roles.pam.permissionDeniedTitle')}
        </div>
        <p className="max-w-md text-xs text-muted">{t('admin.roles.pam.permissionDeniedDesc')}</p>
      </div>
    );
  }

  const pamSubTabs: ReadonlyArray<{
    id: PamSubTabId;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
  }> = [
    { id: 'targets', label: t('admin.roles.pam.subTabs.targets'), icon: ShieldAlert },
    { id: 'grants', label: t('admin.roles.pam.subTabs.grants'), icon: Clock },
    { id: 'break-glass', label: t('admin.roles.pam.subTabs.breakGlass'), icon: Flame },
    { id: 'alerts-reviews', label: t('admin.roles.pam.subTabs.alertsReviews'), icon: BellRing },
  ];

  return (
    <div className="space-y-4">
      {/* 4 Bento KPI Cards */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="rounded-2xl border border-border bg-panel p-4">
          <div className="flex items-center justify-between text-xs text-muted">
            <span>{t('admin.roles.pam.kpiTargets')}</span>
            <ShieldAlert className="size-4 text-primary" />
          </div>
          <div className="mt-1.5 text-2xl font-bold tracking-tight text-fg tabular-nums">
            {formatNumber(overview?.targetsTotal ?? 0, locale)}
          </div>
          <div className="mt-1 text-2xs text-muted">
            {t('admin.roles.pam.kpiTargetsSub', { count: overview?.targetsEnabled ?? 0 })}
          </div>
        </div>

        <div className="rounded-2xl border border-border bg-panel p-4">
          <div className="flex items-center justify-between text-xs text-muted">
            <span>{t('admin.roles.pam.kpiGrants')}</span>
            <Clock className="size-4 text-muted" />
          </div>
          <div className="mt-1.5 text-2xl font-bold tracking-tight text-fg tabular-nums">
            {formatNumber(
              (overview?.pendingGrantsCount ?? 0) + (overview?.activeGrantsCount ?? 0),
              locale,
            )}
          </div>
          <div className="mt-1 text-2xs text-muted">
            {t('admin.roles.pam.kpiGrantsSub', {
              pending: overview?.pendingGrantsCount ?? 0,
              active: overview?.activeGrantsCount ?? 0,
            })}
          </div>
        </div>

        <div className="rounded-2xl border border-border bg-panel p-4">
          <div className="flex items-center justify-between text-xs text-muted">
            <span>{t('admin.roles.pam.kpiBreakGlass')}</span>
            <Flame className="size-4 text-crit-fg" />
          </div>
          <div className="mt-1.5 text-2xl font-bold tracking-tight text-fg tabular-nums">
            {formatNumber(overview?.breakGlassTotal ?? 0, locale)}
          </div>
          <div className="mt-1 text-2xs text-muted">
            {t('admin.roles.pam.kpiBreakGlassSub', { active: overview?.breakGlassActiveCount ?? 0 })}
          </div>
        </div>

        <div className="rounded-2xl border border-border bg-panel p-4">
          <div className="flex items-center justify-between text-xs text-muted">
            <span>{t('admin.roles.pam.kpiAlertsReviews')}</span>
            <BellRing className="size-4 text-warn-fg" />
          </div>
          <div className="mt-1.5 text-2xl font-bold tracking-tight text-fg tabular-nums">
            {formatNumber(overview?.unacknowledgedAlertsCount ?? 0, locale)}
          </div>
          <div className="mt-1 text-2xs text-muted">
            {t('admin.roles.pam.kpiAlertsReviewsSub', {
              alerts: overview?.unacknowledgedAlertsCount ?? 0,
              reviews: overview?.openReviewsCount ?? 0,
            })}
          </div>
        </div>
      </div>

      {/* PAM Sub-Tab Switcher + Step-Up Status */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-border bg-panel px-4 py-2.5">
        <div className="flex flex-wrap items-center gap-1 rounded-xl bg-bg p-1">
          {pamSubTabs.map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setSubTab(item.id)}
                className={cn(
                  'inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors',
                  subTab === item.id
                    ? 'bg-panel text-fg shadow-sm'
                    : 'text-muted hover:text-fg',
                )}
              >
                <Icon className="size-3.5" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>

        <Button
          type="button"
          variant={stepUpToken ? 'outline' : 'secondary'}
          size="sm"
          onClick={() => setStepUpOpen(true)}
        >
          {stepUpToken ? (
            <ShieldCheck className="text-ok-fg" />
          ) : (
            <KeyRound className="text-warn-fg" />
          )}
          <span>
            {stepUpToken
              ? t('admin.roles.pam.stepUpVerified')
              : t('admin.roles.pam.stepUpRequired')}
          </span>
        </Button>
      </div>

      {subTab === 'targets' && (
        <PamTargetsPanel stepUpToken={stepUpToken} onChanged={() => void refetchOverview()} />
      )}
      {subTab === 'grants' && (
        <PamGrantsPanel stepUpToken={stepUpToken} onChanged={() => void refetchOverview()} />
      )}
      {subTab === 'break-glass' && (
        <PamBreakGlassPanel stepUpToken={stepUpToken} onChanged={() => void refetchOverview()} />
      )}
      {subTab === 'alerts-reviews' && (
        <PamAlertsReviewsPanel stepUpToken={stepUpToken} onChanged={() => void refetchOverview()} />
      )}

      {/* Step-Up MFA Verification Dialog */}
      <Dialog open={stepUpOpen} onOpenChange={setStepUpOpen}>
        <DialogContent className="max-w-md bg-panel">
          <DialogHeader>
            <DialogTitle>{t('admin.roles.pam.stepUpTitle')}</DialogTitle>
            <DialogDescription>{t('admin.roles.pam.stepUpDesc')}</DialogDescription>
          </DialogHeader>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              submitStepUp(undefined);
            }}
          >
            <DialogBody className="space-y-3.5">
              <div className="space-y-1">
                <label className="text-xs font-medium text-fg-2">
                  {t('admin.roles.pam.stepUpMethod')}
                </label>
                <Select
                  value={stepUpMode}
                  onValueChange={(v) => setStepUpMode(v as 'TOTP' | 'PASSWORD')}
                >
                  <SelectTrigger className="w-full text-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="TOTP">{t('admin.roles.pam.stepUpMethodTotp')}</SelectItem>
                    <SelectItem value="PASSWORD">
                      {t('admin.roles.pam.stepUpMethodPassword')}
                    </SelectItem>
                  </SelectContent>
                </Select>
              </div>

              {stepUpMode === 'TOTP' ? (
                <Input
                  required
                  value={otpCode}
                  onChange={(e) => setOtpCode(e.target.value)}
                  placeholder={t('admin.roles.pam.stepUpCodePlaceholder')}
                />
              ) : (
                <Input
                  required
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder={t('admin.roles.pam.stepUpPasswordPlaceholder')}
                />
              )}
            </DialogBody>
            <DialogFooter>
              <Button type="button" variant="ghost" onClick={() => setStepUpOpen(false)}>
                {t('admin.roles.actions.cancel')}
              </Button>
              <Button type="submit" variant="primary" disabled={verifying}>
                {t('admin.roles.pam.stepUpSubmit')}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
};
