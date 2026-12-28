import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from '@core/ui/primitives';
import { errorMessage } from '@core/data';
import { useLocale } from '@core/i18n/index';
import {
  MODULE_SWITCH_KEYS,
  moduleSwitchApi,
  type ModuleSwitchList,
  type ToggleRequest,
  type ToggleResult,
} from '@core/services/module-switch.api';
import {
  buildTurnOffQuestion,
  createNameLookup,
  readRequiredChanges,
  type SwitchQuestion,
  type SwitchTarget,
} from './module-switch-helpers';

interface SwitchRequest extends SwitchQuestion {
  readonly reason?: string;
}

/** Gửi yêu cầu bật/tắt; đã hỏi về module khác thì báo luôn là người dùng đồng ý. */
function sendSwitch({ target, enabled, reason, ...question }: SwitchRequest): Promise<ToggleResult> {
  if (target.kind === 'infra') return moduleSwitchApi.toggleInfra(target.key, { enabled, reason });

  const hasAgreed = question.otherModules.length + question.lockedDependents.length > 0;
  const body: ToggleRequest = {
    enabled,
    reason,
    cascade: !enabled && hasAgreed,
    withDependencies: enabled && hasAgreed,
  };
  return target.kind === 'group'
    ? moduleSwitchApi.toggleGroup(target.key, body)
    : moduleSwitchApi.toggleModule(target.key, body);
}

/** Luồng bật/tắt dùng chung cho module, nhóm và hạ tầng: hỏi lại khi cần, gửi, báo kết quả. */
export function useModuleSwitch(list: ModuleSwitchList) {
  const { t } = useLocale();
  const queryClient = useQueryClient();
  const [question, setQuestion] = useState<SwitchQuestion | null>(null);
  const nameOf = createNameLookup(list.modules, t);

  /** Tên hiển thị của công tắc. */
  const titleOf = (target: SwitchTarget): string => {
    if (target.kind === 'group') return t(`admin.settings.switches.groups.${target.key}.name`);
    return nameOf(target.kind === 'infra' ? `infra:${target.key}` : target.key);
  };

  /** Báo kết quả, kèm các module đổi theo và phần chưa áp dụng được. */
  const showResult = (result: ToggleResult, { target, enabled }: SwitchRequest) => {
    const changedModules = (result.affectedModules ?? []).filter((name) => name !== target.key);
    const skippedModules = result.skippedModules ?? [];
    const notes = [
      changedModules.length > 0 &&
        t('admin.settings.switches.toast.changed', { modules: changedModules.map(nameOf).join(', ') }),
      skippedModules.length > 0 &&
        t('admin.settings.switches.toast.skipped', { modules: skippedModules.map(nameOf).join(', ') }),
      result.requiresRestart && t('admin.settings.switches.restartNote'),
    ].filter(Boolean);

    const showToast = skippedModules.length > 0 ? toast.warning : toast.success;
    showToast(
      t(enabled ? 'admin.settings.switches.toast.on' : 'admin.settings.switches.toast.off', {
        name: titleOf(target),
      }),
      { description: notes.join(' ') || undefined },
    );
  };

  const { mutate, isPending } = useMutation({
    mutationFn: sendSwitch,
    onSuccess: (result, request) => {
      setQuestion(null);
      void queryClient.invalidateQueries({ queryKey: MODULE_SWITCH_KEYS.all });
      showResult(result, request);
    },
    onError: (error, request) => {
      const requiredChanges = readRequiredChanges(error);
      if (requiredChanges) {
        setQuestion({ ...request, ...requiredChanges });
        return;
      }
      toast.error(t('admin.settings.switches.toast.failed'), { description: errorMessage(error) });
    },
  });

  return {
    question,
    nameOf,
    titleOf,
    isSending: isPending,
    /** Bấm công tắc: bật thì gửi ngay, tắt thì luôn hỏi lại trước. */
    pressSwitch: (target: SwitchTarget, enabled: boolean) => {
      if (enabled) mutate({ target, enabled, ownItems: [], otherModules: [], lockedDependents: [] });
      else setQuestion(buildTurnOffQuestion(target, list));
    },
    confirm: (reason: string) => {
      if (question) mutate({ ...question, reason: reason.trim() || undefined });
    },
    cancel: () => setQuestion(null),
  };
}
