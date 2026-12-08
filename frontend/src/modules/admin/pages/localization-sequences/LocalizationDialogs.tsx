import React, { useState } from 'react';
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
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Switch,
} from '@core/ui/primitives';
import {
  adminLocalizationSequencesApi,
  type I18nLocaleSummary,
  type I18nTimezoneSummary,
  type I18nTranslationSummary,
} from '../../services/admin-localization-sequences.api';
import { LOCALE_CODE_REGEX, parseUtcOffsetMinutes } from './loc-seq-helpers';

const LocaleFormBody: React.FC<{
  initial: I18nLocaleSummary | null;
  onClose: () => void;
  onSaved: () => void;
}> = ({ initial, onClose, onSaved }) => {
  const { t } = useLocale();
  const isEdit = initial !== null;

  const [code, setCode] = useState(initial?.code ?? '');
  const [bcp47Tag, setBcp47Tag] = useState(initial?.bcp47Tag ?? '');
  const [name, setName] = useState(initial?.name ?? '');
  const [nativeName, setNativeName] = useState(initial?.nativeName ?? '');
  const [direction, setDirection] = useState<'ltr' | 'rtl'>(initial?.direction ?? 'ltr');
  const [dateFormat, setDateFormat] = useState(initial?.dateFormat ?? 'dd/MM/yyyy');
  const [datetimeFormat, setDatetimeFormat] = useState(
    initial?.datetimeFormat ?? 'dd/MM/yyyy HH:mm:ss',
  );
  const [currencyCode, setCurrencyCode] = useState(initial?.currencyCode ?? 'VND');
  const [decimalSep, setDecimalSep] = useState(initial?.numberDecimalSeparator ?? ',');
  const [groupSep, setGroupSep] = useState(initial?.numberGroupSeparator ?? '.');
  const [isDefault, setIsDefault] = useState(initial?.isDefault ?? false);

  const { mutate: saveLocale, isPending } = useAppMutation({
    mutationFn: () => {
      if (isEdit) {
        return adminLocalizationSequencesApi.updateLocale(initial.code, {
          bcp47Tag: bcp47Tag.trim() || undefined,
          name: name.trim(),
          nativeName: nativeName.trim(),
          direction,
          dateFormat: dateFormat.trim() || 'dd/MM/yyyy',
          datetimeFormat: datetimeFormat.trim() || 'dd/MM/yyyy HH:mm:ss',
          currencyCode: currencyCode.trim() || 'VND',
          numberDecimalSeparator: decimalSep || ',',
          numberGroupSeparator: groupSep || '.',
          isDefault,
        });
      }
      return adminLocalizationSequencesApi.createLocale({
        code: code.trim(),
        bcp47Tag: bcp47Tag.trim() || code.trim(),
        name: name.trim(),
        nativeName: nativeName.trim(),
        direction,
        dateFormat: dateFormat.trim() || 'dd/MM/yyyy',
        datetimeFormat: datetimeFormat.trim() || 'dd/MM/yyyy HH:mm:ss',
        currencyCode: currencyCode.trim() || 'VND',
        numberDecimalSeparator: decimalSep || ',',
        numberGroupSeparator: groupSep || '.',
        isDefault,
      });
    },
    success: false,
    onSuccess: (saved) => {
      toast.success(
        t(
          isEdit
            ? 'admin.localizationSequences.toast.localeUpdated'
            : 'admin.localizationSequences.toast.localeCreated',
          { code: saved.code },
        ),
      );
      onSaved();
      onClose();
    },
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!isEdit && !LOCALE_CODE_REGEX.test(code.trim())) {
      toast.error(t('admin.localizationSequences.locales.invalidCode'));
      return;
    }
    if (name.trim().length < 2 || nativeName.trim().length < 1) {
      toast.error(t('admin.localizationSequences.locales.invalidText'));
      return;
    }
    saveLocale(undefined);
  };

  return (
    <form onSubmit={handleSubmit}>
      <DialogBody className="max-h-[65vh] space-y-3 overflow-y-auto">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div className="space-y-1">
            <label className="block text-xs font-medium text-fg-2">
              {t('admin.localizationSequences.locales.codeLabel')}
            </label>
            <Input
              required
              disabled={isEdit}
              value={code}
              onChange={(e) => setCode(e.target.value)}
              className="font-mono text-xs"
            />
          </div>
          <div className="space-y-1">
            <label className="block text-xs font-medium text-fg-2">
              {t('admin.localizationSequences.locales.bcp47Label')}
            </label>
            <Input
              value={bcp47Tag}
              onChange={(e) => setBcp47Tag(e.target.value)}
              className="font-mono text-xs"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div className="space-y-1">
            <label className="block text-xs font-medium text-fg-2">
              {t('admin.localizationSequences.locales.nameLabel')}
            </label>
            <Input required value={name} onChange={(e) => setName(e.target.value)} />
          </div>
          <div className="space-y-1">
            <label className="block text-xs font-medium text-fg-2">
              {t('admin.localizationSequences.locales.nativeNameLabel')}
            </label>
            <Input required value={nativeName} onChange={(e) => setNativeName(e.target.value)} />
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div className="space-y-1">
            <label className="block text-xs font-medium text-fg-2">
              {t('admin.localizationSequences.locales.directionLabel')}
            </label>
            <Select value={direction} onValueChange={(v) => setDirection(v as 'ltr' | 'rtl')}>
              <SelectTrigger className="h-9 w-full text-xs">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="ltr">
                  {t('admin.localizationSequences.locales.directionLtr')}
                </SelectItem>
                <SelectItem value="rtl">
                  {t('admin.localizationSequences.locales.directionRtl')}
                </SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1">
            <label className="block text-xs font-medium text-fg-2">
              {t('admin.localizationSequences.locales.currencyLabel')}
            </label>
            <Input
              value={currencyCode}
              onChange={(e) => setCurrencyCode(e.target.value)}
              className="font-mono text-xs"
            />
          </div>
          <div className="space-y-1">
            <label className="block text-xs font-medium text-fg-2">
              {t('admin.localizationSequences.locales.dateFormatLabel')}
            </label>
            <Input
              value={dateFormat}
              onChange={(e) => setDateFormat(e.target.value)}
              className="font-mono text-xs"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div className="space-y-1 sm:col-span-1">
            <label className="block text-xs font-medium text-fg-2">
              {t('admin.localizationSequences.locales.decimalSepLabel')}
            </label>
            <Input
              value={decimalSep}
              onChange={(e) => setDecimalSep(e.target.value)}
              className="font-mono text-xs"
            />
          </div>
          <div className="space-y-1 sm:col-span-1">
            <label className="block text-xs font-medium text-fg-2">
              {t('admin.localizationSequences.locales.groupSepLabel')}
            </label>
            <Input
              value={groupSep}
              onChange={(e) => setGroupSep(e.target.value)}
              className="font-mono text-xs"
            />
          </div>
          <div className="space-y-1 sm:col-span-1">
            <label className="block text-xs font-medium text-fg-2">
              {t('admin.localizationSequences.locales.datetimeFormatLabel')}
            </label>
            <Input
              value={datetimeFormat}
              onChange={(e) => setDatetimeFormat(e.target.value)}
              className="font-mono text-xs"
            />
          </div>
        </div>

        <div className="flex items-center justify-between rounded-xl border border-border bg-bg px-3 py-2 text-xs">
          <span className="font-medium text-fg-2">
            {t('admin.localizationSequences.locales.defaultSwitch')}
          </span>
          <Switch checked={isDefault} onCheckedChange={setIsDefault} />
        </div>
      </DialogBody>
      <DialogFooter>
        <Button type="button" variant="ghost" onClick={onClose}>
          {t('admin.localizationSequences.actions.cancel')}
        </Button>
        <Button type="submit" variant="primary" disabled={isPending}>
          {isPending
            ? t('admin.localizationSequences.actions.saving')
            : t('admin.localizationSequences.actions.save')}
        </Button>
      </DialogFooter>
    </form>
  );
};

