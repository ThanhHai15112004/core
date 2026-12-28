# AGENTS.md — Quy Chuẩn & Điều Hướng Core Chassis

## 1. Quy trình 3 bước bắt buộc
1. **Tái sử dụng trước:** Kiểm tra hàm/component có sẵn tại `@packages/*`, Public Service `index.ts` của module nền tảng và `frontend/src/core/` (chi tiết bảng tra cứu ở [core-catalog.md](file:///home/thanhhai/Projects/myProjects/CoreProjects/core/.agents/references/core-catalog.md)).
2. **Tra cứu trước khi sửa:** Dùng `codegraph` (`explore`/`query`/`callers`/`impact`) khi có `.codegraph/codegraph.db`; thứ tự ưu tiên: dùng lại nguyên trạng → kết hợp/mở rộng sẵn có → tách dùng chung (≥2 nơi) → tạo mới cục bộ.
3. **Kiểm tra & Đồng bộ:** Chạy kiểm tra đúng phạm vi + `codegraph sync` sau khi hoàn tất.

## 2. Nguyên tắc kiến trúc bất biến
1. **Domain-Agnostic Core:** `packages/` chỉ chứa hạ tầng kỹ thuật; **CẤM** đặt Entity/nghiệp vụ vào `packages/`.
2. **Modular Monolith:** CẤM Foreign Key vật lý xuyên module và CẤM inject Repository module khác; giao tiếp đồng bộ qua Service/Facade tại `index.ts`, bất đồng bộ qua Domain Events.
3. **Test Separation:** CẤM đặt `*.spec.ts`/`*.test.ts` trong `src/`; toàn bộ nằm ở `backend/test/`.
4. **ESM & Config:** Relative import phải có đuôi `.js`; CẤM đọc `process.env` trực tiếp (dùng `@packages/config`); build chạy `tsc-alias`; CẤM dùng `any`.
5. **Fastify & Envelope:** Chỉ dùng Fastify (`FastifyRequest`/`FastifyReply`); response chuẩn `{ success, statusCode, data, meta?, timestamp }`.
6. **Multi-Runtime & Manifest:** 4 entrypoint `apps/api`, `apps/worker`, `apps/scheduler`, `apps/cli`; quét manifest bắt buộc qua `scanModuleManifests()`/`discoverInstalledModules()`.

## 3. Chốt chặn dừng hỏi & Migration/Commit
- **Dừng hỏi duyệt trước khi làm** nếu đụng: DB schema/migration, API contract/Shared Entity, nghiệp vụ liên module, breaking change/xóa dữ liệu, hoặc yêu cầu còn mơ hồ.
- **Sửa Migration/Seeder/`module.manifest.json` hoặc trước khi commit/push:** Chạy `npm --prefix backend run build && npm --prefix backend run cli -- migration:check --run && npm --prefix backend run cli -- seed:run`.

## 4. Tài liệu tra cứu On-Demand (chỉ đọc khi cần)
- Bảng 16 module nền tảng & `@packages/*`: [core-catalog.md](file:///home/thanhhai/Projects/myProjects/CoreProjects/core/.agents/references/core-catalog.md)
- Quy trình chi tiết & phân cấp Cấp 0–3: [core-development-rule.md](file:///home/thanhhai/Projects/myProjects/CoreProjects/core/.agents/rules/core-development-rule.md)
- Đặc tả 15 Packages / 4 Runtimes / Ops: [architecture-spec.md](file:///home/thanhhai/Projects/myProjects/CoreProjects/core/.agents/references/architecture-spec.md)
- Chuẩn Manifest, CLI & ranh giới module: [core-architecture-standards.md](file:///home/thanhhai/Projects/myProjects/CoreProjects/core/.agents/rules/core-architecture-standards.md)
- Bẫy lỗi cấm kỵ (Pitfalls): [lessons-learned-and-pitfalls.md](file:///home/thanhhai/Projects/myProjects/CoreProjects/core/.agents/rules/lessons-learned-and-pitfalls.md)
- Chuẩn giao diện `/monitoring`: [monitoring-ui-style.md](file:///home/thanhhai/Projects/myProjects/CoreProjects/core/.agents/rules/monitoring-ui-style.md)
- Chuẩn 66 Common UI Components, Motion & Performance (`@core/ui`): [ui-common-kit-standards.md](file:///home/thanhhai/Projects/myProjects/CoreProjects/core/.agents/rules/ui-common-kit-standards.md)
- Lệnh Dev, Test, CLI, Docker: [common-commands.md](file:///home/thanhhai/Projects/myProjects/CoreProjects/core/.agents/common-commands.md)
