# Frontend — Core Framework

Giao diện mẫu xây dựng trên **React 19 + Vite 8 + TypeScript**, theo triết lý tách biệt tầng **kỹ thuật dùng chung** (`core/`) khỏi **nghiệp vụ của app** (`modules/`).

---

## Cấu Trúc Thư Mục `src/`

```text
src/
├── core/                 # Phần dùng chung, copy được sang dự án khác
│   ├── ui/               #   primitives/ (Button, Dialog…), blocks/ (DataTable, Panel…), charts/, layout/ (AppShell, Sidebar…)
│   ├── theme/            #   Màu và theme sáng/tối (tokens.css) — nơi duy nhất khai báo màu
│   ├── i18n/             #   useLocale + locales/: ui.* dùng chung, admin* và monitoring* chỉ nạp khi mở app đó
│   ├── data/             #   TanStack Query: useLiveQuery, useAppMutation
│   ├── router/           #   Bọc react-router-dom: lazyNamed, useQueryState
│   ├── hooks/ · lib/     #   Hook và hàm kỹ thuật (useActiveModules, format, csv)
│   ├── services/         #   api.ts (gọi backend), module-switch.api.ts (bật/tắt module)
│   └── types/ · constants/
│
├── modules/
│   ├── admin/            # Trang quản trị /admin
│   ├── monitoring/       # Trang giám sát /monitoring
│   └── <module>/         # Phần gọi API và kiểu dữ liệu của một module backend (users, files, payments…)
│
├── routes/               # Đường dẫn hai app (app.routes.ts) và API vận hành (api.routes.ts)
├── config/               # frontendConfig: địa chỉ API, bật/bỏ trang quản trị và trang giám sát
├── App.tsx               # Chọn app theo đường dẫn
└── main.tsx              # Điểm bắt đầu
```

`admin/` và `monitoring/` có cùng cách chia: `constants/navigation.ts` (danh sách trang), `pages/<trang>/`, `services/` (gọi API), `shell/` (khung trang), `context/` (đăng nhập). Quy ước giao diện nằm trong `DESIGN.md` của từng app.

---

## Scripts

```bash
npm run dev       # Vite dev server (http://localhost:5175)
npm run build     # tsc + Vite build → dist/
npm run lint      # oxlint + scripts/check-hardcode.mjs (chặn mã màu, inline color, chữ thô trong JSX)
npm test          # vitest
npm run preview   # Preview bản build production
```

---

## Biến Môi Trường

| Biến | Mô tả | Mặc định |
| :--- | :---- | :------- |
| `VITE_API_BASE_URL` | Địa chỉ Backend API khi build hoặc chạy dev | `http://localhost:3006/api/v1` |
| `RUNTIME_API_BASE_URL` | Địa chỉ Backend API, đọc lúc container khởi động | `/api/v1` |
| `RUNTIME_ENABLE_ADMIN` | `false` thì bỏ trang quản trị | `true` |
| `RUNTIME_ENABLE_MONITORING` | `false` thì bỏ trang giám sát | `true` |

Biến `VITE_*` đặt trong file `.env` (local); biến `RUNTIME_*` đặt qua Docker Compose, đổi không cần build lại.

---

## Quy Tắc Kiến Trúc

### `core/` — điều kiện để mang đi dùng lại
- **Một chiều tuyệt đối**: `core/` KHÔNG import bất kỳ thứ gì từ `modules/`.
- **Không hardcode nghiệp vụ**: Component nhận dữ liệu qua props, không tự fetch API nghiệp vụ.
- **API theo hình dạng dữ liệu**: Table nhận `columns` + `data` generic, không hardcode field nghiệp vụ.

### Giao diện (mọi chỗ dùng `core/ui`)
- **Dùng chung thì ở `core/`**: component được từ 2 trang trở lên dùng phải nằm trong `core/ui`, generic, nhận chữ qua props / `t('ui.*')`.
- **Không hardcode màu**: chỉ dùng utility map từ token (`bg-panel`, `text-fg`, `text-crit-fg`, `TONE_CLASS[tone]`); palette mặc định của Tailwind đã bị xoá. Biểu đồ lấy màu từ theme lúc chạy.
- **Không hardcode chữ / số**: chữ qua `t()`, số cấu hình là hằng có tên trong `constants/`.
- **Ít chữ, dữ liệu rõ**: header không subtext; giải thích để trong tooltip ⓘ (`hint`); null hiện `—`, không tự thành 0.
- File cũ chưa sạch nằm trong `scripts/hardcode-baseline.json` (chạy `node scripts/check-hardcode.mjs --write-baseline` để thu gọn).

### `modules/` — nghiệp vụ của app này
- Được phép phụ thuộc `core/`, không có chiều ngược lại.
- Đặt tên module khớp với module backend tương ứng (ví dụ: `users/` ↔ `backend/src/modules/users/`).
- Không tạo sẵn thư mục con — chỉ tạo khi có file thật.

### Thứ tự tái sử dụng component
```
Dùng lại → Kết hợp → Mở rộng → Tách vào core/ → Tạo mới cục bộ
```

---

## Thêm Trang Mới

1. Tạo `src/modules/<admin|monitoring>/pages/<trang>/` và file gọi API trong `services/` khi cần
2. Khai báo trang trong `constants/navigation.ts` của app đó (module backend, quyền xem)
3. Nối trang vào `AdminRouter.tsx`; trang giám sát thì vào `MonitoringRouter.tsx` và `constants/page-loaders.ts`
4. Thêm chữ tiếng Việt và tiếng Anh vào `src/core/i18n/locales/`

---

## Kết Nối Backend

`core/services/api.ts` là fetch wrapper dùng chung:
```typescript
import { fetchApi } from '@core/services/api';

// GET
const packages = await fetchApi<Package[]>('/ops/packages');

// POST
const result = await fetchApi('/ops/packages/cache/actions/flush', { method: 'POST', body: '{}' });
```

Base URL được đọc từ `VITE_API_BASE_URL` (môi trường) hoặc fallback về `http://localhost:3006/api/v1`.
