# Hướng Dẫn Tạo Module Mới

Tài liệu hướng dẫn từng bước quy trình xây dựng một module đạt chuẩn kiến trúc **Core Framework** — từ chọn vị trí (`project-modules/` vs `modules/`), khởi tạo bằng CLI, khai báo `module.manifest.json`, tạo Entity/Migration/Seeder, viết Test đến kiểm định bằng `arch:check` và `governance:check`.

---

## 1. Chọn đúng vị trí: `project-modules/` hay `modules/`?

- **Mặc định luôn bắt đầu tại `backend/src/project-modules/<ten-module>/`** (`--type=project`) cho mọi nghiệp vụ đặc thù của dự án (khóa học, đơn hàng, hợp đồng, bệnh án...).
- Chỉ tạo trong `backend/src/modules/<ten-module>/` (`--type=core`) khi đề xuất đã được duyệt qua [Quy trình đề xuất Module vào Core (RFC)](../governance/core-module-proposal.md).

---

## 2. Bước 1 — Khởi tạo khung module bằng CLI

Không tạo thư mục thủ công từ đầu. Dùng lệnh scaffolding chuẩn:

```bash
# Module nghiệp vụ dự án (có bảng DB)
npm --prefix backend run cli -- module:create sample-orders --type=project --with-db

# Kích hoạt module trong backend/project.manifest.json
npm --prefix backend run cli -- module:add sample-orders
```

Lệnh này chép module mẫu ở `backend/src/apps/cli/templates/crud-module/` rồi đổi tên. Sau khi đăng ký ở mục 4, module chạy được ngay: danh sách có tìm kiếm và phân trang, xem, tạo, sửa, xóa mềm, kiểm tra quyền, nhật ký kiểm toán và migration tạo bảng. **Muốn hiểu một module gồm những gì thì đọc module mẫu đó trước.** Mẫu chỉ có hai cột `title`, `description`; hãy thay bằng cột thật ở `entities/`, `migrations/`, `requests/`, `responses/`, `mappers/` và `services/`.

Không có `--with-db` thì chỉ tạo module và service trống. Nghiệp vụ phức tạp hơn (phạm vi dữ liệu, duyệt, file đính kèm, import/export) xem `project-modules/internal-requests`.

Cấu trúc đầy đủ của một module (chỉ thêm những thư mục thực sự có nội dung):

```text
backend/src/project-modules/sample-orders/
├── module.manifest.json          # Khai báo metadata, phiên bản, ownership, quyền, DB tables...
├── sample-orders.module.ts       # NestJS module entrypoint
├── index.ts                      # Public API duy nhất cho các module khác import
├── routes/                       # Route constants
├── controllers/                  # HTTP controllers (mỏng — chỉ validate & gọi service)
├── services/                     # Logic điều phối nghiệp vụ (tách helpers/ nếu > 400-500 dòng)
├── helpers/                      # Thuật toán / xử lý phụ trợ nội bộ module
├── entities/                     # TypeORM entities thuộc sở hữu riêng của module
├── repositories/                 # Kế thừa BaseTypeOrmRepository
├── mappers/                      # Chọn các cột được trả ra API
├── migrations/                   # Migration tạo bảng của module
├── requests/                     # Zod schema / DTO đầu vào
├── responses/                    # DTO đầu ra (không trả trực tiếp ORM Entity thô)
├── constants/                    # Hằng số, enum nội bộ
├── types/                        # Interface nội bộ
└── locales/                      # Bản dịch vi/en riêng của module (nếu có)
```

---

## 3. Bước 2 — Hoàn thiện `module.manifest.json`

File `module.manifest.json` được kiểm tra bởi schema [module.manifest.schema.json](../../backend/src/packages/kernel/schemas/module.manifest.schema.json) (`additionalProperties: false`). Các trường quan trọng:

```json
{
  "$schema": "../../packages/kernel/schemas/module.manifest.schema.json",
  "name": "sample-orders",
  "displayName": "Sample Orders",
  "version": "1.0.0",
  "compatibleCoreVersion": "^1.0.0",
  "peerModuleVersions": {
    "users": ">=1.0.0"
  },
  "description": "Quản lý đơn hàng mẫu cho dự án",
  "type": "project",
  "category": "domain",
  "author": "Order Domain Team",
  "ownership": {
    "team": "@project-domain-team",
    "primaryOwner": "@project-domain-team",
    "reviewers": ["@project-domain-team"],
    "escalationChannel": "#project-dev",
    "tier": "standard"
  },
  "entryModule": "SampleOrdersModule",
  "dependencies": ["users", "sequences"],
  "permissions": ["sample-orders.read", "sample-orders.create", "sample-orders.manage"],
  "events": {
    "published": ["sample-orders.created"],
    "subscribed": []
  },
  "database": {
    "hasMigrations": true,
    "tables": ["sample_orders"]
  }
}
```

