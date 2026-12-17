import { TranslatePipe } from '../../services/i18n/translate.pipe';
import { Component, computed, DestroyRef, effect, inject, signal } from '@angular/core';
import { ScrollLockService } from '../../services/scroll-lock/scroll-lock.service';

import { FrameCardComponent } from '../../components/frame-card/frame-card.component';
import {
  ImageGalleryModalComponent,
  GalleryImage,
} from '../../components/image-gallery-modal/image-gallery-modal.component';
import { SectionTitleComponent } from '../../components/section-title/section-title.component';

export interface Frame {
  id: number;
  name: string;
  description: string;
  image: string;
  hoverImage: string;
  allImages: string[];
  /** Not shown for now; set to false (or remove) to show it again */
  hidden?: boolean;
}

@Component({
  selector: 'app-frames-catalog',
  standalone: true,
  imports: [
    TranslatePipe,
    FrameCardComponent,
    ImageGalleryModalComponent,
    SectionTitleComponent
],
  templateUrl: './frames-catalog.component.html',
  styleUrl: './frames-catalog.component.scss',
})
export class FramesCatalogComponent {
  private allFrames: Frame[] = [
    {
      id: 1,
      name: 'Black | EDSBRUK',
      description:
        'Traditional, sturdy frame with a soft profile; many sizes for picture walls.',
      image:
        'https://www.ikea.com/nl/en/images/products/edsbruk-frame-black-stained__0723741_pe734158_s5.jpg?f=s',
      hoverImage:
        'https://www.ikea.com/nl/en/images/products/edsbruk-frame-black-stained__0723740_pe734159_s5.jpg?f=s',
      allImages: [
        'https://www.ikea.com/nl/en/images/products/edsbruk-frame-black-stained__0723741_pe734158_s5.jpg?f=s',
        'https://www.ikea.com/nl/en/images/products/edsbruk-frame-black-stained__0723740_pe734159_s5.jpg?f=s',
      ],
      hidden: true,
    },
    {
      id: 3,
      name: 'White | EDSBRUK',
      description:
        'Traditional, sturdy frame with a soft profile; many sizes for picture walls.',
      image:
        'https://www.ikea.com/nl/en/images/products/edsbruk-frame-white__0706506_pe725889_s5.jpg?f=s',
      hoverImage:
        'https://www.ikea.com/nl/en/images/products/edsbruk-frame-white__0706504_pe725890_s5.jpg?f=s',
      allImages: [
        'https://www.ikea.com/nl/en/images/products/edsbruk-frame-white__0706506_pe725889_s5.jpg?f=s',
        'https://www.ikea.com/nl/en/images/products/edsbruk-frame-white__0706504_pe725890_s5.jpg?f=s',
      ],
      hidden: true,
    },
    {
      id: 4,
      name: 'Brown | RAMSBORG',
      description:
        'Sustainable solid wood—durable, renewable, and ages with character.',
      image:
        'https://www.ikea.com/nl/en/images/products/ramsborg-frame-brown__0726700_pe735389_s5.jpg?f=s',
      hoverImage:
        'https://www.ikea.com/nl/en/images/products/ramsborg-frame-brown__0726699_pe735390_s5.jpg?f=xl',
      allImages: [
        'https://www.ikea.com/nl/en/images/products/ramsborg-frame-brown__0726700_pe735389_s5.jpg?f=s',
        'https://www.ikea.com/nl/en/images/products/ramsborg-frame-brown__0726699_pe735390_s5.jpg?f=xl',
      ],
      hidden: true,
    },
    {
      id: 5,
      name: 'Black | RÖDALM',
      description:
        'Modern frame design that does justice to your favourite motifs.',
      image:
        'https://www.ikea.com/nl/en/images/products/rodalm-frame-black__1251233_pe924195_s5.jpg?f=s',
      hoverImage:
        'https://www.ikea.com/nl/en/images/products/rodalm-frame-black__1251232_pe924196_s5.jpg?f=s',
      allImages: [
        'https://www.ikea.com/nl/en/images/products/rodalm-frame-black__1251233_pe924195_s5.jpg?f=s',
        'https://www.ikea.com/nl/en/images/products/rodalm-frame-black__1251232_pe924196_s5.jpg?f=s',
      ],
      hidden: true,
    },
    {
      id: 9,
      name: 'Natural Oak',
      description: 'Natural oak frame with a warm, visible wood grain.',
      image:
        'https://genstorageaccount3116.blob.core.windows.net/printme-images/frame-oak-v2-600.webp',
      hoverImage:
        'https://genstorageaccount3116.blob.core.windows.net/printme-images/frame-oak-detail-v2-600.webp',
      allImages: [
        'https://genstorageaccount3116.blob.core.windows.net/printme-images/frame-oak-v2.webp',
        'https://genstorageaccount3116.blob.core.windows.net/printme-images/frame-oak-detail-v2.webp',
      ],
    },
    {
      id: 15,
      name: 'Black Oak',
      description: 'Black-stained solid oak frame with a slim 1.2 cm profile and a clear acrylic front.',
      image:
        'https://genstorageaccount3116.blob.core.windows.net/printme-images/frame-black-oak-600.webp',
      hoverImage:
        'https://genstorageaccount3116.blob.core.windows.net/printme-images/frame-black-oak-detail-600.webp',
      allImages: [
        'https://genstorageaccount3116.blob.core.windows.net/printme-images/frame-black-oak.webp',
        'https://genstorageaccount3116.blob.core.windows.net/printme-images/frame-black-oak-detail.webp',
      ],
    },
    {
      id: 10,
      name: 'Dark Walnut',
      description: 'Dark walnut frame with a fine, straight grain and a flat 1.5 cm deep profile.',
      image:
        'https://genstorageaccount3116.blob.core.windows.net/printme-images/frame-walnut-600.webp',
      hoverImage:
        'https://genstorageaccount3116.blob.core.windows.net/printme-images/frame-walnut-detail-600.webp',
      allImages: [
        'https://genstorageaccount3116.blob.core.windows.net/printme-images/frame-walnut.webp',
        'https://genstorageaccount3116.blob.core.windows.net/printme-images/frame-walnut-detail.webp',
      ],
      hidden: true,
    },
  ];

  frames = this.allFrames.filter((frame) => !frame.hidden);

  isGalleryOpen = signal(false);

  // The page behind stays still while the gallery is open
  private readonly scrollLock = inject(ScrollLockService);
  private readonly galleryScrollLock = effect(() => {
    if (this.isGalleryOpen()) this.scrollLock.lock(this);
    else this.scrollLock.unlock(this);
  });
  private readonly releaseOnDestroy = inject(DestroyRef).onDestroy(() => this.scrollLock.unlock(this));
  selectedFrameIndex = signal(0);

  // computed, not a getter: a new array on every change detection made the modal jump back to the first image
  galleryImages = computed<GalleryImage[]>(() => {
    const frame = this.frames[this.selectedFrameIndex()];
    return frame?.allImages.map((url, index) => ({ id: index, url })) || [];
  });

  openGallery(index: number) {
    this.selectedFrameIndex.set(index);
    this.isGalleryOpen.set(true);
  }

  closeGallery() {
    this.isGalleryOpen.set(false);
  }
}
