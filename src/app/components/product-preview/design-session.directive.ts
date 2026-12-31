import { computed, DestroyRef, Directive, effect, inject, input, linkedSignal, model, output, signal, untracked } from '@angular/core';
import { DOCUMENT } from '@angular/common';
import { firstValueFrom } from 'rxjs';
import { SizeOption } from '../../models/size-option';
import { ProductMetadata } from '../../models/product';
import { FrameOptionsByValue, frameMaskFor } from '../../shared/constants';
import { ScrollLockService } from '../../services/scroll-lock/scroll-lock.service';
import { CommonApiService } from '../../services/api/common-api.service';
import { DesignLayout, FitMode, PrintSpec, StyleWindow, clampScale, designGeometry } from '../../shared/design-geometry';
import { NO_WHITE_BORDER, WhiteBorder, fitWhiteBorder, sameWhiteBorder } from '../../shared/white-border';
import { DesignEdit } from '../../shared/design-customization';
import { ColourId, DesignStyle, PrintWords, readDesignStyle, sameStyle } from '../../shared/design-style-model';

/**
 * A design in Preview & Design: how the artwork sits on the print (fit, zoom, pan, turn), its style, the view it is
 * looked at in, and what was saved of it. It lives on the page from the moment there is an artwork and a size, whether
 * the editor is open or not: the page asks it for the design to put in the cart, and for a render of it.
 *
 * The editor itself (ProductPreviewComponent) is only its view, fetched when it is first opened; it finds the session
 * by injection, as the element the session sits on wraps it. Nothing here draws: the styles (design-styles.ts) and the
 * canvas (design-composer.ts) are fetched when a design is in a style or is rendered.
 */
@Directive({
  selector: '[appDesignSession]',
  exportAs: 'designSession',
})
export class DesignSessionDirective {
  // Inputs
  isOpen = input.required<boolean>();
  imageUrl = input.required<string>();
  sizes = input.required<SizeOption[]>();
  selectedSize = model.required<SizeOption>();
  frameName = input<string | null>(null);
  isMatIncluded = model<boolean>(false);
  whiteBorder = model<WhiteBorder>(NO_WHITE_BORDER);
  metadata = input<ProductMetadata | null>(null);
  /** How the artwork first sits on the print: a customer's own photo opens whole (contain), never cut to the print's shape */
  openFit = input<FitMode>('cover');
  /**
   * A design saved before (on another visit, or the cart line it was opened from), for this artwork: the session holds it
   * as the saved design and the editor opens on it, on the print the page puts back for it
   */
  restoreEdit = input<{ image: string; edit: DesignEdit } | null>(null);
  /** What a style's texts start with: a catalog print's artist, title and year; none for a customer's own photo */
  textSuggestion = input<PrintWords | null>(null);
  /** The page's assistant (Help me decide) can be asked: the tools under the print show its button */
  assistantOffered = input(false);
  /** The tab the editor shows as it opens next, when the page asks for one (Try a style); the editor takes it and clears it */
  readonly startTab = signal<'style' | 'text' | null>(null);

  // Outputs
  onClose = output<void>();
  onDesignSaved = output<string>();
  onViewInRoom = output<void>();
  /** Help me decide was asked for from the editor's tools; the page opens its panel */
  assistantAsked = output<void>();

  private readonly commonApi = inject(CommonApiService);
  private readonly document = inject(DOCUMENT);

  // State
  /** Pan, as a fraction of the artwork area's width / height: the same on every screen size, open or closed */
  panX = signal(0);
  panY = signal(0);
  scale = signal(1);
  fitMode = signal<FitMode>('cover');
  isLandscape = signal(false);
  /** How the print is shown: the bare sheet, in its frame, or hanging in a room */
  view = signal<DesignView>('framed');
  /** The frame is on the print only in the framed and room views: a saved design shows what the view shows */
  showsFrame = computed(() => this.view() !== 'paper');
  isSaving = signal(false);
  /** Asks to save before closing when the design changed since it was opened or last saved */
  showDiscardConfirm = signal(false);

  // Computed: effective size (accounts for landscape toggle)
  effectiveSize = computed(() => {
    const size = this.selectedSize();
    if (this.isLandscape()) {
      return { ...size, val1: size.val2, val2: size.val1 };
    }
    return size;
  });

