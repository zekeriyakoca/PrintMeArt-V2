import { afterNextRender, ChangeDetectionStrategy, Component, computed, ElementRef, inject, Injector, OnInit, signal, viewChild } from '@angular/core';
import { RouterLink } from '@angular/router';
import { environment } from '../../../environments/environment';
import { ContactService } from '../../services/contact/contact.service';
import { LanguageService } from '../../services/i18n/language.service';
import { languagePaths } from '../../services/i18n/languages';
import { TranslatePipe } from '../../services/i18n/translate.pipe';
import { TranslationService } from '../../services/i18n/translation.service';
import { SeoService } from '../../services/seo/seo.service';
import { AnalyticsService } from '../../services/telemetry/analytics.service';
import { artRequestPath, ASKED_STATE } from '../../shared/art-request-path';
import { typeAlong } from '../../shared/type-along';

/** As long as the field takes; the contact form's subject and message leave far more room */
const MAX_ARTWORK = 300;
/** The confirmation mail quotes the first 100 characters of the message to the visitor; what they searched for comes after them, for us only */
const QUOTED_CHARACTERS = 100;

type Field = 'artwork' | 'email' | 'send';

/**
 * /nl/kunstwerk-aanvragen, /en/request-artwork: ask for an artwork the shop does not have yet. A small form with two
 * fields, the artwork in the visitor's own words and an e-mail address, and beside it a letter to us that types them
 * into its two blanks. The request goes out through the contact form and we answer by e-mail.
 */
@Component({
  selector: 'app-art-request',
  imports: [RouterLink, TranslatePipe],
  templateUrl: './art-request.component.html',
  styleUrl: './art-request.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ArtRequestComponent implements OnInit {
  private readonly contact = inject(ContactService);
  private readonly analytics = inject(AnalyticsService);
  private readonly seo = inject(SeoService);
  private readonly i18n = inject(TranslationService);
  private readonly injector = inject(Injector);
  private readonly language = inject(LanguageService).currentLanguageCode();

  private readonly form = viewChild<ElementRef<HTMLElement>>('form');
  private readonly sentBox = viewChild<ElementRef<HTMLElement>>('sentBox');

  readonly maxArtwork = MAX_ARTWORK;
  readonly artwork = signal('');
  readonly email = signal('');
  readonly errors = signal<Partial<Record<Field, string>>>({});
  readonly sending = signal(false);
  readonly sent = signal(false);

  /** The artwork in the visitor's own words */
  readonly shown = computed(() => this.artwork().trim());
  /** What the letter has typed of each field so far */
  readonly typedArtwork = signal('');
  readonly typedEmail = signal('');
  /** The blank the typewriter stands at: the field the visitor is in */
  readonly active = signal<'artwork' | 'email'>('artwork');
  /** What the visitor searched for in the list they came from */
  private searched = '';

  constructor() {
    typeAlong(this.artwork, this.typedArtwork);
    typeAlong(this.email, this.typedEmail);
    // The list hands over the search in the navigation state, which only the browser has
    afterNextRender(() => {
      const asked: unknown = history.state?.[ASKED_STATE];
      if (typeof asked !== 'string' || !asked.trim()) return;
      this.searched = asked.trim().slice(0, MAX_ARTWORK);
      if (!this.artwork()) this.artwork.set(this.searched);
    });
  }

  ngOnInit() {
    const path = artRequestPath(this.language);
    const url = this.seo.absoluteUrl(this.language, path);
    this.seo.setPage({
      title: this.i18n.t('artRequest.seoTitle'),
      description: this.i18n.t('artRequest.seoDescription'),
      path,
      paths: languagePaths(artRequestPath),
      structuredData: [
        {
          '@type': 'Service',
          name: this.i18n.t('artRequest.eyebrow'),
          description: this.i18n.t('artRequest.seoDescription'),
          serviceType: this.i18n.t('artRequest.eyebrow'),
          provider: { '@id': `${environment.siteUrl}/#organization` },
          url,
        },
        {
          '@type': 'BreadcrumbList',
          itemListElement: [
            { '@type': 'ListItem', position: 1, name: 'PrintMeArt', item: this.seo.absoluteUrl(this.language, '/') },
            { '@type': 'ListItem', position: 2, name: this.i18n.t('artRequest.eyebrow'), item: url },
          ],
        },
      ],
    });
  }

  type(field: 'artwork' | 'email', event: Event): void {
    this[field].set((event.target as HTMLInputElement).value);
    if (this.errors()[field]) this.errors.update((errors) => ({ ...errors, [field]: undefined }));
  }

  submit(event: Event): void {
    event.preventDefault();
    if (this.sending()) return;

    const artwork = this.shown();
    const email = this.email().trim();
    const errors: Partial<Record<Field, string>> = {};
    if (!artwork) errors.artwork = 'artRequest.errors.artwork';
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) errors.email = 'testPrint.errors.email';
    this.errors.set(errors);
    const first = (['artwork', 'email'] as const).find((field) => errors[field]);
    if (first) {
      this.form()?.nativeElement.querySelector<HTMLElement>(`[data-field="${first}"]`)?.focus();
      return;
    }

    const quoted = `${this.i18n.t('artRequest.eyebrow')}: ${artwork}`;
    const fromSearch = !!this.searched;
    const message = fromSearch && this.searched !== artwork ? `${quoted.padEnd(QUOTED_CHARACTERS)}\n\nSearched for: ${this.searched}` : quoted;

    this.sending.set(true);
    // The form asks for no name, and the confirmation mail greets by one: 'Hi art lover,'
    this.contact.submitContactForm({ name: this.i18n.t('artRequest.mailName'), email, subject: 'Artwork request', message }).subscribe({
      next: () => {
        this.analytics.trackArtRequested(fromSearch);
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

  /** The e-mail address stays; the artwork starts again */
  again(): void {
    this.artwork.set('');
    this.searched = '';
    this.errors.set({});
    this.sent.set(false);
  }
}
