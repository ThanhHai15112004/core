import React from 'react';
import { useLiveQuery } from '@core/data';
import {
  MODULE_SWITCH_KEYS,
  moduleSwitchApi,
  type ModuleSwitchList,
} from '@core/services/module-switch.api';
import { QueryView } from '@core/ui/blocks';
import { InfraSwitchList } from './InfraSwitchList';
import { ModuleGroupCards } from './ModuleGroupCards';
import { ModuleSwitchDialog } from './ModuleSwitchDialog';
import { ModuleSwitchTable } from './ModuleSwitchTable';
import { useModuleSwitch } from './useModuleSwitch';

/**
 * Màn bật/tắt module (`/admin/settings/modules`).
 * Chỉ đọc từ module cấu hình (không tắt được), nên tắt module nào thì màn này vẫn mở để bật lại.
 */
export const ModuleSwitchesTab: React.FC = () => {
  const listQuery = useLiveQuery(MODULE_SWITCH_KEYS.list, moduleSwitchApi.getList, { tier: 'slow' });
  return <QueryView query={listQuery}>{(list) => <ModuleSwitchBoard list={list} />}</QueryView>;
};

/** Ba phần của màn: nhóm module, từng module, hạ tầng. */
const ModuleSwitchBoard: React.FC<{ list: ModuleSwitchList }> = ({ list }) => {
  const { question, nameOf, titleOf, isSending, pressSwitch, confirm, cancel } = useModuleSwitch(list);

  return (
    <div className="space-y-5">
      <ModuleGroupCards
        groups={list.groups}
        modules={list.modules}
        disabled={isSending}
        onSwitch={(key, enabled) => pressSwitch({ kind: 'group', key }, enabled)}
      />
      <ModuleSwitchTable
        modules={list.modules}
        nameOf={nameOf}
        disabled={isSending}
        onSwitch={(key, enabled) => pressSwitch({ kind: 'module', key }, enabled)}
      />
      <InfraSwitchList
        capabilities={list.capabilities}
        nameOf={nameOf}
        disabled={isSending}
        onSwitch={(key, enabled) => pressSwitch({ kind: 'infra', key }, enabled)}
      />
      {question && (
        <ModuleSwitchDialog
          question={question}
          title={titleOf(question.target)}
          nameOf={nameOf}
          loading={isSending}
          onConfirm={confirm}
          onCancel={cancel}
        />
      )}
    </div>
  );
};
