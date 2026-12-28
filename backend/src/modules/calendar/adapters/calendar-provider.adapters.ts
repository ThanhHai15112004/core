import { randomUUID } from 'node:crypto';
import type { CoreConfigService } from '@packages/config/index.js';
import {
  BaseHttpClientProvider,
  HttpStatusError,
  type HttpClientContract,
  type HttpMethod,
} from '@packages/http-client/index.js';
import {
  BadRequestAppException,
  defaultFeatureFlagRegistry,
  defaultSettingRegistry,
} from '@packages/kernel/index.js';
import {
  CALENDAR_CHANGE_SOURCE,
  CALENDAR_EXTERNAL_PROVIDER,
  CALENDAR_FEATURE_FLAGS,
  CALENDAR_RECURRENCE_FREQUENCY,
  CALENDAR_SETTING_KEYS,
  type CalendarChangeSource,
  type CalendarExternalProvider,
} from '../enum/calendar.enum.js';
import type {
  CalendarExternalBindingRecord,
  CalendarProviderStatusView,
  CalendarRecurrenceRule,
} from '../types/calendar.types.js';

export interface CalendarExternalSyncEventPayload {
  readonly eventId: number;
  readonly eventCode: string;
  readonly title: string;
  readonly description: string | null;
  readonly startAt: Date;
  readonly endAt: Date;
  readonly timezone: string;
  readonly isAllDay: boolean;
  readonly location: string | null;
  readonly meetingUrl: string | null;
  readonly recurrenceRule: CalendarRecurrenceRule | null;
  readonly existingBinding?: CalendarExternalBindingRecord | undefined;
  readonly calendarIdOverride?: string | null | undefined;
  readonly accessToken?: string | null | undefined;
  readonly apiBaseUrlOverride?: string | null | undefined;
}

export interface CalendarInboundExternalEventPayload {
  readonly externalEventId: string;
  readonly calendarId?: string | undefined;
  readonly title?: string | undefined;
  readonly description?: string | null | undefined;
  readonly startAt?: string | undefined;
  readonly endAt?: string | undefined;
  readonly location?: string | null | undefined;
  readonly status?: 'CONFIRMED' | 'TENTATIVE' | 'CANCELLED' | undefined;
  readonly etag?: string | null | undefined;
}

export interface CalendarPullDeltaOptions {
  readonly calendarId?: string | null | undefined;
  readonly timeMin: Date;
  readonly timeMax: Date;
  readonly accessToken?: string | null | undefined;
  readonly apiBaseUrlOverride?: string | null | undefined;
  readonly organizationUnitId?: number | null | undefined;
}

export interface ICalendarExternalProviderAdapter {
  readonly provider: CalendarExternalProvider;
  readonly displayName: string;
  isEnabled(organizationUnitId?: number | null): boolean;
  getDefaultCalendarId(organizationUnitId?: number | null): string;
  getStatus(organizationUnitId?: number | null): CalendarProviderStatusView;
  syncEventUpsert(
    payload: CalendarExternalSyncEventPayload,
    organizationUnitId?: number | null,
  ): Promise<CalendarExternalBindingRecord>;
  syncEventCancel(
    payload: CalendarExternalSyncEventPayload,
    organizationUnitId?: number | null,
  ): Promise<CalendarExternalBindingRecord>;
  listEventsDelta?(
    options: CalendarPullDeltaOptions,
  ): Promise<readonly CalendarInboundExternalEventPayload[]>;
  resolveChangeSource(): CalendarChangeSource;
}

const WEEKDAY_RFC_MAP: readonly string[] = ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA'];
const WEEKDAY_MS_MAP: readonly string[] = [
  'sunday',
  'monday',
  'tuesday',
  'wednesday',
  'thursday',
  'friday',
  'saturday',
];

/** Đổi quy tắc lặp lịch sang chuỗi RRULE cho Google Calendar; lịch không lặp thì không trả gì */
function buildRfc5545Rrule(rule: CalendarRecurrenceRule | null): string[] | undefined {
  if (!rule || rule.frequency === CALENDAR_RECURRENCE_FREQUENCY.NONE) return undefined;
  const parts: string[] = [`FREQ=${rule.frequency}`, `INTERVAL=${Math.max(1, rule.interval || 1)}`];
  if (rule.byWeekDays && rule.byWeekDays.length > 0) {
    const days = rule.byWeekDays
      .map((d) => WEEKDAY_RFC_MAP[d])
      .filter((d): d is string => Boolean(d));
    if (days.length > 0) parts.push(`BYDAY=${days.join(',')}`);
  }
  if (rule.byMonthDay && rule.byMonthDay >= 1 && rule.byMonthDay <= 31) {
    parts.push(`BYMONTHDAY=${rule.byMonthDay}`);
  }
  if (rule.count && rule.count > 0) {
    parts.push(`COUNT=${rule.count}`);
  } else if (rule.until) {
    const untilDate = new Date(rule.until);
    if (!Number.isNaN(untilDate.getTime())) {
      const compact = untilDate
        .toISOString()
        .replace(/[-:]/g, '')
        .replace(/\.\d{3}Z$/, 'Z');
      parts.push(`UNTIL=${compact}`);
    }
  }
  return [`RRULE:${parts.join(';')}`];
}

