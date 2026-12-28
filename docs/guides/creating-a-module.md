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

Không có `--with-db` thì chỉ tạo module và service trống. Nghiệp vụ phức tạp hơn (phạm vi dữ liệu, file đính kèm, import/export) xem `project-modules/internal-requests`. Nghiệp vụ cần phê duyệt xem [mục 4](#nghiệp-vụ-cần-phê-duyệt).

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

> **Khai báo phụ thuộc:** module nào được import thì phải có trong manifest, nếu không `arch:check` báo lỗi.
> - `dependencies`: thiếu là module này không chạy được. Tắt module kia trên trang quản trị thì module này cũng tắt theo.
> - `optionalDependencies`: có thì dùng, không có vẫn chạy. Tắt module kia không ảnh hưởng tới module này.
>   Không đưa module đó vào `imports` của `@Module`, nếu không dự án không chọn nó vẫn bị nạp. Lấy token từ `@modules/<ten>/contracts/index.js`, inject bằng `@Optional() @Inject(TOKEN)` rồi xử lý trường hợp không có. Module kia phải là `@Global()`.
> - Module gọi `nextCode(...)` để sinh mã thì phải khai `sequences` trong `dependencies`, nếu không mã sẽ trùng sau khi khởi động lại.
>
> **Lưu ý đồng bộ manifest:** Khi khai báo thêm `permissions`, `codeTypes`, `settings`, `featureFlags`, `sequences`, `menus`, `locales` trong `module.manifest.json`, chạy seeder để đồng bộ vào DB:
> `npm --prefix backend run build && npm --prefix backend run cli -- seed:run`
>
> Seeder gán quyền mới cho `super_admin`, **chưa gán cho vai trò nào khác**. Vào trang quản lý vai trò (hoặc gọi `PUT /roles/:id/permissions`) để gán cho các vai trò khác, nếu không API của module sẽ trả về 403 với họ.

---

## 4. Bước 3 — Đăng ký Module và tái sử dụng hạ tầng sẵn có

1. **Import vào runtime cần chạy:**
   - HTTP API: đăng ký vào `backend/src/apps/api/api.module.ts`. Thêm cả vào `API_FEATURE_MODULE_LOADERS` trong `backend/src/apps/runtime-module.loaders.ts`, nếu không dự án tự chọn module sẽ không thấy module này.
   - Gắn `@ModuleOwner('<ten-module>')` lên từng controller (module mẫu đã có sẵn), để tắt module trên trang quản trị thì API của nó cũng tắt.
   - Background job: đăng ký processor tại `backend/src/apps/worker/`. Worker có danh sách module riêng: thêm vào `worker.module.ts` và `WORKER_FEATURE_MODULE_LOADERS`.
   - Cron định kỳ: đăng ký task vào `ScheduledTaskRegistry` tại `backend/src/apps/scheduler/`.
2. **Bắt buộc tái sử dụng hạ tầng có sẵn (không viết lại):**
   - Phân trang: `resolvePagination` (`@packages/kernel`), `createPaginatedResult` (`@packages/http`), `this.paginateQueryBuilder` (`BaseTypeOrmRepository`).
   - Validation & query: `parseListQuery`, `parseOrThrow`, `applyUnknownFieldPolicy` (`@packages/http`).
   - Bảo mật & quyền: `@RequirePermissions(...)`, `@CurrentUser()`, `DataScopeService`, `AuditLogService` (`@packages/security`).
   - Giao tiếp module nền tảng: import qua `@modules/<name>/index.js` (`USERS_PUBLIC_SERVICE`, `ORGANIZATIONS_PUBLIC_SERVICE`, `CodeRegistryService`, `SettingRegistryService`, `SequenceRegistryService`, `FILES_PUBLIC_SERVICE`...). Module tùy chọn thì import từ `contracts/index.js`.
3. **ESM import:** Mọi relative import và path alias **bắt buộc có đuôi `.js`** (ví dụ `./services/order.service.js`, `@packages/kernel/index.js`).

### Nghiệp vụ cần phê duyệt

- **Một người duyệt là xong:** làm như `project-modules/internal-requests` — cột trạng thái nằm ngay trên bảng của module, service có `submit`, `approve`, `reject`.
- **Nhiều người duyệt** (lần lượt hoặc song song, có ủy quyền, có hạn xử lý): dùng `workflows` qua contract công khai, không tự viết lại. Import `WorkflowsModule`, khai báo `workflows` trong `dependencies` và `workflows.instance_finished` trong `events.subscribed` của manifest.

```ts
import { Inject, Injectable, type OnModuleInit } from '@nestjs/common';
import { DOMAIN_EVENT_CRITICALITY, defaultDomainEventBus } from '@packages/kernel/index.js';
import type { UserIdentity } from '@packages/security/index.js';
import {
  type IWorkflowsPublicService,
  WORKFLOWS_PUBLIC_SERVICE,
  WORKFLOW_EVENTS,
  type WorkflowEventPayload,
} from '@modules/workflows/index.js';

const state = { badgeTone: 'info', slaHours: 24 };

@Injectable()
export class PurchaseRequestsService implements OnModuleInit {
  constructor(
    @Inject(WORKFLOWS_PUBLIC_SERVICE) private readonly workflows: IWorkflowsPublicService,
    private readonly repository: PurchaseRequestRepository,
  ) {}

  /** Nghe kết quả cuối cùng của hồ sơ để cập nhật đề nghị mua hàng */
  public onModuleInit(): void {
    defaultDomainEventBus.registerHandler<WorkflowEventPayload>({
      id: 'purchase-requests.workflow_finished',
      module: 'purchase-requests',
      eventPattern: WORKFLOW_EVENTS.INSTANCE_FINISHED,
      criticality: DOMAIN_EVENT_CRITICALITY.REQUIRED,
      handler: async ({ payload }) => {
        // Chỉ nhận kết quả của đúng hồ sơ đã lưu lúc gửi duyệt
        const request = await this.repository.findByWorkflowInstanceId(payload.instanceId);
        if (!request) return;
        await this.saveResult(request.id, payload.status);
      },
    });
  }

  /** Gửi đề nghị đi duyệt: quản lý duyệt trước, kế toán duyệt sau */
  public async submit(requestId: string, title: string, actor: UserIdentity): Promise<void> {
    await this.workflows.createDefinitionIfMissing({
      code: 'PURCHASE_REQUEST',
      name: 'Duyệt đề nghị mua hàng',
      targetEntityType: 'purchase_request',
      defaultSlaHours: 24,
      warningBeforeMinutes: 60,
      states: [
        { ...state, code: 'DRAFT', name: 'Nháp', stateType: 'INITIAL' },
        {
          ...state,
          code: 'PENDING',
          name: 'Chờ duyệt',
          stateType: 'INTERMEDIATE',
          approvalConfig: {
            enabled: true,
            mode: 'SEQUENTIAL_CHAIN',
            approverRoleCodes: ['manager', 'finance'],
          },
        },
        { ...state, code: 'APPROVED', name: 'Đã duyệt', stateType: 'FINAL_APPROVED' },
        { ...state, code: 'REJECTED', name: 'Từ chối', stateType: 'FINAL_REJECTED' },
      ],
      transitions: [
        {
          code: 'SUBMIT',
          name: 'Gửi duyệt',
          fromStateCode: 'DRAFT',
          toStateCode: 'PENDING',
          actions: [{ type: 'NOTIFY', notifyTargets: ['NEXT_APPROVERS'] }],
        },
        { code: 'APPROVE', name: 'Duyệt', fromStateCode: 'PENDING', toStateCode: 'APPROVED' },
        { code: 'REJECT', name: 'Từ chối', fromStateCode: 'PENDING', toStateCode: 'REJECTED' },
      ],
    });
    const instance = await this.workflows.startWorkflowForEntity({
      workflowCode: 'PURCHASE_REQUEST',
      entityType: 'purchase_request',
      entityId: requestId,
      title,
      initiatorUserId: actor.id,
    });
    // Lưu mã hồ sơ trước khi gửi, để biết sự kiện nào là của đề nghị này
    await this.repository.saveWorkflowInstanceId(requestId, instance.id);
    await this.workflows.executeTransition(instance.id, { transitionCode: 'SUBMIT' }, actor);
  }

  /** Lưu kết quả COMPLETED (đã duyệt), REJECTED hoặc CANCELLED vào bảng của module */
  private async saveResult(requestId: string, status: string): Promise<void> {
    // ...
  }
}
```

- **Người duyệt** bấm ở trang Quy trình có sẵn. Module muốn có nút duyệt riêng thì gọi `decideInstanceStep(instanceId, { decision: 'APPROVE' }, actor)` của `APPROVALS_PUBLIC_SERVICE` (import thêm `ApprovalsModule` và khai `approvals` trong `dependencies`); thiếu `actor` sẽ bị từ chối.
- **Đang chờ duyệt** thì không ai chuyển tay hồ sơ đi tiếp được. Chỉ người tạo được rút về trạng thái đầu (nếu mẫu có bước chuyển đó) hoặc hủy bằng `cancelInstance`; người có quyền `workflows.cancel` hoặc `workflows.manage` cũng hủy được.
- **Không tìm thấy người duyệt** (ví dụ người gửi chưa có quản lý) thì bước gửi duyệt báo lỗi `workflows.noApproverFound`, hồ sơ giữ nguyên trạng thái cũ.
- **Đừng dựa vào `entityType` để nhận kết quả:** ai có quyền mở hồ sơ cũng tự điền được giá trị này. Lý do duyệt, từ chối không nằm trong sự kiện, cần thì đọc bằng `getInstanceById`.
- **Đăng ký module cả ở worker** (`backend/src/apps/worker/worker.module.ts` và `runtime-module.loaders.ts`), vì có `outbox` thì sự kiện được phát từ worker. Worker có thể gọi lại handler khi lỗi, nên ghi cùng một kết quả nhiều lần phải không sao.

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
