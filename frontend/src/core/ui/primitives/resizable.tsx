import { Group, Panel, Separator, type GroupProps, type PanelProps, type SeparatorProps } from 'react-resizable-panels';
import { GripVertical } from 'lucide-react';
import { cn } from '../../lib/cn';
import { useLocale } from '../../i18n/index';

export function ResizablePanelGroup({ className, orientation = 'horizontal', ...props }: GroupProps) {
  return (
    <Group
      data-slot="resizable-panel-group"
      orientation={orientation}
      className={cn(
        'flex size-full',
        orientation === 'vertical' ? 'flex-col' : 'flex-row',
        className,
      )}
      {...props}
    />
  );
}

export function ResizablePanel({ className, ...props }: PanelProps) {
  return <Panel data-slot="resizable-panel" className={cn('min-w-0 min-h-0', className)} {...props} />;
}

export interface ResizableHandleProps extends SeparatorProps {
  withHandle?: boolean;
}

export function ResizableHandle({ withHandle = false, className, ...props }: ResizableHandleProps) {
  const { t } = useLocale();
  return (
    <Separator
      data-slot="resizable-handle"
      aria-label={props['aria-label'] ?? t('ui.resizable.handle')}
      className={cn(
        'group/handle relative flex items-center justify-center bg-border transition-colors hover:bg-primary/60 focus-visible:outline-none data-[separator=active]:bg-primary',
        'aria-[orientation=vertical]:w-px aria-[orientation=horizontal]:h-px',
        className,
      )}
      {...props}
    >
      {withHandle && (
        <div className="z-10 flex h-6 w-3.5 items-center justify-center rounded-sm border border-border-strong bg-panel-2 text-muted shadow-sm transition-colors group-hover/handle:border-primary/60 group-hover/handle:text-fg">
          <GripVertical className="size-3" />
        </div>
      )}
    </Separator>
  );
}
