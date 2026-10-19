import type { BadgeVariant } from '@/components/ui';
import type { Branch } from '@/lib/branch';

import type { StaffStatus } from './types';

export const STAFF_STATUS_BADGE: Record<StaffStatus, { variant: BadgeVariant; label: string }> = {
  ACTIVE: { variant: 'active', label: 'Active' },
  INVITED: { variant: 'pending', label: 'Invited' },
  INACTIVE: { variant: 'neutral', label: 'Inactive' },
};

/** "Colombo 03, Kandy", or "All branches" for [] (owners). */
export function branchNames(branchIds: readonly string[], branches: readonly Branch[]): string {
  if (branchIds.length === 0) return 'All branches';
  return branchIds
    .map((id) => branches.find((b) => b.id === id)?.name ?? 'Unknown branch')
    .join(', ');
}

/** "0771234567" / "+94 77 123 4567" → "+94771234567" (E.164). */
export function normalizeSriLankanPhone(raw: string): string {
  const digits = raw.replace(/[\s-]/g, '');
  if (digits.startsWith('0')) return `+94${digits.slice(1)}`;
  if (digits.startsWith('94')) return `+${digits}`;
  return digits;
}

export const SRI_LANKAN_PHONE = /^\+94\d{9}$/;
