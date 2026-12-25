import { isPlatformBrowser } from '@angular/common';
import { afterNextRender, ChangeDetectionStrategy, Component, computed, DestroyRef, ElementRef, inject, Injector, OnInit, PLATFORM_ID, signal, viewChild } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { Subscription } from 'rxjs';
import { environment } from '../../../environments/environment';
import { CommonApiService } from '../../services/api/common-api.service';
import { ContactService } from '../../services/contact/contact.service';
import { LanguageService } from '../../services/i18n/language.service';
import { languagePaths } from '../../services/i18n/languages';
import { TranslatePipe } from '../../services/i18n/translate.pipe';
import { TranslationService } from '../../services/i18n/translation.service';
import { SeoService } from '../../services/seo/seo.service';
import { AnalyticsService } from '../../services/telemetry/analytics.service';
import { designPath } from '../../shared/design-path';
import { SAMPLES_FRAGMENT, testPrintPath } from '../../shared/test-print-path';
import { isImageFile } from '../../shared/web-image-file';

const IMAGES = '/assets/images/test-print';
const MAX_PHOTO_MB = 150;
/** The confirmation mail quotes the first 100 characters of the message to the customer; the link of the photo comes after them, for us only */
const QUOTED_CHARACTERS = 100;
const FAQ = ['what', 'papers', 'every'];

type Field = 'kind' | 'photo' | 'plan' | 'name' | 'email' | 'send';

/**
 * /nl/proefdruk, /en/test-print: ask for a test print of your own photo, for paper samples, or for both. Nothing is sold here:
 * the request goes out through the contact form and we answer each one by e-mail.
 */
