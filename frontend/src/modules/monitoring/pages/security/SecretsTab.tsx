import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  CheckCircle2,
  ClipboardCopy,
  FileCode2,
  Info,
  KeyRound,
  Minus,
} from 'lucide-react';
import { useLocale } from '@core/i18n/index';
import { NO_VALUE } from '@core/lib/format';
import { cn } from '@core/lib/cn';
import {
  Badge,
  Button,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  toast,
  Table,
  TableHeader,
  TableBody,
  TableRow,
  TableHead,
  TableCell,
} from '@core/ui/primitives';
import {
  CodeBlock,
  CopyButton,
  Panel,
  PanelState,
  SearchInput,
  StatusDot,
} from '@core/ui/blocks';
import type { SecretItemMetaDto } from '../../types/system-ops.types';

export type SecretsFilterMode = 'all' | 'missing' | 'set';
type ExportFormat = 'env' | 'keys';

interface SecretsTabProps {
  secrets: SecretItemMetaDto[] | undefined;
  loading: boolean;
  error: unknown;
  onRetry: () => void;
  filter: SecretsFilterMode;
  onFilterChange: (next: SecretsFilterMode) => void;
}

async function writeClipboard(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // fallback below
  }
  try {
    const el = document.createElement('textarea');
    el.value = text;
    el.setAttribute('readonly', '');
    el.style.position = 'fixed';
    el.style.opacity = '0';
    document.body.appendChild(el);
    el.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(el);
    return ok;
  } catch {
    return false;
  }
}

