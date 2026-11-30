---
name: Core Module Proposal (RFC)
about: Đề xuất đưa một module mới vào Core Framework (backend/src/modules/)
title: "[RFC][Core Module] <tên-module>: <mô tả ngắn>"
labels: ["rfc", "core-governance"]
assignees: []
---

## 1. Tóm tắt đề xuất
- **Tên module đề xuất (`kebab-case`):**
- **Loại đề xuất:** [ ] Tạo Core Module mới  |  [ ] Nâng cấp từ `project-modules/` lên Core
- **Đội đề xuất nhận sở hữu (`ownership.team`):** `@core-...`
- **Mức độ trọng yếu (`tier`):** `experimental` / `standard` / `core` / `critical`

## 2. Lý do cần đưa vào Core (Bắt buộc chứng minh nhu cầu thật)
- **Các dự án cần sử dụng (tối thiểu 2 dự án độc lập, hoặc yêu cầu hạ tầng/bảo mật toàn nền tảng):**
  1. Dự án 1:
  2. Dự án 2:
- **Tại sao không thể mở rộng module Core hiện có?** (Đã kiểm tra danh sách 60 module trong `docs/architecture.md` chưa?)
- **Tại sao không nên giữ ở `project-modules/`?**

## 3. Thiết kế kiến trúc & Ranh giới
- **Tính domain-agnostic:** Mô tả cách thiết kế tránh gắn cứng thuật ngữ của 1 dự án cụ thể.
- **Bảng DB dự kiến sở hữu (`database.tables`):** *(Cam kết không tạo FK vật lý sang bảng module khác)*
- **Public Facade / Contracts (`index.ts`) & Domain Events (`published` / `subscribed`):**
- **Phụ thuộc module khác (`dependencies` / `peerModuleVersions`):**
- **Quyền RBAC & Data Scope (`permissions`):**
- **Cấu hình (`settings` / `featureFlags` / `codes`):**

## 4. Rủi ro, Vận hành & Cam kết bảo trì
- **Tác động hiệu năng / DB / Redis / Queue:**
- **Tác động bảo mật / PII / Audit Log:**
- **Chiến lược tương thích & Rollback (Expand–Contract):**
- **Cam kết bảo trì:** Đội sở hữu xác nhận chịu trách nhiệm duyệt PR theo SLA, xử lý sự cố P0/P1 và cập nhật tài liệu/test.

## 5. Phê duyệt (Dành cho Reviewer)
- [ ] `@core-platform-team` (Kiến trúc, không trùng lặp, domain-agnostic)
- [ ] `@core-iam-security` (Phân quyền, bảo mật, PII/Audit)
- [ ] `@core-infra-sre` (DB/Migration, hiệu năng, observability)
- [ ] Quyết định cuối cùng: `[ ] Approve for Core` | `[ ] Extend Existing Module` | `[ ] Keep in project-modules`
