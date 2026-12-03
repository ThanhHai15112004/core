import React, { useMemo, useState } from 'react';
import { AlertTriangle, RotateCcw, Sliders, X } from 'lucide-react';
import { useAppMutation } from '@core/data';
import { useLocale } from '@core/i18n/index';
import {
  Badge,
  Button,
  Hint,
  Input,
  Popover,
  PopoverContent,
  PopoverTrigger,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@core/ui/primitives';
import { LOGS_OPS_KEYS, logsOpsApi } from '../../services/logs-ops.api';
import {
  LEVEL_DURATIONS_MIN,
  type LevelDurationMin,
  type LogsConfigDto,
  type OverrideLevel,
} from '../../types/logs-ops.types';
import { remainingMinutesUntil } from './logs-format';

interface LogLevelOverridePopoverProps {
  config: LogsConfigDto | undefined;
}

const LEVELS: readonly OverrideLevel[] = ['VERBOSE', 'DEBUG', 'INFO', 'WARN', 'ERROR'];

export const LogLevelOverridePopover: React.FC<LogLevelOverridePopoverProps> = ({ config }) => {
  const { t } = useLocale();
  const [open, setOpen] = useState(false);

  const runtimes = useMemo(() => config?.runtimes ?? [], [config?.runtimes]);
  const [selectedRuntime, setSelectedRuntime] = useState<string>('');
  const [selectedLevel, setSelectedLevel] = useState<OverrideLevel>('DEBUG');
  const [durationMin, setDurationMin] = useState<LevelDurationMin>(15);
  const [selectedModules, setSelectedModules] = useState<string[]>([]);
  const [moduleInput, setModuleInput] = useState('');

  const effectiveRuntime = selectedRuntime || runtimes[0]?.runtime || 'api';

  const setLevelMut = useAppMutation({
    mutationFn: () =>
      logsOpsApi.setLevel({
        runtime: effectiveRuntime,
        level: selectedLevel,
        durationMin,
        modules: selectedModules,
      }),
    invalidate: [LOGS_OPS_KEYS.all],
    success: () =>
      t('mon.logs.override.applySuccess', {
        runtime: effectiveRuntime,
        level: selectedLevel,
      }),
    error: t('mon.logs.override.applyError'),
  });

  const revertMut = useAppMutation({
    mutationFn: (runtime: string) => logsOpsApi.revertLevel(runtime),
    invalidate: [LOGS_OPS_KEYS.all],
    success: (_res, runtime) => t('mon.logs.override.revertSuccess', { runtime }),
    error: t('mon.logs.override.revertError'),
  });

  const canChange = config?.permissions.levelChange ?? false;
  const canPermanent = config?.permissions.levelPermanent ?? false;
  const activeOverrides = useMemo(
    () => runtimes.filter((r) => Boolean(r.override)),
    [runtimes],
  );
  const isProdDebug =
    config?.environment === 'production' &&
    (selectedLevel === 'DEBUG' || selectedLevel === 'VERBOSE');
  const selectedState = runtimes.find((r) => r.runtime === effectiveRuntime);

  const addModule = (raw: string) => {
    const clean = raw.trim();
    if (!clean || selectedModules.includes(clean) || selectedModules.length >= 10) return;
    setSelectedModules((prev) => [...prev, clean]);
    setModuleInput('');
  };

  const triggerBtn = (
    <Button size="sm" variant={activeOverrides.length > 0 ? 'primary' : 'secondary'} disabled={!canChange}>
      <Sliders className="size-3.5" />
      <span>{t('mon.logs.toolbar.levelOverrideBtn')}</span>
      {activeOverrides.length > 0 && (
        <Badge tone="warn" size="xs">
          <span className="font-mono">{activeOverrides.length}</span>
        </Badge>
      )}
    </Button>
  );

  if (!canChange) {
    return <Hint content={t('mon.logs.override.disabledHint')}>{triggerBtn}</Hint>;
  }

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>{triggerBtn}</PopoverTrigger>
      <PopoverContent align="end" className="w-96">
        <div className="flex flex-col gap-3">
          <div className="text-xs font-semibold text-fg">{t('mon.logs.override.title')}</div>

          {/* Runtime + Level */}
          <div className="grid grid-cols-2 gap-2">
            <div className="flex flex-col gap-1 text-xs text-muted">
              <span>{t('mon.logs.override.runtimeLabel')}</span>
              <Select value={effectiveRuntime} onValueChange={setSelectedRuntime}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {runtimes.map((r) => (
                    <SelectItem key={r.runtime} value={r.runtime}>
                      {r.runtime}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="flex flex-col gap-1 text-xs text-muted">
              <span>{t('mon.logs.override.levelLabel')}</span>
              <Select
                value={selectedLevel}
                onValueChange={(v) => setSelectedLevel(v as OverrideLevel)}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {LEVELS.map((lvl) => (
                    <SelectItem key={lvl} value={lvl}>
                      {lvl}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          {selectedState && !selectedState.running && (
            <div className="rounded-md border border-warn-border bg-warn-bg px-2.5 py-1.5 text-xs text-warn-fg">
              {selectedState.runtime} · {t('mon.logs.override.runtimeStopped')}
            </div>
          )}

          {/* TTL selector */}
          <div className="flex flex-col gap-1.5 text-xs text-muted">
            <span>{t('mon.logs.override.durationLabel')}</span>
            <div className="flex flex-wrap gap-1.5">
              {LEVEL_DURATIONS_MIN.map((m) => (
                <Button
                  key={m}
                  size="xs"
                  variant={durationMin === m ? 'primary' : 'secondary'}
                  onClick={() => setDurationMin(m)}
                >
                  <span>{t('mon.logs.override.durationMinutes', { min: m })}</span>
                </Button>
              ))}
              {canPermanent && (
                <Button
                  size="xs"
                  variant={durationMin === null ? 'primary' : 'secondary'}
                  onClick={() => setDurationMin(null)}
                >
                  <span>{t('mon.logs.override.durationPermanent')}</span>
                </Button>
              )}
            </div>
          </div>

          {/* Modules (max 10) */}
          <div className="flex flex-col gap-1.5 text-xs text-muted">
            <span>{t('mon.logs.override.modulesLabel')}</span>
            <div className="flex items-center gap-1.5">
              <Input
                value={moduleInput}
                onChange={(e) => setModuleInput(e.target.value)}
                placeholder={t('mon.logs.override.modulePlaceholder')}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    addModule(moduleInput);
                  }
                }}
              />
              <Button
                size="xs"
                variant="secondary"
                disabled={!moduleInput.trim() || selectedModules.length >= 10}
                onClick={() => addModule(moduleInput)}
              >
                <span>{t('mon.logs.override.addModuleBtn')}</span>
              </Button>
            </div>
            {(config?.modules.length ?? 0) > 0 && selectedModules.length < 10 && (
              <Select
                value=""
                onValueChange={(v) => {
                  if (v) addModule(v);
                }}
              >
                <SelectTrigger>
                  <SelectValue placeholder={t('mon.logs.override.modulePlaceholder')} />
                </SelectTrigger>
                <SelectContent>
                  {(config?.modules ?? []).slice(0, 60).map((mod) => (
                    <SelectItem key={mod} value={mod}>
                      {mod}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}
            {selectedModules.length > 0 && (
              <div className="flex flex-wrap gap-1">
                {selectedModules.map((mod) => (
                  <Badge key={mod} size="xs">
                    <span className="font-mono">{mod}</span>
                    <button
                      type="button"
                      onClick={() =>
                        setSelectedModules((prev) => prev.filter((x) => x !== mod))
                      }
                      aria-label={t('ui.action.clear')}
                      className="ml-0.5 text-faint hover:text-fg"
                    >
                      <X className="size-3" />
                    </button>
                  </Badge>
                ))}
              </div>
            )}
          </div>

          {isProdDebug && (
            <div className="flex items-start gap-2 rounded-md border border-crit-border bg-crit-bg px-2.5 py-2 text-xs text-crit-fg">
              <AlertTriangle className="mt-0.5 size-4 shrink-0" />
              <span>{t('mon.logs.override.prodDebugWarning')}</span>
            </div>
          )}

          <div className="flex justify-end">
            <Button
              size="sm"
              variant="primary"
              disabled={setLevelMut.isPending || (selectedState ? !selectedState.running : false)}
              onClick={() => setLevelMut.mutate()}
            >
              <span>{t('mon.logs.override.applyBtn')}</span>
            </Button>
          </div>

          {activeOverrides.length > 0 && (
            <div className="border-t border-border pt-2.5">
              <div className="mb-1.5 text-2xs font-semibold uppercase tracking-wide text-muted">
                {t('mon.logs.override.activeListTitle')}
              </div>
              <div className="flex flex-col gap-1.5">
                {activeOverrides.map((item) => {
                  const ov = item.override!;
                  const mins = remainingMinutesUntil(ov.until);
                  return (
                    <div
                      key={item.runtime}
                      className="flex items-center justify-between gap-2 rounded border border-warn-border bg-warn-bg px-2 py-1 text-xs"
                    >
                      <div className="min-w-0">
                        <div className="font-mono font-semibold text-warn-fg">
                          {item.runtime} · {ov.level}
                        </div>
                        <div className="text-2xs text-fg-2">
                          {mins === null
                            ? t('mon.logs.override.bannerPermanent')
                            : t('mon.logs.override.bannerCountdown', {
                                previous: ov.previous,
                                min: mins,
                              })}
                        </div>
                      </div>
                      <Button
                        size="xs"
                        variant="secondary"
                        disabled={revertMut.isPending}
                        onClick={() => revertMut.mutate(item.runtime)}
                      >
                        <RotateCcw className="size-3" />
                        <span>{t('mon.logs.override.revertBtn')}</span>
                      </Button>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </PopoverContent>
    </Popover>
  );
};
