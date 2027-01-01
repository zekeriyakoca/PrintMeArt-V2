import { ChangeDetectionStrategy, Component, input, model } from '@angular/core';
import { buildFindContext, FIND_MY_ART, ListState } from '../../assistant/find-my-art';
import { TranslatePipe } from '../../services/i18n/translate.pipe';
import { AssistantContextProvider, AssistantPanelComponent } from '../assistant-panel/assistant-panel.component';
import { ArtFindsComponent } from './art-finds.component';

/**
 * "Describe what you are looking for" on the list of prints: the chat panel with the assistant that searches the
 * catalogue by meaning and shows the prints that fit under its answer. Fetched when first opened.
 */
@Component({
  selector: 'app-find-my-art',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [AssistantPanelComponent, ArtFindsComponent, TranslatePipe],
  template: `
    <app-assistant-panel
      [assistantKey]="key"
      [title]="'assistant.find.title' | t"
      [greeting]="'assistant.find.greeting' | t"
      [suggestions]="['assistant.find.suggest1' | t, 'assistant.find.suggest2' | t, 'assistant.find.suggest3' | t, 'assistant.find.suggest4' | t]"
      [contextProvider]="context"
      [dataTemplate]="finds"
      [source]="source()"
      [seed]="seed()"
      [(open)]="open"
    />
    <ng-template #finds let-data let-conversationId="conversationId">
      <app-art-finds [data]="data" [conversationId]="conversationId" [source]="source()" (left)="open.set(false)" />
    </ng-template>
  `,
})
export class FindMyArtComponent {
  /** The list as it is searched and narrowed at this moment */
  readonly list = input.required<() => ListState>();
  /** Where it was opened from: 'search' or 'empty' */
  readonly source = input('');
  /** What was searched for without a result: a draft in the box, sent only when the visitor sends it */
  readonly seed = input('');
  readonly open = model(false);

  readonly key = FIND_MY_ART;
  readonly context: AssistantContextProvider = () => buildFindContext(this.list()());
}
