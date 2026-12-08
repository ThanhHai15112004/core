import React, { useState } from 'react';
import { Eye, Hash, History, Play } from 'lucide-react';
import { toast } from 'sonner';
import { useAppMutation, useLiveQuery } from '@core/data';
import { useLocale } from '@core/i18n/index';
import { CopyButton, RelativeTime } from '@core/ui/blocks';
import {
  Badge,
  Button,
  Input,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Sheet,
  SheetContent,
  SheetDescription,
  SheetTitle,
  Switch,
} from '@core/ui/primitives';
import type { OrganizationUnitItem } from '../../../organizations/types/organizations.types';
import {
  adminLocalizationSequencesApi,
  type AdminSequenceGeneratedResult,
  type AdminSequencePreviewResult,
  type SequenceRuleSummary,
} from '../../services/admin-localization-sequences.api';
import {
  SEQUENCE_DATE_FORMATS,
  SEQUENCE_KEY_REGEX,
  SEQUENCE_RESET_POLICIES,
  formatSequenceHistoryDiff,
} from './loc-seq-helpers';

const NO_UNIT = '__global__';

const SequenceRuleFormBody: React.FC<{
  initial: SequenceRuleSummary | null;
  onClose: () => void;
  onSaved: () => void;
}> = ({ initial, onClose, onSaved }) => {
  const { t } = useLocale();
  const isEdit = initial !== null;

  const [seqKey, setSeqKey] = useState(initial?.key ?? '');
  const [moduleName, setModuleName] = useState(initial?.module ?? '');
  const [name, setName] = useState(initial?.name ?? '');
  const [description, setDescription] = useState(initial?.description ?? '');
  const [prefix, setPrefix] = useState(initial?.prefix ?? 'DOC');
  const [suffix, setSuffix] = useState(initial?.suffix ?? '');
  const [separator, setSeparator] = useState(initial?.separator ?? '-');
  const [dateFormat, setDateFormat] = useState<number>(initial?.dateFormat ?? 1);
  const [templatePattern, setTemplatePattern] = useState(initial?.templatePattern ?? '');
  const [paddingLength, setPaddingLength] = useState<number>(initial?.paddingLength ?? 6);
  const [startValue, setStartValue] = useState<number>(initial?.startValue ?? 1);
  const [step, setStep] = useState<number>(initial?.step ?? 1);
  const [resetPolicy, setResetPolicy] = useState<number>(initial?.resetPolicy ?? 2);
  const [scopeByUnit, setScopeByUnit] = useState<boolean>(initial?.scopeByUnit ?? false);
  const [timezone, setTimezone] = useState(initial?.timezone ?? 'Asia/Ho_Chi_Minh');
  const [status, setStatus] = useState<string>(String(initial?.status ?? 1));
  const [reason, setReason] = useState('');
  const [livePreview, setLivePreview] = useState<AdminSequencePreviewResult | null>(null);

  const { mutate: runPreview, isPending: isPreviewing } = useAppMutation({
    mutationFn: () =>
      adminLocalizationSequencesApi.previewSequence({
        prefix,
        suffix,
        separator,
        dateFormat,
        templatePattern: templatePattern.trim() || null,
        paddingLength,
        startValue,
        step,
        resetPolicy,
        scopeByUnit,
        timezone: timezone.trim() || 'Asia/Ho_Chi_Minh',
      }),
    success: false,
    onSuccess: (res) => {
      setLivePreview(res);
    },
  });

  const { mutate: saveRule, isPending: isSaving } = useAppMutation({
    mutationFn: () => {
      const cleanKey = seqKey.trim();
      const inferredModule = cleanKey.split('.')[0]?.trim() || 'core';
      if (isEdit) {
        return adminLocalizationSequencesApi.updateSequenceRule(initial.key, {
          name: name.trim(),
          description: description.trim() || null,
          prefix: prefix.trim(),
          suffix: suffix.trim(),
          separator,
          dateFormat,
          templatePattern: templatePattern.trim() || null,
          paddingLength,
          startValue,
          step,
          resetPolicy,
          scopeByUnit,
          timezone: timezone.trim() || 'Asia/Ho_Chi_Minh',
          status: Number(status),
          reason: reason.trim() || null,
        });
      }
      return adminLocalizationSequencesApi.createSequenceRule({
        key: cleanKey,
        module: moduleName.trim() || inferredModule,
        name: name.trim(),
        description: description.trim() || null,
        prefix: prefix.trim(),
        suffix: suffix.trim(),
        separator,
        dateFormat,
        templatePattern: templatePattern.trim() || null,
        paddingLength,
        startValue,
        step,
        resetPolicy,
        scopeByUnit,
        timezone: timezone.trim() || 'Asia/Ho_Chi_Minh',
        reason: reason.trim() || null,
      });
    },
    success: false,
    onSuccess: (saved) => {
      toast.success(
        t(
          isEdit
            ? 'admin.localizationSequences.toast.sequenceUpdated'
            : 'admin.localizationSequences.toast.sequenceCreated',
          { key: saved.key },
        ),
      );
      onSaved();
      onClose();
    },
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!isEdit && !SEQUENCE_KEY_REGEX.test(seqKey.trim())) {
      toast.error(t('admin.localizationSequences.sequences.invalidKey'));
      return;
    }
    if (name.trim().length < 2) {
      toast.error(t('admin.localizationSequences.sequences.invalidName'));
      return;
    }
    saveRule(undefined);
  };

  return (
    <form onSubmit={handleSubmit} className="flex flex-1 flex-col overflow-hidden">
      <div className="flex-1 space-y-4 overflow-y-auto px-6 py-5 text-xs">
        {!isEdit && (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="space-y-1">
              <label className="block text-xs font-medium text-fg-2">
                {t('admin.localizationSequences.sequences.keyLabel')}
              </label>
              <Input
                required
                value={seqKey}
                onChange={(e) => setSeqKey(e.target.value)}
                placeholder={t('admin.localizationSequences.sequences.keyPlaceholder')}
                className="font-mono text-xs"
              />
            </div>
            <div className="space-y-1">
              <label className="block text-xs font-medium text-fg-2">
                {t('admin.localizationSequences.sequences.moduleLabel')}
              </label>
              <Input
                value={moduleName}
                onChange={(e) => setModuleName(e.target.value)}
                className="font-mono text-xs"
              />
            </div>
          </div>
        )}

        <div className="space-y-1">
          <label className="block text-xs font-medium text-fg-2">
            {t('admin.localizationSequences.sequences.nameLabel')}
          </label>
          <Input required value={name} onChange={(e) => setName(e.target.value)} />
        </div>

        <div className="space-y-1">
          <label className="block text-xs font-medium text-fg-2">
            {t('admin.localizationSequences.sequences.descLabel')}
          </label>
          <Input value={description} onChange={(e) => setDescription(e.target.value)} />
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div className="space-y-1">
            <label className="block text-xs font-medium text-fg-2">
              {t('admin.localizationSequences.sequences.prefixLabel')}
            </label>
            <Input
              value={prefix}
              onChange={(e) => setPrefix(e.target.value)}
              className="font-mono text-xs"
            />
          </div>
          <div className="space-y-1">
            <label className="block text-xs font-medium text-fg-2">
              {t('admin.localizationSequences.sequences.separatorLabel')}
            </label>
            <Input
              value={separator}
              onChange={(e) => setSeparator(e.target.value)}
              className="font-mono text-xs"
            />
          </div>
          <div className="space-y-1">
            <label className="block text-xs font-medium text-fg-2">
              {t('admin.localizationSequences.sequences.suffixLabel')}
            </label>
            <Input
              value={suffix}
              onChange={(e) => setSuffix(e.target.value)}
              className="font-mono text-xs"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div className="space-y-1">
            <label className="block text-xs font-medium text-fg-2">
              {t('admin.localizationSequences.sequences.dateFormatLabel')}
            </label>
            <Select value={String(dateFormat)} onValueChange={(v) => setDateFormat(Number(v))}>
              <SelectTrigger className="h-9 w-full text-xs">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {SEQUENCE_DATE_FORMATS.map((fmt) => (
                  <SelectItem key={fmt.code} value={String(fmt.code)}>
                    {t(`admin.localizationSequences.sequences.dateFormats.${fmt.name}`)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1">
            <label className="block text-xs font-medium text-fg-2">
              {t('admin.localizationSequences.sequences.resetPolicyLabel')}
            </label>
            <Select value={String(resetPolicy)} onValueChange={(v) => setResetPolicy(Number(v))}>
              <SelectTrigger className="h-9 w-full text-xs">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {SEQUENCE_RESET_POLICIES.map((pol) => (
                  <SelectItem key={pol.code} value={String(pol.code)}>
                    {t(`admin.localizationSequences.sequences.resetPolicies.${pol.name}`)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div className="space-y-1">
            <label className="block text-xs font-medium text-fg-2">
              {t('admin.localizationSequences.sequences.paddingLabel')}
            </label>
            <Input
              type="number"
              min={1}
              max={12}
              value={paddingLength}
              onChange={(e) => setPaddingLength(Number(e.target.value) || 1)}
            />
          </div>
          <div className="space-y-1">
            <label className="block text-xs font-medium text-fg-2">
              {t('admin.localizationSequences.sequences.startValueLabel')}
            </label>
            <Input
              type="number"
              min={1}
              value={startValue}
              onChange={(e) => setStartValue(Number(e.target.value) || 1)}
            />
          </div>
          <div className="space-y-1">
            <label className="block text-xs font-medium text-fg-2">
              {t('admin.localizationSequences.sequences.stepLabel')}
            </label>
            <Input
              type="number"
              min={1}
              value={step}
              onChange={(e) => setStep(Number(e.target.value) || 1)}
            />
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div className="space-y-1">
            <label className="block text-xs font-medium text-fg-2">
              {t('admin.localizationSequences.sequences.templateLabel')}
            </label>
            <Input
              value={templatePattern}
              onChange={(e) => setTemplatePattern(e.target.value)}
              placeholder={t('admin.localizationSequences.sequences.templatePlaceholder')}
              className="font-mono text-xs"
            />
          </div>
          <div className="space-y-1">
            <label className="block text-xs font-medium text-fg-2">
              {t('admin.localizationSequences.sequences.timezoneLabel')}
            </label>
            <Input
              value={timezone}
              onChange={(e) => setTimezone(e.target.value)}
              className="font-mono text-xs"
            />
          </div>
        </div>

        <div className="flex items-center justify-between rounded-xl border border-border bg-bg px-3.5 py-2.5">
          <span className="font-medium text-fg-2">
            {t('admin.localizationSequences.sequences.scopeByUnitLabel')}
          </span>
          <Switch checked={scopeByUnit} onCheckedChange={setScopeByUnit} />
        </div>

        {isEdit && (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="space-y-1">
              <label className="block text-xs font-medium text-fg-2">
                {t('admin.localizationSequences.sequences.statusLabel')}
              </label>
              <Select value={status} onValueChange={setStatus}>
                <SelectTrigger className="h-9 w-full text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="1">
                    {t('admin.localizationSequences.sequences.statusActive')}
                  </SelectItem>
                  <SelectItem value="2">
                    {t('admin.localizationSequences.sequences.statusArchived')}
                  </SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1">
              <label className="block text-xs font-medium text-fg-2">
                {t('admin.localizationSequences.sequences.reasonLabel')}
              </label>
              <Input value={reason} onChange={(e) => setReason(e.target.value)} />
            </div>
          </div>
        )}

        <div className="space-y-2 rounded-xl border border-border bg-bg p-3">
          <div className="flex items-center justify-between gap-2">
            <span className="font-medium text-fg-2">
              {t('admin.localizationSequences.sequences.livePreviewLabel')}
            </span>
            <Button
              type="button"
              variant="outline"
              size="xs"
              disabled={isPreviewing}
              onClick={() => runPreview(undefined)}
            >
              <Eye />
              <span>{t('admin.localizationSequences.actions.previewOnly')}</span>
            </Button>
          </div>
          {livePreview && (
            <div className="flex flex-wrap items-center gap-1.5 font-mono text-xs">
              {livePreview.nextSampleCodes.map((code) => (
                <Badge key={code} tone="info">
                  {code}
                </Badge>
              ))}
            </div>
          )}
        </div>
      </div>

      <div className="flex items-center justify-end gap-2 border-t border-border px-6 py-4">
        <Button type="button" variant="ghost" onClick={onClose}>
          {t('admin.localizationSequences.actions.cancel')}
        </Button>
        <Button type="submit" variant="primary" disabled={isSaving}>
          {isSaving
            ? t('admin.localizationSequences.actions.saving')
            : t('admin.localizationSequences.actions.save')}
        </Button>
      </div>
    </form>
  );
};

export const SequenceRuleSheet: React.FC<{
  rule: SequenceRuleSummary | null;
  mode: 'create' | 'edit' | null;
  onClose: () => void;
  onSaved: () => void;
}> = ({ rule, mode, onClose, onSaved }) => {
  const { t } = useLocale();
  const open = mode !== null;

  return (
    <Sheet
      open={open}
      onOpenChange={(next) => {
        if (!next) onClose();
      }}
    >
      <SheetContent className="flex w-full flex-col gap-0 bg-panel p-0 sm:max-w-[600px]">
        <div className="border-b border-border px-6 py-4 pr-12">
          <div className="flex items-center gap-2">
            <Hash className="size-4 text-primary" />
            <SheetTitle className="text-base font-semibold text-fg">
              {mode === 'edit'
                ? t('admin.localizationSequences.sequences.sheetEditTitle')
                : t('admin.localizationSequences.sequences.sheetCreateTitle')}
            </SheetTitle>
          </div>
          <SheetDescription className="mt-0.5 font-mono text-xs text-muted">
            {rule?.key ?? ''}
          </SheetDescription>
        </div>
        {open && (
          <SequenceRuleFormBody
            key={rule ? `${rule.key}-${rule.updatedAt}` : '__create__'}
            initial={mode === 'edit' ? rule : null}
            onClose={onClose}
            onSaved={onSaved}
          />
        )}
      </SheetContent>
    </Sheet>
  );
};

const PreviewGenerateBody: React.FC<{
  rule: SequenceRuleSummary;
  orgUnits: readonly OrganizationUnitItem[];
  onGenerated: () => void;
}> = ({ rule, orgUnits, onGenerated }) => {
  const { t } = useLocale();
  const [unitCode, setUnitCode] = useState('');
  const [sampleNum, setSampleNum] = useState(String(Math.max(1, rule.currentCounterValue + 1)));
  const [genCount, setGenCount] = useState(1);
  const [orgUnitId, setOrgUnitId] = useState<string>(NO_UNIT);
  const [generatedCodes, setGeneratedCodes] = useState<AdminSequenceGeneratedResult[]>([]);

  const {
    data: previewData,
    isFetching: isPreviewFetching,
    refetch: refetchPreview,
  } = useLiveQuery(
    ['admin', 'sequences', 'preview', rule.key, unitCode.trim(), sampleNum],
    () =>
      adminLocalizationSequencesApi.previewSequence({
        key: rule.key,
        unitCode: unitCode.trim() || null,
        sampleSequenceNumber: Number(sampleNum) || undefined,
      }),
  );

  const { mutate: runGenerate, isPending: isGenerating } = useAppMutation({
    mutationFn: () =>
      adminLocalizationSequencesApi.generateNextSequence(rule.key, {
        count: genCount,
        unitCode: unitCode.trim() || null,
        organizationUnitId: orgUnitId !== NO_UNIT ? Number(orgUnitId) : null,
      }),
    success: false,
    onSuccess: (res) => {
      const items = Array.isArray(res) ? res : [res];
      setGeneratedCodes(items);
      toast.success(
        t('admin.localizationSequences.toast.sequenceGenerated', {
          count: items.length,
          key: rule.key,
        }),
      );
      onGenerated();
    },
  });

  return (
    <div className="flex-1 space-y-5 overflow-y-auto px-6 py-5 text-xs">
      <div className="space-y-3 rounded-xl border border-border bg-bg p-4">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div className="space-y-1">
            <label className="block text-xs font-medium text-fg-2">
              {t('admin.localizationSequences.sequences.unitCodeLabel')}
            </label>
            <Input
              value={unitCode}
              onChange={(e) => setUnitCode(e.target.value)}
              placeholder={t('admin.localizationSequences.sequences.unitCodePlaceholder')}
              className="font-mono text-xs"
            />
          </div>
          <div className="space-y-1">
            <label className="block text-xs font-medium text-fg-2">
              {t('admin.localizationSequences.sequences.sampleSeqLabel')}
            </label>
            <Input
              type="number"
              min={1}
              value={sampleNum}
              onChange={(e) => setSampleNum(e.target.value)}
              className="font-mono text-xs"
            />
          </div>
        </div>

        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={isPreviewFetching}
          onClick={() => void refetchPreview()}
        >
          <Eye />
          <span>{t('admin.localizationSequences.actions.previewOnly')}</span>
        </Button>

        {previewData && (
          <div className="space-y-2 border-t border-border pt-3">
            <div className="text-2xs text-muted">
              {t('admin.localizationSequences.sequences.nextThreeLabel')}
            </div>
            <div className="flex flex-wrap items-center gap-2 font-mono">
              {previewData.nextSampleCodes.map((code) => (
                <Badge key={code} tone="info">
                  {code}
                </Badge>
              ))}
            </div>
            <div className="font-mono text-2xs text-muted">
              {t('admin.localizationSequences.sequences.templateMetaLabel', {
                template: previewData.resolvedTemplate,
                period: previewData.periodKey,
                unit: previewData.unitScopeKey,
              })}
            </div>
          </div>
        )}
      </div>

      <div className="space-y-3 rounded-xl border border-border bg-bg p-4">
        <div>
          <h3 className="text-xs font-semibold text-fg">
            {t('admin.localizationSequences.sequences.generateSectionTitle')}
          </h3>
          <p className="mt-0.5 text-2xs text-warn">
            {t('admin.localizationSequences.sequences.generateWarning')}
          </p>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div className="space-y-1">
            <label className="block text-xs font-medium text-fg-2">
              {t('admin.localizationSequences.sequences.generateCountLabel')}
            </label>
            <Input
              type="number"
              min={1}
              max={10}
              value={genCount}
              onChange={(e) => setGenCount(Math.min(10, Math.max(1, Number(e.target.value) || 1)))}
            />
          </div>
          <div className="space-y-1">
            <label className="block text-xs font-medium text-fg-2">
              {t('admin.localizationSequences.sequences.generateUnitLabel')}
            </label>
            <Select value={orgUnitId} onValueChange={setOrgUnitId}>
              <SelectTrigger className="h-9 w-full text-xs">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={NO_UNIT}>
                  {t('admin.localizationSequences.sequences.anyUnitOption')}
                </SelectItem>
                {orgUnits.map((unit) => (
                  <SelectItem key={unit.id} value={String(unit.id)}>
                    {unit.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>

        <Button
          type="button"
          variant="primary"
          size="sm"
          disabled={isGenerating}
          onClick={() => runGenerate(undefined)}
        >
          <Play />
          <span>{t('admin.localizationSequences.actions.generateNow')}</span>
        </Button>

        {generatedCodes.length > 0 && (
          <div className="space-y-1.5 border-t border-border pt-3">
            <div className="text-2xs font-medium text-fg-2">
              {t('admin.localizationSequences.sequences.generatedListTitle')}
            </div>
            <div className="flex flex-wrap gap-2">
              {generatedCodes.map((gen) => (
                <div
                  key={gen.code}
                  className="inline-flex items-center gap-1 rounded-lg border border-border bg-panel px-2.5 py-1 font-mono text-xs font-semibold text-ok"
                >
                  <span>{gen.code}</span>
                  <CopyButton value={gen.code} />
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export const SequencePreviewGenerateSheet: React.FC<{
  rule: SequenceRuleSummary | null;
  orgUnits: readonly OrganizationUnitItem[];
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onGenerated: () => void;
}> = ({ rule, orgUnits, open, onOpenChange, onGenerated }) => {
  const { t } = useLocale();

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent className="flex w-full flex-col gap-0 bg-panel p-0 sm:max-w-[580px]">
        <div className="border-b border-border px-6 py-4 pr-12">
          <div className="flex items-center gap-2">
            <Play className="size-4 text-primary" />
            <SheetTitle className="text-base font-semibold text-fg">
              {rule?.name ?? t('admin.localizationSequences.sequences.previewSheetTitle')}
            </SheetTitle>
          </div>
          <SheetDescription className="mt-0.5 font-mono text-xs text-muted">
            {rule?.key ?? ''}
          </SheetDescription>
        </div>
        {open && rule && (
          <PreviewGenerateBody
            key={`${rule.key}-${rule.currentCounterValue}`}
            rule={rule}
            orgUnits={orgUnits}
            onGenerated={onGenerated}
          />
        )}
      </SheetContent>
    </Sheet>
  );
};

export const SequenceHistoryDrawer: React.FC<{
  rule: SequenceRuleSummary | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}> = ({ rule, open, onOpenChange }) => {
  const { t } = useLocale();
  const { data: records } = useLiveQuery(
    ['admin', 'sequences', 'key-history', rule?.key ?? ''],
    () => adminLocalizationSequencesApi.listSequenceKeyHistory(rule!.key, { limit: 50 }),
    { enabled: open && rule !== null, keepPrevious: false },
  );

  const list = records ?? [];

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent className="flex w-full flex-col gap-0 bg-panel p-0 sm:max-w-[600px]">
        <div className="border-b border-border px-6 py-4 pr-12">
          <div className="flex items-center gap-2">
            <History className="size-4 text-primary" />
            <SheetTitle className="text-base font-semibold text-fg">
              {rule?.name ?? t('admin.localizationSequences.sequences.historyTitle')}
            </SheetTitle>
          </div>
          <SheetDescription className="mt-0.5 font-mono text-xs text-muted">
            {rule?.key ?? ''}
          </SheetDescription>
        </div>
        <div className="flex-1 space-y-2.5 overflow-y-auto px-6 py-5 text-xs">
          {list.length === 0 ? (
            <div className="py-12 text-center text-muted">
              {t('admin.localizationSequences.sequences.emptyHistory')}
            </div>
          ) : (
            list.map((rec) => (
              <div
                key={rec.id}
                className="space-y-1.5 rounded-xl border border-border bg-bg p-3.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <Badge size="xs">{rec.action}</Badge>
                  <RelativeTime value={rec.createdAt} className="text-2xs text-muted" />
                </div>
                <div className="rounded bg-panel px-2.5 py-1.5 font-mono text-2xs text-fg-2">
                  {formatSequenceHistoryDiff(rec.oldState, rec.newState)}
                </div>
                <div className="text-2xs text-muted">
                  {`${rec.actorIdentifier ?? '—'}${rec.reason ? ` · ${rec.reason}` : ''}`}
                </div>
              </div>
            ))
          )}
        </div>
      </SheetContent>
    </Sheet>
  );
};