export const SecretsTab: React.FC<SecretsTabProps> = ({
  secrets,
  loading,
  error,
  onRetry,
  filter,
  onFilterChange,
}) => {
  const { t } = useLocale();
  const [search, setSearch] = useState('');
  const [driverFilter, setDriverFilter] = useState('all');
  const [selectedKeys, setSelectedKeys] = useState<string[]>([]);
  const [exportFormat, setExportFormat] = useState<ExportFormat>('env');
  const [copiedAll, setCopiedAll] = useState(false);
  const hasInitializedSelection = useRef(false);

  const list = useMemo(() => secrets ?? [], [secrets]);

  // Mặc định tick sẵn toàn bộ các khóa Thiếu khi tải lần đầu; các lần refresh sau chỉ lọc bỏ khóa không còn tồn tại
  useEffect(() => {
    if (secrets === undefined) return;
    if (!hasInitializedSelection.current) {
      hasInitializedSelection.current = true;
      setSelectedKeys(
        secrets
          .filter((s) => !s.present)
          .map((s) => s.key)
          .sort((a, b) => a.localeCompare(b)),
      );
      return;
    }
    const valid = new Set(secrets.map((s) => s.key));
    setSelectedKeys((prev) => {
      const next = prev.filter((k) => valid.has(k));
      return next.length === prev.length ? prev : next;
    });
  }, [secrets]);

  const missingList = useMemo(
    () => list.filter((s) => !s.present).sort((a, b) => a.key.localeCompare(b.key)),
    [list],
  );
  const missingCount = missingList.length;
  const presentCount = list.length - missingCount;

  const drivers = useMemo(() => {
    const set = new Set<string>();
    for (const s of list) set.add(s.driver);
    return [...set].sort();
  }, [list]);

  // Luôn đẩy mục Thiếu lên đầu rồi sắp xếp theo tên khóa A->Z
  const filteredRows = useMemo(() => {
    const q = search.trim().toLowerCase();
    return list
      .filter((s) => {
        if (filter === 'missing' && s.present) return false;
        if (filter === 'set' && !s.present) return false;
        if (driverFilter !== 'all' && s.driver !== driverFilter) return false;
        if (!q) return true;
        return s.key.toLowerCase().includes(q) || s.driver.toLowerCase().includes(q);
      })
      .sort((a, b) => {
        if (a.present !== b.present) return a.present ? 1 : -1;
        return a.key.localeCompare(b.key);
      });
  }, [list, filter, driverFilter, search]);

  const selectedSet = useMemo(() => new Set(selectedKeys), [selectedKeys]);
  const allMissingSelected =
    missingList.length > 0 && missingList.every((s) => selectedSet.has(s.key));
  const selectedVisibleCount = filteredRows.filter((r) => selectedSet.has(r.key)).length;
  const allVisibleSelected =
    filteredRows.length > 0 && selectedVisibleCount === filteredRows.length;
  const someVisibleSelected =
    selectedVisibleCount > 0 && selectedVisibleCount < filteredRows.length;

  const toggleAllVisible = () => {
    const visibleKeys = filteredRows.map((r) => r.key);
    if (allVisibleSelected) {
      const visibleSet = new Set(visibleKeys);
      setSelectedKeys((prev) => prev.filter((k) => !visibleSet.has(k)));
    } else {
      setSelectedKeys((prev) => [...new Set([...prev, ...visibleKeys])]);
    }
  };

  const toggleRow = (key: string) => {
    setSelectedKeys((prev) =>
      prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key],
    );
  };

  const selectAllMissing = () => {
    setSelectedKeys(missingList.map((s) => s.key));
  };

  // Sắp xếp danh sách xuất theo thứ tự giống hệt bảng bên trái (Thiếu lên trước -> A->Z)
  const sortedSelectedKeys = useMemo(() => {
    const orderMap = new Map<string, number>();
    const sortedAll = [...list].sort((a, b) => {
      if (a.present !== b.present) return a.present ? 1 : -1;
      return a.key.localeCompare(b.key);
    });
    sortedAll.forEach((item, idx) => orderMap.set(item.key, idx));
    return [...selectedKeys].sort(
      (a, b) => (orderMap.get(a) ?? 9999) - (orderMap.get(b) ?? 9999),
    );
  }, [list, selectedKeys]);

  const exportText = useMemo(() => {
    if (sortedSelectedKeys.length === 0) return '';
    return exportFormat === 'env'
      ? sortedSelectedKeys.map((k) => `${k}=`).join('\n')
      : sortedSelectedKeys.join('\n');
  }, [sortedSelectedKeys, exportFormat]);

  const handleCopyAll = async () => {
    if (!exportText) return;
    const ok = await writeClipboard(exportText);
    if (ok) {
      setCopiedAll(true);
      toast.success(t('mon.security.secrets.copiedAll', { count: sortedSelectedKeys.length }));
      window.setTimeout(() => setCopiedAll(false), 1800);
    } else {
      toast.error(t('mon.security.secrets.copyFailed'));
    }
  };

  return (
    <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
      {/* Cột trái (8/12): Danh sách Secrets kèm chọn nhanh đồng bộ */}
      <Panel
        flush
        className="xl:col-span-8"
        title={t('mon.security.secrets.title')}
        icon={<KeyRound className="size-4" />}
        hint={t('mon.security.secrets.hint')}
        actions={
          <div className="flex items-center gap-1.5">
            {missingCount > 0 && !allMissingSelected && (
              <Button size="xs" variant="outline" onClick={selectAllMissing}>
                {t('mon.security.secrets.selectMissing', { count: missingCount })}
              </Button>
            )}
            {selectedKeys.length > 0 && (
              <Button size="xs" variant="ghost" onClick={() => setSelectedKeys([])}>
                {t('mon.security.secrets.clearSelection')}
              </Button>
            )}
          </div>
        }
      >
        <div className="flex flex-wrap items-center gap-2 border-b border-border px-3.5 py-2.5">
          <div className="inline-flex rounded-lg border border-border bg-panel-2 p-0.5">
            {(
              [
                { id: 'all', label: t('mon.security.secrets.filterAll', { count: list.length }) },
                { id: 'missing', label: t('mon.security.secrets.filterMissing', { count: missingCount }) },
                { id: 'set', label: t('mon.security.secrets.filterSet', { count: presentCount }) },
              ] as const
            ).map((opt) => {
              const active = filter === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => onFilterChange(opt.id)}
                  className={cn(
                    'rounded-md px-2.5 py-1 text-xs font-medium transition-colors',
                    active
                      ? opt.id === 'missing' && missingCount > 0
                        ? 'bg-crit-bg text-crit-fg shadow-sm'
                        : 'bg-panel text-fg shadow-sm'
                      : 'text-muted hover:text-fg',
                  )}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>

          <SearchInput
            value={search}
            onChange={setSearch}
            placeholder={t('mon.security.secrets.searchPlaceholder')}
            className="w-52 flex-1 sm:flex-none"
          />

          {drivers.length >= 2 && (
            <Select value={driverFilter} onValueChange={setDriverFilter}>
              <SelectTrigger className="h-8 w-36 text-xs">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">{t('mon.security.secrets.allDrivers')}</SelectItem>
                {drivers.map((d) => (
                  <SelectItem key={d} value={d}>
                    {d}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}
        </div>

        {loading && !secrets ? (
          <div className="p-4">
            <PanelState status="loading" skeleton="rows" />
          </div>
        ) : error && !secrets ? (
          <div className="p-4">
            <PanelState status="error" error={error} onRetry={onRetry} />
          </div>
        ) : list.length === 0 ? (
          <div className="p-4">
            <PanelState status="empty" message={t('mon.security.secrets.empty')} />
          </div>
        ) : filteredRows.length === 0 ? (
          <div className="p-4">
            <PanelState status="empty" compact message={t('mon.security.secrets.noMatch')} />
          </div>
        ) : (
          <div className="max-h-[480px] overflow-auto">
            <Table className="w-full border-collapse text-left text-xs">
              <TableHeader className="sticky top-0 z-10 border-b border-border bg-panel-2 text-xs font-medium text-muted">
                <TableRow>
                  <TableHead className="w-10 px-3.5 py-2.5">
                    <button
                      type="button"
                      role="checkbox"
                      aria-checked={
                        allVisibleSelected ? true : someVisibleSelected ? 'mixed' : false
                      }
                      aria-label={t('mon.security.secrets.selectAllAria')}
                      onClick={toggleAllVisible}
                      className={cn(
                        'flex size-4 items-center justify-center rounded border transition-colors',
                        allVisibleSelected || someVisibleSelected
                          ? 'border-primary bg-primary text-primary-fg'
                          : 'border-border-strong bg-bg hover:border-primary/70',
                      )}
                    >
                      {allVisibleSelected ? (
                        <Check className="size-3 stroke-[2.5]" />
                      ) : someVisibleSelected ? (
                        <Minus className="size-3 stroke-[2.5]" />
                      ) : null}
                    </button>
                  </TableHead>
                  <TableHead className="px-2 py-2.5">{t('mon.security.secrets.colKey')}</TableHead>
                  <TableHead className="w-24 px-2 py-2.5">{t('mon.security.secrets.colDriver')}</TableHead>
                  <TableHead className="w-28 px-2 py-2.5 text-right">{t('mon.security.secrets.colLength')}</TableHead>
                  <TableHead className="w-28 px-3.5 py-2.5 text-right">{t('mon.security.secrets.colStatus')}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody className="divide-y divide-border/70">
                {filteredRows.map((row) => {
                  const isMissing = !row.present;
                  const checked = selectedSet.has(row.key);
                  return (
                    <TableRow
                      key={row.key}
                      onClick={() => toggleRow(row.key)}
                      className={cn(
                        'cursor-pointer transition-colors hover:bg-panel-2/70',
                        isMissing && 'bg-crit-bg/35 hover:bg-crit-bg/55',
                      )}
                    >
                      <TableCell className="px-3.5 py-2.5" onClick={(e) => e.stopPropagation()}>
                        <button
                          type="button"
                          role="checkbox"
                          aria-checked={checked}
                          aria-label={t('mon.security.secrets.selectRowAria', { key: row.key })}
                          onClick={() => toggleRow(row.key)}
                          className={cn(
                            'flex size-4 items-center justify-center rounded border transition-colors',
                            checked
                              ? 'border-primary bg-primary text-primary-fg'
                              : 'border-border-strong bg-bg hover:border-primary/70',
                          )}
                        >
                          {checked && <Check className="size-3 stroke-[2.5]" />}
                        </button>
                      </TableCell>
                      <TableCell className="px-2 py-2.5">
                        <div className="flex min-w-0 items-center gap-1.5">
                          <span className="truncate font-mono text-xs font-medium text-fg" title={row.key}>
                            {row.key}
                          </span>
                          <span onClick={(e) => e.stopPropagation()}>
                            <CopyButton value={row.key} />
                          </span>
                        </div>
                      </TableCell>
                      <TableCell className="px-2 py-2.5">
                        <Badge tone="unknown" size="xs" className="font-mono">
                          {row.driver}
                        </Badge>
                      </TableCell>
                      <TableCell className="px-2 py-2.5 text-right tabular-nums text-fg-2">
                        {row.present && row.length
                          ? t('mon.security.secrets.chars', { count: row.length })
                          : NO_VALUE}
                      </TableCell>
                      <TableCell className="px-3.5 py-2.5 text-right">
                        <Badge
                          tone={row.present ? 'ok' : 'crit'}
                          variant="soft"
                          size="sm"
                          className="font-medium"
                        >
                          <StatusDot tone={row.present ? 'ok' : 'crit'} size="xs" />
                          <span>
                            {t(
                              row.present
                                ? 'mon.security.secrets.statusSet'
                                : 'mon.security.secrets.statusMissing',
                            )}
                          </span>
                        </Badge>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </div>
        )}
      </Panel>

      {/* Cột phải (4/12): Đưa thẳng hộp Xuất mẫu cấu hình nhanh lên đầu cột phải */}
      <div className="xl:col-span-4">
        <Panel
          title={t('mon.security.secrets.exportTitle')}
          icon={<FileCode2 className="size-4" />}
          actions={
            sortedSelectedKeys.length > 0 ? (
              <Badge tone="info" size="xs">
                {t('mon.security.secrets.selectedCount', { count: sortedSelectedKeys.length })}
              </Badge>
            ) : undefined
          }
        >
          {sortedSelectedKeys.length === 0 ? (
            <div className="flex flex-col items-center justify-center gap-2.5 rounded-xl border border-dashed border-border bg-panel-2 px-4 py-7 text-center">
              {missingCount === 0 ? (
                <>
                  <CheckCircle2 className="size-6 text-ok-fg" />
                  <p className="text-xs text-muted">
                    {t('mon.security.secrets.allConfigured', { total: list.length })}
                  </p>
                </>
              ) : (
                <>
                  <Info className="size-5 text-muted" />
                  <p className="text-xs text-muted">
                    {t('mon.security.secrets.exportEmptySelected')}
                  </p>
                  <Button size="xs" variant="outline" onClick={selectAllMissing}>
                    {t('mon.security.secrets.selectMissing', { count: missingCount })}
                  </Button>
                </>
              )}
            </div>
          ) : (
            <div className="flex flex-col gap-3">
              <div className="inline-flex self-start rounded-lg border border-border bg-panel-2 p-0.5">
                {(
                  [
                    { id: 'env', label: t('mon.security.secrets.exportEnv') },
                    { id: 'keys', label: t('mon.security.secrets.exportKeys') },
                  ] as const
                ).map((fmt) => (
                  <button
                    key={fmt.id}
                    type="button"
                    onClick={() => setExportFormat(fmt.id)}
                    className={cn(
                      'rounded-md px-2.5 py-1 text-xs font-medium transition-colors',
                      exportFormat === fmt.id
                        ? 'bg-panel text-fg shadow-sm'
                        : 'text-muted hover:text-fg',
                    )}
                  >
                    {fmt.label}
                  </button>
                ))}
              </div>

              <CodeBlock code={exportText} maxHeight={260} copy={false} />

              <Button
                variant="default"
                size="sm"
                className="w-full"
                onClick={() => void handleCopyAll()}
              >
                {copiedAll ? <Check /> : <ClipboardCopy />}
                <span>{t('mon.security.secrets.copyAll', { count: sortedSelectedKeys.length })}</span>
              </Button>

              <p className="text-2xs leading-relaxed text-faint">
                {t('mon.security.secrets.readOnlyNote')}
              </p>
            </div>
          )}
        </Panel>
      </div>
    </div>
  );
};
