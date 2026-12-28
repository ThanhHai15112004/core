/** Chuỗi của bộ UI dùng chung (core/ui, core/data) — namespace `ui.*`. */
export const uiVi = {
  toast: {
    done: 'Đã thực hiện',
    failed: 'Thao tác thất bại',
    copied: 'Đã sao chép',
  },
  network: {
    timeout: 'Hết thời gian chờ phản hồi ({{seconds}}s).',
    aborted: 'Yêu cầu đã bị hủy.',
  },
  state: {
    empty: 'Chưa có dữ liệu',
    error: 'Không tải được dữ liệu',
    noSource: 'Chưa có nguồn dữ liệu',
    retry: 'Thử lại',
    partialError: 'Số 0 hoặc danh sách trống bên dưới có thể do tải lỗi, không phải do chưa có dữ liệu.',
    forbidden: 'Bạn không có quyền xem phần dữ liệu này',
    offline: 'Mất kết nối tới máy chủ — đang hiển thị dữ liệu gần nhất',
  },
  moduleOff: {
    title: 'Phần này đang tắt',
    modules: 'Module đang tắt: {{modules}}.',
    hint: 'Dữ liệu vẫn được giữ nguyên. Người quản trị bật lại ở Quản trị → Cấu hình → Module.',
    partial: 'Một phần dữ liệu trên trang này không hiện vì có module đang tắt: {{modules}}.',
  },
  siteOff: {
    allTitle: 'Giao diện đang tắt',
    allHint: 'Trang quản trị và trang giám sát đều không được mở ở bản triển khai này. API vẫn hoạt động bình thường.',
  },
  action: {
    refresh: 'Làm mới',
    copy: 'Sao chép',
    close: 'Đóng',
    cancel: 'Huỷ',
    showMore: 'Xem thêm',
    showLess: 'Ẩn bớt',
    loadMore: 'Tải thêm',
    fullscreen: 'Phóng to',
    settings: 'Cấu hình',
    search: 'Tìm kiếm',
    clear: 'Xoá lọc',
  },
  time: {
    range: 'Khoảng thời gian',
    last: '{{range}} gần nhất',
    ranges: {
      '5m': '5 phút',
      '15m': '15 phút',
      '1h': '1 giờ',
      '6h': '6 giờ',
      '24h': '24 giờ',
      '7d': '7 ngày',
    },
  },
  refresh: {
    label: 'Tự làm mới',
    off: 'Tắt',
    every: 'Mỗi {{value}}',
  },
  theme: {
    toggle: 'Đổi giao diện',
    dark: 'Tối',
    light: 'Sáng',
    accent: 'Đổi màu chủ đạo',
    accents: {
      neutral: 'Đơn sắc',
      blue: 'Xanh dương',
      teal: 'Xanh cổ vịt',
      violet: 'Tím dịu',
    },
  },
  locale: {
    toggle: 'Đổi ngôn ngữ',
  },
  table: {
    sortAsc: 'Sắp xếp tăng dần',
    sortDesc: 'Sắp xếp giảm dần',
    rows: '{{count}} dòng',
    noMatch: 'Không có dòng nào khớp bộ lọc',
  },
  confirm: {
    typeToConfirm: 'Gõ {{word}} để xác nhận',
    impact: 'Ảnh hưởng',
  },
  command: {
    pages: 'Trang',
    actions: 'Thao tác',
    open: 'Tìm nhanh',
    placeholder: 'Nhập tên trang, queue, task…',
    empty: 'Không tìm thấy',
    hint: 'Ctrl K',
  },
  sidebar: {
    collapse: 'Thu gọn thanh bên',
    expand: 'Mở rộng thanh bên',
    menu: 'Mở menu',
  },
  chart: {
    metric: 'Chỉ số',
    current: 'Hiện tại',
    average: 'Trung bình',
    peak: 'Đỉnh',
    noData: 'Không có dữ liệu trong khoảng này',
    threshold: 'Ngưỡng',
  },
  feed: {
    all: 'Tất cả',
    empty: 'Chưa có hoạt động nào',
  },
  compare: {
    metric: 'Chỉ số',
    current: 'Hôm nay',
    previous: 'Hôm qua',
    change: 'Thay đổi',
  },
  alerts: {
    none: 'Không có vấn đề nào',
    okChecks: '{{count}} kiểm tra đạt',
  },
  json: {
    empty: 'Không có dữ liệu',
  },
  mask: {
    hidden: 'Giá trị bí mật — luôn được che',
  },
  source: {
    unsupportedBy: '{{driver}} không cung cấp dữ liệu này',
    unsupported: 'Nguồn hiện tại không cung cấp dữ liệu này',
    disconnected: 'Chưa kết nối — chưa có dữ liệu',
    error: 'Không đọc được phần này',
  },
  config: {
    configured: 'Đã cấu hình',
    notConfigured: 'Chưa cấu hình',
    yes: 'Có',
    no: 'Không',
    copy: 'Sao chép (không gồm bí mật)',
  },
  status: {
    ok: 'Ổn định',
    warn: 'Cảnh báo',
    crit: 'Nghiêm trọng',
    info: 'Thông tin',
    unknown: 'Chưa rõ',
  },
};

export type UiTranslation = typeof uiVi;
