import { Component, effect, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { paperPath } from '../../papers/papers';
import { LanguageService } from '../../services/i18n/language.service';
import { TranslatePipe } from '../../services/i18n/translate.pipe';
import { TranslationService } from '../../services/i18n/translation.service';
import { SeoService } from '../../services/seo/seo.service';
import { designPath } from '../../shared/design-path';

/** One difference; its texts are whyUs.points.<key>.title, .text and .link, and it links to where we explain it in full */
interface Point {
  key: string;
  link: string;
  fragment?: string;
}

const FAQ = ['printReady', 'notRight', 'seeFirst'];

/** What makes us different, /nl/why-us and /en/why-us */
@Component({
  selector: 'app-why-us',
  imports: [TranslatePipe, RouterLink],
  templateUrl: './why-us.component.html',
  standalone: true,
})
export class WhyUsComponent {
  private readonly i18n = inject(TranslationService);
  private readonly seo = inject(SeoService);
  private readonly language = inject(LanguageService).currentLanguageCode();
  /** The router adds the language itself */
  readonly designLink = designPath(this.language);

  /** The fragments are the print process page's step anchors */
  readonly points: Point[] = [
    { key: 'fileCheck', link: '/print-process', fragment: 'file-check' },
    { key: 'weAsk', link: '/print-process', fragment: 'questions' },
    { key: 'seeFirst', link: '/print-process', fragment: 'proof' },
    { key: 'colour', link: '/print-process', fragment: 'color-profile' },
    { key: 'studio', link: '/print-process', fragment: 'printing' },
    { key: 'handCheck', link: '/print-process', fragment: 'hand-check' },
    { key: 'paper', link: paperPath(this.language) },
    { key: 'price', link: this.designLink },
    { key: 'people', link: '/contact' },
  ];

  /** Rows of the elsewhere / with us comparison: whyUs.compare.<key>.topic, .elsewhere and .us */
  readonly compare = ['file', 'problem', 'preview', 'colour', 'check', 'contact'];
  readonly faq = FAQ;

  // The page's FAQ, also as structured data so search engines and AI assistants can quote it
  private readonly describeForSearch = effect(() => {
    this.seo.setPage({
      title: this.i18n.t('seo.whyUs.title'),
      description: this.i18n.t('seo.whyUs.description'),
      structuredData: [
        {
          '@type': 'FAQPage',
          mainEntity: FAQ.map((key) => ({
            '@type': 'Question',
            name: this.i18n.t(`whyUs.faq.${key}.q`),
            acceptedAnswer: { '@type': 'Answer', text: this.i18n.t(`whyUs.faq.${key}.a`) },
          })),
        },
        {
          '@type': 'BreadcrumbList',
          itemListElement: [
            { '@type': 'ListItem', position: 1, name: 'PrintMeArt', item: this.seo.absoluteUrl(this.language, '/') },
            { '@type': 'ListItem', position: 2, name: this.i18n.t('whyUs.title'), item: this.seo.absoluteUrl(this.language, '/why-us') },
          ],
        },
      ],
    });
  });
}
