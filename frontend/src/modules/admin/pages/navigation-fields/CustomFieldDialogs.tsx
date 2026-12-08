import React, { useState } from 'react';
import { ArrowDown, ArrowUp, History, ListChecks, Plus, SlidersHorizontal, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { useAppMutation, useLiveQuery } from '@core/data';
import { useLocale } from '@core/i18n/index';
import { RelativeTime } from '@core/ui/blocks';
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
  Hint,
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
import {
  adminNavigationFieldsApi,
  type CustomFieldDataType,
  type CustomFieldDefinitionItem,
  type ExtensibleEntityItem,
} from '../../services/admin-navigation-fields.api';
import { CUSTOM_FIELD_DATA_TYPES, FIELD_KEY_REGEX, splitCsv } from './nav-fields-helpers';

const CustomFieldFormBody: React.FC<{
  initial: CustomFieldDefinitionItem | null;
  entities: readonly ExtensibleEntityItem[];
  defaultEntityCode: string;
  onClose: () => void;
  onSaved: () => void;
}> = ({ initial, entities, defaultEntityCode, onClose, onSaved }) => {
  const { t } = useLocale();
  const isEdit = initial !== null;

  const [entityCode, setEntityCode] = useState(
    initial?.entityCode ?? (defaultEntityCode || entities[0]?.code || ''),
  );
  const [fieldKey, setFieldKey] = useState(initial?.fieldKey ?? '');
  const [name, setName] = useState(initial?.name ?? '');
  const [description, setDescription] = useState(initial?.description ?? '');
  const [dataType, setDataType] = useState<CustomFieldDataType>(initial?.dataType ?? 'TEXT');
  const [codeTypeCode, setCodeTypeCode] = useState(initial?.codeTypeCode ?? '');
  const [sortOrder, setSortOrder] = useState<number>(initial?.sortOrder ?? 10);
  const [isRequired, setIsRequired] = useState(initial?.isRequired ?? false);
  const [isIndexed, setIsIndexed] = useState(initial?.isIndexed ?? false);
  const [isSensitive, setIsSensitive] = useState(initial?.isSensitive ?? false);
  const [showInApi, setShowInApi] = useState(initial?.showInApi ?? true);
  const [showInList, setShowInList] = useState(initial?.showInList ?? false);
  const [showInDetail, setShowInDetail] = useState(initial?.showInDetail ?? true);
  const [viewPermission, setViewPermission] = useState(initial?.viewPermission ?? '');
  const [editPermission, setEditPermission] = useState(initial?.editPermission ?? '');
  const [allowedViewRoles, setAllowedViewRoles] = useState(
    initial?.allowedViewRoles.join(', ') ?? '',
  );
  const [allowedEditRoles, setAllowedEditRoles] = useState(
    initial?.allowedEditRoles.join(', ') ?? '',
  );
  const [reason, setReason] = useState('');

  const { mutate: saveField, isPending } = useAppMutation({
    mutationFn: () => {
      if (isEdit) {
        return adminNavigationFieldsApi.updateDefinition(initial.id, {
          name: name.trim(),
          description: description.trim() || null,
          codeTypeCode: codeTypeCode.trim() || null,
          sortOrder,
          isRequired,
          isIndexed,
          isSensitive,
          showInApi,
          showInList,
          showInDetail,
          viewPermission: viewPermission.trim() || null,
          editPermission: editPermission.trim() || null,
          allowedViewRoles: splitCsv(allowedViewRoles),
          allowedEditRoles: splitCsv(allowedEditRoles),
          reason: reason.trim() || null,
        });
      }
      const matchedEntity = entities.find((e) => e.code === entityCode);
      return adminNavigationFieldsApi.createDefinition({
        entityCode,
        fieldKey: fieldKey.trim(),
        module: matchedEntity?.module,
        name: name.trim(),
        description: description.trim() || null,
        dataType,
        codeTypeCode: codeTypeCode.trim() || null,
        sortOrder,
        isRequired,
        isIndexed,
        isSensitive,
        showInApi,
        showInList,
        showInDetail,
        viewPermission: viewPermission.trim() || null,
        editPermission: editPermission.trim() || null,
        allowedViewRoles: splitCsv(allowedViewRoles),
        allowedEditRoles: splitCsv(allowedEditRoles),
        reason: reason.trim() || null,
      });
    },
    success: false,
    onSuccess: (saved) => {
      toast.success(
        t(
          isEdit
            ? 'admin.navigationFields.toast.fieldUpdated'
            : 'admin.navigationFields.toast.fieldCreated',
          { key: saved.fieldKey },
        ),
      );
      onSaved();
      onClose();
    },
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!isEdit && !FIELD_KEY_REGEX.test(fieldKey.trim())) {
      toast.error(t('admin.navigationFields.fields.invalidFieldKey'));
      return;
    }
    if (!entityCode.trim() || !name.trim()) {
      toast.error(t('admin.navigationFields.fields.invalidName'));
      return;
    }
    saveField(undefined);
  };

  return (
    <form onSubmit={handleSubmit} className="flex flex-1 flex-col overflow-hidden">
      <div className="flex-1 space-y-4 overflow-y-auto px-6 py-5 text-xs">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div className="space-y-1">
            <label className="block text-xs font-medium text-fg-2">
              {t('admin.navigationFields.fields.entityLabel')}
            </label>
            <Select disabled={isEdit} value={entityCode} onValueChange={setEntityCode}>
              <SelectTrigger className="h-9 w-full text-xs">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {entities.map((ent) => (
                  <SelectItem key={ent.code} value={ent.code}>
                    {`${ent.name} (${ent.code})`}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1">
            <label className="block text-xs font-medium text-fg-2">
              {t('admin.navigationFields.fields.fieldKeyLabel')}
            </label>
            <Input
              required
              disabled={isEdit}
              value={fieldKey}
              onChange={(e) => setFieldKey(e.target.value)}
              placeholder={t('admin.navigationFields.fields.fieldKeyPlaceholder')}
              className="font-mono text-xs"
            />
          </div>
        </div>

        <div className="space-y-1">
          <label className="block text-xs font-medium text-fg-2">
            {t('admin.navigationFields.fields.nameLabel')}
          </label>
          <Input required value={name} onChange={(e) => setName(e.target.value)} />
        </div>

        <div className="space-y-1">
          <label className="block text-xs font-medium text-fg-2">
            {t('admin.navigationFields.fields.descLabel')}
          </label>
          <Input value={description} onChange={(e) => setDescription(e.target.value)} />
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div className="space-y-1">
            <label className="block text-xs font-medium text-fg-2">
              {t('admin.navigationFields.fields.dataTypeLabel')}
            </label>
            <Select
              disabled={isEdit}
              value={dataType}
              onValueChange={(v) => setDataType(v as CustomFieldDataType)}
            >
              <SelectTrigger className="h-9 w-full text-xs">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {CUSTOM_FIELD_DATA_TYPES.map((dt) => (
                  <SelectItem key={dt} value={dt}>
                    {t(`admin.navigationFields.fields.dataTypes.${dt}`)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            {isEdit && (
              <p className="text-2xs text-muted">
                {t('admin.navigationFields.fields.dataTypeLockedNote')}
              </p>
            )}
          </div>
          <div className="space-y-1">
            <label className="block text-xs font-medium text-fg-2">
              {t('admin.navigationFields.fields.sortOrderLabel')}
            </label>
            <Input
              type="number"
              value={sortOrder}
              onChange={(e) => setSortOrder(Number(e.target.value) || 0)}
            />
          </div>
        </div>

        {dataType === 'SELECT' && (
          <div className="space-y-1">
            <label className="block text-xs font-medium text-fg-2">
              {t('admin.navigationFields.fields.codeTypeLabel')}
            </label>
            <Input
              value={codeTypeCode}
              onChange={(e) => setCodeTypeCode(e.target.value)}
              className="font-mono text-xs"
            />
          </div>
        )}

        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          {[
            {
              label: t('admin.navigationFields.fields.requiredSwitch'),
              checked: isRequired,
              onChange: setIsRequired,
            },
            {
              label: t('admin.navigationFields.fields.indexedSwitch'),
              checked: isIndexed,
              onChange: setIsIndexed,
            },
            {
              label: t('admin.navigationFields.fields.sensitiveSwitch'),
              checked: isSensitive,
              onChange: setIsSensitive,
            },
            {
              label: t('admin.navigationFields.fields.showApiSwitch'),
              checked: showInApi,
              onChange: setShowInApi,
            },
            {
              label: t('admin.navigationFields.fields.showListSwitch'),
              checked: showInList,
              onChange: setShowInList,
            },
            {
              label: t('admin.navigationFields.fields.showDetailSwitch'),
              checked: showInDetail,
              onChange: setShowInDetail,
            },
          ].map((toggle) => (
            <div
              key={toggle.label}
              className="flex items-center justify-between rounded-xl border border-border bg-bg px-3 py-2"
            >
              <span className="text-fg-2">{toggle.label}</span>
              <Switch checked={toggle.checked} onCheckedChange={toggle.onChange} />
            </div>
          ))}
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div className="space-y-1">
            <label className="block text-xs font-medium text-fg-2">
              {t('admin.navigationFields.fields.viewPermLabel')}
            </label>
            <Input
              value={viewPermission}
              onChange={(e) => setViewPermission(e.target.value)}
              className="font-mono text-xs"
            />
          </div>
          <div className="space-y-1">
            <label className="block text-xs font-medium text-fg-2">
              {t('admin.navigationFields.fields.editPermLabel')}
            </label>
            <Input
              value={editPermission}
              onChange={(e) => setEditPermission(e.target.value)}
              className="font-mono text-xs"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div className="space-y-1">
            <label className="block text-xs font-medium text-fg-2">
              {t('admin.navigationFields.fields.viewRolesLabel')}
            </label>
            <Input
              value={allowedViewRoles}
              onChange={(e) => setAllowedViewRoles(e.target.value)}
              className="font-mono text-xs"
            />
          </div>
          <div className="space-y-1">
            <label className="block text-xs font-medium text-fg-2">
              {t('admin.navigationFields.fields.editRolesLabel')}
            </label>
            <Input
              value={allowedEditRoles}
              onChange={(e) => setAllowedEditRoles(e.target.value)}
              className="font-mono text-xs"
            />
          </div>
        </div>

        <div className="space-y-1">
          <label className="block text-xs font-medium text-fg-2">
            {t('admin.navigationFields.fields.reasonLabel')}
          </label>
          <Input value={reason} onChange={(e) => setReason(e.target.value)} />
        </div>
      </div>

      <div className="flex items-center justify-end gap-2 border-t border-border px-6 py-4">
        <Button type="button" variant="ghost" onClick={onClose}>
          {t('admin.navigationFields.actions.cancel')}
        </Button>
        <Button type="submit" variant="primary" disabled={isPending}>
          {isPending
            ? t('admin.navigationFields.actions.saving')
            : t('admin.navigationFields.actions.save')}
        </Button>
      </div>
    </form>
  );
};

export const CustomFieldDefinitionSheet: React.FC<{
  field: CustomFieldDefinitionItem | null;
  mode: 'create' | 'edit' | null;
  entities: readonly ExtensibleEntityItem[];
  defaultEntityCode: string;
  onClose: () => void;
  onSaved: () => void;
}> = ({ field, mode, entities, defaultEntityCode, onClose, onSaved }) => {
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
            <SlidersHorizontal className="size-4 text-primary" />
            <SheetTitle className="text-base font-semibold text-fg">
              {mode === 'edit'
                ? t('admin.navigationFields.fields.sheetEditTitle')
                : t('admin.navigationFields.fields.sheetCreateTitle')}
            </SheetTitle>
          </div>
          <SheetDescription className="mt-0.5 font-mono text-xs text-muted">
            {field ? `${field.entityCode}.${field.fieldKey}` : ''}
          </SheetDescription>
        </div>
        {open && (
          <CustomFieldFormBody
            key={field ? `${field.id}-${field.updatedAt}` : '__create__'}
            initial={mode === 'edit' ? field : null}
            entities={entities}
            defaultEntityCode={defaultEntityCode}
            onClose={onClose}
            onSaved={onSaved}
          />
        )}
      </SheetContent>
    </Sheet>
  );
};

interface EditableOptionRow {
  optionCode: string;
  label: string;
  isDefault: boolean;
  status: number;
}

const OptionsDialogBody: React.FC<{
  field: CustomFieldDefinitionItem;
  onClose: () => void;
  onSaved: () => void;
}> = ({ field, onClose, onSaved }) => {
  const { t } = useLocale();
  const [rows, setRows] = useState<EditableOptionRow[]>(() =>
    field.options.length > 0
      ? field.options.map((o) => ({
          optionCode: o.optionCode,
          label: o.label,
          isDefault: o.isDefault,
          status: o.status,
        }))
      : [{ optionCode: 'OPT_1', label: '', isDefault: true, status: 1 }],
  );
  const [reason, setReason] = useState('');

  const { mutate: saveOptions, isPending } = useAppMutation({
    mutationFn: () =>
      adminNavigationFieldsApi.upsertOptions(field.id, {
        options: rows.map((row, idx) => ({
          optionCode: row.optionCode.trim(),
          label: row.label.trim(),
          sortOrder: idx + 1,
          isDefault: row.isDefault,
          status: row.status,
        })),
        reason: reason.trim() || null,
      }),
    success: false,
    onSuccess: (updated) => {
      toast.success(t('admin.navigationFields.toast.optionsSaved', { key: updated.fieldKey }));
      onSaved();
      onClose();
    },
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const valid = rows.filter((r) => r.optionCode.trim() && r.label.trim());
    if (valid.length === 0 || valid.length !== rows.length) {
      toast.error(t('admin.navigationFields.fields.optionsEmptyError'));
      return;
    }
    saveOptions(undefined);
  };

  const moveRow = (index: number, delta: -1 | 1) => {
    const target = index + delta;
    if (target < 0 || target >= rows.length) return;
    const next = [...rows];
    const current = next[index];
    const swap = next[target];
    if (!current || !swap) return;
    next[index] = swap;
    next[target] = current;
    setRows(next);
  };

  return (
    <form onSubmit={handleSubmit}>
      <DialogBody className="max-h-[60vh] space-y-2.5 overflow-y-auto">
        {rows.map((row, idx) => (
          <div
            key={idx}
            className="flex flex-wrap items-center gap-2 rounded-xl border border-border bg-bg p-2.5"
          >
            <Input
              value={row.optionCode}
              onChange={(e) =>
                setRows((prev) =>
                  prev.map((item, i) =>
                    i === idx ? { ...item, optionCode: e.target.value } : item,
                  ),
                )
              }
              placeholder={t('admin.navigationFields.fields.optionCodePlaceholder')}
              className="h-8 w-32 font-mono text-xs"
            />
            <Input
              value={row.label}
              onChange={(e) =>
                setRows((prev) =>
                  prev.map((item, i) => (i === idx ? { ...item, label: e.target.value } : item)),
                )
              }
              placeholder={t('admin.navigationFields.fields.optionLabelPlaceholder')}
              className="h-8 min-w-40 flex-1 text-xs"
            />
            <label className="inline-flex items-center gap-1.5 text-2xs text-fg-2">
              <Switch
                checked={row.isDefault}
                onCheckedChange={(checked) =>
                  setRows((prev) =>
                    prev.map((item, i) => ({
                      ...item,
                      isDefault: i === idx ? checked : checked ? false : item.isDefault,
                    })),
                  )
                }
              />
              <span>{t('admin.navigationFields.fields.optionDefaultLabel')}</span>
            </label>
            <div className="flex items-center gap-0.5">
              <Hint content={t('admin.navigationFields.actions.moveUp')}>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-xs"
                  disabled={idx === 0}
                  aria-label={t('admin.navigationFields.actions.moveUp')}
                  onClick={() => moveRow(idx, -1)}
                >
                  <ArrowUp />
                </Button>
              </Hint>
              <Hint content={t('admin.navigationFields.actions.moveDown')}>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-xs"
                  disabled={idx === rows.length - 1}
                  aria-label={t('admin.navigationFields.actions.moveDown')}
                  onClick={() => moveRow(idx, 1)}
                >
                  <ArrowDown />
                </Button>
              </Hint>
              <Hint content={t('admin.navigationFields.actions.removeOption')}>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-xs"
                  disabled={rows.length <= 1}
                  aria-label={t('admin.navigationFields.actions.removeOption')}
                  onClick={() => setRows((prev) => prev.filter((_, i) => i !== idx))}
                >
                  <Trash2 />
                </Button>
              </Hint>
            </div>
          </div>
        ))}

        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() =>
            setRows((prev) => [
              ...prev,
              {
                optionCode: `OPT_${prev.length + 1}`,
                label: '',
                isDefault: false,
                status: 1,
              },
            ])
          }
        >
          <Plus />
          <span>{t('admin.navigationFields.actions.addOption')}</span>
        </Button>

        <div className="space-y-1 pt-1">
          <label className="block text-xs font-medium text-fg-2">
            {t('admin.navigationFields.fields.reasonLabel')}
          </label>
          <Input value={reason} onChange={(e) => setReason(e.target.value)} />
        </div>
      </DialogBody>
      <DialogFooter>
        <Button type="button" variant="ghost" onClick={onClose}>
          {t('admin.navigationFields.actions.cancel')}
        </Button>
        <Button type="submit" variant="primary" disabled={isPending}>
          {isPending
            ? t('admin.navigationFields.actions.saving')
            : t('admin.navigationFields.actions.save')}
        </Button>
      </DialogFooter>
    </form>
  );
};

export const CustomFieldOptionsDialog: React.FC<{
  field: CustomFieldDefinitionItem | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSaved: () => void;
}> = ({ field, open, onOpenChange, onSaved }) => {
  const { t } = useLocale();

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-xl bg-panel">
        <DialogHeader>
          <div className="flex items-center gap-2">
            <ListChecks className="size-4 text-primary" />
            <DialogTitle>{t('admin.navigationFields.fields.optionsTitle')}</DialogTitle>
          </div>
          <DialogDescription>
            {t('admin.navigationFields.fields.optionsDesc', { key: field?.fieldKey ?? '' })}
          </DialogDescription>
        </DialogHeader>
        {open && field && (
          <OptionsDialogBody
            key={`${field.id}-${field.updatedAt}`}
            field={field}
            onClose={() => onOpenChange(false)}
            onSaved={onSaved}
          />
        )}
      </DialogContent>
    </Dialog>
  );
};

export const CustomFieldHistoryDrawer: React.FC<{
  field: CustomFieldDefinitionItem | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}> = ({ field, open, onOpenChange }) => {
  const { t } = useLocale();
  const { data: records } = useLiveQuery(
    ['admin', 'custom-fields', 'def-history', field?.id ?? 0],
    () => adminNavigationFieldsApi.listDefinitionHistories(field!.id, { limit: 50 }),
    { enabled: open && field !== null, keepPrevious: false },
  );

  const list = records ?? [];

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent className="flex w-full flex-col gap-0 bg-panel p-0 sm:max-w-[600px]">
        <div className="border-b border-border px-6 py-4 pr-12">
          <div className="flex items-center gap-2">
            <History className="size-4 text-primary" />
            <SheetTitle className="text-base font-semibold text-fg">
              {field?.name ?? t('admin.navigationFields.fields.historyTitle')}
            </SheetTitle>
          </div>
          <SheetDescription className="mt-0.5 font-mono text-xs text-muted">
            {field ? `${field.entityCode}.${field.fieldKey}` : ''}
          </SheetDescription>
        </div>
        <div className="flex-1 space-y-2.5 overflow-y-auto px-6 py-5 text-xs">
          {list.length === 0 ? (
            <div className="py-12 text-center text-muted">
              {t('admin.navigationFields.fields.emptyHistory')}
            </div>
          ) : (
            list.map((rec) => (
              <div
                key={rec.id}
                className="space-y-1.5 rounded-xl border border-border bg-bg p-3.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <Badge size="xs">{rec.actionType}</Badge>
                  <RelativeTime value={rec.createdAt} className="text-2xs text-muted" />
                </div>
                <div className="rounded bg-panel px-2.5 py-1.5 font-mono text-2xs text-fg-2">
                  {rec.changedFields.length > 0 ? rec.changedFields.join(', ') : rec.actionType}
                </div>
                <div className="text-2xs text-muted">
                  {`${rec.actorUserId ? `#${rec.actorUserId}` : '—'}${rec.reason ? ` · ${rec.reason}` : ''}`}
                </div>
              </div>
            ))
          )}
        </div>
      </SheetContent>
    </Sheet>
  );
};
