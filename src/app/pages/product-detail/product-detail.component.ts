import { GuideLinksComponent } from '../../components/guide-links/guide-links.component';
import { READ_ALSO } from '../../guides/guide-links';
import { TranslatePipe } from '../../services/i18n/translate.pipe';
import { afterNextRender, Component, computed, DestroyRef, effect, inject, OnInit, signal, untracked } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { takeUntil } from 'rxjs';
import { detailUrls, ProductDto } from '../../models/product';
import { ApiService, PriceTableRow } from '../../services/api/api.service';
import { SizeOptions } from '../../shared/constants';
import { paperPath } from '../../papers/papers';
import { BasePageComponent } from '../basePageComponent';

import { ImageGallery1Component } from '../../components/image-gallery-1/image-gallery-1.component';
import { ImageGallery2Component } from '../../components/image-gallery-2/image-gallery-2.component';
import { ProductPurchaseSidebarComponent } from '../../components/product-purchase-sidebar/product-purchase-sidebar.component';
import { AccordionInfoComponent } from '../../components/accordion-info/accordion-info.component';
import { AccordionItem } from '../../models/accordion-item';
import { PolicyComponent } from '../../components/policy/policy.component';
import { RelatedProductsComponent } from '../../components/related-products/related-products.component';
import { MUSEUMS, Museum } from '../../data/museums';
import { AnalyticsService } from '../../services/telemetry/analytics.service';
import { LanguageService } from '../../services/i18n/language.service';
import { TranslationService } from '../../services/i18n/translation.service';
import { SeoService, summary } from '../../services/seo/seo.service';
import { productPath } from '../../shared/product-path';
import { productName } from '../../shared/product-name';
import { categoryLink } from '../../shared/category-path';
import { Bootstrap } from '../../services/bootstrap/bootstrap';
import { NotFoundComponent } from '../not-found/not-found.component';
import { artistPath, artistSlug } from '../../shared/artist-path';
import { translated } from '../../shared/translated';
import { DesignShelf } from '../../shared/design-shelf';
import { NgTemplateOutlet } from '@angular/common';
import { ServiceDesk } from '../../services/assistant/service-desk.service';
import { artworkContext } from '../../assistant/service-assistant';
import { IconComponent } from '../../components/shared/icon/icon.component';

const ARTIST_GROUP = 'Artist';

@Component({
  selector: 'app-product-detail',
  standalone: true,
  imports: [TranslatePipe, RouterLink, ImageGallery1Component, ImageGallery2Component, ProductPurchaseSidebarComponent, AccordionInfoComponent, PolicyComponent, RelatedProductsComponent, NotFoundComponent, GuideLinksComponent, IconComponent, NgTemplateOutlet],
  // One saved design for the page's two sidebars and its gallery
  providers: [DesignShelf],
  templateUrl: './product-detail.component.html',
  styleUrl: './product-detail.component.scss',
})
export class ProductDetailComponent extends BasePageComponent implements OnInit {
  private readonly i18n = inject(TranslationService);
  private readonly seo = inject(SeoService);
  private readonly bootstrap = inject(Bootstrap);
  /**
   * "Ask about this artwork": the shop's service assistant, told about the work on this page. While the visitor is
   * here the artwork goes along with every question, also one asked from the footer
   */
  readonly desk = inject(ServiceDesk);
  private readonly artworkForDesk = () => this.artworkForAssistant();
  private readonly tellAssistant = afterNextRender(() => {
    this.desk.ask();
    this.desk.artwork.set(this.artworkForDesk);
  });
  /** This page is kept from one artwork to the next: the assistant hears which one it is, and starts its conversation over on another */
  private readonly artworkTopic = effect(() => {
    const id = this.missing() ? null : (this.product()?.id ?? null);
    untracked(() => this.desk.artworkId.set(id));
  });
  private readonly leaveAssistant = inject(DestroyRef).onDestroy(() => {
    // Unless the next product page has put its own artwork there already
    if (this.desk.artwork() !== this.artworkForDesk) return;
    this.desk.artwork.set(null);
    this.desk.artworkId.set(null);
  });