  hasFrame = computed(() => !!this.frameName());

  /** The frame picked from the swatches; until then the chosen frame option, else the editor's own default */
  chosenFrame = signal<string | null>(null);
  shownFrame = computed(() => this.chosenFrame() ?? this.frameName() ?? DEFAULT_FRAME);

  /** A frame picked from the ring; from the bare sheet it shows the print in it */
  pickFrame(name: string) {
    this.chosenFrame.set(name);
    if (this.view() === 'paper') this.view.set('framed');
  }

  /** A mat comes with a chosen frame only */
  showsMat = computed(() => this.hasFrame() && this.isMatIncluded());

  /** In the editor the print shows framed (a rolled-up print in the frame we sell); what leaves it is framed only when a frame is bought */
  frameMaskUrl = computed(() => {
    const size = this.effectiveSize();
    return frameMaskFor(this.shownFrame(), size.val1, size.val2, this.showsMat());
  });

  /**
   * Fetches what the editor opens on, the artwork and its frame, ahead of it: the page asks when the pointer comes
   * over Preview & Design, so neither weighs on a visit that never opens the editor
   */
  private warmed = new Set<string>();
  warm() {
    for (const url of [this.imageUrl(), this.frameMaskUrl()]) {
      if (!url || this.warmed.has(url)) continue;
      this.warmed.add(url);
      new Image().src = url;
    }
  }

  clampedScale = computed(() => clampScale(this.scale(), this.fitMode()));

  /** Fit, zoom, pan, white border and style: all of the design that is not the print itself */
  layout = computed<DesignLayout>(() => ({
    fitMode: this.fitMode(),
    scale: this.clampedScale(),
    offsetX: this.panX(),
    offsetY: this.panY(),
    borderXCm: this.whiteBorder().xCm,
    borderYCm: this.whiteBorder().yCm,
    ...withStyle(this.style()),
  }));

  // Style: how the sheet is laid out around the artwork (design-styles.ts); none is the print as it always was
  style = signal<DesignStyle | null>(null);

  /**
   * What the customer typed for this artwork, by slot number (Text 1 is 0): kept while they look at other styles.
   * Every style starts a catalog print with its own texts; what was typed goes over those, slot by slot
   */
  readonly typed = linkedSignal<unknown, Record<number, string>>({
    source: () => [this.imageUrl(), this.textSuggestion()],
    computation: () => ({}),
  });

  /** The white border from before a style took its place: it comes back with Origineel */
  private borderBeforeStyle: WhiteBorder | null = null;
  /** How the artwork sat on the print before a style gave it a window: it comes back with Origineel */
  private placingBeforeStyle: { fitMode: FitMode; scale: number; panX: number; panY: number } | null = null;

  /**
   * A style picked, as it starts (null: Origineel). A style brings its own margins and colours; the words typed so
   * far stay
   */
  pickStyle(style: DesignStyle | null) {
    const before = this.style();
    if ((style?.id ?? null) === (before?.id ?? null)) return;
    if (style && !before) {
      this.borderBeforeStyle = this.whiteBorder();
      this.whiteBorder.set(NO_WHITE_BORDER);
      this.placingBeforeStyle = { fitMode: this.fitMode(), scale: this.scale(), panX: this.panX(), panY: this.panY() };
      // In a style the artwork starts filling the style's window
      this.place({ fitMode: 'cover', scale: 1, panX: 0, panY: 0 });
    } else if (!style) {
      if (this.borderBeforeStyle) this.whiteBorder.set(this.borderBeforeStyle);
      // A style restored from a saved design has no placing from before it: the print opens as it first does
      this.place(this.placingBeforeStyle ?? { fitMode: this.openFit(), scale: this.openScale(), panX: 0, panY: 0 });
      this.forgetBeforeStyle();
    }
    this.style.set(style);
  }

  private place(placing: { fitMode: FitMode; scale: number; panX: number; panY: number }) {
    this.fitMode.set(placing.fitMode);
    this.scale.set(placing.scale);
    this.panX.set(placing.panX);
    this.panY.set(placing.panY);
  }

  private forgetBeforeStyle() {
    this.borderBeforeStyle = null;
    this.placingBeforeStyle = null;
  }

