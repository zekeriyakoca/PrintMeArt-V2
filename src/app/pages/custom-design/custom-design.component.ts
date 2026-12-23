import { Component, signal, computed, OnDestroy, inject, viewChild, ElementRef, afterNextRender } from '@angular/core';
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
import { customDesignMemory } from '../../shared/custom-design-memory';
import { DesignShelf } from '../../shared/design-shelf';
import { GuideLinksComponent } from '../../components/guide-links/guide-links.component';
import { READ_ALSO } from '../../guides/guide-links';
import { ActivatedRoute } from '@angular/router';
import { TranslatePipe } from '../../services/i18n/translate.pipe';
import { IconComponent } from '../../components/shared/icon/icon.component';
import { LanguageService } from '../../services/i18n/language.service';
import { AnalyticsService } from '../../services/telemetry/analytics.service';

@Component({
  selector: 'app-custom-design',
  standalone: true,
  imports: [
    ProductPurchaseSidebarComponent,
    CustomDesignUploadComponent,
    CustomDesignPreviewComponent,
    CustomDesignCtaComponent,
    CustomDesignHowItWorksComponent,
    GuideLinksComponent,
    CustomDesignPricesComponent,
    TranslatePipe,
    IconComponent,
  ],
  // One saved design for the page's two sidebars and its gallery
  providers: [DesignShelf],
  templateUrl: './custom-design.component.html',
  styleUrl: './custom-design.component.scss',
})
export class CustomDesignComponent
  extends BasePageComponent
  implements OnDestroy
{
  readonly readAlso = READ_ALSO.design;
  private readonly apiService = inject(ApiService);
  private readonly toastService = inject(ToastService);
  private readonly analytics = inject(AnalyticsService);
  private readonly language = inject(LanguageService).currentLanguageCode();

  /** Opened from an ad (the ad's link carries ?lp=ad): the first screen continues the ad. Part of the address, so the server keeps this version apart */
  readonly adLanding = inject(ActivatedRoute).snapshot.queryParamMap.get('lp') === 'ad';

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

  /** The from price as the ad writes it: €9,90 in Dutch, German and French, €9.90 in English; empty until the product is known */
  fromPrice = computed(() => {
    const price = this.customProduct().cheapestPrice;
    if (!(price > 0)) return '';
    const text = price.toFixed(2);
    return `€${this.language === 'en' ? text : text.replace('.', ',')}`;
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

  /** Back on the page (or a new tab, a reload): the upload from before shows again; its saved design comes back in the sidebar */
  private readonly restoreUpload = afterNextRender(() => {
    const upload = customDesignMemory.read()?.upload;
    if (!upload || this.imageUrl()) return;
    this.imageUrl.set(upload);
    this.uploadedImageUrl.set(upload);
    this.setMetadataFromImage(upload);
    // Uploads are deleted after the order or 90 days: a file gone from storage is forgotten, not shown broken
    const probe = new Image();
    probe.onerror = () => {
      if (this.uploadedImageUrl() !== upload) return;
      customDesignMemory.forget();
      this.imageUrl.set(null);
      this.uploadedImageUrl.set(null);
      this.savedDesignImageUrl.set(null);
    };
    probe.src = upload;
  });

  private readonly uploadArea = viewChild('uploadArea', { read: ElementRef<HTMLElement> });
  private readonly uploader = viewChild(CustomDesignUploadComponent);

  /** Phones: the intro above is not needed to start, so the page glides down to the upload area on its own, slowly */
  private readonly glideToUpload = afterNextRender(() => {
    // From an ad the first screen already holds the upload button
    if (this.adLanding || window.innerWidth >= 768 || window.scrollY > 10 || location.hash) return;
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    let cancelled = false;
    // The customer's own touch or scroll always wins
    const stop = () => (cancelled = true);
    const events = ['touchstart', 'wheel', 'keydown'] as const;
    events.forEach((e) => window.addEventListener(e, stop, { once: true, passive: true }));
    const cleanup = () => events.forEach((e) => window.removeEventListener(e, stop));
    setTimeout(() => {
      const upload = this.uploadArea()?.nativeElement;
      if (cancelled || !upload || window.scrollY > 10) return cleanup();
      const header = document.querySelector('header')?.getBoundingClientRect().height ?? 0;
      const from = window.scrollY;
      const to = Math.max(0, upload.getBoundingClientRect().top + from - header - 12);
      const duration = 1100;
      const start = performance.now();
      const ease = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
      const step = (now: number) => {
        if (cancelled) return cleanup();
        const t = Math.min(1, (now - start) / duration);
        // instant: the page-wide smooth scrolling would chase every frame of this glide
        window.scrollTo({ top: from + (to - from) * ease(t), behavior: 'instant' });
        if (t < 1) requestAnimationFrame(step);
        else cleanup();
      };
      requestAnimationFrame(step);
    }, 700);
  });

  /** The ad visitor taps the big button; the label opens the file picker itself */
  onAdHeroUpload(): void {
    this.analytics.track('ad_hero_upload_click', {}, { ga4: false, posthog: true });
  }

  onImageUrlSelected(url: string | null): void {
    // A new photo: the one remembered from before goes
    if (url) customDesignMemory.forget();
    this.imageUrl.set(url);
    this.uploadedImageUrl.set(null);
    this.savedDesignImageUrl.set(null);
    // The render of the photo before goes at once; the sidebar lets go of it a moment later
    this.autoDesignImageUrl.set(null);
    this.imageMetadata.set(null);
    if (url) this.setMetadataFromImage(url);
  }

  onImageUploaded(url: string): void {
    customDesignMemory.rememberUpload(url);
    this.uploadedImageUrl.set(url);
    this.openPreview();
  }

  /** The customer takes the photo off: the page goes back to the start, and the photo is not remembered for a next visit */
  removePhoto(): void {
    customDesignMemory.forget();
    this.uploader()?.reset();
    this.onImageUrlSelected(null);
    this.uploadArea()?.nativeElement.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  /** Opens Preview & Design in the visible sidebar */
  openPreview(): void {
    this.previewOpenTrigger.update((v) => v + 1);
  }

  /** null: the saved design no longer matches the chosen size or options, so the page stops showing it */
  onSavedDesign(url: string | null): void {
    this.savedDesignImageUrl.set(url);
  }

  private readonly designPreview = viewChild<ElementRef<HTMLElement>>('designPreview');

  /** After Preview & Design closes, brings the customer's own image back into view */
  focusDesign(): void {
    // Wait a frame: the closing editor gives the page its scrolling back first
    requestAnimationFrame(() => {
      const design = this.designPreview()?.nativeElement;
      if (!design) return;
      // Phones and tablets: the sticky bar comes in at the design, so the design goes just under it, never beneath it
      if (window.innerWidth < 1024) {
        // Two sidebars each carry one; the hidden copy's measures 0
        const bar = Math.max(0, ...[...document.querySelectorAll('.sticky-buy')].map((el) => el.getBoundingClientRect().height)) || 80;
        window.scrollTo({ top: design.getBoundingClientRect().top + window.scrollY - bar - 12, behavior: 'smooth' });
        return;
      }
      design.scrollIntoView({ behavior: 'smooth', block: 'center' });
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
