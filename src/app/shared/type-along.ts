import { isPlatformBrowser } from '@angular/common';
import { DestroyRef, effect, inject, PLATFORM_ID, Signal, untracked, WritableSignal } from '@angular/core';

/**
 * Keeps `typed` behind `words` like a typewriter: a typed character shows at once, words that arrive together (a search
 * term, a paste, the browser's own fill) are typed out one character every `keyMs`, and what was deleted goes at once.
 * The server writes the words whole. Call it where `inject` works.
 */
export function typeAlong(words: Signal<string>, typed: WritableSignal<string>, keyMs = 32): void {
  const isBrowser = isPlatformBrowser(inject(PLATFORM_ID));
  let timer: ReturnType<typeof setTimeout> | undefined;
  inject(DestroyRef).onDestroy(() => clearTimeout(timer));
  effect(() => {
    const target = words();
    untracked(() => {
      clearTimeout(timer);
      if (!isBrowser) return typed.set(target);
      const key = () => {
        const now = typed();
        if (target.startsWith(now)) typed.set(target.slice(0, now.length + 1));
        else {
          let same = 0;
          while (same < now.length && now[same] === target[same]) same++;
          typed.set(target.slice(0, same));
        }
        if (typed() !== target) timer = setTimeout(key, keyMs);
      };
      if (typed() !== target) key();
    });
  });
}
