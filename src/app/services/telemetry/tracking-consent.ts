// The visitor's answer to the cookie banner. Tracking is on until they choose "Only essentials" ('denied').
const CONSENT_KEY = 'cookie-consent-status';

export type ConsentDecision = 'granted' | 'denied';

export function readConsent(): ConsentDecision | null {
  try {
    const stored = localStorage.getItem(CONSENT_KEY);
    return stored === 'granted' || stored === 'denied' ? stored : null;
  } catch {
    return null;
  }
}

export function storeConsent(decision: ConsentDecision): void {
  try {
    localStorage.setItem(CONSENT_KEY, decision);
  } catch {
    // Storage blocked: the choice holds for this visit only
  }
}

/** True for the storage event another tab gets when the visitor refuses there */
export function isRefusalFromOtherTab(event: StorageEvent): boolean {
  return event.key === CONSENT_KEY && event.newValue === 'denied';
}

// Google (_ga, _gid, _gat, _gac, _gcl), Meta (_fbp, _fbc) and PostHog (ph_, __ph_, and the dmn_chk_ it tests the domain with)
const TRACKING_COOKIES = /^(_ga|_gid|_gcl|_fbp|_fbc|ph_|__ph_|dmn_chk_)/;
// The same tags' storage, and our own analytics ids. The guest's `session_id` stays: the basket and checkout are keyed on it.
const TRACKING_STORAGE = /^(_ga|_gcl|_fbp|_fbc|ph_|__ph_|lastExternalReferrer|pma_anonymous_id$|pma_visit_session$|pma_tracked_orders$)/;

/** Removes what the tracking tags and our own analytics left in this browser */
export function clearTrackingStorage(): void {
  for (const pair of document.cookie.split(';')) {
    const name = pair.split('=')[0].trim();
    if (TRACKING_COOKIES.test(name)) expireCookie(name);
  }
  clearMatchingKeys(() => localStorage);
  clearMatchingKeys(() => sessionStorage);
}

/** A cookie goes only when its domain matches, and the tags set theirs on the widest domain they can */
function expireCookie(name: string): void {
  const expired = `${name}=; path=/; expires=Thu, 01 Jan 1970 00:00:00 GMT`;
  document.cookie = expired;
  const labels = window.location.hostname.split('.');
  for (let i = 0; i < labels.length - 1; i++) {
    document.cookie = `${expired}; domain=${labels.slice(i).join('.')}`;
  }
}

function clearMatchingKeys(getStorage: () => Storage): void {
  try {
    const storage = getStorage();
    Object.keys(storage)
      .filter((key) => TRACKING_STORAGE.test(key))
      .forEach((key) => storage.removeItem(key));
  } catch {
    // Storage blocked: nothing was kept either
  }
}
