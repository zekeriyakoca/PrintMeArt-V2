import { Injectable, signal } from '@angular/core';
import type { SavedDesign } from './custom-design-memory';

/**
 * The saved design of a page, in one place. A page renders two purchase sidebars (phones, desktop): both read and
 * write the design here, so what they say about it (the return line, the saved line, the button) is the same on
 * both, and the gallery's badge asks here for the editor or for the design to go. Provided by the page.
 */
@Injectable()
export class DesignShelf {
  readonly saved = signal<SavedDesign | null>(null);
  /** Counted up when the page asks to edit the design; the sidebar on screen opens the editor */
  readonly editAsked = signal(0);
  /** Counted up when the page asks to remove the design */
  readonly removeAsked = signal(0);
}
