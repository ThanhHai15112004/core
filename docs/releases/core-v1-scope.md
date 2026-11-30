# Chốt Phạm Vi & Phát Hành Unified Backend Core V1.0.0 (Stable)

Tài liệu chính thức chốt phạm vi phát hành **Unified Backend Core V1.0.0 (`stable`)** theo mục **15.7**, đồng bộ trực tiếp với cấu hình nguồn tại [backend/core-release-catalog.json](../../backend/core-release-catalog.json) và cổng tự động `npm --prefix backend run cli -- release:check --strict`.

> **Nguyên tắc phát hành bắt buộc:** **Không đưa module chưa đạt yêu cầu vào bản Stable.** Mọi module nằm ở trạng thái `experimental`, thiếu `module.manifest.json`, chưa được gán `ownership`, không tương thích SemVer, hoặc còn phản hồi Pilot mức `blocker` chưa đóng sẽ **tự động bị loại** khỏi bản Stable và chặn cổng `release:check --strict`.

---

## 1. Cổng kiểm định phát hành (Core V1 Release Gates)

Mọi lần chốt bản phát hành Core V1 phải vượt qua 7 cổng kiểm tra trong `ReleaseReadinessService`:

| Gate ID | Loại | Tiêu chí đạt chuẩn | Lệnh xác minh |
| :--- | :--- | :--- | :--- |
| `ownership_coverage` | **BLOCKING** | 100% apps (4), packages (16) và modules (61) có team chịu trách nhiệm hợp lệ trong `module-ownership.json`. | `governance:check` |
| `required_docs_present` | **BLOCKING** | Đầy đủ tài liệu kiến trúc, API, Database, Deployment, Monitoring, Backup/DR và Governance. | `governance:check` |
| `version_compatibility` | **BLOCKING** | 100% module tương thích SemVer với Core `1.0.0` trong Compatibility Matrix. | `version:matrix` |
| `required_v1_modules` | **BLOCKING** | Toàn bộ module nền tảng bắt buộc cho Core V1 đều đạt trạng thái `eligibleForStable`. | `release:check --strict` |
| `sample_module_present` | **BLOCKING** | Tồn tại module nghiệp vụ mẫu `internal-requests` trong `project-modules/` kiểm chứng toàn tuyến CRUD, RBAC, File, Notification, Import/Export & Queue. | `release:check --strict` |
| `pilot_no_open_blockers` | **BLOCKING** | **0** phản hồi Pilot mức `blocker` ở trạng thái `OPEN` / `IN_PROGRESS` trong bảng `core_pilot_feedbacks`. | `pilot:feedback` |
| `codeowners_synced` | ADVISORY | `.github/CODEOWNERS` đồng bộ với `backend/module-ownership.json`. | `governance:check --sync-codeowners` |

Ngoài ra, CI bắt buộc xanh toàn bộ: `arch:check` (0 vi phạm 9 quy tắc), `openapi:check`, `migration:preflight`, `typecheck`, `lint:check`, `test` và `frontend` build.

---

## 2. Phân loại phạm vi Module cho Core V1.0.0

### 2.1. Nhóm Core V1 Stable — 49 Modules (Đưa vào bản phát hành Stable)

| Nhóm năng lực | Modules đạt Stable |
| :--- | :--- |
| **Nền tảng IAM, Auth, RBAC & Audit (11)** | `auth`, `users`, `roles`, `permissions`, `organizations`, `organization-members`, `audit`, `sessions`, `credentials`, `mfa`, `machine-identities` |
| **Platform Metadata & Dynamic Config (6)** | `codes`, `settings`, `feature-flags`, `localization`, `sequences`, `navigation` |
| **Shared Services (8)** | `files`, `notifications`, `notification-delivery`, `templates`, `imports`, `exports`, `reports`, `search` |
| **Reliability & Integration Core (6)** | `outbox`, `idempotency`, `reconciliation`, `provider-registry`, `webhooks`, `inbound-webhooks` |
| **Health, Observability & Operations Console (18)** | `health`, `system-ops`, `database-ops`, `cache-ops`, `storage-ops`, `messaging-ops`, `http-client-ops`, `worker-ops`, `scheduler-ops`, `jobs-ops`, `logs-ops`, `metrics-ops`, `incidents-ops`, `backup-ops`, `dr-ops`, `runtimes`, `traffic`, `performance` |

