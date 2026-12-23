/**
 * The in-app assistant's admin wire shapes (contract v2, 2026-12-16). SuperAdmin only.
 * Bug reports («البلاغات»), settings (read-only switches + editable limits / budget / per-teacher
 * overrides), usage and cost, and the connection check. Field names mirror the API exactly.
 */
import { ReportTypeKey } from '../../shared/utils/api-feature-keys';

/** A bug report's state on the wire. */
export type IssueReportStatus = 'new' | 'working' | 'done';

/** What someone sent: a problem, a suggestion or a question (2026-12-23). */
export type IssueReportType = ReportTypeKey;

/** Who filed a report. */
export type ReporterRole = 'Teacher' | 'Assistant' | 'Center' | 'CenterAssistant' | string;

/** One row of GET api/admin/ai-assistant/reports. */
export interface IssueReportRow {
  id: number;
  status: IssueReportStatus;
  /** Omitted while AppReports__Enabled is off on the server. */
  type?: IssueReportType | null;
  text: string;
  createdAt: string;
  updatedAt: string | null;
  reporterUserId: number;
  reporterName: string | null;
  reporterRole: ReporterRole;
  reporterPhone: string | null;
  teacherId: number | null;
  teacherName: string | null;
  route: string | null;
  appVersion: string | null;
  buildNumber: string | null;
  platform: string | null;
  osVersion: string | null;
  deviceModel: string | null;
  screenshotFileId: string | null;
  hasChat: boolean;
  reply: string | null;
  repliedAt: string | null;
}

/** One consented chat turn attached to a report. */
export interface IssueReportChatTurn {
  role: 'user' | 'assistant' | string;
  text: string;
  createdAt: string;
}

/** GET api/admin/ai-assistant/reports/{id}. */
export interface IssueReportDetail extends IssueReportRow {
  chat: IssueReportChatTurn[] | null;
}

/** GET api/admin/ai-assistant/reports/summary — the chip counts. */
export interface IssueReportSummary {
  new: number;
  working: number;
  done: number;
  /** Not answered yet, per type. Omitted while AppReports__Enabled is off. */
  newByType?: Partial<Record<IssueReportType, number>> | null;
}

/** PUT api/admin/ai-assistant/reports/{id}. Omitted (undefined) = unchanged. */
export interface IssueReportUpdate {
  status?: IssueReportStatus | null;
  reply?: string | null;
}

/** List query for the reports page. */
export interface IssueReportQuery {
  page: number;
  pageSize: number;
  status?: IssueReportStatus | null;
  type?: IssueReportType | null;
  search?: string | null;
}

/** App Service switches — shown read-only. */
export interface AiAssistantSwitches {
  enabled: boolean;
  premium: boolean;
  premiumPlans: string[];
  pilotTeacherIds: number[];
  reportEmailEnabled: boolean;
  defaultModel: string;
  reportsModel: string;
  credentialMode: 'workloadIdentity' | 'apiKey' | 'stub' | 'none' | string;
  retentionDays: number;
  personaName: string;
}

/** Global per-account limits. */
export interface AiAssistantLimits {
  dailyMessages: number;
  monthlyMessages: number;
  /** Null = an assistant gets the same daily number as their teacher. */
  assistantDailyMessages: number | null;
  reportUnits: number;
  bugReportsPerDay: number;
  /** True while nothing was saved from the console (the App Service defaults apply). */
  isDefault: boolean;
  updatedAt: string | null;
}

/** PUT api/admin/ai-assistant/settings/limits. */
export interface AiAssistantLimitsUpdate {
  dailyMessages: number;
  monthlyMessages: number;
  assistantDailyMessages: number | null;
  reportUnits: number;
  bugReportsPerDay: number;
}

/** The hard money budget (UTC month; the daily allowance resets at 00:00 Cairo). */
export interface AiAssistantBudget {
  ceilingUsd: number;
  ceilingMaxUsd: number;
  monthStart: string;
  monthSpentUsd: number;
  monthReservedUsd: number;
  todaySpentUsd: number;
  todayAllowanceUsd: number;
  daysLeftInMonth: number;
}

/** One per-teacher override. A null number = inherit the global value. */
export interface AiAssistantTeacherOverride {
  teacherId: number;
  teacherName: string | null;
  dailyMessages: number | null;
  monthlyMessages: number | null;
  assistantDailyMessages: number | null;
  disabled: boolean;
  updatedAt: string | null;
}

