import { cn } from '../../lib/cn';
import { useLocale } from '../../i18n/index';
import { changePercent, formatDelta, NO_VALUE } from '../../lib/format';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '../primitives/table';

export interface ComparisonRow {
  id: string;
  label: string;
  current: number | null;
  previous: number | null;
  format: (v: number | null) => string;
  /** Tăng là xấu (lỗi, độ trễ) → tăng tô đỏ. `null` = trung tính. */
  higherIsWorse?: boolean | null;
  /** `false` = không tính % thay đổi (giá trị tự nó đã là mức thay đổi, vd. tăng dung lượng). Mặc định có. */
  compare?: boolean;
}

/** So sánh kỳ này / kỳ trước (mặc định hôm nay / hôm qua) với % thay đổi. */
export function ComparisonTable({
  rows,
  labels,
  className,
}: {
  rows: ComparisonRow[];
  labels?: { current?: string; previous?: string };
  className?: string;
}) {
  const { t } = useLocale();
  return (
    <Table className={cn('text-sm', className)}>
      <TableHeader>
        <TableRow>
          <TableHead className="py-1.5 text-left">{t('ui.compare.metric')}</TableHead>
          <TableHead className="py-1.5 text-right">{labels?.current ?? t('ui.compare.current')}</TableHead>
          <TableHead className="py-1.5 text-right">{labels?.previous ?? t('ui.compare.previous')}</TableHead>
          <TableHead className="py-1.5 text-right">{t('ui.compare.change')}</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {rows.map((r) => {
          const change = r.compare === false ? null : changePercent(r.current, r.previous);
          const text = formatDelta(change);
          const worse =
            change !== null && r.higherIsWorse !== null && r.higherIsWorse !== undefined && change !== 0
              ? (change > 0) === r.higherIsWorse
              : null;
          return (
            <TableRow key={r.id}>
              <TableCell className="py-1.5 text-fg-2">{r.label}</TableCell>
              <TableCell className="py-1.5 text-right font-mono text-xs tabular-nums text-fg">
                {r.format(r.current)}
              </TableCell>
              <TableCell className="py-1.5 text-right font-mono text-xs tabular-nums text-muted">
                {r.format(r.previous)}
              </TableCell>
              <TableCell
                className={cn(
                  'py-1.5 text-right font-mono text-xs tabular-nums',
                  worse === null ? 'text-muted' : worse ? 'text-crit-fg' : 'text-ok-fg',
                )}
              >
                {text ?? NO_VALUE}
              </TableCell>
            </TableRow>
          );
        })}
      </TableBody>
    </Table>
  );
}
