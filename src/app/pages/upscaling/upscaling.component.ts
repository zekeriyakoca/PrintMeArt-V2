import { ChangeDetectionStrategy, Component, inject, OnInit } from '@angular/core';
import { RouterLink } from '@angular/router';
import { environment } from '../../../environments/environment';
import { BeforeAfterComponent } from '../../components/before-after/before-after.component';
import { UpscaleDetailSliderComponent } from '../../components/before-after/upscale-detail-slider.component';
import { GuideLinksComponent } from '../../components/guide-links/guide-links.component';
import { READ_ALSO } from '../../guides/guide-links';
import { LanguageService } from '../../services/i18n/language.service';
import { languagePaths } from '../../services/i18n/languages';
import { TranslatePipe } from '../../services/i18n/translate.pipe';
import { TranslationService } from '../../services/i18n/translation.service';
import { SeoService } from '../../services/seo/seo.service';
import { designPath } from '../../shared/design-path';
import { COLOUR_HEIGHT, COLOUR_WIDTH, colourImage, EXAMPLE_HEIGHT, EXAMPLE_WIDTH, exampleImage, UPSCALE_DETAILS, UPSCALE_EXAMPLES, UpscaleExampleId, UPSCALING_OG_IMAGE, UPSCALING_PRICE, upscalingPath } from '../../upscaling/upscaling';

/** The numbered texts under upscaling.page: when.1 … 3, what.1 … 3 and faq.1 … 5 */
const WHEN = ['1', '2', '3'];
const WHAT = ['1', '2', '3'];
const FAQ = ['1', '2', '3', '4', '5'];

/** /nl/professionele-vergroting, /en/professional-upscaling: what upscaling does, with our own before/after examples */
@Component({
  selector: 'app-upscaling',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, TranslatePipe, BeforeAfterComponent, UpscaleDetailSliderComponent, GuideLinksComponent],
  templateUrl: './upscaling.component.html',
  styleUrls: ['../guide/guide.component.scss', './upscaling.component.scss'],
})
export class UpscalingComponent implements OnInit {
  private readonly seo = inject(SeoService);
  private readonly i18n = inject(TranslationService);
  private readonly language = inject(LanguageService).currentLanguageCode();

  readonly readAlso = READ_ALSO.upscaling;
  /** The router adds the language itself */
  readonly designLink = designPath(this.language);
  readonly when = WHEN;
  readonly what = WHAT;
  readonly faq = FAQ;
  readonly width = EXAMPLE_WIDTH;
  readonly height = EXAMPLE_HEIGHT;
  readonly price = UPSCALING_PRICE;

  /** The same sample proof as on why-us: its first before/after page as the preview. Dutch, else English */
  private readonly proof = `sample-proof-${this.language === 'nl' ? 'nl' : 'en'}`;
  readonly proofPdf = `/samples/${this.proof}.pdf`;
  readonly proofImage = `/samples/${this.proof}-3-480.webp`;
  readonly proofSrcset = `/samples/${this.proof}-3-480.webp 480w, /samples/${this.proof}-3-960.webp 960w`;

  /** Three cards, each a slider with its photo's detail chips */
  readonly photos = UPSCALE_EXAMPLES;
  /** The hero: one plain slider of the first photo's first detail */
  readonly hero = this.pair(UPSCALE_EXAMPLES[0]);

  /** Colour and light: the whole photo, 5:4 */
  readonly colourWidth = COLOUR_WIDTH;
  readonly colourHeight = COLOUR_HEIGHT;
  readonly colour = {
    before: colourImage('before', `${this.i18n.t('upscaling.colour.before')}: ${this.i18n.t('upscaling.colour.alt')}`),
    after: colourImage('after', `${this.i18n.t('upscaling.colour.after')}: ${this.i18n.t('upscaling.colour.alt')}`),
  };

  ngOnInit() {
    const path = upscalingPath(this.language);
    const url = this.seo.absoluteUrl(this.language, path);
    this.seo.setPage({
      title: this.i18n.t('upscaling.seoTitle'),
      description: this.i18n.t('upscaling.seoDescription'),
      path,
      paths: languagePaths(upscalingPath),
      image: UPSCALING_OG_IMAGE,
      // The service, its price and the page's questions, so search engines and AI assistants can quote them
      structuredData: [
        {
          '@type': 'Service',
          name: this.i18n.t('upscaling.name'),
          description: this.i18n.t('upscaling.seoDescription'),
          serviceType: this.i18n.t('upscaling.name'),
          provider: { '@id': `${environment.siteUrl}/#organization` },
          url,
          image: UPSCALING_OG_IMAGE,
          offers: { '@type': 'Offer', price: UPSCALING_PRICE.toFixed(2), priceCurrency: 'EUR', url: this.seo.absoluteUrl(this.language, this.designLink) },
        },
        {
          '@type': 'FAQPage',
          mainEntity: FAQ.map((key) => ({
            '@type': 'Question',
            name: this.i18n.t(`upscaling.page.faq.${key}.q`),
            acceptedAnswer: { '@type': 'Answer', text: this.i18n.t(`upscaling.page.faq.${key}.a`) },
          })),
        },
        {
          '@type': 'BreadcrumbList',
          itemListElement: [
            { '@type': 'ListItem', position: 1, name: 'PrintMeArt', item: this.seo.absoluteUrl(this.language, '/') },
            { '@type': 'ListItem', position: 2, name: this.i18n.t('upscaling.name'), item: url },
          ],
        },
      ],
    });
  }

  private pair(photo: UpscaleExampleId) {
    const detail = UPSCALE_DETAILS[photo][0];
    const alt = this.i18n.t(`upscaling.examples.${photo}.alt`);
    return {
      photo,
      before: exampleImage(photo, detail, 'before', `${this.i18n.t('upscaling.slider.before')}: ${alt}`),
      after: exampleImage(photo, detail, 'after', `${this.i18n.t('upscaling.slider.after')}: ${alt}`),
    };
  }
}
