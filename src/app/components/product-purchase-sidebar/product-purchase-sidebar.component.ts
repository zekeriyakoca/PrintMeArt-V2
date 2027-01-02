import { showsIdeal } from '../../services/i18n/languages';
import { TranslatePipe } from '../../services/i18n/translate.pipe';
import { SizeOption } from './../../models/size-option';
import { afterNextRender, Component, computed, DestroyRef, effect, ElementRef, inject, Injector, input, model, output, signal, untracked, viewChild, linkedSignal } from '@angular/core';
import { OptionGroupDto, ProductDto, ProductMetadata } from '../../models/product';
import { ApiService } from '../../services/api/api.service';
import { CartService } from '../../services/cart/cart.service';
import { BasePageComponent } from '../../pages/basePageComponent';
import { CUSTOMISED_DESIGN, SelectedOptionDto } from '../../models/cart-item';
import { CommonModule } from '@angular/common';
import { RouterLink } from '@angular/router';
import { LinkPipe } from '../../shared/link.pipe';
import { FrameOptionsComponent } from '../frame-options/frame-options.component';
import { IconComponent } from '../shared/icon/icon.component';
import { MatOptionsComponent } from '../mat-options/mat-options.component';
import { PaperOptionsComponent } from '../paper-options/paper-options.component';
import { SizeOptionsComponent } from '../size-options/size-options.component';
import { isMatIncludedWithFrame, MoreSizeOptions, isFrameOutOfStock, SHOW_NEW_STYLE_STAMP, SizeOptions, sizesInFrame } from '../../shared/constants';
import { NewStampComponent } from '../shared/new-stamp/new-stamp.component';
import { CUSTOM_PRINT_PRODUCT_ID, PAPER_TIERS, PaperChoice, PaperTier, defaultPaperChoice, paperChoiceFromSaved, paperChoiceName, paperName } from '../../papers/papers';
import { TranslationService } from '../../services/i18n/translation.service';
import { productName } from '../../shared/product-name';
import { PpiBarComponent } from '../ppi-bar/ppi-bar.component';
import { AnalyticsService } from '../../services/telemetry/analytics.service';
import { ToastService } from '../../services/toast/toast.service';
import { DimensionParser } from '../../utils/dimension-parser';
import { NO_WHITE_BORDER, WhiteBorder, whiteBorderFromPreset } from '../../shared/white-border';
import { ProductPreviewComponent } from '../product-preview/product-preview.component';
import { DesignSessionDirective } from '../product-preview/design-session.directive';
import { Bootstrap } from '../../services/bootstrap/bootstrap';
import { EffectiveImagePixelsResolver } from '../../utils/effective-image-pixels';
import { SizeSharpness } from '../size-options/size-options.component';
import { TooltipComponent } from '../shared/tooltip/tooltip.component';
import { EnhancementOptionsComponent } from '../enhancement-options/enhancement-options.component';
import { SavedDesignChangedDialogComponent } from '../saved-design-changed-dialog/saved-design-changed-dialog.component';
import { customDesignMemory, SavedDesign } from '../../shared/custom-design-memory';
import { DesignShelf } from '../../shared/design-shelf';
import { STYLE_IDS } from '../../shared/design-styles';
import { DesignCustomization, DesignEdit, designKeyOf } from '../../shared/design-customization';
import { nextRender } from '../../shared/next-render';
import { AssistantService } from '../../services/assistant/assistant.service';
import { AssistantLostDirective } from '../../services/assistant/assistant-lost.directive';
import { HelpMeDecideComponent } from '../help-me-decide/help-me-decide.component';
// Types only: the assistant's own code is fetched with its panel
import type { DecideHost, DecidePlan, DecideSnapshot } from '../../assistant/help-me-decide';

@Component({
  selector: 'app-product-purchase-sidebar',
  imports: [TranslatePipe, CommonModule, RouterLink, LinkPipe, FrameOptionsComponent, IconComponent, MatOptionsComponent, PaperOptionsComponent, SizeOptionsComponent, PpiBarComponent, ProductPreviewComponent, DesignSessionDirective, EnhancementOptionsComponent, TooltipComponent, SavedDesignChangedDialogComponent, NewStampComponent, HelpMeDecideComponent, AssistantLostDirective],
  templateUrl: './product-purchase-sidebar.component.html',
  styleUrl: './product-purchase-sidebar.component.scss',
})
export class ProductPurchaseSidebarComponent extends BasePageComponent {
  /** The "New" stamp beside the way to the styles */
  readonly showNewStamp = SHOW_NEW_STYLE_STAMP;
  /** How many styles there are, and the papers of the three small prints on the way to them (back left, back right, front) */
  readonly styleCount = STYLE_IDS.length;
  readonly fanPapers = ['navy', 'pine', 'cream'] as const;
  private variantId: number = 1;
  SizeOptions = SizeOptions;
  readonly shippingInfo = inject(Bootstrap).shippingInfo;
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  product = model<ProductDto>({} as ProductDto);
  isMatIncluded = model<boolean>(false);
  /** Custom image URL for custom design products (uploaded to backend) */
  customImageUrl = input<string | null>(null);
  /** Pixel size of the uploaded image for custom design products; kept apart from the product so a new photo keeps the chosen options */
  customImageMetadata = input<ProductMetadata | null>(null);
  /** Increment to programmatically open the preview popup */
  openPreviewTrigger = input<number>(0);
  /** Phones: a bar pinned to the bottom with the price and add to cart, once the buttons have scrolled away */
  stickyBar = input<boolean>(false);
  /** Phones: the sticky bar comes in once this reaches the top (the design on Custom design, the end of the gallery on artworks) */
  stickyAnchor = input<HTMLElement | null>(null);

  onSelectedFrameChanged = output<string>();
  /** The saved design's snapshot, or null once it no longer matches the options chosen (size, frame, mat, border, artwork) */
  designSaved = output<string | null>();
  /** The print as it will be made, while no design is saved: a local image of the editor's own render, or null for none */
  designRendered = output<string | null>();
  /** That image is being made */
  designRendering = output<boolean>();
  /** Preview & Design closed */
  previewClosed = output<void>();
  /** The price of the options chosen now, for the page's search engine description */
  priceChange = output<number>();

