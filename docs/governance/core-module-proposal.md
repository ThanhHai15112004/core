# Quy Trình Đề Xuất Module Mới Vào Core (RFC Process)

Tài liệu thiết lập hàng rào quản trị giúp **Core Framework** luôn tinh gọn, tái sử dụng cao và không bị phình to bởi các nghiệp vụ đặc thù của từng dự án đơn lẻ.

> **Nguyên tắc vàng:** **Mặc định đặt ở `project-modules/`.** Một module chỉ được nâng cấp vào Core (`backend/src/modules/`) khi chứng minh được nhu cầu dùng chung thực sự và có đội ngũ cam kết bảo trì dài hạn.

---

## 1. Ma trận quyết định: `project-modules/` hay Core (`modules/`)?

| Tiêu chí | Giữ ở `project-modules/` | Đủ điều kiện đề xuất vào Core (`modules/`) |
| :--- | :--- | :--- |
| **Phạm vi sử dụng** | Chỉ phục vụ 1 sản phẩm/dự án (LMS, CRM, ERP cụ thể). | **Rule of 2+:** Có ít nhất **2 dự án độc lập** thực sự cần hoặc là năng lực hạ tầng/nền tảng ngang hàng (IAM, Audit, Workflow, Files...). |
| **Tính tổng quát (Domain-Agnostic)** | Chứa thuật ngữ/luật nghiệp vụ riêng (khóa học, lớp học, đơn thuốc...). | Thuật ngữ & mô hình dữ liệu trung lập, tái sử dụng không phải sửa ruột cho từng dự án. |
| **Ranh giới & Phụ thuộc** | Phụ thuộc sâu vào bảng/quy tắc riêng của dự án. | Độc lập (Bounded Context), không FK vật lý sang module khác, giao tiếp qua Public Facade / Domain Event. |
| **Đội ngũ bảo trì (Ownership)** | Team dự án tự vận hành. | Có 1 Domain Team trong [module-ownership.md](./module-ownership.md) đồng ý nhận sở hữu, review PR và chịu trách nhiệm nâng cấp lâu dài. |
| **Chi phí nâng cấp Core** | Chỉ ảnh hưởng 1 dự án. | Breaking change, migration và hiệu năng phải tương thích ngược (Expand–Contract) cho toàn bộ các dự án đang dùng Core. |

---

## 2. Năm bước quy trình đề xuất (Core RFC Workflow)

```mermaid
flowchart LR
    S1["1. Mở Issue RFC<br/>(core-module-proposal)"] --> S2["2. Đánh giá Kỹ thuật<br/>(Platform + SRE + Security)"]
    S2 --> S3["3. Thử nghiệm thực tế<br/>(project-modules / Experimental)"]
    S3 --> S4["4. Cổng duyệt vào Core<br/>(Architecture & Governance Gate)"]
    S4 --> S5["5. Phát hành Core<br/>(modules/ + CODEOWNERS + Catalog)"]
```

### Bước 1 — Tạo đề xuất RFC
Người đề xuất mở Issue bằng mẫu [.github/ISSUE_TEMPLATE/core-module-proposal.md](../../.github/ISSUE_TEMPLATE/core-module-proposal.md), trình bày rõ:
- Bài toán & lý do các module hiện có (60 Core Modules) không thể mở rộng/tái sử dụng để giải quyết.
- Bằng chứng nhu cầu từ ≥ 2 dự án (hoặc lý do bắt buộc về bảo mật/tuân thủ/hạ tầng toàn nền tảng).
- Thiết kế sơ bộ: tên module, bảng DB sở hữu, Public Contract/Facade, Domain Events, biến cấu hình/permissions, tác động tới hiệu năng & bảo mật.
- Đề xuất team nhận sở hữu (`ownership.team`) và kế hoạch kiểm thử.

### Bước 2 — Phản biện & Đánh giá (Review Window: 5 ngày làm việc)
- **`@core-platform-team`:** Kiểm tra trùng lặp tính năng với module có sẵn, tính domain-agnostic, cấu trúc manifest & hợp đồng API.
- **`@core-iam-security`:** Đánh giá RBAC, Data Scope, PII/encryption, Audit Log và rủi ro bảo mật.
- **`@core-infra-sre`:** Đánh giá tác động DB/Index/Migration, Redis/Queue, observability và chi phí vận hành.
- **Kết quả có thể xảy ra:**
  1. **Approve for Core** — đủ điều kiện đưa vào Core.
  2. **Extend Existing Module** — không tạo module mới mà mở rộng module nền tảng hiện có.
  3. **Keep in `project-modules/`** — chưa đủ tính dùng chung; triển khai ở dự án trước rồi đánh giá lại sau 1–2 quý.

### Bước 3 — Chứng minh thực tế (Graduation from Project / Experimental)
Khuyến nghị triển khai trước tại `project-modules/` hoặc gắn nhãn `tier: "experimental"` ở bản đầu tiên để kiểm chứng API contract thực tế trước khi khóa hợp đồng `core`/`critical`.

### Bước 4 — Cổng kiểm định bắt buộc trước khi merge vào `backend/src/modules/`
PR chuyển/tạo module vào Core bắt buộc đạt đủ 100% tiêu chí:
- [ ] Có `module.manifest.json` hợp lệ (SemVer, `compatibleCoreVersion`, `ownership`, `permissions`, `database.tables`).
- [ ] Có `index.ts` chỉ export Public Facade/Contracts (không lộ ORM Entity/Repository nội bộ).
- [ ] Migration theo pha `expand` hợp lệ, vượt qua `migration:preflight`.
- [ ] Unit Test & Feature Test đặt tại `backend/test/` đạt chuẩn coverage CI.
- [ ] Vượt qua toàn bộ lệnh: `arch:check`, `governance:check`, `openapi:check`, `lint`, `typecheck`, `test`, `build`.
- [ ] Đã cập nhật `backend/module-ownership.json`, `.github/CODEOWNERS`, `backend/core-release-catalog.json` và `docs/architecture.md`.

### Bước 5 — Vòng đời & Loại bỏ (Deprecation / Exit Criteria)
Nếu một Core Module không còn nhu cầu chung hoặc có giải pháp thay thế tốt hơn:
1. Gắn `@DeprecatedApi` + khai báo `deprecations` trong `module.manifest.json` và `core-release-catalog.json` với cửa sổ chuyển đổi (`sunsetAt`) tối thiểu **90 ngày**.
2. Kiểm tra qua `project:versions` và `version:deprecations` đảm bảo không còn dự án sản xuất phụ thuộc trước khi gỡ ở bản **Major** kế tiếp.
