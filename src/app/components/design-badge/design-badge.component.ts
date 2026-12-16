import { ChangeDetectionStrategy, Component, inject, OnDestroy, signal } from '@angular/core';
import { TranslatePipe } from '../../services/i18n/translate.pipe';
import { DesignShelf } from '../../shared/design-shelf';

/**
 * On the gallery image that shows the customer's saved design: says it is theirs, and offers to edit or remove it.
 * Remove asks once first. Fetched only when a design is saved.
 */
@Component({
  selector: 'app-design-badge',
  imports: [TranslatePipe],
  templateUrl: './design-badge.component.html',
  styleUrl: './design-badge.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '(click)': '$event.stopPropagation()' },
})
export class DesignBadgeComponent implements OnDestroy {
  private readonly shelf = inject(DesignShelf);
  /** Remove asks "sure?" first; on its own it goes back after a few seconds */
  confirming = signal(false);
  private timer: ReturnType<typeof setTimeout> | null = null;

  edit() {
    this.shelf.editAsked.update((n) => n + 1);
  }

  ask() {
    this.confirming.set(true);
    this.timer = setTimeout(() => this.confirming.set(false), 6000);
  }

  cancel() {
    if (this.timer) clearTimeout(this.timer);
    this.confirming.set(false);
  }

  remove() {
    this.cancel();
    this.shelf.removeAsked.update((n) => n + 1);
  }

  ngOnDestroy() {
    if (this.timer) clearTimeout(this.timer);
  }
}
