# Hướng Dẫn Database và Dữ Liệu

Tài liệu quy định chuẩn thiết kế dữ liệu, quyền sở hữu bảng (Table Ownership), quản lý Transaction, Read Replica và quy trình Migration an toàn cho Production (Section 15.4) trên **Core Framework**.

---

## 1. Nguyên tắc Table Ownership & Cô lập Module

1. **Mỗi bảng chỉ thuộc sở hữu của duy nhất một module:** Danh sách bảng của module bắt buộc khai báo trong `database.tables` của `module.manifest.json`.
2. **Cấm Foreign Key vật lý xuyên module:** Không tạo `FOREIGN KEY (...) REFERENCES other_module_table(id)`. Lưu cột khóa tham chiếu (vd. `user_id`, `organization_unit_id`) kèm index để giữ khả năng tách thành Microservice mà không phải phá schema.
3. **Cấm truy vấn/inject Repository module khác:** Module B không được inject `UsersRepository` hay viết raw SQL `JOIN` trực tiếp vào bảng của Module A. Phải gọi qua Public Facade tại `@modules/<name>/index.js` hoặc đồng bộ qua Domain Events / Read Model riêng.
4. **Cấm tạo bảng trùng module nền tảng:** Không tạo bảng lưu user, role, permission, organization, settings, codes, feature flags, files, sequences, audit logs — bắt buộc tái sử dụng các module nền tảng đã có.

---

## 2. Entity, Repository & Phân trang chuẩn

- **Base Entity:** Kế thừa `TypeOrmBaseEntity` (`@packages/database`) để có chuẩn khóa chính, `created_at`, `updated_at`, `deleted_at` (soft delete) và `version` (optimistic locking).
- **Base Repository:** Kế thừa `BaseTypeOrmRepository` (`@packages/database`) để dùng sẵn:
  - `this.paginateQueryBuilder(...)` — tự động tối ưu `countMode` và short-circuit khi `skip >= total`.
  - `this.executeReadOnly(...)` — tự động định tuyến sang Read Replica khi có cấu hình.
  - `this.saveEntity(...)`, `this.updateWithOptimisticLock(...)`.
- **Dữ liệu nhạy cảm:** Các trường PII/secret lưu DB phải mã hóa bằng `FieldEncryptionService` (`@packages/security`, AES-256-GCM) và đăng ký phân loại trong `data-governance` khi cần.

---

## 3. Transaction, Outbox & Read/Write Routing

### Transaction chuẩn
Sử dụng `TransactionManager` (`@packages/database`) thay vì tự quản lý `QueryRunner`:

```typescript
await this.transactionManager.runInTransaction(async (manager) => {
  await this.orderRepo.saveEntity(order, manager);
  await this.outboxPublisher.enqueue(
    { eventType: 'orders.created', aggregateId: String(order.id), payload },
    manager,
  );
});
```

- **Transactional Outbox:** Khi cần vừa ghi DB vừa phát sự kiện/message đáng tin cậy (chống mất event khi Redis/broker lỗi), ghi vào bảng `outbox_events` trong cùng Transaction qua `OutboxPublisherService` (`@packages/kernel` + module `outbox`).
- **Read Replica Routing:** `DatabaseRoutingService` (`@packages/database`) tự chọn Replica cho tác vụ đọc nặng (báo cáo, thống kê) và fallback về Primary khi replica lag vượt ngưỡng hoặc không khả dụng. **Không** đọc từ Replica ngay sau khi ghi nếu cần tính nhất quán tức thời (read-your-own-writes).

---

## 4. Quy trình Migration an toàn (Expand → Backfill → Contract)

**Cấm bật `DB_SYNCHRONIZE=true` ở Staging/Production.** Mọi thay đổi schema đều đi qua migration trong `backend/src/database/migrations/`.

### Bước 1 — Tạo Migration
```bash
npm --prefix backend run cli -- migration:create AddStatusIndexToOrders
```

