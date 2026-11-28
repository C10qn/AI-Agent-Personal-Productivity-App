/**
 * TypeScript declaration for the platform-specific calendar sync module.
 * Metro resolves calendarSync.native.ts on iOS/Android and calendarSync.web.ts
 * in browsers; keeping this as a declaration file avoids a runtime fallback
 * that could accidentally route native builds to the web no-op.
 */
export type CalendarSyncOutcome = {
  imported: number;
  synced: number;
  failed: number;
} & (
  | { supported: true }
  | { supported: false }
);

export declare function syncDeviceCalendar(accessToken: string): Promise<CalendarSyncOutcome>;
