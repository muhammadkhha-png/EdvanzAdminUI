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
  // Server-run ads in the app (added 2026-12-02; admin route /promotions). Not a plan module.
  Promotions: 'Ads',
  // SuperAdmin-editable WhatsApp texts to parents (added 2026-12-03; admin route /whatsapp-templates). Not a plan module.
  WhatsAppTemplates: 'WhatsApp texts',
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

/**
 * Teacher / centre location (2026-12-08). The owner fixed the Arabic: the city field
 * is «المدينة أو المركز» and the support call-list filter is «ناقص المحافظة». The
 * console is English-first, so each label carries the Arabic the teacher sees in the
 * app beside it — support reads the same words on the phone as on the screen.
 */
export const LOCATION_LABELS = {
  governorate: 'Governorate',
  governorateAr: 'المحافظة',
  city: 'City or town',
  cityAr: 'المدينة أو المركز',
  location: 'Location',
  notStated: 'Not stated yet',
  missing: 'Missing governorate',
  missingAr: 'ناقص المحافظة',
  stated: 'Has governorate + city',
  anyLocation: 'Any location',
  anyGovernorate: 'Any governorate',
} as const;
