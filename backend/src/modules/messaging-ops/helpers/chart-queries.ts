/**
 * Định nghĩa PromQL cho biểu đồ; `filter` thêm điều kiện nhãn (vd. `channel="x"`) cho trang chi tiết.
 * `$w` là cửa sổ rate do `series` chọn theo độ phân giải.
 */
export function chartQueries(filter = '') {
  /** Ghép tên số đo với các điều kiện nhãn */
  const sel = (m: string, extra = '') => {
    const parts = [filter, extra].filter(Boolean).join(',');
    return parts ? `${m}{${parts}}` : m;
  };
  /** Tính toán tần suất trung bình của tác vụ theo mỗi giây */
  const perSec = (m: string, extra = '') => `sum(rate(${sel(m, extra)}[$w]))`;
  /** Tính toán tần suất trung bình của tác vụ theo mỗi phút */
  const perMin = (m: string, extra = '') => `sum(rate(${sel(m, extra)}[$w])) * 60`;
  /** Câu truy vấn phân vị (vd. P95) của thời gian xử lý, đổi ra mili giây */
  const quant = (p: number) =>
    `histogram_quantile(${p}, sum by (le) (rate(${sel('job_duration_seconds_bucket')}[$w]))) * 1000`;
  return {
    published: perSec('messages_published_total', 'result="success"'),
    consumed: perSec('messages_consumed_total', 'result="success"'),
    failed: perSec('messages_consumed_total', 'result="failed"'),
    failedPerMin: perMin('messages_consumed_total', 'result="failed"'),
    consumedPerMin: perMin('messages_consumed_total', 'result="success"'),
    retriedPerMin: perMin('job_attempt_failures_total', 'final="false"'),
    deadLetteredPerMin: perMin('job_attempt_failures_total', 'final="true"'),
    publishFailedPerMin: perMin('messages_published_total', 'result="failed"'),
    processingAvg: `sum(rate(${sel('job_duration_seconds_sum')}[$w])) / sum(rate(${sel('job_duration_seconds_count')}[$w])) * 1000`,
    processingP95: quant(0.95),
    processingP99: quant(0.99),
  };
}
