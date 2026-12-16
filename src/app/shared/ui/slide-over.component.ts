import {
  AfterViewInit, Component, ElementRef, HostListener, OnDestroy, input, output, viewChild,
} from '@angular/core';

/**
 * Right-hand detail panel (a full-screen sheet on phones). The OWNER keeps it in the URL
 * (e.g. ?parent=12) so a refresh or a shared link reopens it, and renders it only while open.
 * Esc and the backdrop close it; focus moves in on open, is kept inside, and returns to the
 * element that opened it.
 */
@Component({
  selector: 'app-slide-over',
  standalone: true,
  template: `
    <div class="backdrop" (click)="closed.emit()" aria-hidden="true"></div>
    <aside #panel class="panel" [class.wide]="wide()" role="dialog" aria-modal="true" [attr.aria-label]="title()" tabindex="-1">
      <header class="head">
        <h2 class="title">{{ title() }}</h2>
        <button type="button" class="close" (click)="closed.emit()" aria-label="Close">✕</button>
      </header>
      <div class="body"><ng-content /></div>
    </aside>
  `,
  styles: [`
    :host { position: fixed; inset: 0; z-index: var(--z-drawer); }
    .backdrop { position: absolute; inset: 0; background: rgba(18, 22, 31, .32); }
    .panel { position: absolute; inset-block: 0; inset-inline-end: 0; width: min(560px, 100vw);
      display: flex; flex-direction: column; background: var(--paper); box-shadow: var(--lift-modal);
      animation: in .2s cubic-bezier(.23, 1, .32, 1); outline: none; }
    .panel.wide { width: min(1040px, 100vw); }
    .head { display: flex; align-items: center; justify-content: space-between; gap: var(--s-3);
      padding: var(--s-4) var(--s-5); border-bottom: 1px solid var(--rule); background: var(--surface); }
    .title { margin: 0; font-size: var(--t-md); font-weight: 700; color: var(--ink); }
    .close { width: 40px; height: 40px; border: 0; border-radius: var(--r-md); background: transparent;
      font-size: 18px; color: var(--ink-2); cursor: pointer; }
    .close:hover { background: var(--quiet-soft); }
    .close:focus-visible { outline: 2px solid var(--accent); }
    .body { flex: 1; overflow-y: auto; padding: var(--s-5); }
    @keyframes in { from { transform: translateX(24px); opacity: 0; } }
    @media (prefers-reduced-motion: reduce) { .panel { animation: none; } }
    @media (max-width: 640px) { .panel, .panel.wide { width: 100vw; } .body { padding: var(--s-4); } }
  `],
})
export class SlideOverComponent implements AfterViewInit, OnDestroy {
  readonly title = input.required<string>();
  /** Opt-in wider panel (a form beside its live preview). Default width is unchanged. */
  readonly wide = input(false);
  readonly closed = output<void>();

  private readonly panel = viewChild.required<ElementRef<HTMLElement>>('panel');
  private readonly returnFocusTo = document.activeElement as HTMLElement | null;

  ngAfterViewInit(): void {
    this.panel().nativeElement.focus();
    document.body.style.overflow = 'hidden';
  }

  ngOnDestroy(): void {
    document.body.style.overflow = '';
    this.returnFocusTo?.focus?.();
  }

  @HostListener('document:keydown', ['$event'])
  onKey(e: KeyboardEvent): void {
    // A dialog opened FROM the panel (e.g. reset password) owns the keyboard until it closes:
    // Esc must close that dialog, not the panel behind it.
    if (document.querySelector('app-modal')) return;
    if (e.key === 'Escape') { e.preventDefault(); this.closed.emit(); return; }
    if (e.key !== 'Tab') return;
    const focusables = Array.from(this.panel().nativeElement.querySelectorAll<HTMLElement>(
      'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])',
    )).filter((el) => !el.hasAttribute('disabled'));
    if (focusables.length === 0) return;
    const first = focusables[0];
    const last = focusables[focusables.length - 1];
    if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
  }
}
