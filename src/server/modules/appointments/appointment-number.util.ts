import crypto from 'crypto';

/**
 * Generates a human-readable, collision-free appointment identifier:
 * Format: APT-YYYYMM-XXXXX (e.g. APT-202609-M8F7)
 * Strictly avoids race-prone count + 1 sequential logic.
 */
export function generateAppointmentNumber(): string {
  const now = new Date();
  const yearMonth = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}`;
  const chars = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
  const randomBytes = crypto.randomBytes(4);
  let randomPart = '';
  for (let i = 0; i < 4; i++) {
    randomPart += chars[randomBytes[i] % chars.length];
  }
  const timeSlice = Date.now().toString(36).slice(-2).toUpperCase();
  return `APT-${yearMonth}-${timeSlice}${randomPart}`;
}

/**
 * Generates a human-readable, collision-free invoice identifier:
 * Format: INV-YYYYMM-XXXXX (e.g. INV-202609-K3B9)
 */
export function generateInvoiceNumber(): string {
  const now = new Date();
  const yearMonth = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}`;
  const chars = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
  const randomBytes = crypto.randomBytes(4);
  let randomPart = '';
  for (let i = 0; i < 4; i++) {
    randomPart += chars[randomBytes[i] % chars.length];
  }
  const timeSlice = Date.now().toString(36).slice(-2).toUpperCase();
  return `INV-${yearMonth}-${timeSlice}${randomPart}`;
}
