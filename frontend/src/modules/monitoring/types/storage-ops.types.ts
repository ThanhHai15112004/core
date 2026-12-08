import type { Availability } from '@core/ui/blocks';

export type StorageRange = '15m' | '1h' | '6h' | '24h';
export type StorageSeverity = 'warning' | 'critical' | 'info';
export type StorageHealthStatus =
  | 'healthy'
  | 'degraded'
  | 'unavailable'
  | 'reconnecting'
  | 'unknown';
export type StorageConnectionState =
  | 'connecting'
  | 'connected'
  | 'reconnecting'
  | 'unavailable'
  | 'disabled';

export const OBJECT_KINDS = [
  'image',
  'video',
  'audio',
  'document',
  'archive',
  'text',
  'other',
] as const;
export type ObjectKind = (typeof OBJECT_KINDS)[number];

export const AGE_BUCKETS = [
  'lt1d',
  '1to7d',
  '7to30d',
  '30to90d',
  'gt90d',
  'unknown',
] as const;
export type AgeBucket = (typeof AGE_BUCKETS)[number];

export const STORAGE_FILTER_AGES = [
  'lt1d',
  '1to7d',
  '7to30d',
  'gt30d',
  'gt90d',
] as const;
export type StorageFilterAge = (typeof STORAGE_FILTER_AGES)[number];

export type StorageOp = 'put' | 'get' | 'delete' | 'head' | 'list';
export type StorageErrorKind =
  | 'not_found'
  | 'permission'
  | 'timeout'
  | 'connection'
  | 'no_space'
  | 'throttled'
  | 'other';

export type StorageCapability =
  | 'listObjects'
  | 'usage'
  | 'capacity'
  | 'containers'
  | 'multipart'
  | 'signedUrl'
  | 'lifecycle'
  | 'versioning'
  | 'retention'
  | 'download'
  | 'preview'
  | 'httpStatus';

export type SectionDto<T> = Availability<T>;

export interface ProviderInfo {
  driver: string;
  product: string;
  location: string;
  endpoint: string | null;
  region: string | null;
}

export interface StorageAlertDto {
  id: string;
  rule: string;
  severity: StorageSeverity;
  title: string;
  message: string;
  since: string;
  tab: string;
  container: string | null;
}

export interface StorageHealthDto {
  status: StorageHealthStatus;
  reasons: Array<{ code: string; message: string }>;
  state: StorageConnectionState;
  lastSuccessAt: string | null;
  pingMs: number | null;
}

export interface CapacityDto {
  totalBytes: number | null;
  freeBytes: number | null;
  source: 'filesystem' | 'config' | null;
  usedBytes: number | null;
  percent: number | null;
}

export interface GrowthDto {
  todayBytes: number | null;
  d7Bytes: number | null;
  d30Bytes: number | null;
  todayObjects: number | null;
  createdToday: number | null;
  deletedTodayEstimate: number | null;
}

export interface ContainerRowDto {
  name: string;
  objects: number;
  bytes: number;
  growth24hBytes: number | null;
  createdToday: number;
  errors: number;
  newest: string | null;
}

export interface StorageReportDto {
  usedBytes: number | null;
  growthBytes: number | null;
  objects: number | null;
  failedOps: number;
}

export interface StorageSettingsDto {
  delete: boolean;
  download: boolean;
  signedUrl: boolean;
  preview: boolean;
  signedUrlMaxSec: number;
}

export interface StorageOverviewDto {
  range: StorageRange;
  provider: ProviderInfo;
  environment: string;
  capabilities: StorageCapability[];
  health: StorageHealthDto;
  kpis: {
    usedBytes: number | null;
    objects: number | null;
    objectsTruncated: boolean;
    failedOps: number;
    growthTodayBytes: number | null;
    containers: number | null;
  };
  capacity: SectionDto<CapacityDto>;
  growth: Pick<GrowthDto, 'createdToday' | 'd7Bytes'>;
  topContainers: ContainerRowDto[];
  uploads: {
    active: number;
    failed: number;
    stale: number | null;
  };
  alerts: StorageAlertDto[];
  report: { today: StorageReportDto; yesterday: StorageReportDto };
  usageAt: string | null;
  usageTruncated: boolean;
  settings: { largeObjectBytes: number };
}

export interface LargestObjectDto {
  key: string;
  container: string;
  size: number;
  lastModified: number | null;
  kind: ObjectKind;
  large: boolean;
}

