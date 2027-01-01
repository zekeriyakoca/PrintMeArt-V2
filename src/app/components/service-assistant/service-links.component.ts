import { ChangeDetectionStrategy, Component, computed, inject, input, output } from '@angular/core';
import { RouterLink } from '@angular/router';
import { readServiceLinks } from '../../assistant/service-assistant';
import { TranslatePipe } from '../../services/i18n/translate.pipe';
import { TranslationService } from '../../services/i18n/translation.service';

/**
 * Under an answer of "Ask a question": the pages of the shop the assistant points to, as buttons. Only pages that
 * exist in this language are shown; with none there is nothing.
 */
@Component({
  selector: 'app-service-links',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, TranslatePipe],
  template: `
    @if (links().length) {
      <ul class="m-0 flex list-none flex-wrap gap-2 p-0">
        @for (link of links(); track link.path) {
          <li class="min-w-0">
            <a
              class="inline-flex max-w-full cursor-pointer items-center gap-1.5 rounded-full border border-[#384f8c]/35 bg-white px-3.5 py-1.5 text-sm font-medium text-[#384f8c] shadow-[0_1px_2px_rgba(15,23,42,0.04)] transition-colors hover:border-[#384f8c] hover:bg-[#384f8c] hover:text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#384f8c]/45"
              [routerLink]="link.path"
              [fragment]="link.fragment"
              (click)="onFollow($event)"
            >
              <span class="truncate">{{ link.label ?? (link.labelKey ?? '' | t) }}</span>
              <span aria-hidden="true">→</span>
            </a>
          </li>
        }
      </ul>
    }
  `,
  host: { class: 'block self-stretch empty:hidden' },
})
export class ServiceLinksComponent {
  /** `data` of the answer, as it came */
  readonly data = input<unknown>(null);
  /** The visitor follows a link out of the panel: it closes */
  readonly left = output<void>();

  private readonly language = inject(TranslationService).language;
  readonly links = computed(() => readServiceLinks(this.data(), this.language));

  onFollow(event: MouseEvent) {
    // Opened in a new tab, the conversation stays as it is
    if (!event.metaKey && !event.ctrlKey && !event.shiftKey) this.left.emit();
  }
}
