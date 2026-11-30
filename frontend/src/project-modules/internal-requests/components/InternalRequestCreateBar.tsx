import React, { useState } from 'react';
import type {
  CreateInternalRequestPayload,
  InternalRequestCategory,
  InternalRequestPriority,
} from '../types/internal-requests.types';

interface Props {
  submitting: boolean;
  onCreate: (payload: CreateInternalRequestPayload) => Promise<void>;
}

export const InternalRequestCreateBar: React.FC<Props> = ({ submitting, onCreate }) => {
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [categoryCode, setCategoryCode] = useState<InternalRequestCategory>('IT_SUPPORT');
  const [priorityCode, setPriorityCode] = useState<InternalRequestPriority>('NORMAL');
  const [estimatedAmount, setEstimatedAmount] = useState('');
  const [attachmentIdsRaw, setAttachmentIdsRaw] = useState('');
  const [submitImmediately, setSubmitImmediately] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (title.trim().length < 3) return;
    const attachmentFileIds = attachmentIdsRaw
      .split(',')
      .map((s) => Number(s.trim()))
      .filter((n) => Number.isInteger(n) && n > 0);

    await onCreate({
      title: title.trim(),
      description: description.trim() || null,
      categoryCode,
      priorityCode,
      estimatedAmount: estimatedAmount.trim() ? Number(estimatedAmount) : null,
      ...(attachmentFileIds.length > 0 ? { attachmentFileIds } : {}),
      submitImmediately,
    });
    setTitle('');
    setDescription('');
    setEstimatedAmount('');
    setAttachmentIdsRaw('');
  };

  return (
    <form
      onSubmit={(e) => void handleSubmit(e)}
      style={{
        display: 'grid',
        gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))',
        gap: 10,
        padding: 16,
        marginBottom: 16,
        borderRadius: 12,
        background: 'var(--bg-surface)',
        border: '1px solid var(--border-subtle)',
      }}
    >
      <input
        type="text"
        required
        minLength={3}
        placeholder="Tiêu đề yêu cầu nội bộ *"
        value={title}
        onChange={(e) => setTitle(e.target.value)}
        style={{ padding: '8px 10px', borderRadius: 8, border: '1px solid var(--border-subtle)' }}
      />
      <select
        value={categoryCode}
        onChange={(e) => setCategoryCode(e.target.value as InternalRequestCategory)}
        style={{ padding: '8px 10px', borderRadius: 8, border: '1px solid var(--border-subtle)' }}
      >
        <option value="IT_SUPPORT">Hỗ trợ CNTT</option>
        <option value="PROCUREMENT">Mua sắm thiết bị</option>
        <option value="HR_ADMIN">Hành chính - Nhân sự</option>
        <option value="ACCESS_REQUEST">Cấp quyền hệ thống</option>
        <option value="FACILITY">Cơ sở vật chất</option>
      </select>
      <select
        value={priorityCode}
        onChange={(e) => setPriorityCode(e.target.value as InternalRequestPriority)}
        style={{ padding: '8px 10px', borderRadius: 8, border: '1px solid var(--border-subtle)' }}
      >
        <option value="LOW">Thấp</option>
        <option value="NORMAL">Bình thường</option>
        <option value="HIGH">Cao</option>
        <option value="URGENT">Khẩn cấp</option>
      </select>
      <input
        type="number"
        min={0}
        placeholder="Chi phí dự kiến (VND)"
        value={estimatedAmount}
        onChange={(e) => setEstimatedAmount(e.target.value)}
        style={{ padding: '8px 10px', borderRadius: 8, border: '1px solid var(--border-subtle)' }}
      />
      <input
        type="text"
        placeholder="File ID đính kèm (vd: 1,2)"
        value={attachmentIdsRaw}
        onChange={(e) => setAttachmentIdsRaw(e.target.value)}
        style={{ padding: '8px 10px', borderRadius: 8, border: '1px solid var(--border-subtle)' }}
      />
      <input
        type="text"
        placeholder="Mô tả ngắn"
        value={description}
        onChange={(e) => setDescription(e.target.value)}
        style={{ padding: '8px 10px', borderRadius: 8, border: '1px solid var(--border-subtle)' }}
      />
      <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12 }}>
        <input
          type="checkbox"
          checked={submitImmediately}
          onChange={(e) => setSubmitImmediately(e.target.checked)}
        />
        Gửi duyệt ngay
      </label>
      <button
        type="submit"
        disabled={submitting || title.trim().length < 3}
        style={{
          padding: '8px 14px',
          borderRadius: 8,
          border: 'none',
          background: '#2563eb',
          color: '#fff',
          fontWeight: 700,
          fontSize: 12.5,
          cursor: submitting ? 'wait' : 'pointer',
        }}
      >
        + Tạo yêu cầu
      </button>
    </form>
  );
};