  selectedSize = model<SizeOption | null>(null);
  private readonly i18n = inject(TranslationService);
  readonly showIdeal = showsIdeal(this.i18n.language);
  /** The work's title in the sticky bar: Dutch on /nl when we have it (the cart keeps the English name) */
  name = computed(() => productName(this.product(), this.i18n.language));
  /** The customer prints an image of their own (Your design), not one from the catalog */
  readonly ownImage = computed(() => this.product().id === CUSTOM_PRINT_PRODUCT_ID);
  /**
   * The paper tier and, in it, the customer's own paper or the studio's pick. Opens on the default of this kind of product;
   * it follows ownImage and not the product itself, which changes with every option chosen
   */
  paperChoice = linkedSignal<PaperChoice>(() => defaultPaperChoice(this.ownImage()));
  /** The choice in a few words, under the price and in the sticky bar */
  paperLabel = computed(() => {
    const { tier, paper } = this.paperChoice();
    return paper ? paperName(paper) : this.i18n.t(`papers.tier.${tier.id}.studio`);
  });

  /** A style's texts on a catalog print start with its artist, title and year; a customer's own photo starts empty */
  textSuggestion = computed(
    () => {
      if (this.ownImage()) return null;
      const artist = this.product().attributeDetails?.find((a) => a.group === 'Artist')?.name ?? '';
      return { artist: /^unknown/i.test(artist) ? '' : artist, title: this.name(), year: (this.product().metadata?.Date ?? '').trim() };
    },
    // The same words are the same suggestion: choosing a paper or frame (a new product object) keeps what the customer typed
    { equal: (a, b) => a === b || (!!a && !!b && a.artist === b.artist && a.title === b.title && a.year === b.year) },
  );

  /** The artwork Preview & Design and the room view show and save: the uploaded image, or the product's 2400 px copy */
  designImageUrl = computed(() => {
    // Your design has no image of its own: until a photo is uploaded (or after it is taken away) there is none
    const image = this.product().images?.[0];
    return this.customImageUrl() || image?.xLarge || image?.large || '';
  });

  /** What print quality and the preview are judged on: the uploaded image, or the product's own image */
  imageMetadata = computed(() => this.customImageMetadata() ?? this.product().metadata);

  /** Image enhancement option; only the custom design product has it */
  private enhancementOption = computed(() =>
    this.product().optionGroups?.find((group) => group.name.toLowerCase() === 'image enhancement')?.options[0],
  );

  /** Always offered where the product has it (the custom design product) */
  showEnhancement = computed(() => !!this.enhancementOption());

  /** From this print quality an upload is sharp without enhancement ("very good" on the ppi badge) */
  private readonly SHARP_PPI = 200;

  /** Your design with an upload: every size where the upload is soft as it is gets the enhancement mark. No marks while the enhancement is on: it is already chosen */
  sizeSharpness = computed<Map<SizeOption['id'], SizeSharpness> | null>(() => {
    const metadata = this.customImageMetadata();
    if (!this.showEnhancement() || !metadata || this.isEnhancementIncluded()) return null;
    const pixels = EffectiveImagePixelsResolver.resolve(metadata);
    const marks = new Map<SizeOption['id'], SizeSharpness>();
    for (const size of this.availableSizes()) {
      const ppi = EffectiveImagePixelsResolver.printPpi(pixels, size);
      if (ppi !== null && ppi < this.SHARP_PPI) marks.set(size.id, 'enhance');
    }
    return marks;
  });

  /** Shown for every upload, soft or sharp: the ppi check rates some low-quality uploads fine, so the customer always gets the choice */
  showEnhancementRow = computed(() => this.showEnhancement() && !!this.customImageMetadata());

  /** Never chosen for the customer: they opt in */
  enhancementWanted = signal(false);
  isEnhancementIncluded = computed(() => this.showEnhancement() && this.enhancementWanted());

  toggleEnhancement() {
    this.enhancementWanted.update((wanted) => !wanted);
  }

  /** The sizes this work comes in without a frame */
  private readonly unframedSizes = computed<SizeOption[]>(() => DimensionParser.filterSizes(this.product().metadata?.Dimensions ?? '', SizeOptions) ?? SizeOptions);
  // Frames come in a few sizes only
  availableSizes = computed<SizeOption[]>(() => (this.isFrameSelected() ? sizesInFrame(this.unframedSizes()) : this.unframedSizes()));

  /** The chosen frame comes with its own passe-partout only */
  matLocked = computed(() => this.isFrameSelected() && isMatIncludedWithFrame(this.selectedFrameName()));

  private readonly lockMatEffect = effect(
    () => {
      if (this.matLocked() && !this.isMatIncluded()) this.isMatIncluded.set(true);
    },
    { allowSignalWrites: true },
  );

  private syncSelectedSize = effect(
    () => {
      const sizes = this.availableSizes();
      const current = this.selectedSize();
      if (!current || (current.id !== 'custom' && !sizes.find((s) => s.id === current.id))) {
        this.selectedSize.set(sizes[0]);
      }
    },
    { allowSignalWrites: true },
  );

  private readonly autoOpenPreviewEffect = effect(
    () => {
      // Custom Design renders two sidebars (phone / desktop); only the visible one reacts.
      // Goes through onPreviewClick so phones get the desktop-only popup and the event.
      if (this.openPreviewTrigger() > 0 && this.host.nativeElement.getClientRects().length > 0) {
        untracked(() => this.onPreviewClick());
      }
    },
    { allowSignalWrites: true },
  );

  private readonly priceBlock = viewChild<ElementRef<HTMLElement>>('priceBlock');
  showStickyBar = signal(false);
  /** The anchor (the customer's design) has reached the top of the screen */
  private anchorReached = signal(false);
  stickyBarShown = computed(() => (this.showStickyBar() || (this.anchorReached() && !this.awaitingUpload())) && !this.showPreview());
  /** The uploaded image on the custom design page, else the product's own */
  stickyThumb = computed(() => this.customImageUrl() || this.product().images?.[0]?.thumb || null);
  /** How far down the page we are, for the sticky bar's progress line */
  scrollProgress = signal(0);