### 2.2. Nhóm Optional Enterprise Add-ons — 11 Modules (Cài bổ sung theo nhu cầu dự án, KHÔNG mặc định bật trong preset cơ bản)

| Module | Lý do tách khỏi gói mặc định |
| :--- | :--- |
| `workflows`, `approvals`, `comments`, `calendar`, `custom-fields` | Tiện ích mở rộng cộng tác / quy trình nâng cao — chỉ bật khi sản phẩm có bài toán cụ thể. |
| `payments` | Phụ thuộc cổng thanh toán và chứng chỉ nhà cung cấp theo từng dự án. |
| `federated-identity`, `identity-provisioning`, `privileged-access`, `data-governance`, `compliance` | Nhóm Phase 14 Enterprise Security / SSO (OIDC/SAML) / SCIM / PAM / Privacy / Compliance — cài theo yêu cầu doanh nghiệp. |

### 2.3. Nhóm Project Sample Modules — Không thuộc Core (`project-modules/*`)

- `internal-requests` ([backend/src/project-modules/internal-requests/](../../backend/src/project-modules/internal-requests/)): Module nghiệp vụ mẫu **Quản lý yêu cầu nội bộ** dùng để kiểm định dự án mẫu và Pilot; **không đưa vào `backend/src/modules/`** theo quy tắc RFC.

### 2.4. Cơ chế loại trừ khỏi Stable (`excluded`)

- Hiện tại **0** module Core bị loại trừ.
- Khi phát sinh lỗi nghiêm trọng trong Pilot hoặc thêm module thử nghiệm (`tier: "experimental"` / `track: "excluded"` / có phản hồi `severity: "blocker"` đang mở), `ReleaseReadinessService` tự động tách module đó vào danh sách `excludedModules` và đánh dấu `readyForStable: false`.

---

## 3. Lỗi tích hợp phát hiện & đã xử lý trong quá trình kiểm chứng 15.7

1. **Ownership mặc định của `module:create --type=project` chưa khớp `governance:check`:** Đã bổ sung team `@project-domain-team` vào [backend/module-ownership.json](../../backend/module-ownership.json) và đồng bộ `.github/CODEOWNERS`.
2. **Nạp chọn lọc module ở API & Worker:** Bổ sung `SelectiveApiModule` / `SelectiveWorkerModule` ([runtime-module.registry.ts](../../backend/src/apps/runtime-module.registry.ts)) đọc `CORE_PROJECT_MANIFEST_PATH` / `CORE_ENABLED_MODULES`, đảm bảo cả `ApiModule` và `WorkerModule` nạp đúng các module trong `project.manifest.json` (bao gồm `project-modules/internal-requests` để Worker chạy `HeavyJobProcessor` cho Import/Export bất đồng bộ).
3. **`x-correlation-id` bị bỏ qua trên Fastify khi `req.id` đã được Fastify gán trước (`req-1`):** Phát hiện qua bộ Feature Test Observability và đã vá trực tiếp tại [request-id.ts](../../backend/src/packages/logging/utils/request-id.ts) bằng khóa symbol riêng `RESOLVED_CORRELATION_ID`, đảm bảo `x-correlation-id` từ client/gateway luôn được giữ và trả lại đúng trong HTTP response header.
4. **Kiểm tra Data Scope bản ghi (`DataScopeRecordTarget`):** Đảm bảo truyền đúng `{ id, ownerId, primaryOrganizationUnitId }` cho `DataScopeService.canAccessRecord()` trong module mẫu `internal-requests`.
