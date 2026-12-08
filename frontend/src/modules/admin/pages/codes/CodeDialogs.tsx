import React, { useEffect, useState } from 'react';
import { Download, Upload } from 'lucide-react';
import { toast } from 'sonner';
import { useAppMutation } from '@core/data';
import { useLocale } from '@core/i18n/index';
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
  Switch,
} from '@core/ui/primitives';
import type {
  BulkImportCodesResult,
  CodeTypeSummaryItem,
  CodeValueUsageCheckResult,
  ResolvedCodeValueItem,
} from '../../../codes/types/codes.types';
import { adminCodesApi } from '../../services/admin-codes.api';
import {
  downloadCodesBase64File,
  parseAliasesInput,
  readCodesFileAsBase64,
} from './code-helpers';

export const CodeTypeDialog: React.FC<{
  open: boolean;
  onOpenChange: (open: boolean) => void;
  editing: CodeTypeSummaryItem | null;
  onSaved: (saved: CodeTypeSummaryItem) => void;
}> = ({ open, onOpenChange, editing, onSaved }) => {
  const { t } = useLocale();
  const [code, setCode] = useState('');
  const [moduleName, setModuleName] = useState('core');
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [allowCustomValues, setAllowCustomValues] = useState(true);

  useEffect(() => {
    if (!open) return;
    if (editing) {
      setCode(editing.code);
      setModuleName(editing.module);
      setName(editing.name);
      setDescription(editing.description ?? '');
      setAllowCustomValues(editing.allowCustomValues);
    } else {
      setCode('');
      setModuleName('core');
      setName('');
      setDescription('');
      setAllowCustomValues(true);
    }
  }, [open, editing]);

  const { mutate: saveType, isPending } = useAppMutation({
    mutationFn: () =>
      editing
        ? adminCodesApi.updateCodeType(editing.code, {
            name: name.trim(),
            description: description.trim() || null,
            allowCustomValues,
          })
        : adminCodesApi.createCodeType({
            code: code.trim(),
            module: moduleName.trim() || 'core',
            name: name.trim(),
            description: description.trim() || null,
            allowCustomValues,
            status: 1,
          }),
    success: false,
    onSuccess: (res) => {
      toast.success(t('admin.codes.toast.typeSaved'));
      onSaved(res);
      onOpenChange(false);
    },
  });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg bg-panel">
        <DialogHeader>
          <DialogTitle>
            {editing
              ? t('admin.codes.modals.editTypeTitle', { code: editing.code })
              : t('admin.codes.modals.createTypeTitle')}
          </DialogTitle>
          <DialogDescription>{t('admin.codes.modals.typeDesc')}</DialogDescription>
        </DialogHeader>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!name.trim() || (!editing && !code.trim())) return;
            saveType(undefined);
          }}
        >
          <DialogBody className="space-y-3.5">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="space-y-1">
                <label className="text-xs font-medium text-fg-2">
                  {t('admin.codes.modals.typeCode')}
                </label>
                <Input
                  required
                  disabled={editing !== null}
                  value={code}
                  onChange={(e) => setCode(e.target.value)}
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-medium text-fg-2">
                  {t('admin.codes.modals.typeModule')}
                </label>
                <Input
                  disabled={editing !== null}
                  value={moduleName}
                  onChange={(e) => setModuleName(e.target.value)}
                />
              </div>
            </div>

            <div className="space-y-1">
              <label className="text-xs font-medium text-fg-2">
                {t('admin.codes.modals.typeName')}
              </label>
              <Input required value={name} onChange={(e) => setName(e.target.value)} />
            </div>

            <div className="space-y-1">
              <label className="text-xs font-medium text-fg-2">
                {t('admin.codes.modals.typeDescription')}
              </label>
              <Input value={description} onChange={(e) => setDescription(e.target.value)} />
            </div>

            <div className="flex items-center justify-between rounded-xl border border-border bg-bg px-3.5 py-2.5 text-xs">
              <span className="text-fg-2">{t('admin.codes.modals.allowCustom')}</span>
              <Switch checked={allowCustomValues} onCheckedChange={setAllowCustomValues} />
            </div>
          </DialogBody>
          <DialogFooter>
            <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>
              {t('admin.codes.actions.cancel')}
            </Button>
            <Button type="submit" variant="primary" disabled={isPending}>
              {t('admin.codes.actions.save')}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
};

