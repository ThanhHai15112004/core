import React, { memo, useCallback, useDeferredValue, useEffect, useMemo, useState } from 'react';
import { CircleAlert, RotateCcw, Save, SlidersHorizontal } from 'lucide-react';
import { toast } from 'sonner';
import { useLocale } from '@core/i18n/index';
import { cn } from '@core/lib/cn';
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
} from '@core/ui/primitives';
import { CopyButton, PanelState, SearchInput } from '@core/ui/blocks';
import type {
  DynamicSettingGroupDto,
  DynamicSettingItemDto,
} from '../../types/system-ops.types';

type BulkSaveResult = Promise<unknown>;

interface DynamicSettingsTabProps {
  settings: DynamicSettingItemDto[] | undefined;
  groups: DynamicSettingGroupDto[] | undefined;
  loading: boolean;
  error: unknown;
  onRetry: () => void;
  saving: boolean;
  onBulkSave: (items: Array<{ key: string; value: unknown }>) => BulkSaveResult;
}

const MAX_SEARCH_ROWS = 40;

function toInputDraft(item: DynamicSettingItemDto): string {
  if (item.isSensitive) return '';
  if (item.value === null || item.value === undefined) return '';
  if (item.valueTypeName === 'JSON') {
    if (typeof item.value === 'string') return item.value;
    try {
      return JSON.stringify(item.value, null, 2);
    } catch {
      return String(item.value);
    }
  }
  return String(item.value);
}

function getEnumOptions(item: DynamicSettingItemDto): Array<string | number> {
  const raw = item.validationRules?.['enumOptions'];
  if (!Array.isArray(raw)) return [];
  return raw.filter((v): v is string | number => typeof v === 'string' || typeof v === 'number');
}

function valuesEqual(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (typeof a === 'object' || typeof b === 'object') {
    try {
      return JSON.stringify(a) === JSON.stringify(b);
    } catch {
      return false;
    }
  }
  return String(a ?? '') === String(b ?? '');
}

interface SettingRowProps {
  item: DynamicSettingItemDto;
  draftValue: unknown;
  isDirty: boolean;
  fieldError?: string;
  groupLabel?: string;
  saving: boolean;
  onChange: (item: DynamicSettingItemDto, next: unknown) => void;
  onRevert: (key: string) => void;
}

