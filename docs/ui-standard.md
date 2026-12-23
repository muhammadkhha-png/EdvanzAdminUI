# Admin console UI standard (2026-10-15)

Every list screen in the console is built from ONE kit in `src/app/shared/ui/` and the console's
existing tokens in `src/styles.css` (ink/paper, the `--live / --risk / --gone / --quiet` signal
ramp, `--s-*` spacing, `--r-*` radius). No new palette, no per-screen copies of these pieces.
Reference screens: **Parent accounts** (`features/parent-accounts/`) and **Student accounts**.

| Need | Use | Rules |
|---|---|---|
| Single-select filter row | `app-filter-chips` | Each chip shows the SERVER's count for the filtered population, or none (never a guessed 0). Selected = `aria-pressed` + fill + weight, not colour alone. |
| "How many am I looking at" | `app-list-summary` | "Showing 20 of 134 …" / "Searching…"; reserved height; hidden while the list is empty (the empty state says it). Give `noun` (plural) — singular is derived or set with `nounOne`. |
| First load | `app-skeleton-rows` | First load only. A refresh dims the rows already on screen (`.refreshing`), never blanks them. |
| A state | `app-status-pill` | The WORDS carry the meaning; the tone only reinforces it. Shared wording for link states: `shared/utils/link-labels.ts`. |
| Detail of a row | `app-slide-over` | Kept in the URL (`?parent=`, `?account=`) so refresh/back/links work. Rows are buttons (`tabindex=0`, Enter/Space open). Esc/backdrop close; focus moves in, is trapped, returns. Phone = full-screen sheet. A dialog opened from the panel owns Esc. |
| A figure | `app-kpi-tile` | `null` renders "—" (not known), never 0. Label agrees in number with the value. |
| Reset a password | `app-reset-password-dialog` | Takes the account's **User.Id**. Stays open (keeps the typing) while the request runs and on failure; success says every device was signed out. |
| Infinite paging | `InfiniteListStore` + `appInfiniteScroll` | Filters/search changes call `store.reset()`; rows stay on screen until page 1 of the new query lands. |

List screen checklist:
1. Search, filters and the open panel live in the query string (`queryParamsHandling: 'merge'`, `replaceUrl: true`).
2. Search is debounced 350 ms; placeholder says WHAT can be searched.
3. Empty state distinguishes "nothing yet" from "nothing matches — clear the filters".
4. An error in a panel shows the server's sentence and a "Try again" button.
5. No backtick inside an Angular template comment (it breaks the build).
6. Verify at desktop AND phone width, by keyboard (Tab / Enter / Esc), after a hard reload of a deploy.

## Feature names (2026-12-23)

A raw key from the API is never shown. Keys live in `shared/utils/api-feature-keys.ts`, words in `shared/utils/feature-labels.ts`
(`featureLabel(key)`) and `product-insights/pi-format.ts`. A listed key without a label does not compile. After the API adds a
feature, run `npm run check:labels -- --api <API folder>`: it names every key this console does not know yet.
