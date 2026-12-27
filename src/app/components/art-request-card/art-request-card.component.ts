import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { LanguageService } from '../../services/i18n/language.service';
import { TranslatePipe } from '../../services/i18n/translate.pipe';
import { artRequestPath, ASKED_STATE } from '../../shared/art-request-path';

/**
 * The last card of a list of prints: looking for an artwork that is not here? It leads to the page where it can be asked for.
 * It is the prints' own studio image with a blank sheet in the frame, the question set on it, and their two lines below;
 * a list without prints shows it alone, a little larger.
 */
@Component({
  selector: 'app-art-request-card',
  imports: [RouterLink, TranslatePipe],
  templateUrl: './art-request-card.component.html',
  styleUrl: './art-request-card.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '[class.wide]': 'wide()' },
})
export class ArtRequestCardComponent {
  /** What the visitor searched for in this list; the page opens with it filled in */
  readonly asked = input<string>();
  /** Alone under a list without prints, in place of a card among them */
  readonly wide = input(false);

  /** The router adds the language itself */
  readonly link = artRequestPath(inject(LanguageService).currentLanguageCode());
  readonly state = computed(() => {
    const asked = this.asked()?.trim();
    return asked ? { [ASKED_STATE]: asked } : undefined;
  });
}
