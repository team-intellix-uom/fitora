/**
 * Group classes domain types. CONTRACT: mirror docs/api/classes.md.
 * Shared building blocks (UUID, PageResponse, PageParams) live in @/lib/api/types.
 * Business dates are "YYYY-MM-DD" and times "HH:mm" (Asia/Colombo wall clock).
 */
import type { PageParams, UUID } from '@/lib/api/types';

export const CLASS_COLORS = ['BRAND', 'INFO', 'SUCCESS', 'WARNING', 'DANGER', 'NEUTRAL'] as const;
export type ClassColor = (typeof CLASS_COLORS)[number];

export const RECURRENCES = ['WEEKLY', 'ONCE'] as const;
export type Recurrence = (typeof RECURRENCES)[number];

export const SESSION_STATUSES = ['SCHEDULED', 'CANCELLED', 'COMPLETED'] as const;
export type SessionStatus = (typeof SESSION_STATUSES)[number];

export const BOOKING_STATUSES = [
  'BOOKED',
  'WAITLISTED',
  'CANCELLED',
  'ATTENDED',
  'NO_SHOW',
] as const;
export type BookingStatus = (typeof BOOKING_STATUSES)[number];

export const ATTENDANCE_STATUSES = ['ATTENDED', 'NO_SHOW'] as const;
export type AttendanceStatus = (typeof ATTENDANCE_STATUSES)[number];

/** Member 3's MembershipValidationApi reason codes (Module 5, M3-3 contract). */
export const MEMBERSHIP_REASON_CODES = [
  'NO_MEMBERSHIP',
  'NOT_STARTED',
  'EXPIRED',
  'FROZEN',
  'CANCELLED',
  'BRANCH_NOT_ALLOWED',
  'OUTSIDE_ALLOWED_TIME',
  'MEMBER_ARCHIVED',
] as const;
export type MembershipReasonCode = (typeof MEMBERSHIP_REASON_CODES)[number];

/** Classes-owned code: the active plan's includesClasses flag is false (Module 8 checks it). */
export const CLASSES_NOT_INCLUDED = 'CLASSES_NOT_INCLUDED';

/** Every 422 a booking can fail with for eligibility. */
export const ELIGIBILITY_CODES = [...MEMBERSHIP_REASON_CODES, CLASSES_NOT_INCLUDED] as const;
export type EligibilityCode = (typeof ELIGIBILITY_CODES)[number];

/** ISO weekday: 1 = Monday … 7 = Sunday. */
export type IsoWeekday = 1 | 2 | 3 | 4 | 5 | 6 | 7;

export interface MemberRef {
  id: UUID;
  memberNumber: string;
  fullName: string;
}

// ---------------------------------------------------------------------------
// Settings
// ---------------------------------------------------------------------------

export interface Room {
  id: UUID;
  branchId: UUID;
  branchName: string;
  name: string;
  capacity: number;
  active: boolean;
}

export interface SaveRoomRequest {
  name: string;
  capacity: number;
  active: boolean;
}

export interface ClassType {
  id: UUID;
  name: string;
  description: string | null;
  color: ClassColor;
  defaultDurationMinutes: number;
  defaultCapacity: number;
  active: boolean;
}

export interface SaveClassTypeRequest {
  name: string;
  description: string | null;
  color: ClassColor;
  defaultDurationMinutes: number;
  defaultCapacity: number;
  active: boolean;
}

export interface SettingsListParams extends PageParams {
  search?: string;
  active?: boolean;
}

export interface Instructor {
  id: UUID;
  fullName: string;
}

// ---------------------------------------------------------------------------
// Schedules and sessions
// ---------------------------------------------------------------------------

export interface ClassTypeRef {
  id: UUID;
  name: string;
  color: ClassColor;
}

export interface RoomRef {
  id: UUID;
  name: string;
}

export interface ClassSchedule {
  id: UUID;
  branchId: UUID;
  classType: ClassTypeRef;
  room: RoomRef;
  instructor: Instructor;
  recurrence: Recurrence;
  /** WEEKLY only; [] for ONCE. */
  daysOfWeek: IsoWeekday[];
  /** ONCE: the class date. */
  startDate: string;
  /** WEEKLY only. */
  endDate: string | null;
  startTime: string;
  durationMinutes: number;
  capacity: number;
  sessionCount: number;
}

export interface CreateScheduleRequest {
  classTypeId: UUID;
  roomId: UUID;
  instructorId: UUID;
  recurrence: Recurrence;
  daysOfWeek: IsoWeekday[];
  startDate: string;
  endDate: string | null;
  startTime: string;
  durationMinutes: number;
  capacity: number;
}

export interface ClassSession {
  id: UUID;
  scheduleId: UUID;
  branchId: UUID;
  branchName: string;
  classType: ClassTypeRef;
  room: RoomRef;
  instructor: Instructor;
  date: string;
  startTime: string;
  endTime: string;
  /** UTC instant of date + startTime in Asia/Colombo. */
  startsAt: string;
  capacity: number;
  bookedCount: number;
  spotsLeft: number;
  waitlistCount: number;
  status: SessionStatus;
  cancelReason: string | null;
}

export interface SessionListParams extends PageParams {
  from: string;
  to: string;
  classTypeId?: UUID;
  instructorId?: UUID;
  roomId?: UUID;
  status?: SessionStatus;
  search?: string;
}

export interface CancelSessionRequest {
  reason: string;
}

// ---------------------------------------------------------------------------
// Bookings
// ---------------------------------------------------------------------------

export interface SessionRef {
  id: UUID;
  classTypeName: string;
  date: string;
  startTime: string;
  branchName: string;
  status: SessionStatus;
}

export interface ClassBooking {
  id: UUID;
  session: SessionRef;
  member: MemberRef;
  status: BookingStatus;
  /** 1-based, WAITLISTED only. */
  waitlistPosition: number | null;
  bookedAt: string;
  cancelledAt: string | null;
}

export interface BookMemberRequest {
  memberId: UUID;
}

export interface CancelBookingResult {
  cancelled: ClassBooking;
  /** Waitlist #1 that got the freed spot. */
  promoted: ClassBooking | null;
}

export interface MarkAttendanceRequest {
  status: AttendanceStatus;
}

/** Non-eligibility error codes the UI handles (docs/api/classes.md). */
export const CLASSES_ERROR_CODES = {
  roomNameTaken: 'ROOM_NAME_TAKEN',
  classTypeNameTaken: 'CLASS_TYPE_NAME_TAKEN',
  alreadyBooked: 'ALREADY_BOOKED',
  sessionNotFound: 'SESSION_NOT_FOUND',
} as const;