export interface StorageUsageDto {
  usageAt: string | null;
  truncated: boolean;
  scannedObjects: number | null;
  totalObjects: number | null;
  growth: GrowthDto;
  history: Array<{ t: number; bytes: number; objects: number }>;
  byKind: Array<{ kind: ObjectKind; objects: number; bytes: number }>;
  byAge: Array<{ bucket: AgeBucket; objects: number; bytes: number }>;
  largest: LargestObjectDto[];
  largeObjectBytes: number;
}

export interface StorageContainersDto {
  containers: ContainerRowDto[];
  usageAt: string | null;
  truncated: boolean;
  location: string;
}

export interface ObjectRowDto {
  key: string;
  kind: ObjectKind;
  size: number;
  lastModified: string | null;
}

export interface StorageObjectsDto {
  objects: SectionDto<ObjectRowDto[]>;
  cursor: string;
  done: boolean;
  examined: number;
}

export interface ObjectVersionDto {
  versionId: string;
  size: number;
  lastModified: string | null;
  isLatest: boolean;
  deleteMarker: boolean;
}

export interface ObjectRetentionDto {
  mode: string | null;
  retainUntil: string | null;
  legalHold: boolean;
  active: boolean;
}

export interface ObjectDetailDto {
  key: string;
  size: number;
  contentType: string | null;
  etag: string | null;
  storageClass: string | null;
  container: string;
  kind: ObjectKind;
  lastModified: string | null;
  createdAt: string | null;
  versions: ObjectVersionDto[] | null;
  retention: ObjectRetentionDto | null;
  large: boolean;
  sensitive: boolean;
  previewable: boolean;
  settings: StorageSettingsDto;
}

export type PreviewResultDto =
  | { kind: 'image'; contentType: string; base64: string; size: number }
  | { kind: 'text'; contentType: string; text: string; truncated: boolean; size: number; redacted?: boolean };

export interface SignedUrlResultDto {
  url: string;
  expiresAt: string;
}

export interface ActiveUploadDto {
  id: string;
  key: string;
  container: string;
  size: number | null;
  sentBytes: number;
  startedAt: number;
  multipart: boolean;
  runtime: string | null;
  ageSec: number;
  percent: number | null;
}

export interface MultipartUploadDto {
  uploadId: string;
  key: string;
  container: string;
  initiated: string | null;
  parts: number | null;
  uploadedBytes: number | null;
  ageMin: number | null;
  stale: boolean;
}

export interface StorageErrorDto {
  at: string;
  op: StorageOp;
  key: string;
  container: string;
  size: number | null;
  kind: StorageErrorKind;
  code: string | null;
  httpStatus: number | null;
  message: string;
  runtime: string | null;
  correlationId: string | null;
}

export interface StorageUploadsDto {
  active: ActiveUploadDto[];
  multipart: SectionDto<MultipartUploadDto[]>;
  failedUploads: StorageErrorDto[];
  failedDownloads: StorageErrorDto[];
  staleUploadMin: number;
  abortEnabled: boolean;
}

export interface LifecycleRuleDto {
  id: string;
  status: 'enabled' | 'disabled';
  prefix: string;
  actions: Array<{ type: string; days: number | null; storageClass: string | null }>;
}

export interface LifecycleInfoDto {
  rules: LifecycleRuleDto[];
  versioning: 'enabled' | 'suspended' | 'disabled' | null;
  objectLock: boolean | null;
}

export interface StorageLifecycleDto {
  lifecycle: SectionDto<LifecycleInfoDto>;
  estimate: Array<{
    rule: string;
    prefix: string;
    days: number;
    objects: number;
    bytes: number;
    capped: boolean;
  }> | null;
}

export interface StorageErrorsDto {
  counts: Record<StorageErrorKind, number>;
  byOp: Record<StorageOp, number>;
  items: StorageErrorDto[];
}

export interface StorageConfigDto {
  items: Array<{
    key: string;
    value: string | number | boolean | null;
    sensitive?: boolean;
    group: string;
  }>;
}

export type TestStep = 'connect' | 'write' | 'read' | 'verify' | 'delete';

export interface StorageTestDto {
  ok: boolean;
  steps: Array<{ step: TestStep; ok: boolean; ms: number | null; error: string | null }>;
  totalMs: number;
  failedStep: TestStep | null;
}

export interface ListObjectsParams {
  container?: string;
  prefix?: string;
  kind?: ObjectKind;
  minSize?: number;
  maxSize?: number;
  age?: StorageFilterAge;
  cursor?: string;
  count?: number;
}
