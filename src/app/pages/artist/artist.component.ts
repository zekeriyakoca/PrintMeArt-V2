import { Component, computed, HostListener, inject, OnInit, signal } from '@angular/core';
import { DecimalPipe, DOCUMENT } from '@angular/common';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { takeUntil } from 'rxjs';
import { ArtistDetailDto, ArtistSummaryDto, ArtistWorkDto } from '../../models/artist';
import { ApiService } from '../../services/api/api.service';
import { Bootstrap } from '../../services/bootstrap/bootstrap';
import { LanguageService } from '../../services/i18n/language.service';
import { languagePaths } from '../../services/i18n/languages';
import { TranslatePipe } from '../../services/i18n/translate.pipe';
import { TranslationService } from '../../services/i18n/translation.service';
import { SeoService, summary } from '../../services/seo/seo.service';
import { artistPath, MIN_INDEXED_WORKS } from '../../shared/artist-path';
import { productPath } from '../../shared/product-path';
import { environment } from '../../../environments/environment';
import { BasePageComponent } from '../basePageComponent';
import { INTRO_IMAGES } from '../../shared/intro-images';
import { NotFoundComponent } from '../not-found/not-found.component';
import { translated } from '../../shared/translated';
import { productName } from '../../shared/product-name';
import { SizeOptions } from '../../shared/constants';
import { guidePath } from '../../guides/guides';
import { GUIDE_LINKS } from '../../guides/guide-links';
import { paperPath } from '../../papers/papers';
import { ARTIST_POSTERS, POSTER_LABELS, POSTER_PICKS } from './artist-posters';

/** The technique groups the catalogue can be filtered on, recognised in the museum's medium text */
const TECHNIQUES: { key: string; pattern: RegExp }[] = [
  { key: 'watercolour', pattern: /watercolou?r|aquarel|gouache/i },
  { key: 'oil', pattern: /\boil\b|olieverf/i },
  { key: 'print', pattern: /etching|engraving|lithograph|woodblock|woodcut|aquatint|mezzotint|print/i },
  { key: 'drawing', pattern: /graphite|pencil|charcoal|chalk|pastel|ink|drawing/i },
];

/** How many works the catalogue shows before "show all" */
const FIRST_WORKS = 12;

export interface Work {
  product: ArtistWorkDto;
  /** The title in the page's language */
  name: string;
  path: string;
  year: string;
  technique: string;
  museum: string;
  city: string;
  dimensions: string;
  story: string[];
  image: string;
}

const SECTIONS = ['facts', 'featured', 'poster', 'biography', 'works', 'museums', 'faq'];

