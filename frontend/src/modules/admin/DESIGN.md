# Core Admin — Design System Specification (`DESIGN.md`)

Tài liệu quy chuẩn giao diện cho phân hệ **Core Admin Portal (`/admin/*`)**, thiết kế theo phong cách **Minimalist SaaS & Bento Grid** (tinh thần AdminCN, ShadcnSpace, Shadcnblocks và thẻ pastel dịu mắt kiểu Networth):
- **Mặc định Light Mode** (`#fafafa` canvas, `#ffffff` Bento card, viền mảnh `1px #e4e4e7`) kèm **Dark Mode** (`#09090b` canvas, `#111113` card, viền `#27272a`).
- **4 bảng màu nhấn (`Accent Presets`)**: `neutral` (đơn sắc Shadcn mặc định `#18181b` / `#fafafa`), `blue`, `teal`, `violet` — đổi trực tiếp 1 chạm qua `<AccentPicker />`.
- **Ưu tiên Icon, Ít Chữ, Chiều sâu Doanh nghiệp (Progressive Disclosure)**: bề mặt gọn thoáng bằng icon + badge ngắn, chi tiết nghiệp vụ sâu mở trong Slide-over Drawer / Master–Detail / Tab con.

---

## 1. Hệ thống Token & Tách biệt với `/monitoring`

> **Quy tắc bất biến**: Component tuyệt đối **không** viết mã màu (`#hex`, `rgb()`, `rgba()`, `hsl()`, `oklch()`) hay inline style màu. Toàn bộ màu dùng Tailwind utility map từ `@theme inline` (`theme.css`) và `TONE_CLASS` (`@core/theme`).

- **Cách ly bề mặt (`data-surface`)**:
  - `AdminApp` bọc `<ThemeProvider surface="admin" storageKey={ADMIN_THEME_STORAGE_KEY} defaultTheme={DEFAULT_ADMIN_THEME} accentStorageKey={ADMIN_ACCENT_STORAGE_KEY} defaultAccent={DEFAULT_ADMIN_ACCENT}>`.
  - `/monitoring` giữ nguyên mặc định `surface="monitoring"` (`tokens.css`) nên không bị ảnh hưởng khi phát triển Admin.
