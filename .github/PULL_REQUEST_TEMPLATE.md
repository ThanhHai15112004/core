## 1. Mục tiêu
<!-- Mô tả ngắn gọn tính năng hoặc lỗi cần xử lý -->

## 2. Phạm vi Thay đổi
- **Module bị ảnh hưởng**:
- **File chính thay đổi**:
- **API bị ảnh hưởng**:
- **Thay đổi Database (Migration)**: [Có / Không]
- **Biến môi trường mới**: [Có / Không]

## 3. Nội dung Đã Thực hiện
- 
- 

## 4. Phân tích Ảnh hưởng & Rủi ro
- [ ] Có ảnh hưởng sang các module khác không?
- [ ] Có Breaking Change với Frontend/Client cũ không?
- [ ] Có chứa Migration / Backfill dữ liệu không?

## 5. Kết quả Kiểm thử
- [ ] Unit Test
- [ ] Integration Test
- [ ] API Swagger / Postman Test
- [ ] Kiểm tra thủ công (Manual Test)

## 6. Migration và Triển khai
<!-- Liệt kê các lệnh migration hoặc cấu hình .env mới nếu có -->

## 7. Checklist Tuân thủ
- [ ] Đã chạy `npm --prefix backend run lint` & `typecheck` thành công.
- [ ] Đã chạy `npm --prefix backend run test` thành công.
- [ ] Đã chạy `npm --prefix backend run cli -- arch:check` (0 vi phạm ranh giới module).
- [ ] Đã chạy `npm --prefix backend run cli -- governance:check` (ownership 100% & `.github/CODEOWNERS` đồng bộ).
- [ ] Đã chạy `npm --prefix backend run cli -- migration:preflight` (nếu có thay đổi DB/Migration).
- [ ] Đã cập nhật OpenAPI (`openapi:check`) và tài liệu liên quan trong `docs/` (nếu đổi API/kiến trúc).
- [ ] Không chứa thông tin nhạy cảm (Secrets/Keys/Credentials).
