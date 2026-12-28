# Checklist Module: độc lập, dễ đọc, bật/tắt, dựng gọn nhẹ

Kiểm tra ngày 27/12/2026 trên commit `c3fd9630`, sửa xong ngày 28/12/2026. Dấu tích là đã sửa. Đường dẫn file tính từ `backend/src/`, trừ khi ghi khác, và là chỗ lỗi nằm lúc kiểm tra; sau khi sửa, số dòng có thể đã khác.

- **[chạy]**: đã chạy app và thấy đúng như mô tả.
- **[code]**: đọc code và có người kiểm tra thứ hai đọc lại, chưa chạy thử.
- Cỡ việc: **S** nhỏ, **M** vừa, **L** lớn.

## 1. Kết luận

| Câu hỏi | Trả lời |
| :--- | :--- |
| Module đã độc lập chưa? | **Rồi, trừ `data-governance`.** Không có vòng phụ thuộc, không module nào đọc bảng của module khác. Dự án chọn module nào thì chỉ nạp module đó và module bắt buộc đi kèm. `data-governance` cố ý nạp thêm 9 module để xóa đủ dữ liệu cá nhân (mục 8). |
| Code có dễ đọc không? | 25/61 tốt, 31 tạm, 5 module khó đọc đã tách file. Gần như hàm nào cũng có chú thích ngắn. File dài hơn 1000 dòng giảm từ 15 xuống 7. |
| Bật/tắt module, lưu DB có chưa? | Có, và khởi động lại vẫn giữ nguyên. Bảng `system_module_states`, màn hình ở `/admin/settings/modules`. |
| Tắt cả nhóm (giám sát, trang admin)? | Có 5 nhóm: giám sát, quy trình, nhập xuất dữ liệu, kết nối bên ngoài, tuân thủ. Trang admin và trang giám sát ẩn bằng biến `RUNTIME_ENABLE_ADMIN`, `RUNTIME_ENABLE_MONITORING`. |
| Module nền không cho tắt? | Có 9: `health`, `auth`, `users`, `roles`, `permissions`, `settings`, `sessions`, `credentials`, `mfa`. Thêm `outbox`, `idempotency` nếu dự án có cài (mục 3). |
| Bỏ worker, queue, Redis cho nhẹ? | Được. Tạo dự án bằng bộ `web` (API + DB) hoặc `web-worker`; Docker chỉ dựng phần được chọn (mục 4). |

## 2. Bật/tắt module

### Đã có và chạy đúng

- [x] Lưu trạng thái từng module vào DB, có ghi audit và lý do. [chạy]
- [x] Tắt là API của module trả 503 ngay, kể cả route công khai. [chạy]
- [x] Module nền bị khóa, không tắt được. [chạy]
- [x] Tắt module đang có module khác cần thì bị chặn và hiện danh sách; gửi `cascade` mới tắt cả chuỗi. [chạy]
- [x] Worker bỏ qua job của module đã tắt, khi nhận được tin qua Redis. [chạy]
- [x] Có 8 công tắc hạ tầng: Redis, queue, metrics, tracing, cache, storage, runtime-agent, log-stream.
- [x] Có màn hình bật/tắt, nay nằm ở `/admin/settings/modules`.

### Phải sửa trước (không sửa thì công tắc không dùng được thật)

- [x] **S** Khởi động lại API hoặc worker là module đã tắt tự bật lại, vì app đọc trạng thái trước khi DB kết nối. [chạy] `modules/settings/services/module-states.service.ts:142`
- [x] **S** Image production không kèm `module.manifest.json`: danh sách module trống, mọi thao tác tắt trả 404. [chạy mô phỏng] `docker/backend/Dockerfile.prod:50`
- [x] **S** Tắt `system-ops` làm mất luôn màn hình bật/tắt. Hiện khởi động lại thì nó tự về; sửa xong lỗi đầu tiên thì sẽ kẹt hẳn, nên phải khóa `system-ops` hoặc tách màn hình ra **cùng lúc**. [code]
- [x] **M** Tắt module nhưng việc nền vẫn chạy:
  - 7 bộ hẹn giờ giám sát, gồm cả bộ gửi cảnh báo. [code] `modules/metrics-ops/services/alert-evaluator.service.ts:64`
  - Lượt bảo trì 5 phút: dọn file, gửi lại thông báo, báo cáo định kỳ, SLA quy trình, nhắc lịch. [code] `apps/worker/processors/system/system.processor.ts:372`
