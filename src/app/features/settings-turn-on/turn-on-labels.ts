import { TurnOnReasonKey, TurnOnSettingKey } from '../../shared/utils/api-feature-keys';

/** The three settings, and what a teacher sees once each one is on. */
export const TURN_ON_SETTINGS: Record<TurnOnSettingKey, { label: string; ar: string; effect: string }> = {
  homework: { label: 'Homework', ar: 'الواجب', effect: 'Take attendance also asks who did the homework.' },
  recitation: { label: 'Recitation', ar: 'التسميع', effect: 'Take attendance also asks how each student recited.' },
  attendanceMessages: {
    label: 'Attendance messages',
    ar: 'رسايل الحضور',
    effect: 'The teacher can pick a ready message for a student while taking attendance. Nothing is sent by itself.',
  },
};

/** Why a setting was left alone, as a sentence about the teacher. */
const REASONS: Record<string, string> = {
  alreadyOn: 'Already on',
  usedThenTurnedOff: 'They used it before and turned it off themselves',
  turnedOffAfterTool: 'We turned it on for them before and they turned it off',
  studentsOrParentsWouldSee: 'Their students or parents would start to see the marks',
  notInPlan: 'Their plan does not include messages to the people they chose',
  noRecipientOn: 'They have not chosen who gets the messages (student or parent), so turning it on would change nothing',
  alreadyReverted: 'Already taken back before',
  alreadyOff: 'Already back to how it was',
  usedSince: 'They have used it since the run',
  settingsSavedSince: 'They saved their settings after the run, so they saw it on and kept it',
} satisfies Record<TurnOnReasonKey, string>;

export function settingLabel(key: string): string {
  return TURN_ON_SETTINGS[key as TurnOnSettingKey]?.label ?? 'Another setting';
}

export function reasonLabel(key: string): string {
  return REASONS[key] ?? 'Left alone for a reason this page does not know yet';
}

export function count(n: number, one: string, many = `${one}s`): string {
  return `${n.toLocaleString('en-US')} ${n === 1 ? one : many}`;
}

/** "Homework for 3 accounts, Recitation for 1 account". */
export function changedSentence(changed: Record<string, number>): string {
  return Object.entries(changed).map(([k, n]) => `${settingLabel(k)} for ${count(n, 'account')}`).join(', ');
}
