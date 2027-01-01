import { ChangeDetectionStrategy, Component, computed, inject, input, model } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { assistantImage } from '../../assistant/assistant-image';
import { DecideHost, DecidePlan, DecidePriceRow, DecideSnapshot, HELP_ME_DECIDE, buildDecideContext, planFields, planSummary, priceAsks, priceRows } from '../../assistant/help-me-decide';
import { ApiService } from '../../services/api/api.service';
import { AssistantService } from '../../services/assistant/assistant.service';
import { TranslatePipe } from '../../services/i18n/translate.pipe';
import { TranslationService } from '../../services/i18n/translation.service';
import { AnalyticsService } from '../../services/telemetry/analytics.service';
import { AssistantContextProvider, AssistantImageProvider, AssistantPanelComponent } from '../assistant-panel/assistant-panel.component';
import { DecideProposalComponent } from './decide-proposal.component';

/**
 * "Help me decide" on a product page and in Preview & Design: the chat panel with the assistant that knows the
 * print's sizes, papers, frames and prices, and may propose a choice of them. The purchase sidebar is its host: it
 * says what is on the page, and carries out a proposal once the customer applies it. Fetched when first opened.
 */
@Component({
  selector: 'app-help-me-decide',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [AssistantPanelComponent, DecideProposalComponent, TranslatePipe],
  template: `
    <app-assistant-panel
      [assistantKey]="key"
      [title]="'assistant.decide.title' | t"
      [greeting]="'assistant.decide.greeting' | t"
      [suggestions]="starters()"
      [remember]="!ownPhoto()"
      [contextProvider]="context"
      [imageProvider]="image"
      [dataTemplate]="proposal"
      [source]="source()"
      [topic]="topic()"
      [(open)]="open"
    />
    <ng-template #proposal let-data let-conversationId="conversationId">
      <app-decide-proposal [proposal]="data['proposal']" [host]="host()" (shown)="onShown($event)" (applied)="onApplied($event, conversationId)" />
    </ng-template>
  `,
})
export class HelpMeDecideComponent {
  readonly host = input.required<DecideHost>();
  /** Where it was opened from: 'page' or 'editor' */
  readonly source = input('');
  readonly open = model(false);
  /** The product on the page: another one (the page is kept from one artwork to the next) starts the conversation over */
  readonly topic = input<number | null>(null);

  readonly key = HELP_ME_DECIDE;
  private readonly api = inject(ApiService);
  private readonly assistant = inject(AssistantService);
  private readonly analytics = inject(AnalyticsService);
  private readonly i18n = inject(TranslationService);

  /** The visitor's own photo: the next upload is another picture, so its conversation lasts as long as the page */
  readonly ownPhoto = computed(() => this.host().decideSnapshot().ownImage);
  /** Questions to start from, fitted to what is on screen: the editor, the visitor's own photo, or an artwork */
  readonly starters = computed(() => {
    const { editing, ownImage } = this.host().decideSnapshot();
    const set = editing ? 'editor' : ownImage ? 'photo' : 'art';
    return [1, 2, 3].map((number) => this.i18n.t(`assistant.decide.start.${set}${number}`));
  });

  /** The price table of the print on the page, asked for once: it changes with the product and its sizes only */
  private priced: { key: string; rows: Promise<DecidePriceRow[]> } | null = null;

  /** The page as it is when a message leaves */
  readonly context: AssistantContextProvider = async ({ withImage }) => {
    const snapshot = this.host().decideSnapshot();
    // German and French paper texts are large: fetched here, with the first message
    const [prices, { paperText }] = await Promise.all([this.prices(snapshot), import('../../papers/paper-text')]);
    return buildDecideContext(snapshot, prices, (key, params) => this.i18n.t(key, params), paperText, withImage);
  };

  /** The customer's own photo, small; a catalogue work needs none, the assistant is told what it is */
  readonly image: AssistantImageProvider = async () => {
    const { ownImage, imageUrl } = this.host().decideSnapshot();
    return ownImage && imageUrl ? assistantImage(imageUrl) : null;
  };

  private prices(snapshot: DecideSnapshot): Promise<DecidePriceRow[]> {
    const asks = priceAsks(snapshot);
    const key = JSON.stringify([snapshot.product.id, asks.map((ask) => [ask.row.size, ask.row.frame, ask.row.mat, ask.tier])]);
    if (this.priced?.key !== key) {
      const rows = firstValueFrom(this.api.calculatePrices(asks.map((ask) => ask.item))).then(
        (prices) => priceRows(asks, prices),
        () => [],
      );
      this.priced = { key, rows };
    }
    return this.priced.rows;
  }

  onShown(plan: DecidePlan) {
    this.analytics.trackAssistantProposalShown(this.key, { ...this.about(), fields: planFields(plan) });
  }

  onApplied(plan: DecidePlan, conversationId: string | null) {
    if (conversationId) this.assistant.outcome(conversationId, 'applied', planSummary(plan));
    this.analytics.trackAssistantProposalApplied(this.key, { ...this.about(), fields: planFields(plan) });
    // The page (or Preview & Design) shows the result: the panel would lie over it
    this.open.set(false);
  }

  private about() {
    const { product, ownImage } = this.host().decideSnapshot();
    return { source: this.source(), product_id: product.id, own_image: ownImage };
  }
}
