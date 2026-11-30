# Phân Công Trách Nhiệm Sở Hữu Module (Module Ownership)

Tài liệu thiết lập danh sách **đội phụ trách (Owner)** và **người duyệt mã nguồn (Reviewer)** cho toàn bộ 4 runtime (`apps/*`), 16 infrastructure packages (`packages/*`) và 60 core modules (`modules/*`), nhằm đảm bảo mọi thay đổi, sự cố và nâng cấp đều có đầu mối chịu trách nhiệm rõ ràng.

---

## 1. Nguồn dữ liệu duy nhất (Single Source of Truth)

- Danh mục phân công được lưu có cấu trúc tại [backend/module-ownership.json](../../backend/module-ownership.json).
- Từng module có thể ghi đè chi tiết ngay trong trường `ownership` của `module.manifest.json` (`team`, `primaryOwner`, `reviewers`, `escalationChannel`, `tier`).
- Tệp [.github/CODEOWNERS](../../.github/CODEOWNERS) được **sinh đồng bộ tự động** từ `backend/module-ownership.json` (kết hợp override trong manifest) bằng lệnh:
  ```bash
  npm --prefix backend run cli -- governance:check --sync-codeowners
  ```
- Trạng thái sở hữu hiển thị trực tiếp qua API `GET /api/v1/ops/modules`, `GET /api/v1/ops/ownership`, CLI `governance:owners` và trên **System Console → Governance → Packages → Modules đang cài**.

---

## 2. Danh sách các đội phụ trách theo miền (Domain Teams)

| Team Handle | Tên đội | Phạm vi chính | Kênh liên hệ | SLA Review PR |
| :--- | :--- | :--- | :--- | :--- |
| **`@core-platform-team`** | Core Platform & Architecture | `apps/api`, `apps/cli`; `packages/kernel, config, http, i18n`; `codes`, `settings`, `feature-flags`, `localization`, `sequences`, `navigation`, `custom-fields`, `files`, `search`, `imports`, `exports`, `reports`, `system-ops`; `frontend/src/core/`, `docs/`. | `#core-platform` | 1 ngày làm việc |
| **`@core-iam-security`** | IAM, Security & Compliance | `packages/security`; `auth`, `users`, `roles`, `permissions`, `organizations`, `organization-members`, `sessions`, `credentials`, `mfa`, `machine-identities`, `audit`, `federated-identity`, `identity-provisioning`, `privileged-access`, `data-governance`, `compliance`. | `#core-security-iam` | 1 ngày làm việc (4h cho vá bảo mật) |
| **`@core-infra-sre`** | Infrastructure, Observability & SRE | `apps/worker`, `apps/scheduler`; `packages/database, redis, cache, storage, queue, messaging, logging, metrics, tracing, runtime`; toàn bộ `*-ops`, `health`, `runtimes`, `traffic`, `performance`, `outbox`, `idempotency`, `reconciliation`; `docker/`, `deploy/`, `scripts/`, `migrations/`. | `#core-infra-sre` | 1 ngày làm việc (2h cho P0/P1) |
| **`@core-data-integrations`** | External Integrations & Payments | `packages/http-client`; `provider-registry`, `webhooks`, `inbound-webhooks`, `payments`. | `#core-integrations` | 2 ngày làm việc |
| **`@core-workflow-collab`** | Workflow, Notifications & Collaboration | `workflows`, `approvals`, `notifications`, `notification-delivery`, `templates`, `comments`, `calendar`. | `#core-workflow-collab` | 2 ngày làm việc |

> **Chuyển sang handle cá nhân/team thật của tổ chức:** Khi đưa vào GitHub/GitLab nội bộ, chỉ cần thay các handle `@core-*` trong `backend/module-ownership.json` (và tùy chọn `primaryOwner` cụ thể), sau đó chạy `npm --prefix backend run cli -- governance:check --sync-codeowners`.

---

## 3. Trách nhiệm của Module Owner

1. **Duyệt Pull Request:** Review thay đổi về API contract, schema DB, migration, bảo mật, test coverage và ranh giới kiến trúc trong đúng SLA.
2. **Bảo trì & Phiên bản:** Cập nhật SemVer, `compatibleCoreVersion`, `core-release-catalog.json`, cảnh báo `@DeprecatedApi` khi có breaking change.
3. **Ứng phó sự cố:** Tham gia triage sự cố P0/P1 liên quan module và hoàn thành Action Items sau Postmortem.
4. **Cập nhật tài liệu:** Giữ đồng bộ `module.manifest.json`, OpenAPI contract và hướng dẫn trong `docs/`.

---

## 4. Quy tắc kiểm tra tự động & Bàn giao Owner

- **Kiểm tra bắt buộc trước khi merge:**
  ```bash
  npm --prefix backend run cli -- governance:owners
  npm --prefix backend run cli -- governance:check
  ```
  Lệnh `governance:check` sẽ báo lỗi (exit non-zero) nếu:
  - Bất kỳ app, package hoặc module nào chưa có owner.
  - Có entry trỏ đến team không tồn tại hoặc module đã bị xóa.
  - `.github/CODEOWNERS` bị lệch với `backend/module-ownership.json`.
  - Thiếu bất kỳ tài liệu cốt lõi nào trong `requiredDocs`.
- **Quy trình bàn giao (Handover):** Khi đổi team sở hữu một module, team cũ và team mới mở 1 PR cập nhật `backend/module-ownership.json` (và `module.manifest.json` nếu có override), chạy `--sync-codeowners`, có chữ ký duyệt của cả 2 team và bàn giao danh sách ticket/nợ kỹ thuật đang mở.
