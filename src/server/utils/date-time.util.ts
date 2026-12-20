const CLINIC_TIMEZONE = 'Asia/Kolkata';

/**
 * Returns today's date in YYYY-MM-DD format in the clinic network's timezone (IST).
 */
export function getClinicTodayDateString(date: Date = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: CLINIC_TIMEZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(date);
}

/**
 * Returns current local time in HH:MM (24-hour) format in the clinic network's timezone (IST).
 */
export function getClinicCurrentTimeString(date: Date = new Date()): string {
  return new Intl.DateTimeFormat('en-GB', {
    timeZone: CLINIC_TIMEZONE,
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(date);
}

/**
 * Returns true if the slot (slotDate YYYY-MM-DD, startTime HH:MM) is strictly in the future.
 */
export function isSlotInFuture(slotDate: string, startTime: string, now: Date = new Date()): boolean {
  const today = getClinicTodayDateString(now);
  if (slotDate > today) return true;
  if (slotDate < today) return false;
  const currentTime = getClinicCurrentTimeString(now);
  return startTime > currentTime;
}

/**
 * Parses a slot date + HH:MM time in IST (+05:30) into a UTC timestamp in ms.
 */
export function parseClinicSlotTimestamp(slotDate: string, startTime: string): number {
  const normalizedTime = startTime.length === 5 ? `${startTime}:00` : startTime;
  return new Date(`${slotDate}T${normalizedTime}+05:30`).getTime();
}