> **Lưu ý đồng bộ manifest:** Khi khai báo thêm `permissions`, `codeTypes`, `settings`, `featureFlags`, `sequences`, `menus`, `locales` trong `module.manifest.json`, chạy seeder để đồng bộ vào DB:
> `npm --prefix backend run build && npm --prefix backend run cli -- seed:run`
>
> Seeder gán quyền mới cho `super_admin`, **chưa gán cho vai trò nào khác**. Vào trang quản lý vai trò (hoặc gọi `PUT /roles/:id/permissions`) để gán cho các vai trò khác, nếu không API của module sẽ trả về 403 với họ.

---

## 4. Bước 3 — Đăng ký Module và tái sử dụng hạ tầng sẵn có

1. **Import vào runtime cần chạy:**
   - HTTP API: đăng ký vào `backend/src/apps/api/api.module.ts`. Nếu dự án có tắt bớt module trong `project.manifest.json` thì thêm cả vào `backend/src/apps/runtime-module.loaders.ts`.
   - Background job: đăng ký processor tại `backend/src/apps/worker/`.
   - Cron định kỳ: đăng ký task vào `ScheduledTaskRegistry` tại `backend/src/apps/scheduler/`.
2. **Bắt buộc tái sử dụng hạ tầng có sẵn (không viết lại):**
   - Phân trang: `resolvePagination` (`@packages/kernel`), `createPaginatedResult` (`@packages/http`), `this.paginateQueryBuilder` (`BaseTypeOrmRepository`).
   - Validation & query: `parseListQuery`, `parseOrThrow`, `applyUnknownFieldPolicy` (`@packages/http`).
   - Bảo mật & quyền: `@RequirePermissions(...)`, `@CurrentUser()`, `DataScopeService`, `AuditLogService` (`@packages/security`).
   - Giao tiếp module nền tảng: import qua `@modules/<name>/index.js` (`USERS_PUBLIC_SERVICE`, `ORGANIZATIONS_PUBLIC_SERVICE`, `CodeRegistryService`, `SettingRegistryService`, `SequenceRegistryService`, `FILES_PUBLIC_SERVICE`...).
3. **ESM import:** Mọi relative import và path alias **bắt buộc có đuôi `.js`** (ví dụ `./services/order.service.js`, `@packages/kernel/index.js`).

---

## 5. Bước 4 — Tạo Migration và Seeder (nếu có DB)

1. `module:create --with-db` đã tạo sẵn migration đầu tiên trong `migrations/` của module; sửa cột trong đó trước khi chạy lần đầu. Các thay đổi sau này thì tạo file mới trong `backend/src/database/migrations/`:
   ```bash
   npm --prefix backend run cli -- migration:create CreateSampleOrdersTable
   ```
2. Tuân thủ quy tắc DB (xem chi tiết tại [Hướng dẫn Database & Dữ liệu](./database-and-data.md)):
   - Đặt `public readonly phase = 'expand' as const;` cho migration mở rộng an toàn.
   - **Không tạo Foreign Key vật lý** trỏ sang bảng của module khác (ví dụ `users`, `organization_units`) — chỉ lưu cột ID kèm index.
   - Hỗ trợ cú pháp tương thích PostgreSQL & MySQL (hoặc kiểm tra `queryRunner.connection.options.type`).
3. Kiểm tra an toàn và chạy migration:
   ```bash
   npm --prefix backend run build
   npm --prefix backend run cli -- migration:preflight
   npm --prefix backend run cli -- migration:check --run
   npm --prefix backend run cli -- seed:run
   ```

---

## 6. Bước 5 — Viết Unit Test & Feature Test

**CẤM** đặt file `*.spec.ts` / `*.test.ts` trong `backend/src/`. Toàn bộ test đặt tại `backend/test/`:

- **Unit Test:** `backend/test/unit/<module-name>/<service>.spec.ts` — kiểm thử logic nghiệp vụ, validation, edge cases, phân quyền, lỗi `AppException`.
- **Feature / API Test:** `backend/test/feature/api/<module-name>/<module-name>.feature-spec.ts` — dùng `createTestApp()` từ `backend/test/concerns/test-app.concern.ts` và `app.inject(...)` của Fastify.

```bash
npm --prefix backend run test:unit -- test/unit/sample-orders
npm --prefix backend run test:feature -- test/feature/api/sample-orders
```

---

## 7. Bước 6 — Kiểm định trước khi mở Pull Request

Chạy bộ kiểm tra trước khi commit/PR:

```bash
# 1. Kiểm tra ranh giới kiến trúc Modular Monolith
npm --prefix backend run cli -- arch:check

# 2. Kiểm tra ownership & đồng bộ .github/CODEOWNERS (nếu là Core module)
npm --prefix backend run cli -- governance:check

# 3. Kiểm tra OpenAPI contract
npm --prefix backend run cli -- openapi:check

# 4. Lint, typecheck, test và build
npm --prefix backend run lint
npm --prefix backend run typecheck
npm --prefix backend run build
```

Nếu đây là **Core module** (`backend/src/modules/<name>`), bắt buộc cập nhật thêm `backend/module-ownership.json` và chạy:

```bash
npm --prefix backend run cli -- governance:check --sync-codeowners
```
