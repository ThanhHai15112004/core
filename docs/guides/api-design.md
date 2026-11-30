# Hướng Dẫn Thiết Kế API

Tài liệu quy định hợp đồng HTTP API chuẩn trong **Core Framework** (NestJS 11 + Fastify) nhằm đảm bảo nhất quán giữa mọi Core Module, Project Module và Frontend/Mobile clients.

---

## 1. Quy ước URL, Method & Versioning

- **Prefix mặc định:** `/api/v1` (cấu hình bởi `API_PREFIX`), nhóm vận hành System Console đặt dưới `/api/v1/ops/*`.
- **Đặt tên resource:** danh từ số nhiều dạng `kebab-case` (vd. `/api/v1/users`, `/api/v1/organization-units`, `/api/v1/feature-flags`).
- **Route constants:** Mỗi module khai báo đường dẫn tại `routes/<module>.routes.ts` để Controller và Feature Test dùng chung, tránh hardcode chuỗi URL rải rác.
- **Fastify thuần:** Sử dụng `FastifyRequest` / `FastifyReply`, **không** dùng Express API (`res.status().json()`).

---

## 2. Chuẩn Response Envelope & Pagination

Mọi phản hồi thành công đều được `TransformResponseInterceptor` (`@packages/http`) tự động bọc theo chuẩn:

```json
{
  "success": true,
  "statusCode": 200,
  "data": { "id": 1, "name": "Example" },
  "timestamp": "2026-11-30T08:00:00.000Z"
}
```

### Phân trang chuẩn (Bắt buộc tái sử dụng)

Không tự tính `offset`/`limit` hay dựng lại object `meta`. Dùng đúng 3 hàm chuẩn:

1. **Parse query:** `createPaginationQuerySchema()` / `parseListQuery()` từ `@packages/http`.
2. **Chuẩn hóa phân trang:** `resolvePagination(query, settingRegistry)` từ `@packages/kernel` (tự động đọc `PAGINATION_DEFAULTS` và cấu hình động từ `settings`).
3. **Truy vấn & đóng gói:** `this.paginateQueryBuilder(...)` trong `BaseTypeOrmRepository` hoặc `createPaginatedResult(items, pagination, total)` từ `@packages/http`.

Kết quả chuẩn gồm `data` (mảng bản ghi) và `meta` (`page`, `limit`, `total`, `totalPages`, `hasNextPage`, `hasPrevPage`).

---

## 3. Chuẩn Lỗi (Error Handling) & Đa ngôn ngữ (i18n)

Mọi ngoại lệ đi qua `GlobalExceptionFilter` (`@packages/http`) và trả về cấu trúc thống nhất:

```json
{
  "success": false,
  "statusCode": 400,
  "error": {
    "code": "VALIDATION_FAILED",
    "message": "Dữ liệu đầu vào không hợp lệ",
    "details": []
  },
  "timestamp": "2026-11-30T08:00:00.000Z"
}
```

### Quy tắc ném lỗi

- Sử dụng nhóm exception chuẩn từ `@packages/kernel`:
  - `BadRequestAppException` (400)
  - `UnauthorizedAppException` (401)
  - `ForbiddenAppException` (403)
  - `NotFoundAppException` (404)
  - `ConflictAppException` (409)
- **Ưu tiên truyền i18n message key** (vd. `'ops.versioning.invalidSemver'`) thay vì hardcode câu chữ tiếng Việt/Anh trực tiếp trong service.
- Mọi key thông điệp phải tồn tại đồng thời trong cả hai bộ locale `vi` và `en` (kiểm tra tự động bởi Rule 7 của `arch:check`).
- Không bao giờ trả stack trace, SQL query thô hoặc secret ra HTTP response ở môi trường production.

---

## 4. Validation Đầu Vào (Zod)

Core dùng **Zod v4** cho toàn bộ request body, query params và path params:

