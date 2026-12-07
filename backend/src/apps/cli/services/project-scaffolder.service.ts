import fs from 'node:fs/promises';
import path from 'node:path';
import { Injectable, Logger } from '@nestjs/common';
import { ProjectManifestSchema, type ProjectManifest } from '@packages/kernel/index.js';
import { ManifestService } from './manifest.service.js';

export type ProjectPresetName = 'minimal' | 'admin-sample' | 'pilot' | 'full';

export interface ProjectPresetDescriptor {
  readonly name: ProjectPresetName;
  readonly displayName: string;
  readonly description: string;
  readonly defaultCoreVersion: string;
  readonly releaseChannel: 'stable' | 'rc' | 'lts';
  readonly includeSampleModule: boolean;
  readonly modules: readonly string[];
}

export interface ScaffoldProjectOptions {
  readonly name: string;
  readonly preset?: ProjectPresetName | undefined;
  readonly outDir?: string | undefined;
  readonly extraModules?: readonly string[] | undefined;
  readonly withSampleModule?: boolean | undefined;
  readonly environment?: string | undefined;
  readonly force?: boolean | undefined;
}

export interface ScaffoldProjectResult {
  readonly projectName: string;
  readonly projectCode: string;
  readonly preset: ProjectPresetName;
  readonly targetDirectory: string;
  readonly manifestPath: string;
  readonly enabledModules: readonly string[];
  readonly unknownModules: readonly string[];
  readonly createdFiles: readonly string[];
}

const MINIMAL_MODULES = [
  'health',
  'codes',
  'settings',
  'localization',
  'organizations',
  'organization-members',
  'permissions',
  'audit',
  'roles',
  'users',
  'sessions',
  'credentials',
  'mfa',
  'machine-identities',
  'auth',
] as const;

const ADMIN_SAMPLE_MODULES = [
  ...MINIMAL_MODULES,
  'system-ops',
  'database-ops',
  'logs-ops',
  'metrics-ops',
  'worker-ops',
  'jobs-ops',
  'runtimes',
  'feature-flags',
  'sequences',
  'navigation',
  'files',
  'notifications',
  'notification-delivery',
  'templates',
  'imports',
  'exports',
] as const;

export const PROJECT_PRESETS: Readonly<Record<ProjectPresetName, ProjectPresetDescriptor>> = {
  minimal: {
    name: 'minimal',
    displayName: 'Minimal IAM Core',
    description:
      'Dự án gọn nhẹ chỉ gồm Health, Auth, Users, RBAC, Organizations, Audit, Codes & Settings (phục vụ app nhỏ / benchmark).',
    defaultCoreVersion: '1.0.0',
    releaseChannel: 'stable',
    includeSampleModule: false,
    modules: MINIMAL_MODULES,
  },
  'admin-sample': {
    name: 'admin-sample',
    displayName: 'Admin Sample (Core V1 Reference)',
    description:
      'Dự án quản trị mẫu đầy đủ bộ nền (User/Auth/RBAC/Audit), Shared Services (File/Notification/Queue/Import/Export), Operations Console và module nghiệp vụ mẫu internal-requests.',
    defaultCoreVersion: '1.0.0',
    releaseChannel: 'stable',
    includeSampleModule: true,
    modules: ADMIN_SAMPLE_MODULES,
  },
  pilot: {
    name: 'pilot',
    displayName: 'Pilot Production Rollout',
    description:
      'Cấu hình dự án Pilot triển khai có người dùng thật với bộ module Core V1 Stable + internal-requests + cấu hình thu thập phản hồi Pilot.',
    defaultCoreVersion: '1.0.0',
    releaseChannel: 'stable',
    includeSampleModule: true,
    modules: [...ADMIN_SAMPLE_MODULES, 'backup-ops', 'incidents-ops'],
  },
  full: {
    name: 'full',
    displayName: 'Full Core Platform (All Modules)',
    description:
      'Kích hoạt toàn bộ Core modules hiện có trong workspace kèm module nghiệp vụ mẫu (phục vụ đánh giá tổng thể & benchmark quy mô lớn).',
    defaultCoreVersion: '1.0.0',
    releaseChannel: 'stable',
    includeSampleModule: true,
    modules: [],
  },
};

