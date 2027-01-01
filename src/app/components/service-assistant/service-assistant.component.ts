import { DOCUMENT } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { buildServiceContext, SERVICE_ASSISTANT } from '../../assistant/service-assistant';
import { ServiceDesk } from '../../services/assistant/service-desk.service';
import { Bootstrap } from '../../services/bootstrap/bootstrap';
import { TranslatePipe } from '../../services/i18n/translate.pipe';
import { TranslationService } from '../../services/i18n/translation.service';
import { AssistantContextProvider, AssistantPanelComponent } from '../assistant-panel/assistant-panel.component';
import { ServiceLinksComponent } from './service-links.component';

/**
 * "Ask a question" and, on a product page, "Ask about this artwork": the chat panel with the assistant that answers
 * from what the shop says about itself, and points to the page that says more. One for the whole shop, in the app's
 * shell: the general conversation is one for the whole visit, and each artwork asked about has its own. Fetched
 * when first opened.
 */
@Component({
  selector: 'app-service-assistant',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [AssistantPanelComponent, ServiceLinksComponent, TranslatePipe],
  template: `
    <app-assistant-panel
      [assistantKey]="key"
      [title]="(aboutArtwork() ? 'assistant.service.artworkTitle' : 'assistant.service.title') | t"
      [greeting]="(aboutArtwork() ? 'assistant.service.artworkGreeting' : 'assistant.service.greeting') | t"
      [suggestions]="
        aboutArtwork()
          ? ['assistant.service.artworkSuggest1' | t, 'assistant.service.artworkSuggest2' | t, 'assistant.service.artworkSuggest3' | t]
          : ['assistant.service.suggest1' | t, 'assistant.service.suggest2' | t, 'assistant.service.suggest3' | t, 'assistant.service.suggest4' | t]
      "
      [contextProvider]="context"
      [dataTemplate]="links"
      [source]="desk.source()"
      [topic]="aboutArtwork() ? desk.artworkId() : null"
      [(open)]="desk.open"
    />
    <ng-template #links let-data>
      <app-service-links [data]="data" (left)="desk.open.set(false)" />
    </ng-template>
  `,
})
export class ServiceAssistantComponent {
  readonly desk = inject(ServiceDesk);
  private readonly i18n = inject(TranslationService);
  private readonly document = inject(DOCUMENT);
  private readonly bootstrap = inject(Bootstrap);

  readonly key = SERVICE_ASSISTANT;
  /** Opened from an artwork, and still on its page: the panel says so */
  readonly aboutArtwork = computed(() => this.desk.source() === 'artwork' && !!this.desk.artwork());

  /**
   * The page as it is when a message leaves: what the shop quotes for delivery and returns, and the artwork on any
   * product page, however the panel was opened
   */
  readonly context: AssistantContextProvider = () => buildServiceContext(this.i18n.language, this.document.location.pathname, this.desk.artwork()?.() ?? null, this.bootstrap.shippingInfo());
}