  /** Custom design without an image yet: the sticky bar asks for the upload first */
  awaitingUpload = computed(() => !this.customImageUrl() && !!this.product().optionGroups?.some((g) => g.name === 'CustomProductDetails'));

  scrollToUpload() {
    const upload = document.querySelector('app-custom-design-upload');
    const top = upload ? upload.getBoundingClientRect().top + window.scrollY - 96 : 0;
    window.scrollTo({ top, behavior: 'smooth' });
  }

  /** The sticky bar's way back to the options, just under the site header */
  scrollToOptions() {
    const top = this.host.nativeElement.getBoundingClientRect().top + window.scrollY - 96;
    window.scrollTo({ top, behavior: 'smooth' });
  }
  constructor(
    private apiService: ApiService,
    private cartService: CartService,
    private analytics: AnalyticsService,
    private toastService: ToastService,
  ) {
    super();
    const destroyRef = inject(DestroyRef);
    afterNextRender(() => {
      const price = this.priceBlock()?.nativeElement;
      if (!this.stickyBar() || !price) return;
      // Shown as soon as the price has gone up under the site header (80 px); a hidden copy of the sidebar measures zero and never shows it
      const observer = new IntersectionObserver(
        ([entry]) => this.showStickyBar.set(!entry.isIntersecting && entry.boundingClientRect.bottom < 80 && entry.boundingClientRect.height > 0),
        { rootMargin: '-80px 0px 0px 0px' },
      );
      observer.observe(price);
      const onScroll = () => {
        const anchor = this.stickyAnchor();
        // Below the site header (80 px) plus a little, so the design placed just under the bar counts as reached
        if (anchor) this.anchorReached.set(anchor.getBoundingClientRect().top < 120);
        const root = document.documentElement;
        this.scrollProgress.set(Math.min(1, root.scrollTop / Math.max(1, root.scrollHeight - root.clientHeight)));
      };
      window.addEventListener('scroll', onScroll, { passive: true });
      destroyRef.onDestroy(() => {
        observer.disconnect();
        window.removeEventListener('scroll', onScroll);
      });
    });
  }

  // Help me decide: the AI assistant that helps choose a size, paper and frame
  private readonly assistant = inject(AssistantService);
  /**
   * The assistant can be talked to now. Asked in the browser only, once the page is up and has a quiet moment: the
   * server's page is kept for a day and shown to everyone, so it never carries the buttons
   */
  readonly assistantAvailable = computed(() => this.assistant.available('help-me-decide'));
  private readonly askAssistant = afterNextRender(() => {
    const ask = () => void this.assistant.isAvailable('help-me-decide');
    if (typeof requestIdleCallback === 'function') requestIdleCallback(ask, { timeout: 4000 });
    else setTimeout(ask, 1500);
  });
  /** The panel is fetched when first asked for and stays on the page: the conversation is still there when it opens again */
  readonly assistantWanted = signal(false);
  readonly assistantOpen = signal(false);
  /** Where it was opened from, for the statistics */
  readonly assistantSource = signal<'page' | 'editor'>('page');
  /**
   * What the panel sees of the page: the sidebar on screen at that moment. The panel stays with the copy it was
   * opened from, and that copy may be hidden by now (a tablet turned from upright to wide)
   */
  readonly decideHost: DecideHost = {
    decideSnapshot: () => this.sidebarOnScreen().decideSnapshot(),
    applyDecision: (plan) => this.sidebarOnScreen().applyDecision(plan),
  };
  private readonly injector = inject(Injector);

  openAssistant(source: 'page' | 'editor') {
    this.assistantSource.set(source);
    this.assistantWanted.set(true);
    this.assistantOpen.set(true);
  }

  /** The print as it is chosen now, and what there is to choose from */
  private decideSnapshot(): DecideSnapshot {
    const session = this.session();
    return {
      language: this.i18n.language,
      editing: this.showPreview(),
      ownImage: this.ownImage(),
      product: this.product(),
      title: this.name(),
      imageUrl: this.designImageUrl(),
      metadata: this.imageMetadata(),
      sizes: this.unframedSizes(),
      moreSizes: this.moreSizes,
      size: this.selectedSize(),
      frame: this.isFrameSelected() ? this.selectedFrameName() : null,
      paper: this.paperChoice(),
      mat: this.isMatIncluded(),
      whiteBorder: this.whiteBorder(),
      placing: session ? { fit: session.fitMode(), landscape: session.isLandscape(), scale: session.clampedScale(), panX: session.panX(), panY: session.panY() } : null,
      openFit: this.customImageUrl() ? 'contain' : 'cover',
      styled: !!session?.style(),
      enhancementOffered: this.showEnhancementRow(),
      enhancementChosen: this.isEnhancementIncluded(),
      price: this.canPrice() ? this.calculatedPrice() : 0,
      designSaved: !!this.savedDesignUrl(),
    };
  }

