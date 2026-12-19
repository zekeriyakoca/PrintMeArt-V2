import { Component, computed, inject, OnInit, signal } from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { takeUntil } from 'rxjs';
import { Guide, guideIn, GUIDES, guidePath } from '../../guides/guides';
import { guideBySlug, guideText } from '../../guides/guide-text';
import { LanguageService } from '../../services/i18n/language.service';
import { languagePaths, LOCALES, withoutLanguage } from '../../services/i18n/languages';
import { TranslatePipe } from '../../services/i18n/translate.pipe';
import { TranslationService } from '../../services/i18n/translation.service';
import { SeoService } from '../../services/seo/seo.service';
import { BasePageComponent } from '../basePageComponent';
import { NotFoundComponent } from '../not-found/not-found.component';
import { designPath } from '../../shared/design-path';

/** One guide: /nl/gids/welk-papier-kiezen, /en/guides/which-paper */
@Component({
  selector: 'app-guide',
  imports: [RouterLink, TranslatePipe, NotFoundComponent],
  templateUrl: './guide.component.html',
  styleUrl: './guide.component.scss',
})
export class GuideComponent extends BasePageComponent implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly seo = inject(SeoService);
  private readonly i18n = inject(TranslationService);
  readonly language = inject(LanguageService).currentLanguageCode();
  /** The router adds the language itself */
  readonly designLink = designPath(this.language);

  guide = signal<Guide | null>(null);
  text = computed(() => {
    const guide = this.guide();
    return guide ? guideText(guide, this.language) : null;
  });
  toc = computed(() => (this.text()?.blocks ?? []).flatMap((b) => (b.t === 'h2' ? [{ id: b.id, text: b.text }] : [])));
  others = computed(() =>
    GUIDES.filter((g) => g !== this.guide() && guideIn(g, this.language)).map((g) => ({ text: guideText(g, this.language), minutes: g.minutes, link: this.link(guideText(g, this.language).slug) })),
  );
  updated = computed(() => {
    const guide = this.guide();
    return guide ? new Date(guide.updated).toLocaleDateString(LOCALES[this.language], { day: 'numeric', month: 'long', year: 'numeric' }) : '';
  });
  readonly indexLink = this.link();

  ngOnInit() {
    this.route.paramMap.pipe(takeUntil(this.ngUnsubscribe)).subscribe((params) => {
      // A Dutch-only guide has no page in the other languages (the server sends those to /nl)
      const found = guideBySlug(params.get('slug') ?? '');
      const guide = found && guideIn(found, this.language) ? found : null;
      this.guide.set(guide);
      if (guide) this.describeForSearch(guide);
    });
  }

  /** The router adds the language itself */
  link(slug?: string): string {
    return guidePath(this.language, slug);
  }

  /** Links inside the article text stay in the app instead of reloading the page */
  follow(event: MouseEvent) {
    const anchor = (event.target as HTMLElement).closest('a');
    const href = anchor?.getAttribute('href');
    if (!href?.startsWith('/') || anchor?.target || event.ctrlKey || event.metaKey || event.shiftKey) return;
    event.preventDefault();
    // The article links carry the language ('/nl/eigen-foto-afdrukken'); the router adds it itself
    this.router.navigateByUrl(withoutLanguage(href));
  }

  private describeForSearch(guide: Guide) {
    const text = guideText(guide, this.language);
    const path = guidePath(this.language, text.slug);
    const url = this.seo.absoluteUrl(this.language, path);
    this.seo.setPage({
      title: text.title,
      description: text.description,
      path,
      paths: Object.fromEntries(Object.entries(languagePaths((language) => guidePath(language, guideText(guide, language).slug))).filter(([language]) => guideIn(guide, language))),
      type: 'article',
      structuredData: [
        {
          '@type': 'Article',
          headline: text.title,
          description: text.description,
          url,
          inLanguage: this.language,
          dateModified: guide.updated,
          datePublished: guide.updated,
          author: { '@type': 'Organization', name: 'PrintMeArt', url: this.seo.absoluteUrl(this.language, '/') },
          publisher: { '@type': 'Organization', name: 'PrintMeArt' },
        },
        {
          '@type': 'BreadcrumbList',
          itemListElement: [
            { '@type': 'ListItem', position: 1, name: 'PrintMeArt', item: this.seo.absoluteUrl(this.language, '/') },
            { '@type': 'ListItem', position: 2, name: this.i18n.t('guides.title'), item: this.seo.absoluteUrl(this.language, guidePath(this.language)) },
            { '@type': 'ListItem', position: 3, name: text.title, item: url },
          ],
        },
      ],
    });
  }
}
