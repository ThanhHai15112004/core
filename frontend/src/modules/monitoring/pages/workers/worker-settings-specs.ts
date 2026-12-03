export type WorkerSettingKey =
  | 'queue.worker.critical_concurrency'
  | 'queue.worker.notifications_concurrency'
  | 'queue.worker.heavy_concurrency'
  | 'queue.worker.events_concurrency'
  | 'queue.retry.max_attempts'
  | 'queue.retry.max_attempts_cap'
  | 'queue.retry.backoff_type'
  | 'queue.retry.backoff_delay_ms'
  | 'queue.retry.backoff_jitter'
  | 'queue.retry.storm_per_min'
  | 'queue.execution.timeout_ms'
  | 'queue.ops.require_rbac';

export interface WorkerSettingSpec {
  readonly key: WorkerSettingKey;
  readonly group: 'concurrency' | 'retryBackoff' | 'executionRbac';
  readonly valueType: 'NUMBER' | 'BOOLEAN' | 'SELECT';
  readonly min?: number;
  readonly max?: number;
  readonly integerOnly?: boolean;
  readonly step?: string;
  readonly options?: readonly ('exponential' | 'fixed')[];
  readonly defaultValue: number | boolean | string;
}

export const WORKER_SETTING_SPECS: readonly WorkerSettingSpec[] = [
  // Concurrency 4 queues
  {
    key: 'queue.worker.critical_concurrency',
    group: 'concurrency',
    valueType: 'NUMBER',
    min: 1,
    max: 100,
    integerOnly: true,
    step: '1',
    defaultValue: 10,
  },
  {
    key: 'queue.worker.notifications_concurrency',
    group: 'concurrency',
    valueType: 'NUMBER',
    min: 1,
    max: 100,
    integerOnly: true,
    step: '1',
    defaultValue: 8,
  },
  {
    key: 'queue.worker.heavy_concurrency',
    group: 'concurrency',
    valueType: 'NUMBER',
    min: 1,
    max: 32,
    integerOnly: true,
    step: '1',
    defaultValue: 2,
  },
  {
    key: 'queue.worker.events_concurrency',
    group: 'concurrency',
    valueType: 'NUMBER',
    min: 1,
    max: 100,
    integerOnly: true,
    step: '1',
    defaultValue: 5,
  },

  // Retry & Backoff
  {
    key: 'queue.retry.max_attempts',
    group: 'retryBackoff',
    valueType: 'NUMBER',
    min: 1,
    max: 10,
    integerOnly: true,
    step: '1',
    defaultValue: 3,
  },
  {
    key: 'queue.retry.max_attempts_cap',
    group: 'retryBackoff',
    valueType: 'NUMBER',
    min: 1,
    max: 20,
    integerOnly: true,
    step: '1',
    defaultValue: 10,
  },
  {
    key: 'queue.retry.backoff_type',
    group: 'retryBackoff',
    valueType: 'SELECT',
    options: ['exponential', 'fixed'],
    defaultValue: 'exponential',
  },
  {
    key: 'queue.retry.backoff_delay_ms',
    group: 'retryBackoff',
    valueType: 'NUMBER',
    min: 100,
    max: 300_000,
    integerOnly: true,
    step: '100',
    defaultValue: 1_000,
  },
  {
    key: 'queue.retry.backoff_jitter',
    group: 'retryBackoff',
    valueType: 'NUMBER',
    min: 0,
    max: 1,
    integerOnly: false,
    step: '0.05',
    defaultValue: 0.3,
  },
  {
    key: 'queue.retry.storm_per_min',
    group: 'retryBackoff',
    valueType: 'NUMBER',
    min: 1,
    max: 100_000,
    integerOnly: true,
    step: '10',
    defaultValue: 100,
  },

  // Execution & RBAC
  {
    key: 'queue.execution.timeout_ms',
    group: 'executionRbac',
    valueType: 'NUMBER',
    min: 1_000,
    max: 3_600_000,
    integerOnly: true,
    step: '1000',
    defaultValue: 60_000,
  },
  {
    key: 'queue.ops.require_rbac',
    group: 'executionRbac',
    valueType: 'BOOLEAN',
    defaultValue: false,
  },
];
