import { ReportTypeKey } from '../../shared/utils/api-feature-keys';
import { AiUiLang } from './ai-ui-lang';

/** A bug report's state as words (the pill tone only reinforces them). */
export const ISSUE_REPORT_STATUS_LABELS: Record<AiUiLang, Record<'new' | 'working' | 'done', string>> = {
  en: { new: 'New', working: 'Working on it', done: 'Done' },
  ar: { new: 'جديد', working: 'شغالين عليه', done: 'خلص' },
};

/** What someone sent from the app. */
export const REPORT_TYPE_LABELS: Record<AiUiLang, Record<ReportTypeKey, string>> = {
  en: { problem: 'Problem', suggestion: 'Suggestion', question: 'Question' },
  ar: { problem: 'مشكلة', suggestion: 'اقتراح', question: 'سؤال' },
};

/** Who an account is (the reporter of a bug report, a heavy user of the assistant). */
export const ACCOUNT_ROLE_LABELS: Record<AiUiLang, Record<string, string>> = {
  en: { Teacher: 'Teacher', Assistant: 'Assistant', Center: 'Center', CenterAssistant: 'Center assistant' },
  ar: { Teacher: 'مدرّس', Assistant: 'مساعد مدرّس', Center: 'سنتر', CenterAssistant: 'مساعد سنتر' },
};

/** How the API signs in to the service behind the assistant (settings and the connection test). */
export const CREDENTIAL_MODE_LABELS: Record<AiUiLang, Record<string, string>> = {
  en: {
    workloadIdentity: 'Azure managed identity (no key)',
    apiKey: 'API key',
    stub: 'Test stub (not real answers)',
    none: 'Not set up',
  },
  ar: {
    workloadIdentity: 'هوية Azure (من غير مفتاح)',
    apiKey: 'مفتاح API',
    stub: 'تجربة بس (مش ردود حقيقية)',
    none: 'مش متظبط',
  },
};
