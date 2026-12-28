import {
  matchesDomainEventPattern,
  toPascalEventName,
  type DiscoveredModuleManifestEntry,
  type ModuleManifest,
} from '@packages/kernel/index.js';
import type { MessagingDomainEventsDto } from '../responses/messaging-ops.response.js';

/** Danh mục Domain Event khai báo trong manifests, kèm số handler đang nghe mỗi loại */
export function domainEventCatalog(
  manifests: DiscoveredModuleManifestEntry<ModuleManifest>[],
  handlers: readonly { eventPattern: string }[],
): MessagingDomainEventsDto['catalog'] {
  const seen = new Set<string>();
  const catalog: MessagingDomainEventsDto['catalog'] = [];

  for (const entry of manifests) {
    const published = entry.raw.events?.published;
    if (!Array.isArray(published)) continue;
    const moduleDisplayName = entry.raw.displayName ?? entry.moduleName;
    for (const rawName of published) {
      if (typeof rawName !== 'string') continue;
      const dotName = rawName.trim().toLowerCase();
      if (!dotName || seen.has(dotName)) continue;
      seen.add(dotName);
      let pascalType = rawName.trim();
      try {
        pascalType = toPascalEventName(rawName);
      } catch {
        // Giữ nguyên nếu manifest cũ có định dạng đặc biệt
      }
      const subscribedHandlers = handlers.filter((h) =>
        matchesDomainEventPattern(h.eventPattern, {
          type: pascalType,
          metadata: {
            requestId: null,
            correlationId: null,
            causationId: null,
            actorId: null,
            sourceModule: entry.moduleName,
            dotName,
          },
        }),
      ).length;
      catalog.push({
        type: pascalType,
        dotName,
        module: entry.moduleName,
        moduleDisplayName,
        subscribedHandlers,
      });
    }
  }

  catalog.sort((a, b) => a.type.localeCompare(b.type));

  return catalog;
}
