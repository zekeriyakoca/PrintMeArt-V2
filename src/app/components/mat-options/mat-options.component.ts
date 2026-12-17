import { TranslatePipe } from '../../services/i18n/translate.pipe';
import { Component, input, model } from '@angular/core';

@Component({
  imports: [TranslatePipe],
  selector: 'app-mat-options',
  templateUrl: './mat-options.component.html',
  styleUrl: './mat-options.component.scss',
})
export class MatOptionsComponent {
  isMatIncluded = model<boolean>(false);
  /** The frame comes with its passe-partout: shown as included, can't be taken off */
  locked = input(false);
  onMatToggle() {
    if (this.locked()) return;
    this.isMatIncluded.update((current) => !current);
  }
}
