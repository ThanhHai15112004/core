import React, { useDeferredValue, useMemo, useState } from 'react';
import {
  Database,
  History,
  Layers,
  ListChecks,
  Lock,
  Pencil,
  Plus,
  RefreshCw,
  SlidersHorizontal,
} from 'lucide-react';
import { useAppMutation, useLiveQuery } from '@core/data';
import { useLocale } from '@core/i18n/index';
import { cn } from '@core/lib/cn';
import { formatNumber } from '@core/lib/format';
import { CopyButton } from '@core/ui/blocks';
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
  Switch,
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
  adminNavigationFieldsApi,
  type CustomFieldDefinitionItem,
} from '../../services/admin-navigation-fields.api';
import {
  CustomFieldDefinitionSheet,
  CustomFieldHistoryDrawer,
  CustomFieldOptionsDialog,
} from './CustomFieldDialogs';
import { ALL_FILTER, CUSTOM_FIELD_DATA_TYPES } from './nav-fields-helpers';

export const CustomFieldsTab: React.FC = () => {
  const { t, locale } = useLocale();
  const { isSuperAdmin, hasPermission } = useAdminAuth();
  const canManage = isSuperAdmin || hasPermission('custom-fields.manage');

  const [selectedEntity, setSelectedEntity] = useState<string>(ALL_FILTER);
  const [search, setSearch] = useState('');
  const deferredSearch = useDeferredValue(search);
  const [dataTypeFilter, setDataTypeFilter] = useState<string>(ALL_FILTER);

  const [sheetMode, setSheetMode] = useState<'create' | 'edit' | null>(null);
  const [selectedField, setSelectedField] = useState<CustomFieldDefinitionItem | null>(null);
  const [optionsField, setOptionsField] = useState<CustomFieldDefinitionItem | null>(null);
  const [historyField, setHistoryField] = useState<CustomFieldDefinitionItem | null>(null);
  const [togglingId, setTogglingId] = useState<number | null>(null);

  const { data: entitiesData, refetch: refetchEntities } = useLiveQuery(
    ['admin', 'custom-fields', 'entities'],
    () => adminNavigationFieldsApi.listExtensibleEntities(),
  );

  const {
    data: definitionsData,
    isFetching,
    refetch: refetchDefinitions,
  } = useLiveQuery(['admin', 'custom-fields', 'definitions'], () =>
    adminNavigationFieldsApi.listDefinitions({ includeInactive: true, limit: 200 }),
  );

  const entities = useMemo(() => entitiesData ?? [], [entitiesData]);
  const definitions = useMemo(() => definitionsData ?? [], [definitionsData]);

  const kpi = useMemo(() => {
    let indexed = 0;
    let sensitive = 0;
    for (const def of definitions) {
      if (def.isIndexed) indexed += 1;
      if (def.isSensitive) sensitive += 1;
    }
    return {
      entities: entities.length,
      total: definitions.length,
      indexed,
      sensitive,
    };
  }, [entities, definitions]);

  const filteredDefinitions = useMemo(() => {
    const q = deferredSearch.trim().toLowerCase();
    return definitions.filter((def) => {
      if (selectedEntity !== ALL_FILTER && def.entityCode !== selectedEntity) return false;
      if (dataTypeFilter !== ALL_FILTER && def.dataType !== dataTypeFilter) return false;
      if (!q) return true;
      return (
        def.fieldKey.toLowerCase().includes(q) ||
        def.name.toLowerCase().includes(q) ||
        def.entityCode.toLowerCase().includes(q) ||
        (def.description ?? '').toLowerCase().includes(q)
      );
    });
  }, [definitions, selectedEntity, dataTypeFilter, deferredSearch]);

  const { mutate: toggleField } = useAppMutation({
    mutationFn: async ({ field, nextStatus }: { field: CustomFieldDefinitionItem; nextStatus: number }) => {
      setTogglingId(field.id);
      try {
        return await adminNavigationFieldsApi.updateDefinition(field.id, { status: nextStatus });
      } finally {
        setTogglingId(null);
      }
    },
    success: false,
    onSuccess: (updated) => {
      toast.success(t('admin.navigationFields.toast.fieldUpdated', { key: updated.fieldKey }));
      void refetchDefinitions();
      void refetchEntities();
    },
  });

  const kpiCards = [
    {
      label: t('admin.navigationFields.kpi.extensibleEntities'),
      value: kpi.entities,
      icon: Layers,
      toneClass: 'text-primary',
    },
    {
      label: t('admin.navigationFields.kpi.totalFields'),
      value: kpi.total,
      icon: SlidersHorizontal,
      toneClass: 'text-info',
    },
    {
      label: t('admin.navigationFields.kpi.indexedFields'),
      value: kpi.indexed,
      icon: Database,
      toneClass: 'text-ok',
    },
    {
      label: t('admin.navigationFields.kpi.sensitiveFields'),
      value: kpi.sensitive,
      icon: Lock,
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

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[280px_minmax(0,1fr)]">
        <div className="overflow-hidden rounded-2xl border border-border bg-panel">
          <div className="border-b border-border px-4 py-3 text-xs font-semibold text-fg">
            {t('admin.navigationFields.fields.entitiesTitle')}
          </div>
          <div className="max-h-[540px] space-y-1 overflow-y-auto p-2 text-xs">
            <button
              type="button"
              onClick={() => setSelectedEntity(ALL_FILTER)}
              className={cn(
                'flex w-full items-center justify-between rounded-xl px-3 py-2 text-left transition-colors',
                selectedEntity === ALL_FILTER
                  ? 'bg-primary text-primary-fg font-medium'
                  : 'text-fg-2 hover:bg-panel-2',
              )}
            >
              <span>{t('admin.navigationFields.fields.allEntities')}</span>
              <span className="font-mono text-2xs opacity-80">
                {formatNumber(definitions.length, locale)}
              </span>
            </button>

            {entities.map((ent) => {
              const active = selectedEntity === ent.code;
              return (
                <button
                  key={ent.code}
                  type="button"
                  onClick={() => setSelectedEntity(ent.code)}
                  className={cn(
                    'w-full rounded-xl px-3 py-2 text-left transition-colors',
                    active ? 'bg-primary text-primary-fg' : 'hover:bg-panel-2',
                  )}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className={cn('truncate font-medium', active ? 'text-primary-fg' : 'text-fg')}>
                      {ent.name}
                    </span>
                    <span
                      className={cn(
                        'shrink-0 font-mono text-2xs',
                        active ? 'text-primary-fg/90' : 'text-muted',
                      )}
                    >
                      {formatNumber(ent.totalFieldsCount, locale)}
                    </span>
                  </div>
                  <div
                    className={cn(
                      'mt-0.5 truncate font-mono text-2xs',
                      active ? 'text-primary-fg/80' : 'text-muted',
                    )}
                  >
                    {`${ent.module} · ${ent.code}`}
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-border bg-panel p-3">
            <div className="flex flex-wrap items-center gap-2">
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={t('admin.navigationFields.filters.searchFields')}
                className="h-8 w-52 text-xs"
              />
              <Select value={dataTypeFilter} onValueChange={setDataTypeFilter}>
                <SelectTrigger className="h-8 w-44 text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={ALL_FILTER}>
                    {t('admin.navigationFields.filters.allDataTypes')}
                  </SelectItem>
                  {CUSTOM_FIELD_DATA_TYPES.map((dt) => (
                    <SelectItem key={dt} value={dt}>
                      {t(`admin.navigationFields.fields.dataTypes.${dt}`)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <Hint content={t('admin.navigationFields.actions.refresh')}>
                <Button
                  type="button"
                  variant="outline"
                  size="icon-sm"
                  onClick={() => {
                    void refetchEntities();
                    void refetchDefinitions();
                  }}
                  aria-label={t('admin.navigationFields.actions.refresh')}
                >
                  <RefreshCw className={cn(isFetching && 'animate-spin')} />
                </Button>
              </Hint>

              {canManage && entities.length > 0 && (
                <Button
                  type="button"
                  variant="default"
                  size="sm"
                  onClick={() => {
                    setSelectedField(null);
                    setSheetMode('create');
                  }}
                >
                  <Plus />
                  <span>{t('admin.navigationFields.actions.createField')}</span>
                </Button>
              )}
            </div>
          </div>

          <div className="overflow-hidden rounded-2xl border border-border bg-panel">
            <div className="overflow-x-auto">
              <Table className="w-full table-fixed border-collapse text-left text-xs">
                <TableHeader>
                  <TableRow className="border-b border-border bg-bg text-muted">
                    <TableHead className="w-52 px-4 py-2.5">
                      {t('admin.navigationFields.fields.colField')}
                    </TableHead>
                    <TableHead className="w-28 px-3 py-2.5">
                      {t('admin.navigationFields.fields.colType')}
                    </TableHead>
                    <TableHead className="px-3 py-2.5">
                      {t('admin.navigationFields.fields.colFlags')}
                    </TableHead>
                    <TableHead className="w-24 px-3 py-2.5">
                      {t('admin.navigationFields.fields.colStatus')}
                    </TableHead>
                    <TableHead className="w-28 px-3 py-2.5 text-right">
                      {t('admin.navigationFields.fields.colActions')}
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody className="divide-y divide-border">
                  {filteredDefinitions.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={5} className="py-12 text-center text-xs text-muted">
                        {t('admin.navigationFields.fields.empty')}
                      </TableCell>
                    </TableRow>
                  ) : (
                    filteredDefinitions.map((field) => (
                      <TableRow key={field.id} className="hover:bg-panel-2">
                        <TableCell className="px-4 py-3">
                          <div className="space-y-0.5">
                            <div className="flex items-center gap-1.5">
                              <span className="truncate font-medium text-fg">{field.name}</span>
                              {field.isSystem && (
                                <Badge size="xs" variant="outline">
                                  {t('admin.navigationFields.fields.badges.system')}
                                </Badge>
                              )}
                            </div>
                            <div className="flex items-center gap-1 font-mono text-2xs text-muted">
                              <span className="truncate">{`${field.entityCode}.${field.fieldKey}`}</span>
                              <CopyButton value={field.fieldKey} />
                            </div>
                          </div>
                        </TableCell>
                        <TableCell className="px-3 py-3">
                          <Badge size="xs" tone="info">
                            {field.dataType}
                          </Badge>
                        </TableCell>
                        <TableCell className="px-3 py-3">
                          <div className="flex flex-wrap items-center gap-1">
                            {field.isRequired && (
                              <Badge size="xs" tone="crit">
                                {t('admin.navigationFields.fields.badges.required')}
                              </Badge>
                            )}
                            {field.isIndexed && (
                              <Badge size="xs" tone="ok">
                                {t('admin.navigationFields.fields.badges.indexed')}
                              </Badge>
                            )}
                            {field.isSensitive && (
                              <Badge size="xs" tone="warn">
                                {t('admin.navigationFields.fields.badges.sensitive')}
                              </Badge>
                            )}
                            {field.dataType === 'SELECT' && field.options.length > 0 && (
                              <Badge size="xs">
                                {t('admin.navigationFields.fields.badges.optionsCount', {
                                  count: formatNumber(field.options.length, locale),
                                })}
                              </Badge>
                            )}
                            {field.showInList && (
                              <Badge size="xs">
                                {t('admin.navigationFields.fields.badges.list')}
                              </Badge>
                            )}
                          </div>
                        </TableCell>
                        <TableCell className="px-3 py-3">
                          <Switch
                            checked={field.status === 1}
                            disabled={!canManage || togglingId === field.id}
                            aria-label={t('admin.navigationFields.fields.toggleAria', {
                              key: field.fieldKey,
                            })}
                            onCheckedChange={(checked) =>
                              toggleField({ field, nextStatus: checked ? 1 : 2 })
                            }
                          />
                        </TableCell>
                        <TableCell className="px-3 py-3 text-right">
                          <div className="inline-flex items-center gap-1">
                            {canManage && field.dataType === 'SELECT' && (
                              <Hint content={t('admin.navigationFields.actions.manageOptions')}>
                                <Button
                                  type="button"
                                  variant="ghost"
                                  size="icon-xs"
                                  aria-label={t('admin.navigationFields.actions.manageOptions')}
                                  onClick={() => setOptionsField(field)}
                                >
                                  <ListChecks />
                                </Button>
                              </Hint>
                            )}
                            {canManage && (
                              <Hint content={t('admin.navigationFields.actions.edit')}>
                                <Button
                                  type="button"
                                  variant="ghost"
                                  size="icon-xs"
                                  aria-label={t('admin.navigationFields.actions.edit')}
                                  onClick={() => {
                                    setSelectedField(field);
                                    setSheetMode('edit');
                                  }}
                                >
                                  <Pencil />
                                </Button>
                              </Hint>
                            )}
                            <Hint content={t('admin.navigationFields.actions.history')}>
                              <Button
                                type="button"
                                variant="ghost"
                                size="icon-xs"
                                aria-label={t('admin.navigationFields.actions.history')}
                                onClick={() => setHistoryField(field)}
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
        </div>
      </div>

      <CustomFieldDefinitionSheet
        field={selectedField}
        mode={sheetMode}
        entities={entities}
        defaultEntityCode={selectedEntity === ALL_FILTER ? (entities[0]?.code ?? '') : selectedEntity}
        onClose={() => {
          setSheetMode(null);
          setSelectedField(null);
        }}
        onSaved={() => {
          void refetchDefinitions();
          void refetchEntities();
        }}
      />

      <CustomFieldOptionsDialog
        field={optionsField}
        open={optionsField !== null}
        onOpenChange={(open) => {
          if (!open) setOptionsField(null);
        }}
        onSaved={() => void refetchDefinitions()}
      />

      <CustomFieldHistoryDrawer
        field={historyField}
        open={historyField !== null}
        onOpenChange={(open) => {
          if (!open) setHistoryField(null);
        }}
      />
    </div>
  );
};
