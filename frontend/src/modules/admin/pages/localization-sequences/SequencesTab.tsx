import React, { useDeferredValue, useMemo, useState } from 'react';
import {
  Archive,
  Building2,
  CalendarClock,
  Hash,
  History,
  Pencil,
  Play,
  Plus,
  RefreshCw,
  Sparkles,
} from 'lucide-react';
import { useAppMutation, useLiveQuery } from '@core/data';
import { useLocale } from '@core/i18n/index';
import { cn } from '@core/lib/cn';
import { formatNumber } from '@core/lib/format';
import { CopyButton, RelativeTime } from '@core/ui/blocks';
import {
  Badge,
  Button,
  Hint,
  Input,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  toast,
  Table,
  TableHeader,
  TableBody,
  TableRow,
  TableHead,
  TableCell,
} from '@core/ui/primitives';
import { useAdminAuth } from '../../context/admin-auth-context';
import {
  adminLocalizationSequencesApi,
  type SequenceRuleSummary,
} from '../../services/admin-localization-sequences.api';
import {
  SequenceHistoryDrawer,
  SequencePreviewGenerateSheet,
  SequenceRuleSheet,
} from './SequenceDialogs';
import { ALL_FILTER, SEQUENCE_RESET_POLICIES } from './loc-seq-helpers';

