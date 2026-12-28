import React from 'react';
import { Direction as DirectionPrimitive } from 'radix-ui';

export function DirectionProvider({
  dir = 'ltr',
  children,
}: {
  dir?: 'ltr' | 'rtl';
  children: React.ReactNode;
}) {
  return <DirectionPrimitive.DirectionProvider dir={dir}>{children}</DirectionPrimitive.DirectionProvider>;
}