/** Đổi quy tắc lặp lịch sang định dạng của Microsoft; lịch không lặp thì không trả gì */
function buildMsGraphRecurrence(
  rule: CalendarRecurrenceRule | null,
  startAt: Date,
): Record<string, unknown> | undefined {
  if (!rule || rule.frequency === CALENDAR_RECURRENCE_FREQUENCY.NONE) return undefined;
  const interval = Math.max(1, rule.interval || 1);
  let pattern: Record<string, unknown>;
  if (rule.frequency === CALENDAR_RECURRENCE_FREQUENCY.DAILY) {
    pattern = { type: 'daily', interval };
  } else if (rule.frequency === CALENDAR_RECURRENCE_FREQUENCY.WEEKLY) {
    const daysOfWeek = (rule.byWeekDays ?? [startAt.getUTCDay()])
      .map((d) => WEEKDAY_MS_MAP[d])
      .filter((d): d is string => Boolean(d));
    pattern = {
      type: 'weekly',
      interval,
      daysOfWeek: daysOfWeek.length > 0 ? daysOfWeek : ['monday'],
    };
  } else {
    pattern = {
      type: 'absoluteMonthly',
      interval,
      dayOfMonth: rule.byMonthDay ?? startAt.getUTCDate(),
    };
  }
  const startDate = startAt.toISOString().slice(0, 10);
  const range: Record<string, unknown> = rule.count
    ? { type: 'numbered', startDate, numberOfOccurrences: rule.count }
    : rule.until
      ? { type: 'endDate', startDate, endDate: new Date(rule.until).toISOString().slice(0, 10) }
      : { type: 'noEnd', startDate };
  return { pattern, range };
}

const defaultCalendarHttpClient = new BaseHttpClientProvider();

/** Gọi API lịch bên ngoài và đọc JSON trả về; mã HTTP lỗi thì trả kết quả lỗi, mất kết nối mới ném lỗi */
async function requestCalendarJson(
  httpClient: HttpClientContract | null | undefined,
  service: string,
  method: HttpMethod,
  url: string,
  options: { headers?: Record<string, string>; body?: Record<string, unknown>; timeoutMs: number },
): Promise<{
  status: number;
  ok: boolean;
  bodyText: string;
  json: Record<string, unknown> | null;
}> {
  const client = httpClient ?? defaultCalendarHttpClient;
  try {
    const res = await client.requestRaw<string>(method, url, options.body, {
      service,
      headers: options.headers,
      timeoutMs: Math.max(500, options.timeoutMs),
      responseType: 'text',
      retry: { maxRetries: 0 },
      skipCircuitBreaker: true,
    });
    const bodyText = typeof res.data === 'string' ? res.data : '';
    let json: Record<string, unknown> | null = null;
    if (bodyText.trim().startsWith('{')) {
      try {
        json = JSON.parse(bodyText) as Record<string, unknown>;
      } catch {
        json = null;
      }
    }
    return { status: res.status, ok: res.status >= 200 && res.status < 300, bodyText, json };
  } catch (error) {
    if (error instanceof HttpStatusError && error.status !== null) {
      return {
        status: error.status,
        ok: false,
        bodyText: error.responseSnippet ?? error.message,
        json: null,
      };
    }
    throw error;
  }
}

export class GoogleCalendarProviderAdapter implements ICalendarExternalProviderAdapter {
  public readonly provider = CALENDAR_EXTERNAL_PROVIDER.GOOGLE;
  public readonly displayName = 'Google Calendar Adapter (REST API v3)';

  constructor(
    private readonly config?: CoreConfigService | null,
    private readonly httpClient?: HttpClientContract | null,
  ) {}

  /** Kiểm tra tính năng đồng bộ Google Calendar có đang bật không */
  public isEnabled(_organizationUnitId?: number | null): boolean {
    return defaultFeatureFlagRegistry.isEnabled(CALENDAR_FEATURE_FLAGS.GOOGLE_SYNC_ENABLED);
  }

  /** Lấy lịch Google mặc định theo cài đặt của đơn vị, không cài thì dùng lịch chính */
  public getDefaultCalendarId(organizationUnitId?: number | null): string {
    return (
      defaultSettingRegistry.getString(
        CALENDAR_SETTING_KEYS.GOOGLE_CALENDAR_ID,
        { organizationUnitId: organizationUnitId ?? null },
        'primary',
      ) || 'primary'
    );
  }

  /** Lấy token gọi Google: ưu tiên token truyền vào, rồi cài đặt của đơn vị, rồi cấu hình hệ thống */
  private resolveAccessToken(
    payloadToken?: string | null,
    organizationUnitId?: number | null,
  ): string {
    if (payloadToken && payloadToken.trim()) return payloadToken.trim();
    const settingToken = defaultSettingRegistry.getString(
      'calendar.google.access_token',
      { organizationUnitId: organizationUnitId ?? null },
      '',
    );
    if (settingToken.trim()) return settingToken.trim();
    return this.config?.integrations.calendar.googleAccessToken ?? '';
  }

