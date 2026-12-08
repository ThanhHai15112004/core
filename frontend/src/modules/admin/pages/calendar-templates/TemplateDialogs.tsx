import React, { useState } from 'react';
import { AlertTriangle, Eye, Layers, Plus } from 'lucide-react';
import { toast } from 'sonner';
import { useAppMutation } from '@core/data';
import { useLocale } from '@core/i18n/index';
import { formatNumber } from '@core/lib/format';
import {
  Badge,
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
import {
  adminCalendarTemplatesApi,
  type TemplateItem,
  type TemplatePreviewResult,
} from '../../services/admin-calendar-templates.api';
import {
  DOCUMENT_FORMAT_OPTIONS,
  TEMPLATE_CATEGORY_OPTIONS,
  TEMPLATE_CHANNEL_OPTIONS,
  TEMPLATE_LOCALE_OPTIONS,
  TEMPLATE_TYPE_OPTIONS,
  splitVariablesCsv,
} from './cal-tpl-helpers';

/** Dialog tạo mẫu biểu mới. */
export const CreateTemplateDialog: React.FC<{
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onCreated: () => void;
}> = ({ open, onOpenChange, onCreated }) => {
  const { t } = useLocale();
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [templateType, setTemplateType] = useState<'NOTIFICATION' | 'EMAIL' | 'DOCUMENT'>('EMAIL');
  const [channel, setChannel] = useState('EMAIL');
  const [category, setCategory] = useState('WORK');
  const [locale, setLocale] = useState('vi');
  const [documentFormat, setDocumentFormat] = useState<'HTML' | 'PDF' | 'MARKDOWN' | 'TXT'>('HTML');
  const [subjectTemplate, setSubjectTemplate] = useState('');
  const [bodyTemplate, setBodyTemplate] = useState('');
  const [variablesRaw, setVariablesRaw] = useState('');
  const [autoPublish, setAutoPublish] = useState(true);

  const { mutate: runCreate, isPending } = useAppMutation({
    mutationFn: () =>
      adminCalendarTemplatesApi.upsertTemplate({
        code: code.trim(),
        name: name.trim(),
        templateType,
        channel,
        category,
        locale,
        ...(templateType === 'DOCUMENT' ? { documentFormat } : {}),
        subjectTemplate: subjectTemplate.trim() || null,
        bodyTemplate: bodyTemplate.trim(),
        variables: splitVariablesCsv(variablesRaw),
        autoPublish,
      }),
    success: false,
    onSuccess: () => {
      toast.success(t('admin.calendarTemplates.templates.toast.created'));
      onOpenChange(false);
      onCreated();
    },
  });

  const canSubmit = code.trim().length >= 2 && name.trim().length >= 2 && bodyTemplate.trim().length > 0;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Plus className="size-4 text-primary" />
            <span>{t('admin.calendarTemplates.templates.createDialog.title')}</span>
          </DialogTitle>
          <DialogDescription>
            {t('admin.calendarTemplates.templates.createDialog.description')}
          </DialogDescription>
        </DialogHeader>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (canSubmit && !isPending) runCreate();
          }}
        >
          <DialogBody className="space-y-3">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1.5 block text-xs font-medium text-fg">
                  {t('admin.calendarTemplates.templates.fields.code')}
                </label>
                <Input
                  value={code}
                  onChange={(e) => setCode(e.target.value)}
                  placeholder={t('admin.calendarTemplates.templates.fields.codePlaceholder')}
                  required
                />
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-medium text-fg">
                  {t('admin.calendarTemplates.templates.fields.name')}
                </label>
                <Input
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder={t('admin.calendarTemplates.templates.fields.namePlaceholder')}
                  required
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <div>
                <label className="mb-1.5 block text-xs font-medium text-fg">
                  {t('admin.calendarTemplates.templates.fields.templateType')}
                </label>
                <Select
                  value={templateType}
                  onValueChange={(v) => setTemplateType(v as 'NOTIFICATION' | 'EMAIL' | 'DOCUMENT')}
                >
                  <SelectTrigger className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {TEMPLATE_TYPE_OPTIONS.map((opt) => (
                      <SelectItem key={opt} value={opt}>
                        {t(`admin.calendarTemplates.templates.types.${opt}`)}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-medium text-fg">
                  {t('admin.calendarTemplates.templates.fields.channel')}
                </label>
                <Select value={channel} onValueChange={setChannel}>
                  <SelectTrigger className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {TEMPLATE_CHANNEL_OPTIONS.map((opt) => (
                      <SelectItem key={opt} value={opt}>
                        {t(`admin.calendarTemplates.templates.channels.${opt}`)}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-medium text-fg">
                  {t('admin.calendarTemplates.templates.fields.category')}
                </label>
                <Select value={category} onValueChange={setCategory}>
                  <SelectTrigger className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {TEMPLATE_CATEGORY_OPTIONS.map((opt) => (
                      <SelectItem key={opt} value={opt}>
                        {t(`admin.calendarTemplates.templates.categories.${opt}`)}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-medium text-fg">
                  {t('admin.calendarTemplates.templates.fields.locale')}
                </label>
                <Select value={locale} onValueChange={setLocale}>
                  <SelectTrigger className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {TEMPLATE_LOCALE_OPTIONS.map((opt) => (
                      <SelectItem key={opt} value={opt}>
                        {opt.toUpperCase()}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            {templateType === 'DOCUMENT' && (
              <div>
                <label className="mb-1.5 block text-xs font-medium text-fg">
                  {t('admin.calendarTemplates.templates.fields.documentFormat')}
                </label>
                <Select
                  value={documentFormat}
                  onValueChange={(v) => setDocumentFormat(v as 'HTML' | 'PDF' | 'MARKDOWN' | 'TXT')}
                >
                  <SelectTrigger className="w-40">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {DOCUMENT_FORMAT_OPTIONS.map((opt) => (
                      <SelectItem key={opt} value={opt}>
                        {opt}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            )}

            <div>
              <label className="mb-1.5 block text-xs font-medium text-fg">
                {t('admin.calendarTemplates.templates.fields.subjectTemplate')}
              </label>
              <Input
                value={subjectTemplate}
                onChange={(e) => setSubjectTemplate(e.target.value)}
                placeholder={t('admin.calendarTemplates.templates.fields.subjectPlaceholder')}
              />
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-medium text-fg">
                {t('admin.calendarTemplates.templates.fields.bodyTemplate')}
              </label>
              <textarea
                rows={5}
                value={bodyTemplate}
                onChange={(e) => setBodyTemplate(e.target.value)}
                placeholder={t('admin.calendarTemplates.templates.fields.bodyPlaceholder')}
                className="w-full rounded-lg border border-border bg-bg px-3 py-2 font-mono text-xs text-fg focus:border-primary focus:outline-none"
                required
              />
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-medium text-fg">
                {t('admin.calendarTemplates.templates.fields.variables')}
              </label>
              <Input
                value={variablesRaw}
                onChange={(e) => setVariablesRaw(e.target.value)}
                placeholder={t('admin.calendarTemplates.templates.fields.variablesPlaceholder')}
              />
            </div>

            <label className="flex items-center gap-2 text-xs text-fg">
              <input
                type="checkbox"
                checked={autoPublish}
                onChange={(e) => setAutoPublish(e.target.checked)}
                className="size-3.5 rounded border-border accent-primary"
              />
              <span>{t('admin.calendarTemplates.templates.fields.autoPublish')}</span>
            </label>
          </DialogBody>

          <DialogFooter>
            <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>
              {t('admin.calendarTemplates.calendar.actions.close')}
            </Button>
            <Button type="submit" disabled={!canSubmit || isPending}>
              {isPending
                ? t('admin.calendarTemplates.templates.createDialog.submitting')
                : t('admin.calendarTemplates.templates.createDialog.submit')}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
};

/** Dialog tạo phiên bản mới cho mẫu biểu đang chọn. */
export const TemplateVersionDialog: React.FC<{
  open: boolean;
  template: TemplateItem;
  onOpenChange: (open: boolean) => void;
  onCreated: () => void;
}> = ({ open, template, onOpenChange, onCreated }) => {
  const { t } = useLocale();
  const [subjectTemplate, setSubjectTemplate] = useState(template.subjectTemplate ?? '');
  const [bodyTemplate, setBodyTemplate] = useState(template.bodyTemplate);
  const [variablesRaw, setVariablesRaw] = useState(template.variables.join(', '));
  const [changeNote, setChangeNote] = useState('');
  const [autoPublish, setAutoPublish] = useState(false);

  const { mutate: runCreateVersion, isPending } = useAppMutation({
    mutationFn: () =>
      adminCalendarTemplatesApi.createVersion(template.id, {
        subjectTemplate: subjectTemplate.trim() || null,
        bodyTemplate: bodyTemplate.trim(),
        variables: splitVariablesCsv(variablesRaw),
        changeNote: changeNote.trim() || null,
        autoPublish,
      }),
    success: false,
    onSuccess: (ver) => {
      toast.success(
        t('admin.calendarTemplates.templates.toast.versionCreated', { version: ver.version }),
      );
      onOpenChange(false);
      onCreated();
    },
  });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Layers className="size-4 text-primary" />
            <span>
              {t('admin.calendarTemplates.templates.versionDialog.title', { code: template.code })}
            </span>
          </DialogTitle>
          <DialogDescription>
            {t('admin.calendarTemplates.templates.versionDialog.description')}
          </DialogDescription>
        </DialogHeader>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (bodyTemplate.trim().length > 0 && !isPending) runCreateVersion();
          }}
        >
          <DialogBody className="space-y-3">
            <div>
              <label className="mb-1.5 block text-xs font-medium text-fg">
                {t('admin.calendarTemplates.templates.fields.subjectTemplate')}
              </label>
              <Input
                value={subjectTemplate}
                onChange={(e) => setSubjectTemplate(e.target.value)}
                placeholder={t('admin.calendarTemplates.templates.fields.subjectPlaceholder')}
              />
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-medium text-fg">
                {t('admin.calendarTemplates.templates.fields.bodyTemplate')}
              </label>
              <textarea
                rows={6}
                value={bodyTemplate}
                onChange={(e) => setBodyTemplate(e.target.value)}
                className="w-full rounded-lg border border-border bg-bg px-3 py-2 font-mono text-xs text-fg focus:border-primary focus:outline-none"
                required
              />
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-medium text-fg">
                {t('admin.calendarTemplates.templates.fields.variables')}
              </label>
              <Input
                value={variablesRaw}
                onChange={(e) => setVariablesRaw(e.target.value)}
                placeholder={t('admin.calendarTemplates.templates.fields.variablesPlaceholder')}
              />
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-medium text-fg">
                {t('admin.calendarTemplates.templates.fields.changeNote')}
              </label>
              <Input
                value={changeNote}
                onChange={(e) => setChangeNote(e.target.value)}
                placeholder={t('admin.calendarTemplates.templates.fields.changeNotePlaceholder')}
              />
            </div>

            <label className="flex items-center gap-2 text-xs text-fg">
              <input
                type="checkbox"
                checked={autoPublish}
                onChange={(e) => setAutoPublish(e.target.checked)}
                className="size-3.5 rounded border-border accent-primary"
              />
              <span>{t('admin.calendarTemplates.templates.fields.autoPublish')}</span>
            </label>
          </DialogBody>

          <DialogFooter>
            <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>
              {t('admin.calendarTemplates.calendar.actions.close')}
            </Button>
            <Button type="submit" disabled={!bodyTemplate.trim() || isPending}>
              {isPending
                ? t('admin.calendarTemplates.templates.versionDialog.submitting')
                : t('admin.calendarTemplates.templates.versionDialog.submit')}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
};

/** Dialog kết xuất thử mẫu biểu với dữ liệu JSON biến mẫu. */
export const TemplatePreviewDialog: React.FC<{
  open: boolean;
  template: TemplateItem;
  onOpenChange: (open: boolean) => void;
}> = ({ open, template, onOpenChange }) => {
  const { t, locale } = useLocale();
  const initialJson = JSON.stringify(
    Object.fromEntries(template.variables.map((v) => [v, v])),
    null,
    2,
  );
  const [variablesJson, setVariablesJson] = useState(initialJson);
  const [jsonError, setJsonError] = useState<string | null>(null);
  const [previewResult, setPreviewResult] = useState<TemplatePreviewResult | null>(null);

  const { mutate: runPreview, isPending } = useAppMutation({
    mutationFn: async () => {
      let parsed: Record<string, unknown> = {};
      if (variablesJson.trim()) {
        try {
          parsed = JSON.parse(variablesJson) as Record<string, unknown>;
          setJsonError(null);
        } catch {
          setJsonError(t('admin.calendarTemplates.templates.previewDialog.invalidJson'));
          throw new Error('INVALID_JSON');
        }
      }
      return adminCalendarTemplatesApi.previewTemplate({
        templateId: template.id,
        variables: parsed,
      });
    },
    success: false,
    onSuccess: (res) => {
      setPreviewResult(res);
    },
  });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Eye className="size-4 text-primary" />
            <span>{t('admin.calendarTemplates.templates.previewDialog.title')}</span>
          </DialogTitle>
          <DialogDescription>
            {t('admin.calendarTemplates.templates.previewDialog.description')}
          </DialogDescription>
        </DialogHeader>

        <DialogBody className="space-y-3">
          <div>
            <label className="mb-1.5 block text-xs font-medium text-fg">
              {t('admin.calendarTemplates.templates.previewDialog.variablesJson')}
            </label>
            <textarea
              rows={5}
              value={variablesJson}
              onChange={(e) => {
                setVariablesJson(e.target.value);
                setJsonError(null);
              }}
              className="w-full rounded-lg border border-border bg-bg px-3 py-2 font-mono text-xs text-fg focus:border-primary focus:outline-none"
            />
            {jsonError && <p className="mt-1 text-xs text-crit">{jsonError}</p>}
          </div>

          <div className="flex justify-end">
            <Button type="button" size="sm" disabled={isPending} onClick={() => runPreview()}>
              {isPending
                ? t('admin.calendarTemplates.templates.previewDialog.running')
                : t('admin.calendarTemplates.templates.previewDialog.runPreview')}
            </Button>
          </div>

          {previewResult && (
            <div className="space-y-2.5 rounded-lg border border-border bg-surface-subtle/50 p-3.5 text-xs">
              {previewResult.renderedSubject && (
                <div>
                  <div className="text-[11px] font-medium text-muted">
                    {t('admin.calendarTemplates.templates.previewDialog.renderedSubject')}
                  </div>
                  <div className="mt-0.5 font-semibold text-fg">{previewResult.renderedSubject}</div>
                </div>
              )}

              <div>
                <div className="text-[11px] font-medium text-muted">
                  {t('admin.calendarTemplates.templates.previewDialog.renderedBody')}
                </div>
                <pre className="mt-1 max-h-48 overflow-auto whitespace-pre-wrap rounded-md border border-border bg-bg p-2.5 font-mono text-xs text-fg">
                  {previewResult.renderedBody}
                </pre>
              </div>

              {previewResult.missingVariables.length > 0 && (
                <div className="flex flex-wrap items-center gap-1.5 text-warn">
                  <AlertTriangle className="size-3.5" />
                  <span>{t('admin.calendarTemplates.templates.previewDialog.missingVariables')}</span>
                  {previewResult.missingVariables.map((v) => (
                    <Badge key={v} tone="warn" variant="soft">
                      {v}
                    </Badge>
                  ))}
                </div>
              )}

              {template.channelName === 'SMS' && (
                <div className="text-[11px] text-muted">
                  {t('admin.calendarTemplates.templates.previewDialog.smsSegments', {
                    count: formatNumber(previewResult.smsSegmentsCount, locale),
                  })}
                </div>
              )}
            </div>
          )}
        </DialogBody>

        <DialogFooter>
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
            {t('admin.calendarTemplates.templates.previewDialog.close')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};