export const LocaleFormDialog: React.FC<{
  localeItem: I18nLocaleSummary | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSaved: () => void;
}> = ({ localeItem, open, onOpenChange, onSaved }) => {
  const { t } = useLocale();

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg bg-panel">
        <DialogHeader>
          <DialogTitle>
            {localeItem
              ? t('admin.localizationSequences.locales.dialogEditTitle')
              : t('admin.localizationSequences.locales.dialogCreateTitle')}
          </DialogTitle>
          <DialogDescription>{t('admin.localizationSequences.locales.dialogDesc')}</DialogDescription>
        </DialogHeader>
        {open && (
          <LocaleFormBody
            key={localeItem ? localeItem.code : '__create__'}
            initial={localeItem}
            onClose={() => onOpenChange(false)}
            onSaved={onSaved}
          />
        )}
      </DialogContent>
    </Dialog>
  );
};

const TimezoneFormBody: React.FC<{
  initial: I18nTimezoneSummary | null;
  onClose: () => void;
  onSaved: () => void;
}> = ({ initial, onClose, onSaved }) => {
  const { t } = useLocale();
  const isEdit = initial !== null;

  const [code, setCode] = useState(initial?.code ?? '');
  const [name, setName] = useState(initial?.name ?? '');
  const [utcOffset, setUtcOffset] = useState(initial?.utcOffset ?? '+07:00');
  const [region, setRegion] = useState(initial?.region ?? 'Asia');
  const [isDefault, setIsDefault] = useState(initial?.isDefault ?? false);

  const { mutate: saveTimezone, isPending } = useAppMutation({
    mutationFn: (offsetMinutes: number) => {
      if (isEdit) {
        return adminLocalizationSequencesApi.updateTimezone(initial.code, {
          name: name.trim(),
          utcOffset: utcOffset.trim(),
          utcOffsetMinutes: offsetMinutes,
          region: region.trim() || 'Asia',
          isDefault,
        });
      }
      return adminLocalizationSequencesApi.createTimezone({
        code: code.trim(),
        name: name.trim(),
        utcOffset: utcOffset.trim(),
        utcOffsetMinutes: offsetMinutes,
        region: region.trim() || 'Asia',
        isDefault,
      });
    },
    success: false,
    onSuccess: (saved) => {
      toast.success(
        t(
          isEdit
            ? 'admin.localizationSequences.toast.timezoneUpdated'
            : 'admin.localizationSequences.toast.timezoneCreated',
          { code: saved.code },
        ),
      );
      onSaved();
      onClose();
    },
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (code.trim().length < 2 || name.trim().length < 2) {
      toast.error(t('admin.localizationSequences.timezones.invalidText'));
      return;
    }
    const mins = parseUtcOffsetMinutes(utcOffset);
    if (mins === null) {
      toast.error(t('admin.localizationSequences.timezones.invalidOffset'));
      return;
    }
    saveTimezone(mins);
  };

  return (
    <form onSubmit={handleSubmit}>
      <DialogBody className="space-y-3">
        <div className="space-y-1">
          <label className="block text-xs font-medium text-fg-2">
            {t('admin.localizationSequences.timezones.codeLabel')}
          </label>
          <Input
            required
            disabled={isEdit}
            value={code}
            onChange={(e) => setCode(e.target.value)}
            className="font-mono text-xs"
          />
        </div>
        <div className="space-y-1">
          <label className="block text-xs font-medium text-fg-2">
            {t('admin.localizationSequences.timezones.nameLabel')}
          </label>
          <Input required value={name} onChange={(e) => setName(e.target.value)} />
        </div>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div className="space-y-1">
            <label className="block text-xs font-medium text-fg-2">
              {t('admin.localizationSequences.timezones.offsetLabel')}
            </label>
            <Input
              required
              value={utcOffset}
              onChange={(e) => setUtcOffset(e.target.value)}
              className="font-mono text-xs"
            />
          </div>
          <div className="space-y-1">
            <label className="block text-xs font-medium text-fg-2">
              {t('admin.localizationSequences.timezones.regionLabel')}
            </label>
            <Input value={region} onChange={(e) => setRegion(e.target.value)} />
          </div>
        </div>
        <div className="flex items-center justify-between rounded-xl border border-border bg-bg px-3 py-2 text-xs">
          <span className="font-medium text-fg-2">
            {t('admin.localizationSequences.timezones.defaultSwitch')}
          </span>
          <Switch checked={isDefault} onCheckedChange={setIsDefault} />
        </div>
      </DialogBody>
      <DialogFooter>
        <Button type="button" variant="ghost" onClick={onClose}>
          {t('admin.localizationSequences.actions.cancel')}
        </Button>
        <Button type="submit" variant="primary" disabled={isPending}>
          {isPending
            ? t('admin.localizationSequences.actions.saving')
            : t('admin.localizationSequences.actions.save')}
        </Button>
      </DialogFooter>
    </form>
  );
};

export const TimezoneFormDialog: React.FC<{
  timezoneItem: I18nTimezoneSummary | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSaved: () => void;
}> = ({ timezoneItem, open, onOpenChange, onSaved }) => {
  const { t } = useLocale();

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md bg-panel">
        <DialogHeader>
          <DialogTitle>
            {timezoneItem
              ? t('admin.localizationSequences.timezones.dialogEditTitle')
              : t('admin.localizationSequences.timezones.dialogCreateTitle')}
          </DialogTitle>
          <DialogDescription>
            {t('admin.localizationSequences.timezones.dialogDesc')}
          </DialogDescription>
        </DialogHeader>
        {open && (
          <TimezoneFormBody
            key={timezoneItem ? timezoneItem.code : '__create__'}
            initial={timezoneItem}
            onClose={() => onOpenChange(false)}
            onSaved={onSaved}
          />
        )}
      </DialogContent>
    </Dialog>
  );
};

