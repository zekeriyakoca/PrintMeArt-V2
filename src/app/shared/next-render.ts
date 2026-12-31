import { Injector, afterNextRender } from '@angular/core';

/**
 * Resolves once the page has rendered again: every change made before the call has reached the templates, and the
 * effects that answer to it have run. A timer is no stand-in: the page gathers the changes of one click into one
 * render that comes a frame later, so a timer of nothing fires before it.
 */
export function nextRender(injector: Injector): Promise<void> {
  return new Promise((resolve) => afterNextRender(() => resolve(), { injector }));
}
