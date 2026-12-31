import { ChangeDetectionStrategy, Component, computed, inject, input, output, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { LanguageService } from '../../services/i18n/language.service';
import { TranslatePipe } from '../../services/i18n/translate.pipe';
import { artRequestPath, ASKED_STATE } from '../../shared/art-request-path';
import { typeAlong } from '../../shared/type-along';

/**
 * A list without prints: it says that nothing was found and offers to get the artwork. Beside the words lies the letter
 * of the request page, with what the visitor searched for already typed into it; the button leads to that page.
 */
@Component({
  selector: 'app-art-request-empty',
  imports: [RouterLink, TranslatePipe],
  templateUrl: './art-request-empty.component.html',
  styleUrl: './art-request-empty.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ArtRequestEmptyComponent {
  /** What the visitor searched for in this list; the request page opens with it filled in */
  readonly asked = input<string>();
  /** The assistant that finds a print from a description can be asked: a second action leads to it */
  readonly assistantOffered = input(false);
  /** That second action was chosen; the list opens the assistant with the search as a draft */
  readonly describe = output<void>();

  readonly term = computed(() => this.asked()?.trim() ?? '');
  /** What the letter has typed of the search so far */
  readonly typed = signal('');
  /** The router adds the language itself */
  readonly link = artRequestPath(inject(LanguageService).currentLanguageCode());
  readonly state = computed(() => (this.term() ? { [ASKED_STATE]: this.term() } : undefined));

  constructor() {
    typeAlong(this.term, this.typed, 55);
  }
}