function sanitizeSlug(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '');
}

@Injectable()
export class ProjectScaffolderService {
  private readonly logger = new Logger(ProjectScaffolderService.name);

  constructor(private readonly manifestService: ManifestService) {}

  public listPresets(): readonly ProjectPresetDescriptor[] {
    return Object.values(PROJECT_PRESETS);
  }

  public getPreset(name: string): ProjectPresetDescriptor | undefined {
    const key = name.trim().toLowerCase() as ProjectPresetName;
    return PROJECT_PRESETS[key];
  }

  /**
   * Khởi tạo thư mục cấu hình & triển khai cho một dự án quản trị mẫu / Pilot bằng chính Core CLI.
   */
  public async scaffoldProject(options: ScaffoldProjectOptions): Promise<ScaffoldProjectResult> {
    const projectCode = sanitizeSlug(options.name);
    if (!projectCode) {
      throw new Error('Invalid project name. Please provide an alphanumeric project name.');
    }

    const presetName: ProjectPresetName = options.preset ?? 'admin-sample';
    const preset = this.getPreset(presetName);
    if (!preset) {
      throw new Error(
        `Unknown preset "${presetName}". Available presets: ${Object.keys(PROJECT_PRESETS).join(', ')}`,
      );
    }

    const backendRoot = this.manifestService.getBackendRoot();
    const repoRoot =
      path.basename(backendRoot) === 'backend' ? path.dirname(backendRoot) : backendRoot;
    const targetDirectory = options.outDir
      ? path.isAbsolute(options.outDir)
        ? options.outDir
        : path.resolve(repoRoot, options.outDir)
      : path.join(repoRoot, 'examples', projectCode);

    if (!options.force) {
      try {
        await fs.access(targetDirectory);
        throw new Error(
          `Target project directory already exists at ${targetDirectory}. Pass --force to overwrite.`,
        );
      } catch (err: unknown) {
        if (err instanceof Error && err.message.includes('already exists')) {
          throw err;
        }
      }
    }

    const discovered = await this.manifestService.discoverAllModules();
    const discoveredMap = new Map(discovered.map((m) => [m.name, m]));
    const includeSample = options.withSampleModule ?? preset.includeSampleModule;

    const requestedModules = new Set<string>(
      presetName === 'full'
        ? discovered.filter((m) => m.type === 'core').map((m) => m.name)
        : preset.modules,
    );

    if (includeSample && discoveredMap.has('internal-requests')) {
      requestedModules.add('internal-requests');
    }

    for (const extra of options.extraModules ?? []) {
      const cleaned = extra.trim();
      if (cleaned) requestedModules.add(cleaned);
    }

    const { resolved, unknown } = await this.manifestService.resolveDependencyClosure([
      ...requestedModules,
    ]);

    const moduleVersions: Record<string, string> = {};
    for (const modName of resolved) {
      const found = discoveredMap.get(modName);
      if (found) {
        moduleVersions[modName] = found.manifest.version || '1.0.0';
      }
    }

    const environment =
      options.environment?.trim() || (presetName === 'pilot' ? 'staging' : 'development');
    const relativeSchema = path
      .relative(
        targetDirectory,
        path.join(
          backendRoot,
          'src',
          'packages',
          'kernel',
          'schemas',
          'project.manifest.schema.json',
        ),
      )
      .replace(/\\/g, '/');

    const manifestPayload: ProjectManifest = ProjectManifestSchema.parse({
      $schema: relativeSchema,
      name: projectCode,
      version: '1.0.0',
      coreVersion: preset.defaultCoreVersion,
      releaseChannel: preset.releaseChannel,
      description: `${preset.displayName} — Generated by Core CLI (${projectCode})`,
      environment,
      enabledModules: resolved,
      moduleVersions,
      settings: {
        defaultLocale: 'vi',
        supportedLocales: ['vi', 'en'],
      },
    }) as ProjectManifest;

    const createdFiles: string[] = [];
    const writeFile = async (relativePath: string, content: string): Promise<void> => {
      const fullPath = path.join(targetDirectory, relativePath);
      await fs.mkdir(path.dirname(fullPath), { recursive: true });
      await fs.writeFile(fullPath, `${content.trimEnd()}\n`, 'utf8');
      createdFiles.push(relativePath);
    };

    const relativeManifestFromRepo = path
      .relative(repoRoot, path.join(targetDirectory, 'project.manifest.json'))
      .replace(/\\/g, '/');

    await writeFile('project.manifest.json', JSON.stringify(manifestPayload, null, 2));
    await writeFile(
      '.env.example',
      this.renderEnvExample({
        projectCode,
        environment,
        relativeManifestFromRepo,
      }),
    );
    await writeFile(
      'pilot.config.json',
      JSON.stringify(
        {
          schemaVersion: '1.0.0',
          projectCode,
          projectName: `${preset.displayName} (${projectCode})`,
          preset: presetName,
          coreVersion: manifestPayload.coreVersion,
          releaseChannel: preset.releaseChannel,
          environment,
          ownerTeam: '@project-domain-team',
          enabledModuleCount: resolved.length,
          sampleModule: includeSample ? 'internal-requests' : null,
          verificationGates: [
            'crud_and_rbac_data_scope',
            'import_export_and_heavy_queue',
            'file_attachment_and_notification_queue',
            'logging_metrics_health_and_ops_console',
            'startup_and_memory_benchmark',
          ],
          feedbackApi: '/api/v1/ops/versioning/pilot-feedback',
          releaseReadinessApi: '/api/v1/ops/versioning/release-readiness',
        },
        null,
        2,
      ),
    );
    await writeFile(
      'docker-compose.pilot.yml',
      this.renderDockerComposePilot({
        projectCode,
        relativeManifestFromRepo,
      }),
    );
    await writeFile(
      'README.md',
      this.renderProjectReadme({
        projectCode,
        preset,
        enabledModules: resolved,
        relativeManifestFromRepo,
        includeSample,
      }),
    );

    this.logger.log(
      `Scaffolded Core project "${projectCode}" (preset=${presetName}, modules=${resolved.length}) at ${targetDirectory}`,
    );

    return {
      projectName: `${preset.displayName} (${projectCode})`,
      projectCode,
      preset: presetName,
      targetDirectory,
      manifestPath: path.join(targetDirectory, 'project.manifest.json'),
      enabledModules: resolved,
      unknownModules: unknown,
      createdFiles,
    };
  }

