import { Toaster as SonnerToaster, type ToasterProps } from 'sonner';
import { useTheme } from '../../../theme/theme-context';

/**
 * Toaster thống nhất cho toàn hệ thống (`@core/ui`).
 * Tự đồng bộ Light/Dark với ThemeProvider hiện tại — không import trực tiếp từ `sonner` ở module nghiệp vụ.
 */
export function Toaster({
  position = 'bottom-right',
  richColors = true,
  closeButton = true,
  theme: themeProp,
  ...props
}: ToasterProps) {
  const { theme } = useTheme();
  return (
    <SonnerToaster
      theme={themeProp ?? theme}
      position={position}
      richColors={richColors}
      closeButton={closeButton}
      toastOptions={{
        classNames: {
          toast: 'rounded-xl border border-border-strong bg-panel text-fg shadow-lg',
          title: 'text-sm font-medium text-fg',
          description: 'text-xs text-muted',
          actionButton: 'bg-primary text-primary-fg rounded-md',
          cancelButton: 'bg-panel-2 text-fg rounded-md',
        },
        ...props.toastOptions,
      }}
      {...props}
    />
  );
}
