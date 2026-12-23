import { ChangeDetectionStrategy, Component, computed, input, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { TurnOnResult } from '../../core/services/settings-turn-on.service';
import { KpiTileComponent } from '../../shared/ui/kpi-tile.component';
import { count, reasonLabel, settingLabel } from './turn-on-labels';

/** What a list shows before "Show all". */
const FIRST = 20;

interface NameRow { id: number; name: string; code?: string; settings: string }

/** The numbers and the names of a preview, a run or a take-back. */
@Component({
  selector: 'app-turn-on-outcome',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [KpiTileComponent, RouterLink],
  template: `
    <div class="kpis">
      <app-kpi-tile label="Accounts checked" [value]="result().teachersLooked" />
      <app-kpi-tile [label]="changedWord()" [value]="result().teachersChanged" [caption]="bySetting()" />
      <app-kpi-tile label="Accounts with no change" [value]="result().teachersLooked - result().teachersChanged" />
      @if (result().teachersTold != null) {
        <app-kpi-tile [label]="result().dryRun ? 'Would be told in the bell' : 'Told in the bell'" [value]="result().teachersTold!" />
      }
      @if (result().messagesRemoved != null) {
        <app-kpi-tile [label]="result().dryRun ? 'Unread messages that would be removed' : 'Unread messages removed'" [value]="result().messagesRemoved!" />
      }
    </div>

    @if (changedRows().length > 0) {
      <details open>
        <summary>{{ changedWord() }}: {{ n(changedRows().length, 'account') }}</summary>
        <ul>
          @for (t of shown('changed', changedRows()); track t.id) {
            <li>
              <a class="who" [routerLink]="['/teacher', t.id]" target="_blank"><bdi>{{ t.name }}</bdi></a>
              @if (t.code) { <span class="id">{{ t.code }}</span> }
              <span class="what">{{ t.settings }}</span>
            </li>
          }
        </ul>
        @if (more('changed', changedRows())) {
          <button type="button" class="btn btn-link btn-sm" (click)="open('changed')">Show all {{ changedRows().length }}</button>
        }
      </details>
    }

    @if (skipped().length > 0) {
      <h3>{{ result().dryRun ? 'What would be left alone, and why' : 'What was left alone, and why' }}</h3>
      @for (g of skipped(); track g.reason) {
        <details>
          <summary>{{ g.label }}: {{ n(g.rows.length, 'account') }}</summary>
          <ul>
            @for (t of shown(g.reason, g.rows); track t.id) {
              <li>
                <a class="who" [routerLink]="['/teacher', t.id]" target="_blank"><bdi>{{ t.name }}</bdi></a>
                <span class="what">{{ t.settings }}</span>
              </li>
            }
          </ul>
          @if (more(g.reason, g.rows)) {
            <button type="button" class="btn btn-link btn-sm" (click)="open(g.reason)">Show all {{ g.rows.length }}</button>
          }
        </details>
      }
      <p class="fine">An account can be in more than one of these lists: each setting is judged by itself.</p>
    }

    @if (result().notFound.length > 0) {
      <p class="fine">Not checked, because the account is closed or not active: {{ missing() }}.</p>
    }
  `,
  styles: [`
    .kpis { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 170px), 1fr)); gap: var(--s-3); margin-bottom: var(--s-4); }
    h3 { margin: var(--s-4) 0 var(--s-2); font-size: var(--t-base); font-weight: 650; }
    details { border: 1px solid var(--rule); border-radius: var(--r-md); margin-bottom: var(--s-2); background: var(--surface); }
    summary { min-height: 44px; padding: var(--s-3); font-size: var(--t-sm); font-weight: 600; color: var(--ink); cursor: pointer; }
    summary:focus-visible { outline: 2px solid var(--accent); outline-offset: -2px; }
    ul { list-style: none; margin: 0; padding: 0 var(--s-3) var(--s-2); }
    li { display: flex; flex-wrap: wrap; align-items: baseline; gap: var(--s-1) var(--s-3); padding: var(--s-2) 0; border-top: 1px solid var(--rule); font-size: var(--t-sm); }
    .who { font-weight: 550; color: var(--ink); overflow-wrap: anywhere; }
    .who:hover { color: var(--accent); }
    .id { font-size: 12px; color: var(--ink-3); font-variant-numeric: tabular-nums; }
    .what { margin-left: auto; color: var(--ink-2); }
    .fine { margin: var(--s-2) 0 0; font-size: 12px; color: var(--ink-3); }
  `],
})
export class TurnOnOutcomeComponent {
  readonly result = input.required<TurnOnResult>();
  /** `on` = turning settings on; `back` = taking a run back. */
  readonly way = input.required<'on' | 'back'>();

  private readonly opened = signal<Set<string>>(new Set());
  protected readonly n = count;

  protected readonly changedWord = computed(() => {
    const dry = this.result().dryRun;
    if (this.way() === 'on') return dry ? 'Would be turned on' : 'Turned on';
    return dry ? 'Would be taken back' : 'Taken back';
  });

  protected readonly bySetting = computed(
    () => Object.entries(this.result().changed).map(([k, v]) => `${settingLabel(k)} ${v}`).join(' · ') || null,
  );

  protected readonly changedRows = computed<NameRow[]>(() =>
    this.result().teachers.map((t) => ({
      id: t.teacherId, name: this.nameOf(t), code: t.code, settings: t.settings.map(settingLabel).join(', '),
    })),
  );

  /** One list per reason, the longest first; one line per account inside it. */
  protected readonly skipped = computed(() => {
    const groups = new Map<string, Map<number, NameRow>>();
    for (const s of this.result().skipped) {
      const rows = groups.get(s.reason) ?? new Map<number, NameRow>();
      const row = rows.get(s.teacherId);
      if (row) row.settings += `, ${settingLabel(s.setting)}`;
      else rows.set(s.teacherId, { id: s.teacherId, name: this.nameOf(s), settings: settingLabel(s.setting) });
      groups.set(s.reason, rows);
    }
    return [...groups].map(([reason, rows]) => ({ reason, label: reasonLabel(reason), rows: [...rows.values()] }))
      .sort((a, b) => b.rows.length - a.rows.length);
  });

  protected readonly missing = computed(() => this.result().notFound.map((id) => `#${id}`).join(', '));

  protected shown(key: string, rows: NameRow[]): NameRow[] {
    return this.opened().has(key) ? rows : rows.slice(0, FIRST);
  }
  protected more(key: string, rows: NameRow[]): boolean {
    return rows.length > FIRST && !this.opened().has(key);
  }
  protected open(key: string): void {
    this.opened.update((s) => new Set(s).add(key));
  }

  private nameOf(t: { teacherId: number; name: string }): string {
    return t.name || `Closed account #${t.teacherId}`;
  }
}
