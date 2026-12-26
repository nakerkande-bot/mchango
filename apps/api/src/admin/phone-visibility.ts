import type { StaffMember } from './staff-auth.service.js';
import { SEES_PHONE_NUMBERS } from './staff.guard.js';

/** +243991234567 → +243 99 *** **67 pour les rôles qui n'ont pas besoin du numéro complet. */
export function maskPhone(phone: string): string {
  return phone.length < 8 ? '***' : `${phone.slice(0, 4)} ${phone.slice(4, 6)} *** **${phone.slice(-2)}`;
}

/** Le numéro tel que ce rôle a le droit de le voir. */
export const visiblePhone = (staff: StaffMember, phone: string) =>
  SEES_PHONE_NUMBERS.includes(staff.role) ? phone : maskPhone(phone);
