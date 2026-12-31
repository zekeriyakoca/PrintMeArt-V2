import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { PLATFORM_ID } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { environment } from '../../../environments/environment';
import { SILENT_ERRORS } from '../../interceptors/error.interceptor';
import { AssistantChatRequest, AssistantError, AssistantService } from './assistant.service';

describe('AssistantService', () => {
  const url = `${environment.serviceUrls['assistant-api']}/assistant/v1`;
  const isStatus = (request: { url: string }) => request.url === `${url}/status`;
  const message: AssistantChatRequest = { conversationId: null, assistantKey: 'help-me-decide', language: 'nl', page: '/nl/ontwerp', message: 'Hallo', context: { a: 1 } };
  let service: AssistantService;
  let http: HttpTestingController;

  function setUp(platform = 'browser') {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting(), { provide: PLATFORM_ID, useValue: platform }] });
    service = TestBed.inject(AssistantService);
    http = TestBed.inject(HttpTestingController);
  }

  /** The failure a chat turn ends in, for this answer of the service */
  async function failure(status: number, body: object | string | null): Promise<string> {
    const turn = service.chat(message).then(
      () => 'answered',
      (error: unknown) => (error instanceof AssistantError ? error.code : 'not an AssistantError'),
    );
    http.expectOne(`${url}/chat`).flush(body, { status, statusText: 'Error' });
    return turn;
  }

  afterEach(() => http.verify());

  it('asks the status once for every entry point, quietly, and keeps the answer for a minute', async () => {
    setUp();
    const noon = new Date(2027, 0, 1, 12, 0, 0).getTime();
    const clock = spyOn(Date, 'now').and.returnValue(noon);
    const first = service.isAvailable('help-me-decide');
    const second = service.isAvailable('find-my-art');
    const request = http.expectOne(isStatus);
    expect(request.request.params.get('keys')).toBe('help-me-decide,find-my-art,service');
    expect(request.request.context.get(SILENT_ERRORS)).toBeTrue();
    expect(service.available('help-me-decide')).toBeFalse();
    request.flush({ assistants: { 'help-me-decide': true, 'find-my-art': false } });
    expect(await first).toBeTrue();
    expect(await second).toBeFalse();
    expect(service.available('help-me-decide')).toBeTrue();

    clock.and.returnValue(noon + 59_000);
    void service.isAvailable('help-me-decide');
    http.expectNone(isStatus);

    clock.and.returnValue(noon + 61_000);
    void service.isAvailable('help-me-decide');
    http.expectOne(isStatus).flush({ assistants: {} });
  });

  it('keeps an assistant hidden when the service cannot be reached', async () => {
    setUp();
    const asked = service.isAvailable('help-me-decide');
    http.expectOne(isStatus).flush('', { status: 404, statusText: 'Not Found' });
    expect(await asked).toBeFalse();
    expect(service.available('help-me-decide')).toBeFalse();
  });

  it('asks nothing on the server', async () => {
    setUp('server');
    expect(await service.isAvailable('help-me-decide')).toBeFalse();
    await expectAsync(service.chat(message)).toBeRejected();
    service.outcome('c1', 'applied');
    http.expectNone(() => true);
  });

  it('sends a chat turn with the guest session as the visitor, quietly', async () => {
    setUp();
    const turn = service.chat(message);
    const request = http.expectOne(`${url}/chat`);
    expect(request.request.method).toBe('POST');
    expect(request.request.context.get(SILENT_ERRORS)).toBeTrue();
    expect(request.request.body).toEqual(jasmine.objectContaining({ ...message, visitorId: localStorage.getItem('session_id') }));
    expect(String(request.request.body.visitorId).length).toBeGreaterThanOrEqual(8);
    const reply = { conversationId: 'c1', messageId: 'm1', reply: 'Dag', data: null, remainingMessages: 11 };
    request.flush(reply);
    expect(await turn).toEqual(reply);
  });

  it('turns the limits and outages into states the panel can say', async () => {
    setUp();
    expect(await failure(429, { code: 'rate_limited', error: 'x' })).toBe('rate_limited');
    expect(await failure(429, { code: 'conversation_limit', error: 'x' })).toBe('conversation_limit');
    expect(await failure(429, { code: 'daily_limit', error: 'x' })).toBe('daily_limit');
    expect(await failure(429, null)).toBe('rate_limited');
    expect(await failure(503, { code: 'unavailable', error: 'x' })).toBe('unavailable');
    expect(await failure(400, { code: 'invalid_request', error: 'x' })).toBe('failed');
    expect(await failure(500, 'boom')).toBe('failed');
  });

  it('hides an assistant that a chat turn says is switched off or unknown, until the next status answer', async () => {
    setUp();
    const asked = service.isAvailable('help-me-decide');
    http.expectOne(isStatus).flush({ assistants: { 'help-me-decide': true } });
    await asked;

    // A passing outage hides nothing
    expect(await failure(503, { code: 'unavailable', error: 'x' })).toBe('unavailable');
    expect(service.available('help-me-decide')).toBeTrue();

    expect(await failure(429, { code: 'unavailable', error: 'x' })).toBe('unavailable');
    expect(service.available('help-me-decide')).toBeFalse();
    // Within the minute the kept status says the same
    expect(await service.isAvailable('help-me-decide')).toBeFalse();
    http.expectNone(isStatus);
  });

  it('hides an assistant the service does not know', async () => {
    setUp();
    const asked = service.isAvailable('help-me-decide');
    http.expectOne(isStatus).flush({ assistants: { 'help-me-decide': true } });
    await asked;
    expect(await failure(404, { code: 'unknown_assistant', error: 'x' })).toBe('unavailable');
    expect(service.available('help-me-decide')).toBeFalse();
  });

  it('posts what came of a conversation and stays quiet when that fails', () => {
    setUp();
    service.outcome('c 1', 'applied', { size: '40x60' });
    const request = http.expectOne(`${url}/conversations/c%201/outcome`);
    expect(request.request.body).toEqual({ visitorId: localStorage.getItem('session_id'), outcome: 'applied', detail: { size: '40x60' } });
    expect(request.request.context.get(SILENT_ERRORS)).toBeTrue();
    request.flush('', { status: 500, statusText: 'Server Error' });
  });
});
