import React from 'react';
import {
  AlertCircle,
  CheckCircle2,
  ClipboardCheck,
  Download,
  RefreshCw,
  Upload,
} from 'lucide-react';
import { InternalRequestCreateBar } from './components/InternalRequestCreateBar';
import { useInternalRequests } from './hooks/useInternalRequests';

const STATUS_BADGE: Record<string, { bg: string; color: string }> = {
  DRAFT: { bg: '#e2e8f0', color: '#334155' },
  PENDING_APPROVAL: { bg: '#fef3c7', color: '#92400e' },
  APPROVED: { bg: '#dcfce7', color: '#166534' },
  REJECTED: { bg: '#fee2e2', color: '#991b1b' },
  CANCELLED: { bg: '#f1f5f9', color: '#64748b' },
};

export const InternalRequestsPage: React.FC = () => {
  const {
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
  } = useInternalRequests();

  return (
    <main style={{ maxWidth: 1360, margin: '0 auto', padding: '20px 24px 48px' }}>
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'flex-start',
          gap: 16,
          flexWrap: 'wrap',
          marginBottom: 16,
          padding: 18,
          borderRadius: 14,
          background: 'var(--bg-surface)',
          border: '1px solid var(--border-subtle)',
        }}
      >
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <ClipboardCheck size={22} color="#2563eb" />
            <h1 style={{ margin: 0, fontSize: 20, fontWeight: 800 }}>
              Quản lý Yêu cầu Nội bộ (Module Nghiệp Vụ Mẫu — Core V1)
            </h1>
          </div>
          <p style={{ margin: '6px 0 0', fontSize: 13, color: 'var(--text-muted)' }}>
            Kiểm chứng toàn tuyến FE → API → RBAC/DataScope → Sequence → File → Notification →
            Import/Export &amp; Background Queue
          </p>
        </div>

        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <button
            type="button"
            disabled={submitting}
            onClick={() => void importSampleCsv(false)}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 6,
              padding: '8px 12px',
              borderRadius: 8,
              border: '1px solid var(--border-subtle)',
              background: 'var(--bg-surface)',
              cursor: 'pointer',
              fontSize: 12,
              fontWeight: 600,
            }}
          >
            <Upload size={14} /> Import mẫu (Sync)
          </button>
          <button
            type="button"
            disabled={submitting}
            onClick={() => void exportCsv(false)}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 6,
              padding: '8px 12px',
              borderRadius: 8,
              border: '1px solid var(--border-subtle)',
              background: 'var(--bg-surface)',
              cursor: 'pointer',
              fontSize: 12,
              fontWeight: 600,
            }}
          >
            <Download size={14} /> Export CSV
          </button>
          <button
            type="button"
            disabled={submitting}
            onClick={() => void exportCsv(true)}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 6,
              padding: '8px 12px',
              borderRadius: 8,
              border: '1px solid var(--border-subtle)',
              background: 'var(--bg-surface)',
              cursor: 'pointer',
              fontSize: 12,
              fontWeight: 600,
            }}
          >
            <Download size={14} /> Export (Queue)
          </button>
          <button
            type="button"
            disabled={loading}
            onClick={() => void refresh()}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 6,
              padding: '8px 12px',
              borderRadius: 8,
              border: '1px solid var(--border-subtle)',
              background: 'var(--bg-surface)',
              cursor: 'pointer',
              fontSize: 12,
              fontWeight: 600,
            }}
          >
            <RefreshCw size={14} /> Làm mới
          </button>
        </div>
      </div>

      {stats && (
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))',
            gap: 10,
            marginBottom: 16,
          }}
        >
          {[
            { label: 'Tổng yêu cầu', value: stats.total },
            { label: 'Nháp', value: stats.draftCount },
            { label: 'Chờ duyệt', value: stats.pendingApprovalCount },
            { label: 'Đã duyệt', value: stats.approvedCount },
            { label: 'Từ chối', value: stats.rejectedCount },
          ].map((s) => (
            <div
              key={s.label}
              style={{
                padding: 12,
                borderRadius: 10,
                background: 'var(--bg-surface)',
                border: '1px solid var(--border-subtle)',
              }}
            >
              <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>{s.label}</div>
              <div style={{ fontSize: 22, fontWeight: 800, marginTop: 4 }}>{s.value}</div>
            </div>
          ))}
        </div>
      )}

      {error && (
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 8,
            padding: 12,
            marginBottom: 12,
            borderRadius: 10,
            background: '#fef2f2',
            color: '#991b1b',
            fontSize: 13,
          }}
        >
          <AlertCircle size={16} />
          <span>{error}</span>
        </div>
      )}

      {feedback && (
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 8,
            padding: 12,
            marginBottom: 12,
            borderRadius: 10,
            background: '#f0fdf4',
            color: '#166534',
            fontSize: 13,
          }}
        >
          <CheckCircle2 size={16} />
          <span>{feedback}</span>
        </div>
      )}

      <InternalRequestCreateBar submitting={submitting} onCreate={createRequest} />

      <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', marginBottom: 12 }}>
        <input
          type="text"
          placeholder="Tìm theo mã hoặc tiêu đề..."
          value={search}
          onChange={(e) => {
            setPage(1);
            setSearch(e.target.value);
          }}
          style={{
            padding: '8px 10px',
            borderRadius: 8,
            border: '1px solid var(--border-subtle)',
            minWidth: 240,
          }}
        />
        <select
          value={statusFilter}
          onChange={(e) => {
            setPage(1);
            setStatusFilter(e.target.value);
          }}
          style={{ padding: '8px 10px', borderRadius: 8, border: '1px solid var(--border-subtle)' }}
        >
          <option value="">Tất cả trạng thái</option>
          <option value="DRAFT">Nháp</option>
          <option value="PENDING_APPROVAL">Chờ duyệt</option>
          <option value="APPROVED">Đã duyệt</option>
          <option value="REJECTED">Từ chối</option>
        </select>
        <select
          value={categoryFilter}
          onChange={(e) => {
            setPage(1);
            setCategoryFilter(e.target.value);
          }}
          style={{ padding: '8px 10px', borderRadius: 8, border: '1px solid var(--border-subtle)' }}
        >
          <option value="">Tất cả phân loại</option>
          <option value="IT_SUPPORT">IT_SUPPORT</option>
          <option value="PROCUREMENT">PROCUREMENT</option>
          <option value="HR_ADMIN">HR_ADMIN</option>
          <option value="ACCESS_REQUEST">ACCESS_REQUEST</option>
          <option value="FACILITY">FACILITY</option>
        </select>
      </div>

      <div
        style={{
          overflowX: 'auto',
          borderRadius: 12,
          background: 'var(--bg-surface)',
          border: '1px solid var(--border-subtle)',
        }}
      >
        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
          <thead>
            <tr style={{ textAlign: 'left', borderBottom: '1px solid var(--border-subtle)' }}>
              <th style={{ padding: 12 }}>Mã</th>
              <th style={{ padding: 12 }}>Tiêu đề</th>
              <th style={{ padding: 12 }}>Phân loại</th>
              <th style={{ padding: 12 }}>Ưu tiên</th>
              <th style={{ padding: 12 }}>Trạng thái</th>
              <th style={{ padding: 12 }}>Tệp</th>
              <th style={{ padding: 12, textAlign: 'right' }}>Thao tác</th>
            </tr>
          </thead>
          <tbody>
            {items.length === 0 ? (
              <tr>
                <td colSpan={7} style={{ padding: 24, textAlign: 'center', color: 'var(--text-muted)' }}>
                  {loading ? 'Đang tải dữ liệu...' : 'Chưa có yêu cầu nội bộ nào.'}
                </td>
              </tr>
            ) : (
              items.map((item) => {
                const st = STATUS_BADGE[item.statusCode] ?? STATUS_BADGE.DRAFT;
                return (
                  <tr key={item.id} style={{ borderBottom: '1px solid var(--border-subtle)' }}>
                    <td style={{ padding: 12, fontFamily: 'monospace', fontWeight: 700 }}>
                      {item.code}
                    </td>
                    <td style={{ padding: 12 }}>
                      <div style={{ fontWeight: 600 }}>{item.title}</div>
                      {item.decisionNote && (
                        <div style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>
                          Ghi chú: {item.decisionNote}
                        </div>
                      )}
                    </td>
                    <td style={{ padding: 12 }}>{item.categoryCode}</td>
                    <td style={{ padding: 12 }}>{item.priorityCode}</td>
                    <td style={{ padding: 12 }}>
                      <span
                        style={{
                          padding: '3px 8px',
                          borderRadius: 99,
                          fontSize: 11,
                          fontWeight: 700,
                          background: st.bg,
                          color: st.color,
                        }}
                      >
                        {item.statusCode}
                      </span>
                    </td>
                    <td style={{ padding: 12 }}>{item.attachmentFileIds.length}</td>
                    <td style={{ padding: 12, textAlign: 'right' }}>
                      <div style={{ display: 'inline-flex', gap: 6 }}>
                        {(item.statusCode === 'DRAFT' || item.statusCode === 'REJECTED') && (
                          <button
                            type="button"
                            disabled={submitting}
                            onClick={() => void submitRequest(item.id)}
                            style={{ padding: '4px 8px', fontSize: 11.5, cursor: 'pointer' }}
                          >
                            Gửi duyệt
                          </button>
                        )}
                        {item.statusCode === 'PENDING_APPROVAL' && (
                          <>
                            <button
                              type="button"
                              disabled={submitting}
                              onClick={() => void approveRequest(item.id)}
                              style={{ padding: '4px 8px', fontSize: 11.5, cursor: 'pointer' }}
                            >
                              Duyệt
                            </button>
                            <button
                              type="button"
                              disabled={submitting}
                              onClick={() =>
                                void rejectRequest(item.id, 'Cần bổ sung thông tin phê duyệt')
                              }
                              style={{ padding: '4px 8px', fontSize: 11.5, cursor: 'pointer' }}
                            >
                              Từ chối
                            </button>
                          </>
                        )}
                        {item.statusCode !== 'APPROVED' && (
                          <button
                            type="button"
                            disabled={submitting}
                            onClick={() => void deleteRequest(item.id)}
                            style={{ padding: '4px 8px', fontSize: 11.5, cursor: 'pointer' }}
                          >
                            Xóa
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          marginTop: 12,
          fontSize: 12.5,
          color: 'var(--text-muted)',
        }}
      >
        <span>Tổng: {total} bản ghi</span>
        <div style={{ display: 'flex', gap: 8 }}>
          <button
            type="button"
            disabled={page <= 1 || loading}
            onClick={() => setPage((p) => Math.max(1, p - 1))}
          >
            Trang trước
          </button>
          <span>Trang {page}</span>
          <button
            type="button"
            disabled={items.length < 15 || loading}
            onClick={() => setPage((p) => p + 1)}
          >
            Trang sau
          </button>
        </div>
      </div>
    </main>
  );
};
