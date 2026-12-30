export interface Point {
  x: number;
  y: number;
}

export interface Rect {
  left: number;
  top: number;
  right: number;
  bottom: number;
  width: number;
  height: number;
}

export interface SafeTriangle {
  apex: Point;
  topCorner: Point;
  bottomCorner: Point;
  side: 'right' | 'left';
}

/**
 * Tạo tam giác an toàn (Safe Cone) nối từ vị trí con trỏ tới cạnh gần nhất của submenu đang mở.
 * Khi người dùng rê chéo chuột từ dòng cha về phía submenu, mọi điểm nằm trong tam giác này
 * sẽ tạm khóa việc chuyển hover sang dòng anh em khác.
 */
export function buildSafeTriangle(cursor: Point, submenuRect: Rect, bufferPx = 14): SafeTriangle {
  const opensRight = submenuRect.left >= cursor.x;
  const edgeX = opensRight ? submenuRect.left : submenuRect.right;

  return {
    apex: { x: cursor.x, y: cursor.y },
    topCorner: { x: edgeX, y: submenuRect.top - bufferPx },
    bottomCorner: { x: edgeX, y: submenuRect.bottom + bufferPx },
    side: opensRight ? 'right' : 'left',
  };
}

function crossSign(p1: Point, p2: Point, p3: Point): number {
  return (p1.x - p3.x) * (p2.y - p3.y) - (p2.x - p3.x) * (p1.y - p3.y);
}

/** Kiểm tra O(1) xem điểm `p` có nằm trong (hoặc trên cạnh) tam giác `tri` không. */
export function isPointInTriangle(p: Point, tri: SafeTriangle): boolean {
  const d1 = crossSign(p, tri.apex, tri.topCorner);
  const d2 = crossSign(p, tri.topCorner, tri.bottomCorner);
  const d3 = crossSign(p, tri.bottomCorner, tri.apex);

  const hasNeg = d1 < 0 || d2 < 0 || d3 < 0;
  const hasPos = d1 > 0 || d2 > 0 || d3 > 0;
  return !(hasNeg && hasPos);
}

/** Giữ menu gốc nằm gọn trong khung nhìn (viewport) kèm khoảng đệm. */
export function computeMenuPosition(
  anchor: Point,
  menuSize: { width: number; height: number },
  viewport: { width: number; height: number },
  padding = 10,
): Point {
  const maxX = Math.max(padding, viewport.width - menuSize.width - padding);
  const maxY = Math.max(padding, viewport.height - menuSize.height - padding);
  return {
    x: Math.min(Math.max(padding, anchor.x), maxX),
    y: Math.min(Math.max(padding, anchor.y), maxY),
  };
}

/** Tính tọa độ mở submenu: ưu tiên bên phải dòng cha, tự lật sang trái nếu sát mép màn hình. */
export function computeSubmenuPosition(
  triggerRect: Rect,
  subSize: { width: number; height: number },
  viewport: { width: number; height: number },
  gap = 6,
  padding = 10,
): { x: number; y: number; side: 'right' | 'left' } {
  const rightX = triggerRect.right + gap;
  const fitsRight = rightX + subSize.width + padding <= viewport.width;
  const leftX = triggerRect.left - subSize.width - gap;
  const side: 'right' | 'left' = fitsRight || leftX < padding ? 'right' : 'left';
  const rawX = side === 'right' ? rightX : leftX;
  const x = Math.min(Math.max(padding, rawX), Math.max(padding, viewport.width - subSize.width - padding));
  const rawY = triggerRect.top - 6;
  const y = Math.min(Math.max(padding, rawY), Math.max(padding, viewport.height - subSize.height - padding));
  return { x, y, side };
}
