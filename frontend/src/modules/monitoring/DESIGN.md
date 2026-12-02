# Core Ops Monitoring — Design System Specification (`DESIGN.md`)

Tài liệu quy chuẩn giao diện cho phân hệ DevOps Control Plane (`/monitoring`), được thiết kế theo phong cách **Dual-Surface Telemetry**: **Dark Mode làm mặc định** (Sidebar `#080e1c` + Canvas `#0b1120` + Card `#111b2e`) kèm tùy chọn Light Mode (Sidebar Navy `#111c33` + Canvas sáng `#f4f7fb` + Card trắng), thẻ bo tròn đổ bóng nhẹ, KPI sparkline, biểu đồ mượt với tooltip tối và lưới Bento phân cấp rõ ràng.

---

## 1. Hệ thống Màu sắc & Theme Tokens (`src/core/theme/tokens.css` & `theme.css`)

> **Quy tắc bất biến**: Component tuyệt đối **không** viết mã màu (`#hex`, `rgb()`, `rgba()`, `hsl()`, `oklch()`) hay inline style màu (`style={{ color: ... }}`). Mọi màu sắc phải dùng Tailwind utility map từ `@theme inline` hoặc `TONE_CLASS` (`@core/theme`).

### 1.1. Chế độ mặc định: Dark Mode Telemetry
- **Sidebar (`bg-sidebar`, `bg-sidebar-surface`, `border-sidebar-border`)**:
  - Nền Sidebar chính: `#080e1c` (`bg-sidebar`)
  - Card trạng thái trong sidebar: `#111b2e` (`bg-sidebar-surface`)
  - Chữ chính / phụ / mờ: `text-sidebar-fg` (`#f1f5f9`), `text-sidebar-muted` (`#94a3b8`), `text-sidebar-faint` (`#64748b`)
  - Mục đang chọn (Active Nav Pill): nền `bg-sidebar-active` (`#2563eb`), chữ `text-sidebar-active-fg` (`#ffffff`), bo góc `rounded-lg`, bỏ vạch kẻ dọc cũ.
  - Badge cảnh báo trên sidebar: pill tròn `rounded-full bg-crit text-primary-fg`.
- **Nền & Card vùng nội dung (`bg-bg`, `bg-panel`, `bg-panel-2`)**:
  - Nền canvas: `#0b1120` (`bg-bg`).
  - Card / Panel / TopBar: `#111b2e` (`bg-panel` / `bg-elevated`) kết hợp viền mảnh `border-border` (`#1e2d47`) và bóng nhẹ `shadow-sm`.
  - Hover / Sub-surface: `#17243c` (`bg-panel-2`), track thanh tiến trình `#1e2f4d` (`bg-panel-3`).
- **Màu nhấn & Trạng thái ngữ nghĩa**:
  - Primary / Info: `#3b82f6` / `#38bdf8` (`bg-primary`, `text-info-fg`, `bg-info-bg`)
  - Healthy / OK (Emerald): `#22c55e` / `#4ade80` (`text-ok-fg`, `bg-ok-bg`, `bg-ok`)
  - Warning (Amber): `#f59e0b` / `#fbbf24` (`text-warn-fg`, `bg-warn-bg`, `bg-warn`)
  - Critical / Error (Coral Red): `#ef4444` / `#f87171` (`text-crit-fg`, `bg-crit-bg`, `bg-crit`)
- **Chart Series & Floating Dark Tooltip**:
  - Series chính: `series-1` (`#3b82f6` Blue), `series-2` (`#a78bfa` Purple), `series-3` (`#34d399` Emerald), `series-4` (`#fbbf24` Amber), `series-5` (`#f87171` Red).
  - Tooltip biểu đồ: nền tối `#0f172a` với chữ sáng `#e2e8f0` (`--ui-chart-tooltip-*`) và bo góc `10px`.

### 1.2. Light Mode Parity
- Khi người dùng chuyển sang Light Mode (`ThemeToggle`), hệ thống giữ Sidebar Navy đậm `#111c33` kết hợp nền canvas sáng `#f4f7fb` và thẻ trắng `#ffffff`.

