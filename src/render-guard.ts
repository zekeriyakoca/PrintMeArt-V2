import { lookup, reverse } from 'node:dns/promises';
import type { ServerResponse } from 'node:http';

/**
 * How many pages one visitor (one IP) may have rendered per minute on one server; a page already kept is free.
 * A person renders one page per visit, the rest is browsed in the browser, so only a crawler comes near this.
 * On 2026-12-15 a crawler asked for ~220 new pages a minute from one IP and both servers ran out of memory.
 */
export const RENDERS_PER_MINUTE = 60;

const WINDOW_MS = 60_000;

/**
 * Search crawlers that may render as many pages as they like, once their IP is proven theirs: the IP's host name
 * (reverse DNS) must end in one of the domains, and that name must point back at the same IP. A user agent alone
 * proves nothing, anyone can send it. Google covers search, Merchant Center (Storebot) and Ads.
 */
const TRUSTED_CRAWLERS: { agent: RegExp; domains: string[] }[] = [
  {
    agent: /Googlebot|Google-InspectionTool|Storebot-Google|AdsBot-Google|GoogleOther|Mediapartners-Google|Google-Extended/i,
    // Not googleusercontent.com: any Google Cloud machine has a name there
    domains: ['.googlebot.com', '.google.com'],
  },
  { agent: /bingbot|BingPreview|msnbot|AdIdxBot/i, domains: ['.search.msn.com'] },
  { agent: /Applebot/i, domains: ['.applebot.apple.com'] },
  { agent: /Amazonbot/i, domains: ['.crawl.amazonbot.amazon'] },
  { agent: /YandexBot|YandexImages/i, domains: ['.yandex.ru', '.yandex.net', '.yandex.com'] },
];

const counts = new Map<string, { count: number; resetAt: number; refused: boolean }>();
const verified = new Map<string, { trusted: boolean; expires: number }>();
const checking = new Map<string, Promise<boolean>>();
let sweptAt = 0;

export interface RenderDecision {
  allowed: boolean;
  /** Seconds until this IP may render again */
  retryAfter: number;
  /** The IP's first refusal in this minute, worth a line in the log */
  firstRefusal: boolean;
}

/** Counts a render for the IP; over the limit, a proven search crawler still goes ahead */
export async function allowRender(ip: string, userAgent: string, now = Date.now()): Promise<RenderDecision> {
  sweep(now);
  let entry = counts.get(ip);
  if (!entry || entry.resetAt <= now) {
    entry = { count: 0, resetAt: now + WINDOW_MS, refused: false };
    counts.set(ip, entry);
  }
  entry.count++;
  const retryAfter = Math.max(1, Math.ceil((entry.resetAt - now) / 1000));
  if (entry.count <= RENDERS_PER_MINUTE) return { allowed: true, retryAfter, firstRefusal: false };
  if (await isTrustedCrawler(ip, userAgent, now)) return { allowed: true, retryAfter, firstRefusal: false };
  const firstRefusal = !entry.refused;
  entry.refused = true;
  return { allowed: false, retryAfter, firstRefusal };
}

/**
 * Renders under way at once on this server. A render holds a page's worth of memory until it is sent, so many visitors
 * at the same moment (a crawler spread over many IPs) could still run the server out of memory. A few more wait their
 * turn; past that the visitor is asked to come back in a few seconds.
 */
const MAX_RENDERS = 8;
const MAX_WAITING = 32;
let rendering = 0;
const waiting: (() => void)[] = [];

/**
 * A render slot for this response, 'full' when the server has no room, or 'gone' when the visitor left before their turn.
 * The slot comes back by itself when the response closes, and a visitor who leaves while waiting leaves the line: on
 * 2027-01-02 slots handed to visitors already gone never came back, and every page not kept answered 503.
 */
export async function takeRenderSlot(res: ServerResponse): Promise<(() => void) | 'full' | 'gone'> {
  if (res.destroyed || res.closed) return 'gone';
  let given = false;
  const release = () => {
    if (given) return;
    given = true;
    // The slot goes straight to the next one waiting, or back to the pool
    const next = waiting.shift();
    if (next) next();
    else rendering--;
  };
  if (rendering < MAX_RENDERS) {
    rendering++;
    res.once('close', release);
    return release;
  }
  if (waiting.length >= MAX_WAITING) return 'full';
  return new Promise((resolve) => {
    const turn = () => {
      res.off('close', leave);
      res.once('close', release);
      resolve(release);
    };
    const leave = () => {
      waiting.splice(waiting.indexOf(turn), 1);
      resolve('gone');
    };
    waiting.push(turn);
    res.once('close', leave);
  });
}

/** The visitor's IP as Traefik saw it; Traefik drops any x-forwarded-for the visitor sent, so the first one is real */
export function clientIp(forwardedFor: string | undefined, socketAddress: string | undefined): string {
  return forwardedFor?.split(',')[0].trim() || socketAddress?.replace(/^::ffff:/, '') || 'unknown';
}

async function isTrustedCrawler(ip: string, userAgent: string, now: number): Promise<boolean> {
  const crawler = TRUSTED_CRAWLERS.find((c) => c.agent.test(userAgent));
  if (!crawler) return false;
  const known = verified.get(ip);
  if (known && known.expires > now) return known.trusted;

  // Requests of one IP arriving together share one lookup
  let pending = checking.get(ip);
  if (!pending) {
    pending = verifyCrawler(ip, crawler.domains, now).finally(() => checking.delete(ip));
    checking.set(ip, pending);
  }
  return pending;
}

async function verifyCrawler(ip: string, domains: string[], now: number): Promise<boolean> {
  let trusted = false;
  let keepFor = 10 * 60_000;
  try {
    const hosts = await withTimeout(reverse(ip), 2000);
    for (const host of hosts) {
      if (!domains.some((domain) => host.toLowerCase().endsWith(domain))) continue;
      const addresses = await withTimeout(lookup(host, { all: true }), 2000);
      if (addresses.some((a) => a.address === ip)) {
        trusted = true;
        break;
      }
    }
  } catch (error) {
    // The IP has no name: not a crawler of theirs. DNS slow or failing proves nothing either way: asked again soon,
    // so a real crawler is not turned away for long by one bad lookup
    const code = (error as { code?: string }).code;
    if (code !== 'ENOTFOUND' && code !== 'ENODATA') keepFor = 30_000;
  }
  verified.set(ip, { trusted, expires: now + (trusted ? 24 * 3600_000 : keepFor) });
  return trusted;
}

function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  return Promise.race([promise, new Promise<T>((_, reject) => setTimeout(() => reject(new Error('dns timeout')), ms))]);
}

/** Drops counters and answers that ran out, once a minute, so the maps stay small */
function sweep(now: number) {
  if (now - sweptAt < WINDOW_MS) return;
  sweptAt = now;
  for (const [ip, entry] of counts) if (entry.resetAt <= now) counts.delete(ip);
  for (const [ip, entry] of verified) if (entry.expires <= now) verified.delete(ip);
}
