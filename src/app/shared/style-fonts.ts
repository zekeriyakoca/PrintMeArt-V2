import { signal } from '@angular/core';
import { StyleId, loadStyleFonts } from './design-styles';

const ready = signal<ReadonlySet<StyleId>>(new Set());
const asked = new Set<StyleId>();

/**
 * Whether a style's fonts are there. Read it where the style's text is set (a computed, a template): text is measured
 * with its fonts, so it is not set before them. The first read of a style fetches its fonts, so only styles that are
 * shown fetch any; the answer turns true when they have arrived
 */
export function styleFontsReady(id: StyleId): boolean {
  if (typeof document === 'undefined') return false;
  if (!asked.has(id)) {
    asked.add(id);
    loadStyleFonts(id).then(() => ready.update((styles) => new Set(styles).add(id)));
  }
  return ready().has(id);
}
