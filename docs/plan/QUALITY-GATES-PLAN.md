# Kế hoạch viết lại bộ kiểm tra chất lượng (code, commit, push, CI/CD)

Ngày lập: 28/12/2026. Số liệu đo trên máy Windows của dự án, tại commit `c3fd9630` cộng phần chưa commit.
Chưa ai xem được lịch sử chạy trên GitHub, nên những chỗ ghi "nhiều khả năng" cần mở trang Actions để xác nhận.

## 1. Kết luận

Dự án có gần 12.000 dòng code và cấu hình để kiểm tra, nhưng phần lớn không chặn được gì:

| Cổng | Đang có vẻ như | Thực tế |
|---|---|---|
| Commit | Có hook | Hook chưa được cài. 23 trong 43 commit gần đây có đụng backend chứa file sai format |
| Push | Không có | 3 lần push gần nhất đều đi thẳng vào `main` |
| CI bảo mật | 8 bước quét | Trỏ tới bản Trivy đã bị gỡ, nhiều khả năng cả job không chạy được |
| CD | Chạy sau khi CI xanh (tài liệu ghi vậy) | Không chờ CI. Code hỏng vẫn được build và đưa đi deploy |
| Rule khóa setting | Báo OK | Regex sai từ ngày viết, chưa từng khớp. Đang sót 13 khóa |

Hướng làm: **bỏ khoảng 10.200 dòng, viết mới khoảng 600 dòng script**, và rút `ci.yml` cùng `cd.yml` từ 1.055 xuống khoảng 300 dòng (phần viết mới là ước tính, chưa tính test). Mỗi rule còn lại phải chặn được thật.

## 2. Điều kiện để một rule được tồn tại

1. Đã có lỗi thật trong lịch sử dự án, hoặc nếu sai thì mất tiền, lộ dữ liệu, sập hệ thống.
2. Ít báo sai. Rule báo sai nhiều sẽ làm mọi người bỏ qua cả rule đúng.
3. Có một ví dụ sai và một ví dụ đúng để test chính rule đó. Rule khóa setting chết mà không ai biết vì thiếu bước này.
4. Vi phạm thì phải dừng lại. Không giữ rule chỉ cảnh báo.

Không đủ bốn điều thì không viết. Đang có mà không đủ thì xóa.

## 3. Bộ rule mới

### 3.1. Khi commit: dưới 1 giây với commit nhỏ, khoảng 11 giây với commit gần 500 file

Một file `scripts/check/commit.mjs`, đọc `git diff` đúng một lần, không tự sửa file.

| Rule | Lý do |
|---|---|
| Format của phần sắp commit | Lỗi hay gặp nhất: 23/43 commit |
| Lộ mật khẩu, token, private key | Đã đẩy lên thì không thu lại được |
| Còn dấu xung đột merge, test bị tắt (`.skip`, `.only`, `fit`...) | Chưa từng xảy ra, nhưng gần như không tốn thời gian |

### 3.2. Khi push: mục tiêu dưới 1 phút

Một file `scripts/check/push.mjs`, chỉ chạy cho phần có thay đổi.

| Rule | Thời gian đo được |
|---|---|
| ESLint các file backend đã đổi | 6–10 giây |
| Lint và hardcode check của frontend | khoảng 1 giây |
| Kiểm tra kiểu dữ liệu, chạy tăng dần | backend 14 giây, frontend 4,5 giây (lần đầu lâu hơn) |

Kiểm tra kiểu chỉ chặn khi phần đó không còn file chưa commit. Nếu còn thì chỉ nhắc, để việc dở dang của phiên khác không chặn mình.

### 3.3. Rule code backend

**Trong ESLint, thấy ngay khi gõ:**

| Rule | Lý do |
|---|---|
| Không import file nội bộ của module khác; `packages/` không import module; controller không đụng entity hay repository | Rule cũ đọc từng dòng nên sót 29% import giữa các module |
| Không đọc `process.env` và không gọi HTTP trực tiếp trong module | Đang sạch, chỉ chuyển chỗ kiểm tra |
| Không ghép biến vào câu SQL; không `eval`, không chạy shell ghép chuỗi, không tắt TLS | Bộ quét tự viết chỉ bắt được 2/20 chỗ SQL trong code chạy thật |
| Không `.catch(() => null)` im lặng, chỉ áp cho `privileged-access`, `auth`, `sessions`, `credentials`, `mfa` | Có chỗ ghi "đã thực thi" dù thu hồi phiên bị lỗi. Khoảng 56 chỗ cần dọn |
| Cấm `any` (đổi từ cảnh báo sang lỗi) | Code đang có 0 chỗ, nên không tốn công |
| Không đặt file test trong `src/` | Jest không quét ở đó, nên test sẽ không bao giờ chạy |
| Quên `await` (`no-floating-promises`), chỉ chạy trên CI | Cần khoảng 3 GB RAM, không hợp để chạy lúc commit |