  /** Lấy địa chỉ API Google Calendar: ưu tiên địa chỉ truyền vào, rồi cấu hình, rồi địa chỉ chuẩn */
  private resolveBaseUrl(override?: string | null): string {
    if (override && override.trim()) return override.trim().replace(/\/+$/, '');
    return (
      this.config?.integrations.calendar.googleApiBaseUrl ||
      'https://www.googleapis.com/calendar/v3'
    );
  }

  /** Lấy thời gian chờ tối đa khi gọi Google Calendar, mặc định 10 giây */
  private resolveTimeoutMs(): number {
    return this.config?.integrations.calendar.timeoutMs ?? 10_000;
  }

  /** Trả về trạng thái kết nối Google Calendar: bật hay tắt, lịch mặc định và các việc làm được */
  public getStatus(organizationUnitId?: number | null): CalendarProviderStatusView {
    return {
      provider: this.provider,
      displayName: this.displayName,
      enabled: this.isEnabled(organizationUnitId),
      defaultCalendarId: this.getDefaultCalendarId(organizationUnitId),
      autoSyncOnChange: defaultSettingRegistry.getBoolean(
        CALENDAR_SETTING_KEYS.AUTO_SYNC_ON_CHANGE,
        { organizationUnitId: organizationUnitId ?? null },
        true,
      ),
      capabilities: [
        'UPSERT_EVENT',
        'CANCEL_EVENT',
        'PULL_DELTA_EVENTS',
        'RECURRING_RRULE',
        'GOOGLE_MEET_LINK',
        'INBOUND_WEBHOOK',
      ],
    };
  }

  /** Đẩy sự kiện lên Google Calendar; chưa có token thì trả trạng thái FAILED */
  public async syncEventUpsert(
    payload: CalendarExternalSyncEventPayload,
    organizationUnitId?: number | null,
  ): Promise<CalendarExternalBindingRecord> {
    if (!this.isEnabled(organizationUnitId)) {
      throw new BadRequestAppException('calendar.providerDisabled', [], {
        provider: this.provider,
      });
    }
    const calendarId =
      payload.calendarIdOverride?.trim() ||
      payload.existingBinding?.calendarId ||
      this.getDefaultCalendarId(organizationUnitId);

    const accessToken = this.resolveAccessToken(payload.accessToken, organizationUnitId);
    if (accessToken) {
      return this.executeGoogleApiUpsert(payload, calendarId, accessToken);
    }

    return this.buildNotConfiguredResult(payload, calendarId);
  }

  /** Chưa có token Google: báo đồng bộ thất bại, không tạo link họp giả */
  private buildNotConfiguredResult(
    payload: CalendarExternalSyncEventPayload,
    calendarId: string,
  ): CalendarExternalBindingRecord {
    return {
      provider: this.provider,
      calendarId,
      externalEventId: payload.existingBinding?.externalEventId || `gcal_failed_${payload.eventId}`,
      etag: payload.existingBinding?.etag ?? null,
      externalUrl: payload.existingBinding?.externalUrl ?? null,
      conferenceUrl: payload.meetingUrl ?? payload.existingBinding?.conferenceUrl ?? null,
      lastSyncedAt: new Date().toISOString(),
      syncStatus: 'FAILED',
      lastError: 'Google Calendar is not configured: missing access token',
    };
  }

