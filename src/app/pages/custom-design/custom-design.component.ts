import { Component, signal, computed, OnDestroy, inject, viewChild, ElementRef } from '@angular/core';
import { BasePageComponent } from '../basePageComponent';
import { ProductPurchaseSidebarComponent } from '../../components/product-purchase-sidebar/product-purchase-sidebar.component';
import { ProductDto, ProductMetadata } from '../../models/product';
import { CustomDesignUploadComponent } from '../../components/custom-design-upload/custom-design-upload.component';
import { CustomDesignPreviewComponent } from '../../components/custom-design-preview/custom-design-preview.component';
import { FrameOptions } from '../../shared/constants';
import { CustomDesignCtaComponent } from '../../components/custom-design-cta/custom-design-cta.component';
import { CustomDesignPricesComponent } from '../../components/custom-design-prices/custom-design-prices.component';
import { CustomDesignHowItWorksComponent } from '../../components/custom-design-how-it-works/custom-design-how-it-works.component';
import { ToastService } from '../../services/toast/toast.service';
import { ApiService } from '../../services/api/api.service';
import { CUSTOM_PRINT_PRODUCT_ID } from '../../papers/papers';

@Component({
  selector: 'app-custom-design',
  standalone: true,
  imports: [
    ProductPurchaseSidebarComponent,
    CustomDesignUploadComponent,
    CustomDesignPreviewComponent,
    CustomDesignCtaComponent,
    CustomDesignHowItWorksComponent,
    CustomDesignPricesComponent,
  ],
  templateUrl: './custom-design.component.html',
  styleUrl: './custom-design.component.scss',
})
export class CustomDesignComponent
  extends BasePageComponent
  implements OnDestroy
{
  private readonly apiService = inject(ApiService);
  private readonly toastService = inject(ToastService);

  // State
  isMatIncluded = signal(false);
  imageUrl = signal<string | null>(null);
  uploadedImageUrl = signal<string | null>(null);
  savedDesignImageUrl = signal<string | null>(null);
  /** Without a saved design: the print as it will be made, rendered in the browser by the visible sidebar */
  autoDesignImageUrl = signal<string | null>(null);
  designRendering = signal(false);
  previewOpenTrigger = signal(0);
  customProduct = signal<ProductDto>({} as ProductDto);
  imageMetadata = signal<ProductMetadata | null>(null);
  selectedFrameName = signal('Rolled-up');

  // Computed
  isRolledUp = computed(() => this.selectedFrameName() === 'Rolled-up');

  selectedFrameMaskUrl = computed(() => {
    if (this.isRolledUp()) return null;
    const frame = FrameOptions.find((f) => f.name === this.selectedFrameName());
    return frame
      ? this.isMatIncluded()
        ? frame.mask
        : frame.maskWithoutMat
      : null;
  });

  /** The page shows the automatic render, not a design the customer saved */
  showsAutoDesign = computed(() => !this.savedDesignImageUrl() && !!this.autoDesignImageUrl());

  ngOnInit(): void {
    this.apiService
      .getProductById(CUSTOM_PRINT_PRODUCT_ID.toString())
      .subscribe((product) => {
        if (product) this.customProduct.set(product);
      });
  }

  onImageUrlSelected(url: string | null): void {
    this.imageUrl.set(url);
    this.uploadedImageUrl.set(null);
    this.savedDesignImageUrl.set(null);
    // The render of the photo before goes at once; the sidebar lets go of it a moment later
    this.autoDesignImageUrl.set(null);
    this.imageMetadata.set(null);
    if (url) this.setMetadataFromImage(url);
  }

  onImageUploaded(url: string): void {
    this.uploadedImageUrl.set(url);
    this.openPreview();
  }

  /** Opens Preview & Design in the visible sidebar */
  openPreview(): void {
    this.previewOpenTrigger.update((v) => v + 1);
  }

  /** null: the saved design no longer matches the chosen size or options, so the page stops showing it */
  onSavedDesign(url: string | null): void {
    this.savedDesignImageUrl.set(url);
    if (url) this.justSaved = true;
  }

  /** The design was saved in the editor now closing: on phones the page goes on to the paper choice */
  private justSaved = false;

  private readonly designPreview = viewChild<ElementRef<HTMLElement>>('designPreview');

  /** After Preview & Design closes, brings the customer's own image back into view */
  focusDesign(): void {
    const saved = this.justSaved;
    this.justSaved = false;
    // Wait a frame: the closing editor gives the page its scrolling back first
    requestAnimationFrame(() => {
      // Phones and tablets (one column): after a save, the next step is the paper, at the top of the screen
      const paper = saved && window.innerWidth < 1024 ? [...document.querySelectorAll('app-paper-options')].find((el) => el.getClientRects().length > 0) : null;
      if (paper) {
        // Just under the buy bar that pins itself to the top once the price has scrolled away
        const toPaper = () => {
          const bar = document.querySelector('.sticky-buy')?.getBoundingClientRect().height ?? 80;
          window.scrollTo({ top: paper.getBoundingClientRect().top + window.scrollY - bar - 12, behavior: 'smooth' });
        };
        toPaper();
        // The saved design's image loads in above with another height and pushes the paper down: follow it for a moment
        const shot = this.designPreview()?.nativeElement;
        if (shot) {
          let height = shot.offsetHeight;
          const follow = new ResizeObserver(() => {
            if (shot.offsetHeight === height) return;
            height = shot.offsetHeight;
            toPaper();
          });
          follow.observe(shot);
          // Stops after a moment, or as soon as the customer scrolls themselves
          const stop = () => follow.disconnect();
          setTimeout(stop, 3000);
          window.addEventListener('touchstart', stop, { once: true, passive: true });
          window.addEventListener('wheel', stop, { once: true, passive: true });
        }
        return;
      }
      this.designPreview()?.nativeElement.scrollIntoView({ behavior: 'smooth', block: 'center' });
    });
  }

  onUploadError(message: string): void {
    this.toastService.error(message);
  }

  onSelectedFrameChanged(frameName: string): void {
    this.selectedFrameName.set(frameName);
  }

  private setMetadataFromImage(url: string): void {
    const img = new Image();
    img.onload = () => {
      const w = img.naturalWidth;
      const h = img.naturalHeight;
      if (w > 0 && h > 0) {
        this.imageMetadata.set({
          OriginalImageWidth: String(w),
          OriginalImageHeight: String(h),
        } as ProductMetadata);
      }
    };
    img.src = url;
  }
}
