import { GuideLinksComponent } from '../../components/guide-links/guide-links.component';
import { READ_ALSO } from '../../guides/guide-links';
import { Component, inject, OnInit } from '@angular/core';
import { RouterLink } from '@angular/router';
import { PAPER_PAGES, paperName, paperPath, paperThumb } from '../../papers/papers';
import { paperText } from '../../papers/paper-text';
import { LanguageService } from '../../services/i18n/language.service';
import { languagePaths } from '../../services/i18n/languages';
import { TranslatePipe } from '../../services/i18n/translate.pipe';
import { TranslationService } from '../../services/i18n/translation.service';
import { SeoService } from '../../services/seo/seo.service';
import { SAMPLES_FRAGMENT, testPrintPath } from '../../shared/test-print-path';
import { statusKey } from '../paper/paper.component';

/** /nl/papier, /en/paper: every paper we print on */
@Component({
  selector: 'app-papers',
  imports: [RouterLink, TranslatePipe, GuideLinksComponent],
  templateUrl: './papers.component.html',
  styleUrl: '../guide/guide.component.scss',
})
export class PapersComponent implements OnInit {
  readonly readAlso = READ_ALSO.papers;
  private readonly seo = inject(SeoService);
  private readonly i18n = inject(TranslationService);
  readonly language = inject(LanguageService).currentLanguageCode();
  readonly testPrintLink = testPrintPath(this.language);
  readonly samplesFragment = SAMPLES_FRAGMENT;

  readonly papers = PAPER_PAGES.map((paper, index) => ({
    number: String(index + 1).padStart(2, '0'),
    name: paperName(paper),
    weight: paper.weightGsm,
    status: statusKey(paper),
    thumb: paperThumb(paper),
    sheen: !!paper.sheen,
    text: paperText(paper, this.language),
    // The router adds the language itself
    link: paperPath(this.language, paper.slug),
  }));

  ngOnInit() {
    const path = paperPath(this.language);
    this.seo.setPage({
      title: this.i18n.t('paperPages.seoTitle'),
      description: this.i18n.t('paperPages.seoDescription'),
      path,
      paths: languagePaths((language) => paperPath(language)),
      structuredData: [
        {
          '@type': 'CollectionPage',
          name: this.i18n.t('paperPages.title'),
          url: this.seo.absoluteUrl(this.language, path),
          mainEntity: {
            '@type': 'ItemList',
            itemListElement: this.papers.map((p, i) => ({ '@type': 'ListItem', position: i + 1, url: this.seo.absoluteUrl(this.language, p.link), name: p.name })),
          },
        },
      ],
    });
  }
}
