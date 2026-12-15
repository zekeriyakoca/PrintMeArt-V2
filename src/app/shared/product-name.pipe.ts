import { inject, Pipe, PipeTransform } from '@angular/core';
import { TranslationService } from '../services/i18n/translation.service';
import { productName } from './product-name';

/** `{{ product | productName }}`: the artwork's title in the page's language (see productName) */
@Pipe({ name: 'productName' })
export class ProductNamePipe implements PipeTransform {
  private readonly language = inject(TranslationService).language;

  transform(product: Parameters<typeof productName>[0]): string {
    return productName(product, this.language);
  }
}