  /** Gọi Google tạo hoặc sửa sự kiện, xin link Meet nếu chưa có; lỗi thì trả trạng thái FAILED */
  private async executeGoogleApiUpsert(
    payload: CalendarExternalSyncEventPayload,
    calendarId: string,
    accessToken: string,
  ): Promise<CalendarExternalBindingRecord> {
    const baseUrl = this.resolveBaseUrl(payload.apiBaseUrlOverride);
    const existingId = payload.existingBinding?.externalEventId;
    const isUpdate = Boolean(existingId && !existingId.startsWith('gcal_'));
    const encodedCal = encodeURIComponent(calendarId);
    const url = isUpdate
      ? `${baseUrl}/calendars/${encodedCal}/events/${encodeURIComponent(existingId!)}?conferenceDataVersion=1`
      : `${baseUrl}/calendars/${encodedCal}/events?conferenceDataVersion=1`;

    const body: Record<string, unknown> = {
      summary: payload.title,
      ...(payload.description ? { description: payload.description } : {}),
      ...(payload.location ? { location: payload.location } : {}),
      start: payload.isAllDay
        ? { date: payload.startAt.toISOString().slice(0, 10) }
        : { dateTime: payload.startAt.toISOString(), timeZone: payload.timezone || 'UTC' },
      end: payload.isAllDay
        ? { date: payload.endAt.toISOString().slice(0, 10) }
        : { dateTime: payload.endAt.toISOString(), timeZone: payload.timezone || 'UTC' },
    };
    const recurrence = buildRfc5545Rrule(payload.recurrenceRule);
    if (recurrence) {
      body.recurrence = recurrence;
    }
    if (!payload.meetingUrl) {
      body.conferenceData = {
        createRequest: {
          requestId: `${payload.eventCode}-${randomUUID().slice(0, 8)}`,
          conferenceSolutionKey: { type: 'hangoutsMeet' },
        },
      };
    }

    try {
      const res = await requestCalendarJson(
        this.httpClient,
        'calendar-google',
        isUpdate ? 'PATCH' : 'POST',
        url,
        {
          headers: {
            authorization: `Bearer ${accessToken}`,
            'content-type': 'application/json',
          },
          body,
          timeoutMs: this.resolveTimeoutMs(),
        },
      );
      if (!res.ok) {
        return {
          provider: this.provider,
          calendarId,
          externalEventId: existingId || `gcal_failed_${payload.eventId}`,
          etag: payload.existingBinding?.etag ?? null,
          externalUrl: payload.existingBinding?.externalUrl ?? null,
          conferenceUrl: payload.meetingUrl ?? payload.existingBinding?.conferenceUrl ?? null,
          lastSyncedAt: new Date().toISOString(),
          syncStatus: 'FAILED',
          lastError: `Google Calendar HTTP ${res.status}: ${res.bodyText.slice(0, 240)}`,
        };
      }
      const data = res.json ?? {};
      const externalEventId =
        typeof data.id === 'string' && data.id.trim()
          ? data.id.trim()
          : existingId || `gcal_${payload.eventId}`;
      const hangoutLink = typeof data.hangoutLink === 'string' ? data.hangoutLink : null;
      let conferenceUrl = payload.meetingUrl || hangoutLink;
      if (!conferenceUrl && data.conferenceData && typeof data.conferenceData === 'object') {
        const entryPoints = (data.conferenceData as { entryPoints?: Array<{ uri?: string }> })
          .entryPoints;
        const firstUri = entryPoints?.find((ep) => typeof ep.uri === 'string' && ep.uri)?.uri;
        if (firstUri) conferenceUrl = firstUri;
      }

      return {
        provider: this.provider,
        calendarId,
        externalEventId,
        etag: typeof data.etag === 'string' ? data.etag : null,
        externalUrl: typeof data.htmlLink === 'string' ? data.htmlLink : null,
        conferenceUrl: conferenceUrl ?? null,
        lastSyncedAt: new Date().toISOString(),
        syncStatus: 'SYNCED',
        lastError: null,
      };
    } catch (error) {
      return {
        provider: this.provider,
        calendarId,
        externalEventId: existingId || `gcal_failed_${payload.eventId}`,
        etag: payload.existingBinding?.etag ?? null,
        externalUrl: payload.existingBinding?.externalUrl ?? null,
        conferenceUrl: payload.meetingUrl ?? payload.existingBinding?.conferenceUrl ?? null,
        lastSyncedAt: new Date().toISOString(),
        syncStatus: 'FAILED',
        lastError: error instanceof Error ? error.message : String(error),
      };
    }
  }

  /** Xóa sự kiện khỏi Google Calendar; Google báo đã không còn thì vẫn tính là hủy xong */
  public async syncEventCancel(
    payload: CalendarExternalSyncEventPayload,
    organizationUnitId?: number | null,
  ): Promise<CalendarExternalBindingRecord> {
    if (!this.isEnabled(organizationUnitId)) {
      throw new BadRequestAppException('calendar.providerDisabled', [], {
        provider: this.provider,
      });
    }
    const calendarId =
      payload.calendarIdOverride?.trim() ||
      payload.existingBinding?.calendarId ||
      this.getDefaultCalendarId(organizationUnitId);
    const accessToken = this.resolveAccessToken(payload.accessToken, organizationUnitId);
    const existingId = payload.existingBinding?.externalEventId;

    if (accessToken && existingId && !existingId.startsWith('gcal_')) {
      const baseUrl = this.resolveBaseUrl(payload.apiBaseUrlOverride);
      const url = `${baseUrl}/calendars/${encodeURIComponent(calendarId)}/events/${encodeURIComponent(existingId)}`;
      try {
        const res = await requestCalendarJson(this.httpClient, 'calendar-google', 'DELETE', url, {
          headers: { authorization: `Bearer ${accessToken}` },
          timeoutMs: this.resolveTimeoutMs(),
        });
        if (res.ok || res.status === 404 || res.status === 410) {
          return {
            provider: this.provider,
            calendarId,
            externalEventId: existingId,
            etag: payload.existingBinding?.etag ?? null,
            externalUrl: payload.existingBinding?.externalUrl ?? null,
            conferenceUrl: payload.existingBinding?.conferenceUrl ?? null,
            lastSyncedAt: new Date().toISOString(),
            syncStatus: 'CANCELLED',
            lastError: null,
          };
        }
        return {
          provider: this.provider,
          calendarId,
          externalEventId: existingId,
          etag: payload.existingBinding?.etag ?? null,
          externalUrl: payload.existingBinding?.externalUrl ?? null,
          conferenceUrl: payload.existingBinding?.conferenceUrl ?? null,
          lastSyncedAt: new Date().toISOString(),
          syncStatus: 'FAILED',
          lastError: `Google Calendar DELETE HTTP ${res.status}: ${res.bodyText.slice(0, 240)}`,
        };
      } catch (error) {
        return {
          provider: this.provider,
          calendarId,
          externalEventId: existingId,
          etag: payload.existingBinding?.etag ?? null,
          externalUrl: payload.existingBinding?.externalUrl ?? null,
          conferenceUrl: payload.existingBinding?.conferenceUrl ?? null,
          lastSyncedAt: new Date().toISOString(),
          syncStatus: 'FAILED',
          lastError: error instanceof Error ? error.message : String(error),
        };
      }
    }

    // Có token mà tới đây là sự kiện chưa từng được tạo trên Google, nên không có gì để xóa
    const binding = this.buildNotConfiguredResult(payload, calendarId);
    return accessToken ? { ...binding, syncStatus: 'CANCELLED', lastError: null } : binding;
  }

