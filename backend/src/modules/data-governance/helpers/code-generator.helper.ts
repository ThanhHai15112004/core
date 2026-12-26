import {
  SEQUENCE_DATE_FORMAT,
  SEQUENCE_RESET_POLICY,
  SEQUENCE_STATUS,
  SequenceRegistryService,
  defaultSequenceRegistry,
} from '@packages/kernel/index.js';
import { DATA_GOVERNANCE_SEQUENCES } from '../enum/data-governance.enum.js';

/** Đăng ký quy tắc sinh mã dạng TIỀN TỐ-ngày-0001, đánh số lại mỗi ngày; đã có thì bỏ qua */
function ensureSequenceRuleRegistered(
  sequenceRegistry: SequenceRegistryService,
  key: string,
  prefix: string,
): void {
  if (sequenceRegistry.getRule(key)) return;
  sequenceRegistry.registerRule(
    {
      key,
      module: 'data-governance',
      name: prefix,
      description: null,
      prefix,
      suffix: '',
      separator: '-',
      dateFormat: SEQUENCE_DATE_FORMAT.YYYYMMDD,
      dateFormatName: 'YYYYMMDD',
      templatePattern: null,
      paddingLength: 4,
      startValue: 1,
      step: 1,
      resetPolicy: SEQUENCE_RESET_POLICY.DAILY,
      resetPolicyName: 'DAILY',
      scopeByUnit: false,
      timezone: 'Asia/Ho_Chi_Minh',
      isSystem: true,
      status: SEQUENCE_STATUS.ACTIVE,
    },
    { silent: true },
  );
}

/** Sinh mã kế tiếp cho yêu cầu dữ liệu cá nhân (DSAR), dạng DSAR-ngày-số thứ tự */
export async function nextDsarRequestCode(
  sequenceRegistry: SequenceRegistryService = defaultSequenceRegistry,
): Promise<string> {
  ensureSequenceRuleRegistered(sequenceRegistry, DATA_GOVERNANCE_SEQUENCES.DSAR_CODE, 'DSAR');
  const generated = await sequenceRegistry.nextCode(DATA_GOVERNANCE_SEQUENCES.DSAR_CODE);
  return generated.code;
}

/** Sinh mã kế tiếp cho lệnh tạm giữ pháp lý, dạng LHOLD-ngày-số thứ tự */
export async function nextLegalHoldCode(
  sequenceRegistry: SequenceRegistryService = defaultSequenceRegistry,
): Promise<string> {
  ensureSequenceRuleRegistered(
    sequenceRegistry,
    DATA_GOVERNANCE_SEQUENCES.LEGAL_HOLD_CODE,
    'LHOLD',
  );
  const generated = await sequenceRegistry.nextCode(DATA_GOVERNANCE_SEQUENCES.LEGAL_HOLD_CODE);
  return generated.code;
}