  /**
   * The customer applied the assistant's proposal: the changes are made the way their own clicks make them, so the
   * price, the sizes a frame comes in and the question about a saved design all follow as they always do. Resolves
   * once they are on the page; false when nothing could be done
   */
  private async applyDecision(plan: DecidePlan): Promise<boolean> {
    // A page renders two sidebars (phone / desktop); only the one on screen acts
    if (!this.onScreen()) return false;
    // The frame first: it decides which sizes there are. One that went out of stock since is never chosen
    if (plan.frame && !isFrameOutOfStock(plan.frame.value)) this.selectFrame(plan.frame.groupIndex, plan.frame.optionId);
    if (plan.size) this.selectedSize.set(plan.size);
    if (plan.paper) {
      this.paperChoice.set(plan.paper);
      // The price goes by the paper option, not the name
      const paperGroupIndex = this.product().optionGroups.findIndex((g) => g.name.toLowerCase().startsWith('paper'));
      const option = this.product().optionGroups[paperGroupIndex]?.options.find((o) => o.value === plan.paper!.tier.grade);
      if (option) this.selectOption(paperGroupIndex, option.id);
    }
    if (plan.mat !== undefined) this.isMatIncluded.set(plan.mat);

    const placed = plan.whiteBorder !== undefined || plan.fit !== undefined || plan.landscape !== undefined || plan.scale !== undefined || plan.pan !== undefined;
    if (placed) {
      if (!this.session()) return false;
      // How the artwork sits on the print is set in Preview & Design: it opens, so the change shows there and is saved there
      if (!this.showPreview()) this.onPreviewClick();
    }
    // The page renders the choices. With that the design has started over for a new size, frame or mat, and an editor
    // that just opened has taken the design it opened on: what is placed now stays, and closing asks to save it
    await nextRender(this.injector);
    if (!placed) return true;

    const session = this.session();
    const size = this.selectedSize();
    if (!session || !size) return false;
    session.arrange({
      whiteBorder: plan.whiteBorder !== undefined ? whiteBorderFromPreset(plan.whiteBorder, size.val1, size.val2) : undefined,
      fit: plan.fit,
      landscape: plan.landscape,
      scale: plan.scale,
      pan: plan.pan,
    });
    // And what follows the placing (a white border fitted to the size, a style keeping its window covered)
    await nextRender(this.injector);
    return true;
  }

  showPreview = signal(false);
  /** The design itself: there from the moment there is an artwork and a size; the editor is only fetched when opened */
  private readonly session = viewChild(DesignSessionDirective);
  onPreviewClosed() {
    this.showPreview.set(false);
    this.previewClosed.emit();
  }

  onDesignSaved(url: string) {
    const frameGroupIndex = this.product().optionGroups.findIndex((g) => g.name.toLowerCase() === 'frame');
    const design: SavedDesign = {
      url,
      key: this.designKey(),
      image: this.designImageUrl(),
      size: this.selectedSize(),
      frameGroupIndex,
      frameOptionId: frameGroupIndex >= 0 ? (this.product().optionGroups[frameGroupIndex].selectedOptionId ?? null) : null,
      mat: this.isMatIncluded(),
      whiteBorder: this.whiteBorder(),
      edit: this.session()?.savedEdit() ?? undefined,
      customised: this.session()?.savedIsCustomised() ?? false,
    };
    this.savedDesign.set(design);
    if (this.ownImage()) customDesignMemory.rememberDesign(design);
    this.designSaved.emit(url);
    this.toastService.success('design.savedToast', 3500);
    this.analytics.trackCustomDesignSaved(this.product().id, {
      custom_image: !!this.customImageUrl(),
      size: this.selectedSize()?.name,
      mat: this.isMatIncluded(),
    });
  }

  /**
   * The pointer on Preview & Design (or the keyboard's focus): the editor is made, and its artwork and frame fetched,
   * now, so it opens at once. Until then the page carries none of them
   */
  private readonly previewWarmed = signal(false);
  warmPreview() {
    this.previewWarmed.set(true);
    this.session()?.warm();
  }
  /** The editor is made when it is first wanted, and stays from then on */
  editorWanted = computed(() => this.showPreview() || this.previewWarmed());

  /** Opens Preview & Design; `tab` opens it on that tab (Try a style) */
  onPreviewClick(tab: 'style' | 'text' | null = null) {
    this.session()?.startTab.set(tab);
    this.showPreview.set(true);
    this.analytics.trackDesignPreview('design_preview_opened', this.product().id, { custom_image: !!this.customImageUrl(), mobile: window.innerWidth < 768 });
  }

  onViewInRoom() {
    this.analytics.trackDesignPreview('room_view_opened', this.product().id, { custom_image: !!this.customImageUrl() });
  }
  /** The page's one saved design, shared with its other sidebar and its gallery; a sidebar on its own keeps its own */
  private readonly shelf = inject(DesignShelf, { optional: true }) ?? new DesignShelf();
  private savedDesign = this.shelf.saved;
  /** This copy of the sidebar is the one on screen (a page renders one for phones and one for desktop) */
  private onScreen(): boolean {
    return this.host.nativeElement.getClientRects().length > 0;
  }
  isOnScreen(): boolean {
    return this.onScreen();
  }
  private readonly amongSidebars = (() => {
    this.shelf.sidebars.add(this);
    inject(DestroyRef).onDestroy(() => this.shelf.sidebars.delete(this));
  })();
  /** This sidebar, or the page's other one when that is the one on screen now */
  private sidebarOnScreen(): ProductPurchaseSidebarComponent {
    if (this.onScreen()) return this;
    const other = [...this.shelf.sidebars].find((sidebar) => sidebar !== this && sidebar.isOnScreen());
    return other instanceof ProductPurchaseSidebarComponent ? other : this;
  }
  /** The saved design is in a style (not Origineel) */
  savedStyled = computed(() => !!(this.savedDesignUrl() && this.savedDesign()?.edit?.style?.id));
  /** That style's name, once the styles are there */
  savedStyleName = computed(() => (this.savedStyled() ? this.session()?.styleName(this.savedDesign()?.edit?.style?.id) || null : null));
  /** The gallery's badge asks for the editor, or for the design to go */
  private readonly editAskedEffect = effect(() => {
    if (this.shelf.editAsked() > 0 && this.onScreen()) untracked(() => this.onPreviewClick());
  }, { allowSignalWrites: true });
  private readonly removeAskedEffect = effect(() => {
    if (this.shelf.removeAsked() > 0 && this.onScreen()) untracked(() => this.savedDesign() && this.dropSavedDesign());
  }, { allowSignalWrites: true });
  /** The design went (here or in the page's other sidebar): this copy's editor forgets it too */
  private readonly designGoneEffect = effect(() => {
    if (this.savedDesign()) return;
    untracked(() => {
      this.restoredEdit.set(null);
      this.session()?.forgetSaved();
    });
  }, { allowSignalWrites: true });
  /** A size, frame or mat change after saving waits on the customer: keep the design or drop it */
  showSavedDesignChanged = signal(false);
  /** Everything the snapshot depends on: the artwork and the print it sits on */
  private designKey = computed(() => designKeyOf(this.designImageUrl(), this.selectedSize()?.name, this.selectedFrameName(), this.isMatIncluded(), this.whiteBorder()));
  /**
   * The saved design, while it still shows the artwork and print chosen now. Changing the size (or frame, mat,
   * border, artwork) after saving drops it: a 50x70 snapshot must never go to the cart as the 40x60 the customer pays for
   */
  savedDesignUrl = computed(() => {
    const design = this.savedDesign();
    return design && design.key === this.designKey() ? design.url : null;
  });
  /**
   * Made to order, so outside the right of withdrawal: the customer's own image, or a catalog print with a saved design
   * of their own. A design saved just as the print first opens is still the print as we sell it
   */
  madeToOrder = computed(() => this.ownImage() || (!!this.savedDesignUrl() && !!this.savedDesign()?.customised));
  /**
   * When the saved design stops matching. A new artwork drops it right away. While Preview & Design is open nothing
   * happens: a change there is either saved (a new design) or taken back on closing, and the design that was saved
   * still stands. A size, frame or mat change on the page asks first.
   */
  private readonly staleDesignEffect = effect(() => {
    // Read the URL first, on every run: if it were read only once a design exists, the first run (no design yet)
    // would track nothing and the effect would never run again
    const url = this.savedDesignUrl();
    const editing = this.showPreview();
    const design = untracked(() => this.savedDesign());
    if (!design || url) return;
    untracked(() => {
      if (design.image !== this.designImageUrl()) {
        this.dropSavedDesign();
      } else if (!this.onScreen()) {
        // Saved in the page's other sidebar: this copy takes the print it was made for, so both say the same
        this.keepSavedDesign();
        if (design.edit) this.restoredEdit.set({ image: design.image, edit: design.edit });
      } else if (!editing) {
        this.showSavedDesignChanged.set(true);
      }
    });
  }, { allowSignalWrites: true });