  private renderEnvExample(params: {
    projectCode: string;
    environment: string;
    relativeManifestFromRepo: string;
  }): string {
    return [
      `# Cấu hình dự án quản trị mẫu "${params.projectCode}" khởi tạo từ Core CLI`,
      `APP_NAME=${params.projectCode}`,
      `APP_VERSION=1.0.0`,
      `NODE_ENV=${params.environment}`,
      `PORT=3000`,
      `HOST=0.0.0.0`,
      `API_PREFIX=api/v1`,
      ``,
      `# Trỏ Runtime API & Worker chỉ nạp đúng tập module đã chọn trong manifest này`,
      `CORE_PROJECT_MANIFEST_PATH=${params.relativeManifestFromRepo}`,
      ``,
      `# Kết nối hạ tầng (DB / Redis / Storage)`,
      `DB_ENABLED=true`,
      `DB_CONNECTION=postgres`,
      `DB_HOST=127.0.0.1`,
      `DB_PORT=5432`,
      `DB_USERNAME=postgres`,
      `DB_PASSWORD=postgres`,
      `DB_DATABASE=core_pilot`,
      `REDIS_HOST=127.0.0.1`,
      `REDIS_PORT=6379`,
      `STORAGE_DRIVER=local`,
      `JWT_ACCESS_SECRET=replace-with-32-char-pilot-access-secret`,
      `JWT_REFRESH_SECRET=replace-with-32-char-pilot-refresh-secret`,
    ].join('\n');
  }

