const CLINIC_TIMEZONE = 'Asia/Kolkata';

/**
 * Returns today's YYYY-MM-DD date string in IST (Asia/Kolkata), matching backend scheduling.
 */
export function getClinicTodayDate(date: Date = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: CLINIC_TIMEZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(date);
}

/**
 * Adds whole days to a YYYY-MM-DD string safely without timezone drift.
 */
export function addDaysYmd(ymd: string, days: number): string {
  const [y, m, d] = ymd.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + days));
  return dt.toISOString().split('T')[0];
}

/**
 * Formats a YYYY-MM-DD date into a human-friendly badge label ("Today", "Tomorrow", or "22 Dec").
 */
export function formatAppointmentDateLabel(slotDate?: string | null, todayStr: string = getClinicTodayDate()): string {
  if (!slotDate) return 'Upcoming';
  if (slotDate === todayStr) return 'Today';
  if (slotDate === addDaysYmd(todayStr, 1)) return 'Tomorrow';
  const [y, m, d] = slotDate.split('-').map(Number);
  if (!y || !m || !d) return slotDate;
  const utc = new Date(Date.UTC(y, m - 1, d));
  return utc.toLocaleDateString('en-IN', {
    timeZone: 'UTC',
    day: 'numeric',
    month: 'short',
  });
}

/**
 * Formats a YYYY-MM-DD string with weekday and month, e.g., "Tue, 22 Dec".
 */
export function formatReadableDate(slotDate?: string | null): string {
  if (!slotDate) return '';
  const [y, m, d] = slotDate.split('-').map(Number);
  if (!y || !m || !d) return slotDate;
  const utc = new Date(Date.UTC(y, m - 1, d));
  return utc.toLocaleDateString('en-IN', {
    timeZone: 'UTC',
    weekday: 'short',
    day: 'numeric',
    month: 'short',
  });
}
