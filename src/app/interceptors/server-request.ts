import { HttpErrorResponse, HttpEvent, HttpHandlerFn, HttpRequest } from '@angular/common/http';
import { inject, InjectionToken, REQUEST, RESPONSE_INIT } from '@angular/core';
import { Observable, tap } from 'rxjs';
import { environment } from '../../environments/environment';

/** The gateway inside the cluster, so the server does not go out through the public domain. */
export const INTERNAL_API_URL = new InjectionToken<string | null>('INTERNAL_API_URL', { factory: () => null });

export const PUBLIC_API_URL = new URL(environment.serviceUrls.bff).origin;

/** Set on a page rendered while an API call failed; the server does not keep such a page (see server.ts) */
export const INCOMPLETE_RENDER_HEADER = 'x-render-incomplete';

/**
 * Sends an API request made while rendering a page on the server, on behalf of the visitor: the API
 * knows the shop from the Origin, and the gateway's rate limit counts the visitor's IP, not the server's.
 */
export function serverRequest(req: HttpRequest<unknown>, next: HttpHandlerFn): Observable<HttpEvent<unknown>> {
  const internalApiUrl = inject(INTERNAL_API_URL);
  const visitorIp = inject(REQUEST, { optional: true })?.headers.get('x-forwarded-for');
  const response = inject(RESPONSE_INIT, { optional: true });
  const url = internalApiUrl && req.url.startsWith(PUBLIC_API_URL) ? internalApiUrl + req.url.slice(PUBLIC_API_URL.length) : req.url;

  return next(
    req.clone({
      url,
      setHeaders: { Origin: environment.siteUrl, ...(visitorIp ? { 'X-Forwarded-For': visitorIp } : {}) },
    }),
  ).pipe(
    tap({
      // A page missing a part (a price table cut off by the rate limit, an API that was down) is shown, but not kept
      // for the next visitor; a plain not-found answer is part of a complete page
      error: (error: unknown) => {
        const status = error instanceof HttpErrorResponse ? error.status : 0;
        if (status >= 400 && status < 500 && status !== 429) return;
        if (!response) return;
        if (!(response.headers instanceof Headers)) response.headers = new Headers(response.headers);
        response.headers.set(INCOMPLETE_RENDER_HEADER, '1');
      },
    }),
  );
}
