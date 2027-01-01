import type { UUID } from '@/lib/api/types';

/**
 * Training domain types. CONTRACT: mirror docs/api/training.md exactly.
 * Shared building blocks (UUID, PageResponse, PageParams) live in @/lib/api/types.
 */

export const DAYS_OF_WEEK = [
  'MONDAY',
  'TUESDAY',
  'WEDNESDAY',
  'THURSDAY',
  'FRIDAY',
  'SATURDAY',
  'SUNDAY',
] as const;
export type DayOfWeek = (typeof DAYS_OF_WEEK)[number];

export const MEMBER_PT_PACKAGE_STATUSES = ['ACTIVE', 'EXHAUSTED', 'EXPIRED'] as const;
export type MemberPtPackageStatus = (typeof MEMBER_PT_PACKAGE_STATUSES)[number];

export const PT_SESSION_STATUSES = [
  'BOOKED',
  'COMPLETED',
  'CANCELLED',
  'LATE_CANCELLED',
  'NO_SHOW',
] as const;
export type PtSessionStatus = (typeof PT_SESSION_STATUSES)[number];

/** Statuses that use up one session of the package. */
export const CONSUMING_STATUSES = [
  'COMPLETED',
  'NO_SHOW',
  'LATE_CANCELLED',
] as const satisfies readonly PtSessionStatus[];

export const FREE_SLOTS_REASONS = ['ON_LEAVE', 'NO_AVAILABILITY', 'TRAINER_INACTIVE'] as const;
export type FreeSlotsReason = (typeof FREE_SLOTS_REASONS)[number];

/** Error codes the UI maps to messages (docs/api/training.md#error-code-index). */
export const TRAINING_ERROR_CODES = {
  trainerHasBookings: 'TRAINER_HAS_BOOKINGS',
  trainerProfileExists: 'TRAINER_PROFILE_EXISTS',
  trainerUserNotEligible: 'TRAINER_USER_NOT_ELIGIBLE',
  availabilityOverlap: 'AVAILABILITY_OVERLAP',
  outsideOpeningHours: 'OUTSIDE_OPENING_HOURS',
  trainerNotAtBranch: 'TRAINER_NOT_AT_BRANCH',
  leaveOverlap: 'LEAVE_OVERLAP',
  leaveHasBookings: 'LEAVE_HAS_BOOKINGS',
  unsupportedFileType: 'UNSUPPORTED_FILE_TYPE',
  fileTooLarge: 'FILE_TOO_LARGE',
  packageNameTaken: 'PACKAGE_NAME_TAKEN',
  packageArchived: 'PACKAGE_ARCHIVED',
  packageInUse: 'PACKAGE_IN_USE',
  startDateInPast: 'START_DATE_IN_PAST',
  memberArchived: 'MEMBER_ARCHIVED',
  memberNotFound: 'MEMBER_NOT_FOUND',
  trainerSlotTaken: 'TRAINER_SLOT_TAKEN',
  memberSlotTaken: 'MEMBER_SLOT_TAKEN',
  invalidStatusTransition: 'INVALID_STATUS_TRANSITION',
} as const;

// ---------------------------------------------------------------------------
// Trainers
// ---------------------------------------------------------------------------

export interface Qualification {
  name: string;
  issuer: string | null;
  year: number | null;
  /** Business date; null = does not expire. */
  expiryDate: string | null;
}

