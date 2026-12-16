import { PillTone } from '../../shared/ui/status-pill.component';
import {
  PROMOTION_LIMITS,
  PromotionAudience,
  PromotionState,
  PromotionTeacherPlan,
} from '../../core/models/promotion.model';

export const AUDIENCE_LABELS: Record<PromotionAudience, string> = {
  Teachers: 'Teachers',
  Assistants: 'Assistants',
  Students: 'Students',
  Parents: 'Parents',
};

export const AUDIENCE_ORDER: PromotionAudience[] = ['Teachers', 'Assistants', 'Students', 'Parents'];

export const PLAN_LABELS: Record<PromotionTeacherPlan, string> = {
  Full: 'Full',
  Managerial: 'Managerial',
  ManagerialPlus: 'Managerial Plus',
  Free: 'No plan (free or lapsed)',
};

export const PLAN_ORDER: PromotionTeacherPlan[] = ['Full', 'Managerial', 'ManagerialPlus', 'Free'];

/** The server's derived state as words on a tone (words carry the meaning, never colour alone). */
export function stateView(state: PromotionState): { label: string; tone: PillTone } {
  switch (state) {
    case 'Live': return { label: 'Live', tone: 'live' };
    case 'Scheduled': return { label: 'Scheduled', tone: 'accent' };
    case 'Ended': return { label: 'Ended', tone: 'gone' };
    default: return { label: 'Off', tone: 'quiet' };
  }
}

/**
 * One clear English sentence per server code (the console is English). An unknown code falls back
 * to the server's own localized message, and only then to a generic connection sentence.
 */
export function promotionErrorText(err: unknown): { code: string | null; text: string } {
  const e = err as { status?: number; error?: { code?: string; message?: string } } | null;
  const code = e?.error?.code ?? null;
  const known: Record<string, string> = {
    PromotionTitleRequired: 'Write a title for the ad.',
    PromotionTextTooLong:
      `Some text is too long. The title can be up to ${PROMOTION_LIMITS.title} characters, the body up to ${PROMOTION_LIMITS.body}, ` +
      `the button label up to ${PROMOTION_LIMITS.cta} and the WhatsApp message up to ${PROMOTION_LIMITS.whatsAppText}. Shorten it and save again.`,
    PromotionAudienceRequired:
      'Choose who sees the ad (teachers, assistants, students or parents) and whether it shows as a card or a popup.',
    PromotionWindowInvalid:
      `The end time must be after the start time, and an ad can run for at most ${PROMOTION_LIMITS.maxWindowDays} days. Fix the schedule and save again.`,
    PromotionWhatsAppInvalid:
      'The WhatsApp number must be digits only with the country code, like 201001234567 — no spaces, no + sign.',
    PromotionChangedByOther:
      'Someone else changed this ad while you had it open. Load their version, then make your change again — your edits here will be replaced.',
    PromotionNotFound: 'This ad no longer exists — it may have been deleted. The list has been refreshed.',
    PromotionsDisabled: 'Ads are switched off on the server right now (Promotions__Enabled).',
    UploadInvalidType: 'That picture type is not accepted. Use a JPG, PNG or WebP image.',
    UploadFileTooLarge: 'That picture is too large for the server. Use a smaller image.',
    UploadNoFiles: 'No picture was sent. Choose the image again.',
    FileNotFound: 'The picture could not be found on the server — it may have expired. Upload it again, then save.',
    FileNotOwned: 'That picture belongs to another account. Upload it again from this console, then save.',
    FileCategoryMismatch: 'That file was not uploaded as an ad picture. Upload it again from this form, then save.',
    FileAlreadyInUse: 'That picture is already used by another ad. Upload a fresh copy for this one, then save.',
  };
  if (code && known[code]) return { code, text: known[code] };
  if (e?.error?.message) return { code, text: e.error.message };
  if (e?.status === 0) return { code, text: "The server didn't answer. Nothing was saved — check your connection and try again." };
  return { code, text: 'The server refused the request without saying why. Nothing was saved — try again in a minute.' };
}

/** An ISO UTC instant → the value a `datetime-local` input shows (the computer's local time). */
export function toLocalInput(iso: string | null | undefined): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (isNaN(d.getTime())) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

/** A `datetime-local` value (local wall clock) → an ISO UTC instant ending in Z. Null when blank or invalid. */
export function fromLocalInput(value: string): string | null {
  if (!value) return null;
  const d = new Date(value);
  return isNaN(d.getTime()) ? null : d.toISOString();
}

/** "3 Dec 2026, 14:00" in the computer's local time. */
export function formatLocal(iso: string): string {
  const d = new Date(iso);
  if (isNaN(d.getTime())) return '—';
  return d.toLocaleString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
}