const UpsertTranslationBody: React.FC<{
  initial: I18nTranslationSummary | null;
  locales: readonly I18nLocaleSummary[];
  onClose: () => void;
  onSaved: () => void;
}> = ({ initial, locales, onClose, onSaved }) => {
  const { t } = useLocale();
  const [localeCode, setLocaleCode] = useState(initial?.locale ?? locales[0]?.code ?? 'vi');
  const [namespace, setNamespace] = useState(initial?.namespace ?? 'common');
  const [transKey, setTransKey] = useState(initial?.key ?? '');
  const [value, setValue] = useState(initial?.value ?? '');
  const [description, setDescription] = useState(initial?.description ?? '');

  const { mutate: saveTranslation, isPending } = useAppMutation({
    mutationFn: () =>
      adminLocalizationSequencesApi.upsertTranslation({
        locale: localeCode.trim(),
        namespace: namespace.trim() || 'common',
        key: transKey.trim(),
        value,
        description: description.trim() || null,
      }),
    success: false,
    onSuccess: (saved) => {
      toast.success(
        t('admin.localizationSequences.toast.translationSaved', {
          key: saved.key,
          locale: saved.locale,
        }),
      );
      onSaved();
      onClose();
    },
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!localeCode.trim() || !namespace.trim() || !transKey.trim() || !value.trim()) {
      toast.error(t('admin.localizationSequences.translations.invalidForm'));
      return;
    }
    saveTranslation(undefined);
  };

  return (
    <form onSubmit={handleSubmit}>
      <DialogBody className="space-y-3">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div className="space-y-1">
            <label className="block text-xs font-medium text-fg-2">
              {t('admin.localizationSequences.translations.localeLabel')}
            </label>
            <Input
              required
              value={localeCode}
              onChange={(e) => setLocaleCode(e.target.value)}
              className="font-mono text-xs"
            />
          </div>
          <div className="space-y-1">
            <label className="block text-xs font-medium text-fg-2">
              {t('admin.localizationSequences.translations.namespaceLabel')}
            </label>
            <Input
              required
              value={namespace}
              onChange={(e) => setNamespace(e.target.value)}
              className="font-mono text-xs"
            />
          </div>
        </div>
        <div className="space-y-1">
          <label className="block text-xs font-medium text-fg-2">
            {t('admin.localizationSequences.translations.keyLabel')}
          </label>
          <Input
            required
            value={transKey}
            onChange={(e) => setTransKey(e.target.value)}
            className="font-mono text-xs"
          />
        </div>
        <div className="space-y-1">
          <label className="block text-xs font-medium text-fg-2">
            {t('admin.localizationSequences.translations.valueLabel')}
          </label>
          <Input required value={value} onChange={(e) => setValue(e.target.value)} />
        </div>
        <div className="space-y-1">
          <label className="block text-xs font-medium text-fg-2">
            {t('admin.localizationSequences.translations.descLabel')}
          </label>
          <Input value={description} onChange={(e) => setDescription(e.target.value)} />
        </div>
      </DialogBody>
      <DialogFooter>
        <Button type="button" variant="ghost" onClick={onClose}>
          {t('admin.localizationSequences.actions.cancel')}
        </Button>
        <Button type="submit" variant="primary" disabled={isPending}>
          {isPending
            ? t('admin.localizationSequences.actions.saving')
            : t('admin.localizationSequences.actions.save')}
        </Button>
      </DialogFooter>
    </form>
  );
};

export const UpsertTranslationDialog: React.FC<{
  item: I18nTranslationSummary | null;
  locales: readonly I18nLocaleSummary[];
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSaved: () => void;
}> = ({ item, locales, open, onOpenChange, onSaved }) => {
  const { t } = useLocale();

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg bg-panel">
        <DialogHeader>
          <DialogTitle>{t('admin.localizationSequences.translations.dialogTitle')}</DialogTitle>
          <DialogDescription>
            {t('admin.localizationSequences.translations.dialogDesc')}
          </DialogDescription>
        </DialogHeader>
        {open && (
          <UpsertTranslationBody
            key={item ? `${item.locale}-${item.namespace}-${item.key}` : '__create__'}
            initial={item}
            locales={locales}
            onClose={() => onOpenChange(false)}
            onSaved={onSaved}
          />
        )}
      </DialogContent>
    </Dialog>
  );
};