export const CodeValueDialog: React.FC<{
  open: boolean;
  onOpenChange: (open: boolean) => void;
  typeCode: string;
  editing: ResolvedCodeValueItem | null;
  onSaved: () => void;
}> = ({ open, onOpenChange, typeCode, editing, onSaved }) => {
  const { t } = useLocale();
  const [numericCode, setNumericCode] = useState('');
  const [code, setCode] = useState('');
  const [behaviorCode, setBehaviorCode] = useState('');
  const [name, setName] = useState('');
  const [labelVi, setLabelVi] = useState('');
  const [labelEn, setLabelEn] = useState('');
  const [aliasesText, setAliasesText] = useState('');
  const [sortOrder, setSortOrder] = useState('10');
  const [isDefault, setIsDefault] = useState(false);
  const [active, setActive] = useState(true);

  useEffect(() => {
    if (!open) return;
    if (editing) {
      setNumericCode(String(editing.numericCode));
      setCode(editing.code);
      setBehaviorCode(editing.behaviorCode ?? '');
      setName(editing.name);
      setLabelVi(editing.labels?.vi ?? editing.name);
      setLabelEn(editing.labels?.en ?? editing.name);
      setAliasesText((editing.aliases ?? []).join(', '));
      setSortOrder(String(editing.sortOrder));
      setIsDefault(editing.isDefault);
      setActive(editing.status === 1);
    } else {
      setNumericCode('');
      setCode('');
      setBehaviorCode('');
      setName('');
      setLabelVi('');
      setLabelEn('');
      setAliasesText('');
      setSortOrder('10');
      setIsDefault(false);
      setActive(true);
    }
  }, [open, editing]);

  const { mutate: saveValue, isPending } = useAppMutation({
    mutationFn: () => {
      const labels: Record<string, string> = {};
      if (labelVi.trim()) labels.vi = labelVi.trim();
      if (labelEn.trim()) labels.en = labelEn.trim();
      const aliases = parseAliasesInput(aliasesText);
      const parsedOrder = Number(sortOrder) || 10;

      if (editing) {
        return adminCodesApi.updateCodeValue(typeCode, editing.numericCode, {
          code: code.trim(),
          behaviorCode: behaviorCode.trim() || null,
          name: name.trim(),
          labels,
          aliases,
          sortOrder: parsedOrder,
          isDefault,
          status: active ? 1 : 2,
        });
      }

      return adminCodesApi.createCodeValue(typeCode, {
        ...(numericCode.trim() ? { numericCode: Number(numericCode.trim()) } : {}),
        code: code.trim(),
        behaviorCode: behaviorCode.trim() || null,
        name: name.trim(),
        labels,
        aliases,
        sortOrder: parsedOrder,
        isDefault,
        status: active ? 1 : 2,
      });
    },
    success: false,
    onSuccess: () => {
      toast.success(t('admin.codes.toast.valueSaved'));
      onSaved();
      onOpenChange(false);
    },
  });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg bg-panel">
        <DialogHeader>
          <DialogTitle>
            {editing
              ? t('admin.codes.modals.editValueTitle', { numeric: editing.numericCode })
              : t('admin.codes.modals.createValueTitle')}
          </DialogTitle>
          <DialogDescription>{t('admin.codes.modals.valueDesc')}</DialogDescription>
        </DialogHeader>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!code.trim() || !name.trim()) return;
            saveValue(undefined);
          }}
        >
          <DialogBody className="space-y-3">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div className="space-y-1">
                <label className="text-xs font-medium text-fg-2">
                  {t('admin.codes.modals.numericCode')}
                </label>
                <Input
                  type="number"
                  disabled={editing !== null}
                  value={numericCode}
                  onChange={(e) => setNumericCode(e.target.value)}
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-medium text-fg-2">
                  {t('admin.codes.modals.valueCode')}
                </label>
                <Input required value={code} onChange={(e) => setCode(e.target.value)} />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-medium text-fg-2">
                  {t('admin.codes.modals.behaviorCode')}
                </label>
                <Input value={behaviorCode} onChange={(e) => setBehaviorCode(e.target.value)} />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="space-y-1">
                <label className="text-xs font-medium text-fg-2">
                  {t('admin.codes.modals.valueName')}
                </label>
                <Input required value={name} onChange={(e) => setName(e.target.value)} />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-medium text-fg-2">
                  {t('admin.codes.modals.sortOrder')}
                </label>
                <Input
                  type="number"
                  value={sortOrder}
                  onChange={(e) => setSortOrder(e.target.value)}
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="space-y-1">
                <label className="text-xs font-medium text-fg-2">
                  {t('admin.codes.modals.labelVi')}
                </label>
                <Input value={labelVi} onChange={(e) => setLabelVi(e.target.value)} />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-medium text-fg-2">
                  {t('admin.codes.modals.labelEn')}
                </label>
                <Input value={labelEn} onChange={(e) => setLabelEn(e.target.value)} />
              </div>
            </div>

            <div className="space-y-1">
              <label className="text-xs font-medium text-fg-2">
                {t('admin.codes.modals.aliases')}
              </label>
              <Input value={aliasesText} onChange={(e) => setAliasesText(e.target.value)} />
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div className="flex items-center justify-between rounded-xl border border-border bg-bg px-3 py-2 text-xs">
                <span className="text-fg-2">{t('admin.codes.modals.isDefault')}</span>
                <Switch checked={isDefault} onCheckedChange={setIsDefault} />
              </div>
              <div className="flex items-center justify-between rounded-xl border border-border bg-bg px-3 py-2 text-xs">
                <span className="text-fg-2">{t('admin.codes.modals.isActive')}</span>
                <Switch checked={active} onCheckedChange={setActive} />
              </div>
            </div>
          </DialogBody>
          <DialogFooter>
            <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>
              {t('admin.codes.actions.cancel')}
            </Button>
            <Button type="submit" variant="primary" disabled={isPending}>
              {t('admin.codes.actions.save')}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
};

