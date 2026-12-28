import { Injectable, Optional } from '@nestjs/common';
import {
  DOMAIN_EVENT_MAX_PAYLOAD_BYTES,
  DOMAIN_EVENT_MAX_PAYLOAD_DEPTH,
  DomainEventBusService,
  defaultDomainEventBus,
  scanModuleManifests,
} from '@packages/kernel/index.js';
import { domainEventCatalog } from '../helpers/domain-event-catalog.js';
import type { MessagingDomainEventsDto } from '../responses/messaging-ops.response.js';

/** Màn hình Domain Events: danh mục sự kiện, handler và thống kê. */
@Injectable()
export class MessagingDomainEventsService {
  constructor(
    @Optional()
    private readonly domainEventBus: DomainEventBusService = defaultDomainEventBus,
  ) {}

  /** Danh mục Domain Event khai báo trong manifests + danh sách handler & thống kê runtime trên DomainEventBus. */
  public getDomainEvents(): MessagingDomainEventsDto {
    const snapshot = this.domainEventBus.getSnapshot();
    const manifests = scanModuleManifests();
    const catalog = domainEventCatalog(manifests, snapshot.handlers);

    return {
      policy: {
        canonicalFormat: 'PascalCase',
        aliasFormat: 'dot.snake_case',
        examples: ['UserCreated', 'OrderApproved'],
        maxPayloadBytes: DOMAIN_EVENT_MAX_PAYLOAD_BYTES,
        maxPayloadDepth: DOMAIN_EVENT_MAX_PAYLOAD_DEPTH,
        blockOrmEntities: true,
        blockSecrets: true,
      },
      stats: {
        catalogCount: catalog.length,
        handlerCount: snapshot.handlers.length,
        totalPublished: snapshot.totalPublished,
        totalHandlerInvocations: snapshot.totalHandlerInvocations,
        totalRequiredFailures: snapshot.totalRequiredFailures,
        totalOptionalFailures: snapshot.totalOptionalFailures,
      },
      catalog,
      handlers: snapshot.handlers.map((h) => ({ ...h })),
      recentDispatches: snapshot.recentDispatches.map((d) => ({ ...d })),
    };
  }
}
