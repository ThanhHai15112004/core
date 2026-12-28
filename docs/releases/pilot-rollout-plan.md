# Kế Hoạch & Runbook Triển Khai Dự Án Pilot Core V1

Tài liệu hướng dẫn khởi tạo dự án quản trị mẫu bằng **Core CLI**, kiểm thử toàn tuyến trước Pilot, triển khai cho nhóm người dùng thật và quy trình thu thập phản hồi để chốt **Core V1.0.0 Stable**.

---

## 1. Khởi tạo dự án quản trị mẫu bằng chính Core CLI

Dự án quản trị mẫu chuẩn được sinh trực tiếp bởi lệnh `project:init` tại [examples/admin-pilot/](../../examples/admin-pilot/):

```bash
# Xem danh sách preset chuẩn (minimal | web | web-worker | admin-sample | pilot | full)
npm --prefix backend run cli -- project:presets

# Khởi tạo dự án quản trị Pilot mới bằng Core CLI
npm --prefix backend run cli -- project:init admin-pilot --preset=pilot --force

# (Tùy chọn) Bật thêm module kèm tự động kéo dependencies
npm --prefix backend run cli -- module:add workflows --with-deps
```

Dự án nhỏ như web bán hàng thì chọn một trong hai preset:

| Preset | Chạy gì | Có thêm |
| :--- | :--- | :--- |
| `web` | API + database + giao diện, không Redis, không worker | File, thông báo, mẫu tin, tìm kiếm, thanh toán. API tự dọn file rác, file xuất hết hạn và gửi lại thông báo lỗi mỗi 5 phút. |
| `web-worker` | Thêm Redis, worker, scheduler | Webhook, nhập/xuất dữ liệu lớn, các lịch định kỳ. |

- Bớt module gần như không giảm RAM của API; phần nhẹ đến từ việc không chạy worker, scheduler, Prometheus và Redis.
- Danh sách module ghi sai tên, hoặc trỏ tới file manifest không có thật, thì API, worker và scheduler dừng ngay lúc khởi động và báo chỗ sai. Module lõi và module được module khác cần sẽ tự được thêm vào.
- Hàng đợi tắt (`QUEUE_ENABLED=false` hoặc `REDIS_ENABLED=false`) thì worker in một dòng thông báo rồi thoát với mã 0. Docker vẫn dựng lại container này liên tục (mọi file compose đều đặt `restart`), nên hãy bỏ `worker` khỏi `COMPOSE_PROFILES`.

Cấu hình sinh ra gồm:
- `project.manifest.json`: 40 module gồm bộ nền (**User, Auth, RBAC, Organizations, Audit**), Shared Services (**File, Notification, Queue, Import, Export, Sequences**), **Operations Console** và module nghiệp vụ mẫu **`internal-requests`**.
- `.env.example`: trỏ `CORE_PROJECT_MANIFEST_PATH=examples/admin-pilot/project.manifest.json`.
- `docker-compose.pilot.yml`: overlay triển khai nhanh API + Worker + Scheduler với bộ module chọn lọc.
- `pilot.config.json`: metadata phạm vi Pilot, checklist cổng kiểm định và endpoint thu thập phản hồi.

---

## 2. Checklist Kiểm Định Toàn Tuyến Trước Khi Mở Pilot