  /** The work on the page as the assistant is told about it, at the moment a question leaves */
  private artworkForAssistant(): Record<string, unknown> | null {
    const product = this.product();
    if (!product?.id || this.missing()) return null;
    return artworkContext(
      { product, language: this.language, title: this.name(), story: this.storyParagraphs().join('\n\n'), prices: this.prices(), currentPrice: this.calculatedPrice() },
      (key) => this.i18n.t(key),
    );
  }
  productId: string = '';
  product = signal<ProductDto>({} as ProductDto);
  /** The product does not exist (any more); the not-found page answers 404 so search engines drop it */
  missing = signal(false);
  calculatedPrice = signal<number>(0);
  /** Rolled-up price of every standard size on both papers, written out on the page so readers and crawlers see them without picking options */
  prices = signal<PriceTableRow[]>([]);
  /** The router adds the language itself */
  readonly papersLink = paperPath(inject(LanguageService).currentLanguageCode());
  quantity = signal<number>(1);

  isProductHorizontal = computed(() => {
    if (this.product()?.metadata?.OriginalImageWidth == null) {
      return false;
    }
    return +this.product().metadata.OriginalImageWidth > +this.product().metadata.OriginalImageHeight;
  });

  constructor(
    private route: ActivatedRoute,
    private apiService: ApiService,
    private analytics: AnalyticsService,
  ) {
    super();
  }

  ngOnInit() {
    this.route.paramMap.pipe(takeUntil(this.ngUnsubscribe)).subscribe((params) => {
      this.productId = String(parseInt(params.get('productId') ?? '', 10) || '');
      this.fetchProduct();
    });
  }
  // The museum-based story where we have one (in the page's language when translated), otherwise the short product description
  storyParagraphs = computed(() => {
    const metadata = this.product().metadata;
    return (translated(metadata, 'Story', this.language) || this.product().description || '').split('\n\n');
  });

  /** Product images with the detail crops as gallery tiles after the first three, when the main image has them.
   *  An image the image service hasn't processed yet (no sizes) waits until it has, instead of showing empty */
  /** The design saved in Preview & Design, while it still matches the options chosen */
  savedDesignUrl = signal<string | null>(null);

  galleryImages = computed(() => {
    const images = (this.product().images ?? []).filter((image, index) => index === 0 || image.large);
    const tiles = detailUrls(images[0]?.detail).map((url) => ({
      ...images[0], thumb: url, small: url, medium: url, large: url, xLarge: url, original: url, isDetail: true,
    }));
    const all = [...images.slice(0, 3), ...tiles, ...images.slice(3)];
    // The customer's saved design goes first; without one the gallery is the product's own
    const design = this.savedDesignUrl();
    if (!design || !images[0]) return all;
    return [{ ...images[0], thumb: design, small: design, medium: design, large: design, xLarge: design, original: design, detail: undefined, isDesign: true }, ...all];
  });

  /** The title shown and announced on this page: Dutch on /nl when we have it */
  name = computed(() => productName(this.product(), this.language));

  imageAlt = computed(() => {
    const painter = (this.product().metadata as unknown as Record<string, string | undefined> | undefined)?.['Painter'];
    return [this.name(), painter].filter(Boolean).join(' – ');
  });

  /** The artist's own page, e.g. /kunstenaars/winslow-homer */
  artistPage = computed(() => {
    const artist = this.product().attributeDetails?.find((a) => a.group === ARTIST_GROUP);
    // Names that are not one person ("Unknown Artist", "After …") have no page
    const person = artist && !/^(unknown|anonymous|after |imitator|follower|workshop|circle of|style of|copy after|master of|attributed)/i.test(artist.name);
    return artist && person ? { name: artist.name, path: artistPath(this.language, artistSlug(artist)) } : null;
  });
  private readonly language = inject(LanguageService).currentLanguageCode();

  artistBio = computed(() => {
    const artist = this.product().attributeDetails?.find((a) => a.group === ARTIST_GROUP);
    return (this.language !== 'en' && artist?.metadata?.[`Description_${this.language}`]) || artist?.description;
  });

  // Story starts collapsed to two lines; the artist bio is only shown when expanded
  storyExpanded = signal(false);
  hasMoreStory = computed(() => this.storyParagraphs().length > 1 || !!this.artistBio() || this.storyParagraphs()[0].length > 160);

