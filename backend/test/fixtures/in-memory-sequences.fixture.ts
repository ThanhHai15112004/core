import { ConflictAppException, type SequenceRegistryService } from '@packages/kernel/index.js';
import type { AuditLogService } from '@packages/security/index.js';
import type { SequenceCounterEntity } from '@modules/sequences/entities/sequence-counter.entity.js';
import type { SequenceRuleHistoryEntity } from '@modules/sequences/entities/sequence-rule-history.entity.js';
import type { SequenceRuleEntity } from '@modules/sequences/entities/sequence-rule.entity.js';
import type { SequenceCounterRepository } from '@modules/sequences/repositories/sequence-counter.repository.js';
import type { SequenceRuleHistoryRepository } from '@modules/sequences/repositories/sequence-rule-history.repository.js';
import type { SequenceRuleRepository } from '@modules/sequences/repositories/sequence-rule.repository.js';
import { SequencesService } from '@modules/sequences/services/sequences.service.js';
import { createInMemoryTransactionManager } from './in-memory-transaction.fixture.js';

type AllocateRangeParams = Parameters<SequenceCounterRepository['allocateRange']>[0];

/** Bộ repository sinh mã giả lập, chỉ dùng cho test không có database. */
export function createInMemorySequenceStorage() {
  const rules = new Map<string, SequenceRuleEntity>();
  const counters = new Map<string, SequenceCounterEntity>();
  const histories = new Map<number, SequenceRuleHistoryEntity>();

  const ruleRepository = {
    findByKey: async (key: string) => rules.get(key.trim().toLowerCase()) ?? null,
    findFiltered: async () => [...rules.values()],
    saveEntity: async (data: SequenceRuleEntity) => {
      const sameKey = rules.get(data.sequenceKey);
      if (sameKey && sameKey.id !== data.id) {
        throw new ConflictAppException(`Duplicate sequence_key '${data.sequenceKey}'`);
      }
      const rule = { ...sameKey, ...data, id: data.id ?? rules.size + 1, updatedAt: new Date() };
      rules.set(rule.sequenceKey, rule);
      return rule;
    },
    insertIfMissing: async (data: SequenceRuleEntity) => {
      if (!rules.has(data.sequenceKey)) {
        rules.set(data.sequenceKey, { ...data, id: rules.size + 1, updatedAt: new Date() });
      }
    },
  } as unknown as SequenceRuleRepository;

  const counterRepository = {
    findAllCounters: async () => [...counters.values()],
    findBySequenceKey: async (sequenceKey: string) =>
      [...counters.values()].filter((c) => c.sequenceKey === sequenceKey),
    findCurrentCounter: async (sequenceKey: string, periodKey: string, unitScopeKey: string) =>
      [...counters.values()]
        .filter((c) => c.sequenceKey === sequenceKey)
        .filter((c) => c.periodKey === periodKey && c.unitScopeKey === unitScopeKey)
        .sort((a, b) => b.currentValue - a.currentValue)[0] ?? null,
    allocateRange: async (params: AllocateRangeParams) => {
      const uniqueKey = `${params.sequenceId}::${params.periodKey}::${params.unitScopeKey}`;
      const counter = counters.get(uniqueKey);
      const firstValue = counter
        ? Math.max(counter.currentValue + params.step, params.startValue)
        : params.startValue;
      const numbers = Array.from({ length: params.count }, (_, i) => firstValue + i * params.step);
      counters.set(uniqueKey, {
        ...(counter ?? params),
        currentValue: numbers.at(-1)!,
      } as SequenceCounterEntity);
      return numbers;
    },
    isCodeAlreadyUsed: async () => false,
  } as unknown as SequenceCounterRepository;

  const historyRepository = {
    saveEntity: async (data: SequenceRuleHistoryEntity) => {
      const history = { ...data, id: histories.size + 1, createdAt: new Date() };
      histories.set(history.id, history);
      return history;
    },
    findFiltered: async (filter?: { sequenceKey?: string }) =>
      [...histories.values()]
        .filter((h) => !filter?.sequenceKey || h.sequenceKey === filter.sequenceKey)
        .reverse(),
  } as unknown as SequenceRuleHistoryRepository;

  return {
    rules,
    histories,
    ruleRepository,
    counterRepository,
    historyRepository,
    transactionManager: createInMemoryTransactionManager(rules, counters, histories),
  };
}

/** SequencesService chạy trên bộ repository giả lập. */
export function createInMemorySequencesService(
  registry: SequenceRegistryService,
  auditLogService?: AuditLogService,
): SequencesService {
  const storage = createInMemorySequenceStorage();
  return new SequencesService(
    storage.ruleRepository,
    storage.counterRepository,
    storage.historyRepository,
    storage.transactionManager,
    registry,
    auditLogService,
  );
}