  typeText(slot: number, value: string) {
    this.typed.update((typed) => ({ ...typed, [slot]: value }));
    this.style.update((style) => (style ? { ...style, texts: style.texts.map((text, i) => (i === slot ? value : text)) } : style));
  }

  /**
   * The colour lock: on, a paper brings its paired text colour (one way: a text colour never moves the paper, and a
   * style still opens in its own two). For this editor only, never kept with the design
   */
  readonly colourLock = signal(true);

  setPaper(paper: ColourId) {
    const follows = this.colourLock() ? this.styles()?.pairedWith(paper) : null;
    this.style.update((style) => (style ? { ...style, paper, ...follows } : style));
  }

  setInk(ink: ColourId) {
    this.style.update((style) => (style ? { ...style, ink } : style));
  }

  /**
   * The styles (design-styles.ts), once they are fetched: with the editor (which hands them over as it starts), or
   * here when a design in a style is on the page with the editor still closed. Until then nothing reads a style's
   * geometry: the editor is not there, and a render fetches the styles itself
   */
  private readonly styles = signal<StylesApi | null>(null);
  private readonly windowOf = computed<StyleWindow | null>(() => this.styles()?.styleWindow ?? null);
  useStyles(styles: StylesApi) {
    this.styles.set(styles);
  }
  private readonly stylesEffect = effect(
    () => {
      const [style, styles] = [this.style(), this.styles()];
      if (!style) return;
      if (!styles) {
        import('../../shared/design-styles').then((fetched) => this.styles.set(fetched));
        return;
      }
      // A design kept in a style or colour that no longer exists opens without it
      const known = styles.knownStyle(style);
      if (known !== style) untracked(() => this.style.set(known));
      if (this.typedUnknown) untracked(() => this.recallTyped(styles, known));
    },
    { allowSignalWrites: true },
  );

  /** A design was put back (a saved one, a cart line's): which of its texts the customer typed is not known yet */
  private typedUnknown = false;
  /**
   * The texts of a design that was put back count as typed where they are not what the style starts with, so they
   * stay with the customer through other styles, as they did when they were typed
   */
  private recallTyped(styles: StylesApi, style: DesignStyle | null) {
    this.typedUnknown = false;
    if (!style) return;
    const own = styles.newStyle(style.id, this.textSuggestion()).texts;
    const places = styles.styleSlots(style.id).length;
    const recalled = style.texts.flatMap((text, slot) => (slot < places && text !== own[slot] ? [[slot, text] as const] : []));
    if (recalled.length) this.typed.update((typed) => ({ ...Object.fromEntries(recalled), ...typed }));
  }

  /**
   * The slots (from 0) of a style whose text is longer than the style takes. Nothing is ever cut: such a design is
   * not saved and does not go to the cart until it fits
   */
  overLimit(style: DesignStyle | null | undefined = this.style()): number[] {
    return this.styles()?.overLimit(style) ?? [];
  }
  /** A style's name, once the styles are fetched */
  styleName(id: string | null | undefined): string {
    return (id && this.styles()?.styleName(id)) || '';
  }
  /** Counted up when a save was refused for a text that is too long: the editor shows the texts */
  readonly textRefused = signal(0);

  /** The print as the view shows it: this is what Save, the room and add to cart render */
  print = computed<PrintSpec>(() => {
    const size = this.effectiveSize();
    const frameOverlap = FrameOptionsByValue[this.shownFrame()]?.overlap;
    return { width: size.val1, height: size.val2, framed: this.showsFrame(), mat: this.showsMat(), frameOverlap };
  });

  /** Width / height of the artwork as loaded (the editor's image tells); until then, as its metadata says */
  readonly loadedImage = signal<{ url: string; ratio: number } | null>(null);
  imageRatio = computed(() => {
    const loaded = this.loadedImage();
    if (loaded?.url === this.imageUrl()) return loaded.ratio;
    const meta = this.metadata();
    const ratio = meta ? parseFloat(meta.OriginalImageWidth) / parseFloat(meta.OriginalImageHeight) : NaN;
    return ratio > 0 && isFinite(ratio) ? ratio : null;
  });

