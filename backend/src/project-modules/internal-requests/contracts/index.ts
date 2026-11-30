export interface InternalRequestSummaryView {
  readonly id: number;
  readonly code: string;
  readonly title: string;
  readonly categoryCode: string;
  readonly priorityCode: string;
  readonly statusCode: string;
  readonly requesterId: number;
  readonly organizationUnitId: number | null;
}

export interface IInternalRequestsPublicService {
  exists(id: number): Promise<boolean>;
  getSummaryById(id: number): Promise<InternalRequestSummaryView | null>;
}

export const INTERNAL_REQUESTS_PUBLIC_SERVICE = Symbol('INTERNAL_REQUESTS_PUBLIC_SERVICE');