  // The metadata museum decides; attributes are only a fallback. Whole-word matching, so a painter
  // like "Tatebayashi Kagei" never picks up Tate. A museum we have no entry for still shows its name.
  /** Guides under the product: the Rijksmuseum guide first on a Rijksmuseum work */
  readAlso = computed(() => (this.museum()?.name === 'Rijksmuseum' ? READ_ALSO.rijksmuseum : READ_ALSO.product));

  museum = computed<Museum | null>(() => {
    const matches = (text: string, museum: Museum) =>
      new RegExp(`(^|[^\\p{L}])${museum.name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}($|[^\\p{L}])`, 'iu').test(text);

    const museumName = this.product().metadata?.Museum?.trim();
    if (museumName) {
      return MUSEUMS.find((museum) => matches(museumName, museum)) ?? { name: museumName, badgeUrl: '', websiteUrl: '' };
    }

    const attributes = this.product().attributes ?? [];
    return MUSEUMS.find((museum) => attributes.some((attr) => matches(attr, museum))) ?? null;
  });

  // Written-out museum name for museums without a logo: the full name from the metadata where we have it
  museumLabel = computed(() => this.product().metadata?.Museum?.trim() || this.museum()?.name || '');

  productAccordionData = computed(() => {
    const sourceUrl = this.product().sourceUrl;
    const { CreditLine, ObjectNumber } = this.product().metadata ?? {};
    const creditLine = [CreditLine ?? this.product().creditLine, ObjectNumber].filter(Boolean).join(' · ') || '—';

    const rightsContent = `
      <div class="space-y-4">
        <div>
          <span class="font-medium text-slate-700">${this.i18n.t('rights.license')}</span>
          <p class="text-slate-600">${this.i18n.t('rights.licenseText')}</p>
        </div>
        <div>
          <span class="font-medium text-slate-700">${this.i18n.t('rights.source')}</span>
          <p class="text-slate-600">${this.i18n.t('rights.sourceText')}</p>
          ${sourceUrl ? `<a href="${sourceUrl}" target="_blank" rel="noopener noreferrer" class="text-cyan-600 hover:text-cyan-700 underline text-sm">${this.i18n.t('rights.viewSource')}</a>` : `<span class="text-slate-400 text-sm">${this.i18n.t('rights.noSource')}</span>`}
        </div>
        <div>
          <span class="font-medium text-slate-700">${this.i18n.t('rights.credit')}</span>
          <p class="text-slate-600">${creditLine}</p>
        </div>
        <div class="pt-2 border-t border-slate-100">
          <p class="text-slate-500 text-sm italic">${this.i18n.t('rights.notSponsored')}</p>
        </div>
        <div>
          <span class="font-medium text-slate-700">${this.i18n.t('rights.spotted')}</span>
          <p class="text-slate-600 text-sm">${this.i18n.t('rights.tellUs', { email: '<a href="mailto:support@printmeart.nl" class="text-cyan-600 hover:text-cyan-700">support@printmeart.nl</a>' })}</p>
        </div>
      </div>
    `;

    return [
      {
        name: this.i18n.t('rights.description'),
        content: this.product().description || this.i18n.t('rights.noDescription'),
      },
      {
        name: this.i18n.t('rights.title'),
        content: rightsContent,
      },
    ] as AccordionItem[];
  });

  fetchProduct() {
    this.missing.set(false);
    this.apiService.getProductById(this.productId).subscribe({
      next: (product) => {
        if (product) {
          this.product.set(product);
          this.storyExpanded.set(false);
          this.describeForSearch(product);
          this.analytics.trackProductViewed(product);
          this.prices.set([]);
          this.calculatedPrice.set(0);
          this.apiService.getPriceTable(product, SizeOptions).subscribe((rows) => {
            // The answer for a product the visitor has already left is dropped
            if (this.product() === product) this.prices.set(rows);
          });
        }
      },
      error: (error) => this.missing.set(error?.status === 404),
    });
  }

