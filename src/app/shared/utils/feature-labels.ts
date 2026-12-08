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
