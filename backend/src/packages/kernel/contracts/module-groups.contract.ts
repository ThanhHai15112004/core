/**
 * Nhóm module tắt/bật được bằng một công tắc. Module nền tảng (đăng nhập, người dùng, phân quyền…)
 * không nằm trong nhóm nào vì không được tắt.
 */
export const MODULE_GROUPS = {
  /** Trang giám sát và vận hành hệ thống. */
  monitoring: [
    'system-ops',
    'runtimes',
    'performance',
    'traffic',
    'metrics-ops',
    'logs-ops',
    'incidents-ops',
    'database-ops',
    'cache-ops',
    'storage-ops',
    'messaging-ops',
    'worker-ops',
    'jobs-ops',
    'scheduler-ops',
    'http-client-ops',
    'backup-ops',
    'dr-ops',
  ],
  /** Phê duyệt, quy trình, lịch và bình luận. */
  workflow: ['approvals', 'workflows', 'calendar', 'comments'],
  /** Nhập, xuất, báo cáo và tìm kiếm. */
  'data-exchange': ['imports', 'exports', 'reports', 'search'],
  /** Thanh toán, webhook và nhà cung cấp bên ngoài. */
  integrations: ['payments', 'webhooks', 'inbound-webhooks', 'provider-registry', 'reconciliation'],
  /** Tuân thủ, bảo vệ dữ liệu và quản lý định danh doanh nghiệp. */
  compliance: [
    'compliance',
    'data-governance',
    'privileged-access',
    'identity-provisioning',
    'federated-identity',
  ],
} as const satisfies Readonly<Record<string, readonly string[]>>;

export type ModuleGroupKey = keyof typeof MODULE_GROUPS;

export const MODULE_GROUP_KEYS = Object.keys(MODULE_GROUPS) as [
  ModuleGroupKey,
  ...ModuleGroupKey[],
];