  /** Lấy sự kiện Google Calendar theo khoảng thời gian; thiếu token hoặc Google báo lỗi thì trả rỗng, mất mạng thì ném lỗi */
  public async listEventsDelta(
    options: CalendarPullDeltaOptions,
  ): Promise<readonly CalendarInboundExternalEventPayload[]> {
    const accessToken = this.resolveAccessToken(options.accessToken, options.organizationUnitId);
    if (!accessToken) return [];
    const calendarId =
      options.calendarId?.trim() || this.getDefaultCalendarId(options.organizationUnitId);
    const baseUrl = this.resolveBaseUrl(options.apiBaseUrlOverride);
    const params = new URLSearchParams({
      timeMin: options.timeMin.toISOString(),
      timeMax: options.timeMax.toISOString(),
      singleEvents: 'true',
      orderBy: 'startTime',
    });
    const res = await requestCalendarJson(
      this.httpClient,
      'calendar-google',
      'GET',
      `${baseUrl}/calendars/${encodeURIComponent(calendarId)}/events?${params.toString()}`,
      {
        headers: { authorization: `Bearer ${accessToken}` },
        timeoutMs: this.resolveTimeoutMs(),
      },
    );
    if (!res.ok || !res.json || !Array.isArray(res.json.items)) {
      return [];
    }
    return (res.json.items as Array<Record<string, unknown>>)
      .filter((item) => typeof item.id === 'string' && item.id.trim().length > 0)
      .map((item) => {
        const startObj = item.start as { dateTime?: string; date?: string } | undefined;
        const endObj = item.end as { dateTime?: string; date?: string } | undefined;
        const rawStatus = String(item.status ?? 'confirmed').toUpperCase();
        const status: 'CONFIRMED' | 'TENTATIVE' | 'CANCELLED' =
          rawStatus === 'CANCELLED'
            ? 'CANCELLED'
            : rawStatus === 'TENTATIVE'
              ? 'TENTATIVE'
              : 'CONFIRMED';
        return {
          externalEventId: String(item.id),
          calendarId,
          ...(typeof item.summary === 'string' ? { title: item.summary } : {}),
          description: typeof item.description === 'string' ? item.description : null,
          ...(startObj?.dateTime || startObj?.date
            ? { startAt: startObj.dateTime ?? startObj.date }
            : {}),
          ...(endObj?.dateTime || endObj?.date ? { endAt: endObj.dateTime ?? endObj.date } : {}),
          location: typeof item.location === 'string' ? item.location : null,
          status,
          etag: typeof item.etag === 'string' ? item.etag : null,
        };
      });
  }

  /** Trả về nhãn cho biết thay đổi lịch này đến từ đồng bộ Google */
  public resolveChangeSource(): CalendarChangeSource {
    return CALENDAR_CHANGE_SOURCE.GOOGLE_SYNC;
  }
}

export class MicrosoftCalendarProviderAdapter implements ICalendarExternalProviderAdapter {
  public readonly provider = CALENDAR_EXTERNAL_PROVIDER.MICROSOFT;
  public readonly displayName = 'Microsoft 365 / Outlook Calendar Adapter (Graph API)';

  constructor(
    private readonly config?: CoreConfigService | null,
    private readonly httpClient?: HttpClientContract | null,
  ) {}

  /** Kiểm tra tính năng đồng bộ lịch Microsoft có đang bật không */
  public isEnabled(_organizationUnitId?: number | null): boolean {
    return defaultFeatureFlagRegistry.isEnabled(CALENDAR_FEATURE_FLAGS.MICROSOFT_SYNC_ENABLED);
  }

  /** Lấy lịch Microsoft mặc định theo cài đặt của đơn vị, không cài thì dùng lịch chính */
  public getDefaultCalendarId(organizationUnitId?: number | null): string {
    return (
      defaultSettingRegistry.getString(
        CALENDAR_SETTING_KEYS.MICROSOFT_CALENDAR_ID,
        { organizationUnitId: organizationUnitId ?? null },
        'primary',
      ) || 'primary'
    );
  }

