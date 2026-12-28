import React, { useDeferredValue, useEffect, useMemo, useState } from 'react';
import {
  Code2,
  Download,
  Layers,
  Lock,
  Pencil,
  Plus,
  RefreshCw,
  SearchCheck,
  Sparkles,
  Trash2,
  Upload,
} from 'lucide-react';
import { useAppMutation, useLiveQuery } from '@core/data';
import { useLocale } from '@core/i18n/index';
import { cn } from '@core/lib/cn';
import { formatNumber } from '@core/lib/format';
import { ConfirmDialog } from '@core/ui/blocks';
import {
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
import type {
  CodeTypeSummaryItem,
  CodeValueUsageCheckResult,
  ResolvedCodeValueItem,
} from '../../../codes/types/codes.types';
import { useAdminAuth } from '../../context/admin-auth-context';
import { adminCodesApi } from '../../services/admin-codes.api';
import {
  CodeTypeDialog,
  CodeUsageDialog,
  CodeValueDialog,
  CodesImportDialog,
} from './CodeDialogs';
import { downloadCodesBase64File } from './code-helpers';

const ALL_MODULES = '__all__';

export const AdminCodesHubPage: React.FC = () => {
  const { t, locale } = useLocale();
  const { hasPermission } = useAdminAuth();
  const canManage = hasPermission('codes.manage');

  const [searchInput, setSearchInput] = useState('');
  const deferredSearch = useDeferredValue(searchInput);
  const [moduleFilter, setModuleFilter] = useState('');
  const [selectedTypeCode, setSelectedTypeCode] = useState<string | null>(null);

  const [typeDialogOpen, setTypeDialogOpen] = useState(false);
  const [editingType, setEditingType] = useState<CodeTypeSummaryItem | null>(null);

  const [valueDialogOpen, setValueDialogOpen] = useState(false);
  const [editingValue, setEditingValue] = useState<ResolvedCodeValueItem | null>(null);

  const [importOpen, setImportOpen] = useState(false);
  const [usageResult, setUsageResult] = useState<CodeValueUsageCheckResult | null>(null);
  const [deleteValueTarget, setDeleteValueTarget] = useState<ResolvedCodeValueItem | null>(null);

  const {
    data: codeTypesData,
    isFetching: fetchingTypes,
    refetch: refetchTypes,
  } = useLiveQuery(['admin', 'codes', 'types'], () => adminCodesApi.listCodeTypes());

  const allTypes = useMemo(() => codeTypesData ?? [], [codeTypesData]);

  const moduleOptions = useMemo(() => {
    const set = new Set<string>();
    for (const item of allTypes) set.add(item.module);
    return Array.from(set).sort();
  }, [allTypes]);

  const filteredTypes = useMemo(() => {
    const q = deferredSearch.trim().toLowerCase();
    return allTypes.filter((item) => {
      if (moduleFilter && item.module !== moduleFilter) return false;
      if (q) {
        return (
          item.code.toLowerCase().includes(q) ||
          item.name.toLowerCase().includes(q) ||
          item.module.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [allTypes, moduleFilter, deferredSearch]);

  useEffect(() => {
    if (filteredTypes.length === 0) return;
    const stillExists =
      selectedTypeCode !== null && filteredTypes.some((item) => item.code === selectedTypeCode);
    if (!stillExists) {
      setSelectedTypeCode(filteredTypes[0].code);
    }
  }, [filteredTypes, selectedTypeCode]);

  const activeType = useMemo(
    () => filteredTypes.find((item) => item.code === selectedTypeCode) ?? null,
    [filteredTypes, selectedTypeCode],
  );

  const {
    data: valuesData,
    isFetching: fetchingValues,
    refetch: refetchValues,
  } = useLiveQuery(
    ['admin', 'codes', 'values', activeType?.code ?? ''],
    () => adminCodesApi.listCodeValues(activeType!.code, true),
    { enabled: activeType !== null, keepPrevious: false },
  );

  const stats = useMemo(() => {
    const totalValues = allTypes.reduce((sum, item) => sum + item.totalValues, 0);
    const customizableCount = allTypes.filter((item) => item.allowCustomValues).length;
    return {
      totalTypes: allTypes.length,
      totalValues,
      modulesCount: moduleOptions.length,
      customizableCount,
    };
  }, [allTypes, moduleOptions.length]);

  const { mutate: runSync, isPending: syncing } = useAppMutation({
    mutationFn: () => adminCodesApi.syncManifests(),
    success: false,
    onSuccess: (res) => {
      toast.success(
        t('admin.codes.toast.synced', {
          types: res.totalCodeTypes,
          values: res.totalCodeValues,
        }),
      );
      void refetchTypes();
      if (activeType) void refetchValues();
    },
  });

  const { mutate: runExport, isPending: exporting } = useAppMutation({
    mutationFn: () =>
      adminCodesApi.exportCodes({
        format: 'xlsx',
        ...(moduleFilter ? { module: moduleFilter } : {}),
        ...(activeType ? { typeCode: activeType.code } : {}),
        includeInactive: true,
      }),
    success: false,
    onSuccess: (res) => {
      if (res.xlsxBase64) {
        downloadCodesBase64File(res.xlsxBase64, res.fileName, res.contentType);
      }
      toast.success(t('admin.codes.toast.exported'));
    },
  });

  const { mutate: inspectUsage } = useAppMutation({
    mutationFn: (item: ResolvedCodeValueItem) =>
      adminCodesApi.checkCodeValueUsage(item.typeCode, item.numericCode),
    success: false,
    onSuccess: (res) => setUsageResult(res),
  });

  const { mutate: deleteValue, isPending: deleting } = useAppMutation({
    mutationFn: () =>
      adminCodesApi.deleteCodeValue(
        deleteValueTarget!.typeCode,
        deleteValueTarget!.numericCode,
      ),
    success: false,
    onSuccess: () => {
      toast.success(t('admin.codes.toast.valueDeleted'));
      setDeleteValueTarget(null);
      void refetchValues();
      void refetchTypes();
    },
  });

  const valuesList = valuesData ?? [];

  return (
    <div className="mx-auto max-w-[1440px] space-y-5">
      {/* 4 Bento KPI Cards */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="rounded-2xl border border-border bg-panel p-4">
          <div className="flex items-center justify-between text-xs text-muted">
            <span>{t('admin.codes.kpi.totalTypes')}</span>
            <Code2 className="size-4 text-primary" />
          </div>
          <div className="mt-1.5 text-2xl font-bold text-fg tabular-nums">
            {formatNumber(stats.totalTypes, locale)}
          </div>
        </div>

        <div className="rounded-2xl border border-border bg-panel p-4">
          <div className="flex items-center justify-between text-xs text-muted">
            <span>{t('admin.codes.kpi.totalValues')}</span>
            <Layers className="size-4 text-muted" />
          </div>
          <div className="mt-1.5 text-2xl font-bold text-fg tabular-nums">
            {formatNumber(stats.totalValues, locale)}
          </div>
        </div>

        <div className="rounded-2xl border border-border bg-panel p-4">
          <div className="flex items-center justify-between text-xs text-muted">
            <span>{t('admin.codes.kpi.modulesCount')}</span>
            <Sparkles className="size-4 text-muted" />
          </div>
          <div className="mt-1.5 text-2xl font-bold text-fg tabular-nums">
            {formatNumber(stats.modulesCount, locale)}
          </div>
        </div>

        <div className="rounded-2xl border border-border bg-panel p-4">
          <div className="flex items-center justify-between text-xs text-muted">
            <span>{t('admin.codes.kpi.customizable')}</span>
            <Pencil className="size-4 text-ok-fg" />
          </div>
          <div className="mt-1.5 text-2xl font-bold text-ok-fg tabular-nums">
            {formatNumber(stats.customizableCount, locale)}
          </div>
        </div>
      </div>

      {/* Filter & Actions Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-border bg-panel px-4 py-3">
        <div className="flex flex-wrap items-center gap-2">
          <Input
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            placeholder={t('admin.codes.filters.searchPlaceholder')}
            className="h-8 w-52 text-xs sm:w-64"
          />

          <Select
            value={moduleFilter || ALL_MODULES}
            onValueChange={(v) => setModuleFilter(v === ALL_MODULES ? '' : v)}
          >
            <SelectTrigger
              size="sm"
              className="w-44 text-xs [&>span]:truncate"
              aria-label={t('admin.codes.filters.allModules')}
            >
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={ALL_MODULES}>{t('admin.codes.filters.allModules')}</SelectItem>
              {moduleOptions.map((mod) => (
                <SelectItem key={mod} value={mod}>
                  {mod}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Hint content={t('admin.codes.actions.refresh')}>
            <Button
              type="button"
              variant="outline"
              size="icon-sm"
              onClick={() => {
                void refetchTypes();
                if (activeType) void refetchValues();
              }}
              aria-label={t('admin.codes.actions.refresh')}
            >
              <RefreshCw className={cn((fetchingTypes || fetchingValues) && 'animate-spin')} />
            </Button>
          </Hint>

          <Hint content={t('admin.codes.actions.exportXlsx')}>
            <Button
              type="button"
              variant="outline"
              size="icon-sm"
              disabled={exporting}
              onClick={() => runExport(undefined)}
              aria-label={t('admin.codes.actions.exportXlsx')}
            >
              <Download />
            </Button>
          </Hint>

          {canManage && (
            <>
              <Hint content={t('admin.codes.actions.import')}>
                <Button
                  type="button"
                  variant="outline"
                  size="icon-sm"
                  onClick={() => setImportOpen(true)}
                  aria-label={t('admin.codes.actions.import')}
                >
                  <Upload />
                </Button>
              </Hint>

              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={syncing}
                onClick={() => runSync(undefined)}
              >
                <Sparkles />
                <span>{t('admin.codes.actions.sync')}</span>
              </Button>

              <Button
                type="button"
                variant="default"
                size="sm"
                onClick={() => {
                  setEditingType(null);
                  setTypeDialogOpen(true);
                }}
              >
                <Plus />
                <span>{t('admin.codes.actions.newType')}</span>
              </Button>
            </>
          )}
        </div>
      </div>

      {/* Master-Detail 2-Column Layout */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        {/* Left Code Types List */}
        <div className="overflow-hidden rounded-2xl border border-border bg-panel lg:col-span-4">
          <div className="border-b border-border px-4 py-3 text-xs font-semibold text-fg">
            {t('admin.codes.list.title')}
          </div>
          <div className="max-h-[620px] space-y-1 overflow-y-auto p-2.5">
            {filteredTypes.length === 0 ? (
              <div className="py-12 text-center text-xs text-muted">
                {t('admin.codes.list.emptyTypes')}
              </div>
            ) : (
              filteredTypes.map((item) => {
                const selected = activeType?.code === item.code;
                return (
                  <button
                    key={item.code}
                    type="button"
                    onClick={() => setSelectedTypeCode(item.code)}
                    className={cn(
                      'flex w-full items-center justify-between gap-2 rounded-xl px-3 py-2.5 text-left text-xs transition-colors',
                      selected
                        ? 'bg-accent-soft text-accent-soft-fg'
                        : 'text-fg hover:bg-panel-2',
                    )}
                  >
                    <div className="min-w-0">
                      <div className="truncate font-semibold">{item.name}</div>
                      <div className="truncate font-mono text-2xs text-muted">
                        {`${item.module} · ${item.code}`}
                      </div>
                    </div>
                    <span className="shrink-0 rounded-md bg-bg px-2 py-0.5 text-2xs font-medium text-fg-2 tabular-nums">
                      {formatNumber(item.totalValues, locale)}
                    </span>
                  </button>
                );
              })
            )}
          </div>
        </div>

        {/* Right Code Values Panel */}
        <div className="overflow-hidden rounded-2xl border border-border bg-panel lg:col-span-8">
          {!activeType ? (
            <div className="flex min-h-[380px] items-center justify-center p-8 text-xs text-muted">
              {t('admin.codes.values.selectPrompt')}
            </div>
          ) : (
            <>
              <div className="flex flex-wrap items-start justify-between gap-3 border-b border-border px-5 py-4">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="truncate text-base font-semibold text-fg">{activeType.name}</h2>
                    {activeType.isSystem && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-panel-2 px-2 py-0.5 text-2xs text-muted">
                        <Lock className="size-3" />
                        <span>{t('admin.codes.list.systemBadge')}</span>
                      </span>
                    )}
                    {activeType.allowCustomValues && (
                      <span className="rounded-full bg-pastel-mint-bg px-2.5 py-0.5 text-2xs font-medium text-pastel-mint-fg">
                        {t('admin.codes.list.customBadge')}
                      </span>
                    )}
                  </div>
                  <div className="mt-1 font-mono text-2xs text-muted">
                    {`${activeType.module} · ${activeType.code}`}
                  </div>
                </div>

                {canManage && (
                  <div className="flex flex-wrap items-center gap-2">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => {
                        setEditingType(activeType);
                        setTypeDialogOpen(true);
                      }}
                    >
                      <Pencil />
                      <span>{t('admin.codes.actions.editType')}</span>
                    </Button>
                    {activeType.allowCustomValues && (
                      <Button
                        type="button"
                        variant="default"
                        size="sm"
                        onClick={() => {
                          setEditingValue(null);
                          setValueDialogOpen(true);
                        }}
                      >
                        <Plus />
                        <span>{t('admin.codes.actions.newValue')}</span>
                      </Button>
                    )}
                  </div>
                )}
              </div>

              {!activeType.allowCustomValues && (
                <div className="border-b border-border bg-bg px-5 py-2 text-2xs text-muted">
                  {t('admin.codes.values.readOnlyHint')}
                </div>
              )}

              <div className="overflow-x-auto">
                <Table className="w-full border-collapse text-left text-xs">
                  <TableHeader>
                    <TableRow className="border-b border-border bg-bg text-muted">
                      <TableHead className="px-3 py-2.5">{t('admin.codes.values.colNumeric')}</TableHead>
                      <TableHead className="px-3 py-2.5">{t('admin.codes.values.colCode')}</TableHead>
                      <TableHead className="px-3 py-2.5">{t('admin.codes.values.colLabels')}</TableHead>
                      <TableHead className="px-3 py-2.5 text-center">{t('admin.codes.values.colOrder')}</TableHead>
                      <TableHead className="px-3 py-2.5">{t('admin.codes.values.colStatus')}</TableHead>
                      <TableHead className="px-3 py-2.5 text-right" />
                    </TableRow>
                  </TableHeader>
                  <TableBody className="divide-y divide-border">
                    {valuesList.length === 0 ? (
                      <TableRow>
                        <TableCell colSpan={6} className="py-10 text-center text-xs text-muted">
                          {t('admin.codes.values.empty')}
                        </TableCell>
                      </TableRow>
                    ) : (
                      valuesList.map((val) => (
                        <TableRow key={`${val.typeCode}-${val.numericCode}`} className="hover:bg-panel-2">
                          <TableCell className="px-3 py-2.5 font-mono font-semibold text-fg tabular-nums">
                            {val.numericCode}
                          </TableCell>
                          <TableCell className="px-3 py-2.5">
                            <div className="font-mono font-medium text-fg">{val.code}</div>
                            {val.behaviorCode && (
                              <div className="font-mono text-2xs text-muted">
                                {val.behaviorCode}
                              </div>
                            )}
                          </TableCell>
                          <TableCell className="px-3 py-2.5">
                            <div className="flex items-center gap-1.5">
                              <span className="font-medium text-fg">{val.label || val.name}</span>
                              {val.isDefault && (
                                <span className="rounded bg-pastel-sky-bg px-1.5 py-0.5 text-2xs font-medium text-pastel-sky-fg">
                                  {t('admin.codes.values.defaultBadge')}
                                </span>
                              )}
                            </div>
                            <div className="truncate text-2xs text-muted">
                              {`${val.labels?.vi ?? val.name} · ${val.labels?.en ?? val.name}`}
                            </div>
                          </TableCell>
                          <TableCell className="px-3 py-2.5 text-center font-mono tabular-nums text-fg-2">
                            {val.sortOrder}
                          </TableCell>
                          <TableCell className="px-3 py-2.5">
                            <span
                              className={cn(
                                'inline-flex items-center rounded-full px-2 py-0.5 text-2xs font-medium',
                                val.status === 1
                                  ? 'bg-pastel-mint-bg text-pastel-mint-fg'
                                  : 'bg-panel-2 text-muted',
                              )}
                            >
                              {val.status === 1
                                ? t('admin.codes.values.active')
                                : t('admin.codes.values.inactive')}
                            </span>
                          </TableCell>
                          <TableCell className="px-3 py-2.5 text-right whitespace-nowrap">
                            <div className="inline-flex items-center gap-1">
                              <Hint content={t('admin.codes.actions.checkUsage')}>
                                <Button
                                  type="button"
                                  variant="ghost"
                                  size="icon-xs"
                                  onClick={() => inspectUsage(val)}
                                  aria-label={t('admin.codes.actions.checkUsage')}
                                >
                                  <SearchCheck />
                                </Button>
                              </Hint>
                              {canManage && activeType.allowCustomValues && (
                                <>
                                  <Hint content={t('admin.codes.actions.editValue')}>
                                    <Button
                                      type="button"
                                      variant="ghost"
                                      size="icon-xs"
                                      onClick={() => {
                                        setEditingValue(val);
                                        setValueDialogOpen(true);
                                      }}
                                      aria-label={t('admin.codes.actions.editValue')}
                                    >
                                      <Pencil />
                                    </Button>
                                  </Hint>
                                  {!val.isSystem && (
                                    <Hint content={t('admin.codes.actions.delete')}>
                                      <Button
                                        type="button"
                                        variant="ghost"
                                        size="icon-xs"
                                        onClick={() => setDeleteValueTarget(val)}
                                        aria-label={t('admin.codes.actions.delete')}
                                      >
                                        <Trash2 className="text-crit-fg" />
                                      </Button>
                                    </Hint>
                                  )}
                                </>
                              )}
                            </div>
                          </TableCell>
                        </TableRow>
                      ))
                    )}
                  </TableBody>
                </Table>
              </div>
            </>
          )}
        </div>
      </div>

      <CodeTypeDialog
        open={typeDialogOpen}
        onOpenChange={setTypeDialogOpen}
        editing={editingType}
        onSaved={(saved) => {
          setSelectedTypeCode(saved.code);
          void refetchTypes();
        }}
      />

      {activeType && (
        <CodeValueDialog
          open={valueDialogOpen}
          onOpenChange={setValueDialogOpen}
          typeCode={activeType.code}
          editing={editingValue}
          onSaved={() => {
            void refetchValues();
            void refetchTypes();
          }}
        />
      )}

      <CodesImportDialog
        open={importOpen}
        onOpenChange={setImportOpen}
        typeCode={activeType?.code ?? null}
        onImported={() => {
          void refetchTypes();
          if (activeType) void refetchValues();
        }}
      />

      <CodeUsageDialog
        open={usageResult !== null}
        onOpenChange={(open) => {
          if (!open) setUsageResult(null);
        }}
        usage={usageResult}
      />

      <ConfirmDialog
        open={deleteValueTarget !== null}
        onOpenChange={(open) => {
          if (!open) setDeleteValueTarget(null);
        }}
        title={t('admin.codes.modals.deleteTitle', { code: deleteValueTarget?.code ?? '' })}
        description={t('admin.codes.modals.deleteDesc', {
          numeric: deleteValueTarget?.numericCode ?? 0,
          type: deleteValueTarget?.typeCode ?? '',
        })}
        confirmLabel={t('admin.codes.actions.delete')}
        tone="danger"
        loading={deleting}
        onConfirm={() => deleteValue(undefined)}
      />
    </div>
  );
};
