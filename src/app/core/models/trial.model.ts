// ── New trials (GET /api/admin/trials, 2026-12-23) ───────────────────────────

export type TrialFilter = 'all' | 'active' | 'endingSoon' | 'endedNoPlan' | 'neverContacted' | 'converted';

export interface TrialCounts {
  all: number;
  active: number;
  endingSoon: number;
  endedNoPlan: number;
  neverContacted: number;
  converted: number;
}

/** The team's follow-up on one trial. */
export interface TrialContact {
  contacted: boolean;
  contactedAt: string | null;
  note: string | null;
  updatedBy: string | null;
  updatedAt: string | null;
}

export interface TrialRow {
  /** The cursor for reading on (every list except active and endingSoon). */
  trialId: number;
  teacherId: number;
  fullName: string;
  teacherCode: string;
  phoneNumber: string | null;
  /** Governorate wire code, e.g. "Dakahlia". */
  governorate: string | null;
  city: string | null;
  signedUpAt: string;
  trialStart: string;
  /** Calendar day (yyyy-MM-dd): the last day of the trial. */
  trialEndsOn: string;
  daysLeft: number;
  state: 'active' | 'ended' | 'converted';
  groupsCount: number;
  firstGroupName: string | null;
  studentsCount: number;
  firstStudentAt: string | null;
  /** First attendance a person recorded; null = never. */
  firstAttendanceAt: string | null;
  firstPaymentAt: string | null;
  lastUsedAt: string | null;
  appBuild: number | null;
  appPlatform: string | null;
  /** Absent unless another trial has the same name or came from the same phone. */
  possibleRepeat?: { sameName: boolean; sameDevice: boolean; teachers: { teacherId: number; fullName: string }[] };
  contact: TrialContact;
}

export interface TrialList {
  /** Is TeacherTrial__Enabled on? Off = no new trials start; past ones stay listed. */
  enabled: boolean;
  counts: TrialCounts;
  totalCount: number;
  page: number;
  pageSize: number;
  totalPages: number;
  /** Rows remain after the last one sent; right even while rows are being marked. */
  hasMore: boolean;
  items: TrialRow[];
}