  /**
   * Where everything sits on screen, from the same geometry the saved design is drawn with. The artboard is
   * always the frame's outer edge (the Paper view only hides the frame), so the sheet keeps its place between views
   */
  geometry = computed(() => {
    const print = this.print();
    return designGeometry({ ...print, framed: true }, this.layout(), this.artRatio(), this.windowOf());
  });
  /**
   * In a style's window the geometry keeps a covering picture covering; zoom and pan follow it, so the slider, the
   * next drag and the saved design all start from where the picture really is
   */
  private readonly keepCoveredEffect = effect(
    () => {
      if (!this.style() || !this.windowOf() || this.fitMode() !== 'cover' || !this.imageRatio()) return;
      const { scale, offsetX, offsetY } = this.geometry().placing;
      untracked(() => {
        if (scale !== this.scale()) this.scale.set(scale);
        if (offsetX !== this.panX()) this.panX.set(offsetX);
        if (offsetY !== this.panY()) this.panY.set(offsetY);
      });
    },
    { allowSignalWrites: true },
  );
  /** The artwork's shape; the print's own until anything is known of it */
  private readonly artRatio = computed(() => this.imageRatio() ?? this.print().width / this.print().height);

  // The page behind stays still while the preview is open
  private readonly scrollLock = inject(ScrollLockService);
  private readonly scrollLockEffect = effect(() => {
    if (this.isOpen()) this.scrollLock.lock(this);
    else this.scrollLock.unlock(this);
  });
  // While the editor is open, iOS must not zoom in on a text field under 16 px; pinching stays possible on iOS
  private readonly viewportMeta = this.document.querySelector<HTMLMetaElement>('meta[name="viewport"]');
  private readonly viewportDefault = this.viewportMeta?.content ?? '';
  private readonly viewportEffect = effect(() => {
    if (!this.viewportMeta) return;
    this.viewportMeta.content = this.isOpen() ? `${this.viewportDefault}, maximum-scale=1` : this.viewportDefault;
  });
  private readonly releaseOnDestroy = inject(DestroyRef).onDestroy(() => {
    this.scrollLock.unlock(this);
    if (this.viewportMeta) this.viewportMeta.content = this.viewportDefault;
  });

  // Presets follow the size; a custom width stays within the new size's limit
  private readonly whiteBorderFitEffect = effect(
    () => {
      const size = this.effectiveSize();
      const border = this.whiteBorder();
      const fitted = fitWhiteBorder(border, size.val1, size.val2);
      if (!sameWhiteBorder(border, fitted)) this.whiteBorder.set(fitted);
    },
    { allowSignalWrites: true },
  );

  /**
   * What the design's state belongs to: the artwork and the print it sits on. Another artwork, size, frame or mat
   * starts from the opening view, whether the editor is open or not; coming back to the saved design's brings it back
   */
  private context = computed(() => {
    const size = this.selectedSize();
    return JSON.stringify([this.imageUrl(), size.id, size.val1, size.val2, this.frameName(), this.showsMat(), this.opensLandscape()]);
  });
  private appliedContext: string | null = null;
  /** Set by Discard: the state to return to once the size and mat it put back have come through */
  private restoring: DesignSnapshot | null = null;
  private wasOpen = false;
  /** The design as it was when the editor opened, to tell whether it was edited and to put it back on Discard */
  private baseline: DesignSnapshot | null = null;

  /** restoreEdit, until the editor opens on it: while the page puts the print back, every step of that gets the design */
  private readonly pendingRestore = linkedSignal(() => this.restoreEdit());

  private readonly stateEffect = effect(
    () => {
      const context = this.context();
      const open = this.isOpen();
      const restore = this.pendingRestore();
      untracked(() => {
        if (restore && restore.image === this.imageUrl()) {
          if (!open) {
            this.appliedContext = context;
            this.applyEdit(restore.edit);
            this.view.set(restore.edit.framed ? 'framed' : 'paper');
            this.savedSnapshot.set(this.snapshot());
            this.wasOpen = false;
            return;
          }
          // Open on it: from here it is the saved design like any other
          this.pendingRestore.set(null);
        }
        if (context !== this.appliedContext) {
          this.appliedContext = context;
          const known = [this.restoring, this.savedSnapshot()].find((snapshot) => snapshot?.context === context);
          this.restoring = null;
          if (known) {
            this.applyEdit(known);
            if (!open) this.view.set(viewOf(known));
          } else {
            this.startOver();
          }
        }
        if (open && !this.wasOpen) this.baseline = this.snapshot();
        this.wasOpen = open;
      });
    },
    { allowSignalWrites: true },
  );

