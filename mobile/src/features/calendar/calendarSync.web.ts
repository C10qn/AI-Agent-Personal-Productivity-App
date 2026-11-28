/**
 * Browser-safe boundary for native calendar access. The web app keeps showing
 * app schedule data from Supabase but cannot access a device calendar.
 */
export type CalendarSyncOutcome = { supported: false; imported: 0; synced: 0; failed: 0 };

export async function syncDeviceCalendar(_accessToken: string): Promise<CalendarSyncOutcome> {
  return { supported: false, imported: 0, synced: 0, failed: 0 };
}
