import { Check, Copy } from 'lucide-react';
import { useState } from 'react';
import { cn } from '../../lib/cn';
import { Badge, Button, Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle, Hint } from '../primitives';
import type { KitCatalogItem } from './kit.catalog';

export interface KitCardProps {
  item: KitCatalogItem;
  children: React.ReactNode;
  className?: string;
}

export function KitCard({ item, children, className }: KitCardProps) {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(`import { ${item.importHint} } from '@core/ui';`);
      setCopied(true);
      setTimeout(() => setCopied(false), 1200);
    } catch {
      /* ignore clipboard error in non-secure context */
    }
  };

  return (
    <Card
      id={`kit-${item.id}`}
      data-kit-id={item.id}
      size="sm"
      className={cn(
        'scroll-mt-24 transition-[border-color,box-shadow] duration-[var(--duration-fast)] hover:border-border-strong',
        item.wide && 'xl:col-span-2',
        className,
      )}
    >
      <CardHeader className="border-b border-border">
        <div className="flex min-w-0 items-center gap-2">
          <span className="inline-flex h-5 shrink-0 items-center rounded-md bg-accent-soft px-1.5 font-mono text-2xs font-semibold tabular-nums text-accent-soft-fg">
            #{item.num}
          </span>
          <CardTitle className="truncate">{item.name}</CardTitle>
        </div>
        <CardDescription className="truncate font-mono text-2xs">{item.importHint}</CardDescription>
        <CardAction className="flex items-center gap-1">
          <Badge variant="outline" size="xs">
            {item.category}
          </Badge>
          <Hint content="Copy import">
            <Button variant="ghost" size="icon-xs" onClick={() => void handleCopy()} aria-label={`Copy ${item.name}`}>
              {copied ? <Check className="text-ok-fg" /> : <Copy />}
            </Button>
          </Hint>
        </CardAction>
      </CardHeader>
      <CardContent className="space-y-3">{children}</CardContent>
    </Card>
  );
}
