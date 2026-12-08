import { ORG_UNIT_STATUS, ORG_UNIT_TYPE } from '../../../organizations/enum/organizations.enum';
import type { OrganizationTreeNode } from '../../../organizations/types/organizations.types';

export interface OrgTypeMeta {
  readonly code: number;
  readonly i18nKey: 'headquarters' | 'branch' | 'department' | 'team';
  readonly pillClass: string;
}

export const ORG_TYPE_META: readonly OrgTypeMeta[] = [
  {
    code: ORG_UNIT_TYPE.HEADQUARTERS,
    i18nKey: 'headquarters',
    pillClass: 'bg-pastel-violet-bg text-pastel-violet-fg',
  },
  {
    code: ORG_UNIT_TYPE.BRANCH,
    i18nKey: 'branch',
    pillClass: 'bg-pastel-sky-bg text-pastel-sky-fg',
  },
  {
    code: ORG_UNIT_TYPE.DEPARTMENT,
    i18nKey: 'department',
    pillClass: 'bg-pastel-mint-bg text-pastel-mint-fg',
  },
  {
    code: ORG_UNIT_TYPE.TEAM,
    i18nKey: 'team',
    pillClass: 'bg-pastel-amber-bg text-pastel-amber-fg',
  },
];

export interface OrgStatusMeta {
  readonly code: 1 | 2 | 3;
  readonly i18nKey: 'active' | 'inactive' | 'archived';
  readonly pillClass: string;
}

export const ORG_STATUS_META: readonly OrgStatusMeta[] = [
  {
    code: ORG_UNIT_STATUS.ACTIVE,
    i18nKey: 'active',
    pillClass: 'bg-pastel-mint-bg text-pastel-mint-fg',
  },
  {
    code: ORG_UNIT_STATUS.INACTIVE,
    i18nKey: 'inactive',
    pillClass: 'bg-pastel-amber-bg text-pastel-amber-fg',
  },
  {
    code: ORG_UNIT_STATUS.ARCHIVED,
    i18nKey: 'archived',
    pillClass: 'bg-panel-2 text-muted',
  },
];

export function resolveOrgTypeMeta(type: number): OrgTypeMeta {
  return ORG_TYPE_META.find((t) => t.code === type) ?? ORG_TYPE_META[2];
}

export function resolveOrgStatusMeta(status: number): OrgStatusMeta {
  return ORG_STATUS_META.find((s) => s.code === status) ?? ORG_STATUS_META[0];
}

export function flattenOrgTree(nodes: readonly OrganizationTreeNode[]): OrganizationTreeNode[] {
  const result: OrganizationTreeNode[] = [];
  const visit = (list: readonly OrganizationTreeNode[]) => {
    for (const node of list) {
      result.push(node);
      if (node.children.length > 0) visit(node.children);
    }
  };
  visit(nodes);
  return result;
}

export function findTreeNode(
  nodes: readonly OrganizationTreeNode[],
  id: number | null,
): OrganizationTreeNode | null {
  if (id === null) return null;
  for (const node of nodes) {
    if (node.id === id) return node;
    const found = findTreeNode(node.children, id);
    if (found) return found;
  }
  return null;
}

export function collectAllNodeIds(nodes: readonly OrganizationTreeNode[]): number[] {
  return flattenOrgTree(nodes).map((n) => n.id);
}

export function collectSubtreeIds(node: OrganizationTreeNode): Set<number> {
  const ids = new Set<number>([node.id]);
  for (const child of flattenOrgTree(node.children)) {
    ids.add(child.id);
  }
  return ids;
}

export function downloadOrgBase64File(base64: string, fileName: string, mimeType: string): void {
  const bytes = Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));
  const blob = new Blob([bytes], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  link.click();
  URL.revokeObjectURL(url);
}

export async function readOrgFileAsBase64(file: File): Promise<string> {
  const buffer = await file.arrayBuffer();
  const bytes = new Uint8Array(buffer);
  let binary = '';
  for (const byte of bytes) {
    binary += String.fromCharCode(byte);
  }
  return btoa(binary);
}
