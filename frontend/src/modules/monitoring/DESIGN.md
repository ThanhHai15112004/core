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
  - Card / Panel / TopBar: `#111b2e` (`bg-panel` / `bg-elevated`) kết hợp viền rõ `border-border` (`#243554`) và bóng nhẹ `shadow-sm`.
  - Hover / Sub-surface / Control Input: `#17243c` (`bg-panel-2`) với viền tương tác `border-border-strong` (`#32476b`) và hover `hover:border-primary/60` để `Input`, `Select`, `textarea` tách nổi khỏi nền panel tối; track thanh tiến trình `#1e2f4d` (`bg-panel-3`).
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
- **Typography (Thân thiện tiếng Việt, dễ đọc ở Dark Mode, không gạch chân)**:
  - UI text & số liệu KPI: `'Be Vietnam Pro'` (fallback `'Inter Variable'`, `font-sans`) kèm `tabular-nums` cho số đo; không áp dụng `font-mono` lên chữ tiếng Việt hay nhãn KPI; chỉ dùng `font-mono` cho HTTP route/code/key/JSON.
  - Thang cỡ chữ chuẩn (`theme.css`): `--text-2xs: 12px` (`0.75rem`), `--text-xs: 13px` (`0.8125rem`), `--text-sm: 14px` (`0.875rem`), `--text-base: 15px` (`0.9375rem`), `--text-md: 17px` (`1.0625rem`). Không dùng cỡ chữ nhỏ hơn `12px`.
  - Phân tầng nổi bật: Tiêu đề dòng/mục dùng `text-fg font-semibold`, thông số kỹ thuật phụ dùng `text-muted`; tuyệt đối không để mô tả dài làm nhiễu tiêu đề — chuyển phần giải thích dài vào `<Hint content={...}>` kèm icon `CircleAlert` (rê chuột mới xem).
  - Tuyệt đối không gạch chân (`underline`) trên liên kết, nhãn gợi ý hoặc nút thao tác.

