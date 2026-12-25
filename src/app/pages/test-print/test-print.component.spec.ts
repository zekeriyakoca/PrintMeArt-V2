import { APP_BASE_HREF } from '@angular/common';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, provideRouter } from '@angular/router';
import { of, throwError } from 'rxjs';
import { CommonApiService } from '../../services/api/common-api.service';
import { ContactService } from '../../services/contact/contact.service';
import { SeoService } from '../../services/seo/seo.service';
import { AnalyticsService } from '../../services/telemetry/analytics.service';
import { TestPrintComponent } from './test-print.component';

const PHOTO_URL = 'https://example.com/uploads/photo.jpg';

describe('TestPrintComponent', () => {
  let fixture: ComponentFixture<TestPrintComponent>;
  let page: HTMLElement;
  let contact: jasmine.SpyObj<ContactService>;
  let api: jasmine.SpyObj<CommonApiService>;
  let analytics: jasmine.SpyObj<AnalyticsService>;

  async function open(fragment: string | null = null) {
    contact = jasmine.createSpyObj('ContactService', ['submitContactForm']);
    contact.submitContactForm.and.returnValue(of({ success: true }));
    api = jasmine.createSpyObj('CommonApiService', ['uploadImage']);
    api.uploadImage.and.returnValue(of(PHOTO_URL));
    analytics = jasmine.createSpyObj('AnalyticsService', ['trackTestPrintRequested']);
    await TestBed.configureTestingModule({
      imports: [TestPrintComponent],
      providers: [
        provideRouter([]),
        { provide: APP_BASE_HREF, useValue: '/en' },
        { provide: ContactService, useValue: contact },
        { provide: CommonApiService, useValue: api },
        { provide: AnalyticsService, useValue: analytics },
        { provide: SeoService, useValue: { setPage: () => undefined, absoluteUrl: (language: string, path: string) => `/${language}${path}` } },
        { provide: ActivatedRoute, useValue: { snapshot: { fragment } } },
      ],
    }).compileComponents();
    fixture = TestBed.createComponent(TestPrintComponent);
    page = fixture.nativeElement;
    await settle();
  }

  async function settle() {
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  }

  const checkbox = (name: string) => page.querySelector<HTMLInputElement>(`input[name="${name}"]`)!;
  const errors = () => page.querySelectorAll('.err').length;

  async function type(selector: string, value: string) {
    const field = page.querySelector<HTMLInputElement>(selector)!;
    field.value = value;
    field.dispatchEvent(new Event('input'));
    await settle();
  }

  async function choosePhoto(file = new File(['x'], 'lake.jpg', { type: 'image/jpeg' })) {
    const input = page.querySelector<HTMLInputElement>('input[type="file"]')!;
    const files = new DataTransfer();
    files.items.add(file);
    input.files = files.files;
    input.dispatchEvent(new Event('change'));
    await settle();
  }

  async function send() {
    page.querySelector<HTMLButtonElement>('button[type="submit"]')!.click();
    await settle();
  }

  async function fillIn() {
    await type('#ask-plan', '80 x 120 cm, a series of 10');
    await type('#ask-name', 'Anna de Vries');
    await type('#ask-email', 'anna@example.com');
  }

  it('opens with the test print chosen and asks for a photo only while it is', async () => {
    await open();
    expect(checkbox('test-print').checked).toBeTrue();
    expect(checkbox('paper-samples').checked).toBeFalse();
    expect(page.querySelector('input[type="file"]')).not.toBeNull();
    checkbox('test-print').click();
    await settle();
    expect(page.querySelector('input[type="file"]')).toBeNull();
  });

  it('opens with the samples chosen from the papers page', async () => {
    await open('samples');
    expect(checkbox('test-print').checked).toBeFalse();
    expect(checkbox('paper-samples').checked).toBeTrue();
  });

  it('sends nothing until everything is filled in', async () => {
    await open();
    await send();
    expect(errors()).toBe(4);
    expect(contact.submitContactForm).not.toHaveBeenCalled();
    await fillIn();
    expect(errors()).toBe(1);
  });

  it('keeps the link of the photo out of the 100 characters the confirmation mail quotes', async () => {
    await open();
    checkbox('paper-samples').click();
    await choosePhoto();
    await type('#ask-plan', '5');
    await type('#ask-name', 'Anna de Vries');
    await type('#ask-email', 'anna@example.com');
    await send();
    const sent = contact.submitContactForm.calls.mostRecent().args[0];
    expect(sent.subject).toBe('Test print and paper samples request');
    expect(sent.message).toContain(PHOTO_URL);
    expect(sent.message.slice(0, 100)).not.toContain('Photo:');
    expect(analytics.trackTestPrintRequested).toHaveBeenCalledOnceWith(true, true);
    expect(page.querySelector('.sent')!.textContent).toContain('anna@example.com');
  });

  it('sends a request for samples without a photo', async () => {
    await open('samples');
    await fillIn();
    await send();
    const sent = contact.submitContactForm.calls.mostRecent().args[0];
    expect(sent.subject).toBe('Paper samples request');
    expect(sent.message).not.toContain('Photo:');
    expect(page.querySelector('form')).toBeNull();
  });

  it('says so when the photo or the request does not arrive', async () => {
    await open();
    api.uploadImage.and.returnValue(throwError(() => new Error()));
    await choosePhoto();
    expect(errors()).toBe(1);
    await choosePhoto(new File(['x'], 'notes.pdf', { type: 'application/pdf' }));
    expect(errors()).toBe(1);
    api.uploadImage.and.returnValue(of(PHOTO_URL));
    await choosePhoto();
    expect(errors()).toBe(0);
    contact.submitContactForm.and.returnValue(throwError(() => new Error()));
    await fillIn();
    await send();
    expect(errors()).toBe(1);
    expect(page.querySelector('.sent')).toBeNull();
  });
});
