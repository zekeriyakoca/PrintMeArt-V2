import { HttpClient, HttpContext, HttpErrorResponse } from '@angular/common/http';
import { isPlatformBrowser } from '@angular/common';
import { inject, Injectable, PLATFORM_ID, signal } from '@angular/core';
import { firstValueFrom, timeout } from 'rxjs';
import { environment } from '../../../environments/environment';
import { getSessionIdBrowser } from '../../interceptors/authentication.interceptor';
import { SILENT_ERRORS } from '../../interceptors/error.interceptor';

/** The assistants the shop has; one status request asks for all of them, so every entry point shares its answer */
export const ASSISTANT_KEYS = ['help-me-decide', 'find-my-art', 'service'] as const;
export type AssistantKey = (typeof ASSISTANT_KEYS)[number];

/** One picture for the assistant to look at: a JPEG, base64 without the data: prefix */
export interface AssistantImage {
  mediaType: 'image/jpeg';
  data: string;
}

export interface AssistantChatRequest {
  /** null starts a conversation */
  conversationId: string | null;
  assistantKey: string;
  language: string;
  /** The page's path, e.g. /nl/ontwerp */
  page: string;
  message: string;
  /** Anything the assistant should know about the page, at most 16 KB as JSON; passed to the model as data */
  context: unknown;
  /** Taken once per conversation */
  image?: AssistantImage;
}

export interface AssistantChatReply {
  conversationId: string;
  messageId: string;
  reply: string;
  /** What the assistant answered besides its text, in the shape its definition gives it (scripts/assistant/definitions) */
  data: Record<string, unknown> | null;
  remainingMessages: number;
}

/**
 * Why a message got no answer. The first three are the visitor's limits (429). `unavailable`: the assistant is
 * switched off or its budget is used up (429 with that code), it is not known (404), or the service is down (503).
 * `failed` is anything else: no connection, a timeout, a refused request (400)
 */
export type AssistantFailure = 'rate_limited' | 'conversation_limit' | 'daily_limit' | 'unavailable' | 'failed';

export class AssistantError extends Error {
  constructor(readonly code: AssistantFailure) {
    super(code);
  }
}

export type AssistantOutcome = 'applied' | 'dismissed' | 'clicked';

/** How long one status answer is good for; the service asks for exactly this */
const STATUS_MEMO_MS = 60_000;
/** The gateway gives the service 60 s for an answer; a little over that, the panel stops waiting */
const CHAT_TIMEOUT_MS = 65_000;
const LIMIT_CODES: readonly AssistantFailure[] = ['rate_limited', 'conversation_limit', 'daily_limit', 'unavailable'];

/** The panel shows every failure itself, in its own words: never a toast */
const silent = () => ({ context: new HttpContext().set(SILENT_ERRORS, true) });

/**
 * Talks to Assistant.API (eCommBone docs/architecture/assistant-api.md): which assistants are there, one chat turn,
 * and what came of a conversation. Browser only: a page rendered on the server is kept for a day and shown to every
 * visitor, so nothing here may be fetched or decided there.
 */
@Injectable({ providedIn: 'root' })
export class AssistantService {
  private readonly http = inject(HttpClient);
  private readonly browser = isPlatformBrowser(inject(PLATFORM_ID));
  private readonly url = `${environment.serviceUrls['assistant-api']}/assistant/v1`;
  private statusMemo: { at: number; assistants: Promise<Record<string, boolean>> } | null = null;
  /** What the last status answer said, and what a chat turn has said since */
  private readonly known = signal<Record<string, boolean>>({});
  /** Assistants whose panel could not be fetched on this page: whatever the service says, there is nothing to open */
  private readonly panelLost = signal<readonly string[]>([]);

  /**
   * Whether an assistant's entry points show, as a signal read: false until `isAvailable` has an answer, and false
   * again as soon as a chat turn says the assistant is off
   */
  available(key: AssistantKey): boolean {
    return this.known()[key] === true && !this.panelLost().includes(key);
  }

