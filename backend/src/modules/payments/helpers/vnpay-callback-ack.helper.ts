/** Mã RspCode của VNPay ứng với từng lý do hệ thống từ chối thông báo */
const VNPAY_REJECTION_CODES: Record<string, { RspCode: string; Message: string }> = {
  'payments.invalidCallbackSignature': { RspCode: '97', Message: 'Invalid Signature' },
  'payments.transactionNotFound': { RspCode: '01', Message: 'Order Not Found' },
  'payments.invalidStatusTransition': { RspCode: '02', Message: 'Order already confirmed' },
  'payments.callbackAmountMismatch': { RspCode: '04', Message: 'Invalid amount' },
};

/** Câu trả lời đúng kiểu VNPay cho thông báo bị từ chối; lỗi khác trả 99 để VNPay gửi lại */
export function buildVnPayRejectionAck(error: unknown): { RspCode: string; Message: string } {
  const reason = error instanceof Error ? error.message : '';
  return VNPAY_REJECTION_CODES[reason] ?? { RspCode: '99', Message: 'Unknown error' };
}
