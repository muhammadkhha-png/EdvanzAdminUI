import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { OnboardingAccount, ProductInsightsService } from '../../core/services/product-insights.service';
import { dayLabel, DayRange, int } from './pi-format';
import { LOADING, trackLoad } from './pi-load';

const ACCOUNTS: Record<string, string> = { teacher: 'Teachers', student: 'Students', parent: 'Parents', center: 'Centres' };
const STEPS: Record<string, string> = {
  'teacher.group': 'First group',
  'teacher.students': 'First student',
  'teacher.attendance': 'First attendance',
  'teacher.payment': 'First payment',
  'student.asked': 'Asked a teacher',
  'student.accepted': 'Accepted by a teacher',
  'parent.child': 'Added a child',
  'parent.accepted': 'Accepted by a teacher',
  'center.teacher': 'First teacher',
  'center.group': 'First group',
  'center.assistant': 'First assistant',
};

/**
 * FIRST STEPS (2026-12-23) — accounts that signed up in the dates: how many reached each step, how long it took, and
 * the step where the others stopped. Read from the accounts' real data, so it needs no recording switch.
 */
@Component({
  selector: 'app-pi-onboarding',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @switch (state().status) {
      @case ('error') {
        <div class="fail" role="alert">
          <h2>Could not load the first steps</h2>
          <p>{{ state().message ?? 'The request did not come back. Nothing on this tab is current.' }}</p>
          <button type="button" class="btn" (click)="retry()">Try again</button>
        </div>
      }
      @default {
        @if (state().data; as d) {
          <p class="cap lead">
            Accounts that signed up {{ day(d.from) }} – {{ day(d.to) }}. "Stopped here" is the first step an account has not done yet,
            so the stops and the finished accounts add up to everyone who signed up. The times count only the accounts that reached the step. Recent sign-ups have had less time.
          </p>
          @for (a of accounts(); track a.accountType) {
            <section class="acc" [class.dim]="state().status === 'loading'">
              <h2>{{ name(a.accountType) }} <span class="cap inline">{{ n(a.signedUp) }} signed up · {{ n(a.completed) }} did every step</span></h2>
              @if (a.signedUp === 0) {
                <p class="cap">Nobody signed up in these dates.</p>
              } @else {
                <div class="t-scroll">
                  <table>
                    <thead>
                      <tr>
                        <th scope="col">Step</th>
                        <th scope="col" class="num">Reached</th>
                        <th scope="col" class="num">Of sign-ups</th>
                        <th scope="col" class="num">Half did it within</th>
                        <th scope="col" class="num">9 of 10 within</th>
                        <th scope="col" class="num">Stopped here</th>
                      </tr>
                    </thead>
                    <tbody>
                      @for (s of a.steps; track s.step) {
                        <tr>
                          <td>
                            <span class="name">{{ step(a.accountType, s.step) }}</span>
                            <span class="track" aria-hidden="true"><span class="fill" [style.width.%]="s.reachedPercent"></span></span>
                          </td>
                          <td class="num">{{ n(s.reached) }}</td>
                          <td class="num">{{ s.reachedPercent }}%</td>
                          <td class="num">{{ time(s.medianHours) }}</td>
                          <td class="num">{{ time(s.p90Hours) }}</td>
                          <td class="num">{{ n(s.stoppedBefore) }}</td>
                        </tr>
                      }
                    </tbody>
                  </table>
                </div>
              }
            </section>
          }
        } @else {
          @for (i of [0, 1, 2, 3]; track i) { <div class="sk-row"></div> }
          <span class="sr" aria-live="polite">Loading the first steps</span>
        }
      }
    }
  `,
  styleUrls: ['./pi-shared.css'],
  styles: [`
    .lead { max-width: 90ch; margin: 0 0 var(--s-4); }
    .acc { margin-bottom: var(--s-5); }
    .acc h2 { margin: 0 0 var(--s-2); font-size: var(--t-md); font-weight: 650; }
    .inline { display: inline; font-weight: 400; margin-left: var(--s-2); }
    .track { display: block; width: 100%; min-width: 120px; max-width: 280px; height: 6px; margin-top: 6px; border-radius: 3px; background: var(--quiet-soft); }
    .fill { display: block; height: 100%; border-radius: 3px; background: var(--accent); }
    .dim { opacity: .6; }
  `],
})
export class PiOnboardingComponent {
  private readonly api = inject(ProductInsightsService);
  readonly range = input.required<DayRange>();

  private readonly tick = signal(0);
  private readonly query = computed(() => ({ from: this.range().from, to: this.range().to, tick: this.tick() }));
  protected readonly state = toSignal(
    trackLoad(toObservable(this.query), (q) => this.api.getOnboarding({ from: q.from, to: q.to })),
    { initialValue: LOADING },
  );
  protected readonly accounts = computed<OnboardingAccount[]>(() => this.state().data?.accounts ?? []);

  protected readonly n = int;
  protected readonly day = dayLabel;
  protected retry(): void { this.tick.update((t) => t + 1); }
  protected name(type: string): string { return ACCOUNTS[type] ?? type; }
  protected step(type: string, step: string): string { return STEPS[`${type}.${step}`] ?? step; }

  /** Hours as the unit a person would say; null = nobody reached the step. */
  protected time(hours: number | null): string {
    if (hours == null) return '—';
    if (hours < 1) return '< 1 hour';
    if (hours < 48) return Math.round(hours) === 1 ? '1 hour' : `${Math.round(hours)} hours`;
    return `${Math.round(hours / 24)} days`;
  }
}
