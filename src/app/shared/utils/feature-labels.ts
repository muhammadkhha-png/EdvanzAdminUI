import { AdvisorFeatureKey, UsageFeatureKey, UsageModuleKey } from './api-feature-keys';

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
} satisfies Record<UsageModuleKey, string> & Record<string, string>;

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
  // Suggestions from real use (2026-12-23).
  qrScan: 'Attendance with the camera',
  cancelClass: 'Cancel a class',
  attendanceMessages: 'Messages while taking attendance',
  whatsAppParents: 'WhatsApp to parents',
  classReport: 'Class report',
  zaki: `Ask ${ASSISTANT_NAME.en}`,
  paidVideos: 'Paid video packages',
  videoCodes: 'Codes for paid videos',
  homeworkGrid: 'Homework follow-up',
  didNotSit: '"Did not sit the exam"',
  paymentReminder: 'Remind who has not paid',
  centreNoAttendance: 'Centre: teachers with no attendance',
  centreNoAssistants: 'Centre: first assistant account',
} satisfies Record<AdvisorFeatureKey, string>;

/** The finer feature list of the usage feed (UsageFeatureCatalogue). */
export const USAGE_FEATURE_LABELS: Record<string, string> = {
  attendance_marking: 'Attendance',
  qr_scan: 'Attendance with the camera',
  student_departure: 'Student left the lessons',
  departure_suggestion: 'Students who may have left',
  class_cancellation: 'Cancel a class',
  extra_class: 'Extra class',
  sessions_schedules: 'Classes',
  student_roster: 'Students',
  monthly_fees: 'Monthly fees',
  assistant_wallet_withdrawal: 'Assistant wallet',
  books_and_fees: 'Books & fees',
  books_and_fees_collection: 'Books & fees collection',
  offline_exams: 'Paper exams',
  homework_assignments: 'Homework',
  grade_entry: 'Grade entry',
  homework_tracking: 'Homework & recitation in the register',
  online_exams: 'Online exams',
  videos: 'Videos',
  messages_to_students: 'Messages to students',
  messages_to_parents: 'Messages to parents',
  attendance_quick_messages: 'Messages while taking attendance',
  parent_portal: 'Parent portal',
  parent_app_accounts: 'Parents in the app',
  student_app_accounts: 'Students on the app',
  whatsapp_parents: 'WhatsApp to parents',
  teacher_statistics: 'Statistics',
  class_report: 'Class report',
  exports: 'Exports (PDF, Excel)',
} satisfies Record<UsageFeatureKey, string>;

/**
 * Any feature key as words. A key newer than this console is shown as plain words ("videosInOrder" → "Videos in order"),
 * never as the raw key; `npm run check:labels` is what finds it.
 */
export function featureLabel(key: string): string {
  return FEATURE_LABELS[key] ?? ADVISOR_FEATURE_LABELS[key] ?? USAGE_FEATURE_LABELS[key] ?? plainWords(key);
}

/** "videosInOrder", "videos_in_order" → "Videos in order". */
export function plainWords(key: string): string {
  const words = key.replace(/_/g, ' ').replace(/([a-z0-9])([A-Z])/g, '$1 $2').toLowerCase().trim();
  return words ? words[0].toUpperCase() + words.slice(1) : '—';
}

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
