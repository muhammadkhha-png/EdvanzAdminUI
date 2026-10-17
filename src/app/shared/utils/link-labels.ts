import { PillTone } from '../ui/status-pill.component';

/**
 * Plain-English labels for the link lifecycle shown in the account panels (2026-10-15).
 * One place, so the Parent and Student account panels never word a state two ways.
 */
export function linkStatusLabel(status: string, isFollowing?: boolean): { label: string; tone: PillTone } {
  switch (status) {
    case 'Active':
      return isFollowing === false
        ? { label: 'Linked — not visible', tone: 'risk' }
        : { label: 'Following', tone: 'live' };
    case 'Pending': return { label: 'Waiting for the teacher', tone: 'risk' };
    case 'Rejected': return { label: 'Refused by the teacher', tone: 'gone' };
    case 'RemovedByTeacher': return { label: 'Removed by the teacher', tone: 'gone' };
    case 'CancelledByParent': return { label: 'Cancelled by the parent', tone: 'quiet' };
    case 'CancelledByStudent': return { label: 'Cancelled by the student', tone: 'quiet' };
    case 'Unlinked': return { label: 'Ended', tone: 'quiet' };
    default: return { label: status, tone: 'quiet' };
  }
}

export const LINK_ORIGIN_LABELS: Partial<Record<string, string>> = {
  RosterPhone: 'Phone on the student list',
  TeacherApproved: 'Approved by the teacher',
  PortalGrant: 'From the parent page',
  LegacyConversion: 'Converted from an old link',
  LegacyInstantLink: 'Old instant link',
};

export const FOLLOW_ROUTE_LABELS: Partial<Record<string, string>> = {
  App: 'Parent app',
  Portal: 'Parent page (no account)',
  StudentAccount: "Through the child's own account",
};
