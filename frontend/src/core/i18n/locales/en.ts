import type { TranslationKey } from './vi';
import { uiEn } from './ui.en';
import { monitoringEn } from './monitoring.en';
import { adminEn } from './admin.en';

export const en: TranslationKey = {
  ui: uiEn,
  mon: monitoringEn,
  admin: adminEn,
  header: {
    admin: 'Admin',
    monitoring: 'Monitoring',
    home: 'Home',
    auth: 'Auth & Security',
    organizations: 'Organizations',
    roles: 'Roles & Permissions',
    users: 'Users Directory',
    codes: 'Dynamic Codes',
    settings: 'System Settings',
    iam: 'Users & Auth',
    files: 'Files & Media',
    notifications: 'Notifications & Inbox',
    workflows: 'Workflows & Approvals',
    calendar: 'Calendar & Events',
    customFields: 'Custom Fields & Metadata',
    webhooks: 'Outbound Webhooks',
    payments: 'Payments & Reconciliation',
    providerRegistry: 'Providers',
    outbox: 'Outbox Events',
    idempotency: 'Idempotency',
    reconciliation: 'Reconciliation & Repair',
    internalRequests: 'Internal Requests',
    languageToggle: 'Language',
    themeLight: 'Light',
    themeDark: 'Dark',
  },
  footer: {
    platformStatus: 'Core Platform Active',
    architecture: 'Architecture',
    documentation: 'Documentation',
    copyright: 'Core Architecture Platform. Designed for Microservices.',
  },
  home: {
    badge: 'Core Framework initialized successfully',
    heroTitle: 'Modern Web Development',
    heroHighlight: 'Powered by React + Vite',
    heroDescription: 'Your frontend structure is ready for production: clean architecture, a modern design system and full TypeScript.',
    counter: 'Interactive state: {{count}}',
    resetCounter: 'Reset',
    featuresTitle: 'Project Structure & Features',
    layoutTitle: 'Frontend Directory Layout (AGENTS.md)',
    features: {
      react: { title: 'React 19 & TypeScript', description: 'Latest React release with strict type checking.' },
      vite: { title: 'Vite', description: 'Lightning fast HMR and optimized production builds.' },
      modular: { title: 'Modular Architecture', description: 'Clear split between reusable core and isolated business modules.' },
      backend: { title: 'Backend Ready', description: 'API service configured to work with the NestJS Fastify backend.' },
    },
  },
};
