import React, { useMemo, useState } from 'react';
import { History, Laptop, LogOut, Trash2 } from 'lucide-react';
import { useAppMutation, useLiveQuery } from '@core/data';
import { useLocale } from '@core/i18n/index';
import { cn } from '@core/lib/cn';
import { RelativeTime } from '@core/ui/blocks';
import {
  Button,
  Hint,
  toast,
  Table,
  TableHeader,
  TableBody,
  TableRow,
  TableHead,
  TableCell,
} from '@core/ui/primitives';
import { adminUsersApi } from '../../services/admin-users.api';

type HistoryFilter = 'ALL' | 'SUCCESS' | 'FAILED';

export const SessionsActivityTab: React.FC = () => {
  const { t } = useLocale();
  const [historyFilter, setHistoryFilter] = useState<HistoryFilter>('ALL');

  const { data: sessions = [], refetch: refetchSessions } = useLiveQuery(
    ['admin', 'sessions', 'list'],
    adminUsersApi.listMySessions,
  );

  const { data: loginHistory = [] } = useLiveQuery(
    ['admin', 'sessions', 'history'],
    () => adminUsersApi.getMyLoginHistory(50),
  );

  const { mutate: revokeSession } = useAppMutation({
    mutationFn: (sessionId: number) => adminUsersApi.revokeMySession(sessionId),
    success: false,
    onSuccess: () => {
      toast.success(t('admin.users.sessions.revokedSession'));
      void refetchSessions();
    },
  });

  const { mutate: revokeOtherSessions, isPending: revokingOthers } = useAppMutation({
    mutationFn: () => adminUsersApi.revokeAllMySessions(false),
    success: false,
    onSuccess: (res) => {
      toast.success(t('admin.users.sessions.revokedOthers', { count: res.revokedCount }));
      void refetchSessions();
    },
  });

  const filteredHistory = useMemo(() => {
    if (historyFilter === 'ALL') return loginHistory;
    return loginHistory.filter((item) => item.statusName === historyFilter);
  }, [historyFilter, loginHistory]);

  return (
    <div className="space-y-4">
      {/* Active Sessions */}
      <div className="space-y-3 rounded-bento border border-border bg-panel p-5 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-sm font-semibold text-fg">
            <Laptop className="size-4 text-muted" />
            <span>{t('admin.users.sessions.activeTitle')}</span>
          </div>
          {sessions.length > 1 && (
            <Button
              variant="outline"
              size="sm"
              disabled={revokingOthers}
              onClick={() => revokeOtherSessions(undefined)}
            >
              <LogOut />
              <span>{t('admin.users.actions.revokeOtherSessions')}</span>
            </Button>
          )}
        </div>

        {sessions.length === 0 ? (
          <div className="py-8 text-center text-xs text-muted">
            {t('admin.users.sessions.noSessions')}
          </div>
        ) : (
          <div className="divide-y divide-border rounded-xl border border-border bg-bg px-4">
            {sessions.map((s) => (
              <div
                key={s.id}
                className="flex flex-wrap items-center justify-between gap-3 py-3 text-xs"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="truncate font-semibold text-fg">
                      {s.deviceName || s.userAgent || `#${s.id}`}
                    </span>
                    {s.isCurrent && (
                      <span className="rounded-full bg-pastel-mint-bg px-2 py-0.5 text-2xs font-medium text-pastel-mint-fg">
                        {t('admin.users.sessions.currentBadge')}
                      </span>
                    )}
                  </div>
                  <div className="mt-0.5 flex flex-wrap items-center gap-2 text-2xs text-muted">
                    <span className="font-mono">{s.ipAddress ?? '-'}</span>
                    <span>·</span>
                    <span>{t('admin.users.sessions.lastActive')}:</span>
                    <RelativeTime value={s.lastActiveAt} />
                  </div>
                </div>

                {!s.isCurrent && (
                  <Hint content={t('admin.users.actions.revokeSession')}>
                    <Button
                      variant="ghost"
                      size="icon-xs"
                      onClick={() => revokeSession(s.id)}
                      aria-label={t('admin.users.actions.revokeSession')}
                    >
                      <Trash2 className="text-crit-fg" />
                    </Button>
                  </Hint>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Login & Security History */}
      <div className="overflow-hidden rounded-bento border border-border bg-panel shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border p-4">
          <div className="flex items-center gap-2 text-sm font-semibold text-fg">
            <History className="size-4 text-muted" />
            <span>{t('admin.users.sessions.historyTitle')}</span>
          </div>
          <div className="inline-flex rounded-lg border border-border bg-bg p-0.5 text-xs">
            {(
              [
                ['ALL', t('admin.users.filters.all')],
                ['SUCCESS', t('admin.users.sessions.success')],
                ['FAILED', t('admin.users.sessions.failed')],
              ] as const
            ).map(([k, lbl]) => (
              <button
                key={k}
                type="button"
                onClick={() => setHistoryFilter(k)}
                className={cn(
                  'rounded-md px-2.5 py-1 font-medium transition-colors',
                  historyFilter === k ? 'bg-panel text-fg shadow-sm' : 'text-muted hover:text-fg',
                )}
              >
                {lbl}
              </button>
            ))}
          </div>
        </div>

        <div className="overflow-x-auto">
          <Table className="w-full border-collapse text-left">
            <TableHeader>
              <TableRow className="border-b border-border bg-bg text-xs font-medium text-muted">
                <TableHead className="px-4 py-2.5">{t('admin.users.sessions.event')}</TableHead>
                <TableHead className="px-4 py-2.5">{t('admin.users.table.status')}</TableHead>
                <TableHead className="px-4 py-2.5">{t('admin.users.sessions.ip')}</TableHead>
                <TableHead className="px-4 py-2.5">{t('admin.users.sessions.device')}</TableHead>
                <TableHead className="px-4 py-2.5 text-right">{t('admin.users.sessions.time')}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody className="divide-y divide-border text-xs">
              {filteredHistory.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={5} className="py-10 text-center text-xs text-muted">
                    {t('admin.users.sessions.noHistory')}
                  </TableCell>
                </TableRow>
              ) : (
                filteredHistory.map((item) => (
                  <TableRow key={item.id}>
                    <TableCell className="px-4 py-2.5 font-medium text-fg">{item.eventTypeName}</TableCell>
                    <TableCell className="px-4 py-2.5">
                      <span
                        className={cn(
                          'rounded-full px-2 py-0.5 text-2xs font-medium',
                          item.statusName === 'SUCCESS'
                            ? 'bg-pastel-mint-bg text-pastel-mint-fg'
                            : 'bg-pastel-rose-bg text-pastel-rose-fg',
                        )}
                      >
                        {item.statusName}
                      </span>
                    </TableCell>
                    <TableCell className="px-4 py-2.5 font-mono text-2xs text-muted">
                      {item.ipAddress ?? '-'}
                    </TableCell>
                    <TableCell className="max-w-52 truncate px-4 py-2.5 text-muted">
                      {item.deviceName || item.userAgent || '-'}
                    </TableCell>
                    <TableCell className="px-4 py-2.5 text-right text-muted">
                      <RelativeTime value={item.createdAt} />
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </div>
      </div>
    </div>
  );
};
