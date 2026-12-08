import { uiVi } from './ui.vi';
import { monitoringVi } from './monitoring.vi';
import { adminVi } from './admin.vi';

export const vi = {
  ui: uiVi,
  mon: monitoringVi,
  admin: adminVi,
  header: {
    admin: 'Admin',
    monitoring: 'Monitoring',
    home: 'Trang chủ',
    auth: 'Xác thực & Bảo mật',
    organizations: 'Đơn vị & Tổ chức',
    roles: 'Vai trò & Phân quyền',
    users: 'Hồ sơ Nhân sự',
    codes: 'Danh mục Động',
    settings: 'Cấu hình Hệ thống',
    iam: 'Người dùng & Xác thực',
    files: 'Quản lý File & Media',
    notifications: 'Thông báo & Hộp thư',
    workflows: 'Quy trình & Phê duyệt',
    calendar: 'Lịch & Sự kiện',
    customFields: 'Trường tùy chỉnh & Metadata',
    webhooks: 'Webhooks gửi ra ngoài',
    payments: 'Thanh toán & Đối soát',
    providerRegistry: 'Nhà cung cấp',
    outbox: 'Outbox Events',
    idempotency: 'Idempotency',
    reconciliation: 'Đối soát & Sửa dữ liệu',
    internalRequests: 'Yêu cầu nội bộ',
    languageToggle: 'Ngôn ngữ',
    themeLight: 'Sáng',
    themeDark: 'Tối',
  },
  footer: {
    platformStatus: 'Hạ tầng Core đang chạy',
    architecture: 'Kiến trúc',
    documentation: 'Tài liệu',
    copyright: 'Bản quyền thuộc về Core Architecture Team. Sẵn sàng cho Microservices.',
  },
  home: {
    badge: 'Core Framework đã khởi tạo thành công',
    heroTitle: 'Phát triển web hiện đại',
    heroHighlight: 'với React + Vite',
    heroDescription: 'Cấu trúc frontend sẵn sàng cho production: kiến trúc rõ ràng, design system hiện đại và TypeScript đầy đủ.',
    counter: 'Trạng thái tương tác: {{count}}',
    resetCounter: 'Đặt lại',
    featuresTitle: 'Cấu trúc & tính năng dự án',
    layoutTitle: 'Cấu trúc thư mục Frontend (AGENTS.md)',
    features: {
      react: { title: 'React 19 & TypeScript', description: 'Dùng React mới nhất cùng kiểm tra kiểu nghiêm ngặt.' },
      vite: { title: 'Vite', description: 'HMR cực nhanh và build production tối ưu.' },
      modular: { title: 'Kiến trúc module', description: 'Tách rõ tầng core dùng chung và các module nghiệp vụ độc lập.' },
      backend: { title: 'Sẵn sàng kết nối Backend', description: 'Service API đã cấu hình để làm việc với backend NestJS Fastify.' },
    },
  },
};

export type TranslationKey = typeof vi;
