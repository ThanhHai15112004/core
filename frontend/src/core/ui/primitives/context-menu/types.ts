import type React from 'react';

export interface ContextMenuSeparatorEntry {
  type: 'separator';
  id?: string;
}

export interface ContextMenuLabelEntry {
  type: 'label';
  id?: string;
  label: React.ReactNode;
}

export interface ContextMenuActionEntry {
  type?: 'item';
  id: string;
  label: React.ReactNode;
  icon?: React.ReactNode;
  shortcut?: React.ReactNode;
  disabled?: boolean;
  variant?: 'default' | 'destructive';
  /** Khi hàm trả về Promise, dòng vừa bấm sẽ hiện Spinner → dấu tích xanh trước khi đóng menu. */
  onSelect?: () => void | Promise<void>;
}

export interface ContextMenuToggleEntry {
  type: 'toggle';
  id: string;
  label: React.ReactNode;
  icon?: React.ReactNode;
  shortcut?: React.ReactNode;
  checked: boolean;
  disabled?: boolean;
  onCheckedChange: (checked: boolean) => void;
  /** Giữ menu mở sau khi bật/tắt để quan sát thay đổi tức thì (mặc định `true`). */
  keepOpen?: boolean;
}

export interface ContextMenuSubmenuEntry {
  type: 'submenu';
  id: string;
  label: React.ReactNode;
  icon?: React.ReactNode;
  disabled?: boolean;
  items: readonly ContextMenuEntry[];
}

export type ContextMenuEntry =
  | ContextMenuSeparatorEntry
  | ContextMenuLabelEntry
  | ContextMenuActionEntry
  | ContextMenuToggleEntry
  | ContextMenuSubmenuEntry;

export interface SafeConeContextMenuProps {
  /** Danh sách mục hiển thị trong menu chuột phải (hỗ trợ submenu lồng nhau, toggle, separator, async loading). */
  items: readonly ContextMenuEntry[];
  /** Vùng kích hoạt chuột phải (trigger area). */
  children: React.ReactNode;
  /** Tự động thêm mục bật/tắt "Visualise Safe Cone" vào cuối nhóm chính (hoặc tự điều khiển qua prop). */
  showSafeConeOption?: boolean;
  /** Điều khiển trạng thái vẽ vùng nón an toàn (controlled). */
  visualizeSafeCone?: boolean;
  /** Giá trị mặc định cho trạng thái vẽ vùng nón an toàn (uncontrolled). */
  defaultVisualizeSafeCone?: boolean;
  onVisualizeSafeConeChange?: (value: boolean) => void;
  /** Độ rộng tối thiểu của bảng menu (mặc định `min-w-56`). */
  menuClassName?: string;
  className?: string;
  /** Gọi khi trạng thái đóng/mở menu thay đổi. */
  onOpenChange?: (open: boolean) => void;
}
