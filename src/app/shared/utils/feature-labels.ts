/**
 * How each feature is named on screen.
 *
 * The enum names are wire values and several of them are not what anyone says out
 * loud — "ExamsHomework", "ParentPortal". One map, used everywhere, so the same
 * feature cannot be called two different things on two different screens.
 *
 * "Sessions" is rendered as **Classes**: a tutor schedules classes, and "session"
 * is our word, not theirs.
 */
export const FEATURE_LABELS: Record<string, string> = {
  Students: 'Students',
  Sessions: 'Classes',
  Attendance: 'Attendance',
  Payments: 'Payments',
  EventPayments: 'Event payments',
  Videos: 'Videos',
  OnlineExams: 'Online exams',
  ExamsHomework: 'Exams & homework',
  Messaging: 'Messaging',
  ParentPortal: 'Parent portal',
  // In-app one-way messages to students (added 2026-09-28) — distinct from the WhatsApp "Messaging".
  Announcements: 'Messages to students',
};

/** How often the account is worked. */
export const CADENCE_LABELS: Record<string, string> = {
  Daily: 'Daily',
  MostDays: 'Most days',
  Weekly: 'Weekly',
  Rarely: 'Rarely',
  Dormant: 'Stopped',
  Never: 'Never used it',
};

/** Who does the work on the account. */
export const OPERATOR_LABELS: Record<string, string> = {
  TeacherOnly: 'Teacher only',
  AssistantsOnly: 'Assistants only',
  TeacherAndAssistants: 'Teacher + assistants',
  Nobody: 'Nobody',
};

/** Screen usage: the bucket holding a screen's median visit length. */
export const MEDIAN_TIME_LABELS: Record<string, string> = {
  lt5s: '<5 s',
  '5to30s': '5–30 s',
  '30sTo2m': '30 s–2 min',
  '2to10m': '2–10 min',
  gt10m: '≥10 min',
};

/** Feature Advisor suggestions (wire names from api/advisor/*), as the teacher reads them. */
export const ADVISOR_FEATURE_LABELS: Record<string, string> = {
  collect: 'Collect fees',
  homeworkTracking: 'Homework & recitation in the register',
  inviteStudents: 'Students on the app',
  parentFollowUp: 'Parents follow their child',
  absentParents: 'Tell parents about absences',
  paperExams: 'Paper exams',
  onlineExams: 'Online exams',
  videos: 'Videos',
  messages: 'Messages to students',
  extras: 'Books & fees',
  addAssistant: 'Add an assistant',
  assistantGroups: 'Assistant per Session',
  perClassAbsence: 'Per-class absence rule',
  statistics: 'Statistics',
  videoExpiry: 'Video end date',
  exclusions: 'Exclude students',
  studentCards: 'Student cards',
};

/** Screen usage: who was on the phone. */
export const USAGE_ROLE_LABELS: Record<string, string> = {
  Teacher: 'Teachers',
  Assistant: 'Assistants',
  Center: 'Centres',
  CenterAssistant: 'Centre assistants',
};
