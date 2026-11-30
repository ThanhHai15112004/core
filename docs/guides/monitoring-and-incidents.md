# Hướng Dẫn Monitoring và Xử Lý Sự Cố

Tài liệu mô tả 3 trụ cột quan sát (**Logs**, **Traces**, **Metrics**), hệ thống cảnh báo (**Alerting**) và quy trình ứng phó sự cố (**Incident Response & Runbooks**) được tích hợp sẵn trong **Core Framework** và **System Console**.

---

## 1. Ba trụ cột quan sát (Observability)

### 1.1. Structured Logging (`@packages/logging` & `logs-ops`)
- **Logger chuẩn:** Sử dụng `CoreLoggerService` (Pino) với `LOG_FORMAT=json` ở Staging/Production. Luôn truyền object metadata thay vì nối chuỗi:
  ```typescript
  this.logger.error({ message: 'Payment callback failed', orderId, provider }, err.stack, 'PaymentService');
  ```
- **Ngữ cảnh tự động:** `RequestContextService` tự đính kèm `correlationId`, `requestId`, `jobId`, `userId` cho mọi dòng log trong cùng vòng đời request → queue job → worker.
- **Che dữ liệu nhạy cảm (Redaction):** Các khóa `password`, `authorization`, `token`, `secret`, `cookie`, JWT và mật khẩu trong URL bị che trước khi xuất ra stdout hay ring buffer Redis.
- **Điều tra nhanh trên System Console (`/system-console/logs`):** Hỗ trợ cú pháp lọc `level:error source:worker jobId:<id> status:5xx`, tra theo `correlationId`, gom nhóm lỗi theo fingerprint và nâng log level tạm thời có tự hết hạn (`PUT /api/v1/ops/logs/level`).

### 1.2. Distributed Tracing (`@packages/tracing`)
- Gắn tự động ở tầng Fastify qua `HttpTracingHook` và middleware OpenTelemetry; hỗ trợ decorator `@Traced()` cho các hàm nghiệp vụ quan trọng.
- Truyền `X-Correlation-Id` / W3C `traceparent` xuyên suốt giữa HTTP API → Outbound HTTP Client → BullMQ Message Envelope → Worker Consumer.
- Lọc nhiễu bằng `RouteFilteringSampler` (loại bỏ các probe `/health/live`, `/metrics` khỏi trace mẫu).

### 1.3. Metrics & Health Probes (`@packages/metrics`, `health`, `metrics-ops`)
- **Endpoints Prometheus:**
  - API: `GET /api/v1/metrics`
  - Worker: `:9101/metrics`
  - Scheduler: `:9102/metrics`
- **Các nhóm chỉ số trọng yếu:**
  - **HTTP Traffic:** `http_requests_in_flight`, tỉ lệ lỗi 4xx/5xx, histogram latency P50/P95/P99 theo endpoint (`modules/traffic`).
  - **Runtime:** `core_runtime_cpu_percent`, `core_runtime_memory_percent`, `core_runtime_memory_rss_bytes`, event loop lag (`packages/runtime`).
  - **Database:** `core_db_pool_connections{state}`, `core_db_sessions`, slow query count/latency (`packages/database` + `database-ops`).
  - **Queue & Worker:** `core_queue_backlog{queue}`, `core_queue_backlog_total`, `core_queue_active_workers{queue}`, retry storm rate, dead-letter count (`worker-ops`, `jobs-ops`, `messaging-ops`).
- **Health Probes:**
  - `GET /api/v1/health/live` — Liveness (process còn sống, không khóa event loop).
  - `GET /api/v1/health/ready` — Readiness (DB, Redis, Storage sẵn sàng và runtime chưa ở trạng thái draining).
  - `npm --prefix backend run cli -- doctor` — Chẩn đoán toàn diện 8 hạng mục từ CLI.

---

## 2. Phân cấp mức độ sự cố (Severity & SLA)

Quản lý tập trung qua `incidents-ops` (`/system-console/incidents`) và `metrics-ops` (`/system-console/metrics-alerts`):

| Mức độ | Định nghĩa | Thời gian phản hồi (Ack) | Tần suất cập nhật | Kênh & Hành động |
| :--- | :--- | :---: | :---: | :--- |
| **P0 — Critical** | Hệ thống ngừng hoạt động, mất dữ liệu, lỗ hổng bảo mật đang bị khai thác, lỗi thanh toán/đăng nhập diện rộng. | ≤ 15 phút | Mỗi 15 phút | Gọi trực ban `#core-infra-sre` + `#core-security-iam`, mở Incident ngay, ưu tiên khôi phục/rollback trước. |
| **P1 — High** | Chức năng lõi suy giảm nghiêm trọng (latency P99 cao kéo dài, backlog queue tăng mất kiểm soát, RPO vượt ngưỡng). | ≤ 30 phút | Mỗi 30 phút | Tạo Incident, gán owner module liên quan theo [module-ownership.md](../governance/module-ownership.md). |
| **P2 — Medium** | Lỗi cục bộ 1 tính năng phụ, có workaround, không ảnh hưởng dữ liệu. | ≤ 4 giờ làm việc | Hàng ngày | Ghi nhận ticket, sửa theo vòng release kế tiếp. |
| **P3 — Low** | Cảnh báo sớm (dung lượng đĩa tăng, deprecation sắp tới hạn, lỗi hiếm gặp). | ≤ 2 ngày làm việc | Theo sprint | Đưa vào backlog bảo trì của team sở hữu module. |

