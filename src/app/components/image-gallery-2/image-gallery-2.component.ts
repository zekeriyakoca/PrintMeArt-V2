import { TranslatePipe } from '../../services/i18n/translate.pipe';
import { NgTemplateOutlet } from '@angular/common';
import { Component, computed, input, signal } from '@angular/core';
import { detailUrls, ProductImageDto } from '../../models/product';
import { ImageGalleryModalComponent } from '../image-gallery-modal/image-gallery-modal.component';
import { IconComponent } from '../shared/icon/icon.component';
import { CloseupCycleDirective } from '../shared/closeup/closeup-cycle.directive';
import { CloseupSliderComponent } from '../shared/closeup/closeup-slider.component';
import { ImageGalleryMobileComponent } from '../image-gallery-mobile/image-gallery-mobile.component';

@Component({
  selector: 'app-image-gallery-2',
  imports: [NgTemplateOutlet, TranslatePipe, ImageGalleryModalComponent, IconComponent, CloseupCycleDirective, CloseupSliderComponent, ImageGalleryMobileComponent],
  templateUrl: './image-gallery-2.component.html',
  styleUrl: './image-gallery-2.component.scss',
})
export class ImageGallery2Component {
  images = input<ProductImageDto[]>([]);
  /** What the pictures show, for screen readers and image search */
  alt = input('');
  /** Close-up crops of the main image for the hover loupe */
  crops = computed(() => detailUrls(this.images()[0]?.detail));
  /** The first close-up tile slides through all the crops */
  sliderIndex = computed(() => this.images().findIndex((image) => image.isDetail));
  showGallery = false;
  mainImageIndex = signal(0);
  galleryStartIndex = signal(0);

  sideImageIndices = computed(() => {
    const main = this.mainImageIndex();
    return [0, 1, 2, 3].filter((i) => i !== main);
  });

  setMainImage(index: number) {
    this.mainImageIndex.set(index);
  }

  frameGuideImage = 'https://genstorageaccount3116.blob.core.windows.net/printme-images/frame-guide.avif';
  paperImage = 'https://genstorageaccount3116.blob.core.windows.net/printme-images/paper-art-1.webp';

  galleryImages = computed(() => {
    return [
      ...this.images().map((item, index) => ({
        id: index,
        url: item.large,
        full: item.xLarge || undefined,
        isDetail: item.isDetail,
      })),
      { id: -1, url: this.paperImage },
      { id: -2, url: this.frameGuideImage },
    ];
  });

  openGallery(startIndex: number = 0) {
    this.galleryStartIndex.set(startIndex);
    this.showGallery = true;
    // You can set the starting index if needed
  }

  closeGallery() {
    this.showGallery = false;
  }
}
