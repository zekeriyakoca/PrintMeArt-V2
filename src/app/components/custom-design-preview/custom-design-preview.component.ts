import { TranslatePipe } from '../../services/i18n/translate.pipe';
import { Component, input, output } from '@angular/core';

@Component({
  selector: 'app-custom-design-preview',
  standalone: true,
  imports: [TranslatePipe],
  templateUrl: './custom-design-preview.component.html',
  styleUrl: './custom-design-preview.component.scss',
})
export class CustomDesignPreviewComponent {
  imageUrl = input<string | null>(null);
  /** The image is our own centred render, not a design the customer saved: says so and offers the editor */
  automatic = input(false);
  /** A new render is on its way; the image on screen stays until it is there */
  rendering = input(false);
  edit = output<void>();
}