- [x] **S** Scheduler không đọc trạng thái trong DB nên vẫn xếp lịch cho module đã tắt. [chạy] `apps/scheduler/scheduler.module.ts:21`
- [x] **M** Tắt `outbox` làm mất sự kiện nhưng vẫn ghi là đã gửi. [code] `apps/worker/processors/base-queue.processor.ts:175`

### Còn thiếu so với yêu cầu

- [x] **M** Công tắc theo nhóm, ví dụ "Giám sát" tắt một lần 17 module.
- [x] **M** Công tắc cho cả trang admin và cả trang giám sát ở frontend. Hai trang đã tách độc lập nên làm được dễ. `frontend/src/App.tsx:24`
- [x] **M** Menu frontend chưa ẩn theo module đã tắt; trang admin hiện danh sách trống thay vì báo "đang tắt".
- [x] **S** Màn hình bật/tắt chưa hỏi xác nhận và chưa có lựa chọn tắt cả chuỗi, nên module có phụ thuộc thì không tắt được từ giao diện.
- [x] **M** Khai báo phụ thuộc rộng hơn thực tế nên tắt một module kéo theo quá nhiều: `organizations` kéo 22, `codes` 29, `audit` 17, `sequences`, `templates`, `feature-flags` khoảng 20. Cần rà lại `module.manifest.json`.
- [x] **S** Khai báo thiếu: `system-ops` thiếu 16 module giám sát; `backup-ops`, `dr-ops`, `provider-registry` cũng thiếu.
- [x] **S** Tắt module mà module nền đang dùng (`mfa`, `sessions`, `credentials`…) thì không có cảnh báo. [chạy]
- [x] **M** Job của module đã tắt bị tính là xong và mất, không giữ lại để chạy khi bật lại. [chạy]
- [x] **S** Tắt chuỗi lưu từng dòng: 23 module mất hơn 10 giây và có thể dừng giữa chừng. [chạy]
- [x] **S** Không có Redis thì tiến trình khác không biết thay đổi.
- [x] **S** Module mới không tự được công tắc bảo vệ nếu quên thêm vào bảng tiền tố viết tay. `packages/kernel/contracts/module-state.contract.ts`
- [x] **S** Dữ liệu của module đã tắt vẫn xuất được qua `/exports`.
- [x] **S** Thêm test cho: khởi động lại, worker bỏ qua job, scheduler, image production.

## 3. Module đã khóa thêm

| Module | Vì sao |
| :--- | :--- |
| `sessions` | Tốt | Tốt | Khóa |  |
| `credentials` | Tốt | Tốt | Khóa |  |
| `mfa` | Tốt | Tạm | Khóa |  |
| `outbox` | Tốt | Tốt | Khóa khi có cài |  |
| `idempotency` | Tốt | Tốt | Khóa khi có cài |  |
| `system-ops` | Tốt (đã sửa) | Tạm | Có | Chỉ nạp những module giám sát đang có. |

`users` không tắt được vì đăng nhập cần nó. `organizations` tắt được, chỉ kéo theo `organization-members`.

## 4. Dựng gọn nhẹ (ví dụ web bán hàng)

Đã chạy thử: API + MySQL với 24 module, không Redis, không worker, không scheduler. Đăng nhập, người dùng, tổ chức, file, cài đặt đều gọi được.

| Đo trên máy này | Đủ 61 module | Bộ tối thiểu 15 module |
| :--- | ---: | ---: |
| Thời gian API khởi động | 11,7 giây | 7,9 giây |
| RAM của API | 274 MB | 256 MB |
| Số route | 870 | 164 |

Bớt module gần như không giảm RAM. Phần nhẹ thật đến từ việc không chạy các container phụ: worker khoảng 137 MB, scheduler 77 MB, Prometheus 56 MB, Redis 9 MB.

Khi không có queue và worker:

- **Vẫn chạy:** đăng nhập, thông báo thường, quét file lúc upload, xuất/nhập trực tiếp, nhận kết quả thanh toán.
- **API tự làm mỗi 5 phút:** xóa file hết hạn, xóa file xuất hết hạn, gửi lại thông báo lỗi.
- **Không chạy:** webhook, xuất/nhập chạy nền và các lịch định kỳ còn lại (sao lưu, nhắc lịch, báo cáo…).