  /** Lấy token gọi Microsoft: ưu tiên token truyền vào, rồi cài đặt của đơn vị, rồi cấu hình hệ thống */
  private resolveAccessToken(
    payloadToken?: string | null,
    organizationUnitId?: number | null,
  ): string {
    if (payloadToken && payloadToken.trim()) return payloadToken.trim();
    const settingToken = defaultSettingRegistry.getString(
      'calendar.microsoft.access_token',
      { organizationUnitId: organizationUnitId ?? null },
      '',
    );
    if (settingToken.trim()) return settingToken.trim();
    return this.config?.integrations.calendar.microsoftAccessToken ?? '';
  }

  /** Lấy địa chỉ API của Microsoft: ưu tiên địa chỉ truyền vào, rồi cấu hình, rồi địa chỉ chuẩn */
  private resolveBaseUrl(override?: string | null): string {
    if (override && override.trim()) return override.trim().replace(/\/+$/, '');
    return (
      this.config?.integrations.calendar.microsoftGraphBaseUrl || 'https://graph.microsoft.com/v1.0'
    );
  }

  /** Lấy thời gian chờ tối đa khi gọi lịch Microsoft, mặc định 10 giây */
  private resolveTimeoutMs(): number {
    return this.config?.integrations.calendar.timeoutMs ?? 10_000;
  }

  /** Trả về trạng thái kết nối lịch Microsoft: bật hay tắt, lịch mặc định và các việc làm được */
  public getStatus(organizationUnitId?: number | null): CalendarProviderStatusView {
    return {
      provider: this.provider,
      displayName: this.displayName,
      enabled: this.isEnabled(organizationUnitId),
      defaultCalendarId: this.getDefaultCalendarId(organizationUnitId),
      autoSyncOnChange: defaultSettingRegistry.getBoolean(
        CALENDAR_SETTING_KEYS.AUTO_SYNC_ON_CHANGE,
        { organizationUnitId: organizationUnitId ?? null },
        true,
      ),
      capabilities: [
        'UPSERT_EVENT',
        'CANCEL_EVENT',
        'PULL_DELTA_EVENTS',
        'RECURRING_PATTERN',
        'TEAMS_MEETING_LINK',
        'INBOUND_WEBHOOK',
      ],
    };
  }

  /** Đẩy sự kiện lên lịch Microsoft; chưa có token thì trả trạng thái FAILED */
  public async syncEventUpsert(
    payload: CalendarExternalSyncEventPayload,
    organizationUnitId?: number | null,
  ): Promise<CalendarExternalBindingRecord> {
    if (!this.isEnabled(organizationUnitId)) {
      throw new BadRequestAppException('calendar.providerDisabled', [], {
        provider: this.provider,
      });
    }
    const calendarId =
      payload.calendarIdOverride?.trim() ||
      payload.existingBinding?.calendarId ||
      this.getDefaultCalendarId(organizationUnitId);

    const accessToken = this.resolveAccessToken(payload.accessToken, organizationUnitId);
    if (accessToken) {
      return this.executeMicrosoftGraphUpsert(payload, calendarId, accessToken);
    }

    return this.buildNotConfiguredResult(payload, calendarId);
  }

  /** Chưa có token Microsoft: báo đồng bộ thất bại, không tạo link họp giả */
  private buildNotConfiguredResult(
    payload: CalendarExternalSyncEventPayload,
    calendarId: string,
  ): CalendarExternalBindingRecord {
    return {
      provider: this.provider,
      calendarId,
      externalEventId:
        payload.existingBinding?.externalEventId || `msgraph_failed_${payload.eventId}`,
      etag: payload.existingBinding?.etag ?? null,
      externalUrl: payload.existingBinding?.externalUrl ?? null,
      conferenceUrl: payload.meetingUrl ?? payload.existingBinding?.conferenceUrl ?? null,
      lastSyncedAt: new Date().toISOString(),
      syncStatus: 'FAILED',
      lastError: 'Microsoft Calendar is not configured: missing access token',
    };
  }

