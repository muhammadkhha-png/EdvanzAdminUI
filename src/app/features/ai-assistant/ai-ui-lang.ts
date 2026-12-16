import { Injectable, signal } from '@angular/core';

/** Interface language of the assistant pages (Bug reports, the assistant's settings). */
export type AiUiLang = 'en' | 'ar';

const STORAGE_KEY = 'edvanz-admin-ai-lang';

/**
 * The EN / ع switch the teacher forms carry, shared by the two assistant pages and remembered on
 * this browser. Arabic by default: the reports and the replies to teachers are Egyptian Arabic.
 * Sent as Accept-Language, so the server's own sentences come back in the same language.
 */
@Injectable({ providedIn: 'root' })
export class AiUiLangService {
  readonly lang = signal<AiUiLang>(read());

  set(lang: AiUiLang): void {
    this.lang.set(lang);
    try {
      localStorage.setItem(STORAGE_KEY, lang);
    } catch {
      // Private mode / storage off: the choice lasts for this page only.
    }
  }
}

function read(): AiUiLang {
  try {
    return localStorage.getItem(STORAGE_KEY) === 'en' ? 'en' : 'ar';
  } catch {
    return 'ar';
  }
}