- **Scrollbar mảnh & mờ (`tokens.css` & `theme.css`)**:
  - Kích thước `--ui-scrollbar-size: 5px` trên cả viewport và mọi vùng cuộn (`::-webkit-scrollbar` trực tiếp cho Chromium/WebKit và đặt `scrollbar-width`/`scrollbar-color` riêng trong `@supports (-moz-appearance: none)` cho Firefox để Chromium 121+ không bỏ qua ruleset WebKit).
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
   - **TopBar mang tiêu đề trang con**: Với mọi trang trừ `Overview`, `TopBar` hiển thị `icon` + tiêu đề trang + badge trạng thái (vd `5 thiếu` / `5 miss`) ở bên trái, cạnh `CommandPalette` (`Ctrl + K`); bên phải gồm `TimeRangePicker` (`dropdown`), `RefreshControl`, `ThemeToggle`, nút chuông (`Bell`) và **1 nút Bánh răng (`Settings` Popover)**. **Không lặp lại `PageHeader`** bên dưới TopBar để tiết kiệm không gian dọc.
   - **Settings Popover gọn (4 dòng, `w-60`)**: Chỉ giữ 4 hàng bấm trực tiếp: `Gồm /ops & /health` (Switch), `Ngôn ngữ`, `Kiểm tra Health`, `Khai báo sự cố` — không tiêu đề nhóm, không mô tả dài dòng, không cắt chữ nút.
   - **Sidebar gọn (Khai báo tĩnh ở FE)**: Menu định nghĩa tĩnh tại [navigation.ts](file:///home/thanhhai/Projects/myProjects/CoreProjects/core/frontend/src/modules/monitoring/constants/navigation.ts) để Ops Console luôn truy cập được ngay cả khi DB gặp sự cố; thu gọn mặc định các nhóm phụ (`debug`, `traffic`, `data`, `background`, `platform`). `SidebarVitals` chỉ giữ trạng thái + CPU / RAM / Ping thực (không vẽ sparkline giả).
2. **Trang Tổng quan vs Trang Con (`PageTabs` & `StatGrid`)**:
   - Trang `Overview` giữ Hero lời chào + badge trạng thái + nút `Xử lý ngay` (khi có lỗi).
   - Các trang con mở đầu thẳng bằng **4 thẻ KPI `<StatTile>`** trong `<StatGrid columns={4}>`, sau đó tới `<PageTabs>` dạng segmented pill với tab active nổi rõ (`bg-primary text-primary-fg shadow-sm`).
3. **Hàng KPI đầu trang (`StatGrid` + `StatTile`)**:
   - Luôn dùng `<StatTile>` tách bạch (4 cột chuẩn `xl:grid-cols-4`), không thay thế bằng thanh phẳng liền mạch; chỉ vẽ sparkline diện tích khi có `>= 2` điểm dữ liệu chuỗi thời gian thực.
4. **Mẫu Trang Danh sách Lớn & Tác vụ (`Master–Detail`, `Bulk Save`, `Synced Export`)**:
   - **Tách rõ Sửa được vs Chỉ xem**: Header mỗi panel gắn badge `Sửa trực tiếp` (`tone="ok"`) hoặc `Chỉ xem` (`tone="unknown"`).
   - **Master–Detail 2 cột (`230px–260px` + `1fr`)** cho dữ liệu hàng trăm dòng theo nhóm (`DynamicSettingsTab`, `EnvConfigTab`): sidebar trái lọc nhóm + ô tìm kiếm `useDeferredValue`; panel phải chỉ render nhóm đang chọn (hoặc tối đa `40` kết quả tìm kiếm).
   - **Sửa trực tiếp + Lưu hàng loạt (`Bulk Save`)**: Render control trực tiếp trên từng dòng (`React.memo`), không gắn hàng trăm `<RelativeTime>`, kèm thanh footer `Lưu thay đổi (N)` / `Hoàn tác` khi có thay đổi.
   - **Xử lý thiếu sót 1 chạm (`SecretsTab`)**: Sắp xếp mục thiếu/lỗi lên đầu, tự chọn sẵn mục thiếu lần đầu, đồng bộ ngay hộp tạo mẫu `.env` / sao chép 1 chạm bên cột phải (`8 + 4`).
5. **Lưới Bento Nội dung (`grid-cols-1 gap-4 xl:grid-cols-12`)**:
   - Chia tỷ lệ rõ ràng (`6 + 3 + 3`, `4 + 4 + 4`, hoặc `8 + 4`), 0 sub-tab lồng nhau.
   - Dùng `<Panel title={...} icon={...} hint={...} actions={...}>` để đồng nhất header.
   - Dải tín hiệu nền tảng (Lỗi HTTP / Tiến trình / Migration / Backup / Secrets / Releases) giữ gọn 4–6 chip tương tác điều hướng thẳng tới trang cần xử lý.
6. **Danh sách Cảnh báo / Sự kiện (`Left-Accent Card`)**:
   - Mỗi dòng cảnh báo dùng `rounded-xl border border-border border-l-[3px]` với `border-l-crit` / `border-l-warn` / `border-l-info`, nền `bg-panel-2`, icon tròn mềm bên trái và action bên phải.
7. **Biểu đồ (`TimeSeriesChart` / `MetricChart`)**:
   - Đường cong mượt (`smooth: 0.35`) kèm tô gradient dọc bên dưới khi có `area: true`.
   - Cột bo đầu trên (`borderRadius: [4, 4, 0, 0]`).
   - Thanh ngang / xếp hạng (`Top Endpoints`, `Resource Saturation`) dùng progress bar `h-1.5 rounded-full bg-panel-3` kết hợp `TONE_CLASS[tone].bg`.

---

## 4. Đa Ngôn Ngữ (`vi` / `en`), Hiệu Năng & Kiểm Tra Bắt Buộc

- **Độ phủ `vi` / `en` tuyệt đối**: Toàn bộ chuỗi UI (`ui.{vi,en}.ts`, `monitoring.{vi,en}.ts`, `monitoring-system-ops.{vi,en}.ts`), 22 mục Sidebar, `mon.badge.*`, `document.title`, enum Select/Badge, `ui.network.*` và `ui.time.ranges.*` phải khớp 100% key và tham số `{{...}}`.
- **Đồng bộ dữ liệu Backend khi đổi ngôn ngữ**: `LocaleProvider` cập nhật `document.documentElement.lang`; `DataProvider` tự động gọi `queryClient.invalidateQueries()` khi đổi ngôn ngữ để `/ops/*` và `/settings/*` tải lại với `Accept-Language` mới. Dữ liệu DB (`setting_groups`, `system_settings`) chuẩn hóa bằng cột `labels_json` / `descriptions_json` + phân giải sau cache.
- **Tải lười & Hiệu năng**: Query của tab không hiển thị phải đặt `enabled: tab === '...'`; bảng `> 40–50` dòng bật `virtual` trên `DataTable`.
- **Cô lập & Bảo mật**: Mọi API call dùng `monitoringFetchApi` (`services/monitoring-http.ts`), tuyệt đối không dùng `core_iam_*`.
- **Kiểm tra trước Commit**: Chạy `npm --prefix frontend run typecheck && npm --prefix frontend run lint && npm --prefix frontend test && npm --prefix frontend run build` — phải đạt `0` lỗi và `check-hardcode: OK`.