  /** Gọi Microsoft tạo hoặc sửa sự kiện, xin link Teams nếu chưa có; lỗi thì trả trạng thái FAILED */
  private async executeMicrosoftGraphUpsert(
    payload: CalendarExternalSyncEventPayload,
    calendarId: string,
    accessToken: string,
  ): Promise<CalendarExternalBindingRecord> {
    const baseUrl = this.resolveBaseUrl(payload.apiBaseUrlOverride);
    const existingId = payload.existingBinding?.externalEventId;
    const isUpdate = Boolean(existingId && !existingId.startsWith('msgraph_'));
    const collectionPath =
      calendarId === 'primary'
        ? `${baseUrl}/me/events`
        : `${baseUrl}/me/calendars/${encodeURIComponent(calendarId)}/events`;
    const url = isUpdate ? `${collectionPath}/${encodeURIComponent(existingId!)}` : collectionPath;

    const tz = payload.timezone || 'UTC';
    const body: Record<string, unknown> = {
      subject: payload.title,
      body: { contentType: 'text', content: payload.description ?? '' },
      start: { dateTime: payload.startAt.toISOString(), timeZone: tz },
      end: { dateTime: payload.endAt.toISOString(), timeZone: tz },
      isAllDay: payload.isAllDay,
      ...(payload.location ? { location: { displayName: payload.location } } : {}),
      isOnlineMeeting: !payload.meetingUrl,
      ...(!payload.meetingUrl ? { onlineMeetingProvider: 'teamsForBusiness' } : {}),
    };
    const recurrence = buildMsGraphRecurrence(payload.recurrenceRule, payload.startAt);
    if (recurrence) {
      body.recurrence = recurrence;
    }

    try {
      const res = await requestCalendarJson(
        this.httpClient,
        'calendar-microsoft',
        isUpdate ? 'PATCH' : 'POST',
        url,
        {
          headers: {
            authorization: `Bearer ${accessToken}`,
            'content-type': 'application/json',
          },
          body,
          timeoutMs: this.resolveTimeoutMs(),
        },
      );
      if (!res.ok) {
        return {
          provider: this.provider,
          calendarId,
          externalEventId: existingId || `msgraph_failed_${payload.eventId}`,
          etag: payload.existingBinding?.etag ?? null,
          externalUrl: payload.existingBinding?.externalUrl ?? null,
          conferenceUrl: payload.meetingUrl ?? payload.existingBinding?.conferenceUrl ?? null,
          lastSyncedAt: new Date().toISOString(),
          syncStatus: 'FAILED',
          lastError: `Microsoft Graph HTTP ${res.status}: ${res.bodyText.slice(0, 240)}`,
        };
      }
      const data = res.json ?? {};
      const externalEventId =
        typeof data.id === 'string' && data.id.trim()
          ? data.id.trim()
          : existingId || `msgraph_${payload.eventId}`;
      const onlineMeeting = data.onlineMeeting as { joinUrl?: string } | undefined;
      const conferenceUrl =
        payload.meetingUrl ||
        (typeof onlineMeeting?.joinUrl === 'string' ? onlineMeeting.joinUrl : null);
      const etag =
        typeof data['@odata.etag'] === 'string'
          ? data['@odata.etag']
          : typeof data.changeKey === 'string'
            ? data.changeKey
            : null;

      return {
        provider: this.provider,
        calendarId,
        externalEventId,
        etag,
        externalUrl: typeof data.webLink === 'string' ? data.webLink : null,
        conferenceUrl,
        lastSyncedAt: new Date().toISOString(),
        syncStatus: 'SYNCED',
        lastError: null,
      };
    } catch (error) {
      return {
        provider: this.provider,
        calendarId,
        externalEventId: existingId || `msgraph_failed_${payload.eventId}`,
        etag: payload.existingBinding?.etag ?? null,
        externalUrl: payload.existingBinding?.externalUrl ?? null,
        conferenceUrl: payload.meetingUrl ?? payload.existingBinding?.conferenceUrl ?? null,
        lastSyncedAt: new Date().toISOString(),
        syncStatus: 'FAILED',
        lastError: error instanceof Error ? error.message : String(error),
      };
    }
  }

  /** Xóa sự kiện khỏi lịch Microsoft; Microsoft báo đã không còn thì vẫn tính là hủy xong */
  public async syncEventCancel(
    payload: CalendarExternalSyncEventPayload,
    organizationUnitId?: number | null,
  ): Promise<CalendarExternalBindingRecord> {
    if (!this.isEnabled(organizationUnitId)) {
      throw new BadRequestAppException('calendar.providerDisabled', [], {
        provider: this.provider,
      });
    }
    const calendarId =
      payload.calendarIdOverride?.trim() ||
      payload.existingBinding?.calendarId ||
      this.getDefaultCalendarId(organizationUnitId);
    const accessToken = this.resolveAccessToken(payload.accessToken, organizationUnitId);
    const existingId = payload.existingBinding?.externalEventId;

    if (accessToken && existingId && !existingId.startsWith('msgraph_')) {
      const baseUrl = this.resolveBaseUrl(payload.apiBaseUrlOverride);
      const collectionPath =
        calendarId === 'primary'
          ? `${baseUrl}/me/events`
          : `${baseUrl}/me/calendars/${encodeURIComponent(calendarId)}/events`;
      try {
        const res = await requestCalendarJson(
          this.httpClient,
          'calendar-microsoft',
          'DELETE',
          `${collectionPath}/${encodeURIComponent(existingId)}`,
          {
            headers: { authorization: `Bearer ${accessToken}` },
            timeoutMs: this.resolveTimeoutMs(),
          },
        );
        if (res.ok || res.status === 404) {
          return {
            provider: this.provider,
            calendarId,
            externalEventId: existingId,
            etag: payload.existingBinding?.etag ?? null,
            externalUrl: payload.existingBinding?.externalUrl ?? null,
            conferenceUrl: payload.existingBinding?.conferenceUrl ?? null,
            lastSyncedAt: new Date().toISOString(),
            syncStatus: 'CANCELLED',
            lastError: null,
          };
        }
        return {
          provider: this.provider,
          calendarId,
          externalEventId: existingId,
          etag: payload.existingBinding?.etag ?? null,
          externalUrl: payload.existingBinding?.externalUrl ?? null,
          conferenceUrl: payload.existingBinding?.conferenceUrl ?? null,
          lastSyncedAt: new Date().toISOString(),
          syncStatus: 'FAILED',
          lastError: `Microsoft Graph DELETE HTTP ${res.status}: ${res.bodyText.slice(0, 240)}`,
        };
      } catch (error) {
        return {
          provider: this.provider,
          calendarId,
          externalEventId: existingId,
          etag: payload.existingBinding?.etag ?? null,
          externalUrl: payload.existingBinding?.externalUrl ?? null,
          conferenceUrl: payload.existingBinding?.conferenceUrl ?? null,
          lastSyncedAt: new Date().toISOString(),
          syncStatus: 'FAILED',
          lastError: error instanceof Error ? error.message : String(error),
        };
      }
    }

    // Có token mà tới đây là sự kiện chưa từng được tạo trên Microsoft, nên không có gì để xóa
    const binding = this.buildNotConfiguredResult(payload, calendarId);
    return accessToken ? { ...binding, syncStatus: 'CANCELLED', lastError: null } : binding;
  }

