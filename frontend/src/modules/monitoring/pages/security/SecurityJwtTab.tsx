import React, { useMemo, useState } from 'react';
import { AlertTriangle, Code2, Info, ShieldCheck, Trash2 } from 'lucide-react';
import { useLocale } from '@core/i18n/index';
import { NO_VALUE } from '@core/lib/format';
import { toneOf } from '@core/theme';
import { Badge, Button } from '@core/ui/primitives';
import { JsonView, KeyValueGrid, Panel, StatusDot } from '@core/ui/blocks';
import type { PackageSummaryDto } from '../../types/system-ops.types';

interface DecodedJwt {
  header: Record<string, unknown>;
  payload: Record<string, unknown>;
  iat: number | null;
  exp: number | null;
}

function decodeBase64UrlJson(segment: string): Record<string, unknown> {
  const padded = segment
    .replace(/-/g, '+')
    .replace(/_/g, '/')
    .padEnd(Math.ceil(segment.length / 4) * 4, '=');
  const binary = atob(padded);
  const bytes = Uint8Array.from(binary, (c) => c.charCodeAt(0));
  const text = new TextDecoder().decode(bytes);
  const parsed: unknown = JSON.parse(text);
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error('Invalid JSON object');
  }
  return parsed as Record<string, unknown>;
}

function tryDecodeJwt(raw: string): { ok: true; data: DecodedJwt } | { ok: false } {
  const parts = raw.trim().split('.');
  if (parts.length !== 3 || !parts[0] || !parts[1]) return { ok: false };
  try {
    const header = decodeBase64UrlJson(parts[0]);
    const payload = decodeBase64UrlJson(parts[1]);
    const iat = typeof payload['iat'] === 'number' ? payload['iat'] : null;
    const exp = typeof payload['exp'] === 'number' ? payload['exp'] : null;
    return { ok: true, data: { header, payload, iat, exp } };
  } catch {
    return { ok: false };
  }
}

export const SecurityJwtTab: React.FC<{ securityPkg: PackageSummaryDto | undefined }> = ({
  securityPkg,
}) => {
  const { t, locale } = useLocale();
  const [token, setToken] = useState('');

  const decoded = useMemo(() => {
    if (!token.trim()) return null;
    return tryDecodeJwt(token);
  }, [token]);

  const isSkeleton = securityPkg?.statusReport.metrics['tokenVerification'] === 'skeleton';
  const secTone = toneOf(securityPkg?.statusReport.status);
  const secStatusKey =
    securityPkg?.statusReport.status === 'error'
      ? 'critical'
      : securityPkg?.statusReport.status === 'idle' || !securityPkg
        ? 'unknown'
        : securityPkg.statusReport.status;

  const metricItems = Object.entries(securityPkg?.statusReport.metrics ?? {}).map(([k, v]) => ({
    label: k,
    value: typeof v === 'object' && v !== null ? JSON.stringify(v) : String(v ?? NO_VALUE),
    mono: true,
  }));

  const formatEpoch = (sec: number) =>
    new Intl.DateTimeFormat(locale, {
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: false,
    }).format(new Date(sec * 1000));

  const nowSec = Math.floor(Date.now() / 1000);

  return (
    <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
      {/* 1. Security Package Status (5/12) */}
      <Panel
        className="xl:col-span-5"
        title={t('mon.security.jwt.statusTitle')}
        icon={<ShieldCheck className="size-4" />}
        actions={
          securityPkg ? (
            <Badge tone={secTone} size="sm">
              <StatusDot tone={secTone} size="xs" />
              <span>{t(`mon.status.${secStatusKey}`)}</span>
            </Badge>
          ) : undefined
        }
      >
        {isSkeleton && (
          <div className="mb-3 flex items-start gap-2 rounded-xl border border-warn-border bg-warn-bg p-3 text-xs text-warn-fg">
            <AlertTriangle className="mt-0.5 size-4 shrink-0" />
            <span>{t('mon.security.jwt.skeletonWarning')}</span>
          </div>
        )}
        <p className="mb-3 text-xs leading-relaxed text-fg-2">
          {securityPkg?.statusReport.summary ?? NO_VALUE}
        </p>
        {metricItems.length > 0 && <KeyValueGrid items={metricItems} columns={1} />}
      </Panel>

      {/* 2. Pure Client-side JWT Decoder (7/12) */}
      <Panel
        className="xl:col-span-7"
        title={t('mon.security.jwt.decoderTitle')}
        icon={<Code2 className="size-4" />}
        hint={t('mon.security.jwt.decoderHint')}
        actions={
          <div className="flex items-center gap-2">
            <Badge tone="info" size="xs">
              {t('mon.security.jwt.clientSideTag')}
            </Badge>
            {token && (
              <Button size="xs" variant="ghost" onClick={() => setToken('')}>
                <Trash2 />
                <span>{t('mon.security.jwt.clear')}</span>
              </Button>
            )}
          </div>
        }
      >
        <textarea
          value={token}
          onChange={(e) => setToken(e.target.value)}
          placeholder={t('mon.security.jwt.placeholder')}
          rows={4}
          spellCheck={false}
          className="w-full rounded-xl border border-border-strong bg-bg px-3.5 py-2.5 font-mono text-xs text-fg placeholder:text-faint focus-visible:border-focus focus-visible:outline-none"
        />

        {decoded && !decoded.ok && (
          <div className="mt-3 rounded-xl border border-crit-border bg-crit-bg px-3 py-2 text-xs text-crit-fg">
            {t('mon.security.jwt.invalid')}
          </div>
        )}

        {decoded && decoded.ok && (
          <div className="mt-4 flex flex-col gap-3">
            <div className="flex flex-wrap items-center gap-3 rounded-xl border border-border bg-panel-2 px-3 py-2 text-xs">
              {decoded.data.exp !== null ? (
                <Badge tone={decoded.data.exp < nowSec ? 'crit' : 'ok'} size="sm" className="font-semibold">
                  {t(decoded.data.exp < nowSec ? 'mon.security.jwt.expired' : 'mon.security.jwt.validTime')}
                </Badge>
              ) : (
                <Badge tone="unknown" size="sm">
                  {t('mon.security.jwt.noExp')}
                </Badge>
              )}
              {decoded.data.iat !== null && (
                <span className="tabular-nums text-muted">
                  {`${t('mon.security.jwt.issuedAt')}: ${formatEpoch(decoded.data.iat)}`}
                </span>
              )}
              {decoded.data.exp !== null && (
                <span className="tabular-nums text-fg-2">
                  {`${t('mon.security.jwt.expiresAt')}: ${formatEpoch(decoded.data.exp)}`}
                </span>
              )}
            </div>

            <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
              <div className="min-w-0">
                <div className="mb-1.5 text-xs font-medium text-muted">{t('mon.security.jwt.header')}</div>
                <JsonView value={decoded.data.header} maxHeight={260} />
              </div>
              <div className="min-w-0">
                <div className="mb-1.5 text-xs font-medium text-muted">{t('mon.security.jwt.payload')}</div>
                <JsonView value={decoded.data.payload} maxHeight={260} />
              </div>
            </div>
          </div>
        )}

        <div className="mt-3 flex items-center gap-2 rounded-lg bg-panel-2 px-3 py-2 text-xs text-muted">
          <Info className="size-3.5 shrink-0 text-info-fg" />
          <span>{t('mon.security.jwt.localNote')}</span>
        </div>
      </Panel>
    </div>
  );
};
