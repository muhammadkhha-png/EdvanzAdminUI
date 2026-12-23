/**
 * Every feature key the API can send to this console (2026-12-23). A key added here without a label does not compile
 * (feature-labels.ts, pi-format.ts), and `npm run check:labels` compares these lists with the API's source.
 */

/** AdvisorFeature: what the app may suggest to a teacher, an assistant or a centre. */
export const ADVISOR_FEATURE_KEYS = [
  'collect', 'inviteStudents', 'parentFollowUp', 'homeworkTracking', 'paperExams', 'onlineExams', 'videos', 'messages',
  'extras', 'addAssistant', 'assistantGroups', 'perClassAbsence', 'statistics', 'videoExpiry', 'exclusions', 'studentCards',
  'absentParents', 'qrScan', 'cancelClass', 'attendanceMessages', 'whatsAppParents', 'classReport', 'zaki', 'paidVideos',
  'videoCodes', 'homeworkGrid', 'didNotSit', 'paymentReminder', 'centreNoAttendance', 'centreNoAssistants',
] as const;
export type AdvisorFeatureKey = (typeof ADVISOR_FEATURE_KEYS)[number];

/** AdvisorUseState: how a teacher uses one feature, as last night's job saw it. */
export const ADVISOR_STATE_KEYS = ['never', 'triedOnce', 'active', 'stopped', 'openedAndLeft'] as const;
export type AdvisorStateKey = (typeof ADVISOR_STATE_KEYS)[number];

/** AiIssueReportType: what someone sent from the app. */
export const REPORT_TYPE_KEYS = ['problem', 'suggestion', 'question'] as const;
export type ReportTypeKey = (typeof REPORT_TYPE_KEYS)[number];

/** TurnOnSetting: what the "Turn on settings" tool may switch on. */
export const TURN_ON_SETTING_KEYS = ['homework', 'recitation', 'attendanceMessages'] as const;
export type TurnOnSettingKey = (typeof TURN_ON_SETTING_KEYS)[number];

/** Why the "Turn on settings" tool left a setting alone. */
export const TURN_ON_REASON_KEYS = [
  'alreadyOn', 'usedThenTurnedOff', 'turnedOffAfterTool', 'studentsOrParentsWouldSee', 'notInPlan', 'noRecipientOn',
  'alreadyReverted', 'alreadyOff', 'usedSince', 'settingsSavedSince',
] as const;
export type TurnOnReasonKey = (typeof TURN_ON_REASON_KEYS)[number];

/** UsageFeatureCatalogue: the finer feature list of the usage feed. */
export const USAGE_FEATURE_KEYS = [
  'attendance_marking', 'qr_scan', 'student_departure', 'departure_suggestion', 'class_cancellation', 'extra_class',
  'sessions_schedules', 'student_roster', 'monthly_fees', 'assistant_wallet_withdrawal', 'books_and_fees',
  'books_and_fees_collection', 'offline_exams', 'homework_assignments', 'grade_entry', 'homework_tracking', 'online_exams',
  'videos', 'messages_to_students', 'messages_to_parents', 'attendance_quick_messages', 'parent_portal',
  'parent_app_accounts', 'student_app_accounts', 'whatsapp_parents', 'teacher_statistics', 'class_report', 'exports',
] as const;
export type UsageFeatureKey = (typeof USAGE_FEATURE_KEYS)[number];

/** UsageModules: the module axis of the teacher list and the Console. */
export const USAGE_MODULE_KEYS = [
  'Students', 'Sessions', 'Attendance', 'Payments', 'EventPayments', 'Videos', 'OnlineExams', 'ExamsHomework', 'Messaging',
  'ParentPortal', 'Announcements',
] as const;
export type UsageModuleKey = (typeof USAGE_MODULE_KEYS)[number];

/** Usage insights, Adoption tab. */
export const ADOPTION_FEATURE_KEYS = [
  'attendance', 'scan', 'collect', 'offlineCollect', 'assistants', 'videos', 'onlineExams', 'paperExams', 'messages',
  'booksFees', 'parents', 'studentApp',
] as const;
export type AdoptionFeatureKey = (typeof ADOPTION_FEATURE_KEYS)[number];

/** Usage insights, task names. */
export const FUNNEL_KEYS = [
  'attendance', 'fastScan', 'collect', 'addStudent', 'createSession', 'createExam', 'createVideo', 'createExtra',
  'sendMessage', 'linkParent', 'linkTeacher', 'onboardingTeacher', 'onboardingAssistant', 'onboardingStudent',
  'onboardingParent', 'onboardingCenter', 'practiceClass',
] as const;
export type FunnelKey = (typeof FUNNEL_KEYS)[number];
