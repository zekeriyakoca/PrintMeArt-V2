import { APP_BASE_HREF } from '@angular/common';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of, throwError } from 'rxjs';
import { ContactService } from '../../services/contact/contact.service';
import { SeoService } from '../../services/seo/seo.service';
import { AnalyticsService } from '../../services/telemetry/analytics.service';
import { ASKED_STATE } from '../../shared/art-request-path';
import { ArtRequestComponent } from './art-request.component';

describe('ArtRequestComponent', () => {
  let fixture: ComponentFixture<ArtRequestComponent>;
  let page: HTMLElement;
  let contact: jasmine.SpyObj<ContactService>;
  let analytics: jasmine.SpyObj<AnalyticsService>;

  async function open(searched?: string) {
    history.replaceState(searched ? { [ASKED_STATE]: searched } : null, '');
    contact = jasmine.createSpyObj('ContactService', ['submitContactForm']);
    contact.submitContactForm.and.returnValue(of({ success: true }));
    analytics = jasmine.createSpyObj('AnalyticsService', ['trackArtRequested']);
    await TestBed.configureTestingModule({
      imports: [ArtRequestComponent],
      providers: [
        provideRouter([]),
        { provide: APP_BASE_HREF, useValue: '/en' },
        { provide: ContactService, useValue: contact },
        { provide: AnalyticsService, useValue: analytics },
        { provide: SeoService, useValue: { setPage: () => undefined, absoluteUrl: (language: string, path: string) => `/${language}${path}` } },
      ],
    }).compileComponents();
    fixture = TestBed.createComponent(ArtRequestComponent);
    page = fixture.nativeElement;
    await settle();
  }

  afterEach(() => history.replaceState(null, ''));

  async function settle() {
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  }

  const errors = () => page.querySelectorAll('.err').length;
  const artwork = () => page.querySelector<HTMLInputElement>('#ask-artwork')!;

  async function type(selector: string, value: string) {
    const field = page.querySelector<HTMLInputElement>(selector)!;
    field.value = value;
    field.dispatchEvent(new Event('input'));
    await settle();
  }

  async function send() {
    page.querySelector<HTMLButtonElement>('button[type="submit"]')!.click();
    await settle();
  }

  it('asks for the artwork and an e-mail address, nothing else', async () => {
    await open();
    expect(page.querySelectorAll('form .in').length).toBe(2);
    await send();
    expect(errors()).toBe(2);
    expect(contact.submitContactForm).not.toHaveBeenCalled();
    await type('#ask-artwork', 'Monet, Water Lilies');
    await type('#ask-email', 'anna@example');
    await send();
    expect(errors()).toBe(1);
    expect(contact.submitContactForm).not.toHaveBeenCalled();
  });

  it('types the words into the letter, which keeps them once sent', async () => {
    await open();
    expect(page.querySelector('.paper .dear')!.textContent).toBeTruthy();
    expect(page.querySelectorAll('.paper .blank .ghost').length).toBe(2);
    await type('#ask-artwork', 'The Night Watch');
    // One character at a time
    await new Promise((resolve) => setTimeout(resolve, 900));
    await settle();
    expect(page.querySelector('.paper .said')!.textContent).toBe('The Night Watch');
    await type('#ask-email', 'anna@example.com');
    await send();
    const said = [...page.querySelectorAll('.paper--sent .said')].map((line) => line.textContent);
    expect(said).toEqual(['The Night Watch', 'anna@example.com']);
    expect(page.querySelector('.postmark')).not.toBeNull();
    expect(page.querySelector('.reply')).not.toBeNull();
  });

  it('sends the request through the contact form', async () => {
    await open();
    await type('#ask-artwork', '  Monet, Water Lilies ');
    await type('#ask-email', 'anna@example.com');
    await send();
    const sent = contact.submitContactForm.calls.mostRecent().args[0];
    expect(sent.subject).toBe('Artwork request');
    expect(sent.email).toBe('anna@example.com');
    expect(sent.name).toBeTruthy();
    expect(sent.message.endsWith('Monet, Water Lilies')).toBeTrue();
    expect(analytics.trackArtRequested).toHaveBeenCalledOnceWith(false);
    expect(page.querySelector('form')).toBeNull();
    expect(page.querySelector('.sent')).not.toBeNull();
    expect(page.querySelector('.paper--sent')!.textContent).toContain('anna@example.com');
  });

  it('opens with the search of the list the visitor came from, and keeps it for us after the quoted part', async () => {
    await open('nachtwacht');
    expect(artwork().value).toBe('nachtwacht');
    await type('#ask-artwork', 'Rembrandt, The Night Watch');
    await type('#ask-email', 'anna@example.com');
    await send();
    const sent = contact.submitContactForm.calls.mostRecent().args[0];
    expect(sent.message).toContain('Searched for: nachtwacht');
    expect(sent.message.slice(0, 100)).not.toContain('Searched for');
    expect(analytics.trackArtRequested).toHaveBeenCalledOnceWith(true);
  });

  it('says so when the request does not arrive, and starts again after one that did', async () => {
    await open();
    contact.submitContactForm.and.returnValue(throwError(() => new Error()));
    await type('#ask-artwork', 'Vermeer');
    await type('#ask-email', 'anna@example.com');
    await send();
    expect(errors()).toBe(1);
    expect(page.querySelector('.sent')).toBeNull();
    contact.submitContactForm.and.returnValue(of({ success: true }));
    await send();
    page.querySelector<HTMLButtonElement>('.again')!.click();
    await settle();
    expect(artwork().value).toBe('');
    expect(page.querySelector<HTMLInputElement>('#ask-email')!.value).toBe('anna@example.com');
  });
});