---

## 2. Hình học, Đổ bóng & Kiểu chữ

- **Bo góc (Border Radius)**:
  - Card / Panel / Modal: `rounded-xl` (`12px`) hoặc `rounded-2xl` cho hero card.
  - Input / Button / Nav item: `rounded-lg` (`8px`) hoặc `rounded-xl` cho search bar trên TopBar.
  - Badge / Pill / Avatar: `rounded-full` hoặc `rounded-md`.
- **Đổ bóng (Elevation)**:
  - Card mặc định: `border border-border bg-panel shadow-sm`.
  - Card có tương tác (clickable KPI card): `hover:border-border-strong hover:shadow-md transition-all`.
- **Typography (Thân thiện tiếng Việt, không gạch chân)**:
  - UI text & số liệu KPI: `'Be Vietnam Pro'` (fallback `'Inter Variable'`, `font-sans`) kèm `tabular-nums` cho số đo; không áp dụng `font-mono` lên chữ tiếng Việt hay nhãn KPI; chỉ dùng `font-mono` cho HTTP route/code/JSON.
  - Tuyệt đối không gạch chân (`underline`) trên liên kết, nhãn gợi ý hoặc nút thao tác.

- **Scrollbar mảnh & mờ (`tokens.css` & `theme.css`)**:
  - Kích thước `--ui-scrollbar-size: 5px` trên cả viewport và mọi vùng cuộn (`::-webkit-scrollbar` trực tiếp cho Chromium/WebKit và `@supports (-moz-appearance: none)` cho Firefox), track trong suốt.
  - Ở trạng thái nghỉ rất mờ (`--ui-scrollbar-thumb`), sáng vừa khi rê vào vùng cuộn (`--ui-scrollbar-thumb-hover`) và đậm rõ khi rê trực tiếp lên thanh cuộn (`--ui-scrollbar-thumb-active`).

---

## 3. Thư viện Component Dùng Chung (`@core/ui`) & Khung Bố cục

Mọi trang mới trong toàn hệ thống phải **ưu tiên import và tái sử dụng** các component chuẩn từ `@core/ui` (hoặc `@core/ui/{primitives,layout,blocks,charts}`), không tự viết lại HTML/CSS rời rạc:

| Nhóm | Component dùng chung | Vai trò chuẩn |
| :--- | :--- | :--- |
| **Primitives** | `Button`, `Badge`, `Input`, `Select`, `Switch`, `Popover`, `DropdownMenu`, `Dialog`, `Sheet`, `Tabs`, `Skeleton`, `Hint` (`Tooltip`) | Điều khiển nguyên tử đồng bộ bán kính `rounded-lg`, focus ring và theme tokens. |
| **Layout (Menu & Header)** | `AppShell`, `Sidebar`, `TopBar`, `CommandPalette`, `TimeRangePicker`, `RefreshControl`, `ThemeToggle`, `LocaleToggle`, `Breadcrumb` | Khung ứng dụng, menu trái đa nhóm thu gọn, thanh header đỉnh gọn và bảng lệnh `Ctrl + K`. |
| **Blocks (Nội dung)** | `PageHeader`, `Panel`, `PanelGrid`, `PanelState`, `StatTile`, `StatGrid`, `DataTable`, `UsageBar`, `StatusDot`, `DetailSheet`, `ConfirmDialog`, `FilterBar` | Tiêu đề trang, khung card Bento, thẻ KPI (hỗ trợ `icon`, `trendArea`), bảng phân trang và hộp thoại chi tiết. |
| **Charts (Biểu đồ)** | `DonutGauge`, `Sparkline`, `MetricChart`, `TimeSeriesChart`, `StackedBarChart`, `BarList`, `Heatmap`, `Gantt` | Vòng tròn sức khỏe, sparkline diện tích mượt `w-full`, biểu đồ đường/cột chuẩn tooltip tối. |

Khung bố cục & nguyên tắc **chỉ hiển thị thông tin có giá trị (Signal over Noise)**:

1. **TopBar & Sidebar (`MonitoringShell`)**:
   - **TopBar tối giản**: ô tìm kiếm lệnh `CommandPalette` (`Ctrl + K`), `TimeRangePicker` (dạng `dropdown`), `RefreshControl`, `ThemeToggle`, nút chuông cảnh báo (`Bell` + badge sự cố) và **1 nút Bánh răng (`Settings` Popover)**. Không gắn badge kỹ thuật thừa (`core-backend · DEV`).
   - **Settings Popover gọn (4 dòng, `w-60`)**: Chỉ giữ 4 hàng bấm trực tiếp: `Gồm /ops & /health` (Switch), `Ngôn ngữ`, `Kiểm tra Health`, `Khai báo sự cố` — không tiêu đề nhóm, không mô tả dài dòng, không cắt chữ nút.
   - **Sidebar gọn**: Không đặt ô tìm kiếm trùng; thu gọn mặc định các nhóm phụ (`debug`, `traffic`, `data`, `background`, `platform`). `SidebarVitals` chỉ giữ trạng thái + CPU / RAM / Ping thực (không vẽ sparkline giả).
2. **Hero Header mỗi trang**:
   - Bên trái: Tiêu đề trang (`text-xl font-bold tracking-tight text-fg`) + badge trạng thái chữ thường dễ đọc (`Ổn định`, `Cảnh báo`...) + mô tả ngắn 1 dòng. Không hiển thị `Core v1.0.0` hay thông số dev thừa.
   - Bên phải: Chỉ hiện nút hành động khi có sự cố cần xử lý ngay (`inspectIssue`).
3. **Hàng KPI đầu trang (`StatGrid` + `StatTile`)**:
   - Chỉ vẽ sparkline diện tích khi có dữ liệu chuỗi thời gian thực (`>= 2` mẫu); tuyệt đối không vẽ sparkline giả/tĩnh khi chưa có lịch sử.
4. **Lưới Bento Nội dung (`grid-cols-1 gap-4 xl:grid-cols-12`)**:
   - Chia tỷ lệ rõ ràng (`6 + 3 + 3`, `4 + 4 + 4`, hoặc `8 + 4`), tránh nhồi nhiều sub-tab lồng nhau.
   - Dùng `<Panel title={...} icon={...} actions={...}>` để đồng nhất header có icon bên trái tiêu đề và nút `Xem tất cả →` / `Chi tiết →` bên phải.
   - Dải tín hiệu nền tảng (Migrations / Backup / Secrets / Releases) **chỉ hiển thị khi có mục cần xử lý** (pending/quá hạn/thiếu secret/có bản cập nhật).
5. **Danh sách Cảnh báo / Sự kiện (`Left-Accent Card`)**:
   - Mỗi dòng cảnh báo dùng `rounded-xl border border-border border-l-[3px]` với `border-l-crit` / `border-l-warn` / `border-l-info`, nền `bg-panel-2`, icon tròn mềm bên trái và action bên phải.
6. **Biểu đồ (`TimeSeriesChart` / `MetricChart`)**:
   - Đường cong mượt (`smooth: 0.35`) kèm tô gradient dọc bên dưới khi có `area: true`.
   - Cột bo đầu trên (`borderRadius: [4, 4, 0, 0]`).
   - Thanh ngang / xếp hạng (`Top Endpoints`, `Resource Saturation`) dùng progress bar `h-1.5 rounded-full bg-panel-3` kết hợp `TONE_CLASS[tone].bg`.

---

## 4. Quy tắc Bắt buộc trước khi Commit

- Toàn bộ chuỗi hiển thị trên UI phải đi qua `t('mon....')` trong `monitoring.vi.ts` và `monitoring.en.ts`.
- Mọi trang `/monitoring` phải sử dụng `monitoringFetchApi` (`services/monitoring-http.ts`), tuyệt đối không import HTTP client hay auth token của app chính (`core_iam_*`).
- Chạy `npm --prefix frontend run typecheck && npm --prefix frontend run lint && npm --prefix frontend test` — phải đạt `0` lỗi và `check-hardcode: OK`.
