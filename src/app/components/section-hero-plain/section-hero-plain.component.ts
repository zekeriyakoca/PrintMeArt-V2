import { RouterLink } from '@angular/router';
import { LinkPipe } from '../../shared/link.pipe';
import { TranslatePipe } from '../../services/i18n/translate.pipe';
import { Component, ChangeDetectionStrategy, inject } from '@angular/core';

import { IconComponent } from '../shared/icon/icon.component';
import { MUSEUMS } from '../../data/museums';
import { LanguageService } from '../../services/i18n/language.service';
import { categoryLink } from '../../shared/category-path';
import { designPath } from '../../shared/design-path';

export interface CategoryCard {
  title: string;
  image: string;
  link: string;
}

@Component({
  selector: 'app-section-hero-plain',
  standalone: true,
  imports: [RouterLink, LinkPipe, TranslatePipe, IconComponent],
  templateUrl: './section-hero-plain.component.html',
  styleUrls: ['./section-hero-plain.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SectionHeroPlainComponent {
  readonly museumCount = MUSEUMS.length;

  categories: CategoryCard[] = [
    {
      title: 'home.cardMuseum',
      image:
        '/assets/images/home-card-museum.webp',
      link: categoryLink(inject(LanguageService).currentLanguageCode(), 'Art Prints'),
    },
    {
      title: 'home.cardCustom',
      image:
        'https://genstorageaccount3116.blob.core.windows.net/printme-images/home-card-custom.webp',
      link: designPath(inject(LanguageService).currentLanguageCode()),
    },
    {
      title: 'home.cardBestSellers',
      image:
        'https://genstorageaccount3116.blob.core.windows.net/printme-images/home-card-bestsellers.webp',
      link: '/products',
    },
  ];
}