  /** Everything a customer can change here */
  private snapshot(): DesignSnapshot {
    return {
      context: this.context(),
      size: this.selectedSize(),
      matIncluded: this.isMatIncluded(),
      whiteBorder: this.whiteBorder(),
      fitMode: this.fitMode(),
      landscape: this.isLandscape(),
      scale: this.clampedScale(),
      panX: this.panX(),
      panY: this.panY(),
      framed: this.showsFrame(),
      style: this.style(),
    };
  }

  private applyEdit(snapshot: DesignEdit) {
    this.fitMode.set(snapshot.fitMode);
    this.isLandscape.set(snapshot.landscape);
    this.scale.set(snapshot.scale);
    this.panX.set(snapshot.panX);
    this.panY.set(snapshot.panY);
    const style = readDesignStyle(snapshot.style);
    this.style.set(style);
    this.typedUnknown = !!style;
    this.forgetBeforeStyle();
  }

  /** The design as it was last saved; cleared when the artwork changes or the page lets the saved design go */
  private savedSnapshot = signal<DesignSnapshot | null>(null);

  private readonly artworkChangeEffect = effect(
    () => {
      const image = this.imageUrl();
      untracked(() => {
        // A design being restored for this artwork stays
        if (this.pendingRestore()?.image === image) return;
        this.savedSnapshot.set(null);
        // The style was chosen, and its words written, for the artwork before
        this.style.set(null);
        this.forgetBeforeStyle();
      });
    },
    { allowSignalWrites: true },
  );

  /** The page dropped the saved design: what shows now is not saved any more */
  forgetSaved() {
    this.savedSnapshot.set(null);
    // A restored design no longer fits the print chosen now: the editor opens as on a new one
    if (this.pendingRestore()) {
      this.pendingRestore.set(null);
      this.startOver();
    }
  }

  /** How the artwork sits on the print now: what add to cart renders */
  currentEdit(): DesignEdit {
    return { landscape: this.isLandscape(), fitMode: this.fitMode(), scale: this.clampedScale(), panX: this.panX(), panY: this.panY(), framed: this.showsFrame(), ...withStyle(this.style()) };
  }

  /** How it sat when last saved, or null without a saved design */
  savedEdit(): DesignEdit | null {
    const saved = this.savedSnapshot();
    return saved ? { landscape: saved.landscape, fitMode: saved.fitMode, scale: saved.scale, panX: saved.panX, panY: saved.panY, framed: saved.framed, ...withStyle(saved.style) } : null;
  }

  /**
   * Whether the saved design is the customer's own work: its crop, zoom, position, turn, white border or style is not the
   * way the print first opens. Saving the opening view as it is changes nothing about the print
   */
  savedIsCustomised(): boolean {
    const saved = this.savedSnapshot();
    if (!saved) return false;
    return (
      saved.fitMode !== this.openFit() ||
      saved.landscape !== this.opensLandscape() ||
      Math.abs(saved.scale - clampScale(this.openScale(), this.openFit())) > 0.001 ||
      Math.abs(saved.panX) > 0.001 ||
      Math.abs(saved.panY) > 0.001 ||
      !sameWhiteBorder(saved.whiteBorder, NO_WHITE_BORDER) ||
      !!saved.style
    );
  }

  /** Save stays off while the design is the one saved; the view it is looked at in does not count */
  isAlreadySaved = computed(() => {
    const saved = this.savedSnapshot();
    return !!saved && !differs(saved, this.snapshot());
  });

  /** Looking at the print in its frame or in a room is not a change; saving it that way is offered by the Save button */
  hasUnsavedChanges(): boolean {
    if (this.isAlreadySaved()) return false;
    return !!this.baseline && differs(this.baseline, this.snapshot());
  }

  /** The opening view: cover (or contain for an own photo), centred, turned to the artwork, zoomed out a little under a mat */
  private startOver() {
    this.fitMode.set(this.openFit());
    this.panX.set(0);
    this.panY.set(0);
    this.isLandscape.set(this.opensLandscape());
    this.scale.set(this.openScale());
  }