- Đặt schema trong thư mục `requests/` của module.
- Dùng `parseOrThrow(schema, payload)` hoặc `parseListQuery(...)` từ `@packages/http`.
- Chuẩn hóa các tham số query phổ biến bằng `optionalQueryParam`, `booleanQueryParam`, `csvQueryParam` (`@packages/http`).
- Khi cần chống Mass Assignment hoặc xử lý trường thừa theo chính sách bảo mật: dùng `stripDisallowedFields` / `applyUnknownFieldPolicy` (`@packages/http`).
- Với thao tác quản trị nguy hiểm (xóa hàng loạt, nâng cấp, migrate, drain queue, restore): bắt buộc xác nhận tường minh qua body `confirm: z.literal('<ACTION>')` (vd. `UPGRADE`, `MIGRATE`, `RESTORE`, `STOP`).

---

## 5. Xác thực, Phân quyền (RBAC) & Phạm vi Dữ liệu (Data Scope)

1. **Mặc định khóa toàn bộ route:** `AuthGuard` được đăng ký làm `APP_GUARD` toàn cục trong `ApiModule`.
2. **Route công khai:** Chỉ gắn `@Public()` (`@packages/http`) cho endpoint thực sự không yêu cầu đăng nhập (login, healthcheck, webhook có xác thực chữ ký riêng).
3. **Phân quyền hành động:** Dùng `@RequirePermissions('module.action')`, `@RequireAnyPermission(...)` hoặc `@RequireRoles(...)` từ `@packages/security` / `@packages/http`. Mọi quyền mới phải khai báo trong `permissions` của `module.manifest.json`.
4. **Phạm vi dữ liệu (Data Scope):** Với các API đọc/sửa dữ liệu theo đơn vị tổ chức, bắt buộc lọc qua `DataScopeService` (`ALL`, `ORG_UNIT`, `SUBORDINATES`, `SELF`) kết hợp `@CurrentUser()`.
5. **Audit Log:** Các thao tác thay đổi trạng thái nhạy cảm, quyền hạn, cấu hình, dữ liệu bảo mật phải ghi vào `AuditLogService` (`@packages/security`).

---

## 6. Idempotency & An toàn Retry

- Với endpoint tạo giao dịch, thanh toán, xử lý webhook hoặc lệnh không thể chạy trùng: kích hoạt cơ chế Idempotency (`IdempotencyInterceptor` + module `idempotency`) thông qua header `Idempotency-Key`.
- Với tác vụ tốn thời gian (export/import lớn, backfill, gửi hàng loạt): trả `202 Accepted` hoặc mã tác vụ và đẩy sang `queue` (`apps/worker`), tránh giữ HTTP connection lâu.

---

## 7. Cảnh báo API sắp bị loại bỏ (Deprecation — RFC 8594)

Không xóa đột ngột endpoint đang có client sử dụng. Đánh dấu bằng decorator `@DeprecatedApi(...)` (`@packages/http`):

```typescript
@DeprecatedApi({
  code: 'OPS_MIGRATION_LEGACY_RUN',
  module: 'database-ops',
  target: 'POST /api/v1/ops/database/migrations/run',
  since: '2026-11-27',
  sunsetAt: '2027-06-01T00:00:00.000Z',
  replacement: '/api/v1/ops/database/migrations/deploy',
  message: 'Use POST /ops/database/migrations/deploy instead.',
})
```

`DeprecationHeaderInterceptor` (đăng ký toàn cục tại `ApiModule`) tự động:
- Gắn HTTP headers `Deprecation`, `Sunset`, `Link` (`rel="successor-version"`), `X-Deprecation-Code`, `X-Deprecation-Notice`.
- Ghi log cảnh báo có throttle và đếm lượt gọi thực tế vào `DeprecationRegistryService`.
- Hiển thị tập trung qua `GET /api/v1/ops/versioning/deprecations` và CLI `version:deprecations`.

---

## 8. Tài liệu OpenAPI & Kiểm tra Contract

Xuất và kiểm tra hợp đồng OpenAPI trước khi merge PR thay đổi API:

```bash
npm --prefix backend run cli -- openapi:export
npm --prefix backend run cli -- openapi:check
```
