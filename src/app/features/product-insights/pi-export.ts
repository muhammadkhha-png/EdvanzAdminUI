import { inject, Injectable, signal } from '@angular/core';
import {
  InsightExportError,
  InsightExportTable,
  ProductInsightsService,
} from '../../core/services/product-insights.service';
import { ToastService } from '../../core/services/toast.service';
import { DayRange } from './pi-format';

const TABLE_NAMES: Record<InsightExportTable, string> = {
  screens: 'Screens',
  funnels: 'Funnels',
  'teacher-weeks': 'Teacher weeks',
  findings: 'Findings',
};

/**
 * Downloads one analysis table as CSV and reports the outcome in words.
 *
 * A refused download (more rows than one file may carry) shows the SERVER's
 * sentence, which names the remedy — narrow the dates — rather than "failed".
 */
@Injectable({ providedIn: 'root' })
export class PiExportService {
  private readonly api = inject(ProductInsightsService);
  private readonly toast = inject(ToastService);

  /** The table being downloaded right now, or null. One at a time. */
  readonly busy = signal<InsightExportTable | null>(null);

  /** The last refusal, kept on screen beside the buttons (a toast disappears). */
  readonly lastError = signal<string | null>(null);

  download(table: InsightExportTable, range: DayRange): void {
    if (this.busy()) return;
    this.busy.set(table);
    this.lastError.set(null);
    this.api.export(table, range.from, range.to).subscribe({
      next: ({ blob, filename }) => {
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = filename;
        a.click();
        // Revoking immediately can cancel the download in some browsers; one tick is enough.
        setTimeout(() => URL.revokeObjectURL(url), 1000);
        this.busy.set(null);
        this.toast.success(`${TABLE_NAMES[table]} downloaded — ${filename}`);
      },
      error: (err: unknown) => {
        this.busy.set(null);
        const message =
          err instanceof InsightExportError
            ? err.message
            : 'The download did not start. Try again in a moment.';
        this.lastError.set(`${TABLE_NAMES[table]}: ${message}`);
        this.toast.error(message);
      },
    });
  }
}
