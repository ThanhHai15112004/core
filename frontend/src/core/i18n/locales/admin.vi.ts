import { adminAccessVi } from './admin-access.vi';
import { adminCalendarTemplatesVi } from './admin-calendar-templates.vi';
import { adminCodesVi } from './admin-codes.vi';
import { adminDataHubVi } from './admin-data-hub.vi';
import { adminFeatureFlagsVi } from './admin-feature-flags.vi';
import { adminFilesVi } from './admin-files.vi';
import { adminGovernanceVi } from './admin-governance.vi';
import { adminLocalizationSequencesVi } from './admin-localization-sequences.vi';
import { adminNavigationFieldsVi } from './admin-navigation-fields.vi';
import { adminNotificationsVi } from './admin-notifications.vi';
import { adminOrganizationsVi } from './admin-organizations.vi';
import { adminProvidersPaymentsVi } from './admin-providers-payments.vi';
import { adminReliabilityVi } from './admin-reliability.vi';
import { adminRolesVi } from './admin-roles.vi';
import { adminSettingsVi } from './admin-settings.vi';
import { adminUsersVi } from './admin-users.vi';
import { adminWebhooksVi } from './admin-webhooks.vi';
import { adminWorkflowsVi } from './admin-workflows.vi';

/** Chuỗi giao diện phân hệ Core Admin (`/admin/*`) — namespace `admin.*`. */
export const adminVi = {
  users: adminUsersVi,
  roles: adminRolesVi,
  organizations: adminOrganizationsVi,
  access: adminAccessVi,
  codes: adminCodesVi,
  settings: adminSettingsVi,
  featureFlags: adminFeatureFlagsVi,
  localizationSequences: adminLocalizationSequencesVi,
  navigationFields: adminNavigationFieldsVi,
  workflows: adminWorkflowsVi,
  calendarTemplates: adminCalendarTemplatesVi,
  files: adminFilesVi,
  dataHub: adminDataHubVi,
  notifications: adminNotificationsVi,
  providersPayments: adminProvidersPaymentsVi,
  webhooks: adminWebhooksVi,
  reliability: adminReliabilityVi,
  governance: adminGovernanceVi,
  brand: {
    title: 'Core Admin',
    subtitle: 'Quản trị doanh nghiệp',
  },
  nav: {
    group: {
      overview: 'Tổng quan',
      identity: 'Định danh & Tổ chức',
      platform: 'Cấu hình nền tảng',
      workspace: 'Quy trình & Tác vụ',
      data: 'Dữ liệu & Thông báo',
      integrations: 'Tích hợp & Độ tin cậy',
      governance: 'Kiểm toán & Tuân thủ',
    },
    page: {
      overview: 'Tổng quan',
      users: 'Người dùng',
      roles: 'Vai trò & Quyền',
      organizations: 'Đơn vị',
      access: 'Xác thực & SSO',
      codes: 'Danh mục mã',
      settings: 'Cấu hình',
      'feature-flags': 'Cờ tính năng',
      'localization-sequences': 'Ngôn ngữ & Mã số',
      'navigation-fields': 'Menu & Trường động',
      workflows: 'Quy trình & Duyệt',
      'calendar-templates': 'Lịch & Mẫu biểu',
      files: 'Tệp & Media',
      'data-hub': 'Nhập / Xuất & Báo cáo',
      notifications: 'Thông báo',
      'providers-payments': 'Nhà cung cấp & Thanh toán',
      webhooks: 'Webhooks',
      reliability: 'Độ tin cậy dữ liệu',
      governance: 'Kiểm toán & Tuân thủ',
    },
  },
  shell: {
    searchPlaceholder: 'Tìm trang, chức năng…',
    monitoring: 'Giám sát Ops',
    notifications: 'Thông báo',
    noNotifications: 'Không có thông báo mới',
    markAllRead: 'Đọc tất cả',
    profile: 'Tài khoản',
    logout: 'Đăng xuất',
    loggedOut: 'Đã đăng xuất',
    checkingSession: 'Đang kiểm tra phiên…',
    refresh: 'Làm mới',
  },
  auth: {
    title: 'Core Admin',
    subtitle: 'Đăng nhập hệ thống quản trị',
    identifier: 'Email hoặc tên đăng nhập',
    identifierPlaceholder: 'admin@company.com',
    password: 'Mật khẩu',
    passwordPlaceholder: 'Nhập mật khẩu',
    signIn: 'Đăng nhập',
    signingIn: 'Đang xác thực…',
    mfaTitle: 'Xác thực 2 bước (MFA)',
    mfaCode: 'Mã xác thực',
    mfaPlaceholder: 'Nhập mã 6 số',
    verifyMfa: 'Xác nhận',
    backToLogin: 'Quay lại',
    invalidCredentials: 'Thông tin đăng nhập không đúng',
    openMonitoring: 'Mở Giám sát Ops',
  },
  overview: {
    morning: 'Chào buổi sáng',
    afternoon: 'Chào buổi chiều',
    evening: 'Chào buổi tối',
    d7: '7D',
    d30: '30D',
    users: 'Người dùng',
    activeRate: '{{count}} hoạt động',
    orgsAndRoles: 'Đơn vị & Vai trò',
    rolesUnit: '{{count}} vai trò',
    workflows: 'Chờ phê duyệt',
    pendingCount: '{{count}} đang xử lý',
    storage: 'Lưu trữ',
    filesCount: '{{count}} tệp',
    activityTitle: 'Truy cập & Kiểm toán',
    loginsOk: 'Đăng nhập thành công',
    loginsFail: 'Thất bại',
    auditEvents: 'Sự kiện audit',
    successRate: 'Tỷ lệ hợp lệ',
    activeSessions: 'Hoạt động gần đây',
    viewUsers: 'Quản lý người dùng',
    growthTitle: 'Phân bổ bảo mật & Hệ thống',
    distributionTitle: 'Chỉ số vận hành',
    mfaCoverage: 'Bật MFA',
    orgActiveRate: 'Đơn vị',
    storageRatio: 'Xác thực',
    approvalsTitle: 'Quy trình & Phê duyệt',
    recentUsersTitle: 'Tài khoản mới',
    recentAuditTitle: 'Nhật ký gần đây',
    hubsTitle: 'Truy cập nhanh',
    noApprovals: 'Chưa có yêu cầu chờ duyệt',
    noUsers: 'Chưa có dữ liệu người dùng',
    noAudit: 'Chưa có nhật ký mới',
    viewAll: 'Xem',
    mfaOn: 'Đã bật MFA',
    mfaOff: 'Chưa bật MFA',
    statusActive: 'Hoạt động',
    statusPending: 'Chờ duyệt',
    statusLocked: 'Đã khóa',
    hubUsersDesc: 'Tài khoản, MFA, Phiên',
    hubSettingsDesc: 'Cấu hình, Danh mục',
    hubWorkflowsDesc: 'Quy trình, Kanban',
    hubFilesDesc: 'Thư mục, Media',
    hubWebhooksDesc: 'Outbound & Inbound',
    hubAuditDesc: 'Nhật ký, Tuân thủ',
  },
  forbidden: {
    badge: '403 · Không đủ quyền',
    title: 'Bạn không có quyền truy cập phân hệ {{page}}',
    description:
      'Tài khoản hiện tại thiếu quyền RBAC cần thiết để mở phân hệ quản trị này. Liên hệ quản trị viên cấp quyền hoặc quay về trang Tổng quan.',
    requiredPermissions: 'Cần tối thiểu một trong các quyền sau',
    backOverview: 'Về Tổng quan',
  },
};

export type AdminTranslation = typeof adminVi;
