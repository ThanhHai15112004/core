import { KIT_CATALOG, type KitCatalogItem } from '../kit.catalog';

export const byKitId = (id: string): KitCatalogItem => KIT_CATALOG.find((c) => c.id === id)!;

const makeSceneThumb = (skyTop: string, skyBot: string, hill: string, water: string, sun: string) =>
  `data:image/svg+xml;utf8,${encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 320 200"><defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="${skyTop}"/><stop offset="100%" stop-color="${skyBot}"/></linearGradient></defs><rect width="320" height="200" fill="url(#g)"/><circle cx="235" cy="58" r="24" fill="${sun}" opacity="0.9"/><path d="M0 132 Q80 94 172 126 T320 116 L320 200 L0 200 Z" fill="${hill}"/><path d="M0 148 Q110 136 220 152 T320 146 L320 200 L0 200 Z" fill="${water}" opacity="0.88"/></svg>`,
  )}`;

export const PHOTO_HARBOUR = makeSceneThumb('#334155', '#f59e0b', '#1e293b', '#0f172a', '#fde68a');
export const PHOTO_HUTS = makeSceneThumb('#e2e8f0', '#cbd5e1', '#15803d', '#0f766e', '#fef3c7');
export const PHOTO_COAST = makeSceneThumb('#7dd3fc', '#bae6fd', '#78350f', '#0369a1', '#ffffff');
export const PHOTO_TEAM = makeSceneThumb('#dbeafe', '#e0e7ff', '#3b82f6', '#1e40af', '#bfdbfe');
