// ── Governorates (GET /api/teacher/governorates, anonymous, 2026-12-08) ──────
// Egypt's 27 governorates in PICKER ORDER: Cairo, Giza, Alexandria first, then
// Arabic alphabetical. The server owns the order (sortOrder); never re-sort.

/** One row of GET /api/teacher/governorates. */
export interface GovernorateDto {
  /** Wire code (enum name, e.g. "Dakahlia") — what every write sends back. */
  code: string;
  /** ISO 3166-2:EG code (e.g. "EG-DK"). */
  iso: string;
  nameAr: string;
  nameEn: string;
  /** 1-based picker position. */
  sortOrder: number;
  /** Extra spellings a search box should match. May be absent. */
  aliases?: string[];
}

/**
 * Body of PUT /api/teacher/{teacherId}/location (SuperAdmin) — and of the centre's
 * own PUT /api/center/location. null / omitted = unchanged; "" = clear (SuperAdmin
 * only). The pair rule applies to the RESULT: both or neither.
 */
export interface UpdateLocationRequest {
  governorate?: string | null;
  city?: string | null;
}