  private renderDockerComposePilot(params: {
    projectCode: string;
    relativeManifestFromRepo: string;
  }): string {
    return [
      `# Pilot deployment overlay cho dự án "${params.projectCode}"`,
      `# Chạy từ thư mục gốc repository:`,
      `#   docker compose -f docker-compose.dev.yml -f ${path.dirname(params.relativeManifestFromRepo)}/docker-compose.pilot.yml up -d`,
      `services:`,
      `  backend:`,
      `    environment:`,
      `      APP_NAME: ${params.projectCode}`,
      `      CORE_PROJECT_MANIFEST_PATH: /app/${params.relativeManifestFromRepo}`,
      `  worker:`,
      `    environment:`,
      `      APP_NAME: ${params.projectCode}-worker`,
      `      CORE_PROJECT_MANIFEST_PATH: /app/${params.relativeManifestFromRepo}`,
    ].join('\n');
  }

  private renderProjectReadme(params: {
    projectCode: string;
    preset: ProjectPresetDescriptor;
    enabledModules: readonly string[];
    relativeManifestFromRepo: string;
    includeSample: boolean;
  }): string {
    return [
      `# Dự Án Quản Trị Mẫu: \`${params.projectCode}\``,
      ``,
      `- **Preset:** \`${params.preset.name}\` (${params.preset.displayName})`,
      `- **Mô tả:** ${params.preset.description}`,
      `- **Số module kích hoạt:** ${params.enabledModules.length}`,
      `- **Module nghiệp vụ mẫu:** ${params.includeSample ? '`internal-requests` (Quản lý yêu cầu nội bộ)' : 'Không kích hoạt'}`,
      ``,
      `## 1. Khởi chạy API & Worker với bộ module chọn lọc`,
      ``,
      `\`\`\`bash`,
      `# 1. Build backend`,
      `npm --prefix backend run build`,
      ``,
      `# 2. Chạy migration & đồng bộ quyền/danh mục/sequence từ manifest`,
      `npm --prefix backend run cli -- migration:check --run`,
      `npm --prefix backend run cli -- seed:run`,
      ``,
      `# 3. Khởi chạy API & Worker chỉ nạp các module của dự án này`,
      `CORE_PROJECT_MANIFEST_PATH=${params.relativeManifestFromRepo} npm --prefix backend run start:api`,
      `CORE_PROJECT_MANIFEST_PATH=${params.relativeManifestFromRepo} npm --prefix backend run start:worker`,
      `\`\`\``,
      ``,
      `## 2. Danh sách Module đã cài đặt (${params.enabledModules.length})`,
      ``,
      params.enabledModules.map((m) => `- \`${m}\``).join('\n'),
      ``,
      `## 3. Kiểm tra & Thu phản hồi Pilot`,
      ``,
      `\`\`\`bash`,
      `# Kiểm tra sức khỏe hạ tầng & kiến trúc`,
      `npm --prefix backend run cli -- doctor`,
      `npm --prefix backend run cli -- arch:check`,
      `npm --prefix backend run cli -- governance:check`,
      ``,
      `# Báo cáo dự án Pilot vào Fleet Tracking`,
      `npm --prefix backend run cli -- project:versions --report --code=${params.projectCode} --name="${params.projectCode}" --env=pilot --core=1.0.0 --owner=@project-domain-team`,
      ``,
      `# Ghi nhận phản hồi người dùng Pilot`,
      `npm --prefix backend run cli -- pilot:feedback --submit --project=${params.projectCode} --module=internal-requests --severity=minor --category=ux --reporter="pilot-user" --title="Góp ý biểu mẫu duyệt"`,
      ``,
      `# Kiểm tra cổng sẵn sàng phát hành Core V1 Stable`,
      `npm --prefix backend run cli -- release:check`,
      `\`\`\``,
    ].join('\n');
  }
}