---

## 3. Triage Runbook nhanh theo triệu chứng

### 3.1. API tăng đột biến lỗi 5xx hoặc Latency P99 cao
1. Mở **System Console → HTTP Traffic** xác định endpoint nào đang lỗi/chậm và tách thời gian theo pha (guard / handler / DB / cache).
2. Lấy `correlationId` của 1–2 request lỗi → mở **Logs Explorer** (`correlationId:<id>`) để xem stack trace và dịch vụ đích gây lỗi.
3. Nếu vừa deploy < 30 phút: kiểm tra `GET /api/v1/ops/system-info` và thực hiện **Rollback ngay** theo [Hướng dẫn Docker & Deployment](./docker-and-deployment.md#5-rollback-khẩn-cấp).

### 3.2. Database nghẽn kết nối / Lock / Slow Query
1. Mở **System Console → Database** (`/system-console/database`): xem tab **Queries** (truy vấn đang chạy lâu), **Transactions/Locks** và **Connections**.
2. Kiểm tra pool theo công thức `(api + worker replicas) × DB_MAX_CONNECTIONS < 0.8 × DB max_connections`.
3. Khi cần xử lý truy vấn treo trong sự cố: dùng thao tác `Cancel Query` / `Terminate Session` (chỉ tác động session của app user và ghi audit).
4. Nếu xảy ra ngay sau migration: kiểm tra `npm --prefix backend run cli -- migration:history --limit=5`.

### 3.3. Redis / Cache suy giảm hoặc Miss Storm
1. Mở **System Console → Cache** (`/system-console/cache`): kiểm tra `hit rate`, bộ nhớ Redis, `evicted_keys`, key lớn bất thường.
2. Core được thiết kế fail-open cho cache (lỗi Redis đọc trả `miss`, không crash API), nhưng tải sẽ dồn xuống DB — cần bảo vệ DB trước khi flush cache.
3. Tuyệt đối không chạy `FLUSHDB` trên Redis dùng chung; chỉ clear theo namespace (`POST /api/v1/ops/cache/namespaces/:name/clear`).

### 3.4. Queue Backlog tăng cao / Worker treo / Dead Letter
1. Mở **System Console → Worker & Queue** và **Jobs** (`/system-console/worker`, `/system-console/jobs`).
2. Kiểm tra Worker heartbeat tại **Runtimes** (`/system-console/runtimes`) — nếu mất heartbeat, kiểm tra logs container worker (OOMKill/crash loop).
3. Nếu 1 downstream provider đang lỗi gây bão retry (Retry Storm): **Pause** queue tương ứng tạm thời, kiểm tra **Outbound HTTP Client** (`/system-console/http-client`), khắc phục nguyên nhân rồi **Resume** và **Retry Failed** có giới hạn batch.
4. Với Dead Letter: kiểm tra payload đã redact và xác minh handler có `idempotent = true` trước khi **Replay**.

---

## 4. Quy trình xử lý sự cố & Postmortem (Blameless)

1. **Detect & Triage:** Cảnh báo từ `metrics-ops` / SIEM tự động hoặc thủ công tạo Incident trong `incidents-ops` kèm mức độ P0–P3 và người điều phối (Incident Commander).
2. **Mitigate (Ưu tiên khôi phục dịch vụ):** Rollback release, bật feature flag kill-switch (`feature-flags`), pause queue lỗi hoặc failover sang DR ([Runbook DR](../runbooks/disaster-recovery.md)).
3. **Verify Recovery:** Xác nhận `/health/ready` xanh, tỉ lệ 5xx & backlog trở về ngưỡng bình thường, đối soát dữ liệu (`reconciliation` / `dr:reconcile`) nếu có gián đoạn ghi.
4. **Postmortem (bắt buộc cho mọi P0 và P1 trong vòng 48 giờ):**
   - Ghi nhận vào `incident_postmortems` (`incidents-ops`) theo nguyên tắc **không đổ lỗi cá nhân (blameless)**: Timeline diễn biến, nguyên nhân gốc (Root Cause — 5 Whys), phạm vi ảnh hưởng, điều làm tốt, và danh sách Action Items có owner + deadline cụ thể (thêm test hồi quy, cảnh báo mới hoặc cải tiến runbook).
