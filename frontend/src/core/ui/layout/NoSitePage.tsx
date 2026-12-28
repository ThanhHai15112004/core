import React from 'react';
import { useLocale } from '../../i18n/index';
import { ThemeProvider } from '../../theme/ThemeProvider';
import { SiteOffPage } from './SiteOffPage';

/** Trang hiện ra khi bản triển khai bỏ cả trang quản trị lẫn trang giám sát. */
export const NoSitePage: React.FC = () => {
  const { t } = useLocale();
  return (
    <ThemeProvider>
      <SiteOffPage title={t('ui.siteOff.allTitle')} description={t('ui.siteOff.allHint')} />
    </ThemeProvider>
  );
};