  /** Puts the options back the way they were when the design was saved */
  keepSavedDesign() {
    const design = this.savedDesign();
    this.showSavedDesignChanged.set(false);
    if (!design) return;
    // The frame first: it decides which sizes there are
    if (design.frameGroupIndex >= 0 && design.frameOptionId != null) {
      const group = this.product().optionGroups[design.frameGroupIndex];
      if (group?.selectedOptionId !== design.frameOptionId) this.selectFrame(design.frameGroupIndex, design.frameOptionId);
    }
    this.selectedSize.set(design.size);
    this.isMatIncluded.set(design.mat);
    this.whiteBorder.set(design.whiteBorder);
  }

  /** The customer keeps the new options; the saved design goes */
  changeSavedDesign() {
    this.showSavedDesignChanged.set(false);
    this.dropSavedDesign();
  }

  private dropSavedDesign() {
    this.savedDesign.set(null);
    this.restoredEdit.set(null);
    if (this.ownImage()) customDesignMemory.rememberDesign(null);
    // The editor forgets it too, so Save is offered again for the same design
    this.session()?.forgetSaved();
    this.designSaved.emit(null);
  }

  private designRestored = false;
  /** Your design, with the upload from before back on the page: the design saved for it comes back too, with its options */
  private readonly restoreDesignEffect = effect(() => {
    const ready = this.ownImage() && !!this.product().optionGroups?.length && !!this.customImageUrl();
    if (!ready || this.designRestored) return;
    this.designRestored = true;
    // After the options have taken their defaults (the frame picks its first one as it renders)
    setTimeout(() => this.restoreSavedDesign());
  });

  private restoreSavedDesign() {
    const memory = customDesignMemory.read();
    if (!memory || memory.upload !== this.designImageUrl()) return;
    // Custom Design renders two sidebars (phone / desktop); the visible one holds the design
    if (this.host.nativeElement.getClientRects().length === 0) return;

    // Opened from a cart line: its paper, enhancement and quantity come back, and add to cart updates that line
    const line = memory.line;
    if (line) {
      const paper = paperChoiceFromSaved({ slug: line.paperSlug, tier: line.paperTier, name: line.paper });
      if (paper) {
        this.paperChoice.set(paper);
        // The price goes by the paper option, not the name: it follows the tier the line had, or a Fine Art line is priced as a poster
        const paperGroupIndex = this.product().optionGroups.findIndex((g) => g.name.toLowerCase().startsWith('paper'));
        const option = this.product().optionGroups[paperGroupIndex]?.options.find((o) => o.value === paper.tier.grade);
        if (option) this.selectOption(paperGroupIndex, option.id);
      }
      this.enhancementWanted.set(line.enhancement);
      this.quantity.set(line.quantity);
      this.cartLineId.set(line.id);
    }

    let design = memory.design;
    if (!design || design.image !== this.designImageUrl() || this.savedDesign()) return;
    // From a cart line the frame is known by its option: find the group holding it
    if (design.frameGroupIndex < 0 && design.frameOptionId != null) {
      design = { ...design, frameGroupIndex: this.product().optionGroups.findIndex((g) => g.options.some((o) => o.id === design!.frameOptionId)) };
    }
    // A frame out of stock since cannot be chosen again: the upload comes back, the design does not
    const frame = this.product().optionGroups[design.frameGroupIndex]?.options.find((o) => o.id === design!.frameOptionId)?.value;
    if (isFrameOutOfStock(frame ?? null)) return;
    this.savedDesign.set(design);
    this.keepSavedDesign();
    // The editor opens on the design as it was saved, not on its opening view
    if (design.edit) this.restoredEdit.set({ image: design.image, edit: design.edit });
    this.designSaved.emit(design.url);
  }

  /** The saved design's edit, for the editor to open on */
  restoredEdit = signal<{ image: string; edit: DesignEdit } | null>(null);

  /** The cart line the page was opened from, while it is still in the cart: add to cart updates it */
  private cartLineId = signal<string | null>(null);
  editingCartLine = computed(() => {
    const id = this.cartLineId();
    return id && this.cartService.cart().some((item) => item.id === id) ? id : null;
  });

