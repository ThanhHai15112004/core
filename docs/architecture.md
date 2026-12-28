# Kiến Trúc Tổng Thể Core Framework

Tài liệu mô tả kiến trúc thực tế của **Core Framework**, cách phân tầng giữa `apps/`, `packages/`, `modules/`, `project-modules/` ở Backend và `core/` vs `modules/` ở Frontend, cùng các ranh giới bắt buộc được kiểm chứng tự động bởi CLI `arch:check`.

---

## 1. Triết lý thiết kế cốt lõi

1. **Domain-Agnostic Core (`packages/`):** Tầng hạ tầng chỉ cung cấp năng lực kỹ thuật thuần túy (HTTP, DB, Cache, Queue, Security, Logging, Tracing, Metrics, Storage, i18n...). **Cấm** đặt entity hoặc quy tắc nghiệp vụ vào `packages/`.
2. **Modular Monolith hướng Microservices (`modules/` & `project-modules/`):** Mỗi module là một **Bounded Context** độc lập — tự sở hữu bảng DB, Entity, Repository, Service, Controller, Request/Response DTO và `module.manifest.json`.
   - Giao tiếp **đồng bộ** liên module chỉ đi qua Public Facade / Service được xuất khẩu tại `index.ts` (hoặc contract token trong `@packages/kernel`).
   - Giao tiếp **bất đồng bộ** đi qua Domain Events (`DomainEventBusService` / `outbox` / `messaging`).
   - **Cấm** tạo Foreign Key vật lý xuyên module và **cấm** inject Repository của module khác.
3. **Multi-Runtime từ một codebase (`apps/`):** Tách 4 entrypoint độc lập (`api`, `worker`, `scheduler`, `cli`) để scale độc lập và cô lập lỗi giữa lưu lượng HTTP và tác vụ nền.
4. **Fail-Fast & Strict TypeScript ESM:** Dùng Node.js ≥ 22 với `"type": "module"`, đường dẫn tương đối bắt buộc có đuôi `.js`, cấm `any`, cấm đọc `process.env` trực tiếp (bắt buộc qua `@packages/config` Zod).

---

## 2. Sơ đồ phân tầng tổng thể

```mermaid
flowchart TB
    FE["Frontend (React 19 + Vite 8)<br/>src/core/ + src/modules/ + src/project-modules/"]
    GW["Reverse Proxy / Ingress (Nginx / K8s)"]

    subgraph RUNTIMES["backend/src/apps/ (4 Runtimes độc lập)"]
        API["apps/api<br/>HTTP API (Fastify)"]
        WORKER["apps/worker<br/>BullMQ Consumers"]
        SCHED["apps/scheduler<br/>Cron / Job Schedulers"]
        CLI["apps/cli<br/>Ops & Governance CLI"]
    end

    subgraph MODULES["Nghiệp vụ & Nền tảng"]
        CORE_MODS["backend/src/modules/<br/>(60 Core Modules nền tảng)"]
        PROJ_MODS["backend/src/project-modules/<br/>(Modules đặc thù từng dự án)"]
    end

    subgraph PACKAGES["backend/src/packages/ (16 Infrastructure Packages)"]
        KERNEL["kernel (Contracts, Base, SemVer, Manifest)"]
        INFRA["config · http · security · database · redis · cache<br/>queue · messaging · storage · http-client · i18n"]
        OBS["logging · metrics · tracing · runtime"]
    end

    DATA[("Database (MySQL/Postgres)<br/>Redis · Object Storage (S3/Local)")]

    FE --> GW --> API
    API --> CORE_MODS
    API --> PROJ_MODS
    WORKER --> CORE_MODS
    WORKER --> PROJ_MODS
    SCHED --> CORE_MODS
    CLI --> CORE_MODS

    CORE_MODS --> PACKAGES
    PROJ_MODS --> PACKAGES
    INFRA --> KERNEL
    OBS --> KERNEL
    PACKAGES --> DATA
```

---

## 3. Bốn Runtime Entrypoints (`backend/src/apps/`)