  /** With a mat, zoomed out slightly to show the paper around the artwork; otherwise fit */
  private openScale(): number {
    return this.showsMat() ? 0.92 : 1;
  }

  /** The print is turned when the artwork and the size are not the same way up */
  private opensLandscape = computed(() => {
    const meta = this.metadata();
    const size = this.selectedSize();
    if (!meta) return false;
    const imgW = parseFloat(meta.OriginalImageWidth) || 1;
    const imgH = parseFloat(meta.OriginalImageHeight) || 1;
    return imgW > imgH !== size.val1 > size.val2;
  });

  /**
   * The design as it goes out of the editor: to the page, the saved design and the cart. In its frame only when a frame
   * is bought; a print without one is the bare sheet (the editor alone shows it framed, to see how it could hang)
   */
  private async renderDesign(): Promise<File> {
    // The design as it is at this moment, whatever changes while the canvas and the styles are fetched
    const framed = this.hasFrame();
    const [layout, imageUrl] = [this.layout(), this.imageUrl()];
    const print = framed ? this.print() : { ...this.print(), framed: false, mat: false, frameOverlap: undefined };
    const frameMask = framed ? this.frameMaskUrl() : null;
    const [{ DESIGN_WIDTH_PX, composeDesign, designToFile, fitArtwork, loadArtwork, loadCorsImage, loadSheetTexture }, { loadStyleFonts }] = await Promise.all([
      import('../../shared/design-composer'),
      import('../../shared/design-styles'),
    ]);
    const [image, frame, sheet] = await Promise.all([
      loadArtwork(imageUrl),
      frameMask ? loadCorsImage(frameMask) : Promise.resolve(undefined),
      loadSheetTexture(),
      loadStyleFonts(layout.style?.id),
    ]);
    const parts = { image, frame, sheet: sheet ?? undefined, width: print.width, height: print.height, matIncluded: print.mat, frameOverlap: print.frameOverlap };
    return designToFile(composeDesign(DESIGN_WIDTH_PX, await fitArtwork(DESIGN_WIDTH_PX, parts, layout), layout));
  }

  /** The design as it shows now, as a local image for the page: nothing is uploaded, and the caller revokes the URL */
  async renderCurrentDesign(): Promise<string> {
    return URL.createObjectURL(await this.renderDesign());
  }

  /**
   * Renders and uploads the design as Preview & Design shows it, without opening or closing it:
   * for a cart line added without a saved design, so print prep still sees the crop the customer saw
   */
  async uploadCurrentDesign(): Promise<string> {
    return firstValueFrom(this.commonApi.uploadImage(await this.renderDesign()));
  }

  showRoom() {
    if (this.view() === 'room') return;
    this.view.set('room');
    this.onViewInRoom.emit();
  }

  saveDesign() {
    if (this.isSaving() || this.isAlreadySaved()) return;
    if (this.overLimit().length) {
      this.showDiscardConfirm.set(false);
      this.textRefused.update((count) => count + 1);
      return;
    }

    this.isSaving.set(true);
    const saving = this.snapshot();

    this.renderDesign()
      .then((file) =>
        this.commonApi.uploadImage(file).subscribe({
          next: (url) => {
            this.savedSnapshot.set(saving);
            this.onDesignSaved.emit(url);
            this.isSaving.set(false);
            this.finishClose();
          },
          error: () => this.isSaving.set(false),
        }),
      )
      .catch(() => this.isSaving.set(false));
  }

  close() {
    if (this.isSaving()) return;
    if (this.hasUnsavedChanges()) {
      this.showDiscardConfirm.set(true);
      return;
    }
    this.finishClose();
  }

  keepEditing() {
    this.showDiscardConfirm.set(false);
  }

  /** Puts the whole design back as it was when the preview opened */
  discardChanges() {
    const before = this.baseline;
    if (before) {
      // Size and mat reach the state effect a moment later; it then returns to this design instead of starting over
      if (before.context !== this.context()) this.restoring = before;
      this.selectedSize.set(before.size);
      this.isMatIncluded.set(before.matIncluded);
      this.whiteBorder.set(before.whiteBorder);
      this.applyEdit(before);
    }
    this.finishClose();
  }