export const CodesImportDialog: React.FC<{
  open: boolean;
  onOpenChange: (open: boolean) => void;
  typeCode: string | null;
  onImported: () => void;
}> = ({ open, onOpenChange, typeCode, onImported }) => {
  const { t } = useLocale();
  const [file, setFile] = useState<File | null>(null);
  const [skipDuplicates, setSkipDuplicates] = useState(true);
  const [result, setResult] = useState<BulkImportCodesResult | null>(null);

  const { mutate: downloadTpl } = useAppMutation({
    mutationFn: (fmt: 'csv' | 'xlsx') => adminCodesApi.downloadImportTemplate(fmt),
    success: false,
    onSuccess: (res) => {
      if (res.xlsxBase64) {
        downloadCodesBase64File(res.xlsxBase64, res.fileName, res.contentType);
      } else {
        const blob = new Blob([res.csvContent], { type: res.contentType });
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = res.fileName;
        link.click();
        URL.revokeObjectURL(url);
      }
    },
  });

  const { mutate: runImport, isPending } = useAppMutation({
    mutationFn: async () => {
      if (!file) throw new Error('No file selected');
      const isCsv = file.name.toLowerCase().endsWith('.csv');
      if (isCsv) {
        const csvContent = await file.text();
        return adminCodesApi.bulkImportCodes({
          ...(typeCode ? { typeCode } : {}),
          csvContent,
          skipDuplicates,
        });
      }
      const xlsxBase64 = await readCodesFileAsBase64(file);
      return adminCodesApi.bulkImportCodes({
        ...(typeCode ? { typeCode } : {}),
        xlsxBase64,
        skipDuplicates,
      });
    },
    success: false,
    onSuccess: (res) => {
      setResult(res);
      toast.success(t('admin.codes.toast.imported'));
      onImported();
    },
  });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg bg-panel">
        <DialogHeader>
          <DialogTitle>{t('admin.codes.modals.importTitle')}</DialogTitle>
          <DialogDescription>{t('admin.codes.modals.importDesc')}</DialogDescription>
        </DialogHeader>
        <DialogBody className="space-y-4">
          <div className="flex flex-wrap gap-2">
            <Button type="button" variant="outline" size="sm" onClick={() => downloadTpl('xlsx')}>
              <Download />
              <span>{t('admin.codes.modals.templateXlsx')}</span>
            </Button>
            <Button type="button" variant="outline" size="sm" onClick={() => downloadTpl('csv')}>
              <Download />
              <span>{t('admin.codes.modals.templateCsv')}</span>
            </Button>
          </div>

          <label className="flex cursor-pointer flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-border-strong bg-bg px-4 py-6 text-xs text-muted hover:border-primary">
            <Upload className="size-5 text-primary" />
            <span>{file ? file.name : t('admin.codes.modals.chooseFile')}</span>
            <input
              type="file"
              accept=".xlsx,.csv"
              className="hidden"
              onChange={(e) => {
                setFile(e.target.files?.[0] ?? null);
                setResult(null);
              }}
            />
          </label>

          <div className="flex items-center justify-between rounded-xl border border-border bg-bg px-3.5 py-2.5 text-xs">
            <span className="text-fg-2">{t('admin.codes.modals.skipDuplicates')}</span>
            <Switch checked={skipDuplicates} onCheckedChange={setSkipDuplicates} />
          </div>

          {result && (
            <div className="rounded-xl border border-border bg-bg p-3 text-xs text-fg">
              {t('admin.codes.modals.importSummary', {
                total: result.totalRows,
                imported: result.importedCount,
                skipped: result.skippedCount,
                failed: result.failedCount,
              })}
            </div>
          )}
        </DialogBody>
        <DialogFooter>
          <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>
            {t('admin.codes.actions.close')}
          </Button>
          <Button
            type="button"
            variant="primary"
            disabled={!file || isPending}
            onClick={() => runImport(undefined)}
          >
            {t('admin.codes.modals.runImport')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};

export const CodeUsageDialog: React.FC<{
  open: boolean;
  onOpenChange: (open: boolean) => void;
  usage: CodeValueUsageCheckResult | null;
}> = ({ open, onOpenChange, usage }) => {
  const { t } = useLocale();
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md bg-panel">
        <DialogHeader>
          <DialogTitle>{t('admin.codes.modals.usageTitle')}</DialogTitle>
          <DialogDescription>
            {usage ? `${usage.typeCode} · #${usage.numericCode} (${usage.code})` : ''}
          </DialogDescription>
        </DialogHeader>
        <DialogBody className="space-y-3 text-xs">
          {usage && !usage.inUse ? (
            <div className="rounded-xl bg-pastel-mint-bg p-3 text-pastel-mint-fg">
              {t('admin.codes.modals.usageFree', { count: usage.totalUsageCount })}
            </div>
          ) : (
            <div className="space-y-2">
              <div className="rounded-xl bg-pastel-amber-bg p-3 text-pastel-amber-fg">
                {t('admin.codes.modals.usageInUse', { count: usage?.totalUsageCount ?? 0 })}
              </div>
              {(usage?.details ?? []).map((d, idx) => (
                <div
                  key={`${d.module}-${d.entity}-${idx}`}
                  className="flex items-center justify-between rounded-lg border border-border bg-bg px-3 py-2"
                >
                  <span className="font-mono text-fg">{`${d.module}.${d.entity}`}</span>
                  <span className="font-semibold text-fg tabular-nums">{d.count}</span>
                </div>
              ))}
            </div>
          )}
        </DialogBody>
        <DialogFooter>
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
            {t('admin.codes.actions.close')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};
