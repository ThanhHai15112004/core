import React from 'react';
import { RefreshCw } from 'lucide-react';
import { errorMessage, errorStatus } from '@core/data/error-message';
import { useLocale } from '@core/i18n/index';
import { StatusBanner } from '@core/ui/blocks';
import { Button } from '@core/ui/primitives';

interface LoadErrorBannerProps {
  errors: readonly unknown[];
  onRetry: () => void;
}

/** Báo tải dữ liệu lỗi kèm nút thử lại; toàn lỗi 403 thì báo không có quyền. */
export const LoadErrorBanner: React.FC<LoadErrorBannerProps> = ({ errors, onRetry }) => {
  const { t } = useLocale();
  if (errors.length === 0) return null;

  const retryable = errors.filter((error) => errorStatus(error) !== 403);
  const isForbidden = retryable.length === 0;
  return (
    <StatusBanner
      tone="crit"
      title={t(isForbidden ? 'ui.state.forbidden' : 'ui.state.error')}
      description={`${errorMessage(isForbidden ? errors[0] : retryable[0]) ?? ''} ${t('ui.state.partialError')}`}
      actions={
        !isForbidden && (
          <Button size="sm" variant="secondary" onClick={onRetry}>
            <RefreshCw />
            {t('ui.state.retry')}
          </Button>
        )
      }
    />
  );
};
