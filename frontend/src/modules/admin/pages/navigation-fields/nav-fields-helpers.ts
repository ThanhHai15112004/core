import type { MenuTreeNodeItem } from '../../services/admin-navigation-fields.api';

export const ALL_FILTER = '__all__';
export const NO_PARENT = '__none__';
export const MENU_CODE_REGEX = /^[a-z0-9][a-z0-9._-]*$/i;
export const FIELD_KEY_REGEX = /^[a-zA-Z][a-zA-Z0-9_]*$/;

export const MENU_POSITIONS = ['SIDEBAR', 'TOPBAR', 'FOOTER', 'SYSTEM_CONSOLE'] as const;

export const MENU_TYPES = [
  { code: 1, name: 'GROUP' },
  { code: 2, name: 'ITEM' },
  { code: 3, name: 'EXTERNAL' },
  { code: 4, name: 'ACTION' },
] as const;

export const CUSTOM_FIELD_DATA_TYPES = ['TEXT', 'NUMBER', 'DATE', 'BOOLEAN', 'SELECT'] as const;

/** Tách chuỗi CSV thành danh sách giá trị không rỗng. */
export function splitCsv(raw: string): string[] {
  return raw
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean);
}

export interface FlattenedTreeNode {
  readonly node: MenuTreeNodeItem;
  readonly depth: number;
}

/** Trải phẳng cây menu phân cấp để render danh sách thụt đầu dòng. */
export function flattenTreeNodes(
  nodes: readonly MenuTreeNodeItem[],
  depth = 0,
): FlattenedTreeNode[] {
  const result: FlattenedTreeNode[] = [];
  for (const node of nodes) {
    result.push({ node, depth });
    if (node.children.length > 0) {
      result.push(...flattenTreeNodes(node.children, depth + 1));
    }
  }
  return result;
}