Gắn rõ pha tương thích trên class migration:
- `public readonly phase = 'expand' as const;` — thêm bảng mới, thêm cột `NULL` hoặc có default không khóa dài, thêm index đồng thời (`CONCURRENTLY` trên Postgres / `ALGORITHM=INPLACE, LOCK=NONE` trên MySQL).
- `public readonly phase = 'contract' as const;` — xóa cột/bảng cũ, đổi kiểu phá vỡ tương thích (chỉ chạy ở release sau khi code cũ đã ngừng đọc/ghi).

### Bước 2 — Chạy Preflight kiểm tra rủi ro
```bash
npm --prefix backend run build
npm --prefix backend run cli -- migration:preflight
```

`MigrationPreflightService` tự kiểm tra:
- Cú pháp, thứ tự dependency và checksum migration đã chạy (phát hiện sửa file migration cũ).
- Rủi ro khóa bảng (`ALTER TABLE`, `DROP`, `NOT NULL` không có default) và phân loại mức rủi ro (`LOW`/`MEDIUM`/`HIGH`/`CRITICAL`).
- Cảnh báo nếu phá vỡ quy tắc Expand–Contract.

### Bước 3 — Triển khai an toàn (Lock + Backup Gate + Rollout History)
- Trên local:
  ```bash
  npm --prefix backend run cli -- migration:check --run
  ```
- Trên Staging / Production (qua CLI hoặc `scripts/deploy/migrate-db.sh`):
  ```bash
  npm --prefix backend run cli -- migration:deploy \
    --confirm=MIGRATE \
    --release=v1.1.0 \
    --approved-by="<approver>" \
    --ticket="CHG-102"
  ```
  - Tự giữ **Dual Lock** (Redis + DB Advisory Lock qua `MigrationLockService`) chống 2 tiến trình migrate cùng lúc.
  - Bắt buộc có **Backup đã xác thực** khi rủi ro đạt ngưỡng `DB_MIGRATION_REQUIRE_BACKUP_RISK` (mặc định `HIGH`).
  - Áp đặt `DB_MIGRATION_LOCK_TIMEOUT_MS` (mặc định `5000ms`) để hủy lệnh nếu chờ lock quá lâu, tránh treo toàn bộ traffic.
  - Lưu lịch sử triển khai vào `db_migration_rollouts`.

### Bước 4 — Backfill dữ liệu lớn tách riêng (không nhồi vào Migration)
Không chạy `UPDATE` hàng triệu dòng trong file migration. Khai báo job backfill theo `DataBackfillContract` và chạy theo batch có throttle qua Queue/CLI:

```bash
npm --prefix backend run cli -- migration:backfill --job=<jobName> --batch-size=500 --throttle-ms=100
```

### Bước 5 — Hậu kiểm sau Migration
```bash
npm --prefix backend run cli -- migration:verify
npm --prefix backend run cli -- migration:history --limit=10
```

> **Cảnh báo Rollback Schema:** Tuyệt đối **không** tự chạy `migration:rollback` trên Production sau khi dữ liệu mới đã được ghi. Nếu sự cố ở pha Expand, rollback mã ứng dụng và giữ nguyên schema. Nếu ở pha Contract, khôi phục từ Backup theo [Runbook Backup & Restore](../runbooks/backup-and-restore.md).

---

## 5. Seed & Sửa dữ liệu có kiểm soát (Data Repair)

- **Seed idempotent:** `npm --prefix backend run cli -- seed:run` — chỉ upsert dữ liệu nền tảng từ manifest (`permissions`, `roles`, `codes`, `settings`, `feature-flags`, `sequences`, `menus`, `localization`).
- **Sửa dữ liệu sản xuất:** Không chạy `UPDATE`/`DELETE` tay trên Production DB. Viết script theo `DataRepairContract` và chạy với chế độ `--dry-run` trước qua:
  ```bash
  npm --prefix backend run cli -- data:repair --name=<repairName> --dry-run
  ```
