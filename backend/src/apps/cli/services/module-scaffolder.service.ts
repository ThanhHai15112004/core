import fs from 'node:fs/promises';
import path from 'node:path';
import { Injectable, Logger } from '@nestjs/common';
import { ManifestService } from './manifest.service.js';

export interface ScaffoldingOptions {
  name: string;
  type?: 'project' | 'core';
  withDb?: boolean;
  description?: string;
}

export interface ScaffoldingResult {
  moduleName: string;
  targetDirectory: string;
  createdFiles: string[];
}

/** Mốc thời gian trong tên migration của module mẫu, được thay bằng lúc tạo module. */
const SAMPLE_MIGRATION_TIME = '1700000000000';

@Injectable()
export class ModuleScaffolderService {
  private readonly logger = new Logger(ModuleScaffolderService.name);

  constructor(private readonly manifestService: ManifestService) {}

  /** Chuyển đổi tên: kebab-case -> các dạng khác nhau */
  public formatNames(rawName: string) {
    const kebab = rawName
      .toLowerCase()
      .replace(/[^a-z0-9-]/g, '-')
      .replace(/-+/g, '-')
      .replace(/^-|-$/g, '');
    const parts = kebab.split('-');
    const camel = parts
      .map((p, i) => (i === 0 ? p : p.charAt(0).toUpperCase() + p.slice(1)))
      .join('');
    const pascal = parts.map((p) => p.charAt(0).toUpperCase() + p.slice(1)).join('');
    const constant = parts.map((p) => p.toUpperCase()).join('_');
    const title = parts.map((p) => p.charAt(0).toUpperCase() + p.slice(1)).join(' ');

    return { kebab, camel, pascal, constant, title };
  }

  /** Khởi tạo khung mã nguồn (scaffolding) cho một module mới theo cấu trúc chuẩn */
  public async scaffold(options: ScaffoldingOptions): Promise<ScaffoldingResult> {
    const type = options.type ?? 'project';
    const withDb = Boolean(options.withDb);
    const { kebab, pascal, constant, title } = this.formatNames(options.name);

    if (!kebab) {
      throw new Error('Invalid module name. Please provide a valid alphanumeric name.');
    }

    const baseDir = this.manifestService.getModulesRoot(type);
    const targetDir = path.join(baseDir, kebab);

    // Kiểm tra xem module đã tồn tại chưa
    try {
      await fs.access(targetDir);
      throw new Error(`Module directory already exists at ${targetDir}`);
    } catch (err: unknown) {
      if (err instanceof Error && err.message.includes('already exists')) {
        throw err;
      }
      // Directory doesn't exist yet, proceed
    }

    const createdFiles: string[] = [];

    /** Ghi nội dung vào tệp đích và tạo thư mục cha nếu chưa tồn tại */
    const writeFile = async (relativePath: string, content: string) => {
      const fullPath = path.join(targetDir, relativePath);
      await fs.mkdir(path.dirname(fullPath), { recursive: true });
      await fs.writeFile(fullPath, content.trim() + '\n', 'utf8');
      createdFiles.push(relativePath);
    };

    // 1. module.manifest.json
    const manifestJson = {
      $schema:
        type === 'core'
          ? '../../packages/kernel/schemas/module.manifest.schema.json'
          : '../../packages/kernel/schemas/module.manifest.schema.json',
      name: kebab,
      displayName: title,
      version: '1.0.0',
      description: options.description || `${title} module for ${type} capability`,
      type,
      category: type === 'core' ? 'core' : 'domain',
      author: type === 'core' ? 'Core Platform Team' : 'Project Team',
      ownership: {
        team: type === 'core' ? '@core-platform-team' : '@project-domain-team',
        primaryOwner: type === 'core' ? '@core-platform-team' : '@project-domain-team',
        reviewers: [type === 'core' ? '@core-platform-team' : '@project-domain-team'],
        escalationChannel: type === 'core' ? '#core-platform' : '#project-dev',
        tier: type === 'core' ? 'core' : 'standard',
      },
      entryModule: `${pascal}Module`,
      dependencies: withDb ? ['database', 'security', 'i18n'] : [],
      permissions: withDb
        ? ['read', 'create', 'update', 'delete'].map((action) => `${kebab}.${action}`)
        : [],
      events: {
        published: [],
        subscribed: [],
      },
      database: {
        hasMigrations: withDb,
        tables: withDb ? [kebab.replace(/-/g, '_')] : [],
      },
    };
    await writeFile('module.manifest.json', JSON.stringify(manifestJson, null, 2));

    // 2. Mã nguồn: chép module mẫu và đổi tên
    const templateDir = path.join(
      this.manifestService.getBackendRoot(),
      'src/apps/cli/templates',
      withDb ? 'crud-module' : 'empty-module',
    );
    const migrationTime = String(Date.now());
    const renameSample = (text: string) =>
      text
        .replaceAll('sample-orders', kebab)
        .replaceAll('sample_orders', kebab.replaceAll('-', '_'))
        .replaceAll('SampleOrders', pascal)
        .replaceAll('SAMPLE_ORDERS', constant)
        .replaceAll(SAMPLE_MIGRATION_TIME, migrationTime);

    const entries = await fs.readdir(templateDir, { recursive: true, withFileTypes: true });
    for (const entry of entries.filter((item) => item.isFile())) {
      const samplePath = path.join(entry.parentPath, entry.name);
      const relativePath = path.relative(templateDir, samplePath).replaceAll('\\', '/');
      await writeFile(
        renameSample(relativePath),
        renameSample(await fs.readFile(samplePath, 'utf8')),
      );
    }

    this.logger.log(`Module ${kebab} scaffolded successfully at ${targetDir}`);

    return {
      moduleName: kebab,
      targetDirectory: targetDir,
      createdFiles,
    };
  }
}
