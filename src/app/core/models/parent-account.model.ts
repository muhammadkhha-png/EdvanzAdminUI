/**
 * SuperAdmin → Parent accounts (API 2026-10-15): GET api/admin/parent-accounts and
 * GET api/admin/parent-accounts/{parentUserId}. Read-only.
 */
export type ParentAccountState = 'all' | 'following' | 'pendingOnly' | 'noLinks' | 'deactivated';

export interface ParentAccountCounts {
  all: number;
  following: number;
  pendingOnly: number;
  noLinks: number;
  deactivated: number;
}

export interface ParentTeacherChip {
  teacherId: number;
  teacherName: string;
  teacherCode: string;
}

export interface ParentAccountRow {
  /** ParentUser.Id — what the detail route takes. */
  parentUserId: number;
  /** User.Id — what the password reset takes. */
  userId: number;
  fullName: string;
  userName: string | null;
  phone: string | null;
  isVerified: boolean;
  isActive: boolean;
  state: Exclude<ParentAccountState, 'all'>;
  createdAt: string;
  lastLoginAt: string | null;
  lastAppBuild: number | null;
  lastAppPlatform: string | null;
  childrenCount: number;
  followingCount: number;
  pendingCount: number;
  teachers: ParentTeacherChip[];
  teachersMore: number;
}

export interface ParentAccountList {
  totalCount: number;
  page: number;
  pageSize: number;
  counts: ParentAccountCounts;
  data: ParentAccountRow[];
}

export interface ParentLink {
  linkId: number;
  status: string;
  isFollowing: boolean;
  origin: string | null;
  autoApproved: boolean;
  requestedAt: string | null;
  respondedAt: string | null;
  linkedAt: string;
  unlinkedAt: string | null;
  respondedByName: string | null;
  removedByName: string | null;
  teacherId: number;
  teacherName: string;
  teacherCode: string;
  teacherStudentId: number | null;
  studentName: string | null;
  studentCode: string | null;
  sessionName: string | null;
  requestedChildName: string | null;
  requestedStudentCode: string | null;
  viaStudentAccount: boolean;
}

export interface ParentChild {
  childId: number;
  childName: string;
  isActive: boolean;
  linkMethod: 'StudentAccount' | 'ManualProfile' | string;
  createdAt: string;
  links: ParentLink[];
}

export interface ParentPortalFollow {
  accessId: number;
  status: string;
  requestedAt: string;
  lastSeenAt: string | null;
  teacherId: number;
  teacherName: string;
  teacherCode: string;
  teacherStudentId: number;
  studentName: string | null;
  studentCode: string | null;
  sessionName: string | null;
}

export interface ParentAccountDetail {
  profile: ParentAccountRow;
  languagePreference: string | null;
  deactivatedAt: string | null;
  children: ParentChild[];
  portalFollowsByPhone: ParentPortalFollow[];
  /** AdminParentActions__Enabled on the server. Older API builds omit it (treated as off). */
  actionsEnabled?: boolean;
}

/** The three SuperAdmin actions on a parent account (2026-10-17). */
export type ParentAccountAction = 'deactivate' | 'reactivate' | 'endLink';

/** Result of an action: the refreshed account and the server's sentence saying what changed. */
export interface ParentActionResult {
  detail: ParentAccountDetail;
  message: string;
}