export interface Trainer {
  /** The trainer's staff user id (auth); also the path id. */
  userId: UUID;
  /** From the staff user (auth); read-only here. */
  name: string;
  email: string | null;
  phone: string | null;
  bio: string | null;
  photoUrl: string | null;
  qualifications: Qualification[];
  specialisations: string[];
  branchIds: UUID[];
  branchNames: string[];
  active: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface TrainerSummary {
  userId: UUID;
  name: string;
  phone: string | null;
  photoUrl: string | null;
  specialisations: string[];
  branchIds: UUID[];
  branchNames: string[];
  active: boolean;
  onLeaveToday: boolean;
}

/** A TRAINER staff user who has no trainer profile yet. */
export interface TrainerCandidate {
  userId: UUID;
  name: string;
  email: string | null;
  phone: string | null;
}

export interface UpdateTrainerRequest {
  bio: string | null;
  qualifications: Qualification[];
  specialisations: string[];
  branchIds: UUID[];
  active: boolean;
}

export interface CreateTrainerRequest extends Omit<UpdateTrainerRequest, 'active'> {
  userId: UUID;
  active?: boolean;
}

export interface TrainerListParams {
  search?: string;
  branchId?: UUID;
  active?: boolean;
  page?: number;
  size?: number;
}

// ---------------------------------------------------------------------------
// Availability and leave
// ---------------------------------------------------------------------------

export interface AvailabilitySlot {
  dayOfWeek: DayOfWeek;
  /** HH:mm, Asia/Colombo. */
  start: string;
  end: string;
  branchId: UUID;
}

export interface OpeningHours {
  branchId: UUID;
  dayOfWeek: DayOfWeek;
  /** HH:mm; a day missing from the list means the branch is closed. */
  open: string;
  close: string;
}

export interface TrainerAvailability {
  trainerId: UUID;
  slots: AvailabilitySlot[];
  /** Opening hours of the trainer's branches, so the editor can check them. */
  openingHours: OpeningHours[];
}

export interface UpdateAvailabilityRequest {
  slots: AvailabilitySlot[];
}

export interface TrainerLeave {
  id: UUID;
  trainerId: UUID;
  fromDate: string;
  toDate: string;
  reason: string;
  createdAt: string;
}

export interface CreateLeaveRequest {
  fromDate: string;
  toDate: string;
  reason: string;
}

// ---------------------------------------------------------------------------
// Packages
// ---------------------------------------------------------------------------

export interface PtPackage {
  id: UUID;
  name: string;
  description: string | null;
  sessionCount: number;
  validityDays: number;
  sessionDurationMinutes: number;
  price: number;
  taxRatePercent: number;
  active: boolean;
  soldCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface PtPackageRequest {
  name: string;
  description: string | null;
  sessionCount: number;
  validityDays: number;
  sessionDurationMinutes: number;
  price: number;
  taxRatePercent: number;
}

export interface PtPackageListParams {
  search?: string;
  /** Default: active only. */
  active?: boolean | 'ALL';
  page?: number;
  size?: number;
}

/** The package as it was when sold; later edits do not change it. */
export interface PtPackageSnapshot {
  packageId: UUID;
  name: string;
  sessionCount: number;
  validityDays: number;
  sessionDurationMinutes: number;
  price: number;
  taxRatePercent: number;
}

export interface MemberRef {
  id: UUID;
  memberNumber: string;
  fullName: string;
}

export interface MemberPtPackage {
  id: UUID;
  member: MemberRef;
  package: PtPackageSnapshot;
  branchId: UUID;
  branchName: string;
  sessionsTotal: number;
  /** COMPLETED + NO_SHOW + LATE_CANCELLED. */
  sessionsUsed: number;
  /** BOOKED sessions not yet completed or marked no-show. */
  upcomingBooked: number;
  /** sessionsTotal − sessionsUsed − upcomingBooked. */
  balance: number;
  validFrom: string;
  validUntil: string;
  status: MemberPtPackageStatus;
  subtotal: number;
  taxAmount: number;
  total: number;
  invoiceId: UUID | null;
  invoiceNumber: string | null;
  soldAt: string;
  soldByName: string;
}

export interface SellPtPackageRequest {
  memberId: UUID;
  packageId: UUID;
  validFrom: string;
}

// ---------------------------------------------------------------------------
// Sessions
// ---------------------------------------------------------------------------

export interface PtSession {
  id: UUID;
  trainerId: UUID;
  trainerName: string;
  member: MemberRef;
  memberPtPackageId: UUID;
  packageName: string;
  branchId: UUID;
  branchName: string;
  startAt: string;
  endAt: string;
  status: PtSessionStatus;
  /** From this instant on, a cancel is a late cancel. */
  lateCancelAt: string;
  cancelReason: string | null;
  cancelledAt: string | null;
  trainerNotes: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface BookSessionRequest {
  memberPtPackageId: UUID;
  trainerId: UUID;
  branchId: UUID;
  startAt: string;
}

export interface RescheduleSessionRequest {
  startAt: string;
  /** Omit to keep the trainer / branch. */
  trainerId?: UUID;
  branchId?: UUID;
}

export interface CancelSessionRequest {
  reason: string;
}

export interface CompleteSessionRequest {
  trainerNotes?: string | null;
}

export interface SessionNotesRequest {
  trainerNotes: string | null;
}

export interface PtSessionListParams {
  trainerId?: UUID;
  memberId?: UUID;
  branchId?: UUID;
  status?: PtSessionStatus;
  from?: string;
  to?: string;
  page?: number;
  size?: number;
}

export interface FreeSlot {
  startAt: string;
  endAt: string;
}

export interface FreeSlots {
  trainerId: UUID;
  date: string;
  branchId: UUID;
  durationMinutes: number;
  slots: FreeSlot[];
  /** Why there are no slots at all; null when the day has availability. */
  reason: FreeSlotsReason | null;
}

export interface FreeSlotsParams {
  date: string;
  duration: number;
  branchId: UUID;
  memberId?: UUID;
  /** Rescheduling: leave this BOOKED session of the trainer out of the busy times. */
  excludeSessionId?: UUID;
}

export interface TrainerCalendar {
  trainerId: UUID;
  from: string;
  to: string;
  sessions: PtSession[];
  availability: AvailabilitySlot[];
  leave: TrainerLeave[];
}
