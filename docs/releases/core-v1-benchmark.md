# Báo Cáo Benchmark Tốc Độ Khởi Động & Bộ Nhớ (Core V1)

Báo cáo ghi nhận kết quả đo thực tế bằng lệnh `npm --prefix backend run cli -- benchmark:runtime --profiles=minimal,admin-sample,full --iterations=2 --out=reports/core-v1-benchmark.json`.

- **Thời điểm đo:** `2026-12-07T02:29:05Z`
- **Môi trường:** Node.js `v22.23.5` trên `linux-x64` (mỗi profile chạy trên tiến trình Node cô lập riêng, trung bình 2 vòng, chế độ đo DI & dynamic ESM module loading thuần không nhiễu mạng DB/Redis).
- **Dữ liệu gốc:** [backend/reports/core-v1-benchmark.json](../../backend/reports/core-v1-benchmark.json)

---

## 1. Bảng so sánh dự án nhỏ vs dự án quản trị mẫu vs toàn bộ Core

| Profile | Feature Modules (API) | Nest Container Modules | Controllers | Providers | DI Bootstrap Avg (ms) | Cold Start Avg (ms) | RSS Avg (MB) | Heap Used Avg (MB) | Heap Total Avg (MB) |
| :--- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| **`minimal`** (Dự án nhỏ — Auth/Users/RBAC/Audit/Health) | **15** | **55** | **16** | **452** | **434.31 ms** *(416.48–452.13)* | **960.74 ms** | **190.27 MB** | **79.26 MB** | **106.79 MB** |
| **`admin-sample`** (Dự án mẫu 15.7 + Shared Services + `internal-requests`) | **26** *(39 manifest)* | **100** | **45** | **776** | **819.31 ms** *(814.99–823.62)* | **1,347.14 ms** | **229.27 MB** | **119.76 MB** | **143.04 MB** |
| **`full`** (Toàn bộ Core + Sample) | **45** *(61 manifest)* | **138** | **68** | **1,148** | **1,386.45 ms** *(1,349.45–1,423.44)* | **1,927.56 ms** | **280.67 MB** | **165.54 MB** | **187.23 MB** |

---

## 2. Phân tích kết quả & tối ưu đã triển khai

1. **Hiệu quả thực tế từ Dynamic ESM Loading (`runtime-module.loaders.ts` + `SelectiveApiModule.registerAsync`):**
   - Nhờ tách bảng loader động (`await import(...)`) tại [runtime-module.loaders.ts](../../backend/src/apps/runtime-module.loaders.ts) và [selective-api.module.ts](../../backend/src/apps/api/selective-api.module.ts), các dự án nhỏ (`minimal`) **không còn parse ESM** các module không bật.
   - Dự án nhỏ (`minimal`) khởi tạo **nhanh hơn 3.19 lần (-952.14 ms)** so với bản `full` (434.31 ms so với 1,386.45 ms), đồng thời **Cold Start giảm hơn một nửa** (960.74 ms vs 1,927.56 ms).
   - **Tiết kiệm bộ nhớ vượt trội:** RSS giảm **90.40 MB** (190.27 MB vs 280.67 MB) và Heap Used giảm **86.28 MB** (-52%: 79.26 MB vs 165.54 MB); so với trước khi lazy-load (RSS ~349 MB, Heap ~231 MB), mức tiêu thụ RAM của bản `minimal` giảm gần một nửa.
   - Số lượng NestJS container module giảm **60%** (55 vs 138), số controller giảm **76%** (16 vs 68), số provider giảm **61%** (452 vs 1,148).
   - Dự án quản trị mẫu (`admin-sample`) nằm đúng điểm cân bằng giữa tính đầy đủ nghiệp vụ (IAM + Shared Services + Operations Console + `internal-requests`) và tài nguyên nhẹ (~229 MB RSS, ~1.35s cold start).

---

## 3. Cách tái chạy benchmark

```bash
npm --prefix backend run build
npm --prefix backend run cli -- benchmark:runtime --profiles=minimal,admin-sample,full --iterations=3 --out=reports/core-v1-benchmark.json
```
