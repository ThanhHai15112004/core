import { Injectable, OnModuleInit } from '@nestjs/common';
import { DiscoveryService } from '@nestjs/core';
import {
  InMemoryTtlCache,
  type ManageablePackage,
  type PackageStatusReport,
  type PackageActionDescriptor,
  type PackageActionResult,
  PackageStatus,
} from '@packages/kernel/index.js';
import { CoreI18nService } from '@packages/i18n/index.js';
import { OpsEventService } from './ops-event.service.js';

/** Provider nào có `packageId` + `getStatus()` là một package quản lý được (ManageablePackage). */
function isManageable(value: unknown): value is ManageablePackage {
  return (
    !!value &&
    typeof value === 'object' &&
    typeof (value as ManageablePackage).packageId === 'string' &&
    typeof (value as ManageablePackage).getStatus === 'function'
  );
}

export interface PackageSummaryDto {
  packageId: string;
  displayName: string;
  category: string;
  icon: string;
  statusReport: PackageStatusReport;
  actions: PackageActionDescriptor[];
}

const PACKAGE_SUMMARY_CACHE_TTL_MS = 5_000;

@Injectable()
export class PackageRegistryService implements OnModuleInit {
  private readonly packages = new Map<string, ManageablePackage>();
  private readonly summaryCache = new InMemoryTtlCache<PackageSummaryDto[]>({
    defaultTtlMs: PACKAGE_SUMMARY_CACHE_TTL_MS,
  });

  constructor(
    private readonly discovery: DiscoveryService,
    private readonly i18n: CoreI18nService,
    private readonly events: OpsEventService,
  ) {}

  /** Xóa cache bảng tóm tắt các package để lần xem sau lấy số mới */
  public clearCache(): void {
    this.summaryCache.clear();
  }

  /** Tự đăng ký mọi adapter `*-manageable.adapter.ts` của các package đã import vào runtime. */
  public onModuleInit(): void {
    for (const wrapper of this.discovery.getProviders()) {
      if (isManageable(wrapper.instance)) this.register(wrapper.instance);
    }
  }

  /** Đăng ký một thành phần hoặc package mới vào registry */
  public register(pkg: ManageablePackage): void {
    this.packages.set(pkg.packageId, pkg);
    this.clearCache();
  }

  /** Hủy đăng ký một thành phần khỏi registry theo mã định danh */
  public unregister(packageId: string): void {
    this.packages.delete(packageId);
    this.clearCache();
  }

  /** Tìm kiếm một manageable package theo mã định danh */
  public getPackage(packageId: string): ManageablePackage | undefined {
    return this.packages.get(packageId);
  }

  /** Lấy danh sách tóm tắt trạng thái và các hành động của tất cả packages */
  public async getAllSummaries(): Promise<PackageSummaryDto[]> {
    return this.summaryCache.getOrLoad('all', () =>
      Promise.all([...this.packages.values()].map((pkg) => this.toSummary(pkg))),
    );
  }

  /** Thực thi hành động vận hành tương ứng trên package */
  public async executeAction(
    packageId: string,
    actionId: string,
    params?: unknown,
  ): Promise<PackageActionResult> {
    const pkg = this.getPackage(packageId);
    if (!pkg) {
      return { success: false, message: this.i18n.t('ops.package.notFound', { packageId }) };
    }

    if (!pkg.executeAction) {
      return { success: false, message: this.i18n.t('ops.package.noActions', { packageId }) };
    }

    try {
      const result = await pkg.executeAction(actionId, params);
      this.events.record(
        result.success ? 'success' : 'warn',
        pkg.displayName,
        result.success ? 'ops.event.actionSucceeded' : 'ops.event.actionFailed',
        { actionId, message: result.message },
      );
      return result;
    } finally {
      this.clearCache();
    }
  }

  /** Package lỗi khi lấy status vẫn được trả về với trạng thái ERROR thay vì bị ẩn đi. */
  private async toSummary(pkg: ManageablePackage): Promise<PackageSummaryDto> {
    let statusReport: PackageStatusReport;
    try {
      statusReport = await pkg.getStatus();
    } catch (error) {
      statusReport = {
        status: PackageStatus.ERROR,
        summary: error instanceof Error ? error.message : String(error),
        metrics: {},
      };
    }

    this.events.trackStatus(pkg.packageId, pkg.displayName, statusReport.status);

    return {
      packageId: pkg.packageId,
      displayName: pkg.displayName,
      category: pkg.category,
      icon: pkg.icon,
      statusReport,
      actions: pkg.getActions?.() ?? [],
    };
  }
}
