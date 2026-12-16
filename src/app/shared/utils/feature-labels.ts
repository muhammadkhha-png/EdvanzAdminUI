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

// ── The in-app assistant (2026-12-16) ─────────────────────────────────────────

/**
 * The in-app assistant's display name (owner, 2026-12-16: «زكي» / "Zaki"). ONE constant for the
 * whole console, so a rename is one edit here. Never the model's or the provider's name.
 */
export const ASSISTANT_NAME = { en: 'Zaki', ar: 'زكي' } as const;

/** Sidebar and breadcrumb labels of the assistant's two pages (Arabic-first, like their content). */
export const AI_ASSISTANT_PAGE_LABELS = {
  /** The bug reports people send from the app. */
  reports: 'البلاغات',
  /** Settings, budget, usage and the connection test. */
  settings: ASSISTANT_NAME.ar,
} as const;