- **File nguồn token Admin**: [admin-tokens.css](file:///home/thanhhai/Projects/myProjects/CoreProjects/core/frontend/src/core/theme/admin-tokens.css).
- **Bảng màu ngữ nghĩa & Bento Pastel**:
  - Nền & Card: `bg-bg`, `bg-panel`, `bg-panel-2`, `border-border`, `border-border-strong`.
  - Màu nhấn động theo Preset: `bg-primary`, `text-primary-fg`, `bg-accent-soft`, `text-accent-soft-fg`.
  - Biểu đồ mini & cột nổi bật: `bg-chart-main` / `bg-chart-soft`.
  - Nhãn Pastel dịu mắt: `bg-pastel-mint-bg text-pastel-mint-fg`, `bg-pastel-sky-bg text-pastel-sky-fg`, `bg-pastel-amber-bg text-pastel-amber-fg`, `bg-pastel-rose-bg text-pastel-rose-fg`, `bg-pastel-violet-bg text-pastel-violet-fg`.

---

## 2. Hình học, Typography & Quy tắc Icon-First

- **Bo góc & Bóng đổ**:
  - Bento Card / Panel chính: `rounded-[14px]` (`rounded-bento` hoặc `rounded-xl`), viền `1px border-border`, bóng siêu nhẹ `shadow-sm` (ưu tiên đường viền mảnh thay vì bóng nặng).
  - Control, nút bấm, pill menu: `rounded-lg`.
  - Badge trạng thái, avatar, chấm màu: `rounded-full`.
- **Typography**:
  - Font chữ: `'Be Vietnam Pro', 'Inter Variable'` (`font-sans`), số liệu bảng & KPI bắt buộc dùng `tabular-nums`.
  - Cỡ chữ tối thiểu `12px` (`text-xs` / `--text-2xs`), không gạch chân (`underline`) trên link hoặc nút.
  - Chỉ dùng `font-mono` cho mã định danh (`EMP-104`, `REQ-108`), khóa kỹ thuật, JSON, hoặc IP.
- **Nguyên tắc Icon-First & Chống dư thừa chữ**:
  - **TopBar (`56px`)**: Nút thu gọn Sidebar + Tiêu đề ngắn (1–3 từ) ở bên trái; cụm nút icon ở bên phải gồm: `CommandPalette` (`⌘K`), `<AccentPicker />` (icon Palette + chấm màu), `<LocaleToggle />` (icon Globe + `VI`/`EN`), `<ThemeToggle />` (icon Sun/Moon), Chuông thông báo, Avatar tài khoản.
  - **Cấm lặp tiêu đề**: Không đặt `<PageHeader>` lặp lại tên trang bên dưới TopBar (trừ lời chào ở Tổng quan nếu cần).
  - **Thao tác trên bảng & thẻ**: Cột MFA/Xác thực dùng icon (`ShieldCheck` / `ShieldOff`), thao tác dòng dùng nút icon kèm `<Hint content={...}>` (chỉ hiện chữ khi rê chuột), nút `+ Mới` / `Xuất` ngắn gọn.

---

## 3. 5 Mẫu Bố Cục Chuẩn cho Toàn Bộ Admin

Mọi màn hình trong `/admin/*` phải áp dụng đúng 1 trong 5 mẫu bố cục dưới đây (tái sử dụng `@core/ui`):

1. **Bento Overview Grid (`OverviewPage`)**:
   - Hàng 1: 4 thẻ KPI (`StatGrid columns={4}`) nhỏ gọn kèm icon màu pastel và mini-chart SVG/ECharts (cột chồng, cột đơn, sparkline, vòng donut).
   - Hàng 2: Lưới bất đối xứng `8 cols + 4 cols` (biểu đồ hoạt động theo kỳ `7D / 7M` kèm 2 ô tổng kết + khối tăng trưởng phiên).
   - Hàng 3: 2 Bento card (`Yêu cầu chờ duyệt` có link tới Kanban + `Nhật ký gần đây`).
2. **Tier-2 Sub-Tabs + DataTable + Slide-over Detail Drawer** *(cho `Users`, `Roles`, `Sessions`, `Webhooks`, `Payments`, `Audit`...)*:
   - Thanh sub-tab mảnh có đường gạch dưới `border-b-2 border-primary` chuyển các phân hệ cùng nhóm.
   - Bảng trong 1 Bento card duy nhất: thanh lọc segmented pill + ô tìm nhanh + bảng thưa thoáng; bấm dòng mở **Drawer bên phải** để xem/sửa đa tab (Hồ sơ, Vai trò, Đơn vị, MFA, Phiên, Lịch sử) mà không rời danh sách.
3. **Master–Detail 2 Cột (`240px–280px` + `1fr`)** *(cho `Organizations`, `Codes`, `Settings`, `Localization`, `Navigation`, `Files`)*:
   - Cột trái: Cây đơn vị / Nhóm danh mục / Nhóm cấu hình / Thư mục.
   - Cột phải: Bảng hoặc Form chỉnh trực tiếp hàng loạt (`Switch`, `Select`, `Input`) với thanh lưu batch ở footer.
4. **Kanban Board** *(cho `Workflows` & `Approvals`)*:
   - Track cột bo tròn `rounded-2xl bg-panel-2 border border-border`, thẻ trắng/tối `rounded-xl` chứa mã ticket `font-mono`, tiêu đề, tag pastel, avatar người phụ trách và nút chuyển bước nhanh.
5. **Security & RBAC Gating**:
   - Mọi nút tạo/sửa/xóa/phê duyệt phải kiểm tra `hasPermission(...)` từ phiên đăng nhập Admin; thao tác nhạy cảm (khóa user, thu hồi toàn bộ phiên, đổi quyền Super Admin, xóa đơn vị) bắt buộc qua dialog xác nhận rõ tác động.

---

## 4. Kiểm Tra Bắt Buộc Sau Mọi Chỉnh Sửa

```bash
npm --prefix frontend run typecheck && npm --prefix frontend run lint && npm --prefix frontend test
```

100% chuỗi hiển thị phải qua `useLocale().t(...)` đối xứng `vi` và `en`, vượt qua `scripts/check-hardcode.mjs` và `scripts/check-ui-conventions.mjs` với 0 vi phạm. Toàn bộ component cơ bản phải dùng từ `@core/ui` (xem catalog sống tại `/_kit` trong môi trường dev và quy chuẩn tại `.agents/rules/ui-common-kit-standards.md`).