  /** The panel's code could not be fetched (AssistantLostDirective): the assistant's entries hide for as long as this page lives */
  lost(key: AssistantKey) {
    this.panelLost.update((lost) => (lost.includes(key) ? lost : [...lost, key]));
  }

  /**
   * Whether an assistant can be talked to now. False on the server, while the service cannot be reached and for a
   * key it does not know: an entry point then simply stays hidden
   */
  isAvailable(key: AssistantKey): Promise<boolean> {
    if (!this.browser) return Promise.resolve(false);
    return this.status().then((assistants) => assistants[key] === true);
  }

  /** One answer per minute for the whole page, however many entry points ask */
  private status(): Promise<Record<string, boolean>> {
    const now = Date.now();
    if (!this.statusMemo || now - this.statusMemo.at >= STATUS_MEMO_MS) {
      const request = this.http.get<{ assistants?: Record<string, boolean> }>(`${this.url}/status`, { params: { keys: ASSISTANT_KEYS.join(',') }, ...silent() });
      this.statusMemo = {
        at: now,
        assistants: firstValueFrom(request)
          .then(
            (answer) => answer?.assistants ?? {},
            () => ({}),
          )
          .then((assistants) => {
            this.known.set(assistants);
            return assistants;
          }),
      };
    }
    return this.statusMemo.assistants;
  }

  /** A chat turn said the assistant is off or gone: its entry points hide until the next status answer says otherwise */
  private markOff(key: string) {
    this.known.update((known) => ({ ...known, [key]: false }));
    const memo = this.statusMemo;
    if (memo) this.statusMemo = { at: memo.at, assistants: memo.assistants.then((assistants) => ({ ...assistants, [key]: false })) };
  }

  /** One turn: the visitor's message with the page's context, and the assistant's answer. Rejects with an AssistantError */
  async chat(request: AssistantChatRequest): Promise<AssistantChatReply> {
    if (!this.browser) throw new AssistantError('failed');
    try {
      const body = { ...request, visitorId: getSessionIdBrowser() };
      return await firstValueFrom(this.http.post<AssistantChatReply>(`${this.url}/chat`, body, silent()).pipe(timeout(CHAT_TIMEOUT_MS)));
    } catch (error) {
      if (isSwitchedOff(error)) this.markOff(request.assistantKey);
      throw new AssistantError(failureOf(error));
    }
  }

  /** What the visitor did with the assistant's answer. Never waited for, and a failure changes nothing on the page */
  outcome(conversationId: string, outcome: AssistantOutcome, detail: Record<string, unknown> = {}): void {
    if (!this.browser) return;
    this.http
      .post<void>(`${this.url}/conversations/${encodeURIComponent(conversationId)}/outcome`, { visitorId: getSessionIdBrowser(), outcome, detail }, silent())
      .subscribe({ error: () => undefined });
  }
}

/** Error bodies are `{ code, error }` */
const codeOf = (error: HttpErrorResponse) => (error.error as { code?: unknown } | null)?.code;

/**
 * 429 `{ code }` is one of the visitor's limits, or says the assistant is switched off or out of budget; 404 is an
 * assistant the service does not know; 503 is a real outage. The rest is one plain failure
 */
function failureOf(error: unknown): AssistantFailure {
  if (!(error instanceof HttpErrorResponse)) return 'failed';
  if (error.status === 503 || error.status === 404) return 'unavailable';
  if (error.status !== 429) return 'failed';
  return LIMIT_CODES.find((known) => known === codeOf(error)) ?? 'rate_limited';
}

/** The assistant itself is off or gone (not a passing outage) */
function isSwitchedOff(error: unknown): boolean {
  return error instanceof HttpErrorResponse && (error.status === 404 || (error.status === 429 && codeOf(error) === 'unavailable'));
}
