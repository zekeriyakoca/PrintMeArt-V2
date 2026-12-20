import { Component, effect, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { paperPath } from '../../papers/papers';
import { LanguageService } from '../../services/i18n/language.service';
import { TranslatePipe } from '../../services/i18n/translate.pipe';
import { TranslationService } from '../../services/i18n/translation.service';
import { SeoService } from '../../services/seo/seo.service';
import { designPath } from '../../shared/design-path';
import { upscalingPath } from '../../upscaling/upscaling';

/** One difference; its texts are whyUs.points.<key>.title, .text and .link, and it links to where we explain it in full */
interface Point {
  key: string;
  link: string;
  fragment?: string;
}

/** One example document; its texts are whyUs.samples.<key>.title, .text, .alt and .open. The image is /samples/<image>-480.webp and -960.webp */
interface Sample {
  key: string;
  image: string;
  pdf: string;
  height: number;
}

const FAQ = ['printReady', 'notRight', 'seeFirst', 'certificate'];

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
  readonly upscalingLink = upscalingPath(this.language);

  /** The fragments are the print process page's step anchors */
  readonly points: Point[] = [
    { key: 'prepare', link: '/print-process', fragment: 'file-check' },
    { key: 'decide', link: '/print-process', fragment: 'questions' },
    { key: 'studio', link: '/print-process', fragment: 'printing' },
    { key: 'handCheck', link: '/print-process', fragment: 'hand-check' },
    { key: 'paper', link: paperPath(this.language) },
    { key: 'people', link: '/contact' },
  ];

  /** A real Your design case: the proof's colour proof (page 2) and first before/after page (page 3), and the certificate. The proof exists in both languages, the certificate in English only. Heights are for the 960 px wide previews */
  private readonly proof = `sample-proof-${this.language === 'nl' ? 'nl' : 'en'}`;
  readonly samples: Sample[] = [
    { key: 'proof', image: `${this.proof}-2`, pdf: `${this.proof}.pdf`, height: 1359 },
    { key: 'enhancement', image: `${this.proof}-3`, pdf: `${this.proof}.pdf`, height: 1359 },
    { key: 'certificate', image: 'sample-certificate', pdf: 'sample-certificate.pdf', height: 1362 },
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
            { '@type': 'ListItem', position: 2, name: this.i18n.t('whyUs.eyebrow'), item: this.seo.absoluteUrl(this.language, '/why-us') },
          ],
        },
      ],
    });
  });
}