Việc cần làm:

- [x] **S** Thêm bộ cấu hình sẵn `web` (API + DB) và `web-worker` vào `project:init`. Khung đã có các bộ `minimal`, `admin-sample`, `pilot`, `full`.
- [x] **S** Worker không khởi động được nếu thiếu `outbox`, trong khi `minimal`, `admin-sample`, `pilot` đều thiếu. [chạy] `apps/worker/runtime/outbox-relay.runner.ts:16`
- [x] **S** Worker chết lúc khởi động khi tắt queue [chạy] hoặc tắt Redis [code]; nên thoát gọn kèm thông báo. `apps/worker/processors/base-queue.processor.ts:149`
- [x] **S** Chọn bớt module giám sát lúc khởi động không có tác dụng: luôn nạp đủ. [chạy] `modules/system-ops/system-ops.module.ts:87`
- [x] **S** Trỏ sai file cấu hình module thì app âm thầm chạy đủ 61 module. `apps/runtime-module.loaders.ts:187`
- [x] **M** Cho phép bỏ worker, scheduler, Prometheus, frontend trong compose production và script deploy.
- [x] **S** Tắt metrics làm worker và scheduler bị coi là chết. `packages/metrics/providers/metrics-server.ts:31`
- [x] **M** Bộ hẹn giờ nhỏ chạy ngay trong API cho vài việc dọn dẹp khi không có worker.
- [x] **S** `docker-compose.yml` ở gốc (một container) không khởi động được vì thiếu biến môi trường. [code]
- [ ] Không làm, theo đúng khuyến nghị: tách riêng bản build hay `node_modules` cho từng dự án. Tốn công, chỉ giảm dung lượng đĩa.

## 5. Lỗi nặng khác tìm thấy

### Mất dữ liệu

- [x] **S** Sao lưu DB chỉ lấy 5.000 dòng mỗi bảng nhưng vẫn báo thành công. Image Docker không có `mysqldump` nên luôn đi đường này. [image: chạy, giới hạn: code] `modules/backup-ops/services/database-backup-engine.service.ts:225`
- [x] **S** File không ghi nhận nơi sử dụng bị cho vào thùng rác sau 30 ngày rồi xóa hẳn, không có cách tắt. Ảnh sản phẩm dùng bằng link sẽ bị mất. [code] `modules/files/helpers/file-lifecycle-governance.helper.ts:611`
- [x] **M** Lịch sử xuất file cũ bị ghi đè sau khi khởi động lại. [chạy] Nhập, báo cáo, tìm kiếm dùng cùng cách làm. [code] `modules/exports/services/exports.service.ts:637`

### Quay về mặc định sau khi khởi động lại (cùng gốc với lỗi công tắc)

- [x] **S** Cài đặt admin đã lưu không có tác dụng cho tới khi có người mở API cài đặt. [chạy] `modules/settings/services/settings.service.ts:171`
- [x] **S** Trường tùy chỉnh biến mất khỏi app, dữ liệu vẫn còn trong DB. [chạy] `modules/custom-fields/services/custom-fields.service.ts:76`

### Bảo mật

- [x] **S** Mã OTP qua SMS có thể gửi tới số do người đang đăng nhập tự nhập, nên biết mật khẩu là vượt được bước 2. Hiện SMS chưa gửi thật; **phải sửa mục này trước khi** sửa phần gửi OTP bên dưới. [code] `modules/mfa/services/mfa.service.ts:511`
- [x] **S** Người có quyền ủy quyền có thể tự nhận quyền duyệt của người khác, ví dụ giám đốc. [code] `modules/approvals/services/approvals.service.ts:83`
- [x] **S** Người chỉ có quyền xem danh mục có thể xem và tải file xuất của mọi người. [code] `modules/exports/controllers/exports.controller.ts:46`

### Chức năng không chạy như tên gọi

- [ ] **M** Mã OTP và email đặt lại mật khẩu chỉ ghi log, không gửi thật, kể cả khi đã cấu hình SMTP. [code] `apps/worker/processors/critical/critical.processor.ts:132`
  - **Còn chờ chủ dự án duyệt.** Phần xử lý đã xong và có cảnh báo khi tin chỉ được ghi log; việc gửi thật vẫn tắt.
