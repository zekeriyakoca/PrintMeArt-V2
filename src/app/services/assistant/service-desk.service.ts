import { computed, inject, Injectable, signal } from '@angular/core';
import { AssistantService } from './assistant.service';

/** What a product page tells the service assistant about its artwork, at the moment a message leaves */
export type ArtworkProvider = () => Record<string, unknown> | null;

/**
 * "Ask a question": one panel for the whole shop, opened from the footer and from a product page. The entries only
 * say that it is wanted; the panel itself (ServiceAssistantComponent, in the app's shell) is fetched the first time.
 * Kept small on purpose: this part is in the page from the start.
 */
@Injectable({ providedIn: 'root' })
export class ServiceDesk {
  private readonly assistant = inject(AssistantService);

  /** Asked for at least once: from then on the panel is on the page */
  readonly wanted = signal(false);
  readonly open = signal(false);
  /** Where it was opened from: the footer's question, or a product page's "Ask about this artwork" */
  readonly source = signal<'footer' | 'artwork'>('footer');
  /** The artwork of the product page the visitor is on; null anywhere else */
  readonly artwork = signal<ArtworkProvider | null>(null);
  /** That artwork's product id: a conversation about one artwork is not carried on about the next */
  readonly artworkId = signal<number | null>(null);

  /** Entries show only once the browser has heard the assistant is there: never in the server's page */
  readonly available = computed(() => this.assistant.available('service'));

  /** Asks whether the assistant is there, once the page itself is busy no more. Call it from afterNextRender */
  ask() {
    const ask = () => void this.assistant.isAvailable('service');
    if (typeof requestIdleCallback === 'function') requestIdleCallback(ask, { timeout: 4000 });
    else setTimeout(ask, 1500);
  }

  show(source: 'footer' | 'artwork') {
    this.source.set(source);
    this.wanted.set(true);
    this.open.set(true);
  }
}
