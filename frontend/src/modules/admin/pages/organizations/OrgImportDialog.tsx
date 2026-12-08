import React, { useState } from 'react';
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
  Switch,
} from '@core/ui/primitives';
import type { BulkImportOrganizationsResult } from '../../../organizations/types/organizations.types';
import { adminOrganizationsApi } from '../../services/admin-organizations.api';
import { downloadOrgBase64File, readOrgFileAsBase64 } from './org-helpers';

interface OrgImportDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onImported: () => void;
}

export const OrgImportDialog: React.FC<OrgImportDialogProps> = ({
  open,
  onOpenChange,
  onImported,
}) => {
  const { t } = useLocale();
  const [file, setFile] = useState<File | null>(null);
  const [skipDuplicates, setSkipDuplicates] = useState(true);
  const [updateExisting, setUpdateExisting] = useState(false);
  const [result, setResult] = useState<BulkImportOrganizationsResult | null>(null);

  const { mutate: downloadTpl } = useAppMutation({
    mutationFn: (fmt: 'csv' | 'xlsx') => adminOrganizationsApi.downloadImportTemplate(fmt),
    success: false,
    onSuccess: (res) => {
      if (res.xlsxBase64) {
        downloadOrgBase64File(res.xlsxBase64, res.fileName, res.contentType);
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
        return adminOrganizationsApi.bulkImportUnits({
          csvContent,
          skipDuplicates,
          updateExisting,
        });
      }
      const xlsxBase64 = await readOrgFileAsBase64(file);
      return adminOrganizationsApi.bulkImportUnits({
        xlsxBase64,
        skipDuplicates,
        updateExisting,
      });
    },
    success: false,
    onSuccess: (res) => {
      setResult(res);
      toast.success(t('admin.organizations.toast.imported'));
      onImported();
    },
  });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg bg-panel">
        <DialogHeader>
          <DialogTitle>{t('admin.organizations.importModal.title')}</DialogTitle>
          <DialogDescription>{t('admin.organizations.importModal.desc')}</DialogDescription>
        </DialogHeader>

        <DialogBody className="space-y-4">
          <div className="flex flex-wrap gap-2">
            <Button type="button" variant="outline" size="sm" onClick={() => downloadTpl('xlsx')}>
              <Download />
              <span>{t('admin.organizations.importModal.templateXlsx')}</span>
            </Button>
            <Button type="button" variant="outline" size="sm" onClick={() => downloadTpl('csv')}>
              <Download />
              <span>{t('admin.organizations.importModal.templateCsv')}</span>
            </Button>
          </div>

          <label className="flex cursor-pointer flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-border-strong bg-bg px-4 py-6 text-xs text-muted hover:border-primary">
            <Upload className="size-5 text-primary" />
            <span>{file ? file.name : t('admin.organizations.importModal.chooseFile')}</span>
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

          <div className="grid grid-cols-2 gap-2.5">
            <div className="flex items-center justify-between rounded-xl border border-border bg-bg px-3 py-2 text-xs">
              <span className="text-fg-2">{t('admin.organizations.importModal.skipDuplicates')}</span>
              <Switch checked={skipDuplicates} onCheckedChange={setSkipDuplicates} />
            </div>
            <div className="flex items-center justify-between rounded-xl border border-border bg-bg px-3 py-2 text-xs">
              <span className="text-fg-2">{t('admin.organizations.importModal.updateExisting')}</span>
              <Switch checked={updateExisting} onCheckedChange={setUpdateExisting} />
            </div>
          </div>

          {result && (
            <div className="rounded-xl border border-border bg-bg p-3 text-xs text-fg">
              {t('admin.organizations.importModal.resultSummary', {
                total: result.totalRows,
                imported: result.importedCount,
                updated: result.updatedCount,
                skipped: result.skippedCount,
                failed: result.failedCount,
              })}
            </div>
          )}
        </DialogBody>

        <DialogFooter>
          <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>
            {t('admin.organizations.actions.close')}
          </Button>
          <Button
            type="button"
            variant="primary"
            disabled={!file || isPending}
            onClick={() => runImport(undefined)}
          >
            {t('admin.organizations.importModal.runImport')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};
