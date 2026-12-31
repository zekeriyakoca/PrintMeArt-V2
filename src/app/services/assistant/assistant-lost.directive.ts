import { Directive, effect, inject, input } from '@angular/core';
import { AssistantKey, AssistantService } from './assistant.service';

/**
 * Stands in the `@error` block of the `@defer` that fetches an assistant's panel. The panel's code could not be
 * fetched (a page from before a deploy asks for a file that is gone): the assistant's entries leave the page, so
 * no button is left that does nothing. A reload brings them back.
 *
 *   @defer (when wanted()) { <app-…-panel /> } @error { <span hidden appAssistantLost="service"></span> }
 */
@Directive({ selector: '[appAssistantLost]' })
export class AssistantLostDirective {
  readonly key = input.required<AssistantKey>({ alias: 'appAssistantLost' });

  constructor() {
    const assistant = inject(AssistantService);
    effect(() => assistant.lost(this.key()));
  }
}
