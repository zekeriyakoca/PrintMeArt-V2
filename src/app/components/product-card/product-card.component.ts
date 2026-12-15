import { ProductNamePipe } from '../../shared/product-name.pipe';
import { TranslatePipe } from '../../services/i18n/translate.pipe';
import { Component, computed, input, signal } from '@angular/core';
import { ProductSimpleDto } from '../../models/product';
import { RouterLink } from '@angular/router';
import { productPath } from '../../shared/product-path';
import { hasStudioSet } from '../../shared/studio-set';
import { StudioSetImageComponent } from '../studio-set-image/studio-set-image.component';

@Component({
  selector: 'app-product-card',
  imports: [ProductNamePipe, TranslatePipe, RouterLink, StudioSetImageComponent],
  templateUrl: './product-card.component.html',
  styleUrl: './product-card.component.scss',
})
export class ProductCardComponent {
  product = input.required<ProductSimpleDto>();
  fromPrice = computed(() => this.product().cheapestPrice);
  /** Products with the new image set get the uniform 4:5 studio card */
  studioSet = computed(() => hasStudioSet(this.product()));
  hovered = signal(false);

  readonly productPath = productPath;
}