@Component({
  selector: 'app-artist',
  imports: [TranslatePipe, RouterLink, DecimalPipe, NotFoundComponent],
  templateUrl: './artist.component.html',
  styleUrl: './artist.component.scss',
})
export class ArtistComponent extends BasePageComponent implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly api = inject(ApiService);
  private readonly seo = inject(SeoService);
  private readonly i18n = inject(TranslationService);
  private readonly bootstrap = inject(Bootstrap);
  readonly language = inject(LanguageService).currentLanguageCode();
  private readonly dutch = this.language === 'nl';

  artist = signal<ArtistDetailDto | null>(null);
  missing = signal(false);
  technique = signal<string>('all');
  showAll = signal(false);

  /** Sticky bar state: stuck to the top, the section in view, how far down the page we are */
  stuck = signal(false);
  active = signal('');
  progress = signal(0);
  private readonly document = inject(DOCUMENT);

  readonly indexPath = artistPath(this.language);
  readonly artistLink = (slug: string) => artistPath(this.language, slug);

  /** A fact in the page's language, falling back to the English value */
  fact = (key: string, artist: ArtistSummaryDto | null = this.artist()) => translated(artist?.facts, key, this.language);

  works = computed<Work[]>(() =>
    (this.artist()?.works ?? []).map((product) => {
      const m = product.metadata ?? {};
      const location = (m['Location'] ?? '').split(',');
      return {
        product,
        name: productName(product, this.language),
        path: `/products/${productPath(product)}`,
        year: m['Date'] ?? '',
        technique: TECHNIQUES.find((t) => t.pattern.test(m['Medium'] ?? ''))?.key ?? '',
        museum: m['Museum'] ?? '',
        city: location.length > 1 ? location.slice(0, -1).join(',').trim() : '',
        dimensions: m['Dimensions'] ?? '',
        story: translated(m, 'Story', this.language).split('\n\n').filter(Boolean),
        image: product.image?.medium || product.image?.small,
      };
    }),
  );

  count = computed(() => this.works().length);
  fromPrice = computed(() => Math.min(...this.works().map((w) => w.product.cheapestPrice).filter((p) => p > 0)));
  hasPrice = computed(() => Number.isFinite(this.fromPrice()));
  /** Small catalogues get a shorter page: one plate, no filters */
  size = computed(() => (this.count() >= 6 ? 'full' : this.count() >= 3 ? 'medium' : 'small'));

  /** The lead artwork: the editor's pick, otherwise the first in catalogue order */
  hero = computed(() => {
    const id = this.artist()?.facts['HeroProductId'];
    return this.works().find((w) => String(w.product.id) === id) ?? this.works()[0];
  });

  featured = computed(() => {
    const picks = (this.artist()?.facts['FeaturedProductIds'] ?? '').split(',').map((id) => id.trim());
    const chosen = picks.map((id) => this.works().find((w) => String(w.product.id) === id)).filter((w): w is Work => !!w);
    const withStory = this.works().filter((w) => w.story.length && !chosen.includes(w));
    const wanted = this.size() === 'full' ? 3 : this.size() === 'medium' ? 1 : this.count();
    return [...chosen, ...withStory].slice(0, wanted);
  });

  techniques = computed(() =>
    TECHNIQUES.map((t) => ({ key: t.key, count: this.works().filter((w) => w.technique === t.key).length })).filter((t) => t.count > 0),
  );
  showFilters = computed(() => this.size() === 'full' && this.techniques().length > 1);

  shown = computed(() => {
    const filtered = this.technique() === 'all' ? this.works() : this.works().filter((w) => w.technique === this.technique());
    return this.showAll() || this.technique() !== 'all' ? filtered : filtered.slice(0, FIRST_WORKS);
  });
  hiddenCount = computed(() => (this.technique() === 'all' && !this.showAll() ? Math.max(0, this.count() - FIRST_WORKS) : 0));

  /** The poster section: on the Dutch page of the artists that have a text for it */
  poster = computed(() => (this.dutch ? (ARTIST_POSTERS[this.artist()?.slug ?? ''] ?? null) : null));
  posterPicks = computed(() =>
    (this.poster()?.picks ?? []).map((id) => this.works().find((w) => w.product.id === id)).filter((w): w is Work => !!w).slice(0, POSTER_PICKS),
  );
  /** Prices per size of the first pick, on Premium Poster and on cotton paper */
  posterPrices = signal<{ work: string; rows: { size: string; poster: string; cotton: string }[] } | null>(null);
  readonly posterLabels = POSTER_LABELS;
  readonly posterGuideLink = guidePath('nl', GUIDE_LINKS['giclee']['nl'].slug);
  readonly posterPaperLink = paperPath('nl', 'premium-poster');

  museums = computed(() => {
    const byName = new Map<string, { name: string; city: string; count: number }>();
    for (const work of this.works()) {
      if (!work.museum) continue;
      const entry = byName.get(work.museum) ?? { name: work.museum, city: work.city, count: 0 };
      entry.count++;
      byName.set(work.museum, entry);
    }
    return [...byName.values()].sort((a, b) => b.count - a.count);
  });

  /** First and last year of the works, e.g. 1863–1909 */
  period = computed(() => {
    // One year per work (its first), and only years the artist was alive, so "19th century (1800s)" does not count
    const [born, died] = (this.lifeYears().match(/\d{4}/g) ?? []).map(Number);
    const years = this.works()
      .map((w) => Number(w.year.match(/\d{4}/)?.[0]))
      .filter((y) => y && (!born || !died || (y > born && y <= died)));
    if (!years.length) return '';
    const [first, last] = [Math.min(...years), Math.max(...years)];
    return first === last ? String(first) : `${first}–${last}`;
  });

  lifeYears = computed(() => {
    const born = this.artist()?.facts['BirthYear'];
    const died = this.artist()?.facts['DeathYear'];
    if (born && died) return `${born}–${died}`;
    return this.artist()?.description.match(/\((\d{4}[^)]*\d{4})\)/)?.[1] ?? '';
  });

  /** "Boston 1836 – Prouts Neck 1910" */
  lifeLine = computed(() => {
    const born = [this.fact('BirthPlace'), this.artist()?.facts['BirthYear']].filter(Boolean).join(' ');
    const died = [this.fact('DeathPlace'), this.artist()?.facts['DeathYear']].filter(Boolean).join(' ');
    return born && died ? `${born} – ${died}` : '';
  });

  /** The artist's portrait (160 px), where we have one */
  portrait = computed(() => INTRO_IMAGES[this.artist()?.name ?? '']);

  bio = computed(() => {
    const artist = this.artist();
    const text = (artist?.descriptions?.[this.language] || (this.dutch && artist?.descriptionNl) || artist?.description || '').trim();
    // Sentences are the lead and the rest; the first two read as the introduction
    const sentences = text.match(/[^.!?]+(?:[.!?](?=\s|$)|$)/g)?.map((s) => s.trim()) ?? [];
    return { lead: sentences.slice(0, 2).join(' '), rest: sentences.slice(2).join(' ') };
  });

  /** Names (first part of the H1) and surname (bold), as "Winslow *Homer*" */
  nameParts = computed(() => {
    const name = this.artist()?.name ?? '';
    const sort = this.artist()?.sortName ?? '';
    const at = sort ? name.lastIndexOf(sort) : -1;
    return at > 0 ? { first: name.slice(0, at).trim(), last: name.slice(at) } : { first: '', last: name };
  });

  shippingRate = computed(() => this.bootstrap.homeZone(this.i18n.language)?.rate ?? null);
  deliveryDays = computed(() => this.bootstrap.shippingInfo()?.deliveryDays ?? null);

  faq = computed(() => {
    const artist = this.artist();
    if (!artist) return [];
    const p = {
      name: artist.name,
      count: this.count(),
      price: this.money(this.fromPrice()),
      works: this.featured().concat(this.works()).filter((w, i, all) => all.indexOf(w) === i).slice(0, 4)
        .map((w) => (w.year ? `${w.name} (${w.year})` : w.name)).join(', '),
      museums: this.museums().map((m) => `${m.name} (${m.count})`).join(', '),
      died: artist.facts['DeathYear'] ?? '',
      days: this.deliveryDays() ?? '',
    };
    const items = [
      { q: this.i18n.t('artist.faq.whereQ', p), a: this.i18n.t('artist.faq.whereA', p) },
      { q: this.i18n.t('artist.faq.whichQ', p), a: this.i18n.t('artist.faq.whichA', p) },
      { q: this.i18n.t('artist.faq.sizesQ', p), a: this.i18n.t('artist.faq.sizesA', p) },
    ];
    const poster = this.poster();
    if (poster) items.splice(1, 0, { q: poster.faq.q, a: poster.faq.a.replace('{{price}}', p.price) });
    if (p.died) items.push({ q: this.i18n.t('artist.faq.publicQ', p), a: this.i18n.t('artist.faq.publicA', p) });
    if (p.museums) items.push({ q: this.i18n.t('artist.faq.museumsQ', p), a: this.i18n.t('artist.faq.museumsA', p) });
    if (p.days) items.push({ q: this.i18n.t('artist.faq.deliveryQ', p), a: this.i18n.t('artist.faq.deliveryA', p) });
    return items;
  });

  ngOnInit() {
    this.route.paramMap.pipe(takeUntil(this.ngUnsubscribe)).subscribe((params) => {
      const slug = params.get('slug') ?? '';
      this.missing.set(false);
      this.technique.set('all');
      this.showAll.set(false);
      this.posterPrices.set(null);
      this.api.getArtist(slug).subscribe({
        next: (artist) => {
          this.artist.set(artist);
          this.describeForSearch(artist);
          this.loadPosterPrices(artist);
        },
        error: (error) => this.missing.set(error?.status === 404),
      });
    });
  }

  @HostListener('window:scroll')
  onScroll() {
    const bar = this.document.querySelector<HTMLElement>('.artist-page .subnav');
    if (!bar) return;
    this.stuck.set(bar.getBoundingClientRect().top <= 1);
    let current = '';
    for (const id of SECTIONS) {
      const section = this.document.getElementById(id);
      if (section && section.getBoundingClientRect().top <= 140) current = id;
    }
    if (current !== this.active()) {
      this.active.set(current);
      // keep the highlighted item visible when the bar scrolls sideways (phones)
      setTimeout(() => {
        const strip = bar.querySelector<HTMLElement>('.subnav nav');
        const item = strip?.querySelector<HTMLElement>('a.on');
        if (strip && item) strip.scrollTo({ left: item.offsetLeft - strip.clientWidth / 2 + item.clientWidth / 2, behavior: 'smooth' });
      });
    }
    const root = this.document.documentElement;
    this.progress.set(Math.min(1, root.scrollTop / Math.max(1, root.scrollHeight - root.clientHeight)));
  }

  /** The subnav's way to the works: the catalogue heading lands just under the stuck subnav */
  scrollToWorks() {
    const head = this.document.querySelector<HTMLElement>('#works .sec__head');
    const view = this.document.defaultView;
    if (!head || !view) return;
    const bar = this.document.querySelector<HTMLElement>('.artist-page .subnav')?.offsetHeight ?? 0;
    const smooth = !view.matchMedia('(prefers-reduced-motion: reduce)').matches;
    view.scrollTo({ top: head.getBoundingClientRect().top + view.scrollY - bar - 24, behavior: smooth ? 'smooth' : 'auto' });
  }

  money(value: number): string {
    return Number.isFinite(value) ? `€ ${value.toFixed(2).replace('.', this.language === 'en' ? '.' : ',')}` : '';
  }

  techniqueLabel(key: string): string {
    return key ? this.i18n.t(`artist.technique.${key}`) : '';
  }

  /** Worked out on the server too, so the price table is in the page search engines read; without an answer the section shows no table */
  private loadPosterPrices(artist: ArtistDetailDto) {
    const work = this.posterPicks()[0];
    if (!work) return;
    this.api.getProductById(String(work.product.id)).subscribe({
      next: (product) =>
        this.api.getPriceTable(product, SizeOptions).subscribe({
          next: (rows) => {
            // The answer of an artist the visitor has already left is dropped
            if (this.artist() !== artist || !rows.length) return;
            this.posterPrices.set({
              work: work.name,
              rows: rows.map((row) => ({ size: `${row.size.replace('x', ' × ')} cm`, poster: this.money(row.poster), cotton: this.money(row.cotton) })),
            });
          },
          error: () => undefined,
        }),
      error: () => undefined,
    });
  }

  private describeForSearch(artist: ArtistDetailDto) {
    const path = artistPath(this.language, artist.slug);
    const url = this.seo.absoluteUrl(this.language, path);
    const params = { name: artist.name, count: this.count(), price: this.money(this.fromPrice()), years: this.lifeYears() };
    const poster = this.poster();
    const fill = (text: string) => text.replace('{{count}}', String(params.count)).replace('{{price}}', params.price);
    const title = poster ? poster.seoTitle : this.i18n.t('artist.seo.title', params);
    const description = summary(poster ? fill(poster.seoDescription) : this.i18n.t('artist.seo.description', params));
    const image = this.hero()?.product.image?.large;
    const person = `${url}#artist`;

    this.seo.setPage({
      title,
      description,
      path,
      paths: languagePaths((language) => artistPath(language, artist.slug)),
      image,
      noindex: this.count() < MIN_INDEXED_WORKS && artist.facts['Indexable'] !== 'true',
      structuredData: [
        {
          '@type': 'CollectionPage',
          '@id': `${url}#page`,
          url,
          name: title,
          description,
          inLanguage: this.language,
          about: { '@id': person },
          primaryImageOfPage: image,
          mainEntity: {
            '@type': 'ItemList',
            numberOfItems: this.count(),
            // A list page names and links each work; the full Product (price, shipping, returns) is on the work's own
            // page, as Google asks: Product markup on a list page drew "missing field" warnings in Merchant listings
            itemListElement: this.works().map((work, i) => ({
              '@type': 'ListItem',
              position: i + 1,
              name: `${work.name} – ${artist.name}`,
              url: this.seo.absoluteUrl(this.language, work.path),
            })),
          },
        },
        {
          '@type': 'Person',
          '@id': person,
          name: artist.name,
          ...(artist.facts['BirthYear'] && { birthDate: artist.facts['BirthYear'] }),
          ...(artist.facts['DeathYear'] && { deathDate: artist.facts['DeathYear'] }),
          ...(artist.facts['BirthPlace'] && { birthPlace: { '@type': 'Place', name: artist.facts['BirthPlace'] } }),
          ...(artist.facts['DeathPlace'] && { deathPlace: { '@type': 'Place', name: artist.facts['DeathPlace'] } }),
          ...(artist.facts['Country'] && { nationality: { '@type': 'Country', name: artist.facts['Country'] } }),
          jobTitle: this.i18n.t('artist.painter'),
          description: summary(this.bio().lead, 300),
          image,
          sameAs: [
            artist.facts['WikidataId'] && `https://www.wikidata.org/wiki/${artist.facts['WikidataId']}`,
            artist.facts['Wikipedia'],
            artist.facts['Wikipedia_nl'],
          ].filter(Boolean),
        },
        {
          '@type': 'BreadcrumbList',
          itemListElement: [
            { '@type': 'ListItem', position: 1, name: 'PrintMeArt', item: `${environment.siteUrl}/${this.language}` },
            { '@type': 'ListItem', position: 2, name: this.i18n.t('artist.index'), item: this.seo.absoluteUrl(this.language, this.indexPath) },
            { '@type': 'ListItem', position: 3, name: artist.name, item: url },
          ],
        },
        {
          '@type': 'FAQPage',
          mainEntity: this.faq().map((item) => ({
            '@type': 'Question',
            name: item.q,
            acceptedAnswer: { '@type': 'Answer', text: item.a },
          })),
        },
      ],
    });
  }
}