| # | Hạng mục kiểm định | Kịch bản kiểm chứng | Trạng thái |
| :--- | :--- | :--- | :--- |
| 1 | **Module nền (User, Auth, RBAC, Audit)** | Đăng nhập JWT, kiểm tra `401` không token, `403` thiếu quyền `internal-requests.*`, kiểm tra Data Scope `SELF`/`ORG_UNIT`/`ALL`, xác nhận bản ghi `audit_logs`. | Đã kiểm chứng (Unit + Feature E2E) |
| 2 | **Shared Services (File, Notification, Queue, Import/Export)** | Gắn `attachmentFileIds` (`ensureActiveFilesExist` + `syncEntityFileUsages`), tự sinh mã `REQ-YYYY-0001` (`SequenceRegistryService`), gửi thông báo `IN_APP` khi gửi duyệt/duyệt/từ chối, Import/Export đồng bộ và bất đồng bộ qua `QUEUES.SYSTEM_HEAVY` + `HeavyJobProcessor`. | Đã kiểm chứng (Unit + Worker Executor) |
| 3 | **Luồng CRUD FE → API → DB** | Trang [InternalRequestsPage.tsx](../../frontend/src/project-modules/internal-requests/InternalRequestsPage.tsx) tạo/lọc/gửi duyệt/duyệt/từ chối/xóa, import mẫu & export CSV/Queue, kết nối bảng `internal_requests` đã migrate. | Đã migrate DB + FE build pass |
| 4 | **Logging, Monitoring & Operations Console** | Xác minh `/health/live`, `/ops/overview`, header `x-request-id` & `x-correlation-id` trên cả thành công lẫn lỗi `400`/`401`/`403`, và tab **Packages → Core V1 & Pilot** trong System Console. | Đã kiểm chứng (E2E + vá lỗi correlation-id) |
| 5 | **Benchmark khởi động & bộ nhớ** | Chạy `benchmark:runtime` so sánh `minimal` vs `admin-sample` vs `full` (xem [core-v1-benchmark.md](./core-v1-benchmark.md)). | Đã đo thực tế |

---

## 3. Triển khai Pilot có người dùng thật & Thu phản hồi

### Bước 1: Chạy Migration, Seeder và khởi động dự án Pilot
```bash
npm --prefix backend run build
npm --prefix backend run cli -- migration:check --run
npm --prefix backend run cli -- seed:run --scope=master

# Khởi động API & Worker theo manifest của dự án Pilot
CORE_PROJECT_MANIFEST_PATH=examples/admin-pilot/project.manifest.json npm --prefix backend run start:api
CORE_PROJECT_MANIFEST_PATH=examples/admin-pilot/project.manifest.json npm --prefix backend run start:worker
```

### Bước 2: Đăng ký dự án Pilot vào Fleet Tracking
```bash
npm --prefix backend run cli -- project:versions --report \
  --code=admin-pilot \
  --name="Core V1 Admin Pilot" \
  --env=pilot \
  --core=1.0.0 \
  --owner=@project-domain-team
```

### Bước 3: Ghi nhận và xử lý phản hồi người dùng Pilot
- **Qua giao diện Operations Console:** Vào `/monitoring/releases` (**Core V1 & Pilot**) để xem 7 cổng phát hành, danh sách module Stable/Optional/Excluded và gửi/đóng phản hồi Pilot trực tiếp.
- **Qua CLI / API:**
```bash
# Ghi nhận phản hồi mới (mức blocker sẽ tự chặn cổng phát hành Stable)
npm --prefix backend run cli -- pilot:feedback --submit \
  --project=admin-pilot \
  --module=internal-requests \
  --severity=minor \
  --category=ux \
  --reporter="pilot-user-01" \
  --title="Cần bổ sung lọc nhanh theo người tạo"

# Đóng phản hồi sau khi khắc phục
npm --prefix backend run cli -- pilot:feedback \
  --resolve=<PFB-CODE> \
  --status=RESOLVED \
  --note="Đã bổ sung bộ lọc và xác minh trên staging"
```

### Bước 4: Cổng Go / No-Go phát hành Core V1 Stable
```bash
npm --prefix backend run cli -- release:check --strict
```
- **GO (`exit 0`):** 7/7 cổng đạt, 0 blocker mở, toàn bộ CI/security/arch/governance gates xanh → gắn tag phát hành `v1.0.0`.
- **NO-GO (`exit 1`):** Còn blocker mở hoặc module vi phạm chuẩn → xử lý triệt để hoặc loại module chưa đạt khỏi danh sách `stable` trong `core-release-catalog.json` trước khi phát hành.