export const SequencesTab: React.FC = () => {
  const { t, locale } = useLocale();
  const { isSuperAdmin, hasPermission } = useAdminAuth();
  const canManage =
    isSuperAdmin || hasPermission('sequences.manage') || hasPermission('settings.manage');
  const canReadOrgs = hasPermission('organizations.read');

  const [search, setSearch] = useState('');
  const deferredSearch = useDeferredValue(search);
  const [moduleFilter, setModuleFilter] = useState<string>(ALL_FILTER);
  const [policyFilter, setPolicyFilter] = useState<string>(ALL_FILTER);

  const [sheetMode, setSheetMode] = useState<'create' | 'edit' | null>(null);
  const [selectedRule, setSelectedRule] = useState<SequenceRuleSummary | null>(null);
  const [previewRule, setPreviewRule] = useState<SequenceRuleSummary | null>(null);
  const [historyRule, setHistoryRule] = useState<SequenceRuleSummary | null>(null);

  const {
    data: sequencesData,
    isFetching,
    refetch,
  } = useLiveQuery(['admin', 'loc', 'sequences'], () =>
    adminLocalizationSequencesApi.listSequences(),
  );

  const { data: orgUnits } = useLiveQuery(
    ['admin', 'loc', 'org-units'],
    () => adminLocalizationSequencesApi.listOrganizationUnits(),
    { enabled: canReadOrgs },
  );

  const sequences = useMemo(() => sequencesData ?? [], [sequencesData]);

  const modules = useMemo(() => {
    const set = new Set<string>();
    for (const seq of sequences) {
      set.add(seq.module);
    }
    return Array.from(set).sort();
  }, [sequences]);

  const kpi = useMemo(() => {
    let unitScoped = 0;
    let periodicReset = 0;
    let archived = 0;
    for (const seq of sequences) {
      if (seq.scopeByUnit) unitScoped += 1;
      if (seq.resetPolicy !== 1) periodicReset += 1;
      if (seq.status === 2) archived += 1;
    }
    return {
      total: sequences.length,
      unitScoped,
      periodicReset,
      archived,
    };
  }, [sequences]);

  const filtered = useMemo(() => {
    const q = deferredSearch.trim().toLowerCase();
    return sequences.filter((seq) => {
      if (moduleFilter !== ALL_FILTER && seq.module !== moduleFilter) return false;
      if (policyFilter !== ALL_FILTER && String(seq.resetPolicy) !== policyFilter) return false;
      if (!q) return true;
      return (
        seq.key.toLowerCase().includes(q) ||
        seq.name.toLowerCase().includes(q) ||
        seq.prefix.toLowerCase().includes(q) ||
        seq.samplePreview.toLowerCase().includes(q) ||
        seq.resolvedTemplate.toLowerCase().includes(q)
      );
    });
  }, [sequences, deferredSearch, moduleFilter, policyFilter]);

  const { mutate: syncSeqs, isPending: isSyncing } = useAppMutation({
    mutationFn: () => adminLocalizationSequencesApi.syncSequences(),
    success: false,
    onSuccess: (res) => {
      toast.success(
        t('admin.localizationSequences.toast.syncedSequences', {
          count: formatNumber(res.totalSequences, locale),
        }),
      );
      void refetch();
    },
  });

  const kpiCards = [
    {
      label: t('admin.localizationSequences.kpi.totalSequences'),
      value: kpi.total,
      icon: Hash,
      toneClass: 'text-primary',
    },
    {
      label: t('admin.localizationSequences.kpi.unitScopedSequences'),
      value: kpi.unitScoped,
      icon: Building2,
      toneClass: 'text-info',
    },
    {
      label: t('admin.localizationSequences.kpi.periodicResetSequences'),
      value: kpi.periodicReset,
      icon: CalendarClock,
      toneClass: 'text-ok',
    },
    {
      label: t('admin.localizationSequences.kpi.archivedSequences'),
      value: kpi.archived,
      icon: Archive,
      toneClass: 'text-warn',
    },
  ];

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {kpiCards.map((card) => {
          const Icon = card.icon;
          return (
            <div
              key={card.label}
              className="flex items-start justify-between rounded-2xl border border-border bg-panel p-4"
            >
              <div className="space-y-1">
                <span className="text-xs text-muted">{card.label}</span>
                <div className="text-xl font-bold tracking-tight text-fg tabular-nums">
                  {formatNumber(card.value, locale)}
                </div>
              </div>
              <Icon className={cn('size-4', card.toneClass)} />
            </div>
          );
        })}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-border bg-panel p-3">
        <div className="flex flex-wrap items-center gap-2">
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={t('admin.localizationSequences.filters.searchSequences')}
            className="h-8 w-60 text-xs"
          />

          <Select value={moduleFilter} onValueChange={setModuleFilter}>
            <SelectTrigger className="h-8 w-44 text-xs">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={ALL_FILTER}>
                {t('admin.localizationSequences.filters.allModules')}
              </SelectItem>
              {modules.map((mod) => (
                <SelectItem key={mod} value={mod}>
                  {mod}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          <Select value={policyFilter} onValueChange={setPolicyFilter}>
            <SelectTrigger className="h-8 w-44 text-xs">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={ALL_FILTER}>
                {t('admin.localizationSequences.filters.allPolicies')}
              </SelectItem>
              {SEQUENCE_RESET_POLICIES.map((pol) => (
                <SelectItem key={pol.code} value={String(pol.code)}>
                  {t(`admin.localizationSequences.sequences.resetPolicies.${pol.name}`)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Hint content={t('admin.localizationSequences.actions.refresh')}>
            <Button
              type="button"
              variant="outline"
              size="icon-sm"
              onClick={() => void refetch()}
              aria-label={t('admin.localizationSequences.actions.refresh')}
            >
              <RefreshCw className={cn(isFetching && 'animate-spin')} />
            </Button>
          </Hint>

          {canManage && (
            <>
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={isSyncing}
                onClick={() => syncSeqs(undefined)}
              >
                <Sparkles />
                <span>{t('admin.localizationSequences.actions.syncSequences')}</span>
              </Button>
              <Button
                type="button"
                variant="default"
                size="sm"
                onClick={() => {
                  setSelectedRule(null);
                  setSheetMode('create');
                }}
              >
                <Plus />
                <span>{t('admin.localizationSequences.actions.createSequence')}</span>
              </Button>
            </>
          )}
        </div>
      </div>

      <div className="overflow-hidden rounded-2xl border border-border bg-panel">
        <div className="overflow-x-auto">
          <Table className="w-full border-collapse text-left text-xs">
            <TableHeader>
              <TableRow className="border-b border-border bg-bg text-muted">
                <TableHead className="px-4 py-2.5">
                  {t('admin.localizationSequences.sequences.colRule')}
                </TableHead>
                <TableHead className="px-3 py-2.5">
                  {t('admin.localizationSequences.sequences.colSample')}
                </TableHead>
                <TableHead className="px-3 py-2.5">
                  {t('admin.localizationSequences.sequences.colPolicy')}
                </TableHead>
                <TableHead className="px-3 py-2.5">
                  {t('admin.localizationSequences.sequences.colCounter')}
                </TableHead>
                <TableHead className="px-3 py-2.5">
                  {t('admin.localizationSequences.sequences.colUpdated')}
                </TableHead>
                <TableHead className="px-3 py-2.5 text-right">
                  {t('admin.localizationSequences.sequences.colActions')}
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody className="divide-y divide-border">
              {filtered.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={6} className="py-12 text-center text-xs text-muted">
                    {t('admin.localizationSequences.sequences.empty')}
                  </TableCell>
                </TableRow>
              ) : (
                filtered.map((rule) => (
                  <TableRow key={rule.key} className="hover:bg-panel-2">
                    <TableCell className="px-4 py-3">
                      <div className="space-y-0.5">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="font-medium text-fg">{rule.name}</span>
                          <Badge size="xs">{rule.module}</Badge>
                          {rule.isSystem && (
                            <Badge size="xs" variant="outline">
                              {t('admin.localizationSequences.badges.system')}
                            </Badge>
                          )}
                          {rule.status === 2 && (
                            <Badge size="xs" tone="warn">
                              {t('admin.localizationSequences.badges.archived')}
                            </Badge>
                          )}
                        </div>
                        <div className="flex items-center gap-1 font-mono text-2xs text-muted">
                          <span>{rule.key}</span>
                          <CopyButton value={rule.key} />
                        </div>
                      </div>
                    </TableCell>
                    <TableCell className="px-3 py-3">
                      <div className="space-y-1">
                        <Badge size="xs" tone="info">
                          {rule.samplePreview}
                        </Badge>
                        <div className="font-mono text-2xs text-muted">
                          {rule.resolvedTemplate}
                        </div>
                      </div>
                    </TableCell>
                    <TableCell className="px-3 py-3">
                      <div className="flex flex-wrap items-center gap-1">
                        <Badge size="xs">
                          {t(
                            `admin.localizationSequences.sequences.resetPolicies.${rule.resetPolicyName}`,
                          )}
                        </Badge>
                        <Badge size="xs" tone={rule.scopeByUnit ? 'info' : undefined}>
                          {rule.scopeByUnit
                            ? t('admin.localizationSequences.badges.unitScoped')
                            : t('admin.localizationSequences.badges.globalScope')}
                        </Badge>
                      </div>
                    </TableCell>
                    <TableCell className="px-3 py-3 font-mono text-2xs text-fg-2 tabular-nums">
                      {t('admin.localizationSequences.sequences.counterSummary', {
                        period: rule.currentPeriodKey,
                        value: formatNumber(rule.currentCounterValue, locale),
                      })}
                    </TableCell>
                    <TableCell className="px-3 py-3 whitespace-nowrap text-muted">
                      <RelativeTime value={rule.updatedAt} />
                    </TableCell>
                    <TableCell className="px-3 py-3 text-right">
                      <div className="inline-flex items-center gap-1">
                        <Hint content={t('admin.localizationSequences.actions.previewGenerate')}>
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon-xs"
                            aria-label={t('admin.localizationSequences.actions.previewGenerate')}
                            onClick={() => setPreviewRule(rule)}
                          >
                            <Play />
                          </Button>
                        </Hint>
                        {canManage && (
                          <Hint content={t('admin.localizationSequences.actions.edit')}>
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon-xs"
                              aria-label={t('admin.localizationSequences.actions.edit')}
                              onClick={() => {
                                setSelectedRule(rule);
                                setSheetMode('edit');
                              }}
                            >
                              <Pencil />
                            </Button>
                          </Hint>
                        )}
                        <Hint content={t('admin.localizationSequences.actions.history')}>
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon-xs"
                            aria-label={t('admin.localizationSequences.actions.history')}
                            onClick={() => setHistoryRule(rule)}
                          >
                            <History />
                          </Button>
                        </Hint>
                      </div>
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </div>
      </div>

      <SequenceRuleSheet
        rule={selectedRule}
        mode={sheetMode}
        onClose={() => {
          setSheetMode(null);
          setSelectedRule(null);
        }}
        onSaved={() => void refetch()}
      />

      <SequencePreviewGenerateSheet
        rule={previewRule}
        orgUnits={orgUnits ?? []}
        open={previewRule !== null}
        onOpenChange={(open) => {
          if (!open) setPreviewRule(null);
        }}
        onGenerated={() => void refetch()}
      />

      <SequenceHistoryDrawer
        rule={historyRule}
        open={historyRule !== null}
        onOpenChange={(open) => {
          if (!open) setHistoryRule(null);
        }}
      />
    </div>
  );
};