- [x] **S** Lịch báo cáo đã xóa vẫn chạy và tự nhân bản. [code] `modules/reports/services/reports.service.ts:72`

### Triển khai

- [x] **S** Seed trên image production báo thành công nhưng menu, cài đặt, danh mục đều 0 và quyền chỉ có 57/170. Cùng gốc với lỗi thiếu manifest. [chạy mô phỏng]
- [x] **S** Bước kiểm tra sau deploy luôn trượt vì gọi API cần đăng nhập mà không đăng nhập. [chạy] Script deploy sẽ tự quay về bản cũ. [code] `scripts/deploy/smoke-test.mjs:129`

## 6. Bảng 61 module

Đánh giá "Độc lập" và "Dễ đọc" là của lần kiểm tra 27/12, trừ những dòng ghi "đã sửa" hoặc "đã tách file". "Khóa" là không tắt được. "Có, lưu ý" là tắt được nhưng cần biết ghi chú. Module đã tắt thì việc nền của nó cũng dừng.

### Tài khoản và phân quyền

| Module | Độc lập | Dễ đọc | Cho tắt? | Ghi chú |
| :--- | :--- | :--- | :--- | :--- |
| `users` | Tạm | Tạm | Khóa | Gắn chặt với roles, organizations. File chính 1.357 dòng. |
| `auth` | Tốt | Tạm | Khóa | Còn hàm MFA cũ chỉ test dùng. |
| `roles` | Tốt | Tốt | Khóa | |
| `permissions` | Tốt | Tốt | Khóa | |
| `sessions` | Tốt | Tốt | Nên khóa | |
| `credentials` | Tốt | Tốt | Nên khóa | |
| `mfa` | Tốt | Tạm | Nên khóa | Trùng logic hoàn tất đăng nhập với `auth`. |
| `machine-identities` | Tốt | Tạm | Có, lưu ý | Token đã cấp vẫn dùng được tới khi hết hạn. |
| `organizations` | Tốt | Tốt | Có | Kéo theo `organization-members`. |
| `organization-members` | Tạm | Tốt | Có, lưu ý | Phần xử lý thật nằm ở `users`. |
| `audit` | Tốt | Tốt | Có, lưu ý | Chỉ tắt màn hình xem, log vẫn được ghi. |
| `federated-identity` | Tốt | Tạm | Có | File 1.257 dòng, lặp khối ghi lỗi. |
| `identity-provisioning` | Tốt | Tạm | Có | Dừng đồng bộ tài khoản. |
| `privileged-access` | Tốt | Tạm | Có, lưu ý | Tài khoản khẩn cấp đang mở vẫn giữ quyền admin. |

### Giám sát và vận hành

| Module | Độc lập | Dễ đọc | Cho tắt? | Ghi chú |
| :--- | :--- | :--- | :--- | :--- |
| `health` | Tốt | Tốt | Khóa | |
| `system-ops` | Chưa | Tạm | Nên khóa | Nạp cứng cả 17 module còn lại của nhóm. |
| `database-ops` | Tạm | Đã tách file | Có |  |
| `cache-ops` | Tốt | Tạm | Có |  |
| `storage-ops` | Tốt | Tạm | Có |  |
| `messaging-ops` | Tạm | Đã tách file | Có |  |
| `worker-ops` | Tạm | Đã tách file | Có, lưu ý | Chỉ tắt màn hình, worker vẫn xử lý job. Kéo theo `jobs-ops`, `messaging-ops`. |
| `performance` | Tạm | Tạm | Có |  |
| `metrics-ops` | Tốt | Tốt | Có, lưu ý | Tắt là ngừng gửi cảnh báo. |
| `incidents-ops` | Tốt | Tốt | Có, lưu ý | Tắt là ngừng nhận sự kiện bảo mật. |
| `backup-ops` | Tạm | Tạm | Có, lưu ý | Tắt là dừng sao lưu tự động. Kéo theo `database-ops`. |
| `dr-ops` | Tạm | Tạm | Có, lưu ý | Mặc định đã tắt; web nhỏ nên bỏ. |
| `runtimes` | Tốt | Tốt | Có, lưu ý | Kéo theo worker, jobs, messaging, performance. |
| `http-client-ops` | Tốt | Tạm | Có | |
| `scheduler-ops` | Tốt | Tạm | Có | Chỉ tắt màn hình. |
| `jobs-ops` | Tạm | Tạm | Có | Chỉ tắt màn hình. |
| `logs-ops` | Tốt | Đã tách file | Có | Log vẫn được ghi. |
| `traffic` | Tốt | Tạm | Có | Kéo theo `performance`. |

