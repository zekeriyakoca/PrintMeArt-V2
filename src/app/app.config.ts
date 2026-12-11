import { provideRouter, withInMemoryScrolling, withNavigationErrorHandler } from '@angular/router';
import {
  ApplicationConfig,
  ErrorHandler,
  provideZoneChangeDetection,
  APP_INITIALIZER,
  inject,
  provideAppInitializer,
} from '@angular/core';
import { provideHttpClient, withFetch, withInterceptors } from '@angular/common/http';
import { provideClientHydration, withEventReplay, withHttpTransferCacheOptions, withIncrementalHydration } from '@angular/platform-browser';
import { provideLanguageBase } from './services/i18n/language.service';
import { TranslationService } from './services/i18n/translation.service';
import { SeoService } from './services/seo/seo.service';
import { initScrollRestoration } from './services/scroll-restoration/scroll-restoration';

import { routes } from './app.routes';
import { AuthenticationInterceptor } from './interceptors/authentication.interceptor';
import { ErrorInterceptor } from './interceptors/error.interceptor';
import { AuthenticationService } from './services/authentication/authentication.service';
import { handleStaleChunkNavigation, AppErrorHandler } from './shared/stale-chunk-reload';

/**
 * App initializer that checks auth state on startup.
 * This ensures the session is validated before the app renders.
 */
function initializeAuth(authService: AuthenticationService) {
  return () => authService.checkAuthState();
}

export const appConfig: ApplicationConfig = {
  providers: [
    provideZoneChangeDetection({ eventCoalescing: true }),
    provideHttpClient(
      withFetch(),
      withInterceptors([AuthenticationInterceptor, ErrorInterceptor]),
    ),
    // Server-rendered pages are taken over in place; data fetched on the server is reused for that first render
    // Product searches are POSTs, so they are cached too
    // Sections inside `@defer (hydrate on viewport)` are taken over only once they scroll into view
    provideClientHydration(withEventReplay(), withIncrementalHydration(), withHttpTransferCacheOptions({ includePostRequests: true })),
    provideLanguageBase(),
    provideAppInitializer(() => inject(TranslationService).load()),
    provideAppInitializer(() => inject(SeoService).init()),
    // Back/forward returns to where the page was left (product pages open at the top); see initScrollRestoration
    provideAppInitializer(initScrollRestoration),
    provideRouter(
      routes,
      withInMemoryScrolling({
        anchorScrolling: 'enabled',
        scrollPositionRestoration: 'disabled',
      }),
      // A tab from before the last deploy asks for script files that are gone: reload once to the page it was opening
      withNavigationErrorHandler(handleStaleChunkNavigation),
    ),
    { provide: ErrorHandler, useClass: AppErrorHandler },
    // Initialize auth state on app startup
    {
      provide: APP_INITIALIZER,
      useFactory: initializeAuth,
      deps: [AuthenticationService],
      multi: true,
    },
  ],
};
