import { Component, computed, inject, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { GUIDE_LINKS } from '../../guides/guide-links';
import { guidePath } from '../../guides/guides';
import { LanguageService } from '../../services/i18n/language.service';
import { TranslatePipe } from '../../services/i18n/translate.pipe';

/** "Read also": links to the guides that fit the page, those written in the page's language only */
@Component({
  selector: 'app-guide-links',
  imports: [RouterLink, TranslatePipe],
  template: `
    @if (links().length) {
      <nav class="gl" [attr.aria-label]="'guides.readAlso' | t">
        <p class="gl__k">{{ 'guides.readAlso' | t }}</p>
        <div class="gl__grid">
          @for (l of links(); track l.link) {
            <a class="gl__card" [routerLink]="l.link"><small>{{ 'guides.eyebrow' | t }}</small><span>{{ l.title }}</span><i aria-hidden="true">→</i></a>
          }
        </div>
      </nav>
    }
  `,
  styles: `
    :host{display:block}
    .gl{font-family:'Poppins',sans-serif;max-width:1200px;margin:2.5rem auto;padding:0 1rem}
    .gl__k{font-size:.74rem;font-weight:600;letter-spacing:.24em;text-transform:uppercase;color:#db2877;margin:0 0 1rem}
    .gl__grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(15rem,1fr));gap:.75rem}
    .gl__card{display:flex;flex-direction:column;gap:.35rem;padding:1.1rem 1.2rem;border:1px solid #e2e8f0;border-radius:16px;background:#fff;color:#0f172a;text-decoration:none;transition:border-color .2s,transform .2s,box-shadow .2s}
    .gl__card:hover{border-color:#a7bae9;transform:translateY(-2px);box-shadow:0 20px 34px -28px rgba(15,23,42,.45)}
    .gl__card small{font-size:.66rem;font-weight:600;letter-spacing:.16em;text-transform:uppercase;color:#94a3b8}
    .gl__card span{font-size:.95rem;font-weight:600;line-height:1.35}
    .gl__card i{font-style:normal;margin-top:auto;color:#384f8c}
  `,
})
export class GuideLinksComponent {
  readonly ids = input.required<string[]>();
  private readonly language = inject(LanguageService).currentLanguageCode();

  // The router adds the language itself
  readonly links = computed(() =>
    this.ids().flatMap((id) => {
      const entry = GUIDE_LINKS[id]?.[this.language];
      return entry ? [{ title: entry.title, link: guidePath(this.language, entry.slug) }] : [];
    }),
  );
}
