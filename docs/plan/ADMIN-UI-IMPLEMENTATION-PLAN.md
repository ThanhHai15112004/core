# Kế Hoạch Triển Khai Giao Diện Core Admin (`/admin/*`)

Kế hoạch tổng thể xây dựng **Core Admin Portal** theo phong cách **Minimalist SaaS & Bento Grid** ([DESIGN.md](file:///home/thanhhai/Projects/myProjects/CoreProjects/core/frontend/src/modules/admin/DESIGN.md)), bao phủ **toàn bộ các module nghiệp vụ & nền tảng quản trị** của Backend Core và **loại trừ hoàn toàn các module hạ tầng/DevOps** đang nằm ở `/monitoring`.

---

## 1. Phân Định Ranh Giới: 60 Backend Modules

| Nhóm hệ thống | Số lượng | Cổng truy cập | Phạm vi |
| :--- | :---: | :--- | :--- |
| **Infrastructure & Ops** | **18** | `/monitoring/*` | **Giữ nguyên tại Monitoring — KHÔNG đưa vào Admin** |
| **Admin & Business Platform** | **42** | `/admin/*` | **Triển khai toàn bộ trong kế hoạch này** |
| **Project Business Modules** | Mở rộng theo dự án | `/admin/app/*` | Cơ chế cắm module dự án (vd: `internal-requests`) |

### 1.1. Danh sách 18 module hạ tầng giữ ở `/monitoring` (Loại trừ)
1. `health` — Liveness / Readiness / Probes
2. `system-ops` — Tổng quan hệ thống, Packages, Secrets, Configuration Console
3. `metrics-ops` — Prometheus / HTTP / Instance metrics
4. `incidents-ops` — Sự cố P1–P4, Runbook, SIEM
5. `logs-ops` — Log Explorer, Live Tail, Correlation Trace
6. `traffic` — HTTP Traffic & Gateway
7. `performance` — CPU, Memory, GC, Bottleneck, SLO
8. `http-client-ops` — Outbound Resilience, Circuit Breaker, Retry
9. `runtimes` — API / Worker / Scheduler / CLI Runtimes & Autoscaling
10. `database-ops` — Database health, Slow query, Locks, Migrations
11. `cache-ops` — Redis keyspace, Eviction, Hotkeys
12. `storage-ops` — S3 / Object Storage buckets, Multipart, Lifecycle
13. `worker-ops` — BullMQ Queues, Pause/Resume/Drain
14. `jobs-ops` — Jobs Explorer, Failed/Stalled Retry
15. `scheduler-ops` — Cron Inspector, Missed Jobs, Timeline
16. `messaging-ops` — Broker, Dead Letter Queue (DLQ), Domain Events
17. `backup-ops` — Sao lưu & Khôi phục định kỳ
18. `dr-ops` — Disaster Recovery (RPO/RTO, Failover/Failback)

---

## 2. Kiến Trúc Thông Tin `/admin/*` (42 Modules → 6 Hub Gọn Nhẹ)

Để thanh Sidebar luôn gọn (không bị 42 mục trải dài gây rối), các module được gom thành **6 Hub nghiệp vụ** kết hợp **Tier-2 Sub-Tabs** và **Slide-over Drawer**:

| Hub | Mục Sidebar chính | Backend Modules được bao phủ (42) | Trạng thái FE hiện có | Mẫu UI chính |
| :--- | :--- | :--- | :--- | :--- |
| **0. Tổng quan** | `Tổng quan` (`/admin`) | Tổng hợp KPI từ `users`, `approvals`, `files`, `audit` | Xây mới | Bento Grid + Mini-Charts |
| **1. Định danh & Tổ chức (13)** | `Người dùng` | `users`, `credentials`, `mfa`, `sessions` | Nâng cấp `users` + nhúng 3 tab | DataTable + Drawer đa tab |
| | `Vai trò & Quyền` | `roles`, `permissions`, `privileged-access` | Nâng cấp `roles` + thêm 2 tab | Sub-tab + Ma trận quyền |
| | `Đơn vị` | `organizations`, `organization-members` | Nâng cấp `organizations` | Master–Detail Cây 2 cột |
| | `Xác thực & Liên kết` | `auth`, `machine-identities`, `federated-identity`, `identity-provisioning` | Nâng cấp `auth` + 3 tab mới | Sub-tab + Key/SCIM Drawer |
| **2. Cấu hình Nền tảng (7)** | `Danh mục mã` | `codes` | Nâng cấp `codes` | Master–Detail 2 cột |
| | `Cấu hình` | `settings` | Nâng cấp `settings` | Master–Detail + Batch Save |
| | `Cờ tính năng` | `feature-flags` | Xây mới | DataTable + Rollout Drawer |
| | `Ngôn ngữ & Mã số` | `localization`, `sequences` | Xây mới | Sub-tab (Locale/i18n/Seq) |
| | `Điều hướng & Trường mở rộng` | `navigation`, `custom-fields` | Nâng cấp `custom-fields` + `navigation` | Tree Builder + Schema Editor |
| **3. Quy trình & Tác vụ (5)** | `Quy trình & Duyệt` | `workflows`, `approvals` | Nâng cấp `workflows` + `approvals` | Kanban Board + List + Builder |
| | `Lịch & Mẫu biểu` | `calendar`, `templates`, `comments` | Nâng cấp `calendar` + `templates`; `comments` nhúng chung | Calendar + Template Preview |
| **4. Dữ liệu & Thông báo (7)** | `Tệp & Media` | `files` | Nâng cấp `files` | Master–Detail Thư mục + Grid/List |
| | `Nhập / Xuất & Báo cáo` | `imports`, `exports`, `reports`, `search` | Xây mới (`search` nối `⌘K` + trang quản lý index) | Sub-tab Wizard + Job History |
| | `Thông báo` | `notifications`, `notification-delivery` | Nâng cấp `notifications` + tab delivery | Sub-tab + Template/Log |
| **5. Tích hợp & Độ tin cậy (7)** | `Nhà cung cấp & Thanh toán` | `provider-registry`, `payments` | Nâng cấp cả 2 | Sub-tab + Config Drawer |
| | `Webhooks` | `webhooks`, `inbound-webhooks` | Nâng cấp `webhooks` + tab inbound | Sub-tab + Secret/Log Drawer |
| | `Độ tin cậy dữ liệu` | `outbox`, `idempotency`, `reconciliation` | Nâng cấp 3 trang sẵn có vào 1 hub | 3-Tab Workbench |
| **6. Kiểm toán & Tuân thủ (3)** | `Kiểm toán & Tuân thủ` | `audit`, `data-governance`, `compliance` | Xây mới | Sub-tab + Timeline/PII/Controls |

> **Cộng kiểm chứng:** `13 + 7 + 5 + 7 + 7 + 3 = 42` module Admin + `18` module Monitoring = **60/60 backend modules**.

---

## 3. Lộ Trình Triển Khai 6 Giai Đoạn (Phases)

### Phase 0 — Hệ thống Theme & Quy Chuẩn Thiết Kế *(Hoàn tất)*
- [x] Token bề mặt Admin tách biệt `[data-surface='admin']` ([admin-tokens.css](file:///home/thanhhai/Projects/myProjects/CoreProjects/core/frontend/src/core/theme/admin-tokens.css)) hỗ trợ Light Mode, Dark Mode và 4 Accent Presets (`neutral`, `blue`, `teal`, `violet`).
- [x] Nâng cấp `ThemeProvider`, `useTheme`, `useThemeTokens`, thêm `<AccentPicker />` và unit test.
- [x] Chốt [DESIGN.md](file:///home/thanhhai/Projects/myProjects/CoreProjects/core/frontend/src/modules/admin/DESIGN.md).

### Phase 1 — Admin Shell, Auth Guard, Overview Bento & Cơ Chế Cắm Module Dự Án
- **Mục tiêu:** Dựng bộ khung `/admin/*` hoàn chỉnh để mọi dự án sau này chạy ngay trên đó.
- **Công việc chính:**
  1. Tạo `frontend/src/modules/admin/`:
     - `AdminApp.tsx`: Bọc `ThemeProvider surface="admin"`, `DataProvider`, `TooltipProvider`, `AdminAuthProvider`, `Toaster`.
     - `AdminAuthProvider` & `AdminLoginPage`: Đăng nhập qua `/api/v1/auth/login`, hỗ trợ MFA step-up/TOTP (`mfa`), khôi phục mật khẩu (`credentials`), lưu phiên & tự làm mới token.
     - `AdminShell.tsx`: Sidebar thu gọn được (đọc cây menu động từ `navigation` kết hợp fallback tĩnh & lọc theo RBAC), TopBar icon-first (`CommandPalette ⌘K`, `AccentPicker`, `LocaleToggle`, `ThemeToggle`, Chuông thông báo, Menu tài khoản + nút mở `/monitoring` nếu là `superadmin`).
     - `AdminOverviewPage.tsx`: Lưới Bento Grid (4 KPI mini-chart + Biểu đồ hoạt động + Việc chờ duyệt + Nhật ký gần đây).
     - `ProjectModuleRegistry`: Chuẩn hóa cơ chế đăng ký route + menu + i18n cho `frontend/src/project-modules/*` (kết nối `internal-requests` làm mẫu kiểm chứng).
- **Kiểm chứng:** Đăng nhập `/admin/login`, vào `/admin`, đổi Sáng/Tối + 4 màu + `VI/EN`, bấm `⌘K` điều hướng, kiểm tra ẩn/hiện menu theo quyền.

### Phase 2 — Hub Định Danh, Phân Quyền & Tổ Chức (13 Modules)
- **Mục tiêu:** Hoàn thiện trọn bộ 6 module lõi doanh nghiệp & các module bảo mật danh tính liên quan.
- **Công việc chính:**
  1. **Users & Lifecycle (`users`, `credentials`, `mfa`, `sessions`)**: Chuẩn hóa trang danh sách (lọc đa tiêu chí, thao tác hàng loạt khóa/mở khóa) + **Drawer chi tiết 5 tab** (Hồ sơ, Vai trò, Đơn vị, MFA & Mật khẩu, Phiên đăng nhập & Thu hồi).
  2. **Roles & Security (`roles`, `permissions`, `privileged-access`)**: Ma trận quyền gom theo module, thiết lập Data Scope (`ALL` / `ORG_UNIT` / `SUBORDINATES` / `SELF`), đánh dấu quyền đặc biệt cần MFA Step-Up.
  3. **Organizations (`organizations`, `organization-members`)**: Bố cục 2 cột Cây đơn vị bên trái + Chi tiết đơn vị & bảng thành viên (đơn vị chính/phụ, thời hạn) bên phải.
  4. **Auth & Identity Integrations (`auth`, `machine-identities`, `federated-identity`, `identity-provisioning`)**: Tab Chính sách xác thực & Login History, Service Accounts / API Clients (`machine-identities`), SSO Providers Google/Microsoft/OIDC (`federated-identity`), và SCIM 2.0 Provisioning (`identity-provisioning`).

### Phase 3 — Hub Cấu Hình Nền Tảng & Điều Khiển Động (7 Modules)
- **Mục tiêu:** Quản trị toàn bộ tham số động không cần deploy lại code.
- **Công việc chính:**
  1. Nâng cấp **`codes`** (Master–Detail: `code_types` bên trái, `code_values` đa ngôn ngữ + `numericCode`/`behaviorCode` bên phải) và **`settings`** (5 tầng Global/Env/OrgUnit, che Secret, lịch sử thay đổi, Batch Save).
  2. Xây mới **`feature-flags`** (bật/tắt theo User/Role/OrgUnit/Rollout %/Time window + lịch sử).
  3. Xây mới **`localization`** (3 tab: Ngôn ngữ `i18n_locales`, Múi giờ `i18n_timezones`, Từ điển dịch động) và **`sequences`** (Quy tắc sinh mã tự động + xem trước + lịch sử).
  4. Xây mới **`navigation`** (Trình dựng cây Menu đa cấp kéo thả/sắp thứ tự + gắn quyền RBAC) và nâng cấp **`custom-fields`** (quản lý schema trường động theo loại đối tượng).

### Phase 4 — Hub Quy Trình, Nội Dung, Dữ Liệu & Thông Báo (12 Modules)
- **Mục tiêu:** Đưa toàn bộ công cụ vận hành nghiệp vụ hàng ngày lên giao diện chuẩn Bento/Kanban.
- **Công việc chính:**
  1. **Workflows & Approvals (`workflows`, `approvals`)**: Nâng cấp trình cấu hình quy trình + xây giao diện **Kanban Board** & Hàng đợi phê duyệt (`approvals`) kèm lịch sử duyệt.
  2. **Calendar, Templates & Comments (`calendar`, `templates`, `comments`)**: Nâng cấp lịch sự kiện (`calendar`), xây mới trình quản lý & xem trước mẫu Email/SMS/Tài liệu (`templates`), và tạo component `<RecordComments />` (`comments`) tái sử dụng gắn được vào Drawer của bất kỳ bản ghi nào.
  3. **Files (`files`)**: Nâng cấp trình quản lý tệp với cây thư mục bên trái, lưới/bảng bên phải, xem trước ảnh/PDF/video, theo dõi `file_usages` và Thùng rác.
  4. **Imports, Exports, Reports & Search (`imports`, `exports`, `reports`, `search`)**: Wizard nhập Excel/CSV có bước Preview lỗi từng dòng (`imports`), Lịch sử xuất & tải tệp tạm (`exports`), Danh mục & Lịch gửi báo cáo (`reports`), và Quản lý chỉ mục + từ khóa 0 kết quả (`search`, đồng bộ vào `⌘K`).
  5. **Notifications (`notifications`, `notification-delivery`)**: Trung tâm thông báo In-app + bảng theo dõi trạng thái gửi Email/SMS/Push (`notification-delivery`).

### Phase 5 — Hub Tích Hợp, Thanh Toán & Độ Tin Cậy Dữ Liệu (7 Modules)
- **Mục tiêu:** Gom 7 trang kỹ thuật-nghiệp vụ rời rạc hiện có thành 3 khu vực gọn sạch trong Admin.
- **Công việc chính:**
  1. **Providers & Payments (`provider-registry`, `payments`)**: Nâng cấp theo chuẩn Bento Table + Drawer xem cấu hình/giao dịch.
  2. **Webhooks (`webhooks`, `inbound-webhooks`)**: Gộp Outbound Webhooks và Inbound Webhooks (xác minh chữ ký, lịch sử payload) vào 1 màn hình 2 tab.
  3. **Data Reliability (`outbox`, `idempotency`, `reconciliation`)**: Gom vào 1 Hub 3 tab thống nhất giúp kiểm tra event tồn, khóa trùng lặp và chạy job đối soát dữ liệu.

### Phase 6 — Hub Kiểm Toán, Tuân Thủ & Chuyển Đổi Hoàn Tất (3 Modules + Cutover)
- **Mục tiêu:** Hoàn thiện lớp kiểm soát doanh nghiệp và dọn bỏ shell demo cũ.
- **Công việc chính:**
  1. Xây mới **`audit`** (Tra cứu nhật ký thao tác bất biến, lọc theo Actor/Module/Entity/Time, kiểm tra tính toàn vẹn chuỗi hash, chi tiết diff trước/sau trong Drawer).
  2. Xây mới **`data-governance`** (Phân loại dữ liệu Public/Internal/Confidential/Restricted, chính sách lưu giữ/ẩn danh PII, yêu cầu xóa dữ liệu).
  3. Xây mới **`compliance`** (Danh mục Control, đánh giá định kỳ, quản lý nhà cung cấp & bằng chứng đính kèm).
  4. **Cutover & Cleanup:** Chuyển hướng các route cũ ở `App.tsx` sang `/admin/*`, loại bỏ `Header.tsx`/`Footer.tsx` demo khi không còn sử dụng, cập nhật tài liệu hướng dẫn và chạy kiểm tra toàn diện.

---

## 4. Chuẩn Kỹ Thuật & Cổng Nghiệm Thu Mỗi Phase

1. **Tái sử dụng `@core/ui`**: Chỉ dùng component từ `@core/ui/{primitives,layout,blocks,charts}` và `frontend/src/core/data`; tách bảng >40 dòng sang chế độ `virtual`, tìm kiếm bọc `useDeferredValue`.
2. **Đa ngôn ngữ đối xứng (`vi` / `en`) & Không Hardcode**: Mọi text, placeholder, title, badge qua `useLocale().t(...)`; kiểm soát chặt bằng `check-hardcode.mjs` (có thể mở rộng `SCAN_DIRS` sang `src/modules/admin` ngay từ Phase 1).
3. **Cổng kiểm tra bắt buộc sau mỗi Phase**:
   - `npm --prefix frontend run typecheck`
   - `npm --prefix frontend run lint`
   - `npm --prefix frontend test`
   - Kiểm thử giao diện thực tế (Desktop + Mobile, Light + Dark Mode, 4 Accent Presets, kiểm tra console sạch lỗi).
