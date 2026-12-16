import { ChangeDetectionStrategy, Component, computed, inject, input, output, signal } from '@angular/core';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { InsightFunnelRow, ProductInsightsService } from '../../core/services/product-insights.service';
import { FilterChipsComponent } from '../../shared/ui/filter-chips.component';
import { PiExportService } from './pi-export';
import { dayLabel, DayRange, ROLE_OPTIONS, RoleFilter } from './pi-format';
import { PiFunnelChartComponent } from './pi-funnel-chart.component';
import { LOADING, trackLoad } from './pi-load';

/**
 * FUNNELS — the everyday tasks, start to finish: where people give up, how many
 * finish offline, how long it takes. One card per task and role, busiest first.
 */
@Component({
  selector: 'app-pi-funnels',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FilterChipsComponent, PiFunnelChartComponent],
  template: `
    <div class="bar">
      <app-filter-chips
        [options]="roleOptions"
        [value]="role()"
        ariaLabel="Role"
        (valueChange)="roleChange.emit($event)"
      />
      <span class="grow"></span>
      <button
        type="button"
        class="btn"
        [disabled]="exporter.busy() !== null"
        (click)="exporter.download('funnels', range())"
      >
        {{ exporter.busy() === 'funnels' ? 'Preparing…' : 'Export CSV' }}
      </button>
    </div>

    @switch (state().status) {
      @case ('error') {
        <div class="fail" role="alert">
          <h2>Could not load the funnels</h2>
          <p>{{ state().message ?? 'The request did not come back. Nothing on this tab is current.' }}</p>
          <button type="button" class="btn" (click)="retry()">Try again</button>
        </div>
      }
      @default {
        @if (state().data; as d) {
          <p class="range" aria-live="polite">
            @if (state().status === 'loading') {
              Updating…
            } @else {
              {{ rows().length }} {{ rows().length === 1 ? 'task' : 'tasks' }} · {{ day(d.from) }} – {{ day(d.to) }}
            }
          </p>
          @if (rows().length === 0) {
            <div class="empty">
              <h2>No task was recorded in these dates</h2>
              <p>
                Task funnels come from the apps while recording is switched on
                (ProductInsights__Enabled). A task is counted when it ends — finished, left, or the
                app closed — so a window that ends yesterday is complete.
              </p>
            </div>
          } @else {
            <div class="grid" [class.dim]="state().status === 'loading'">
              @for (r of rows(); track r.funnel + '|' + r.role) {
                <app-pi-funnel-chart [row]="r" [focused]="focus() === r.funnel" />
              }
            </div>
          }
        } @else {
          @for (i of skeleton; track i) {
            <div class="sk-row tall"></div>
          }
          <span class="sr" aria-live="polite">Loading funnels</span>
        }
      }
    }
  `,
  styleUrls: ['./pi-shared.css'],
  styles: [
    `
      .range {
        margin: 0 0 var(--s-3);
        font-size: var(--t-xs);
        color: var(--ink-3);
      }
      .grid {
        display: grid;
        grid-template-columns: repeat(auto-fill, minmax(min(100%, 480px), 1fr));
        gap: var(--s-3);
      }
      .dim {
        opacity: 0.6;
      }
      .sk-row.tall {
        height: 220px;
      }
    `,
  ],
})
export class PiFunnelsComponent {
  private readonly api = inject(ProductInsightsService);
  protected readonly exporter = inject(PiExportService);

  readonly range = input.required<DayRange>();
  readonly role = input<RoleFilter>('');
  /** A funnel id a finding pointed at; its card is outlined and moved first. */
  readonly focus = input<string | null>(null);

  readonly roleChange = output<RoleFilter>();

  protected readonly roleOptions = ROLE_OPTIONS;
  protected readonly skeleton = [0, 1, 2];
  private readonly tick = signal(0);

  private readonly query = computed(() => ({
    from: this.range().from,
    to: this.range().to,
    role: this.role() || null,
    tick: this.tick(),
  }));

  protected readonly state = toSignal(
    trackLoad(toObservable(this.query), (q) => this.api.getFunnels({ from: q.from, to: q.to, role: q.role })),
    { initialValue: LOADING },
  );

  protected readonly rows = computed<InsightFunnelRow[]>(() => {
    const items = [...(this.state().data?.items ?? [])];
    const f = this.focus();
    return items.sort((a, b) => {
      if (f && (a.funnel === f) !== (b.funnel === f)) return a.funnel === f ? -1 : 1;
      return b.started - a.started;
    });
  });

  retry(): void {
    this.tick.update((t) => t + 1);
  }

  protected day(d: string): string {
    return dayLabel(d);
  }
}
