import { Component, computed, input, signal } from '@angular/core';
import { PromotionDisplay } from '../../core/models/promotion.model';

/**
 * Live phone preview of an ad, in Arabic RTL, as the app draws it (plan Part 7): the home CARD
 * (16:9 picture, title, 2-line body with «اقرا أكتر», WhatsApp button, «مش دلوقتي») and the centre
 * POPUP (picture on top, ✕ close, the same buttons). Read-only — nothing here is tappable for real.
 */
@Component({
  selector: 'app-promotion-preview',
  standalone: true,
  template: `
    <div class="switch" role="group" aria-label="Preview">
      <button type="button" [class.on]="shown() === 'Card'" [attr.aria-pressed]="shown() === 'Card'"
              (click)="pick.set('Card')">Card on home</button>
      <button type="button" [class.on]="shown() === 'Popup'" [attr.aria-pressed]="shown() === 'Popup'"
              (click)="pick.set('Popup')">Popup</button>
    </div>
    @if (shown() !== display()) {
      <p class="hint">This ad is set to show as a {{ display() === 'Card' ? 'card' : 'popup' }}. This is only how it would look the other way.</p>
    }

    <div class="phone" aria-label="Phone preview in Arabic">
      <div class="screen" dir="rtl" lang="ar">
        <div class="appbar">الرئيسية</div>
        @if (shown() === 'Card') {
          <div class="ghost"></div>
          <article class="card">
            @if (imageSrc()) {
              <img class="img" [src]="imageSrc()" alt="" />
            }
            <div class="pad">
              <h3 class="t">{{ titleText() }}</h3>
              @if (body()) {
                <p class="b clamp">{{ body() }}</p>
                <span class="more">اقرا أكتر</span>
              }
              <div class="acts">
                @if (hasWhatsApp()) {
                  <span class="cta">{{ ctaText() }}</span>
                }
                <span class="later">مش دلوقتي</span>
              </div>
            </div>
          </article>
          <div class="ghost"></div>
        } @else {
          <div class="ghost"></div>
          <div class="ghost"></div>
          <div class="scrim">
            <article class="dialog">
              <span class="x" aria-hidden="true">✕</span>
              @if (imageSrc()) {
                <img class="img" [src]="imageSrc()" alt="" />
              }
              <div class="pad">
                <h3 class="t">{{ titleText() }}</h3>
                @if (body()) { <p class="b">{{ body() }}</p> }
                <div class="acts col">
                  @if (hasWhatsApp()) {
                    <span class="cta wide">{{ ctaText() }}</span>
                  }
                  <span class="later">مش دلوقتي</span>
                </div>
              </div>
            </article>
          </div>
        }
      </div>
    </div>
    @if (!hasWhatsApp()) {
      <p class="hint">No WhatsApp number, so the app shows no button — only «مش دلوقتي».</p>
    }
  `,
  styles: [`
    :host { display: block; }
    .switch { display: inline-flex; border: 1px solid var(--rule-strong); border-radius: var(--r-sm); overflow: hidden; margin-bottom: var(--s-2); }
    .switch button { min-height: 36px; padding: 0 var(--s-3); border: 0; background: var(--surface); color: var(--ink-2); font-size: var(--t-sm); cursor: pointer; }
    .switch button + button { border-inline-start: 1px solid var(--rule-strong); }
    .switch button.on { background: var(--accent-soft); color: var(--accent-ink); font-weight: 700; }
    .switch button:focus-visible { outline: 2px solid var(--accent); outline-offset: -2px; }
    .hint { font-size: var(--t-xs); color: var(--ink-3); margin: var(--s-2) 0; }

    .phone { width: 300px; max-width: 100%; margin: 0 auto; padding: 10px; border-radius: 34px; background: #12161f; box-shadow: var(--lift-pop); }
    .screen { position: relative; height: 560px; overflow: hidden; border-radius: 26px; background: #f4f5f7;
      font-family: 'Cairo', 'Noto Sans Arabic', 'Segoe UI', Tahoma, sans-serif; color: #12161f; }
    .appbar { padding: 14px 16px 10px; font-weight: 700; font-size: 15px; background: #fff; border-bottom: 1px solid #e4e7ec; }
    .ghost { height: 56px; margin: 12px; border-radius: 14px; background: #e9ebef; }

    .card { margin: 12px; border-radius: 14px; background: #fff; overflow: hidden; border: 1px solid #e4e7ec; }
    .img { display: block; width: 100%; aspect-ratio: 16 / 9; object-fit: cover; background: #e9ebef; }
    .pad { padding: 12px 14px 14px; }
    .t { margin: 0 0 4px; font-size: 15px; font-weight: 700; line-height: 1.5; overflow-wrap: anywhere; }
    .b { margin: 0; font-size: 13px; line-height: 1.7; color: #3d4657; white-space: pre-line; overflow-wrap: anywhere; }
    .clamp { display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }
    .more { display: inline-block; margin-top: 2px; font-size: 13px; font-weight: 700; color: #1d4ed8; }
    .acts { display: flex; flex-wrap: wrap; align-items: center; gap: 10px; margin-top: 12px; }
    .acts.col { flex-direction: column; align-items: stretch; text-align: center; }
    .cta { display: inline-flex; align-items: center; justify-content: center; min-height: 40px; padding: 0 16px;
      border-radius: 10px; background: #0f7b6c; color: #fff; font-size: 14px; font-weight: 700; }
    .cta.wide { width: 100%; }
    .later { font-size: 13px; font-weight: 600; color: #3d4657; padding: 8px 4px; }

    .scrim { position: absolute; inset: 0; display: flex; align-items: center; justify-content: center; padding: 18px;
      background: rgba(18, 22, 31, .45); }
    .dialog { position: relative; width: 100%; max-height: 100%; overflow: auto; border-radius: 20px; background: #fff; }
    .x { position: absolute; inset-block-start: 6px; inset-inline-end: 6px; z-index: 1; width: 36px; height: 36px; display: flex;
      align-items: center; justify-content: center; border-radius: 50%; background: rgba(255,255,255,.92); color: #12161f; font-size: 15px; }
  `],
})
export class PromotionPreviewComponent {
  readonly title = input('');
  readonly body = input<string | null>(null);
  readonly ctaLabel = input<string | null>(null);
  readonly imageSrc = input<string | null>(null);
  readonly whatsAppNumber = input<string | null>(null);
  readonly display = input<PromotionDisplay>('Card');

  /** The admin may peek at the other shape; until then the preview follows the chosen display. */
  protected readonly pick = signal<PromotionDisplay | null>(null);
  protected readonly shown = computed<PromotionDisplay>(() => this.pick() ?? this.display());

  protected readonly titleText = computed(() => this.title().trim() || 'عنوان الإعلان');
  protected readonly ctaText = computed(() => (this.ctaLabel() ?? '').trim() || 'اعرف أكتر');
  protected readonly hasWhatsApp = computed(() => !!(this.whatsAppNumber() ?? '').trim());
}
