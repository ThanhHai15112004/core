# Báo Cáo Benchmark Tốc Độ Khởi Động & Bộ Nhớ (Core V1)

Báo cáo ghi nhận kết quả đo thực tế bằng lệnh `npm --prefix backend run cli -- benchmark:runtime --profiles=minimal,admin-sample,full --iterations=2 --out=reports/core-v1-benchmark.json`.

- **Thời điểm đo:** `2026-11-30T09:17:47Z`
- **Môi trường:** Node.js `v22.23.5` trên `linux-x64` (mỗi profile chạy trên tiến trình Node cô lập riêng, trung bình 2 vòng, chế độ đo DI & module boot thuần không nhiễu mạng DB/Redis).
- **Dữ liệu gốc:** [backend/reports/core-v1-benchmark.json](../../backend/reports/core-v1-benchmark.json)

---

## 1. Bảng so sánh dự án nhỏ vs dự án quản trị mẫu vs toàn bộ Core

| Profile | Feature Modules (API) | Nest Container Modules | Controllers | Providers | DI Bootstrap Avg (ms) | Cold Start Avg (ms) | RSS Avg (MB) | Heap Used Avg (MB) | Heap Total Avg (MB) |
| :--- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| **`minimal`** (Dự án nhỏ — Auth/Users/RBAC/Audit/Health) | **15** | **55** | **16** | **452** | **314.24 ms** *(312.08–316.40)* | **1,714.13 ms** | **349.28 MB** | **230.82 MB** | **259.06 MB** |
| **`admin-sample`** (Dự án mẫu 15.7 + Shared Services + `internal-requests`) | **26** *(39 manifest)* | **100** | **45** | **775** | **459.79 ms** *(448.58–471.01)* | **1,919.26 ms** | **356.02 MB** | **236.49 MB** | **266.66 MB** |
| **`full`** (Toàn bộ Core + Sample) | **45** *(61 manifest)* | **138** | **68** | **1,147** | **638.24 ms** *(611.76–664.71)* | **2,005.43 ms** | **354.88 MB** | **232.55 MB** | **270.29 MB** |

---

## 2. Phân tích kết quả & khuyến nghị tối ưu

1. **Hiệu quả rõ rệt ở tầng NestJS DI & Routing (`SelectiveApiModule`):**
   - Dự án nhỏ (`minimal`) khởi tạo cây DI **nhanh hơn 2.03 lần (-324 ms)** so với bản `full` (314.24 ms so với 638.24 ms).
   - Số lượng NestJS container module giảm **60%** (55 vs 138), số controller giảm **76%** (16 vs 68), số provider giảm **61%** (452 vs 1,147) và `Heap Total` thấp hơn **11.23 MB** (259.06 MB vs 270.29 MB).
   - Dự án quản trị mẫu (`admin-sample`) nằm đúng điểm cân bằng giữa tính đầy đủ nghiệp vụ (IAM + Shared Services + Operations Console + `internal-requests`) và tốc độ khởi động DI (~460 ms, nhanh hơn bản `full` ~28%).

2. **Điểm cần lưu ý cho giai đoạn V1.1+ (Phân tích trung thực từ số liệu đo):**
   - Thời gian nạp module ESM ban đầu (`importMs` ≈ 1,367–1,459 ms) và RSS nền (~349–356 MB) gần như tương đương giữa 3 profile vì [runtime-module.registry.ts](../../backend/src/apps/runtime-module.registry.ts) vẫn dùng static ES `import` cho tất cả các class module để đảm bảo an toàn biên dịch & tương thích ngược.
   - **Đề xuất cho Core V1.1:** Chuyển bảng đăng ký trong `runtime-module.registry.ts` sang dynamic `await import(...)` theo `enabledModules` để cắt giảm thêm thời gian parse ESM và bộ nhớ RSS nền cho các dự án nhỏ chạy container ít RAM.

---

## 3. Cách tái chạy benchmark

```bash
npm --prefix backend run build
npm --prefix backend run cli -- benchmark:runtime --profiles=minimal,admin-sample,full --iterations=3 --out=reports/core-v1-benchmark.json
```