@Component({
  selector: 'app-test-print',
  imports: [RouterLink, TranslatePipe],
  templateUrl: './test-print.component.html',
  styleUrl: './test-print.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TestPrintComponent implements OnInit {
  private readonly contact = inject(ContactService);
  private readonly api = inject(CommonApiService);
  private readonly analytics = inject(AnalyticsService);
  private readonly seo = inject(SeoService);
  private readonly i18n = inject(TranslationService);
  private readonly injector = inject(Injector);
  private readonly language = inject(LanguageService).currentLanguageCode();
  private readonly fragment = inject(ActivatedRoute).snapshot.fragment;
  private readonly isBrowser = isPlatformBrowser(inject(PLATFORM_ID));

  private readonly form = viewChild<ElementRef<HTMLElement>>('form');
  private readonly sentBox = viewChild<ElementRef<HTMLElement>>('sentBox');

  readonly faq = FAQ;
  readonly steps = ['1', '2', '3'];
  /** The router adds the language itself */
  readonly designLink = designPath(this.language);
  readonly papers = [1, 2, 3, 4].map((n) => `${IMAGES}/paper-${n}.webp`);
  readonly examplePhoto = `${IMAGES}/photo-640.webp`;
  readonly exampleSrcset = `${IMAGES}/photo-320.webp 320w, ${IMAGES}/photo-640.webp 640w`;

  readonly testPrint = signal(true);
  readonly samples = signal(false);
  readonly plan = signal('');
  readonly name = signal('');
  readonly email = signal('');
  readonly errors = signal<Partial<Record<Field, string>>>({});

  /** The chosen photo: its own copy in the browser for the preview, and its address once it is uploaded */
  readonly photoName = signal('');
  readonly preview = signal<string | null>(null);
  readonly landscape = signal(false);
  readonly photoUrl = signal<string | null>(null);
  readonly uploading = signal(false);
  readonly dragging = signal(false);
  private upload?: Subscription;

  readonly sending = signal(false);
  readonly sent = signal(false);

  /** 'Proefdruk (13 × 18 cm) en papierstalen', in the visitor's language */
  readonly request = computed(() => this.i18n.t(`testPrint.request.${this.testPrint() ? (this.samples() ? 'both' : 'print') : 'samples'}`));
  readonly firstName = computed(() => this.name().trim().split(/\s+/)[0]);

  constructor() {
    // The link on the papers page is about the samples. The server never sees the fragment, so the choice waits for the browser
    if (this.fragment === SAMPLES_FRAGMENT) {
      afterNextRender(() => {
        this.testPrint.set(false);
        this.samples.set(true);
      });
    }
    inject(DestroyRef).onDestroy(() => this.dropPhoto());
  }

  ngOnInit() {
    const path = testPrintPath(this.language);
    const url = this.seo.absoluteUrl(this.language, path);
    this.seo.setPage({
      title: this.i18n.t('testPrint.seoTitle'),
      description: this.i18n.t('testPrint.seoDescription'),
      path,
      paths: languagePaths(testPrintPath),
      structuredData: [
        {
          '@type': 'Service',
          name: this.i18n.t('testPrint.eyebrow'),
          description: this.i18n.t('testPrint.seoDescription'),
          serviceType: this.i18n.t('testPrint.eyebrow'),
          provider: { '@id': `${environment.siteUrl}/#organization` },
          url,
        },
        {
          '@type': 'FAQPage',
          mainEntity: FAQ.map((key) => ({
            '@type': 'Question',
            name: this.i18n.t(`testPrint.faq.${key}Q`),
            acceptedAnswer: { '@type': 'Answer', text: this.i18n.t(`testPrint.faq.${key}A`) },
          })),
        },
        {
          '@type': 'BreadcrumbList',
          itemListElement: [
            { '@type': 'ListItem', position: 1, name: 'PrintMeArt', item: this.seo.absoluteUrl(this.language, '/') },
            { '@type': 'ListItem', position: 2, name: this.i18n.t('testPrint.eyebrow'), item: url },
          ],
        },
      ],
    });
  }

  toggle(kind: 'testPrint' | 'samples', on: boolean): void {
    this[kind].set(on);
    this.clearError('kind');
    if (!this.testPrint()) this.clearError('photo');
  }

  type(field: 'plan' | 'name' | 'email', event: Event): void {
    this[field].set((event.target as HTMLInputElement | HTMLTextAreaElement).value);
    this.clearError(field);
  }

  chooseFile(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    // Emptied, so the same file can be chosen again
    input.value = '';
    if (file) this.takePhoto(file);
  }

  drop(event: DragEvent): void {
    event.preventDefault();
    this.dragging.set(false);
    const file = event.dataTransfer?.files[0];
    if (file) this.takePhoto(file);
  }

  dragOver(event: DragEvent, over: boolean): void {
    event.preventDefault();
    this.dragging.set(over);
  }

  /** A test print stands or lies like the photo */
  measure(event: Event): void {
    const image = event.target as HTMLImageElement;
    this.landscape.set(image.naturalWidth > image.naturalHeight);
  }

  /** Not every browser shows every photo (HEIC, TIFF): it is uploaded all the same, only its preview stays away */
  noPreview(): void {
    const preview = this.preview();
    if (preview) URL.revokeObjectURL(preview);
    this.preview.set(null);
    this.landscape.set(false);
  }

  submit(event: Event): void {
    event.preventDefault();
    if (this.sending() || this.uploading()) return;

    const errors: Partial<Record<Field, string>> = {};
    if (!this.testPrint() && !this.samples()) errors.kind = 'testPrint.errors.kind';
    if (this.testPrint() && !this.photoUrl()) errors.photo = 'testPrint.errors.photo';
    if (!this.plan().trim()) errors.plan = 'testPrint.errors.plan';
    if (!this.name().trim()) errors.name = 'testPrint.errors.name';
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(this.email().trim())) errors.email = 'testPrint.errors.email';
    this.errors.set(errors);
    const first = (['kind', 'photo', 'plan', 'name', 'email'] as const).find((field) => errors[field]);
    if (first) {
      this.form()?.nativeElement.querySelector<HTMLElement>(`[data-field="${first}"]`)?.focus();
      return;
    }

    const quoted = `${this.request()}: ${this.plan().trim()}`;
    const message = this.testPrint() ? `${quoted.padEnd(QUOTED_CHARACTERS)}\n\nPhoto: ${this.photoUrl()}` : quoted;
    const subject = this.testPrint() ? (this.samples() ? 'Test print and paper samples request' : 'Test print request') : 'Paper samples request';

    this.sending.set(true);
    this.contact.submitContactForm({ name: this.name().trim(), email: this.email().trim(), subject, message }).subscribe({
      next: () => {
        this.analytics.trackTestPrintRequested(this.testPrint(), this.samples());
        this.sending.set(false);
        this.sent.set(true);
        afterNextRender(
          () => {
            const box = this.sentBox()?.nativeElement;
            box?.focus({ preventScroll: true });
            box?.scrollIntoView({ block: 'center' });
          },
          { injector: this.injector },
        );
      },
      error: () => {
        this.sending.set(false);
        this.errors.set({ send: 'contact.errorToast' });
      },
    });
  }

  /** The name and e-mail stay; what is asked for starts again */
  again(): void {
    this.dropPhoto();
    this.plan.set('');
    this.errors.set({});
    this.sent.set(false);
  }

  private takePhoto(file: File): void {
    if (!isImageFile(file)) return this.setError('photo', 'testPrint.errors.photo');
    if (file.size > MAX_PHOTO_MB * 1024 * 1024) return this.setError('photo', 'upload.tooLarge');

    this.dropPhoto();
    this.clearError('photo');
    this.photoName.set(file.name);
    this.preview.set(URL.createObjectURL(file));
    this.uploading.set(true);
    this.upload = this.api.uploadImage(file).subscribe({
      next: (url) => {
        this.photoUrl.set(url);
        this.uploading.set(false);
      },
      error: () => {
        this.dropPhoto();
        this.setError('photo', 'errors.upload');
      },
    });
  }

  private dropPhoto(): void {
    this.upload?.unsubscribe();
    if (this.isBrowser) this.noPreview();
    this.uploading.set(false);
    this.photoName.set('');
    this.photoUrl.set(null);
  }

  private setError(field: Field, key: string): void {
    this.errors.update((errors) => ({ ...errors, [field]: key }));
  }

  private clearError(field: Field): void {
    if (this.errors()[field]) this.errors.update((errors) => ({ ...errors, [field]: undefined }));
  }
}
