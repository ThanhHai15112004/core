import { uiVi } from './ui.vi';
import { monitoringVi } from './monitoring.vi';
import { adminVi } from './admin.vi';

export const vi = {
  ui: uiVi,
  mon: monitoringVi,
  admin: adminVi,
};

export type TranslationKey = typeof vi;
