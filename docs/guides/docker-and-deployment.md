# Hướng Dẫn Docker và Deployment (Local, Staging, Production)

Tài liệu chuẩn hóa quy trình đóng gói Docker và triển khai **Core Framework** theo mô hình **Build-Once, Deploy-Many** (Sections 15.1–15.4) xuyên suốt 3 môi trường **Local → Staging → Production**.

---

## 1. Môi trường Local (Development)

### Cách A — Chạy bằng Docker Dev (Khuyến nghị)
1. Chuẩn bị tệp môi trường:
   ```bash
   cp .env.docker.dev.example .env.docker.dev
   ```
   Cập nhật các giá trị bắt buộc: `DB_*`, `REDIS_PREFIX`, `JWT_ACCESS_SECRET` (≥ 32 ký tự), `JWT_REFRESH_SECRET` (≥ 32 ký tự, khác access).
2. Khởi động 4 service (`backend` API watch, `worker`, `scheduler`, `frontend`):
   ```bash
   ./docker-dev.sh up
   ```
3. Kiểm tra trạng thái & chạy migration/seed lần đầu:
   ```bash
   ./docker-dev.sh ps
   npm --prefix backend run build
   npm --prefix backend run cli -- migration:check --run
   npm --prefix backend run cli -- seed:run
   npm --prefix backend run cli -- doctor
   ```
4. Địa chỉ mặc định:
   - API Health: `http://localhost:3005/api/v1/health`
   - Frontend / System Console: `http://localhost:5175`

### Cách B — Chạy trực tiếp trên Host (không Docker)
```bash
# Backend
cp backend/.env.example backend/.env.development
npm --prefix backend install
npm --prefix backend run dev:api

# Worker & Scheduler (terminal riêng sau khi build)
npm --prefix backend run build
npm --prefix backend run start:worker
npm --prefix backend run start:scheduler

# Frontend
npm --prefix frontend install
npm --prefix frontend run dev
```

---

## 2. Quy trình CI & Build-Once Artifact

Mọi nhánh gửi PR và push lên `main` chạy qua [.github/workflows/ci.yml](../../.github/workflows/ci.yml):
- **Quality Gates:** `lint`, `typecheck`, Unit Test, Feature Test (DB + Redis thật), `arch:check`, `governance:check`, `openapi:check`, FE build.
- **Security Gates (15.2):** Secret scan, dependency audit (`npm audit`), SAST, license check, image vulnerability scan & sinh **SBOM**.
- **Build-Once (15.3):** Đóng gói image duy nhất gắn version SemVer + Git SHA bất biến qua `scripts/deploy/build-release.sh` và sinh `reports/release-manifest.json` chứa digest image (`imageDigest`) dùng chung cho cả Staging và Production (không rebuild lại image ở Production).

```bash
bash scripts/deploy/build-release.sh \
  --version v1.1.0 \
  --commit "$(git rev-parse HEAD)" \
  --registry ghcr.io/<org>/core
```

---

## 3. Môi trường Staging

Triển khai tự động sau khi CI xanh qua [.github/workflows/cd.yml](../../.github/workflows/cd.yml) hoặc thủ công:

1. **Migration Preflight & Deploy DB trên Staging:**
   ```bash
   bash scripts/deploy/migrate-db.sh \
     --env staging \
     --manifest reports/release-manifest.json
   ```
2. **Triển khai Artifact đã build:**
   ```bash
   bash scripts/deploy/deploy.sh \
     --env staging \
     --target docker \
     --strategy rolling \
     --manifest reports/release-manifest.json
   ```
3. **Smoke Test tự động:**
   ```bash
   node scripts/deploy/smoke-test.mjs --base-url https://staging.example.com
   ```
4. **Kiểm tra bảo mật động (DAST):** Chạy workflow [.github/workflows/dast-staging.yml](../../.github/workflows/dast-staging.yml) trên Staging với tài khoản test cô lập trước khi duyệt lên Production.