**Trong một script `scripts/check/architecture.mjs`**, dành cho thứ phải nhìn nhiều file. Script này thay linter 875 dòng, không cần build:

| Rule | Số lần linter hiện tại sẽ bắt được nếu chạy lại trên 129 commit cũ |
|---|---|
| Module để lộ entity hoặc repository ra ngoài | 100 (phần `export` trong `index.ts` do ESLint lo) |
| Thiếu bản dịch cho mã lỗi | 57 |
| Dùng module khác mà không khai báo trong manifest | 28 |
| Truy vấn bảng của module khác | 2 |
| Module phụ thuộc vòng tròn | 1 vòng (`users` và `notifications`) |
| Import nội bộ module khác bằng đường dẫn `../../` | 0, nhưng ESLint không thấy được kiểu này |
| Khóa setting chưa khai báo | Rule cũ hỏng. Hiện có 13 khóa |

### 3.4. Test bảo vệ dữ liệu (công cụ có sẵn không làm thay được)

| Test | Lý do |
|---|---|
| Danh sách route công khai và route chỉ cần đăng nhập, phải duyệt mới được thêm. Các route còn lại gọi không token phải trả 401 | Quên gắn quyền thì mọi tài khoản đều vào được. Đã từng có 273 route vận hành bị để công khai, sửa ở `12fd66e4` |
| Người A tạo, người B không xem được: exports, files, calendar, approvals, comments, workflows | Khoảng 7–8 lỗi đã ghi nhận |
| Mức coverage tối thiểu cho auth, mfa, sessions, payments, files | Hiện coverage về 0 thì CI vẫn xanh |
| Setting và custom field còn nguyên sau khi khởi động lại | Hai phần này chưa có test trên DB thật |
| Đường dẫn API của frontend phải có trong OpenAPI | Đang có 12 đường dẫn không còn tồn tại |

### 3.5. CI/CD: chỉ GitHub, 3 file

- **`ci.yml`**, chạy khi có PR và được `cd.yml` gọi:
  - Chung: lockfile, cú pháp shell và compose, quét secret bằng gitleaks, test của chính các script.
  - Backend: format, lint, kiểu, kiến trúc, so API, toàn bộ test, migration và seed hai lần trên DB thật.
  - Frontend: lint, test, build.
  - Docker: chỉ chạy khi PR đụng file Docker hoặc deploy.
  - `ci-ok`: đèn xanh hoặc đỏ duy nhất.
- **`cd.yml`**: `ci-ok` xanh → build image một lần → chạy thử **đúng image đó** với DB thật (migrate, seed, đăng nhập, đếm module và quyền) → quét lỗ hổng → đẩy lên registry → deploy.
- **`weekly.yml`**: quét lỗ hổng thư viện, image và toàn bộ lịch sử git. Những thứ này đổi theo bên ngoài, không theo từng PR.

Mọi action ghim theo mã commit, và dùng Dependabot để nhắc cập nhật.

## 4. Bỏ gì

| Bỏ | Dòng | Lý do | Thay bằng |
|---|---|---|---|
| Bộ quét bảo mật tự viết, giữ lại `scan-docker-images.sh` | 3.151 | Sót nhiều, có chỗ báo đạt khi chưa chạy | gitleaks, Trivy, `npm audit`, rule ESLint |
| Bảng chấm điểm `scripts/quality` | 2.898 | Bỏ qua 5/6 tiêu chí vẫn được A+. Không pipeline nào gọi | Không cần |
| Báo cáo CI ra Excel | 2.134 | Không nơi nào trong repo đọc | Log của từng công cụ và `ci-ok` |
| Linter kiến trúc cũ | 875 | Xem mục 3.3 | ESLint và một script |
| `.gitlab-ci.yml` | 555 | Repo chỉ có remote GitHub | Chuyển bước kiểm tra migration sang GitHub |
| `guard-diff.mjs` | 223 | Mỗi file gọi git một lần: 401 file mất 28 giây. Git lỗi vẫn báo đạt | `commit.mjs` |
| Dọn registry, báo cáo coverage, quét DAST staging | 398 | Không chạy đúng hoặc không chặn gì | Mức coverage tối thiểu |
| commitlint, lint-staged | – | commitlint chỉ bắt được tiêu đề dài. lint-staged gọi ESLint khác bản với CI | `commit.mjs` |

**Giữ nguyên:** cấu hình TypeScript, Prettier, `check-hardcode.mjs`, `check-lockfiles.mjs`, test trên Postgres và Redis thật, `docker/smoke-test.sh`, các test payment, webhook, file, và test kiểm tra dependency injection.
**Giữ nhưng phải sửa:** `check-api-changes.mjs`, `migrate-db.sh`, `validate-configs.sh`, `scan-docker-images.sh`.

