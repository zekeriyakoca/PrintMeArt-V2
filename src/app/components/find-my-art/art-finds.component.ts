import { ChangeDetectionStrategy, Component, computed, effect, inject, input, output, signal, untracked } from '@angular/core';
import { RouterLink } from '@angular/router';
import { ArtFind, askedFor, FIND_MY_ART, readArtAnswer } from '../../assistant/find-my-art';
import { ProductSimpleDto } from '../../models/product';
import { ApiService } from '../../services/api/api.service';
import { AssistantService } from '../../services/assistant/assistant.service';
import { LanguageService } from '../../services/i18n/language.service';
import { TranslatePipe } from '../../services/i18n/translate.pipe';
import { AnalyticsService } from '../../services/telemetry/analytics.service';
import { artRequestPath, ASKED_STATE } from '../../shared/art-request-path';
import { ProductNamePipe } from '../../shared/product-name.pipe';
import { productPath } from '../../shared/product-path';

/** A work the assistant picked, with the print it stands for */
interface Found extends ArtFind {
  product: ProductSimpleDto;
}

/**
 * Under an answer of "Find my art": the prints the assistant picked, each with its reason, and, when the visitor
 * means an artwork the shop does not have, the offer to request it. The prints are fetched from the catalogue
 * by id; an id the catalogue does not know (any more) is simply not shown.
 */
@Component({
  selector: 'app-art-finds',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ProductNamePipe, RouterLink, TranslatePipe],
  templateUrl: './art-finds.component.html',
  host: { class: 'flex flex-col gap-2 self-stretch empty:hidden' },
})
export class ArtFindsComponent {
  readonly productPath = productPath;
  /** `data` of the answer, as it came */
  readonly data = input<unknown>(null);
  readonly conversationId = input<string | null>(null);
  /** Where the panel was opened from, for the statistics */
  readonly source = input('');
  /** The visitor follows a link out of the panel: it closes */
  readonly left = output<void>();

  private readonly api = inject(ApiService);
  private readonly assistant = inject(AssistantService);
  private readonly analytics = inject(AnalyticsService);

  private readonly answer = computed(() => readArtAnswer(this.data()));
  readonly missing = computed(() => this.answer().missing);
  /** The router adds the language itself */
  readonly requestLink = artRequestPath(inject(LanguageService).currentLanguageCode());
  /** The request page opens with the artwork filled in, as it does from an empty search */
  readonly requestState = computed(() => {
    const missing = this.missing();
    return missing ? { [ASKED_STATE]: askedFor(missing) } : undefined;
  });
  /** Which of the three sentences fits what the assistant knows of the artwork */
  readonly missingKey = computed(() => {
    const missing = this.missing();
    return `assistant.find.missing.${missing?.title && missing.artist ? 'both' : missing?.title ? 'title' : 'artist'}`;
  });

  private readonly products = signal<ProductSimpleDto[] | null>(null);
  /** Placeholders while the prints are on their way, so the answer does not jump when they arrive */
  readonly waiting = computed(() => (this.products() === null ? this.answer().finds : []));
  /** In the assistant's order, best first */
  readonly found = computed<Found[]>(() => {
    const products = this.products() ?? [];
    return this.answer().finds.flatMap((find) => {
      const product = products.find((candidate) => candidate.id === find.id);
      return product ? [{ ...find, product }] : [];
    });
  });

  private readonly load = effect((onCleanup) => {
    const ids = this.answer().finds.map((find) => find.id);
    if (!ids.length) return this.products.set([]);
    this.products.set(null);
    const request = this.api.getProductsByIds(ids).subscribe({
      next: (products) => this.products.set(products),
      error: () => this.products.set([]),
    });
    onCleanup(() => request.unsubscribe());
  });

  private offered = false;
  private readonly offer = effect(() => {
    const missing = this.missing();
    if (!missing || this.offered) return;
    this.offered = true;
    untracked(() => this.analytics.trackAssistantRequestOffered(FIND_MY_ART, { source: this.source(), title: missing.title ?? '', artist: missing.artist ?? '' }));
  });

  /** A click on a print's card: the card's own link goes to its page */
  onPick(event: MouseEvent, find: Found, position: number) {
    if (!(event.target instanceof Element) || !event.target.closest('a')) return;
    const conversationId = this.conversationId();
    if (conversationId) this.assistant.outcome(conversationId, 'clicked', { productId: find.id });
    this.analytics.trackAssistantResultClicked(FIND_MY_ART, { source: this.source(), product_id: find.id, position });
    // Opened in a new tab, the list and the conversation stay as they are
    if (!event.metaKey && !event.ctrlKey && !event.shiftKey) this.left.emit();
  }
}
