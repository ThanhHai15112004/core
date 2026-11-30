import { useCallback, useEffect, useState } from 'react';
import { internalRequestsApi } from '../services/internal-requests.api';
import type {
  CreateInternalRequestPayload,
  InternalRequestItem,
  InternalRequestStats,
} from '../types/internal-requests.types';

export function useInternalRequests() {
  const [items, setItems] = useState<InternalRequestItem[]>([]);
  const [stats, setStats] = useState<InternalRequestStats | null>(null);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('');
  const [loading, setLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams();
      params.set('page', String(page));
      params.set('limit', '15');
      if (search.trim()) params.set('search', search.trim());
      if (statusFilter) params.set('statusCode', statusFilter);
      if (categoryFilter) params.set('categoryCode', categoryFilter);

      const [listRes, statsRes] = await Promise.all([
        internalRequestsApi.list(params.toString()),
        internalRequestsApi.getStats(),
      ]);
      setItems(Array.isArray(listRes.data) ? listRes.data : []);
      const meta = listRes.meta as { total?: number } | undefined;
      setTotal(typeof meta?.total === 'number' ? meta.total : 0);
      setStats(statsRes);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Không tải được danh sách yêu cầu nội bộ (kiểm tra đăng nhập & quyền RBAC)',
      );
    } finally {
      setLoading(false);
    }
  }, [page, search, statusFilter, categoryFilter]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const runAction = useCallback(
    async (fn: () => Promise<string>) => {
      setSubmitting(true);
      setError(null);
      setFeedback(null);
      try {
        const msg = await fn();
        setFeedback(msg);
        await refresh();
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Thao tác thất bại');
      } finally {
        setSubmitting(false);
      }
    },
    [refresh],
  );

  const createRequest = useCallback(
    (payload: CreateInternalRequestPayload) =>
      runAction(async () => {
        const created = await internalRequestsApi.create(payload);
        return `Đã tạo yêu cầu ${created.code} (${created.statusCode}).`;
      }),
    [runAction],
  );

  const submitRequest = useCallback(
    (id: number) =>
      runAction(async () => {
        const res = await internalRequestsApi.submit(id);
        return `Đã gửi duyệt yêu cầu ${res.code}.`;
      }),
    [runAction],
  );

  const approveRequest = useCallback(
    (id: number) =>
      runAction(async () => {
        const res = await internalRequestsApi.approve(id, 'Đã phê duyệt qua cổng mẫu Core V1');
        return `Đã phê duyệt yêu cầu ${res.code}.`;
      }),
    [runAction],
  );

  const rejectRequest = useCallback(
    (id: number, reason: string) =>
      runAction(async () => {
        const res = await internalRequestsApi.reject(id, reason);
        return `Đã từ chối yêu cầu ${res.code}.`;
      }),
    [runAction],
  );

  const deleteRequest = useCallback(
    (id: number) =>
      runAction(async () => {
        await internalRequestsApi.remove(id);
        return `Đã xóa yêu cầu #${id}.`;
      }),
    [runAction],
  );

  const exportCsv = useCallback(
    (asyncMode = false) =>
      runAction(async () => {
        const res = await internalRequestsApi.exportItems('csv', asyncMode);
        if (res.queued) {
          return `Đã đẩy tác vụ Export vào Queue system.heavy (jobId=${res.jobId ?? '-'}).`;
        }
        if (res.csvContent) {
          const blob = new Blob([res.csvContent], { type: res.contentType });
          const url = URL.createObjectURL(blob);
          const a = document.createElement('a');
          a.href = url;
          a.download = res.fileName;
          a.click();
          URL.revokeObjectURL(url);
        }
        return `Đã xuất ${res.totalExported} yêu cầu ra tệp ${res.fileName}.`;
      }),
    [runAction],
  );

  const importSampleCsv = useCallback(
    (asyncMode = false) =>
      runAction(async () => {
        const tpl = await internalRequestsApi.downloadImportTemplate('csv');
        if (!tpl.csvContent) return 'Không tạo được dữ liệu mẫu CSV.';
        const res = await internalRequestsApi.bulkImportCsv(tpl.csvContent, asyncMode);
        if (res.queued) {
          return `Đã đẩy tác vụ Import vào Queue system.heavy (jobId=${res.jobId ?? '-'}).`;
        }
        return `Import hoàn tất: tạo mới=${res.importedCount}, bỏ qua=${res.skippedCount}, lỗi=${res.failedCount}.`;
      }),
    [runAction],
  );

  return {
    items,
    stats,
    total,
    page,
    setPage,
    search,
    setSearch,
    statusFilter,
    setStatusFilter,
    categoryFilter,
    setCategoryFilter,
    loading,
    submitting,
    error,
    feedback,
    refresh,
    createRequest,
    submitRequest,
    approveRequest,
    rejectRequest,
    deleteRequest,
    exportCsv,
    importSampleCsv,
  };
}
