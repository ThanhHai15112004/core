import type {
  RegisteredSequenceRuleDefinition,
  SequenceManifestItem,
  SequenceRegistryService,
} from '@packages/kernel/index.js';
import type { UserIdentity } from '@packages/security/index.js';
import type { SequenceHistoryActionType } from '../enum/sequences.enum.js';
import type { SequenceRuleRepository } from '../repositories/sequence-rule.repository.js';

export interface SyncManifestSequencesParams {
  customSequences?: readonly SequenceManifestItem[] | undefined;
  registry: SequenceRegistryService;
  ruleRepository: SequenceRuleRepository;
}

/** Một lần thay đổi quy tắc sinh mã, dùng để ghi lịch sử và audit. */
export interface SequenceRuleChange {
  sequenceId: number;
  sequenceKey: string;
  action: SequenceHistoryActionType;
  oldState: Record<string, unknown> | null;
  newState: Record<string, unknown>;
  actor?: UserIdentity | undefined;
  reason: string;
}

export type { RegisteredSequenceRuleDefinition };
