import { ErrorHandler, Injectable, Injector, inject } from '@angular/core';
import { AnalyticsService } from '../services/telemetry/analytics.service';
import { NavigationError } from '@angular/router';

/**
 * After a deploy, a tab opened before it still asks for the old script files, which are gone: the page breaks on
 * the next click. Such a failed load reloads the page once (to where the visitor was heading), so the new files load.
 */
const CHUNK_FAILURE = /Failed to fetch dynamically imported module|Importing a module script failed|error loading dynamically imported module|ChunkLoadError/i;
const RELOADED_AT = 'stale-chunk-reload-at';

export function isStaleChunkError(error: unknown): boolean {
  const message = error instanceof Error ? `${error.name}: ${error.message}` : String(error ?? '');
  return CHUNK_FAILURE.test(message);
}

/** Reloads to the given address, unless that was just tried: a broken deploy must not loop */
export function reloadForStaleChunks(url?: string): boolean {
  if (typeof window === 'undefined') return false;
  try {
    const last = Number(sessionStorage.getItem(RELOADED_AT) ?? 0);
    if (Date.now() - last < 30_000) return false;
    sessionStorage.setItem(RELOADED_AT, String(Date.now()));
  } catch {
    // No session storage (private mode): reload anyway, once per page
  }
  if (url) window.location.assign(url);
  else window.location.reload();
  return true;
}

/** Every error Angular catches: a stale script file (a `@defer` section) reloads the page; the rest goes to PostHog Error tracking */
@Injectable()
export class AppErrorHandler extends ErrorHandler {
  private readonly injector = inject(Injector);

  override handleError(error: unknown): void {
    if (isStaleChunkError(error) && reloadForStaleChunks()) return;
    super.handleError(error);
    try {
      // Looked up on use: the error handler is made before the services it would depend on
      this.injector.get(AnalyticsService).captureException(error);
    } catch {
      // Reporting must never break the page
    }
  }
}

/** A page that fails to load on navigation: reload straight to it */
export function handleStaleChunkNavigation(event: NavigationError): void {
  if (isStaleChunkError(event.error)) reloadForStaleChunks(event.url);
}
