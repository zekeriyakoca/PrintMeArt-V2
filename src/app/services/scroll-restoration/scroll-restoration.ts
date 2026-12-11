import { ViewportScroller, isPlatformBrowser } from '@angular/common';
import { NgZone, PLATFORM_ID, inject } from '@angular/core';
import { ActivatedRouteSnapshot, Router, Scroll } from '@angular/router';

/** How long a restored page may take to grow tall enough (its data comes in after the route is shown) */
const RESTORE_TIMEOUT_MS = 2500;

/** A product page always opens at its top, also when coming back to it */
const isProductDetail = (root: ActivatedRouteSnapshot) => {
  let route = root;
  while (route.firstChild) route = route.firstChild;
  return route.routeConfig?.path === 'products/:productId';
};

/**
 * Back/forward puts the page where it was left; every other navigation starts at the top.
 * Runs as an app initializer next to withInMemoryScrolling({ scrollPositionRestoration: 'disabled' }),
 * which still records the positions and emits them on Scroll events.
 */
export function initScrollRestoration() {
  if (!isPlatformBrowser(inject(PLATFORM_ID))) return;
  const router = inject(Router);
  const scroller = inject(ViewportScroller);
  const zone = inject(NgZone);
  scroller.setHistoryScrollRestoration('manual');

  let cancelRestore = () => {};
  router.events.subscribe((e) => {
    if (!(e instanceof Scroll)) return;
    cancelRestore();
    if (e.anchor) return; // anchorScrolling handles it
    if (!e.position || isProductDetail(router.routerState.snapshot.root)) {
      scroller.scrollToPosition([0, 0], { behavior: 'instant' });
      return;
    }
    cancelRestore = zone.runOutsideAngular(() => restore(scroller, e.position!));
  });
}

/** Scrolls to the position, trying again each frame while the page is still too short; stops when the user scrolls */
function restore(scroller: ViewportScroller, [x, y]: [number, number]) {
  const until = performance.now() + RESTORE_TIMEOUT_MS;
  let frame = 0;
  const stop = () => {
    cancelAnimationFrame(frame);
    for (const type of ['wheel', 'touchstart', 'keydown', 'mousedown']) window.removeEventListener(type, stop);
  };
  for (const type of ['wheel', 'touchstart', 'keydown', 'mousedown']) window.addEventListener(type, stop, { passive: true });
  const attempt = () => {
    scroller.scrollToPosition([x, y], { behavior: 'instant' });
    const [, now] = scroller.getScrollPosition();
    if (Math.abs(now - y) <= 1 || performance.now() > until) return stop();
    frame = requestAnimationFrame(attempt);
  };
  attempt();
  return stop;
}
