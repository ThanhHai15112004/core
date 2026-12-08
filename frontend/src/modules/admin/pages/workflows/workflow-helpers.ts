import type { WorkflowInstanceItem } from '../../services/admin-workflows.api';

export const ALL_FILTER = '__all__';
export const WORKFLOW_CODE_REGEX = /^[a-z0-9][a-z0-9._-]*$/i;

export const INSTANCE_STATUS_OPTIONS = [
  'RUNNING',
  'COMPLETED',
  'REJECTED',
  'CANCELLED',
  'EXPIRED',
] as const;

export function statusTone(statusName: string): 'ok' | 'info' | 'warn' | 'crit' | undefined {
  switch (statusName.toUpperCase()) {
    case 'COMPLETED':
    case 'ACTIVE':
    case 'APPROVED':
    case 'FINAL_APPROVED':
      return 'ok';
    case 'RUNNING':
    case 'PENDING':
    case 'INTERMEDIATE':
      return 'info';
    case 'CANCELLED':
    case 'DRAFT':
    case 'RETURNED':
      return 'warn';
    case 'REJECTED':
    case 'EXPIRED':
    case 'FINAL_REJECTED':
      return 'crit';
    default:
      return undefined;
  }
}

export function splitCsv(raw: string): string[] {
  return raw
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean);
}

export function toDateTimeLocal(iso: string | null): string {
  if (!iso) return '';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

export function fromDateTimeLocal(local: string): string | null {
  const trimmed = local.trim();
  if (!trimmed) return null;
  const date = new Date(trimmed);
  if (Number.isNaN(date.getTime())) return null;
  return date.toISOString();
}

export interface WorkflowKanbanColumn {
  readonly stateCode: string;
  readonly stateName: string;
  readonly items: WorkflowInstanceItem[];
}

export function groupInstancesByState(
  instances: readonly WorkflowInstanceItem[],
): WorkflowKanbanColumn[] {
  const map = new Map<string, WorkflowKanbanColumn>();
  for (const item of instances) {
    const existing = map.get(item.currentStateCode);
    if (existing) {
      existing.items.push(item);
    } else {
      map.set(item.currentStateCode, {
        stateCode: item.currentStateCode,
        stateName: item.currentStateName || item.currentStateCode,
        items: [item],
      });
    }
  }
  return Array.from(map.values());
}
