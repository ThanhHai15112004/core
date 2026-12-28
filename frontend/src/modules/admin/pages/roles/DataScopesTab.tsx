import React, { useMemo, useState } from 'react';
import { Globe, Layers, Plus, ShieldCheck } from 'lucide-react';
import { useAppMutation, useLiveQuery } from '@core/data';
import { useLocale } from '@core/i18n/index';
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
  toast,
  Table,
  TableHeader,
  TableBody,
  TableRow,
  TableHead,
  TableCell,
} from '@core/ui/primitives';
import { useAdminAuth } from '../../context/admin-auth-context';
import { adminRolesApi } from '../../services/admin-roles.api';
import { DataScopePill } from './role-badges';
import { DATA_SCOPE_OPTIONS } from './role-helpers';

function parseIdList(raw: string): number[] | undefined {
  const nums = raw
    .split(',')
    .map((s) => Number(s.trim()))
    .filter((n) => Number.isInteger(n) && n >= 1);
  return nums.length > 0 ? nums : undefined;
}

export const DataScopesTab: React.FC = () => {
  const { t, locale } = useLocale();
  const { hasPermission } = useAdminAuth();
  const canManageRoles = hasPermission('roles.manage');

  const [ruleOpen, setRuleOpen] = useState(false);
  const [code, setCode] = useState('');
  const [resource, setResource] = useState('');
  const [moduleName, setModuleName] = useState('');
  const [ruleName, setRuleName] = useState('');
  const [ruleDesc, setRuleDesc] = useState('');
  const [allowPerm, setAllowPerm] = useState('');
  const [unitIdsText, setUnitIdsText] = useState('');
  const [userIdsText, setUserIdsText] = useState('');

  const { data: effective } = useLiveQuery(
    ['admin', 'roles', 'effective-scope'],
    () => adminRolesApi.getMyEffectiveDataScope(),
  );

  const { data: roles } = useLiveQuery(['admin', 'roles', 'list'], () => adminRolesApi.listRoles());

  const { data: rules, refetch: refetchRules } = useLiveQuery(
    ['admin', 'roles', 'custom-scope-rules'],
    () => adminRolesApi.listCustomScopeRules(),
  );

  const scopeCounts = useMemo(() => {
    const counts = new Map<number, number>();
    for (const r of roles ?? []) {
      counts.set(r.dataScope, (counts.get(r.dataScope) ?? 0) + 1);
    }
    return counts;
  }, [roles]);

  const { mutate: saveRule, isPending: savingRule } = useAppMutation({
    mutationFn: () =>
      adminRolesApi.registerCustomScopeRule({
        code: code.trim(),
        resource: resource.trim(),
        ...(moduleName.trim() ? { module: moduleName.trim() } : {}),
        name: ruleName.trim(),
        ...(ruleDesc.trim() ? { description: ruleDesc.trim() } : {}),
        ...(allowPerm.trim() ? { allowAllIfHasPermission: allowPerm.trim() } : {}),
        allowedOrganizationUnitIds: parseIdList(unitIdsText),
        allowedUserIds: parseIdList(userIdsText),
      }),
    success: false,
    onSuccess: () => {
      toast.success(t('admin.roles.toast.ruleCreated'));
      setRuleOpen(false);
      setCode('');
      setResource('');
      setModuleName('');
      setRuleName('');
      setRuleDesc('');
      setAllowPerm('');
      setUnitIdsText('');
      setUserIdsText('');
      void refetchRules();
    },
  });

  const filter = effective?.filter;
  const rulesList = rules ?? [];

  return (
    <div className="space-y-4">
      {/* Effective Scope Summary Card */}
      <div className="rounded-2xl border border-border bg-panel p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="flex size-10 items-center justify-center rounded-xl bg-accent-soft text-accent-soft-fg">
              <ShieldCheck className="size-5" />
            </div>
            <div>
              <div className="text-sm font-semibold text-fg">
                {t('admin.roles.scopes.effectiveTitle')}
              </div>
              <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-muted">
                {filter && <DataScopePill scope={filter.effectiveScope} />}
                <span className="rounded-full bg-panel-2 px-2.5 py-0.5 text-2xs font-medium text-fg-2">
                  {filter?.isUnrestricted
                    ? t('admin.roles.scopes.unrestricted')
                    : t('admin.roles.scopes.restricted')}
                </span>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="rounded-lg border border-border bg-bg px-3 py-1.5 text-fg-2 tabular-nums">
              {t('admin.roles.scopes.allowedUnits', {
                count: filter?.allowedOrganizationUnitIds.length ?? 0,
              })}
            </span>
            <span className="rounded-lg border border-border bg-bg px-3 py-1.5 text-fg-2 tabular-nums">
              {t('admin.roles.scopes.allowedUsers', {
                count: filter?.allowedUserIds.length ?? 0,
              })}
            </span>
          </div>
        </div>

        <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-border pt-3 text-xs">
          <span className="font-medium text-muted">{t('admin.roles.scopes.appliedRules')}:</span>
          {filter && filter.appliedRuleCodes.length > 0 ? (
            filter.appliedRuleCodes.map((ruleCode) => (
              <span
                key={ruleCode}
                className="rounded-md bg-panel-2 px-2 py-0.5 font-mono text-2xs text-fg"
              >
                {ruleCode}
              </span>
            ))
          ) : (
            <span className="text-muted">{t('admin.roles.scopes.noAppliedRules')}</span>
          )}
        </div>
      </div>

      {/* 4 Data Scope Levels Bento */}
      <div>
        <h3 className="mb-2.5 text-xs font-semibold text-muted uppercase tracking-wider">
          {t('admin.roles.scopes.catalogTitle')}
        </h3>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {DATA_SCOPE_OPTIONS.map((opt) => (
            <div key={opt.code} className="rounded-2xl border border-border bg-panel p-4">
              <div className="flex items-center justify-between gap-2">
                <DataScopePill scope={opt.code} />
                <span className="shrink-0 whitespace-nowrap text-2xs font-semibold text-muted tabular-nums">
                  {t('admin.roles.scopes.rolesUsing', { count: scopeCounts.get(opt.code) ?? 0 })}
                </span>
              </div>
              <p className="mt-2.5 text-xs leading-relaxed text-fg-2">
                {t(`admin.roles.scope.${opt.descKey}`)}
              </p>
            </div>
          ))}
        </div>
      </div>

      {/* Custom Scope Rules Table */}
      <div className="overflow-hidden rounded-2xl border border-border bg-panel">
        <div className="flex items-center justify-between gap-3 border-b border-border px-4 py-3">
          <div className="flex items-center gap-2 text-sm font-semibold text-fg">
            <Layers className="size-4 text-primary" />
            <span>{t('admin.roles.scopes.rulesTitle')}</span>
          </div>
          {canManageRoles && (
            <Button type="button" variant="default" size="sm" onClick={() => setRuleOpen(true)}>
              <Plus />
              <span>{t('admin.roles.scopes.addRule')}</span>
            </Button>
          )}
        </div>

        <div className="overflow-x-auto">
          <Table className="w-full border-collapse text-left text-xs">
            <TableHeader>
              <TableRow className="border-b border-border bg-bg text-muted">
                <TableHead className="px-3 py-2.5">{t('admin.roles.scopes.ruleCode')}</TableHead>
                <TableHead className="px-3 py-2.5">{t('admin.roles.scopes.ruleName')}</TableHead>
                <TableHead className="px-3 py-2.5">{t('admin.roles.scopes.ruleResource')}</TableHead>
                <TableHead className="px-3 py-2.5">{t('admin.roles.scopes.ruleModule')}</TableHead>
                <TableHead className="px-3 py-2.5 text-right">{t('admin.roles.scopes.rulePriority')}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody className="divide-y divide-border">
              {rulesList.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={5} className="py-10 text-center text-xs text-muted">
                    {t('admin.roles.scopes.emptyRules')}
                  </TableCell>
                </TableRow>
              ) : (
                rulesList.map((rule) => (
                  <TableRow key={rule.code} className="hover:bg-panel-2">
                    <TableCell className="px-3 py-2.5 font-mono text-2xs font-medium text-fg">
                      {rule.code}
                    </TableCell>
                    <TableCell className="px-3 py-2.5">
                      <div className="font-medium text-fg">{rule.name}</div>
                      {rule.description && (
                        <div className="truncate text-2xs text-muted">{rule.description}</div>
                      )}
                    </TableCell>
                    <TableCell className="px-3 py-2.5 font-mono text-2xs text-fg-2">{rule.resource}</TableCell>
                    <TableCell className="px-3 py-2.5 text-fg-2">
                      <span className="inline-flex items-center gap-1 rounded bg-bg px-2 py-0.5 text-2xs">
                        <Globe className="size-3 text-muted" />
                        <span>{rule.module}</span>
                      </span>
                    </TableCell>
                    <TableCell className="px-3 py-2.5 text-right font-mono tabular-nums text-fg-2">
                      {formatNumber(rule.priority, locale)}
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </div>
      </div>

      {/* Add Custom Rule Modal */}
      <Dialog open={ruleOpen} onOpenChange={setRuleOpen}>
        <DialogContent className="max-w-lg bg-panel">
          <DialogHeader>
            <DialogTitle>{t('admin.roles.scopes.ruleModalTitle')}</DialogTitle>
            <DialogDescription>{t('admin.roles.scopes.ruleModalDesc')}</DialogDescription>
          </DialogHeader>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!code.trim() || !resource.trim() || !ruleName.trim()) return;
              saveRule(undefined);
            }}
          >
            <DialogBody className="space-y-3.5">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="space-y-1">
                  <label className="text-xs font-medium text-fg-2">
                    {t('admin.roles.scopes.ruleCode')}
                  </label>
                  <Input required value={code} onChange={(e) => setCode(e.target.value)} />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-medium text-fg-2">
                    {t('admin.roles.scopes.ruleResource')}
                  </label>
                  <Input required value={resource} onChange={(e) => setResource(e.target.value)} />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="space-y-1">
                  <label className="text-xs font-medium text-fg-2">
                    {t('admin.roles.scopes.ruleName')}
                  </label>
                  <Input required value={ruleName} onChange={(e) => setRuleName(e.target.value)} />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-medium text-fg-2">
                    {t('admin.roles.scopes.ruleModule')}
                  </label>
                  <Input value={moduleName} onChange={(e) => setModuleName(e.target.value)} />
                </div>
              </div>

              <div className="space-y-1">
                <label className="text-xs font-medium text-fg-2">
                  {t('admin.roles.scopes.allowPermission')}
                </label>
                <Input
                  value={allowPerm}
                  onChange={(e) => setAllowPerm(e.target.value)}
                  placeholder={t('admin.roles.scopes.allowPermissionPlaceholder')}
                />
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="space-y-1">
                  <label className="text-xs font-medium text-fg-2">
                    {t('admin.roles.scopes.unitIdsLabel')}
                  </label>
                  <Input value={unitIdsText} onChange={(e) => setUnitIdsText(e.target.value)} />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-medium text-fg-2">
                    {t('admin.roles.scopes.userIdsLabel')}
                  </label>
                  <Input value={userIdsText} onChange={(e) => setUserIdsText(e.target.value)} />
                </div>
              </div>

              <div className="space-y-1">
                <label className="text-xs font-medium text-fg-2">
                  {t('admin.roles.scopes.ruleDesc')}
                </label>
                <Input value={ruleDesc} onChange={(e) => setRuleDesc(e.target.value)} />
              </div>
            </DialogBody>

            <DialogFooter>
              <Button type="button" variant="ghost" onClick={() => setRuleOpen(false)}>
                {t('admin.roles.actions.cancel')}
              </Button>
              <Button type="submit" variant="default" disabled={savingRule}>
                {t('admin.roles.actions.save')}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
};