---

## 4. Môi trường Production

### Điều kiện tiên quyết bắt buộc (Stateless & Security)
- `NODE_ENV=production`, `DB_SYNCHRONIZE=false`
- `CACHE_DRIVER=redis`, `STORAGE_DRIVER=s3` (bắt buộc khi chạy ≥ 2 replica)
- `OPS_RUNTIME_ACTIONS_ENABLED=false`, `OPS_DATABASE_ACTIONS_ENABLED=false`, `BACKUP_RESTORE_EXECUTION_ENABLED=false` (chỉ mở tạm trong cửa sổ bảo trì có phê duyệt)
- Khóa mã hóa (`JWT_*`, `BACKUP_ENCRYPTION_KEY`, DB/S3 credentials) cấp từ Secret Manager / Vault (`SECRET_DRIVER=file` hoặc KMS).

### Trình tự triển khai Production (có Approval Gate)
1. **Phê duyệt triển khai** (GitHub Environment `production` approval + ticket thay đổi).
2. **Chụp & xác thực Backup trước nâng cấp** (bắt buộc khi migration rủi ro `HIGH`/`CRITICAL` hoặc nâng cấp Major):
   ```bash
   npm --prefix backend run cli -- backup:run --scope=DATABASE
   ```
3. **Chạy Migration DB an toàn (trước khi cắt traffic sang code mới):**
   ```bash
   bash scripts/deploy/migrate-db.sh \
     --env production \
     --manifest reports/release-manifest.json \
     --approved-by "<approver>" \
     --ticket "CHG-123"
   ```
4. **Triển khai theo chiến lược phù hợp:**
   - **VPS / Docker Compose (`docker-compose.prod.yml`):**
     ```bash
     bash scripts/deploy/deploy.sh \
       --env production \
       --target docker \
       --strategy blue-green \
       --manifest reports/release-manifest.json
     ```
     *(Hoặc khởi tạo VPS lần đầu với `sudo bash deploy/setup-vps.sh`, `./docker-prod.sh up`, `./docker-prod.sh ssl-init`.)*
   - **Kubernetes (`deploy/k8s/`):** Hỗ trợ `rolling`, `blue-green`, `canary` (`10% → 50% → 100%`) và HPA v2 (`hpa-api.yaml`, `hpa-worker.yaml`). Xem chi tiết tại [deploy/k8s/README.md](../../deploy/k8s/README.md).
5. **Health Gate & Smoke Test sau triển khai:**
   - Kiểm tra `/api/v1/health/live`, `/api/v1/health/ready`, `/api/v1/ops/system-info` khớp `commit` & `imageDigest`.
   - Chạy `node scripts/deploy/smoke-test.mjs --base-url https://api.example.com`.
   - Chạy `npm --prefix backend run cli -- migration:verify`.

---

## 5. Rollback khẩn cấp

Nếu Smoke Test thất bại hoặc tỉ lệ lỗi 5xx tăng đột biến sau triển khai:

```bash
# 1. Lấy hướng dẫn rollback chuẩn theo phiên bản nâng cấp (kiểm tra tác động schema)
npm --prefix backend run cli -- version:rollback-guide core --from=1.0.0 --to=1.1.0

# 2. Chuyển traffic / container image về release ổn định gần nhất
bash scripts/deploy/rollback.sh \
  --env production \
  --strategy blue-green \
  --reason "5xx spike after v1.1.0 deploy"

# 3. Hậu kiểm sau rollback
npm --prefix backend run cli -- migration:verify
node scripts/deploy/smoke-test.mjs --base-url https://api.example.com
```

> **Lưu ý quan trọng:** Không giả định hạ version container/package là đủ nếu bản phát hành có migration pha Contract — luôn đối chiếu `version:rollback-guide` và [Runbook Backup & Restore](../runbooks/backup-and-restore.md).
