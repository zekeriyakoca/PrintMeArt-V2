import { Component, effect, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { PaperShot, paperPath, shotSrcset, shotUrl } from '../../papers/papers';
import { shotAlt } from '../../papers/paper-text';
import { LanguageService } from '../../services/i18n/language.service';
import { TranslatePipe } from '../../services/i18n/translate.pipe';
import { TranslationService } from '../../services/i18n/translation.service';
import { SeoService } from '../../services/seo/seo.service';
import { designPath } from '../../shared/design-path';

/** One step of the print process; its `id` is the anchor other pages link to, so it never changes */
interface ProcessStep {
  id: string;
  /** Its texts: printProcess.steps.<key>.title and .text */
  key: string;
  shots?: PaperShot[];
}

const PRINTER_IMAGE = 'https://genstorageaccount3116.blob.core.windows.net/printme-images/print-process/canon-imageprograf-pro-2600.webp';

/** The 12 cartridges of the PRO-2600, in the order they sit in the printer */
const INKS = ['Photo Magenta', 'Red', 'Cyan', 'Photo Gray', 'Matte Black', 'Photo Black', 'Blue', 'Chroma Optimizer', 'Gray', 'Yellow', 'Magenta', 'Photo Cyan'];

const STEPS: ProcessStep[] = [
  { id: 'file-check', key: 'fileCheck' },
  {
    id: 'color-profile',
    key: 'colorProfile',
    shots: [
      { file: 'photo-rag-corner', widths: [480], width: 480, height: 371, nl: 'Hoek van een print op Hahnemühle Photo Rag 308 g/m²', en: 'Corner of a print on Hahnemühle Photo Rag 308 g/m²' },
      { file: 'museum-etching-corner', widths: [480], width: 480, height: 371, nl: 'Hoek van een print op Hahnemühle Museum Etching 350 g/m²', en: 'Corner of a print on Hahnemühle Museum Etching 350 g/m²' },
    ],
  },
  { id: 'soft-proof', key: 'softProof' },
  { id: 'questions', key: 'questions' },
  { id: 'proof', key: 'proof' },
  { id: 'printing', key: 'printing' },
  { id: 'drying', key: 'drying' },
  {
    id: 'hand-check',
    key: 'handCheck',
    shots: [
      { file: 'museum-etching-texture', widths: [480, 800, 1280], width: 1280, height: 1280, nl: 'Pigmentinkt op de fijne structuur van Museum Etching, van dichtbij', en: 'Pigment ink on the fine texture of Museum Etching, up close' },
      { file: 'photo-rag-detail', widths: [480, 800], width: 800, height: 800, nl: 'Het gladde, matte oppervlak van Photo Rag van dichtbij', en: 'The smooth, matte surface of Photo Rag up close' },
    ],
  },
  {
    id: 'cutting',
    key: 'cutting',
    shots: [{ file: 'photo-rag-angle', widths: [480, 960], width: 960, height: 673, nl: 'Een op maat gesneden print op Photo Rag met strakke, rechte rand', en: 'A print on Photo Rag trimmed to size, with a clean, straight edge' }],
  },
];

const FAQ = ['printer', 'proof', 'noReply', 'cancel', 'lifespan', 'smallFile'];

/** How we print: the whole process from file to parcel, /nl/print-process and /en/print-process */
@Component({
  selector: 'app-print-process',
  imports: [TranslatePipe, RouterLink],
  templateUrl: './print-process.component.html',
  standalone: true,
})
export class PrintProcessComponent {
  private readonly i18n = inject(TranslationService);
  private readonly seo = inject(SeoService);
  private readonly language = inject(LanguageService).currentLanguageCode();
  /** The router adds the language itself */
  readonly designLink = designPath(this.language);

  readonly steps = STEPS;
  readonly inks = INKS;
  readonly faq = FAQ;
  readonly proofFacts = ['window', 'silence', 'cancel', 'price'];
  readonly glance = ['printer', 'inks', 'papers', 'color', 'lightfast', 'maxSize', 'where'];
  readonly printerImage = PRINTER_IMAGE;
  readonly papersLink = paperPath(this.language);

  srcset(shot: PaperShot, format: 'avif' | 'webp'): string {
    return shotSrcset(shot, format);
  }

  /** For browsers that read neither AVIF nor srcset */
  src(shot: PaperShot): string {
    return shotUrl(shot, shot.widths[shot.widths.length - 1], 'webp');
  }

  alt(shot: PaperShot): string {
    return shotAlt(shot, this.language);
  }

  // The page's FAQ, also as structured data so search engines and AI assistants can quote it
  private readonly describeForSearch = effect(() => {
    this.seo.setPage({
      title: this.i18n.t('seo.printProcess.title'),
      description: this.i18n.t('seo.printProcess.description'),
      image: PRINTER_IMAGE,
      structuredData: [
        {
          '@type': 'FAQPage',
          mainEntity: FAQ.map((key) => ({
            '@type': 'Question',
            name: this.i18n.t(`printProcess.faq.${key}.q`),
            acceptedAnswer: { '@type': 'Answer', text: this.i18n.t(`printProcess.faq.${key}.a`) },
          })),
        },
        {
          '@type': 'BreadcrumbList',
          itemListElement: [
            { '@type': 'ListItem', position: 1, name: 'PrintMeArt', item: this.seo.absoluteUrl(this.language, '/') },
            { '@type': 'ListItem', position: 2, name: this.i18n.t('printProcess.title'), item: this.seo.absoluteUrl(this.language, '/print-process') },
          ],
        },
      ],
    });
  });
}
