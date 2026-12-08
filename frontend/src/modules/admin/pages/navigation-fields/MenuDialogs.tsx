import React, { useState } from 'react';
import { Navigation } from 'lucide-react';
import { toast } from 'sonner';
import { useAppMutation } from '@core/data';
import { useLocale } from '@core/i18n/index';
import {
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
import {
  adminNavigationFieldsApi,
  type MenuSummary,
} from '../../services/admin-navigation-fields.api';
import {
  MENU_CODE_REGEX,
  MENU_POSITIONS,
  MENU_TYPES,
  NO_PARENT,
} from './nav-fields-helpers';

const MenuFormBody: React.FC<{
  initial: MenuSummary | null;
  allMenus: readonly MenuSummary[];
  onClose: () => void;
  onSaved: () => void;
}> = ({ initial, allMenus, onClose, onSaved }) => {
  const { t } = useLocale();
  const isEdit = initial !== null;

  const [code, setCode] = useState(initial?.code ?? '');
  const [moduleName, setModuleName] = useState(initial?.module ?? 'core');
  const [name, setName] = useState(initial?.name ?? '');
  const [position, setPosition] = useState<string>(initial?.position ?? 'SIDEBAR');
  const [menuType, setMenuType] = useState<number>(initial?.type ?? 2);
  const [parentCode, setParentCode] = useState<string>(initial?.parentCode ?? NO_PARENT);
  const [link, setLink] = useState(initial?.link ?? '');
  const [linkApi, setLinkApi] = useState(initial?.linkApi ?? '');
  const [permKey, setPermKey] = useState(initial?.key ?? '');
  const [icon, setIcon] = useState(initial?.icon ?? '');
  const [numOrder, setNumOrder] = useState<number>(initial?.numOrder ?? 10);
  const [isActive, setIsActive] = useState<boolean>(initial ? initial.status === 1 : true);
  const [reason, setReason] = useState('');

  const { mutate: saveMenu, isPending } = useAppMutation({
    mutationFn: () => {
      const resolvedParent = parentCode === NO_PARENT ? null : parentCode;
      if (isEdit) {
        return adminNavigationFieldsApi.updateMenu(initial.code, {
          name: name.trim(),
          position,
          type: menuType,
          parentCode: resolvedParent,
          link: link.trim() || null,
          linkApi: linkApi.trim() || null,
          key: permKey.trim() || null,
          icon: icon.trim() || null,
          numOrder,
          status: isActive ? 1 : 0,
          reason: reason.trim() || null,
        });
      }
      return adminNavigationFieldsApi.createMenu({
        code: code.trim(),
        module: moduleName.trim() || 'core',
        name: name.trim(),
        position,
        type: menuType,
        parentCode: resolvedParent,
        link: link.trim() || null,
        linkApi: linkApi.trim() || null,
        key: permKey.trim() || null,
        icon: icon.trim() || null,
        numOrder,
        status: isActive ? 1 : 0,
        reason: reason.trim() || null,
      });
    },
    success: false,
    onSuccess: (saved) => {
      toast.success(
        t(
          isEdit
            ? 'admin.navigationFields.toast.menuUpdated'
            : 'admin.navigationFields.toast.menuCreated',
          { code: saved.code },
        ),
      );
      onSaved();
      onClose();
    },
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!isEdit && !MENU_CODE_REGEX.test(code.trim())) {
      toast.error(t('admin.navigationFields.menus.invalidCode'));
      return;
    }
    if (!name.trim()) {
      toast.error(t('admin.navigationFields.menus.invalidName'));
      return;
    }
    saveMenu(undefined);
  };

  const parentCandidates = allMenus.filter(
    (item) => item.code !== initial?.code && item.position === position,
  );

  return (
    <form onSubmit={handleSubmit} className="flex flex-1 flex-col overflow-hidden">
      <div className="flex-1 space-y-4 overflow-y-auto px-6 py-5 text-xs">
        {!isEdit && (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="space-y-1">
              <label className="block text-xs font-medium text-fg-2">
                {t('admin.navigationFields.menus.codeLabel')}
              </label>
              <Input
                required
                value={code}
                onChange={(e) => setCode(e.target.value)}
                placeholder={t('admin.navigationFields.menus.codePlaceholder')}
                className="font-mono text-xs"
              />
            </div>
            <div className="space-y-1">
              <label className="block text-xs font-medium text-fg-2">
                {t('admin.navigationFields.menus.moduleLabel')}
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
            {t('admin.navigationFields.menus.nameLabel')}
          </label>
          <Input required value={name} onChange={(e) => setName(e.target.value)} />
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div className="space-y-1">
            <label className="block text-xs font-medium text-fg-2">
              {t('admin.navigationFields.menus.positionLabel')}
            </label>
            <Select value={position} onValueChange={setPosition}>
              <SelectTrigger className="h-9 w-full text-xs">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {MENU_POSITIONS.map((pos) => (
                  <SelectItem key={pos} value={pos}>
                    {t(`admin.navigationFields.menus.positions.${pos}`)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1">
            <label className="block text-xs font-medium text-fg-2">
              {t('admin.navigationFields.menus.typeLabel')}
            </label>
            <Select value={String(menuType)} onValueChange={(v) => setMenuType(Number(v))}>
              <SelectTrigger className="h-9 w-full text-xs">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {MENU_TYPES.map((mt) => (
                  <SelectItem key={mt.code} value={String(mt.code)}>
                    {t(`admin.navigationFields.menus.types.${mt.name}`)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>

        <div className="space-y-1">
          <label className="block text-xs font-medium text-fg-2">
            {t('admin.navigationFields.menus.parentLabel')}
          </label>
          <Select value={parentCode} onValueChange={setParentCode}>
            <SelectTrigger className="h-9 w-full text-xs">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={NO_PARENT}>
                {t('admin.navigationFields.menus.noParent')}
              </SelectItem>
              {parentCandidates.map((cand) => (
                <SelectItem key={cand.code} value={cand.code}>
                  {`${cand.name} (${cand.code})`}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div className="space-y-1">
            <label className="block text-xs font-medium text-fg-2">
              {t('admin.navigationFields.menus.linkLabel')}
            </label>
            <Input
              value={link}
              onChange={(e) => setLink(e.target.value)}
              className="font-mono text-xs"
            />
          </div>
          <div className="space-y-1">
            <label className="block text-xs font-medium text-fg-2">
              {t('admin.navigationFields.menus.linkApiLabel')}
            </label>
            <Input
              value={linkApi}
              onChange={(e) => setLinkApi(e.target.value)}
              className="font-mono text-xs"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div className="space-y-1">
            <label className="block text-xs font-medium text-fg-2">
              {t('admin.navigationFields.menus.keyLabel')}
            </label>
            <Input
              value={permKey}
              onChange={(e) => setPermKey(e.target.value)}
              className="font-mono text-xs"
            />
          </div>
          <div className="space-y-1">
            <label className="block text-xs font-medium text-fg-2">
              {t('admin.navigationFields.menus.iconLabel')}
            </label>
            <Input
              value={icon}
              onChange={(e) => setIcon(e.target.value)}
              className="font-mono text-xs"
            />
          </div>
          <div className="space-y-1">
            <label className="block text-xs font-medium text-fg-2">
              {t('admin.navigationFields.menus.orderLabel')}
            </label>
            <Input
              type="number"
              value={numOrder}
              onChange={(e) => setNumOrder(Number(e.target.value) || 0)}
            />
          </div>
        </div>

        <div className="flex items-center justify-between rounded-xl border border-border bg-bg px-3.5 py-2.5">
          <span className="font-medium text-fg-2">
            {t('admin.navigationFields.menus.activeSwitch')}
          </span>
          <Switch checked={isActive} onCheckedChange={setIsActive} />
        </div>

        <div className="space-y-1">
          <label className="block text-xs font-medium text-fg-2">
            {t('admin.navigationFields.menus.reasonLabel')}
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

export const MenuFormSheet: React.FC<{
  menu: MenuSummary | null;
  mode: 'create' | 'edit' | null;
  allMenus: readonly MenuSummary[];
  onClose: () => void;
  onSaved: () => void;
}> = ({ menu, mode, allMenus, onClose, onSaved }) => {
  const { t } = useLocale();
  const open = mode !== null;

  return (
    <Sheet
      open={open}
      onOpenChange={(next) => {
        if (!next) onClose();
      }}
    >
      <SheetContent className="flex w-full flex-col gap-0 bg-panel p-0 sm:max-w-[580px]">
        <div className="border-b border-border px-6 py-4 pr-12">
          <div className="flex items-center gap-2">
            <Navigation className="size-4 text-primary" />
            <SheetTitle className="text-base font-semibold text-fg">
              {mode === 'edit'
                ? t('admin.navigationFields.menus.sheetEditTitle')
                : t('admin.navigationFields.menus.sheetCreateTitle')}
            </SheetTitle>
          </div>
          <SheetDescription className="mt-0.5 font-mono text-xs text-muted">
            {menu?.code ?? ''}
          </SheetDescription>
        </div>
        {open && (
          <MenuFormBody
            key={menu ? `${menu.code}-${menu.updatedAt}` : '__create__'}
            initial={mode === 'edit' ? menu : null}
            allMenus={allMenus}
            onClose={onClose}
            onSaved={onSaved}
          />
        )}
      </SheetContent>
    </Sheet>
  );
};