| Runtime | Entrypoint | Vai trò | Scale & Vận hành |
| :--- | :--- | :--- | :--- |
| **`api`** | `backend/src/apps/api/main.ts` | HTTP API Server (NestJS 11 + Fastify), phục vụ REST API `/api/v1/*`, Swagger, `/api/v1/health/*`, `/api/v1/metrics`. | Scale ngang stateless (HPA theo CPU, RAM, `http_requests_in_flight`), graceful drain trước khi tắt. |
| **`worker`** | `backend/src/apps/worker/main.ts` | Xử lý tác vụ nền BullMQ (`system.critical`, `system.notifications`, `system.heavy`, `system.events`...), xuất metrics tại cổng `9101`. | Scale ngang theo `core_queue_backlog_total`; hỗ trợ Pause/Resume/Drain qua System Console. |
| **`scheduler`** | `backend/src/apps/scheduler/main.ts` | Đồng bộ và kích hoạt định kỳ các cron/interval task qua `ScheduledTaskRegistry` + Redis lock chống chạy chồng; metrics tại cổng `9102`. | Chỉ trigger/enqueue job sang Worker, không chạy tác vụ nặng trực tiếp. |
| **`cli`** | `backend/src/apps/cli/main.ts` | Công cụ vận hành on-demand: `doctor`, `arch:check`, `governance:*`, `module:*`, `version:*`, `migration:*`, `seed:run`, `backup:*`, `dr:*`, `openapi:*`. | Chạy trong CI/CD, container bảo trì hoặc máy dev (`npm --prefix backend run cli -- <command>`). |

---

## 4. Mười sáu Infrastructure Packages (`backend/src/packages/`)

Mọi package đều domain-agnostic, export qua `index.ts` (alias `@packages/<name>/index.js`) và báo cáo trạng thái vận hành về System Console theo contract `ManageablePackage`.

| Package | Vai trò cốt lõi | Thành phần tiêu biểu |
| :--- | :--- | :--- |
| **`kernel`** | Tầng gốc (không phụ thuộc package khác) | `BaseEntity`, `AppException`, `resolvePagination`, `safeJsonParse`, `semver.util`, `scanModuleManifests`, các Registry/Contract giao tiếp liên module. |
| **`config`** | Nạp & kiểm tra biến môi trường Fail-Fast (Zod) | `CoreConfigService`, `ConfigInspectorService` (tự động che secret khi inspect). |
| **`http`** | Tầng HTTP/Fastify dùng chung (inbound) | `TransformResponseInterceptor`, `GlobalExceptionFilter`, `IdempotencyInterceptor`, `RequestTimeoutInterceptor`, `DeprecationHeaderInterceptor`, `@Public()`, `@DeprecatedApi()`, `createPaginatedResult`, `parseListQuery`. |
| **`security`** | Xác thực, phân quyền, mã hóa & quản lý secret | `AuthGuard`, `JwtStrategy`, `TokenService`, `PasswordHasherService`, `FieldEncryptionService` (AES-256-GCM), `DataScopeService`, `AuditLogService`, `SecretService`, `@RequirePermissions()`. |
| **`database`** | TypeORM đa driver (MySQL/PostgreSQL/MSSQL/SQLite) | `BaseTypeOrmRepository`, `TransactionManager`, `DatabaseRoutingService` (Read Replica), `MigrationPreflightService`, `MigrationLockService`, `PostMigrationVerifierService`, `DataBackfillRunnerService`, `DatabaseSeederService`. |
| **`redis`** | Quản lý kết nối Redis dùng chung theo `REDIS_PREFIX` | `RedisService` (cấm `FLUSHDB`, cô lập key theo prefix). |
| **`cache`** | Bộ nhớ đệm đa tầng (Redis / Memory) | `BaseCacheProvider`, đo hit/miss theo namespace, `SCAN` + `UNLINK` an toàn. |
| **`queue`** | Hạ tầng hàng đợi nền BullMQ | `QueueModule`, quản lý concurrency, backoff + jitter, retry storm guard. |
| **`messaging`** | Publish/Consume thông điệp bất đồng bộ | `MessagePublisherContract`, `MessageConsumerRunner`, Dead Letter & Replay, truyền `correlationId`. |
| **`storage`** | Lưu trữ đối tượng (Local FS / S3 / MinIO) | `BaseStorageProvider`, chặn path traversal, multipart upload, signed URL. |
| **`http-client`** | Outbound HTTP client có cơ chế chịu lỗi | Timeout, retry, circuit breaker, redaction & telemetry theo host. |
| **`i18n`** | Đa ngôn ngữ backend (`vi`/`en`) | Resolve `Accept-Language`, dịch `AppException` và thông điệp vận hành. |
| **`logging`** | Structured Logging (Pino + Redis ring buffer) | `CoreLoggerService`, `RequestContextService` (`correlationId`/`requestId`/`jobId`), redaction tự động secret/PII. |
| **`metrics`** | Thu thập & xuất chỉ số Prometheus (`prom-client`) | `/api/v1/metrics`, HTTP latency histogram, DB pool, queue backlog, runtime CPU/RAM. |
| **`tracing`** | Distributed Tracing chuẩn OpenTelemetry | `TracingService`, `HttpTracingHook`, `@Traced()`, span buffer & sampling. |
| **`runtime`** | Vòng đời & telemetry runtime | `RuntimeAgentModule` (heartbeat, CPU/RAM/event-loop, graceful drain, lệnh Stop/Start). |

