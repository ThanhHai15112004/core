import React from 'react';
import { ArrowLeft } from 'lucide-react';
import { useActiveModules } from '@core/hooks/useActiveModules';
import { useDisabledModules } from '@core/hooks/useDisabledModules';
import { useLocale } from '@core/i18n/index';
import { Link, Navigate, useLocation } from '@core/router';
import { ModuleOffState, StatusBanner } from '@core/ui/blocks';
import { findActiveTabPath, getAdminTab, type AdminPageDef } from '../constants/navigation';
import { LoadErrorBanner } from './LoadErrorBanner';
import { useFailedQueries } from './useFailedQueries';

interface AdminModuleGuardProps {
  page: AdminPageDef;
  children: React.ReactNode;
}

/** Bọc mọi trang admin: trang hoặc tab thuộc module đang tắt thì báo rõ, thay vì hiện danh sách trống. */
export const AdminModuleGuard: React.FC<AdminModuleGuardProps> = ({ page, children }) => {
  const { t } = useLocale();
  const { pathname } = useLocation();
  const { isActive, isAnyActive } = useActiveModules();
  const disabledModules = useDisabledModules();
  const failed = useFailedQueries();

  // Bước 1: mọi module của trang đều tắt
  if (!isAnyActive(page.modules)) return <ModuleOffState modules={page.modules} />;

  // Bước 2: chỉ tab đang mở bị tắt; tab mặc định thì chuyển thẳng sang tab còn dùng được
  const tab = getAdminTab(pathname);
  if (tab && !isActive(tab.module)) {
    const otherTab = findActiveTabPath(page.id, isActive);
    if (otherTab && tab.isDefault) return <Navigate to={otherTab} replace />;
    return (
      <ModuleOffState
        modules={[tab.module]}
        action={
          otherTab && (
            <Link to={otherTab} className="inline-flex items-center gap-1.5 text-xs font-medium text-primary">
              <ArrowLeft className="size-3.5" />
              <span>{t(`admin.nav.page.${page.id}`)}</span>
            </Link>
          )
        }
      />
    );
  }

  // Bước 3: trang vẫn dùng được nhưng có phần tải lỗi hoặc lấy dữ liệu từ module đang tắt
  return (
    <>
      {disabledModules.length > 0 && (
        <StatusBanner tone="info" title={t('ui.moduleOff.partial', { modules: disabledModules.join(', ') })} />
      )}
      <LoadErrorBanner errors={failed.errors} onRetry={failed.retry} />
      {children}
    </>
  );
};