const SettingRow = memo<SettingRowProps>(
  ({ item, draftValue, isDirty, fieldError, groupLabel, saving, onChange, onRevert }) => {
    const { t } = useLocale();
    const isBoolean = item.valueTypeName === 'BOOLEAN';
    const enumOptions = useMemo(() => getEnumOptions(item), [item]);
    const currentString = isDirty ? String(draftValue ?? '') : toInputDraft(item);

    return (
      <div
        className={cn(
          'flex flex-col justify-between gap-3 px-4 py-3 transition-colors sm:flex-row sm:items-center',
          isDirty && 'bg-primary-subtle/35',
        )}
      >
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-sm font-semibold text-fg">{item.name}</span>
            {item.description && (
              <Hint content={item.description}>
                <span className="inline-flex cursor-help items-center text-muted transition-colors hover:text-info-fg">
                  <CircleAlert className="size-3.5" />
                </span>
              </Hint>
            )}
            {groupLabel && (
              <Badge tone="unknown" size="xs">
                {groupLabel}
              </Badge>
            )}
            {isDirty && (
              <Badge tone="info" size="xs">
                {t('mon.security.dynamic.unsavedBadge')}
              </Badge>
            )}
          </div>
          <div className="group/key mt-1 flex items-center gap-1.5">
            <span className="truncate font-mono text-2xs text-muted">{item.key}</span>
            <span className="opacity-0 transition-opacity group-hover/key:opacity-100">
              <CopyButton value={item.key} />
            </span>
          </div>
        </div>

        <div className="flex w-full shrink-0 flex-col items-stretch gap-1 sm:w-64 sm:items-end">
          <div className="flex w-full items-center justify-end gap-1.5">
            {isBoolean ? (
              <div className="flex items-center gap-2.5">
                <Switch
                  checked={Boolean(isDirty ? draftValue : item.value)}
                  disabled={saving}
                  onCheckedChange={(checked) => onChange(item, checked)}
                />
                <span className="w-10 text-right text-xs font-medium text-fg-2">
                  {t(
                    (isDirty ? draftValue : item.value)
                      ? 'mon.security.dynamic.boolOn'
                      : 'mon.security.dynamic.boolOff',
                  )}
                </span>
              </div>
            ) : enumOptions.length > 0 ? (
              <Select
                value={currentString}
                disabled={saving}
                onValueChange={(val) => onChange(item, val)}
              >
                <SelectTrigger className="h-9 w-full border-border-strong bg-panel-2 text-sm">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {enumOptions.map((opt) => (
                    <SelectItem key={String(opt)} value={String(opt)}>
                      {String(opt)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            ) : item.valueTypeName === 'JSON' ? (
              <textarea
                value={currentString}
                disabled={saving}
                onChange={(e) => onChange(item, e.target.value)}
                rows={2}
                spellCheck={false}
                className={cn(
                  'w-full rounded-lg border bg-panel-2 px-3 py-2 font-mono text-sm text-fg transition-colors hover:border-primary/60 focus-visible:border-primary focus-visible:outline-none',
                  fieldError ? 'border-crit-border' : 'border-border-strong',
                )}
              />
            ) : (
              <Input
                type={
                  item.isSensitive
                    ? 'password'
                    : item.valueTypeName === 'NUMBER'
                      ? 'number'
                      : 'text'
                }
                value={currentString}
                disabled={saving}
                placeholder={
                  item.isSensitive && item.hasValue
                    ? t('mon.security.dynamic.sensitiveKeepHint')
                    : item.isSensitive
                      ? t('mon.security.dynamic.sensitivePlaceholder')
                      : undefined
                }
                onChange={(e) => onChange(item, e.target.value)}
                className={cn(
                  'h-9 w-full border-border-strong bg-panel-2 font-mono text-sm',
                  fieldError && 'border-crit-border',
                )}
              />
            )}

            {isDirty && (
              <button
                type="button"
                aria-label={t('mon.security.dynamic.revertFieldAria')}
                title={t('mon.security.dynamic.revertFieldAria')}
                disabled={saving}
                onClick={() => onRevert(item.key)}
                className="flex size-8 shrink-0 items-center justify-center rounded-lg text-muted transition-colors hover:bg-panel-2 hover:text-fg disabled:opacity-50"
              >
                <RotateCcw className="size-3.5" />
              </button>
            )}
          </div>

          {fieldError && <span className="text-2xs text-crit-fg">{fieldError}</span>}
        </div>
      </div>
    );
  },
);
SettingRow.displayName = 'SettingRow';

export const DynamicSettingsTab: React.FC<DynamicSettingsTabProps> = ({
  settings,
  groups,
  loading,
  error,
  onRetry,
  saving,
  onBulkSave,
}) => {
  const { t } = useLocale();
  const [search, setSearch] = useState('');
  const deferredSearch = useDeferredValue(search);
  const [activeGroup, setActiveGroup] = useState<string>('');
  const [dirtyMap, setDirtyMap] = useState<Record<string, unknown>>({});
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  const list = useMemo(() => settings ?? [], [settings]);

  const groupMetaMap = useMemo(() => {
    const map = new Map<string, DynamicSettingGroupDto>();
    for (const g of groups ?? []) map.set(g.code, g);
    return map;
  }, [groups]);

  // Danh sách nhóm sắp xếp theo sortOrder từ BE
  const groupList = useMemo(() => {
    const counts = new Map<string, number>();
    for (const item of list) {
      counts.set(item.groupCode, (counts.get(item.groupCode) ?? 0) + 1);
    }

    const codes = new Set<string>([...(groups ?? []).map((g) => g.code), ...counts.keys()]);
    return [...codes]
      .map((code) => {
        const meta = groupMetaMap.get(code);
        return {
          code,
          name: meta?.name ?? code,
          description: meta?.description ?? null,
          sortOrder: meta?.sortOrder ?? 9999,
          count: counts.get(code) ?? meta?.settingCount ?? 0,
        };
      })
      .filter((g) => g.count > 0)
      .sort((a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name));
  }, [groups, groupMetaMap, list]);

  // Tự chọn nhóm đầu tiên nếu chưa chọn hoặc nhóm cũ không còn
  useEffect(() => {
    if (groupList.length === 0) return;
    if (!activeGroup || !groupList.some((g) => g.code === activeGroup)) {
      setActiveGroup(groupList[0]!.code);
    }
  }, [groupList, activeGroup]);

  const settingByKey = useMemo(() => {
    const map = new Map<string, DynamicSettingItemDto>();
    for (const item of list) map.set(item.key, item);
    return map;
  }, [list]);

  // Đánh dấu nhóm nào đang có trường chưa lưu
  const dirtyGroups = useMemo(() => {
    const set = new Set<string>();
    for (const key of Object.keys(dirtyMap)) {
      const s = settingByKey.get(key);
      if (s) set.add(s.groupCode);
    }
    return set;
  }, [dirtyMap, settingByKey]);

  const isSearching = deferredSearch.trim().length > 0;

  const { visibleRows, totalMatched } = useMemo(() => {
    const q = deferredSearch.trim().toLowerCase();
    if (q) {
      const matched = list
        .filter(
          (item) =>
            item.key.toLowerCase().includes(q) ||
            item.name.toLowerCase().includes(q) ||
            item.groupCode.toLowerCase().includes(q) ||
            (item.description ?? '').toLowerCase().includes(q),
        )
        .sort((a, b) => a.groupCode.localeCompare(b.groupCode) || a.key.localeCompare(b.key));
      return {
        visibleRows: matched.slice(0, MAX_SEARCH_ROWS),
        totalMatched: matched.length,
      };
    }

    const inGroup = list
      .filter((item) => item.groupCode === activeGroup)
      .sort((a, b) => a.sortOrder - b.sortOrder || a.key.localeCompare(b.key));
    return {
      visibleRows: inGroup,
      totalMatched: inGroup.length,
    };
  }, [list, deferredSearch, activeGroup]);

  const handleFieldChange = useCallback((item: DynamicSettingItemDto, nextRaw: unknown) => {
    setFieldErrors((prev) => {
      if (!prev[item.key]) return prev;
      const copy = { ...prev };
      delete copy[item.key];
      return copy;
    });

    setDirtyMap((prev) => {
      // Nếu quay lại đúng giá trị gốc (hoặc rỗng với trường nhạy cảm đang ẩn) thì bỏ khỏi danh sách chưa lưu
      const matchesOriginal = item.isSensitive
        ? String(nextRaw ?? '') === ''
        : item.valueTypeName === 'BOOLEAN'
          ? Boolean(nextRaw) === Boolean(item.value)
          : valuesEqual(nextRaw, toInputDraft(item));

      if (matchesOriginal) {
        if (!(item.key in prev)) return prev;
        const copy = { ...prev };
        delete copy[item.key];
        return copy;
      }
      return { ...prev, [item.key]: nextRaw };
    });
  }, []);

  const handleRevertField = useCallback((key: string) => {
    setDirtyMap((prev) => {
      if (!(key in prev)) return prev;
      const copy = { ...prev };
      delete copy[key];
      return copy;
    });
    setFieldErrors((prev) => {
      if (!prev[key]) return prev;
      const copy = { ...prev };
      delete copy[key];
      return copy;
    });
  }, []);

  const handleDiscardAll = () => {
    setDirtyMap({});
    setFieldErrors({});
  };

  const dirtyKeys = useMemo(() => Object.keys(dirtyMap), [dirtyMap]);

  const handleBulkSubmit = async () => {
    if (dirtyKeys.length === 0 || saving) return;

    const payload: Array<{ key: string; value: unknown }> = [];
    const nextErrors: Record<string, string> = {};

    for (const key of dirtyKeys) {
      const item = settingByKey.get(key);
      if (!item) continue;
      const raw = dirtyMap[key];

      if (item.valueTypeName === 'BOOLEAN') {
        payload.push({ key, value: Boolean(raw) });
      } else if (item.valueTypeName === 'NUMBER') {
        const str = String(raw ?? '').trim();
        const num = Number(str);
        if (!str || !Number.isFinite(num)) {
          nextErrors[key] = t('mon.security.dynamic.invalidNumber');
        } else {
          payload.push({ key, value: num });
        }
      } else if (item.valueTypeName === 'JSON') {
        try {
          payload.push({ key, value: JSON.parse(String(raw ?? '')) });
        } catch {
          nextErrors[key] = t('mon.security.dynamic.invalidJson');
        }
      } else {
        payload.push({ key, value: String(raw ?? '') });
      }
    }

    if (Object.keys(nextErrors).length > 0) {
      setFieldErrors(nextErrors);
      toast.error(t('mon.security.dynamic.saveError'));
      return;
    }

    try {
      await onBulkSave(payload);
      setDirtyMap({});
      setFieldErrors({});
    } catch {
      // toast lỗi đã được useAppMutation xử lý
    }
  };

  if (loading && !settings) {
    return (
      <div className="rounded-xl border border-border bg-panel p-4">
        <PanelState status="loading" skeleton="rows" />
      </div>
    );
  }

  if (error && !settings) {
    return (
      <div className="rounded-xl border border-border bg-panel p-4">
        <PanelState status="error" error={error} onRetry={onRetry} />
      </div>
    );
  }

  if (list.length === 0) {
    return (
      <div className="rounded-xl border border-border bg-panel p-4">
        <PanelState status="empty" message={t('mon.security.dynamic.empty')} />
      </div>
    );
  }

  const currentGroup = groupList.find((g) => g.code === activeGroup);

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-[260px_minmax(0,1fr)]">
      {/* Cột trái: Thanh tìm kiếm + Danh sách nhóm cấu hình */}
      <aside className="flex flex-col overflow-hidden rounded-xl border border-border bg-panel">
        <div className="border-b border-border p-2.5">
          <SearchInput
            value={search}
            onChange={setSearch}
            placeholder={t('mon.security.dynamic.searchPlaceholder')}
          />
        </div>

        <div className="px-3 pb-1 pt-2.5 text-2xs font-semibold uppercase tracking-wider text-muted">
          {t('mon.security.dynamic.groupsHeading')}
        </div>

        <nav className="flex max-h-[500px] flex-col gap-1 overflow-y-auto p-1.5">
          {groupList.map((g) => {
            const active = !isSearching && activeGroup === g.code;
            const hasDirty = dirtyGroups.has(g.code);
            return (
              <button
                key={g.code}
                type="button"
                onClick={() => {
                  setSearch('');
                  setActiveGroup(g.code);
                }}
                className={cn(
                  'flex items-center justify-between gap-2 rounded-lg px-3 py-2 text-left text-xs transition-colors',
                  active
                    ? 'bg-primary font-semibold text-primary-fg shadow-sm'
                    : 'text-fg-2 hover:bg-panel-2 hover:text-fg',
                )}
              >
                <span className="flex min-w-0 flex-1 items-center gap-2">
                  {hasDirty && (
                    <span
                      className={cn(
                        'size-1.5 shrink-0 rounded-full',
                        active ? 'bg-primary-fg' : 'bg-info',
                      )}
                    />
                  )}
                  <span className="truncate" title={g.name}>
                    {g.name}
                  </span>
                </span>
                <span
                  className={cn(
                    'shrink-0 text-2xs tabular-nums',
                    active ? 'text-primary-fg/80' : 'text-muted',
                  )}
                >
                  {g.count}
                </span>
              </button>
            );
          })}
        </nav>
      </aside>

      {/* Cột phải: Form chỉnh sửa trực tiếp nhóm đang chọn */}
      <section className="flex min-w-0 flex-col overflow-hidden rounded-xl border border-border bg-panel">
        <header className="flex flex-wrap items-center justify-between gap-2 border-b border-border bg-panel-2/75 px-4 py-3">
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2">
              <SlidersHorizontal className="size-4 shrink-0 text-primary-hover" />
              <h2 className="truncate text-md font-bold text-fg">
                {isSearching
                  ? t('mon.security.dynamic.searchResultsTitle')
                  : (currentGroup?.name ?? t('mon.security.dynamic.title'))}
              </h2>
              {!isSearching && currentGroup?.description && (
                <Hint content={currentGroup.description}>
                  <span className="inline-flex cursor-help items-center text-muted transition-colors hover:text-info-fg">
                    <CircleAlert className="size-4" />
                  </span>
                </Hint>
              )}
              <span className="text-xs font-medium tabular-nums text-muted">
                {t('mon.security.dynamic.itemCount', { count: totalMatched })}
              </span>
            </div>
            {isSearching && totalMatched > MAX_SEARCH_ROWS && (
              <p className="mt-0.5 text-xs text-warn-fg">
                {t('mon.security.dynamic.searchTruncated', {
                  shown: visibleRows.length,
                  total: totalMatched,
                })}
              </p>
            )}
          </div>
          <Badge tone="ok" size="sm">
            {t('mon.security.dynamic.editableTag')}
          </Badge>
        </header>

        {visibleRows.length === 0 ? (
          <div className="p-6">
            <PanelState status="empty" compact message={t('mon.security.dynamic.noMatch')} />
          </div>
        ) : (
          <div className="max-h-[500px] divide-y divide-border/70 overflow-y-auto">
            {visibleRows.map((item) => (
              <SettingRow
                key={item.key}
                item={item}
                draftValue={dirtyMap[item.key]}
                isDirty={item.key in dirtyMap}
                fieldError={fieldErrors[item.key]}
                groupLabel={
                  isSearching ? (groupMetaMap.get(item.groupCode)?.name ?? item.groupCode) : undefined
                }
                saving={saving}
                onChange={handleFieldChange}
                onRevert={handleRevertField}
              />
            ))}
          </div>
        )}

        {dirtyKeys.length > 0 && (
          <footer className="flex flex-wrap items-center justify-between gap-3 border-t border-border bg-panel-2 px-4 py-2.5">
            <span className="text-xs font-medium text-fg">
              {t('mon.security.dynamic.unsavedCount', { count: dirtyKeys.length })}
            </span>
            <div className="flex items-center gap-2">
              <Button size="sm" variant="ghost" disabled={saving} onClick={handleDiscardAll}>
                <RotateCcw />
                <span>{t('mon.security.dynamic.discardChanges')}</span>
              </Button>
              <Button
                size="sm"
                variant="primary"
                disabled={saving}
                onClick={() => void handleBulkSubmit()}
              >
                <Save />
                <span>{t('mon.security.dynamic.saveChanges', { count: dirtyKeys.length })}</span>
              </Button>
            </div>
          </footer>
        )}
      </section>
    </div>
  );
};