/** PUT api/admin/ai-assistant/settings/teachers/{teacherId}. */
export interface AiAssistantTeacherOverrideUpdate {
  dailyMessages: number | null;
  monthlyMessages: number | null;
  assistantDailyMessages: number | null;
  disabled: boolean;
}

/** GET api/admin/ai-assistant/settings. */
export interface AiAssistantSettings {
  switches: AiAssistantSwitches;
  limits: AiAssistantLimits;
  budget: AiAssistantBudget;
  teacherOverrides: AiAssistantTeacherOverride[];
}

/** Usage totals over the range. */
export interface AiUsageTotals {
  messages: number;
  reports: number;
  bugReports: number;
  units: number;
  inputTokens: number;
  outputTokens: number;
  cacheReadTokens: number;
  cacheWriteTokens: number;
  costUsd: number;
  users: number;
  teachers: number;
}

/** One day of the range (every day of the range is listed). */
export interface AiUsageDay {
  day: string;
  messages: number;
  reports: number;
  costUsd: number;
}

/** One of the heaviest accounts over the range. */
export interface AiUsageTopUser {
  userId: number;
  name: string | null;
  role: ReporterRole;
  teacherId: number | null;
  teacherName: string | null;
  units: number;
  costUsd: number;
}

/** One (teacher, day) row. */
export interface AiUsageRow {
  teacherId: number | null;
  teacherName: string | null;
  day: string;
  messages: number;
  reports: number;
  units: number;
  inputTokens: number;
  outputTokens: number;
  costUsd: number;
  users: number;
}

/** GET api/admin/ai-assistant/usage. */
export interface AiUsageReport {
  from: string;
  to: string;
  totals: AiUsageTotals;
  days: AiUsageDay[];
  topUsers: AiUsageTopUser[];
  rows: {
    totalCount: number;
    page: number;
    pageSize: number;
    totalPages: number;
    data: AiUsageRow[];
  };
}

/** Usage query. Days are "YYYY-MM-DD". */
export interface AiUsageQuery {
  from: string;
  to: string;
  teacherId?: number | null;
  page: number;
  pageSize: number;
}

/** GET api/admin/ai/connection-check — `ping` values. */
export type ConnectionPing = 'false' | 'true' | 'cache';

export interface ConnectionManagedIdentity {
  ok: boolean;
  issuer: string | null;
  audience: string | null;
  version: string | null;
  subjectMatchesObjectId: boolean | null;
  expiresAt: string | null;
  error: string | null;
}

export interface ConnectionExchange {
  ok: boolean;
  httpStatus: number | null;
  expiresInSeconds: number | null;
  errorType: string | null;
  errorMessage: string | null;
}

export interface ConnectionPingCall {
  inputTokens: number;
  outputTokens: number;
  cacheReadInputTokens: number;
  cacheCreationInputTokens: number;
  costUsd: number;
}

export interface ConnectionPingResult {
  ok: boolean;
  model: string | null;
  reply: string | null;
  calls: ConnectionPingCall[] | null;
  errorType: string | null;
  errorMessage: string | null;
}

export interface ConnectionCheckResult {
  credentialMode: string;
  federationConfigured: boolean;
  apiKeyConfigured: boolean;
  managedIdentity: ConnectionManagedIdentity | null;
  exchange: ConnectionExchange | null;
  ping: ConnectionPingResult | null;
}

// ── «زكي» questions per teacher (2026-12-20, api/admin/ai-assistant/questions) ──

/** A teacher whose accounts asked the assistant in the range. */
export interface ZakiQuestionTeacher {
  teacherId: number;
  name: string;
  questions: number;
  /** Distinct people (teacher + assistants) who asked. */
  people: number;
  lastAskedAt: string;
}

export interface ZakiMessage {
  id: number;
  kind: 'question' | 'answer';
  text: string;
  isReport: boolean;
  at: string;
}

/** One question asked to Zaki — the «كل الأسئلة» list (2026-12-21). */
export interface ZakiQuestion {
  id: number;
  conversationId: number;
  question: string;
  /** Zaki's answer, or null when none was saved. */
  answer: string | null;
  isReport: boolean;
  askedAt: string;
  teacherId: number;
  teacherName: string;
  askedByUserId: number;
  askedByName: string;
  /** teacher · assistant · centre · centreAssistant · other */
  askedByRole: string;
}

export interface ZakiConversation {
  id: number;
  title: string;
  askedByUserId: number;
  askedByName: string;
  /** teacher · assistant · centre · other */
  askedByRole: string;
  startedAt: string;
  lastMessageAt: string;
  messages: ZakiMessage[];
}
