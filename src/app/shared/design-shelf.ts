import { Injectable, signal } from '@angular/core';
import type { SavedDesign } from './custom-design-memory';

/** A purchase sidebar, as far as the page's other one needs to know it */
export interface SidebarOnPage {
  /** This copy is the one the visitor sees now */
  isOnScreen(): boolean;
}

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
  /**
   * The page's sidebars. Which of the two is on screen can change while the page is open (a tablet is turned), so
   * what one of them is asked to do for the page (the assistant's proposal) is done by the one that is seen
   */
  readonly sidebars = new Set<SidebarOnPage>();
}
