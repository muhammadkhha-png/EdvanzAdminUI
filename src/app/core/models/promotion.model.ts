/**
 * Server-run ads in the app (API `AdminPromotionsController`, `api/admin/promotions`, 2026-12-02).
 * Enum values travel as their NAMES (the API registers JsonStringEnumConverter).
 */
export type PromotionDisplay = 'Card' | 'Popup';
export type PromotionAudience = 'Teachers' | 'Assistants' | 'Students' | 'Parents';
/** Which teachers, by their plan right now. An empty list means every teacher. "Free" = no live plan. */
export type PromotionTeacherPlan = 'Free' | 'Full' | 'Managerial' | 'ManagerialPlus';
/** Derived on the server, never stored. */
export type PromotionState = 'Off' | 'Scheduled' | 'Live' | 'Ended';

/** One ad as the console sees it (`AdminPromotionDto`). */
export interface AdminPromotion {
  id: number;
  title: string;
  body: string | null;
  /** Registry fileId (GUID) of the picture; null = text only. */
  imageFileId: string | null;
  /** Gated URL (`/api/files/{id}`) — needs the bearer, so the console resolves it via `/url`. */
  imageUrl: string | null;
  display: PromotionDisplay;
  audiences: PromotionAudience[];
  teacherPlans: PromotionTeacherPlan[];
  startsAtUtc: string;
  endsAtUtc: string;
  isEnabled: boolean;
  state: PromotionState;
  whatsAppNumber: string | null;
  whatsAppText: string | null;
  ctaLabel: string | null;
  priority: number;
  /** base64; echoed back on update. A different live version answers 409 PromotionChangedByOther. */
  rowVersion: string;
  views: number;
  dismisses: number;
  whatsAppTaps: number;
}

/** Create / update body (`SavePromotionDto`). On update every field is written. */
export interface SavePromotionRequest {
  title: string;
  body: string | null;
  imageFileId: string | null;
  display: PromotionDisplay;
  audiences: PromotionAudience[];
  teacherPlans: PromotionTeacherPlan[];
  startsAtUtc: string;
  endsAtUtc: string;
  whatsAppNumber: string | null;
  whatsAppText: string | null;
  ctaLabel: string | null;
  priority: number;
  rowVersion?: string | null;
}

/** `POST api/upload` returns an array of these. */
export interface UploadedFile {
  fileId: string;
  url: string;
  originalName: string;
  size: number;
  mimeType: string;
}

/** Limits the server enforces (`PromotionConstants`), mirrored so the form can say so first. */
export const PROMOTION_LIMITS = {
  title: 80,
  body: 500,
  cta: 30,
  whatsAppText: 300,
  whatsAppNumber: 20,
  maxWindowDays: 180,
} as const;

/** Server pattern for the WhatsApp number: digits only, with the country code. */
export const WHATSAPP_NUMBER_PATTERN = /^[1-9][0-9]{7,14}$/;