## 5. Đã cân nhắc và không thêm

| Không thêm | Lý do |
|---|---|
| Giới hạn độ dài file, hàm, độ phức tạp | 711 hàm vượt ngưỡng ngay ngày đầu. Chia nhỏ cho đủ số không giảm lỗi |
| `no-unnecessary-condition` và các rule tương tự | 1.504 chỗ báo, xem khoảng 70 mẫu không có lỗi thật |
| "Sửa code thì phải sửa test" | Đổi bừa một file test là qua |
| Bắt buộc dùng transaction | Nhiều chỗ cố ý lưu hai bước, ví dụ trước và sau khi gọi cổng thanh toán. Sửa tay các chỗ sai rõ |
| Bắt mọi biến môi trường phải ghi tài liệu | Khoảng 170–210 trên 510 biến không có trong từng file mẫu, đa số có giá trị mặc định |
| dependency-cruiser, Semgrep | Trùng với ESLint và script ở mục 3.3 |

## 6. Thứ tự làm

Mỗi đợt là một commit riêng. Bật rule nào thì dọn sạch vi phạm của rule đó trong cùng đợt.

### Đợt 1: Cho cổng hiện có chặn được thật
1. Nâng `mysql2`, `es-toolkit`, `parse5` vì đang có lỗ hổng mức cao.
2. Sửa job bảo mật: bỏ bước Trivy hỏng và Semgrep, nâng gitleaks-action.
3. Cho `cd.yml` chờ CI. Phải làm **sau** bước 1 và 2, nếu không mọi lần deploy đều bị chặn.
4. Thống nhất xuống dòng LF trong `.gitattributes`; sửa các lệnh `NODE_OPTIONS=...` để chạy được trên Windows.
5. Đổi `any` và cảnh báo oxlint thành lỗi; CI chỉ chạy ESLint một lần.

**Xong khi:** đẩy một nhánh thử có lỗi thì CI đỏ và CD không chạy; `npm run check` chạy được trên Windows.

### Đợt 2: Commit và push
1. Viết `commit.mjs`, `push.mjs` kèm test cho từng rule.
2. Bỏ `guard-diff.mjs`, lint-staged, commitlint ở mọi nơi đang gọi tới.
3. Bật hook sau cùng và ghi vào README.

**Xong khi:** 5 commit cố tình sai đều bị chặn, commit 400 file mất dưới 15 giây.

### Đợt 3: Rule code
1. Chuyển rule sang ESLint, viết `architecture.mjs`, bỏ linter cũ.
2. Sửa 13 khóa setting. **Không được chỉ khai báo thêm vào manifest:** với ClamAV, cách đó sẽ âm thầm tắt quét virus trên máy đang bật qua `.env`. Bốn khóa thông báo đang dùng tên cũ, nên giá trị admin chỉnh không có tác dụng.
3. Sửa các chỗ nuốt lỗi trong nhóm module bảo mật.

**Xong khi:** mỗi rule bắt được ví dụ sai, bỏ qua ví dụ đúng, và toàn repo sạch.

### Đợt 4: Test bảo vệ dữ liệu
Làm theo mục 3.4, bắt đầu từ danh sách route.

**Xong khi:** thêm một route không gắn quyền thì test đỏ.

### Đợt 5: Gọn CI/CD
1. Viết lại 3 file ở mục 3.5, xóa phần ở mục 4.
2. Sửa rollback: đang quay về bản cũ hơn một bậc so với bản chạy tốt gần nhất.
3. Chạy migration từ image mới. Hiện CD không chạy migration, còn `migrate-db.sh` lại dùng file của bản cũ.
4. Cập nhật tài liệu: hướng dẫn deploy có 5 lệnh sai, `.agents/AGENTS.md` trỏ tới 5 file không tồn tại.

**Xong khi:** deploy thử v1, v2, rồi v3 lỗi thì hệ thống quay về v2.

## 7. Cần chủ dự án quyết

| Câu hỏi | Cần trước | Đề xuất |
|---|---|---|
| Đã có server để deploy chưa? CD hiện không kết nối tới server nào mà vẫn báo xanh | Đợt 5 | Chưa có thì bỏ bước deploy, giữ build. Có thì chỉ giữ một kiểu deploy, bỏ blue-green, canary, K8s |
| Production dùng MySQL hay Postgres? CI chỉ test Postgres, đa số file env mẫu lại là MySQL | Đợt 5 | Test đúng loại đang dùng |
| Có ai dùng file Excel CI và bảng chấm điểm không? | Đợt 5 | Không ai dùng thì xóa |
| Có cần giữ quy ước tiêu đề commit không? | Đợt 2 | Bỏ. Nếu giữ thì chỉ kiểm tra loại commit, cho dài tới 150 ký tự |
