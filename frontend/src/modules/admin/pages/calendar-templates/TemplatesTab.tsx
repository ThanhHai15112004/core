import React, { useDeferredValue, useMemo, useState } from 'react';
import {
  CheckCircle2,
  Eye,
  FileCode2,
  FileText,
  Layers,
  Link2,
  Mail,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  Trash2,
} from 'lucide-react';
import { toast } from 'sonner';
import { useAppMutation, useLiveQuery } from '@core/data';
import { useLocale } from '@core/i18n/index';
import { cn } from '@core/lib/cn';
import { formatDateTime, formatNumber } from '@core/lib/format';
import { ConfirmDialog, CopyButton } from '@core/ui/blocks';
import {
  Badge,
  Button,
  Input,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@core/ui/primitives';
import { useAdminAuth } from '../../context/admin-auth-context';
import {
  adminCalendarTemplatesApi,
  type TemplateItem,
} from '../../services/admin-calendar-templates.api';
import { CalTplEmptyCard } from './CalTplEmptyCard';
import {
  CreateTemplateDialog,
  TemplatePreviewDialog,
  TemplateVersionDialog,
} from './TemplateDialogs';
import {
  ALL_FILTER,
  TEMPLATE_CHANNEL_OPTIONS,
  TEMPLATE_TYPE_OPTIONS,
  templateStatusTone,
} from './cal-tpl-helpers';

type DetailSubTab = 'content' | 'versions' | 'usages';

export const TemplatesTab: React.FC = () => {
  const { t, locale } = useLocale();
  const { isSuperAdmin, hasPermission } = useAdminAuth();
  const canManage = isSuperAdmin || hasPermission('notifications.manage') || hasPermission('templates.manage');

  const [search, setSearch] = useState('');
  const deferredSearch = useDeferredValue(search);
  const [typeFilter, setTypeFilter] = useState<string>(ALL_FILTER);
  const [channelFilter, setChannelFilter] = useState<string>(ALL_FILTER);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [detailTab, setDetailTab] = useState<DetailSubTab>('content');

  const [createOpen, setCreateOpen] = useState(false);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [versionOpen, setVersionOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<TemplateItem | null>(null);

  const [usageModule, setUsageModule] = useState('');
  const [usageFeature, setUsageFeature] = useState('');
  const [usageDescription, setUsageDescription] = useState('');

  const {
    data: templatesData,
    isFetching,
    refetch,
  } = useLiveQuery(['admin', 'templates', 'list'], () =>
    adminCalendarTemplatesApi.listTemplates({ limit: 100 }),
  );

  const templates = useMemo(() => templatesData ?? [], [templatesData]);

  const kpi = useMemo(() => {
    let active = 0;
    let comms = 0;
    let docs = 0;
    for (const tpl of templates) {
      if (tpl.isActive) active += 1;
      if (tpl.templateType === 'DOCUMENT') {
        docs += 1;
      } else {
        comms += 1;
      }
    }
    return { total: templates.length, active, comms, docs };
  }, [templates]);

  const filtered = useMemo(() => {
    const q = deferredSearch.trim().toLowerCase();
    return templates.filter((tpl) => {
      if (typeFilter !== ALL_FILTER && tpl.templateType !== typeFilter) return false;
      if (channelFilter !== ALL_FILTER && tpl.channelName !== channelFilter) return false;
      if (!q) return true;
      return (
        tpl.code.toLowerCase().includes(q) ||
        tpl.name.toLowerCase().includes(q) ||
        tpl.locale.toLowerCase().includes(q)
      );
    });
  }, [templates, deferredSearch, typeFilter, channelFilter]);

  const activeTemplate = useMemo(
    () => filtered.find((tpl) => tpl.id === selectedId) ?? filtered[0] ?? null,
    [filtered, selectedId],
  );

  const { data: versionsData, refetch: refetchVersions } = useLiveQuery(
    ['admin', 'templates', 'versions', activeTemplate?.id],
    () => adminCalendarTemplatesApi.listVersions(activeTemplate?.id ?? 0),
    { enabled: activeTemplate !== null },
  );

  const { data: usagesData, refetch: refetchUsages } = useLiveQuery(
    ['admin', 'templates', 'usages', activeTemplate?.id],
    () => adminCalendarTemplatesApi.listUsages(activeTemplate?.id ?? 0),
    { enabled: activeTemplate !== null },
  );

  const versions = useMemo(() => versionsData ?? [], [versionsData]);
  const usages = useMemo(() => usagesData ?? [], [usagesData]);

  const { mutate: runPublish, isPending: isPublishing } = useAppMutation({
    mutationFn: (version: number) =>
      adminCalendarTemplatesApi.publishVersion(activeTemplate?.id ?? 0, { version }),
    success: false,
    onSuccess: (_res, version) => {
      toast.success(t('admin.calendarTemplates.templates.toast.published', { version }));
      void refetch();
      void refetchVersions();
    },
  });

  const { mutate: runRollback, isPending: isRollingBack } = useAppMutation({
    mutationFn: (targetVersion: number) =>
      adminCalendarTemplatesApi.rollbackVersion(activeTemplate?.id ?? 0, { targetVersion }),
    success: false,
    onSuccess: (_res, targetVersion) => {
      toast.success(
        t('admin.calendarTemplates.templates.toast.rolledBack', { version: targetVersion }),
      );
      void refetch();
      void refetchVersions();
    },
  });

  const { mutate: runDelete, isPending: isDeleting } = useAppMutation({
    mutationFn: (id: number) => adminCalendarTemplatesApi.deleteTemplate(id),
    success: false,
    onSuccess: () => {
      toast.success(t('admin.calendarTemplates.templates.toast.deleted'));
      setDeleteTarget(null);
      setSelectedId(null);
      void refetch();
    },
  });

  const { mutate: runAddUsage, isPending: isAddingUsage } = useAppMutation({
    mutationFn: () =>
      adminCalendarTemplatesApi.registerUsage(activeTemplate?.id ?? 0, {
        moduleName: usageModule.trim(),
        featureCode: usageFeature.trim(),
        description: usageDescription.trim() || null,
      }),
    success: false,
    onSuccess: () => {
      toast.success(t('admin.calendarTemplates.templates.toast.usageAdded'));
      setUsageModule('');
      setUsageFeature('');
      setUsageDescription('');
      void refetchUsages();
      void refetch();
    },
  });

  const { mutate: runRemoveUsage, isPending: isRemovingUsage } = useAppMutation({
    mutationFn: (usageId: number) => adminCalendarTemplatesApi.unregisterUsage(usageId),
    success: false,
    onSuccess: () => {
      toast.success(t('admin.calendarTemplates.templates.toast.usageRemoved'));
      void refetchUsages();
      void refetch();
    },
  });

  const kpiCards = [
    {
      label: t('admin.calendarTemplates.kpi.totalTemplates'),
      value: kpi.total,
      icon: FileText,
      toneClass: 'text-primary',
    },
    {
      label: t('admin.calendarTemplates.kpi.activeTemplates'),
      value: kpi.active,
      icon: CheckCircle2,
      toneClass: 'text-ok',
    },
    {
      label: t('admin.calendarTemplates.kpi.communicationTemplates'),
      value: kpi.comms,
      icon: Mail,
      toneClass: 'text-info',
    },
    {
      label: t('admin.calendarTemplates.kpi.documentTemplates'),
      value: kpi.docs,
      icon: FileCode2,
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
              className="rounded-xl border border-border bg-surface p-3.5 shadow-xs"
            >
              <div className="flex items-center justify-between text-xs text-muted">
                <span>{card.label}</span>
                <Icon className={`size-4 ${card.toneClass}`} />
              </div>
              <div className="mt-1.5 font-mono text-2xl font-semibold text-fg">
                {formatNumber(card.value, locale)}
              </div>
            </div>
          );
        })}
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[320px_minmax(0,1fr)]">
        <div className="flex flex-col rounded-xl border border-border bg-surface">
          <div className="space-y-2 border-b border-border p-3">
            <div className="flex items-center gap-1.5">
              <div className="relative flex-1">
                <Search className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-muted" />
                <Input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder={t('admin.calendarTemplates.templates.searchPlaceholder')}
                  className="pl-8"
                />
              </div>

              <Button
                type="button"
                variant="outline"
                size="sm"
                title={t('admin.calendarTemplates.templates.refresh')}
                aria-label={t('admin.calendarTemplates.templates.refresh')}
                disabled={isFetching}
                onClick={() => void refetch()}
              >
                <RefreshCw className={`size-3.5 ${isFetching ? 'animate-spin' : ''}`} />
              </Button>

              {canManage && (
                <Button
                  type="button"
                  size="sm"
                  title={t('admin.calendarTemplates.templates.create')}
                  aria-label={t('admin.calendarTemplates.templates.create')}
                  onClick={() => setCreateOpen(true)}
                >
                  <Plus className="size-3.5" />
                </Button>
              )}
            </div>

            <div className="grid grid-cols-2 gap-1.5">
              <Select value={typeFilter} onValueChange={setTypeFilter}>
                <SelectTrigger className="w-full text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={ALL_FILTER}>
                    {t('admin.calendarTemplates.templates.allTypes')}
                  </SelectItem>
                  {TEMPLATE_TYPE_OPTIONS.map((opt) => (
                    <SelectItem key={opt} value={opt}>
                      {t(`admin.calendarTemplates.templates.types.${opt}`)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>

              <Select value={channelFilter} onValueChange={setChannelFilter}>
                <SelectTrigger className="w-full text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={ALL_FILTER}>
                    {t('admin.calendarTemplates.templates.allChannels')}
                  </SelectItem>
                  {TEMPLATE_CHANNEL_OPTIONS.map((opt) => (
                    <SelectItem key={opt} value={opt}>
                      {t(`admin.calendarTemplates.templates.channels.${opt}`)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="max-h-[560px] divide-y divide-border overflow-y-auto">
            {filtered.length === 0 ? (
              <div className="p-6 text-center text-xs text-muted">
                {t('admin.calendarTemplates.templates.noResults')}
              </div>
            ) : (
              filtered.map((tpl) => {
                const selected = activeTemplate?.id === tpl.id;
                return (
                  <button
                    key={tpl.id}
                    type="button"
                    onClick={() => {
                      setSelectedId(tpl.id);
                      setDetailTab('content');
                    }}
                    className={cn(
                      'w-full px-3.5 py-3 text-left transition-colors hover:bg-surface-subtle/50',
                      selected && 'bg-primary/5 ring-1 ring-inset ring-primary/30',
                    )}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <span className="truncate text-xs font-semibold text-fg">{tpl.name}</span>
                      <Badge variant="soft" tone={templateStatusTone(tpl.status)}>
                        {t('admin.calendarTemplates.templates.versionPrefix', {
                          version: tpl.version,
                        })}
                      </Badge>
                    </div>
                    <div className="mt-1 truncate font-mono text-[11px] text-muted">{tpl.code}</div>
                    <div className="mt-1.5 flex items-center gap-1.5 text-[11px] text-muted">
                      <Badge variant="outline" tone="unknown">
                        {t(`admin.calendarTemplates.templates.channels.${tpl.channelName}`)}
                      </Badge>
                      <span>{tpl.locale.toUpperCase()}</span>
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </div>

        <div className="rounded-xl border border-border bg-surface p-5">
          {!activeTemplate ? (
            <CalTplEmptyCard
              icon={<FileText className="size-6 text-muted" />}
              title={t('admin.calendarTemplates.templates.emptyTitle')}
              description={t('admin.calendarTemplates.templates.emptyDescription')}
            />
          ) : (
            <div className="space-y-4">
              <div className="flex flex-wrap items-start justify-between gap-3 border-b border-border pb-4">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="text-base font-semibold text-fg">{activeTemplate.name}</h2>
                    <Badge variant="soft" tone={templateStatusTone(activeTemplate.status)}>
                      {t(`admin.calendarTemplates.templates.statuses.${activeTemplate.status}`)}
                    </Badge>
                    {activeTemplate.isSystem && (
                      <Badge variant="outline" tone="info">
                        {t('admin.calendarTemplates.templates.systemLocked')}
                      </Badge>
                    )}
                  </div>
                  <div className="flex flex-wrap items-center gap-2 text-xs text-muted">
                    <span className="font-mono">{activeTemplate.code}</span>
                    <CopyButton value={activeTemplate.code} />
                    <Badge variant="outline" tone="unknown">
                      {t(`admin.calendarTemplates.templates.types.${activeTemplate.templateType}`)}
                    </Badge>
                    <Badge variant="outline" tone="unknown">
                      {t(`admin.calendarTemplates.templates.channels.${activeTemplate.channelName}`)}
                    </Badge>
                    <span>
                      {t('admin.calendarTemplates.templates.publishedLabel', {
                        version: activeTemplate.publishedVersion,
                      })}
                    </span>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => setPreviewOpen(true)}
                  >
                    <Eye className="mr-1.5 size-3.5" />
                    {t('admin.calendarTemplates.templates.preview')}
                  </Button>

                  {canManage && (
                    <Button
                      type="button"
                      size="sm"
                      onClick={() => setVersionOpen(true)}
                    >
                      <Layers className="mr-1.5 size-3.5" />
                      {t('admin.calendarTemplates.templates.newVersion')}
                    </Button>
                  )}

                  {canManage && !activeTemplate.isSystem && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      title={t('admin.calendarTemplates.templates.delete')}
                      aria-label={t('admin.calendarTemplates.templates.delete')}
                      onClick={() => setDeleteTarget(activeTemplate)}
                    >
                      <Trash2 className="size-3.5 text-crit" />
                    </Button>
                  )}
                </div>
              </div>

              <div className="flex items-center gap-4 border-b border-border text-xs font-medium">
                {(
                  [
                    {
                      id: 'content' as const,
                      label: t('admin.calendarTemplates.templates.detailTabs.content'),
                    },
                    {
                      id: 'versions' as const,
                      label: t('admin.calendarTemplates.templates.detailTabs.versions', {
                        count: formatNumber(versions.length, locale),
                      }),
                    },
                    {
                      id: 'usages' as const,
                      label: t('admin.calendarTemplates.templates.detailTabs.usages', {
                        count: formatNumber(usages.length, locale),
                      }),
                    },
                  ] as const
                ).map((sub) => (
                  <button
                    key={sub.id}
                    type="button"
                    onClick={() => setDetailTab(sub.id)}
                    className={cn(
                      'border-b-2 pb-2 transition-colors',
                      detailTab === sub.id
                        ? 'border-primary font-semibold text-fg'
                        : 'border-transparent text-muted hover:text-fg',
                    )}
                  >
                    {sub.label}
                  </button>
                ))}
              </div>

              {detailTab === 'content' && (
                <div className="space-y-4">
                  {activeTemplate.subjectTemplate && (
                    <div>
                      <div className="text-[11px] font-medium text-muted">
                        {t('admin.calendarTemplates.templates.fields.subjectTemplate')}
                      </div>
                      <div className="mt-1 rounded-lg border border-border bg-surface-subtle/40 px-3 py-2 font-mono text-xs text-fg">
                        {activeTemplate.subjectTemplate}
                      </div>
                    </div>
                  )}

                  <div>
                    <div className="text-[11px] font-medium text-muted">
                      {t('admin.calendarTemplates.templates.fields.bodyTemplate')}
                    </div>
                    <pre className="mt-1 max-h-64 overflow-auto whitespace-pre-wrap rounded-lg border border-border bg-surface-subtle/40 p-3 font-mono text-xs text-fg">
                      {activeTemplate.bodyTemplate}
                    </pre>
                  </div>

                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <div className="rounded-lg border border-border p-3">
                      <div className="text-[11px] font-medium text-muted">
                        {t('admin.calendarTemplates.templates.fields.variablesSection')}
                      </div>
                      <div className="mt-2 flex flex-wrap gap-1.5">
                        {activeTemplate.variables.length === 0 ? (
                          <span className="text-xs text-muted">
                            {t('admin.calendarTemplates.templates.fields.noVariables')}
                          </span>
                        ) : (
                          activeTemplate.variables.map((v) => (
                            <Badge key={v} variant="soft" tone="info">
                              {v}
                            </Badge>
                          ))
                        )}
                      </div>
                    </div>

                    <div className="rounded-lg border border-border p-3">
                      <div className="text-[11px] font-medium text-muted">
                        {t('admin.calendarTemplates.templates.fields.usedByModulesSection')}
                      </div>
                      <div className="mt-2 flex flex-wrap gap-1.5">
                        {activeTemplate.usedByModules.length === 0 ? (
                          <span className="text-xs text-muted">
                            {t('admin.calendarTemplates.templates.fields.noUsedByModules')}
                          </span>
                        ) : (
                          activeTemplate.usedByModules.map((mod) => (
                            <Badge key={mod} variant="outline" tone="unknown">
                              {mod}
                            </Badge>
                          ))
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {detailTab === 'versions' && (
                <div className="space-y-2.5">
                  {versions.length === 0 ? (
                    <p className="text-xs text-muted">
                      {t('admin.calendarTemplates.templates.versions.noVersions')}
                    </p>
                  ) : (
                    versions.map((ver) => (
                      <div
                        key={ver.id}
                        className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border bg-surface-subtle/40 px-3.5 py-2.5 text-xs"
                      >
                        <div className="space-y-0.5">
                          <div className="flex items-center gap-2">
                            <span className="font-mono font-semibold text-fg">
                              {t('admin.calendarTemplates.templates.versionPrefix', {
                                version: ver.version,
                              })}
                            </span>
                            <Badge variant="soft" tone={templateStatusTone(ver.status)}>
                              {t(`admin.calendarTemplates.templates.statuses.${ver.status}`)}
                            </Badge>
                            <span className="text-[11px] text-muted">
                              {formatDateTime(ver.createdAt, locale)}
                            </span>
                          </div>
                          <div className="text-muted">
                            {ver.changeNote ||
                              t('admin.calendarTemplates.templates.versions.systemNoteEmpty')}
                          </div>
                        </div>

                        {canManage && ver.status !== 'PUBLISHED' && (
                          <div className="flex items-center gap-1.5">
                            {ver.status === 'DRAFT' ? (
                              <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                disabled={isPublishing}
                                onClick={() => runPublish(ver.version)}
                              >
                                <CheckCircle2 className="mr-1 size-3.5" />
                                {t('admin.calendarTemplates.templates.versions.publish')}
                              </Button>
                            ) : (
                              <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                disabled={isRollingBack}
                                onClick={() => runRollback(ver.version)}
                              >
                                <RotateCcw className="mr-1 size-3.5" />
                                {t('admin.calendarTemplates.templates.versions.rollback')}
                              </Button>
                            )}
                          </div>
                        )}
                      </div>
                    ))
                  )}
                </div>
              )}

              {detailTab === 'usages' && (
                <div className="space-y-4">
                  {usages.length === 0 ? (
                    <p className="text-xs text-muted">
                      {t('admin.calendarTemplates.templates.usages.noUsages')}
                    </p>
                  ) : (
                    <div className="divide-y divide-border rounded-lg border border-border">
                      {usages.map((u) => (
                        <div
                          key={u.id}
                          className="flex items-center justify-between gap-2 px-3.5 py-2.5 text-xs"
                        >
                          <div>
                            <div className="flex items-center gap-1.5 font-medium text-fg">
                              <Link2 className="size-3.5 text-primary" />
                              <span className="font-mono">{u.moduleName}</span>
                              <span className="font-mono text-muted">{u.featureCode}</span>
                            </div>
                            {u.description && (
                              <div className="mt-0.5 text-[11px] text-muted">{u.description}</div>
                            )}
                          </div>

                          {canManage && (
                            <Button
                              type="button"
                              variant="ghost"
                              size="sm"
                              disabled={isRemovingUsage}
                              title={t('admin.calendarTemplates.templates.usages.removeUsage')}
                              aria-label={t('admin.calendarTemplates.templates.usages.removeUsage')}
                              onClick={() => runRemoveUsage(u.id)}
                            >
                              <Trash2 className="size-3.5 text-crit" />
                            </Button>
                          )}
                        </div>
                      ))}
                    </div>
                  )}

                  {canManage && (
                    <form
                      className="grid grid-cols-1 gap-2 rounded-lg border border-border bg-surface-subtle/40 p-3 sm:grid-cols-3"
                      onSubmit={(e) => {
                        e.preventDefault();
                        if (usageModule.trim().length >= 2 && usageFeature.trim().length >= 2 && !isAddingUsage) {
                          runAddUsage();
                        }
                      }}
                    >
                      <Input
                        value={usageModule}
                        onChange={(e) => setUsageModule(e.target.value)}
                        placeholder={t('admin.calendarTemplates.templates.usages.modulePlaceholder')}
                        required
                      />
                      <Input
                        value={usageFeature}
                        onChange={(e) => setUsageFeature(e.target.value)}
                        placeholder={t('admin.calendarTemplates.templates.usages.featurePlaceholder')}
                        required
                      />
                      <div className="flex gap-1.5">
                        <Input
                          value={usageDescription}
                          onChange={(e) => setUsageDescription(e.target.value)}
                          placeholder={t('admin.calendarTemplates.templates.usages.descriptionPlaceholder')}
                        />
                        <Button
                          type="submit"
                          size="sm"
                          disabled={
                            usageModule.trim().length < 2 ||
                            usageFeature.trim().length < 2 ||
                            isAddingUsage
                          }
                        >
                          {isAddingUsage
                            ? t('admin.calendarTemplates.templates.usages.adding')
                            : t('admin.calendarTemplates.templates.usages.addUsage')}
                        </Button>
                      </div>
                    </form>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {createOpen && (
        <CreateTemplateDialog
          open={createOpen}
          onOpenChange={setCreateOpen}
          onCreated={() => void refetch()}
        />
      )}

      {previewOpen && activeTemplate && (
        <TemplatePreviewDialog
          key={`preview-${activeTemplate.id}-${activeTemplate.version}`}
          open={previewOpen}
          template={activeTemplate}
          onOpenChange={setPreviewOpen}
        />
      )}

      {versionOpen && activeTemplate && (
        <TemplateVersionDialog
          key={`version-${activeTemplate.id}-${activeTemplate.version}`}
          open={versionOpen}
          template={activeTemplate}
          onOpenChange={setVersionOpen}
          onCreated={() => {
            void refetch();
            void refetchVersions();
          }}
        />
      )}

      <ConfirmDialog
        open={deleteTarget !== null}
        onOpenChange={(open) => !open && setDeleteTarget(null)}
        title={t('admin.calendarTemplates.templates.confirmDelete.title')}
        description={t('admin.calendarTemplates.templates.confirmDelete.description', {
          code: deleteTarget?.code ?? '',
        })}
        confirmLabel={t('admin.calendarTemplates.templates.confirmDelete.confirm')}
        tone="danger"
        loading={isDeleting}
        onConfirm={() => {
          if (deleteTarget) runDelete(deleteTarget.id);
        }}
      />
    </div>
  );
};
