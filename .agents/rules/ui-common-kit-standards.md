# QUY CHUẨN COMMON UI KIT (`@core/ui`) — 66 COMPONENTS, MOTION & PERFORMANCE

Mọi màn hình trong `frontend/src/modules/**` và `frontend/src/project-modules/**` **BẮT BUỘC** sử dụng component chuẩn từ `@core/ui` (hoặc `@core/ui/{primitives,blocks,charts,layout}`). **CẤM** tự chế component trùng lặp hoặc import trực tiếp thư viện UI nền (`radix-ui`, `sonner`, `cmdk`, `vaul`, `react-day-picker`, `embla-carousel-react`, `react-resizable-panels`, `input-otp`).

> **Catalog tương tác (DEV):** Mở `/ui-kit` (hoặc `/_kit`) khi chạy `npm --prefix frontend run dev` để duyệt sống từng component `#01`–`#66` theo Light/Dark, Admin/Monitoring, 4 Accent Presets, VI/EN, LTR/RTL và Live CSS Override.

---

## 1. Bảng Tra Cứu 66 Component Chuẩn

| Nhóm | Component có sẵn trong `@core/ui` |
| :--- | :--- |
| **Primitives cơ bản (14)** | `Accordion`, `Alert`, `AspectRatio`, `Avatar` (`+Badge/Group`), `Badge`, `Button`, `ButtonGroup`, `Card`, `Collapsible`, `DirectionProvider`, `Kbd` (`+Group`), `Separator`, `Skeleton`, `Spinner`, `Toggle`, `ToggleGroup`, `Typography*` |
| **Form & Input (13)** | `Calendar`, `Checkbox`, `Combobox` (`+MultiCombobox`), `DatePicker` (`+DateRangePicker`), `Field` (`+Label/Description/Error/Set/Legend`), `Input`, `InputGroup`, `InputOTP`, `Label`, `NativeSelect`, `RadioGroup`, `Select`, `Slider`, `Switch`, `Textarea` |
| **Overlay & Menu (10)** | `AlertDialog`, `Command` (`+CommandDialog`), `ContextMenu`, `Dialog`, `Drawer`, `DropdownMenu`, `HoverCard`, `Menubar`, `Popover`, `Sheet` (4 phía), `Toaster` / `toast`, `Tooltip` / `Hint` |
| **Navigation & Layout (14)** | `AppShell`, `Breadcrumb` (composable + `items`), `Carousel` (`+Dots`), `Empty`, `Item` (`+Group`), `NavigationMenu`, `PageContainer`, `PageSection`, `PageSplitLayout`, `PageToolbar`, `Pagination`, `PaginationBar`, `Progress`, `ResizablePanelGroup` (`+Panel/Handle`), `ScrollArea`, `Sidebar`, `Tabs` (`default` \| `line`) |
| **Data & Charts (4)** | `Chart` (`EChart`, `TimeSeriesChart`, `StackedBarChart`, `Sparkline`, `DonutGauge`, `BarList`, `Heatmap`, `Gantt`, `MetricChart`), `CodeBlock` (filename, language, line numbers, highlight), `DataTable` (TanStack Table + `@tanstack/react-virtual`), `Table` (semantic nhẹ) |
| **AI, Chat & Trace (7)** | `Attachment` (`+List`), `Bubble`, `Marker`, `Message` (`+List`), `MessageScroller` (ResizeObserver auto-pin), `Questionnaire` (stepper/list), `Trace` (waterfall spans + JSON inspector) |

---

## 2. Quy Tắc Tổ Chức Thư Mục & API Chuẩn

- **Folder-per-Component (Bắt buộc khi component có ≥ 2 biến thể hoặc file helper):**
  - Component đơn giản 1 file ngắn giữ trực tiếp tại `src/core/ui/primitives/<name>.tsx` (vd: `kbd.tsx`, `label.tsx`, `spinner.tsx`, `switch.tsx`).
  - Component có nhiều biến thể hoặc helper/variants/types tách riêng **BẮT BUỘC** gom vào thư mục con cùng tên có `index.ts` barrel: `primitives/<name>/` (vd: `accordion/`, `alert/`, `button/`, `calendar/`, `command/`…), `blocks/<name>/` (vd: `attachment/`, `bubble/`), `charts/svg/`, và demo showcase tách nhỏ theo nhóm tại `kit/demos/`.
  - Consumer bên ngoài `@core/ui` **chỉ import qua barrel** `@core/ui` hoặc `@core/ui/{primitives,blocks,charts,layout}` để thay đổi cấu trúc nội bộ không gây breaking change.
- **`Button`**: Chỉ dùng `variant`: `'default' | 'secondary' | 'outline' | 'ghost' | 'destructive' | 'destructive-soft' | 'destructive-outline' | 'link'` và `size`: `'default' | 'xs' | 'sm' | 'lg' | 'icon' | 'icon-xs' | 'icon-sm' | 'icon-lg'`.
- **`Toast`**: Luôn `import { toast, Toaster } from '@core/ui/primitives'` (hoặc `@core/ui`); cấm `import ... from 'sonner'` ngoài `src/core/ui/primitives/toast/`.
- **`Textarea`**: Import từ `@core/ui/primitives` (tách riêng `textarea.tsx`).
- **`Sheet` / `Dialog`**: Dùng `showCloseButton?: boolean` (mặc định `true`).
- **`DropdownMenuItem`**: Dùng `variant="destructive"` cho hành động nguy hiểm.

---

## 3. Quy Tắc Motion & Performance (GPU-Only)

1. **Motion Tokens thống nhất** tại `src/core/theme/theme.css`:
   - Duration: `--duration-instant` (`100ms`), `--duration-fast` (`150ms`), `--duration-normal` (`200ms`), `--duration-slow` (`280ms`).
   - Easing: `--ease-standard`, `--ease-enter`, `--ease-exit`.
   - Utilities: `animate-fade-in/out`, `animate-zoom-in/out`, `animate-dialog-in/out`, `animate-slide-in/out-{left,right,top,bottom}`, `animate-accordion-down/up`, `animate-collapsible-down/up`, `animate-enter-up`.
2. **Chỉ animate thuộc tính GPU-composited** (`transform`, `opacity`). Không animate `top/left/margin/padding` gây layout thrashing.
3. **`prefers-reduced-motion: reduce`**: Đã bật toàn cục trong `theme.css`; mọi animation mới bắt buộc kế thừa cơ chế này.
4. **Hiệu năng Runtime & Bundle**:
   - Bảng dữ liệu dài (`> 100` dòng) bắt buộc bật `virtual` + `maxHeight` trên `DataTable`, hoặc phân trang server qua `Pagination` / `useCursorList`.
   - Không tạo `style={{ color / background }}` hay mã màu thô (`#hex`, `rgb`, `oklch`) ngoài `src/core/theme/`.
   - 100% chuỗi hiển thị phải đi qua `useLocale().t(...)` đối xứng `vi` / `en`.

---

## 4. Cổng Kiểm Tra Tự Động (`npm --prefix frontend run lint`)

1. `oxlint`: Kiểm tra chất lượng code & React rules.
2. `node scripts/check-hardcode.mjs`: Chặn mã màu cứng, inline color, và text chưa qua i18n `t()`.
3. `node scripts/check-ui-conventions.mjs`: Chặn import trực tiếp thư viện UI vendor ngoài `src/core/ui/**`, chặn button variant cũ (`primary`/`danger`), chặn thẻ form thô (`<input>`, `<textarea>`, `<select>`), chặn `<table>` thô và chặn `<Loader2 animate-spin>` (baseline = `0`).