### Nền tảng dùng chung

| Module | Độc lập | Dễ đọc | Cho tắt? | Ghi chú |
| :--- | :--- | :--- | :--- | :--- |
| `settings` | Tốt | Tạm | Khóa | Nhiều chỗ nuốt lỗi DB. |
| `feature-flags` | Tốt | Tạm | Có |  |
| `codes` | Tốt | Tạm | Có, lưu ý | `users` cũng dùng danh mục mã, nên màn hình sẽ cảnh báo khi tắt. |
| `sequences` | Tốt | Tốt | Có, lưu ý | Kéo theo 9 module có tự sinh mã (`files`, `notifications`, `payments`...). |
| `templates` | Tốt | Tạm | Có |  |
| `navigation` | Tốt | Tạm | Có, lưu ý | Tắt là không chỉnh được menu. |
| `localization` | Tốt | Tốt | Có | |
| `custom-fields` | Tốt | Tốt | Có | |
| `files` | Tạm | Tạm | Có, lưu ý | Tắt là ngừng dọn file cũ. |
| `notifications` | Tạm | Tạm | Có |  |
| `notification-delivery` | Tạm | Đã tách file | Có, lưu ý | Tin đang chờ được giữ lại tối đa 7 ngày, bật lên thì gửi tiếp. |
| `search` | Tốt | Tạm | Có, lưu ý | Bỏ dễ, không module nào cần. |
| `imports` | Tốt | Tạm | Có |  |
| `exports` | Tốt | Tạm | Có | Kéo theo `reports`. |
| `reports` | Tốt | Tạm | Có | Báo cáo định kỳ cũng dừng. |

### Nghiệp vụ và tích hợp

| Module | Độc lập | Dễ đọc | Cho tắt? | Ghi chú |
| :--- | :--- | :--- | :--- | :--- |
| `workflows` | Tạm | Tạm | Có |  |
| `approvals` | Tốt | Tốt | Có | Kéo theo `workflows`. |
| `comments` | Tốt | Tốt | Có | Kéo theo `workflows`. |
| `calendar` | Tốt | Tạm | Có |  |
| `webhooks` | Tốt | Tạm | Có, lưu ý | Bản ghi kẹt ở trạng thái chờ. |
| `inbound-webhooks` | Tốt | Tốt | Có, lưu ý | Sự kiện đang chờ bị kẹt. |
| `payments` | Tốt | Tốt | Có, lưu ý | Chặn luôn kết quả từ cổng thanh toán. |
| `provider-registry` | Tạm | Tốt | Có, lưu ý | Chỉ tắt màn hình. |
| `outbox` | Tốt | Tốt | Nên khóa | |
| `idempotency` | Tốt | Tốt | Nên khóa | |
| `reconciliation` | Tốt | Tốt | Có | |
| `data-governance` | Tạm | Tốt | Có, lưu ý | Không gỡ được lệnh giữ dữ liệu khi đang tắt. |
| `compliance` | Tốt | Tốt | Có | Có thêm một công tắc riêng. |
| `internal-requests` | Tốt | Tốt | Có | Module mẫu. |

## 7. Lỗi mức vừa

Tất cả đều được tìm thấy ở mức [code].

### Tài khoản

- [x] Quên mật khẩu trả mã đặt lại ngay trong phản hồi ở mọi môi trường không tên là `production` (gồm cả staging). `credentials/services/password.service.ts:322`
- [x] Đồng bộ SCIM mở khóa tài khoản mà admin đã khóa tay. `identity-provisioning/services/scim-users.service.ts:905`
- [x] Danh sách người dùng SCIM đọc từng người một, chậm khi nhiều người. `scim-users.service.ts:211`
- [x] Ghi phiên đăng nhập ở mỗi request có thể làm mất tác dụng của đăng xuất. `sessions/services/session.service.ts:511`
- [x] Ghi audit lỗi thì chỉ giữ trong RAM, không báo. `packages/security/providers/audit-log.service.ts:137`
- [x] Hai đoạn "hoàn tất đăng nhập sau MFA" đã lệch nhau. `mfa/services/mfa-lifecycle.service.ts:186`

