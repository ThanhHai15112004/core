import 'reflect-metadata';
import { performance } from 'node:perf_hooks';
import { ModulesContainer, NestFactory } from '@nestjs/core';
import { FastifyAdapter } from '@nestjs/platform-fastify';

const t0 = performance.now();

// Force lightweight offline boot for clean DI + module loading measurement
process.env.DB_ENABLED = process.env.DB_ENABLED ?? 'false';
process.env.REDIS_ENABLED = process.env.REDIS_ENABLED ?? 'false';
process.env.OTEL_ENABLED = 'false';
process.env.METRICS_ENABLED = 'false';
process.env.LOG_LEVEL = 'silent';
process.env.NODE_ENV = process.env.NODE_ENV ?? 'test';
process.env.APP_NAME = process.env.APP_NAME ?? 'core-benchmark';
process.env.PORT = process.env.PORT ?? '3999';
process.env.HOST = process.env.HOST ?? '127.0.0.1';
process.env.API_PREFIX = process.env.API_PREFIX ?? 'api/v1';
process.env.JWT_ACCESS_SECRET =
  process.env.JWT_ACCESS_SECRET ?? 'benchmark-access-secret-key-32-chars!!';
process.env.JWT_REFRESH_SECRET =
  process.env.JWT_REFRESH_SECRET ?? 'benchmark-refresh-secret-key-32-chars!';
process.env.CORS_ALLOWED_ORIGINS = process.env.CORS_ALLOWED_ORIGINS ?? 'http://localhost:5173';
process.env.REDIS_HOST = process.env.REDIS_HOST ?? '127.0.0.1';
process.env.REDIS_PORT = process.env.REDIS_PORT ?? '6379';
process.env.DB_CONNECTION = process.env.DB_CONNECTION ?? 'postgres';
process.env.DB_HOST = process.env.DB_HOST ?? '127.0.0.1';
process.env.DB_PORT = process.env.DB_PORT ?? '5432';
process.env.DB_USERNAME = process.env.DB_USERNAME ?? 'postgres';
process.env.DB_PASSWORD = process.env.DB_PASSWORD ?? 'postgres';
process.env.DB_DATABASE = process.env.DB_DATABASE ?? 'postgres';

const rawModules = (process.env.BENCHMARK_MODULES ?? '')
  .split(',')
  .map((m) => m.trim())
  .filter(Boolean);

const { SelectiveApiModule } = await import('../dist/apps/api/api.module.js');
const { selectRuntimeFeatureModules } = await import('../dist/apps/runtime-module.registry.js');

const tImportDone = performance.now();

const { loadedNames } = selectRuntimeFeatureModules(
  'api',
  rawModules.length > 0 ? rawModules : null,
);

const rootModule = SelectiveApiModule.register(rawModules.length > 0 ? rawModules : null);
const adapter = new FastifyAdapter({ logger: false });
const app = await NestFactory.create(rootModule, adapter, { logger: false });
await app.init();

const tBootDone = performance.now();

const modulesContainer = app.get(ModulesContainer);
let controllerCount = 0;
let providerCount = 0;
for (const mod of modulesContainer.values()) {
  controllerCount += mod.controllers.size;
  providerCount += mod.providers.size;
}

const mem = process.memoryUsage();
const toMb = (bytes) => Math.round((bytes / (1024 * 1024)) * 100) / 100;

const result = {
  profile: process.env.BENCHMARK_PROFILE ?? 'custom',
  requestedFeatureModules: rawModules.length,
  loadedFeatureModules: loadedNames.length,
  nestContainerModules: modulesContainer.size,
  controllerCount,
  providerCount,
  importMs: Math.round((tImportDone - t0) * 100) / 100,
  bootstrapMs: Math.round((tBootDone - tImportDone) * 100) / 100,
  totalColdStartMs: Math.round((tBootDone - t0) * 100) / 100,
  rssMb: toMb(mem.rss),
  heapUsedMb: toMb(mem.heapUsed),
  heapTotalMb: toMb(mem.heapTotal),
  externalMb: toMb(mem.external),
};

await Promise.race([app.close(), new Promise((r) => setTimeout(r, 1500))]);
process.stdout.write(`__BENCHMARK_JSON__${JSON.stringify(result)}\n`);
process.exit(0);
