import { catchError, map, Observable, of, scan, startWith, switchMap } from 'rxjs';
import { readErrorMessage } from '../../core/services/product-insights.service';

/**
 * One read's state. While a NEW query loads, the previous answer stays on screen
 * (dimmed, "Updating…") instead of flashing a skeleton; a failure always replaces
 * it with the failure panel — stale numbers under a different filter would lie.
 */
export interface Load<T> {
  status: 'loading' | 'ok' | 'error';
  data: T | null;
  /** The server's sentence for a failure, when it sent one. */
  message: string | null;
}

type LoadEvent<T> =
  | { kind: 'loading' }
  | { kind: 'ok'; data: T }
  | { kind: 'error'; message: string | null };

export const LOADING: Load<never> = { status: 'loading', data: null, message: null };

/** Runs `fetch` for every query (cancelling the previous one) and folds the answers into a Load. */
export function trackLoad<Q, T>(query$: Observable<Q>, fetch: (q: Q) => Observable<T>): Observable<Load<T>> {
  return query$.pipe(
    switchMap((q) =>
      fetch(q).pipe(
        map((data): LoadEvent<T> => ({ kind: 'ok', data })),
        catchError((err: unknown) => of<LoadEvent<T>>({ kind: 'error', message: readErrorMessage(err) })),
        startWith<LoadEvent<T>>({ kind: 'loading' }),
      ),
    ),
    scan<LoadEvent<T>, Load<T>>((prev, e) => {
      if (e.kind === 'ok') return { status: 'ok', data: e.data, message: null };
      if (e.kind === 'loading') return { status: 'loading', data: prev.data, message: null };
      return { status: 'error', data: null, message: e.message };
    }, LOADING as Load<T>),
  );
}
