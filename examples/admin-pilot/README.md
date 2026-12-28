# Dự Án Quản Trị Mẫu: `admin-pilot`

- **Preset:** `pilot` (Pilot Production Rollout)
- **Mô tả:** Cấu hình dự án Pilot triển khai có người dùng thật với bộ module Core V1 Stable + internal-requests + cấu hình thu thập phản hồi Pilot.
- **Số module kích hoạt:** 40
- **Module nghiệp vụ mẫu:** `internal-requests` (Quản lý yêu cầu nội bộ)

## 1. Khởi chạy API, Worker & Scheduler với bộ module chọn lọc

Các cờ hạ tầng và `COMPOSE_PROFILES` của bộ này nằm trong `.env.example`.

```bash
# 1. Build backend
npm --prefix backend run build

# 2. Chạy migration & đồng bộ quyền/danh mục/sequence từ manifest
npm --prefix backend run cli -- migration:check --run
CORE_PROJECT_MANIFEST_PATH=examples/admin-pilot/project.manifest.json npm --prefix backend run cli -- seed:run

# 3. Khởi chạy, chỉ nạp các module của dự án này
CORE_PROJECT_MANIFEST_PATH=examples/admin-pilot/project.manifest.json npm --prefix backend run start:api
CORE_PROJECT_MANIFEST_PATH=examples/admin-pilot/project.manifest.json npm --prefix backend run start:worker
CORE_PROJECT_MANIFEST_PATH=examples/admin-pilot/project.manifest.json npm --prefix backend run start:scheduler
```

## 2. Danh sách Module đã cài đặt (40)

- `settings`
- `health`
- `codes`
- `localization`
- `organizations`
- `permissions`
- `audit`
- `roles`
- `organization-members`
- `users`
- `sessions`
- `credentials`
- `mfa`
- `machine-identities`
- `auth`
- `runtimes`
- `traffic`
- `performance`
- `sequences`
- `templates`
- `feature-flags`
- `notification-delivery`
- `notifications`
- `backup-ops`
- `database-ops`
- `cache-ops`
- `storage-ops`
- `worker-ops`
- `messaging-ops`
- `scheduler-ops`
- `jobs-ops`
- `logs-ops`
- `system-ops`
- `metrics-ops`
- `navigation`
- `files`
- `imports`
- `exports`
- `incidents-ops`
- `internal-requests`

## 3. Kiểm tra & Thu phản hồi Pilot

```bash
# Kiểm tra sức khỏe hạ tầng & kiến trúc
npm --prefix backend run cli -- doctor
npm --prefix backend run cli -- arch:check
npm --prefix backend run cli -- governance:check

# Báo cáo dự án Pilot vào Fleet Tracking
npm --prefix backend run cli -- project:versions --report --code=admin-pilot --name="admin-pilot" --env=pilot --core=1.0.0 --owner=@project-domain-team

# Ghi nhận phản hồi người dùng Pilot
npm --prefix backend run cli -- pilot:feedback --submit --project=admin-pilot --module=internal-requests --severity=minor --category=ux --reporter="pilot-user" --title="Góp ý biểu mẫu duyệt"

# Kiểm tra cổng sẵn sàng phát hành Core V1 Stable
npm --prefix backend run cli -- release:check
```