  /** The render the page shows now, with the design it was made for */
  private autoRender: { key: string; url: string } | null = null;
  private autoRenderTimer: ReturnType<typeof setTimeout> | null = null;
  /** Counts the renders asked for, so a slow earlier one never replaces a newer one */
  private autoRenderRun = 0;
  private autoRendering = false;
  /** The design whose render failed, so the bare photo shows without waiting on it */
  private autoRenderFailedKey: string | null = null;
  /** Long enough to take a run of quick option changes as one */
  private readonly AUTO_RENDER_DELAY_MS = 250;

  /**
   * An upload without a saved design: the page shows the print as the editor would make it now (frame, mat, the
   * opening crop), not the bare photo. Rendered again when the size, frame, mat, border or photo changes. The editor
   * is left alone while it is open: what it shows then is saved or taken back on closing.
   */
  private readonly autoRenderEffect = effect(
    () => {
      const session = this.session();
      const wanted = !!this.customImageUrl() && !this.savedDesignUrl();
      const editing = this.showPreview();
      // The photo's pixel size turns the print, so it counts as well
      const metadata = this.imageMetadata();
      // Only with an upload: before the product has loaded (and on product pages) there is no design to describe
      const key = wanted ? JSON.stringify([this.designKey(), metadata?.OriginalImageWidth, metadata?.OriginalImageHeight]) : '';
      untracked(() => {
        // Whatever was under way is for an older design
        if (this.autoRenderTimer) clearTimeout(this.autoRenderTimer);
        this.autoRenderTimer = null;
        const run = ++this.autoRenderRun;
        if (!wanted) {
          this.setAutoRender(null);
          this.setAutoRendering(false);
          return;
        }
        // Custom Design renders two sidebars (phone / desktop); only the visible one draws for the page
        if (this.host.nativeElement.getClientRects().length === 0) return;
        const done = this.autoRender?.key === key;
        // While the bare photo is on the page, it shows as loading: the framed print is on its way
        this.setAutoRendering(!!session && !done && this.autoRenderFailedKey !== key);
        if (!session || editing || done) return;
        this.autoRenderTimer = setTimeout(() => {
          this.autoRenderTimer = null;
          session.renderCurrentDesign().then(
            (url) => {
              if (run !== this.autoRenderRun) return URL.revokeObjectURL(url);
              this.setAutoRender({ key, url });
              this.setAutoRendering(false);
            },
            () => {
              // The page goes back to the photo itself, without the loading line
              if (run !== this.autoRenderRun) return;
              this.autoRenderFailedKey = key;
              this.setAutoRender(null);
              this.setAutoRendering(false);
            },
          );
        }, this.AUTO_RENDER_DELAY_MS);
      });
    },
    { allowSignalWrites: true },
  );

  private setAutoRender(render: { key: string; url: string } | null) {
    const old = this.autoRender;
    if (old === render) return;
    this.autoRender = render;
    this.designRendered.emit(render?.url ?? null);
    // After the page has the new one: an image already on screen stays until the next has loaded
    if (old) URL.revokeObjectURL(old.url);
  }

  private setAutoRendering(rendering: boolean) {
    if (rendering === this.autoRendering) return;
    this.autoRendering = rendering;
    this.designRendering.emit(rendering);
  }

  private readonly releaseAutoRender = inject(DestroyRef).onDestroy(() => {
    if (this.autoRenderTimer) clearTimeout(this.autoRenderTimer);
    this.autoRenderRun++;
    if (this.autoRender) URL.revokeObjectURL(this.autoRender.url);
  });

  /** White border chosen in Preview & Design */
  whiteBorder = signal<WhiteBorder>(NO_WHITE_BORDER);

  /**
   * Your design: a new photo takes the place of the one before (which goes from the page as soon as the new one is chosen).
   * The choices made for the old photo (mat, white border, enhancement) go with it; size, paper and frame stay.
   * The editor starts over on its own with the new photo.
   */
  private lastUpload: string | null = null;
  private readonly newPhotoEffect = effect(
    () => {
      const upload = this.customImageUrl();
      untracked(() => {
        if (this.lastUpload && upload !== this.lastUpload) this.cartLineId.set(null);
        if (this.lastUpload && !upload) {
          this.isMatIncluded.set(false);
          this.whiteBorder.set(NO_WHITE_BORDER);
          this.enhancementWanted.set(false);
        }
        this.lastUpload = upload;
      });
    },
    { allowSignalWrites: true },
  );
  selectedFrameName = signal<string | null>(null);
  readonly moreSizes = MoreSizeOptions;

  calculatedPrice = signal<number>(0);
  /** What the chosen size, frame and mat cost on each paper tier, for the tier cards */
  tierPrices = signal<Partial<Record<PaperTier['id'], number>>>({});
  /** Counts the price requests, so an answer that came back late is dropped */
  private priceRequest = 0;
  quantity = signal<number>(1);
  isFrameSelected = signal(false);
  /** A passe-partout goes on the line only in a frame: one left on from a frame does not stay on a rolled-up print */
  private matChosen = computed(() => this.isFrameSelected() && this.isMatIncluded());

  /** A size and a frame are chosen: enough to price, also on the custom design page before an upload */
  canPrice = computed(() => {
    if (this.selectedSize() == null || this.product().optionGroups == null || this.product().optionGroups.length === 0) {
      return false;
    }

    const frameGroup = this.product().optionGroups.find((group) => group.name.toLowerCase().includes('frame'));
    return frameGroup?.selectedOptionId !== undefined;
  });

  /** Everything the cart needs: on the custom design page that includes the uploaded image, always */
  hasAllOptionsSelected = computed(() => {
    if (!this.canPrice()) return false;

    const isCustomProduct = this.product().hasCustomOptions;
    const hasCustomProductDetails = this.product().optionGroups.some((g) => g.name === 'CustomProductDetails');
    const needsImageUrl = isCustomProduct && hasCustomProductDetails;
    return !needsImageUrl || !!this.customImageUrl();
  });