### Sao lưu và giám sát

- [x] Chính sách sao lưu mới có thể không bao giờ chạy lần đầu mà không có cảnh báo. `backup-ops/helpers/backup-cron.helper.ts:121`
- [x] Múi giờ của lịch sao lưu được lưu nhưng không dùng. `backup-cron.helper.ts:79`

### Nền tảng

- [x] Cấu hình lưu qua API thông báo chỉ nằm trong RAM. `notifications/services/notifications.service.ts:173`
- [x] DB từ chối lưu nhưng một số API admin vẫn báo thành công. `navigation/services/menus.service.ts:288`
- [x] File bị cách ly vẫn tải được bằng link tạm đã tạo trước. `files/helpers/file-delivery-stream.helper.ts:378`
- [x] Đọc nhiều cài đặt thì mỗi khóa lại nạp cả bảng. `settings/services/settings.service.ts:707`
- [x] Hai file cấu hình thông báo giống nhau 389 dòng. `notification-delivery/helpers/notification-delivery-config.helper.ts`

### Nghiệp vụ

- [x] VNPay không nhận được phản hồi đúng định dạng. `payments/controllers/payments-callback.controller.ts:87`
- [x] Sự kiện thanh toán không tới webhook hay nơi đăng ký nghe. `payments/services/payment-callbacks.service.ts:615`
- [x] Đối soát trực tiếp báo thiếu sai khi có hơn 100 giao dịch. `payments/services/payment-reconciliation.service.ts:157`
- [x] Sửa dữ liệu đối soát báo xong nhưng không đổi gì. `reconciliation/adapters/generic-dataset.adapter.ts:200`
- [x] Webhook nhận vào bị mất nếu queue gián đoạn ngắn. `inbound-webhooks/services/inbound-webhooks-receive.service.ts:611`
- [x] Bước quy trình lưu nhiều lần, không chung giao dịch. `workflows/helpers/workflow-instance-execution.helper.ts:292`
- [x] Xem chi tiết quy trình bỏ qua phạm vi dữ liệu. `workflows/services/workflows.service.ts:457`
- [x] Sự kiện lịch riêng tư hiện với người khác. `calendar/services/calendar.service.ts:206`
- [x] Lịch theo khoảng ngày chỉ hiện khoảng 100 sự kiện đầu. `calendar.service.ts:218`
- [x] Đồng bộ Google Calendar chưa có token vẫn báo thành công kèm link Meet giả. `calendar/adapters/calendar-provider.adapters.ts:325`
- [x] Người chỉ được đọc bình luận xem được dữ liệu trước/sau trong audit. `comments/services/comments.service.ts:636`
- [x] Dữ liệu cá nhân còn sót sau khi duyệt yêu cầu xóa. `data-governance/services/dsar.service.ts:220`
- [x] Lệnh giữ dữ liệu không bảo vệ file. `data-governance/services/personal-data-contributors.service.ts:362`
- [x] Nhập file ghi đè được phiếu đã duyệt. `project-modules/internal-requests/services/internal-requests.service.ts:511`

### Dễ đọc

- [x] Tách dần 5 module khó đọc: `database-ops`, `messaging-ops`, `worker-ops`, `logs-ops`, `notification-delivery`.
- [x] Hai tab frontend dài khoảng 1.400–1.500 dòng: `ComplianceTab.tsx`, `DataPrivacyTab.tsx`.
- [x] Danh sách module chép tay ở nhiều nơi, dễ lệch. `apps/runtime-module.registry.ts` là bản sao chỉ test dùng.

## 8. Còn lại

### Cần chủ dự án quyết định

- [ ] **Bật gửi thật** email và SMS (mã OTP, đặt lại mật khẩu). Cần duyệt vì là gửi ra ngoài và SMS tốn tiền. Khi bật, mã OTP nằm tạm trong Redis dạng chữ thường tới lúc gửi xong.
- [ ] Đổi ứng dụng xác thực (TOTP) hoặc cấp lại mã khôi phục chưa hỏi lại mật khẩu, nên ai chiếm được phiên đăng nhập có thể thay luôn bước 2. `mfa/services/mfa.service.ts`
- [ ] Người có quyền `users.create` tạo được tài khoản với vai trò quản trị mà không phải xác thực lại. Nhập từ file thì đã chặn.
- [ ] Sửa người dùng có sẵn qua file chỉ cần quyền `users.import`, trong khi sửa trên màn hình cần `users.update`.