  finishClose() {
    this.showDiscardConfirm.set(false);
    this.baseline = null;
    // The next visit shows the saved design the way it was saved; without one it opens In frame.
    // Add to cart without saving renders this same view.
    const saved = this.savedSnapshot();
    this.view.set(saved && !differs(saved, this.snapshot()) ? viewOf(saved) : 'framed');
    this.onClose.emit();
  }

  /**
   * Places the artwork for the customer (the assistant's proposal, once applied): each part the way its own control
   * does it. Only after the page has rendered the print it belongs to, and the editor it opens in (nextRender): before
   * that the design still starts over for the new print and wipes it, and an editor that is just opening would take it
   * for the design it opened on and never ask to save it
   */
  arrange(placing: { whiteBorder?: WhiteBorder; fit?: FitMode; landscape?: boolean; scale?: number; pan?: { x: number; y: number } }) {
    // A style brings its own margins
    if (placing.whiteBorder && !this.style()) this.whiteBorder.set(placing.whiteBorder);
    if (placing.fit !== undefined && placing.fit !== this.fitMode()) this.setFitMode(placing.fit);
    if (placing.landscape !== undefined && placing.landscape !== this.isLandscape()) this.toggleLandscape();
    if (placing.scale !== undefined) this.scale.set(clampScale(placing.scale, this.fitMode()));
    if (placing.pan) {
      this.panX.set(placing.pan.x);
      this.panY.set(placing.pan.y);
    }
  }

  // Fit mode
  setFitMode(mode: FitMode) {
    this.fitMode.set(mode);
    this.centerImage();
    this.scale.set(1);
  }

  // Rotate 90° (swap orientation)
  toggleLandscape() {
    this.isLandscape.update((v) => !v);
    this.centerImage();
  }

  /** Starts the design over: crop, zoom, position, orientation, white border and style back to how they first open */
  resetDesign() {
    this.startOver();
    this.whiteBorder.set(NO_WHITE_BORDER);
    this.style.set(null);
    this.forgetBeforeStyle();
  }

  // Center after drag
  centerImage() {
    this.panX.set(0);
    this.panY.set(0);
  }

  // Zoom: a step of the buttons and keys, or any other (the wheel)
  zoomIn() {
    this.zoomBy(0.03);
  }

  zoomOut() {
    this.zoomBy(-0.03);
  }

  zoomBy(step: number) {
    this.scale.update((s) => clampScale(s + step, this.fitMode()));
  }

  resetZoom() {
    this.scale.set(1);
    this.centerImage();
  }
}

export type DesignView = 'paper' | 'framed' | 'room';

/** The frame the editor shows a print in until one is chosen, on the page or from the swatches (one of PreviewFrameNames) */
const DEFAULT_FRAME = 'Dark Walnut';

/** What the session needs of design-styles.ts, which is fetched */
export type StylesApi = Pick<typeof import('../../shared/design-styles'), 'styleWindow' | 'knownStyle' | 'overLimit' | 'styleName' | 'pairedWith' | 'newStyle' | 'styleSlots'>;

interface DesignSnapshot {
  /** The artwork and print the design was made on */
  context: string;
  size: SizeOption;
  matIncluded: boolean;
  whiteBorder: WhiteBorder;
  fitMode: FitMode;
  landscape: boolean;
  scale: number;
  panX: number;
  panY: number;
  /** Shown (and saved) in its frame, not as the bare sheet */
  framed: boolean;
  style: DesignStyle | null;
}

/** Only a design in a style carries one: without, the layout and the edit are as they always were */
function withStyle(style: DesignStyle | null): { style?: DesignStyle } {
  return style ? { style } : {};
}

/** Whether the design itself differs; the view it is looked at in is not part of it */
function differs(before: DesignSnapshot, now: DesignSnapshot): boolean {
  return (
    before.context !== now.context ||
    before.matIncluded !== now.matIncluded ||
    !sameWhiteBorder(before.whiteBorder, now.whiteBorder) ||
    before.fitMode !== now.fitMode ||
    before.landscape !== now.landscape ||
    Math.abs(before.scale - now.scale) > 0.001 ||
    Math.abs(before.panX - now.panX) > 0.001 ||
    Math.abs(before.panY - now.panY) > 0.001 ||
    !sameStyle(before.style, now.style)
  );
}

function viewOf(snapshot: DesignSnapshot): DesignView {
  return snapshot.framed ? 'framed' : 'paper';
}