  /** Prices the chosen options; an effect, since a computed may not write the price back (NG0600) */
  private readonly priceEffect = effect(() => {
    if (this.canPrice()) this.calculatePrice();
  }, { allowSignalWrites: true });

  selectFrame(groupIndex: number, optionId: number) {
    this.selectOption(groupIndex, optionId);

    const selectedFrame = this.product().optionGroups[groupIndex].options.find((option) => option.id === optionId)?.value || '';

    if (selectedFrame.toLowerCase() == 'rolled-up') {
      this.isFrameSelected.set(false);
      this.selectedFrameName.set(null);
    } else {
      this.isFrameSelected.set(true);
      this.selectedFrameName.set(selectedFrame);
    }

    this.onSelectedFrameChanged.emit(selectedFrame);
  }

  // Always sets, never clears: a cleared paper or frame would be priced without it
  selectOption(groupIndex: number, optionId: number) {
    this.product.update((currentProduct) => {
      const updatedGroups = currentProduct.optionGroups.map((group, index) => {
        if (index !== groupIndex) {
          return group;
        }
        return {
          ...group,
          selectedOptionId: optionId,
        };
      });
      return { ...currentProduct, optionGroups: updatedGroups };
    });
  }

  calculatePrice() {
    const selectedOptions = this.getSelectedOptions();
    const request = ++this.priceRequest;
    const tier = this.paperChoice().tier;
    this.tierPrices.set({});

    this.apiService.calculatePrice(this.product().id.toString(), selectedOptions).subscribe({
      next: (response) => {
        if (request !== this.priceRequest) return;
        this.calculatedPrice.set(response.price);
        this.variantId = response.variantId;
        this.priceChange.emit(response.price);
        this.tierPrices.update((prices) => ({ ...prices, [tier.id]: response.price }));
      },
      error: (error) => {
        console.error('Error fetching calculated price:', error);
      },
    });
    this.priceOtherTiers(selectedOptions, tier, request);
  }

  /** The same choice on the other tiers: the paper option swapped for that tier's, our studio picking the paper */
  private priceOtherTiers(selectedOptions: SelectedOptionDto[], chosen: PaperTier, request: number) {
    const paperGroup = this.product().optionGroups.find((group) => group.name.toLowerCase().startsWith('paper'));
    if (!paperGroup) return;
    for (const tier of PAPER_TIERS) {
      const option = paperGroup.options.find((o) => o.value === tier.grade);
      if (tier === chosen || !option) continue;
      const options = selectedOptions.map((o) =>
        o.optionId === paperGroup.selectedOptionId ? { ...o, optionId: option.id, optionName: tier.studioChoiceName, spec3: tier.studioChoiceName, spec4: '' } : o,
      );
      this.apiService.calculatePrice(this.product().id.toString(), options).subscribe({
        next: (response) => {
          if (request === this.priceRequest) this.tierPrices.update((prices) => ({ ...prices, [tier.id]: response.price }));
        },
        error: (error) => console.error('Error fetching a tier price:', error),
      });
    }
  }

  addToCart() {
    if (!this.hasAllOptionsSelected()) {
      // Check if it's specifically missing the custom image
      const hasCustomProductDetails = this.product().optionGroups.some((g) => g.name === 'CustomProductDetails');
      if (hasCustomProductDetails && !this.customImageUrl()) {
        this.toastService.error('product.uploadPending');
      }
      this.analytics.trackAddToCartBlocked(this.product().id, 'missing_options');
      return;
    }

    // A frame that is out of stock for now is never sent to the cart
    if (isFrameOutOfStock(this.selectedFrameName())) {
      this.toastService.error('frames.outOfStock');
      return;
    }

    // A text longer than its style takes is never cut and never sold: the editor opens on the texts
    const session = this.session();
    const styled = this.designEdit()?.style;
    if (styled && session?.overLimit(styled).length) {
      this.toastService.error('design.textTooLong');
      this.onPreviewClick('text');
      return;
    }

    // An upload added without a saved design: the design is rendered as Preview & Design shows it,
    // so print prep sees the crop the customer saw, as for a saved one
    if (this.customImageUrl() && !this.savedDesignUrl() && session) {
      if (this.addingToCart) return;
      this.addingToCart = true;
      // The same design again reuses its snapshot, so the cart adds to that line instead of a new one
      const key = this.designKey();
      const cached = this.renderedDesign?.key === key ? this.renderedDesign.url : null;
      (cached ? Promise.resolve(cached) : session.uploadCurrentDesign().then((url) => ((this.renderedDesign = { key, url }), url)))
        .catch((error) => {
          // Never blocks the sale: the line goes in without the snapshot
          console.error('Could not save the design snapshot:', error);
          return null;
        })
        .then((designUrl) => this.putInCart(designUrl))
        .finally(() => (this.addingToCart = false));
      return;
    }

    this.putInCart(this.savedDesignUrl());
  }

  private addingToCart = false;
  /** Snapshot rendered at add to cart, with the design it shows */
  private renderedDesign: { key: string; url: string } | null = null;

  private putInCart(designUrl: string | null) {
    // Picture: the design saved in Preview & Design, else the upload, else the product image
    const pictureUrl = designUrl || this.customImageUrl() || this.product().images?.[0]?.thumb || '';
    const replaces = this.editingCartLine() ?? undefined;

    this.cartService
      .addItemToCart(this.product().id, this.variantId, this.product().name, this.calculatedPrice(), this.quantity(), pictureUrl, this.getSelectedOptions(designUrl), this.customization(designUrl), replaces)
      .then((lineId) => {
        if (!replaces) return;
        // The updated line has a new id: changing the design again updates it again
        this.cartLineId.set(lineId);
        customDesignMemory.rememberLineId(lineId);
      });
  }

