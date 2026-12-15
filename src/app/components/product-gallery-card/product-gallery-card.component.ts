import { ProductNamePipe } from '../../shared/product-name.pipe';
import { TranslatePipe } from '../../services/i18n/translate.pipe';
import { Component, computed, input, signal } from '@angular/core';
import { ProductSimpleDto } from '../../models/product';
import { RouterLink } from '@angular/router';
import { productPath } from '../../shared/product-path';
import { hasStudioSet } from '../../shared/studio-set';
import { StudioSetImageComponent } from '../studio-set-image/studio-set-image.component';

@Component({
  selector: 'app-product-gallery-card',
  imports: [ProductNamePipe, TranslatePipe, RouterLink, StudioSetImageComponent],
  templateUrl: './product-gallery-card.component.html',
  styleUrl: './product-gallery-card.component.scss',
})
export class ProductGalleryCardComponent {
  product = input.required<ProductSimpleDto>();
  showLargeImage = input(false);
  /** The largest view (two columns) keeps the artwork itself in its own shape, also for products with the new image set */
  classic = input(false);
  fromPrice = computed(() => this.product().cheapestPrice);
  /** Products with the new image set get the uniform 4:5 studio card */
  studioSet = computed(() => !this.classic() && hasStudioSet(this.product()));
  /** In the classic card the set's hover image is the 4:5 grey studio: shown whole on the same grey, never cropped to the artwork's shape */
  hoverWhole = computed(() => this.classic() && hasStudioSet(this.product()));
  hovered = signal(false);
  // Reserves the card's height before its image loads, so the gallery columns don't reshuffle as images arrive
  aspectRatio = computed(() => {
    const ratio = this.product().imageRatio;
    return ratio > 0 ? `${ratio}` : null;
  });

  firstImage = computed(() => {
    return this.showLargeImage() ? this.product().image.large || this.product().image.medium || this.product().image.small : this.product().image.medium || this.product().image.small;
  });
  secondImage = computed(() => {
    return this.showLargeImage()
      ? this.product().secondImage.large || this.product().secondImage.medium || this.product().secondImage.small
      : this.product().secondImage.medium || this.product().secondImage.small;
  });

  readonly productPath = productPath;
}