---

## 5. Sáu mươi Core Modules (`backend/src/modules/`) theo nhóm năng lực

| Nhóm năng lực | Danh sách modules (`backend/src/modules/<name>`) | Đội phụ trách |
| :--- | :--- | :--- |
| **Platform & Metadata (12)** | `codes`, `settings`, `feature-flags`, `localization`, `sequences`, `navigation`, `custom-fields`, `files`, `search`, `imports`, `exports`, `reports` | `@core-platform-team` |
| **IAM, Bảo mật & Tuân thủ (16)** | `auth`, `users`, `roles`, `permissions`, `organizations`, `organization-members`, `sessions`, `credentials`, `mfa`, `machine-identities`, `audit`, `federated-identity`, `identity-provisioning`, `privileged-access`, `data-governance`, `compliance` | `@core-iam-security` |
| **Vận hành & Quan sát — System Console (17)** | `system-ops` *(chủ trì console + versioning)*, `health`, `runtimes`, `traffic`, `performance`, `database-ops`, `cache-ops`, `storage-ops`, `messaging-ops`, `http-client-ops`, `worker-ops`, `scheduler-ops`, `jobs-ops`, `logs-ops`, `metrics-ops`, `incidents-ops`, `backup-ops`, `dr-ops` *(18 module gồm `system-ops`)* | `@core-infra-sre` (`system-ops`: `@core-platform-team`) |
| **Độ tin cậy & Đồng bộ dữ liệu (3)** | `outbox`, `idempotency`, `reconciliation` | `@core-infra-sre` |
| **Tích hợp ngoài & Thanh toán (4)** | `provider-registry`, `webhooks`, `inbound-webhooks`, `payments` | `@core-data-integrations` |
| **Quy trình, Thông báo & Cộng tác (7)** | `workflows`, `approvals`, `notifications`, `notification-delivery`, `templates`, `comments`, `calendar` | `@core-workflow-collab` |

> Danh sách chi tiết từng bảng DB và reviewer của tất cả 60 module nằm tại [backend/module-ownership.json](../backend/module-ownership.json) và [docs/governance/module-ownership.md](./governance/module-ownership.md).

---

## 6. Kiến trúc Frontend (`frontend/src/`)

| Khu vực | Vai trò | Quy tắc tái sử dụng |
| :--- | :--- | :--- |
| **`frontend/src/core/`** | Hạ tầng dùng chung toàn FE: `ui/` (`primitives`, `blocks`, `charts`, `layout`), `hooks/`, `services/`, `theme/`, `i18n/`, `router/`, `data/`, `lib/`. | Không chứa logic nghiệp vụ cụ thể; mọi module đều phải tái sử dụng UI block & hook từ đây. |
| **`frontend/src/modules/`** | `admin/` là trang quản trị (`/admin`), `monitoring/` là trang giám sát (`/monitoring`); các thư mục còn lại là phần gọi API của từng module (`users`, `files`...). | Tách nhỏ trang phức tạp thành sub-components (`components/`) và custom hooks (`hooks/`). |
| **`frontend/src/project-modules/`** | Giao diện nghiệp vụ đặc thù theo từng sản phẩm/dự án (LMS, CRM, ERP...). | Độc lập với `core/`, dễ bật/tắt theo dự án. |

---

## 7. Cơ chế kiểm soát kiến trúc tự động

Mọi PR đều phải vượt qua hai bộ kiểm tra tự động trong CI:

1. **Architecture Linter (`npm --prefix backend run cli -- arch:check`):**
   - Kiểm tra 10 quy tắc bất biến: cô lập module (không import nội bộ module khác), tính thuần khiết của `packages/`, cấm test trong `src/`, chống circular dependency, không lộ ORM Entity/Repository xuyên module, an toàn Foreign Key/Cascade, đồng bộ i18n, ESM hygiene, cấm hardcode setting và khai báo phụ thuộc trong `module.manifest.json` phải khớp với import thật.
2. **Governance & Ownership Audit (`npm --prefix backend run cli -- governance:check`):**
   - Xác minh 100% apps/packages/modules có owner, không còn entry mồ côi trong `backend/module-ownership.json`, đủ tài liệu cốt lõi trong `docs/` và `.github/CODEOWNERS` đồng bộ.