  /** Your design, or a catalog print with a saved design: everything the line is made with, so it can be opened again and printed from */
  private customization(designUrl: string | null): string | undefined {
    const session = this.session();
    const edit = this.designEdit(designUrl);
    if (!session || !edit) return undefined;
    const saved = !!designUrl && designUrl === this.savedDesignUrl();
    const size = this.selectedSize() ?? SizeOptions[0];
    const metadata = this.customImageMetadata();
    const customization: DesignCustomization = {
      v: 3,
      kind: 'design',
      size: { name: size.name, width: size.val1, height: size.val2 },
      // The frame option as chosen, rolled-up included
      frame: this.getSelectedOptionName(this.product().optionGroups.find((g) => g.name.toLowerCase() === 'frame')?.selectedOptionId),
      mat: this.matChosen(),
      paper: paperChoiceName(this.paperChoice()),
      paperTier: this.paperChoice().tier.id,
      paperSlug: this.paperChoice().paper?.slug ?? null,
      enhancement: this.isEnhancementIncluded(),
      image: metadata ? { width: Number(metadata.OriginalImageWidth), height: Number(metadata.OriginalImageHeight) } : null,
      whiteBorder: this.whiteBorder(),
      edit,
      saved,
    };
    return JSON.stringify(customization);
  }

  /**
   * The design that goes to the cart with the line: the saved one, else as it is now. A catalog print carries one only
   * when a design was saved for it (its position, zoom, fit, turn, white border and style: the studio makes the print
   * from it); null where the line carries none. The page's saved design comes first: it may have been saved in the
   * page's other sidebar, whose editor this one's knows nothing of
   */
  private designEdit(designUrl: string | null = this.savedDesignUrl()): DesignEdit | null {
    const session = this.session();
    if (!session) return null;
    const saved = !!designUrl && designUrl === this.savedDesignUrl();
    if (!saved && !this.ownImage()) return null;
    return (saved ? (this.savedDesign()?.edit ?? session.savedEdit()) : null) ?? session.currentEdit();
  }

  getSelectedOptionName(optionId?: number): string {
    if (!optionId) return '';
    const option = this.product()
      .optionGroups.flatMap((group) => group.options)
      .find((opt) => opt.id === optionId);
    return option ? option.value : '';
  }

  private getSelectedOptions(designUrl: string | null = this.savedDesignUrl()) {
    const size = this.selectedSize() ?? SizeOptions[0];
    // The paper travels as the option's name: a paper by name, or that the studio picks one in the tier
    const paper = paperChoiceName(this.paperChoice());
    const isPaper = (group: OptionGroupDto) => group.name.toLowerCase().startsWith('paper');
    // Always paper first, then frame, whatever order the product's groups come in, so every line reads the same
    const rank = (group: OptionGroupDto) => (isPaper(group) ? 0 : group.name.toLowerCase() === 'frame' ? 1 : 2);

    const selectedOptions = this.product()
      .optionGroups.filter((x) => (x.selectedOptionId ?? 0) > 0)
      .sort((a, b) => rank(a) - rank(b))
      .map((group) => {
        const paperRow = isPaper(group);
        return {
          optionId: group.selectedOptionId!,
          optionName: paperRow ? paper : group.options.find((option) => option.id === group.selectedOptionId)?.value,
          spec1: size.val1.toString(),
          spec2: size.val2.toString(),
          spec3: paperRow ? paper : undefined,
          // The paper itself by its slug (empty: our studio picks it), so a renamed paper is still found
          spec4: paperRow ? (this.paperChoice().paper?.slug ?? '') : undefined,
        } as SelectedOptionDto;
      });

    // The passe-partout only when there is one: no row at all without it
    if (this.matChosen()) {
      selectedOptions.push({
        optionId: this.product().optionGroups.find((group) => group.name.toLowerCase() === 'including mat')?.options[0].id || 0,
        optionName: 'Include Mat',
        spec1: 'true',
      } as SelectedOptionDto);
    }

    selectedOptions.push({
      optionId: this.product().optionGroups.find((group) => group.name.toLowerCase() === 'size')?.options[0].id || 0,
      optionName: size.name,
      spec1: size.val1.toString(),
      spec2: size.val2.toString(),
    } as SelectedOptionDto);

    const enhancement = this.enhancementOption();
    if (enhancement && this.isEnhancementIncluded()) {
      selectedOptions.push({
        optionId: enhancement.id,
        optionName: 'Image Enhancement',
        spec1: 'true',
      } as SelectedOptionDto);
    }

    // Add CustomProductDetails option with uploaded image URL for custom products
    const customImageUrl = this.customImageUrl();
    if (customImageUrl) {
      const customProductDetailsGroup = this.product().optionGroups.find((group) => group.name === 'CustomProductDetails');
      if (customProductDetailsGroup) {
        const customProductUrlOption = customProductDetailsGroup.options.find((opt) => opt.value === 'CustomProductUrl');
        if (customProductUrlOption) {
          selectedOptions.push({
            optionId: customProductUrlOption.id,
            optionName: 'CustomProductUrl',
            spec1: customImageUrl,
            // Pixel size of the upload, for print prep (the custom product's own metadata has none)
            ...(this.customImageMetadata() ? { spec2: this.customImageMetadata()!.OriginalImageWidth, spec3: this.customImageMetadata()!.OriginalImageHeight } : {}),
          } as SelectedOptionDto);
        }
      }
    }

    // Add preview snapshot URL (optional)
    if (designUrl) {
      const snapshotGroup = this.product().optionGroups.find((group) => group.name === 'PreviewSnapshot');
      if (snapshotGroup) {
        const snapshotOption = snapshotGroup.options.find((opt) => opt.value === 'PreviewSnapshotUrl');
        if (snapshotOption) {
          const border = this.whiteBorder();
          selectedOptions.push({
            optionId: snapshotOption.id,
            optionName: 'PreviewSnapshotUrl',
            spec1: designUrl,
            // White border in cm (left and right, top and bottom), for print prep
            ...(border.xCm > 0 || border.yCm > 0 ? { spec2: `${border.xCm}`, spec3: `${border.yCm}` } : {}),
            // The customer's own crop, zoom or white border, not the print as it first opens: see isMadeToOrder
            ...(designUrl === this.savedDesignUrl() && this.savedDesign()?.customised ? { spec4: CUSTOMISED_DESIGN } : {}),
          } as SelectedOptionDto);
        }
      }
    }

    return selectedOptions;
  }
}