### Phụ thuộc tùy chọn bị nạp cứng (đã sửa)

Trước khi sửa: chọn riêng `webhooks` cần 13 module nhưng nạp 17, `internal-requests` 13 nhưng nạp 20. Giờ 60/61 module chỉ nạp đúng phần được chọn. Bản cài đủ vẫn có đủ dịch vụ như cũ.

- [x] Khai `codes`, `feature-flags`, `incidents-ops`, `identity-provisioning`, `federated-identity` cho worker.
- [x] `exports` là bắt buộc với `reports`, vì file báo cáo đi từ worker sang API qua `exports`.
- [x] Bỏ import cứng tới module tùy chọn; module được dùng chung là `@Global()`.
- [x] Giữ 9 import của `data-governance` và ghi rõ là ngoại lệ.
- [x] Test: module thực nạp phải đúng bằng module được chọn. `test/unit/runtime/each-module-alone.spec.ts`
- [x] Module tự sinh mã phải có `sequences` (9 module), nếu không mã trùng sau khi khởi động lại.
- [x] Thiếu module thì không báo thành công giả: email không gửi được thì tính là bỏ qua, nhắc lịch ghi "bỏ qua", file đính kèm bị từ chối.

### Phê duyệt nhiều cấp

- [x] `workflows` phát đủ các sự kiện đã khai, thêm `workflows.instance_finished` để module nghiệp vụ biết kết quả cuối.
- [x] Còn bước chờ duyệt thì không ai chuyển tay hồ sơ được, kể cả quản trị viên. Người tạo chỉ được rút về nháp hoặc hủy.
- [x] Không tìm thấy người duyệt thì không gửi được. Trước đây người gửi tự duyệt được hồ sơ của mình.
- [x] Quyết định hoặc giao bước duyệt đều phải biết ai làm.
- [x] Quét quá hạn không còn ghi đè hồ sơ vừa được duyệt.
- [x] Có hàm tạo mẫu quy trình, chuyển bước và hủy cho module nghiệp vụ. Hướng dẫn: `docs/guides/creating-a-module.md`.
- [ ] Chưa chạy thử với database, outbox và worker thật; mới chạy bằng dữ liệu trong RAM.
- [ ] Một bản ghi mở được hai hồ sơ duyệt cùng lúc. Module nghiệp vụ phải tự chặn.
- [ ] Trả hồ sơ về bước duyệt trước thì người duyệt bước đó không được báo.
- [ ] Vào bước duyệt chỉ báo người duyệt đầu tiên khi mẫu quy trình có khai hành động `NOTIFY`.
- [x] Module mẫu `internal-requests`: người gửi có quyền duyệt vẫn tự duyệt được yêu cầu của mình. Chủ dự án chọn giữ như vậy (28/12/2026).
- [ ] Module mẫu `internal-requests`: trạng thái "đã hủy" không có cách nào đặt.

### Việc nhỏ, làm sau

- [ ] Khi module tắt, API trả 503 nên bị ghi log mức lỗi và tính vào cảnh báo lỗi 5xx.
- [ ] Trang tổng quan admin: tỷ lệ đăng nhập và biểu đồ chỉ tính lượt đăng nhập của chính người đang xem, chưa phải cả hệ thống.
- [ ] Báo cáo đối soát SCIM cũ (`scim_reconciliation_runs`) có thể còn tên của người đã yêu cầu xóa dữ liệu.
- [ ] Bản sao lưu dài hơn 10 phút có thể chạy trùng với lượt kế tiếp, vì khóa chỉ giữ 10 phút.
- [ ] Sửa người dùng qua file lưu theo ba bước (thông tin, vai trò, đơn vị), nên lỗi ở bước sau vẫn giữ thay đổi của bước trước.
- [ ] `scripts/deploy/rollback.sh`: tự quay về bản cũ hơn một bậc so với bản cần quay về, và không quay được khi mới có một bản. Làm cùng đợt sửa CI.
- [ ] `.gitlab-ci.yml`: dòng `APP_VERSION` sai cú pháp YAML. Làm cùng đợt sửa CI.
- [ ] Còn nhiều hàm dài hơn 150 dòng ở các module ngoài 5 module đã tách.