  /** Euros the way the reader writes them: €10,16 in Dutch, German and French, €10.16 in English */
  euro(value: number): string {
    // Rounded like the currency pipe in the cart (40.305 → 40.31), not like toFixed
    const text = new Intl.NumberFormat('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2, useGrouping: false }).format(value);
    return `€${this.language === 'en' ? text : text.replace('.', ',')}`;
  }

  /** Shipping cost per zone and the return policy, as Google's merchant listings ask for */
  private shippingAndReturns(price: number): object {
    const info = this.bootstrap.shippingInfo();
    if (!info) return {};
    return {
      shippingDetails: info.zones.map((zone) => ({
        '@type': 'OfferShippingDetails',
        shippingRate: {
          '@type': 'MonetaryAmount',
          value: (zone.freeShippingFrom != null && price >= zone.freeShippingFrom ? 0 : zone.rate).toFixed(2),
          currency: 'EUR',
        },
        shippingDestination: zone.countries.map((country) => ({ '@type': 'DefinedRegion', addressCountry: country })),
        // The backend gives one delivery figure, covering both printing and transit
        deliveryTime: {
          '@type': 'ShippingDeliveryTime',
          handlingTime: { '@type': 'QuantitativeValue', minValue: 0, maxValue: 0, unitCode: 'DAY' },
          transitTime: { '@type': 'QuantitativeValue', minValue: 1, maxValue: Math.max(1, info.deliveryDays), unitCode: 'DAY' },
        },
      })),
      hasMerchantReturnPolicy: {
        '@type': 'MerchantReturnPolicy',
        applicableCountry: info.countries,
        returnPolicyCategory: 'https://schema.org/MerchantReturnFiniteReturnWindow',
        merchantReturnDays: info.returnDays,
        returnMethod: 'https://schema.org/ReturnByMail',
        // The customer pays return shipping
        returnFees: 'https://schema.org/ReturnFeesCustomerResponsibility',
      },
    };
  }

  /** Called again with the price once the purchase panel has worked it out */
  describeForSearch(product: ProductDto, price?: number) {
    // The price of what is chosen on the page; the assistant is told it with a question about this artwork
    if (price) this.calculatedPrice.set(price);
    const facts = (product.metadata ?? {}) as unknown as Record<string, string | undefined>;
    const painter = facts['Painter'];
    const path = `/products/${productPath(product)}`;
    const url = this.seo.absoluteUrl(this.i18n.language, path);
    const name = productName(product, this.i18n.language);
    const firstParagraph = this.storyParagraphs()[0] ?? '';
    const description = firstParagraph ? summary(firstParagraph) : this.i18n.t('seo.product.description', { name });
    const images = (product.images ?? []).map((image) => image.large).filter(Boolean);
    // The panel's price arrives later; until then (and for crawlers) offer the cheapest option
    const offerPrice = price || product.cheapestPrice;

    this.seo.setPage({
      title: `${name}${painter ? ` – ${painter}` : ''} | ${this.i18n.t('seo.product.kind')}`,
      description,
      path,
      image: images[0],
      type: 'product',
      price,
      structuredData: [
        {
          '@type': 'Product',
          name,
          description,
          image: images,
          sku: String(product.id),
          url,
          brand: { '@type': 'Brand', name: 'PrintMeArt' },
          category: product.categoryName,
          ...(offerPrice
            ? { offers: { '@type': 'Offer', price: offerPrice.toFixed(2), priceCurrency: 'EUR', availability: 'https://schema.org/InStock', url, ...this.shippingAndReturns(offerPrice) } }
            : {}),
        },
        {
          '@type': 'VisualArtwork',
          name,
          ...(painter ? { creator: { '@type': 'Person', name: painter } } : {}),
          ...(facts['Date'] ? { dateCreated: facts['Date'] } : {}),
          ...(facts['Medium'] ? { artMedium: facts['Medium'] } : {}),
          ...(facts['CreditLine'] ? { creditText: facts['CreditLine'] } : {}),
          ...(facts['Museum'] ? { sourceOrganization: { '@type': 'Museum', name: facts['Museum'] } } : {}),
          image: images[0],
          url,
        },
        {
          '@type': 'BreadcrumbList',
          itemListElement: [
            { '@type': 'ListItem', position: 1, name: 'PrintMeArt', item: this.seo.absoluteUrl(this.i18n.language, '/') },
            ...(product.categoryName
              ? [{ '@type': 'ListItem', position: 2, name: this.i18n.t('name.' + product.categoryName), item: this.seo.absoluteUrl(this.i18n.language, categoryLink(this.i18n.language, product.categoryName)) }]
              : []),
            { '@type': 'ListItem', position: product.categoryName ? 3 : 2, name, item: url },
          ],
        },
      ],
    });
  }
}
