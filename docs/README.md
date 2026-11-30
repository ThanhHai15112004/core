# Tài Liệu Kỹ Thuật & Quản Trị Core Framework

Chào mừng đến với cổng tài liệu chính thức của **Core Framework** — nền tảng **Application Chassis** xây dựng theo kiến trúc **Modular Monolith hướng Microservices** (NestJS 11 + Fastify + TypeORM + React 19/Vite).

---

## 1. Bản đồ tài liệu

### Kiến trúc & Phát triển

| Tài liệu | Đối tượng | Nội dung chính |
| :--- | :--- | :--- |
| [Kiến trúc tổng thể](./architecture.md) | Toàn bộ team | 4 Runtime (`apps/*`), 16 Infrastructure Packages (`packages/*`), 60 Core Modules (`modules/*`), `project-modules/`, Frontend `core/` và ranh giới Modular Monolith. |
| [Hướng dẫn tạo module mới](./guides/creating-a-module.md) | Backend Dev | Quy trình end-to-end từ `module:create`, `module.manifest.json`, Entity/Migration/Seeder, Unit/Feature Test đến `arch:check` & `governance:check`. |
| [Hướng dẫn thiết kế API](./guides/api-design.md) | Backend / FE Dev | Response Envelope, Pagination, Error/i18n (`AppException`), Zod Validation, Auth/RBAC/DataScope, Idempotency, Deprecation RFC 8594 và OpenAPI. |
| [Hướng dẫn Database & Dữ liệu](./guides/database-and-data.md) | Backend / DBA | Table Ownership, cấm FK chéo module, `BaseTypeOrmRepository`, `TransactionManager`, Read Replica, Migration an toàn Expand → Backfill → Contract (15.4). |

### Triển khai, Vận hành & Phục hồi

| Tài liệu | Đối tượng | Nội dung chính |
| :--- | :--- | :--- |
| [Hướng dẫn Docker & Deployment](./guides/docker-and-deployment.md) | DevOps / Backend | Quy trình 3 môi trường **Local → Staging → Production**, Build-Once, CI/CD + DAST, Approval & Migration Gate, Blue-Green/Canary/Rolling, Smoke Test, Rollback, K8s HPA. |
| [Hướng dẫn Monitoring & Xử lý sự cố](./guides/monitoring-and-incidents.md) | SRE / On-call | Structured Log, Trace (`correlationId`/OTel), Prometheus Metrics, Alerting, phân cấp sự cố P0–P3, Triage Runbook theo tầng và Postmortem. |
| [Runbook: Backup & Restore](./runbooks/backup-and-restore.md) | SRE / DBA | Sao lưu mã hóa `.cbkp` (AES-256-GCM), Restore DB/Storage/Secrets/Config, Verify Drill cô lập. |
| [Runbook: Disaster Recovery (DR)](./runbooks/disaster-recovery.md) | SRE / Architect | Mục tiêu RPO/RTO, mô hình DC-DR, đồng bộ DB/Storage, Failover/Failback chống split-brain, đối soát và DR Drill. |

### Quản trị & Chuẩn quy trình Core

| Tài liệu | Đối tượng | Nội dung chính |
| :--- | :--- | :--- |
| [Phân công trách nhiệm từng Module (Ownership)](./governance/module-ownership.md) | Tech Lead / Dev | Chủ sở hữu & reviewer cho 4 apps, 16 packages và 60 modules; đồng bộ `.github/CODEOWNERS`, SLA review và quy trình chuyển giao. |
| [Quy trình đề xuất Module mới vào Core (RFC)](./governance/core-module-proposal.md) | Architect / Lead | Tiêu chí quyết định đặt ở `project-modules/` hay đưa vào Core (`modules/`), nguyên tắc "Rule of 2+ dự án", cổng duyệt và vòng đời module. |
| [Phạm vi phát hành Unified Backend Core V1](./releases/core-v1-scope.md) | Architect / Lead | Chốt phạm vi Core V1.0.0 Stable (49 Stable / 11 Optional / cơ chế loại trừ), 7 Release Gates và tổng hợp các lỗi tích hợp đã xử lý. |
| [Kế hoạch & Runbook triển khai Pilot](./releases/pilot-rollout-plan.md) | Tech Lead / QA / DevOps | Dựng dự án mẫu qua CLI `project:init`, kiểm thử toàn tuyến, triển khai Pilot có người dùng thật & thu phản hồi `pilot:feedback`. |
| [Báo cáo Benchmark Khởi động & Bộ nhớ Core V1](./releases/core-v1-benchmark.md) | SRE / Architect | Kết quả đo thực tế `benchmark:runtime` so sánh dự án nhỏ (`minimal`), dự án mẫu (`admin-sample`) và toàn bộ Core (`full`). |
| [Kiến trúc & Quy chuẩn Test](../backend/test/README.md) | QA / Dev | Cấu trúc `backend/test/` (`unit/`, `feature/`, `concerns/`, `fixtures/`), chính sách coverage và lệnh kiểm thử. |

---

## 2. Lịch kiểm tra & diễn tập định kỳ (Backup, DR, Versioning, Governance)

| Hạng mục | Tần suất tối thiểu | Lệnh / Công cụ kiểm tra | Mục tiêu đạt chuẩn |
| :--- | :--- | :--- | :--- |
| **Backup Restore Drill** | Hàng tuần (tự động) / Hàng tháng (có biên bản) | `npm --prefix backend run cli -- backup:verify --id=<ID>` | Khôi phục thành công vào DB cô lập `*_drill_*`, khớp SHA-256 2 lớp. |
| **DR Failover / Reconcile Drill** | Mỗi 30 ngày (`DR_DRILL_INTERVAL_DAYS`) | `npm --prefix backend run cli -- dr:drill --type=MANUAL_SIMULATION` | Đạt RPO (`≤ 900s` mặc định) & RTO (`≤ 1800s` mặc định), 0 sai lệch đối soát. |
| **Rà soát lỗ hổng & Phiên bản Core** | Hàng tuần / Khi có CVE | `npm --prefix backend run cli -- module:check-updates` & `project:versions` | Dự án `CRITICAL`/`HIGH` có kế hoạch nâng cấp trong 7 ngày. |
| **Kiểm tra Kiến trúc & Ownership** | Mỗi Pull Request (CI) | `npm --prefix backend run cli -- arch:check` & `governance:check` | 0 vi phạm ranh giới module, 100% ownership, `.github/CODEOWNERS` đồng bộ. |
| **Rà soát API Deprecation (Sunset)** | Hàng tháng | `npm --prefix backend run cli -- version:deprecations` | Không có client sản xuất gọi endpoint sắp quá hạn `Sunset`. |

---

## 3. Lệnh CLI nhanh thường dùng

```bash
# Kiểm tra sức khỏe toàn diện môi trường
npm --prefix backend run cli -- doctor

# Kiểm tra kiến trúc, ownership và OpenAPI contract
npm --prefix backend run cli -- arch:check
npm --prefix backend run cli -- governance:check
npm --prefix backend run cli -- openapi:check

# Quản lý module & nâng cấp Core
npm --prefix backend run cli -- module:list
npm --prefix backend run cli -- version:matrix
npm --prefix backend run cli -- module:check-updates
npm --prefix backend run cli -- module:upgrade <name|core> --preview

# Triển khai DB an toàn
npm --prefix backend run cli -- migration:preflight
npm --prefix backend run cli -- migration:verify
```
