import React from 'react';
import { cn } from '../../lib/cn';

export function TypographyH1({ className, ...props }: React.ComponentProps<'h1'>) {
  return (
    <h1
      data-slot="typography-h1"
      className={cn('scroll-m-20 text-xl font-bold tracking-tight text-fg', className)}
      {...props}
    />
  );
}

export function TypographyH2({ className, ...props }: React.ComponentProps<'h2'>) {
  return (
    <h2
      data-slot="typography-h2"
      className={cn('scroll-m-20 text-lg font-semibold tracking-tight text-fg', className)}
      {...props}
    />
  );
}

export function TypographyH3({ className, ...props }: React.ComponentProps<'h3'>) {
  return (
    <h3
      data-slot="typography-h3"
      className={cn('scroll-m-20 text-md font-semibold tracking-tight text-fg', className)}
      {...props}
    />
  );
}

export function TypographyH4({ className, ...props }: React.ComponentProps<'h4'>) {
  return (
    <h4
      data-slot="typography-h4"
      className={cn('scroll-m-20 text-sm font-semibold tracking-tight text-fg', className)}
      {...props}
    />
  );
}

export function TypographyP({ className, ...props }: React.ComponentProps<'p'>) {
  return <p data-slot="typography-p" className={cn('text-sm leading-relaxed text-fg-2 [&:not(:first-child)]:mt-3', className)} {...props} />;
}

export function TypographyLead({ className, ...props }: React.ComponentProps<'p'>) {
  return <p data-slot="typography-lead" className={cn('text-base leading-relaxed text-muted', className)} {...props} />;
}

export function TypographyLarge({ className, ...props }: React.ComponentProps<'div'>) {
  return <div data-slot="typography-large" className={cn('text-md font-semibold text-fg', className)} {...props} />;
}

export function TypographySmall({ className, ...props }: React.ComponentProps<'small'>) {
  return <small data-slot="typography-small" className={cn('text-xs font-medium leading-none text-fg', className)} {...props} />;
}

export function TypographyMuted({ className, ...props }: React.ComponentProps<'p'>) {
  return <p data-slot="typography-muted" className={cn('text-xs text-muted', className)} {...props} />;
}

export function TypographyBlockquote({ className, ...props }: React.ComponentProps<'blockquote'>) {
  return (
    <blockquote
      data-slot="typography-blockquote"
      className={cn('mt-3 border-l-2 border-primary/60 pl-4 text-sm italic text-fg-2', className)}
      {...props}
    />
  );
}

export function TypographyList({ className, ...props }: React.ComponentProps<'ul'>) {
  return (
    <ul
      data-slot="typography-list"
      className={cn('my-3 ml-5 list-disc space-y-1.5 text-sm text-fg-2', className)}
      {...props}
    />
  );
}

export function TypographyInlineCode({ className, ...props }: React.ComponentProps<'code'>) {
  return (
    <code
      data-slot="typography-inline-code"
      className={cn('relative rounded-sm border border-border bg-code-bg px-1.5 py-0.5 font-mono text-xs text-code', className)}
      {...props}
    />
  );
}

export function TypographyNumeric({ className, ...props }: React.ComponentProps<'span'>) {
  return <span data-slot="typography-numeric" className={cn('font-mono tabular-nums text-fg', className)} {...props} />;
}