  /** Lấy sự kiện lịch Microsoft theo khoảng thời gian; thiếu token hoặc Microsoft báo lỗi thì trả rỗng, mất mạng thì ném lỗi */
  public async listEventsDelta(
    options: CalendarPullDeltaOptions,
  ): Promise<readonly CalendarInboundExternalEventPayload[]> {
    const accessToken = this.resolveAccessToken(options.accessToken, options.organizationUnitId);
    if (!accessToken) return [];
    const calendarId =
      options.calendarId?.trim() || this.getDefaultCalendarId(options.organizationUnitId);
    const baseUrl = this.resolveBaseUrl(options.apiBaseUrlOverride);
    const params = new URLSearchParams({
      startDateTime: options.timeMin.toISOString(),
      endDateTime: options.timeMax.toISOString(),
    });
    const path =
      calendarId === 'primary'
        ? `${baseUrl}/me/calendarView?${params.toString()}`
        : `${baseUrl}/me/calendars/${encodeURIComponent(calendarId)}/calendarView?${params.toString()}`;

    const res = await requestCalendarJson(this.httpClient, 'calendar-microsoft', 'GET', path, {
      headers: { authorization: `Bearer ${accessToken}` },
      timeoutMs: this.resolveTimeoutMs(),
    });
    if (!res.ok || !res.json || !Array.isArray(res.json.value)) {
      return [];
    }
    return (res.json.value as Array<Record<string, unknown>>)
      .filter((item) => typeof item.id === 'string' && item.id.trim().length > 0)
      .map((item) => {
        const startObj = item.start as { dateTime?: string } | undefined;
        const endObj = item.end as { dateTime?: string } | undefined;
        const locObj = item.location as { displayName?: string } | undefined;
        const bodyObj = item.body as { content?: string } | undefined;
        const status: 'CONFIRMED' | 'TENTATIVE' | 'CANCELLED' =
          item.isCancelled === true ? 'CANCELLED' : 'CONFIRMED';
        return {
          externalEventId: String(item.id),
          calendarId,
          ...(typeof item.subject === 'string' ? { title: item.subject } : {}),
          description: typeof bodyObj?.content === 'string' ? bodyObj.content : null,
          ...(startObj?.dateTime ? { startAt: startObj.dateTime } : {}),
          ...(endObj?.dateTime ? { endAt: endObj.dateTime } : {}),
          location: typeof locObj?.displayName === 'string' ? locObj.displayName : null,
          status,
          etag: typeof item['@odata.etag'] === 'string' ? item['@odata.etag'] : null,
        };
      });
  }

  /** Trả về nhãn cho biết thay đổi lịch này đến từ đồng bộ Microsoft */
  public resolveChangeSource(): CalendarChangeSource {
    return CALENDAR_CHANGE_SOURCE.MICROSOFT_SYNC;
  }
}

export class CalendarProviderAdapterRegistry {
  private readonly adapters = new Map<CalendarExternalProvider, ICalendarExternalProviderAdapter>();

  constructor(config?: CoreConfigService | null, httpClient?: HttpClientContract | null) {
    this.register(new GoogleCalendarProviderAdapter(config, httpClient));
    this.register(new MicrosoftCalendarProviderAdapter(config, httpClient));
  }

  /** Thêm một nhà cung cấp lịch (Google, Microsoft…) vào danh sách dùng được */
  public register(adapter: ICalendarExternalProviderAdapter): void {
    this.adapters.set(adapter.provider, adapter);
  }

  /** Lấy bộ kết nối của nhà cung cấp lịch theo tên; chưa đăng ký thì báo lỗi */
  public getAdapter(provider: CalendarExternalProvider): ICalendarExternalProviderAdapter {
    const normalized = String(provider).trim().toUpperCase() as CalendarExternalProvider;
    const found = this.adapters.get(normalized);
    if (!found) {
      throw new BadRequestAppException('calendar.providerDisabled', [], { provider });
    }
    return found;
  }

  /** Liệt kê trạng thái kết nối của mọi nhà cung cấp lịch theo cài đặt của đơn vị */
  public listStatuses(organizationUnitId?: number | null): CalendarProviderStatusView[] {
    return [...this.adapters.values()].map((a) => a.getStatus(organizationUnitId));
  }
}
