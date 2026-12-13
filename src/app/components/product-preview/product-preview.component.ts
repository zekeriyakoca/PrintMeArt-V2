import { TranslatePipe } from '../../services/i18n/translate.pipe';
import { afterNextRender, Component, computed, DestroyRef, effect, ElementRef, HostListener, inject, input, linkedSignal, model, output, signal, untracked, viewChild } from '@angular/core';
import { CommonModule, DOCUMENT } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { firstValueFrom } from 'rxjs';
import { SizeOption } from '../../models/size-option';
import { ProductMetadata } from '../../models/product';
import { FrameOptionsByValue, PreviewFrameNames, frameMaskFor } from '../../shared/constants';
import { SizeOptionsComponent } from '../size-options/size-options.component';
import { WhiteBorderOptionsComponent } from '../white-border-options/white-border-options.component';
import { DesignActionsComponent } from '../design-actions/design-actions.component';
import { RoomViewComponent } from '../room-view/room-view.component';
import { ScrollLockService } from '../../services/scroll-lock/scroll-lock.service';
import { UnsavedChangesDialogComponent } from '../unsaved-changes-dialog/unsaved-changes-dialog.component';
import { CommonApiService } from '../../services/api/common-api.service';
import { DESIGN_WIDTH_PX, MAT_COLOR, SHEET_IN_FRAME_URL, SHEET_TILE_CM, composeDesign, designToFile, loadCorsImage, loadSheetTexture } from '../../shared/design-composer';
import { Box, DesignLayout, FREE_MIN_SCALE, FitMode, MAX_SCALE, MIN_SCALE, PrintSpec, clampScale, designGeometry, imageAround, within } from '../../shared/design-geometry';
import { NO_WHITE_BORDER, WhiteBorder, fitWhiteBorder, sameWhiteBorder } from '../../shared/white-border';
import { DesignEdit } from '../../shared/design-customization';


@Component({
  selector: 'app-product-preview',
  imports: [TranslatePipe, CommonModule, FormsModule, SizeOptionsComponent, WhiteBorderOptionsComponent, UnsavedChangesDialogComponent, DesignActionsComponent, RoomViewComponent],
  templateUrl: './product-preview.component.html',
  styleUrl: './product-preview.component.scss',
})
export class ProductPreviewComponent {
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
   * A design saved before (on another visit, or the cart line it was opened from), for this artwork: the editor holds it
   * as the saved design and opens on it, on the print the page puts back for it
   */
  restoreEdit = input<{ image: string; edit: DesignEdit } | null>(null);

  // Outputs
  onClose = output<void>();
  onDesignSaved = output<string>();
  onViewInRoom = output<void>();

  // Services
  private commonApi = inject(CommonApiService);

  // Refs
  viewportRef = viewChild<ElementRef<HTMLDivElement>>('viewport');

  // State
  /** Pan, as a fraction of the artwork area's width / height: the same on every screen size, open or closed */
  panX = signal(0);
  panY = signal(0);
  scale = signal(1);
  fitMode = signal<FitMode>('cover');
  isLandscape = signal(false);
  isDragging = signal(false);
  showGuides = signal(false);
  showGuideInfo = signal(true);
  /** How the print is shown: the bare sheet, in its frame, or hanging in a room */
  view = signal<DesignView>('framed');
  /** The frame is on the print only in the framed and room views: a saved design shows what the view shows */
  showsFrame = computed(() => this.view() !== 'paper');
  isSaving = signal(false);
  /** Asks to save before closing when the design changed since it was opened or last saved */
  showDiscardConfirm = signal(false);

  readonly moreSizes: SizeOption[] = [
    { id: 'more-1', name: '10x15', val1: 10, val2: 15 },
    { id: 'more-2', name: '15x20', val1: 15, val2: 20 },
    { id: 'more-3', name: '18x24', val1: 18, val2: 24 },
    { id: 'more-4', name: '20x25', val1: 20, val2: 25 },
    { id: 'more-5', name: '20x30', val1: 20, val2: 30 },
    { id: 'more-6', name: '24x30', val1: 24, val2: 30 },
    { id: 'more-7', name: '25x35', val1: 25, val2: 35 },
    { id: 'more-8', name: '28x35', val1: 28, val2: 35 },
    { id: 'more-9', name: '30x30', val1: 30, val2: 30 },
    { id: 'more-10', name: '30x45', val1: 30, val2: 45 },
    { id: 'more-11', name: '35x50', val1: 35, val2: 50 },
    { id: 'more-12', name: '40x40', val1: 40, val2: 40 },
    { id: 'more-13', name: '40x50', val1: 40, val2: 50 },
    { id: 'more-14', name: '45x60', val1: 45, val2: 60 },
    { id: 'more-15', name: '50x50', val1: 50, val2: 50 },
    { id: 'more-16', name: '50x70', val1: 50, val2: 70 },
    { id: 'more-17', name: '60x60', val1: 60, val2: 60 },
    { id: 'more-18', name: '60x80', val1: 60, val2: 80 },
    { id: 'more-19', name: '70x100', val1: 70, val2: 100 },
    { id: 'more-20', name: '80x120', val1: 80, val2: 120 },
  ];

  // Drag state
  private dragStartX = 0;
  private dragStartY = 0;
  private dragStartPanX = 0;
  private dragStartPanY = 0;
  /** The artwork area on screen when the drag began, in px */
  private dragArea = { w: 1, h: 1 };
  private pointerId: number | null = null;

  // Pinch state
  private pinchStartDist = 0;
  private pinchStartScale = 1;
  private activeTouches: PointerEvent[] = [];

  // Computed: effective size (accounts for landscape toggle)
  effectiveSize = computed(() => {
    const size = this.selectedSize();
    if (this.isLandscape()) {
      return { ...size, val1: size.val2, val2: size.val1 };
    }
    return size;
  });

  /** The artboard is the frame's outer edge: the print's shape, or wider around it for a frame that grows outwards */
  artboardRatioNum = computed(() => this.geometry().width / this.geometry().height);

  artboardRatio = computed(() => `${this.geometry().width} / ${this.geometry().height}`);

  hasFrame = computed(() => !!this.frameName());

  frameInfo = computed(() => {
    const name = this.frameName();
    if (!name) return null;
    return FrameOptionsByValue[name] ?? null;
  });

  /** Frames the print can be tried in, from the swatches under In frame */
  readonly previewFrames = PreviewFrameNames.map((name) => FrameOptionsByValue[name]).filter((frame) => !!frame);
  /** The frame picked from the swatches; until then the chosen frame option, else the first of them */
  chosenFrame = signal<string | null>(null);
  shownFrame = computed(() => this.chosenFrame() ?? this.frameName() ?? PreviewFrameNames[0]);

  /** The shown frame, as a one-item list so its sample next to In frame is made anew (and pops in) on every change */
  shownFrameInfo = computed(() => {
    const frame = FrameOptionsByValue[this.shownFrame()];
    return frame?.swatch ? [frame] : [];
  });

  /** Degrees between two samples on the ring under In frame: wide while there are few, the whole fan within 120° */
  private readonly swatchStep = this.previewFrames.length <= 2 ? 60 : 120 / (this.previewFrames.length - 1);

  /**
   * Where a sample hangs on the ring: straight down is 90°, the others fan out to both sides like hours on a dial,
   * the first on the left
   */
  swatchAngle(index: number): number {
    return 90 - (index - (this.previewFrames.length - 1) / 2) * this.swatchStep;
  }

  /** The ring's radius (rem, from the button's centre): close under the toggle, wide enough that samples never touch */
  swatchRadius(): number {
    const apart = 2.7; // a sample (2.1rem) and the gap to the next
    const clear = 2.65; // the outermost samples' centres stay this far under the button's centre, clear of the toggle
    const outermost = 90 - ((this.previewFrames.length - 1) / 2) * this.swatchStep;
    return Math.max(3.1, apart / (2 * Math.sin((this.swatchStep * Math.PI) / 360)), clear / Math.sin((outermost * Math.PI) / 180));
  }

  /**
   * The ring of frames under In frame. A mouse opens it by coming over In frame and folds it a moment after leaving,
   * so the way down to the samples never closes it; touch screens open and fold it with taps on In frame
   */
  ringOpen = signal(false);
  private readonly touchOnly = !!inject(DOCUMENT).defaultView?.matchMedia?.('(hover: none)').matches;
  private ringCloseTimer: ReturnType<typeof setTimeout> | null = null;
  private readonly RING_CLOSE_DELAY_MS = 450;

  onRingEnter(event: PointerEvent) {
    if (event.pointerType !== 'mouse') return;
    if (this.ringCloseTimer) clearTimeout(this.ringCloseTimer);
    this.ringCloseTimer = null;
    this.ringOpen.set(true);
  }

  onRingLeave(event: PointerEvent) {
    if (event.pointerType !== 'mouse') return;
    if (this.ringCloseTimer) clearTimeout(this.ringCloseTimer);
    this.ringCloseTimer = setTimeout(() => this.ringOpen.set(false), this.RING_CLOSE_DELAY_MS);
  }

  onFramedClick() {
    this.view.set('framed');
    // First tap opens the ring, the next folds it
    if (this.touchOnly) this.ringOpen.update((open) => !open);
  }

  @HostListener('document:pointerdown', ['$event'])
  onPointerDownAnywhere(event: PointerEvent) {
    if (this.ringOpen() && !(event.target as Element | null)?.closest?.('.frame-pick')) this.ringOpen.set(false);
  }

  /** A frame picked from the ring; from the bare sheet it shows the print in it */
  pickFrame(name: string) {
    this.chosenFrame.set(name);
    if (this.view() === 'paper') this.view.set('framed');
  }

  /** The print always shows framed (a rolled-up print in the frame we sell); the saved design is what is shown */
  frameMaskUrl = computed(() => {
    const size = this.effectiveSize();
    return frameMaskFor(this.shownFrame(), size.val1, size.val2, this.showsMat());
  });

  /** A mat comes with a chosen frame only */
  showsMat = computed(() => this.hasFrame() && this.isMatIncluded());

  clampedScale = computed(() => clampScale(this.scale(), this.fitMode()));

  zoomPercent = computed(() => Math.round(this.clampedScale() * 100));

  minScale = computed(() => (this.fitMode() === 'free' ? FREE_MIN_SCALE : MIN_SCALE));
  readonly maxScale = MAX_SCALE;
  readonly matColor = MAT_COLOR;

  /** Fit, zoom, pan and white border: all of the design that is not the print itself */
  layout = computed<DesignLayout>(() => ({
    fitMode: this.fitMode(),
    scale: this.clampedScale(),
    offsetX: this.panX(),
    offsetY: this.panY(),
    borderXCm: this.whiteBorder().xCm,
    borderYCm: this.whiteBorder().yCm,
  }));

  /** The print as the view shows it: this is what Save, the room and add to cart render */
  print = computed<PrintSpec>(() => {
    const size = this.effectiveSize();
    const frameOverlap = FrameOptionsByValue[this.shownFrame()]?.overlap;
    return { width: size.val1, height: size.val2, framed: this.showsFrame(), mat: this.showsMat(), frameOverlap };
  });

  /** Width / height of the artwork as loaded; until then, as its metadata says */
  private loadedImage = signal<{ url: string; ratio: number } | null>(null);
  imageRatio = computed(() => {
    const loaded = this.loadedImage();
    if (loaded?.url === this.imageUrl()) return loaded.ratio;
    const meta = this.metadata();
    const ratio = meta ? parseFloat(meta.OriginalImageWidth) / parseFloat(meta.OriginalImageHeight) : NaN;
    return ratio > 0 && isFinite(ratio) ? ratio : null;
  });

  onImageLoad(event: Event) {
    const image = event.target as HTMLImageElement;
    if (image.naturalWidth && image.naturalHeight) this.loadedImage.set({ url: this.imageUrl(), ratio: image.naturalWidth / image.naturalHeight });
  }

  /**
   * Where everything sits on screen, from the same geometry the saved design is drawn with. The artboard is
   * always the frame's outer edge (the Paper view only hides the frame), so the sheet keeps its place between views
   */
  geometry = computed(() => {
    const print = this.print();
    return designGeometry({ ...print, framed: true }, this.layout(), this.imageRatio() ?? print.width / print.height);
  });
  /**
   * In frame, the sheet around the artwork shows as ivory mat board, the tile at its real size (the saved design
   * draws the same); the Paper view keeps it white paper
   */
  readonly sheetImage = `url(${SHEET_IN_FRAME_URL})`;
  /** A white border shows In frame as mat board lying on the sheet, with the white paper inside it */
  hasWhiteBorder = computed(() => this.whiteBorder().xCm > 0 || this.whiteBorder().yCm > 0);
  sheetTile = computed(() => `${+((SHEET_TILE_CM / this.geometry().paper.w) * 100).toFixed(4)}% auto`);
  openingTile = computed(() => `${+((SHEET_TILE_CM / Math.max(0.01, this.geometry().opening.w)) * 100).toFixed(4)}% auto`);
  paperBox = computed(() => cssBox(within(this.geometry().paper, { x: 0, y: 0, w: this.geometry().width, h: this.geometry().height })));
  openingBox = computed(() => cssBox(within(this.geometry().opening, this.geometry().paper)));
  windowBox = computed(() => cssBox(within(this.geometry().clip, this.geometry().paper)));
  pictureBox = computed(() => cssBox(within(this.geometry().picture, this.geometry().clip)));
  imageBox = computed(() => cssBox(imageAround(this.geometry().source)));

  // Rendered at body level, above the header, cookie banner and anything else on the page: the product
  // page wraps the sidebar in its own stacking context, which would keep the overlay underneath them
  private readonly document = inject(DOCUMENT);
  private readonly host = inject(ElementRef<HTMLElement>).nativeElement;
  private readonly moveToBody = afterNextRender(() => this.document.body.appendChild(this.host));

  // The page behind stays still while the preview is open
  private readonly scrollLock = inject(ScrollLockService);
  private readonly scrollLockEffect = effect(() => {
    if (this.isOpen()) this.scrollLock.lock(this);
    else this.scrollLock.unlock(this);
  });
  private readonly releaseOnDestroy = inject(DestroyRef).onDestroy(() => {
    this.scrollLock.unlock(this);
    this.host.remove();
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
   * What the editor's state belongs to: the artwork and the print it sits on. Another artwork, size, frame or mat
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
    };
  }

  private applyEdit(snapshot: DesignEdit) {
    this.fitMode.set(snapshot.fitMode);
    this.isLandscape.set(snapshot.landscape);
    this.scale.set(snapshot.scale);
    this.panX.set(snapshot.panX);
    this.panY.set(snapshot.panY);
  }

  /** The design as it was last saved; cleared when the artwork changes or the page lets the saved design go */
  private savedSnapshot = signal<DesignSnapshot | null>(null);

  private readonly artworkChangeEffect = effect(
    () => {
      const image = this.imageUrl();
      untracked(() => {
        // A design being restored for this artwork stays
        if (this.pendingRestore()?.image !== image) this.savedSnapshot.set(null);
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
    return { landscape: this.isLandscape(), fitMode: this.fitMode(), scale: this.clampedScale(), panX: this.panX(), panY: this.panY(), framed: this.showsFrame() };
  }

  /** How it sat when last saved, or null without a saved design */
  savedEdit(): DesignEdit | null {
    const saved = this.savedSnapshot();
    return saved ? { landscape: saved.landscape, fitMode: saved.fitMode, scale: saved.scale, panX: saved.panX, panY: saved.panY, framed: saved.framed } : null;
  }

  /**
   * Whether the saved design is the customer's own work: its crop, zoom, position, turn or white border is not the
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
      !sameWhiteBorder(saved.whiteBorder, NO_WHITE_BORDER)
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

  /** The design as it shows now (or would show, with the editor closed), rendered from the same geometry as the screen */
  private async renderDesign(): Promise<File> {
    const print = this.print();
    const layout = this.layout();
    const [image, frame, sheet] = await Promise.all([
      loadCorsImage(this.imageUrl()),
      loadCorsImage(frameMaskFor(this.shownFrame(), print.width, print.height, print.mat)),
      loadSheetTexture(),
    ]);
    // Always in its frame (a rolled-up print in the frame we sell), as the In frame view shows it, also when saved from the Paper view
    return designToFile(
      composeDesign(
        DESIGN_WIDTH_PX,
        { image, frame, sheet: sheet ?? undefined, width: print.width, height: print.height, matIncluded: print.mat, frameOverlap: print.frameOverlap },
        layout,
      ),
    );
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

  saveFromConfirm() {
    this.saveDesign();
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

  /** Phones: the options sheet, folded away to give the print the screen */
  sheetCollapsed = signal(false);
  private sheetGrabY = 0;

  onSheetGrab(event: PointerEvent) {
    this.sheetGrabY = event.clientY;
    (event.target as HTMLElement).setPointerCapture(event.pointerId);
  }

  /** A tap flips the sheet; a drag sends it the way it was pulled */
  onSheetRelease(event: PointerEvent) {
    const pulled = event.clientY - this.sheetGrabY;
    this.sheetCollapsed.update((collapsed) => (Math.abs(pulled) < 8 ? !collapsed : pulled > 0));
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

  /** Starts the design over: crop, zoom, position, orientation and white border back to how they first open */
  resetDesign() {
    this.startOver();
    this.whiteBorder.set(NO_WHITE_BORDER);
  }

  // Center after drag
  centerImage() {
    this.panX.set(0);
    this.panY.set(0);
  }

  // Zoom
  zoomIn() {
    this.scale.update((s) => clampScale(s + 0.03, this.fitMode()));
  }

  zoomOut() {
    this.scale.update((s) => clampScale(s - 0.03, this.fitMode()));
  }

  resetZoom() {
    this.scale.set(1);
    this.centerImage();
  }

  onWheel(event: WheelEvent) {
    event.preventDefault();
    const delta = event.deltaY > 0 ? -0.05 : 0.05;
    this.scale.update((s) => clampScale(s + delta, this.fitMode()));
  }

  /** The placing area on screen, in px: what a pan is a fraction of */
  private artAreaOnScreen(): { w: number; h: number } | null {
    const paper = this.viewportRef()?.nativeElement.getBoundingClientRect();
    if (!paper?.width || !paper.height) return null;
    const { area, paper: sheet } = this.geometry();
    return { w: (paper.width * area.w) / sheet.w, h: (paper.height * area.h) / sheet.h };
  }

  // Drag / Pan
  onPointerDown(event: PointerEvent) {
    if (event.button !== 0) return;
    const area = this.artAreaOnScreen();
    if (!area) return;
    this.dragArea = area;
    this.isDragging.set(true);
    this.pointerId = event.pointerId;
    this.dragStartX = event.clientX;
    this.dragStartY = event.clientY;
    this.dragStartPanX = this.panX();
    this.dragStartPanY = this.panY();
    (event.target as HTMLElement).setPointerCapture(event.pointerId);
  }

  onPointerMove(event: PointerEvent) {
    if (!this.isDragging() || event.pointerId !== this.pointerId) return;
    const panX = this.dragStartPanX + (event.clientX - this.dragStartX) / this.dragArea.w;
    const panY = this.dragStartPanY + (event.clientY - this.dragStartY) / this.dragArea.h;

    this.panX.set(panX);
    this.panY.set(panY);
  }

  onPointerUp(event: PointerEvent) {
    if (event.pointerId !== this.pointerId) return;
    this.isDragging.set(false);
    this.pointerId = null;
  }

  // Touch pinch zoom
  onMultiPointerDown(event: PointerEvent) {
    this.activeTouches.push(event);
    if (this.activeTouches.length === 2) {
      this.pinchStartDist = this.getTouchDist();
      this.pinchStartScale = this.scale();
    }
  }

  onMultiPointerMove(event: PointerEvent) {
    const idx = this.activeTouches.findIndex((t) => t.pointerId === event.pointerId);
    if (idx >= 0) this.activeTouches[idx] = event;
    if (this.activeTouches.length === 2) {
      const dist = this.getTouchDist();
      const newScale = this.pinchStartScale * (dist / this.pinchStartDist);
      this.scale.set(clampScale(newScale, this.fitMode()));
    }
  }

  onMultiPointerUp(event: PointerEvent) {
    this.activeTouches = this.activeTouches.filter((t) => t.pointerId !== event.pointerId);
  }

  private getTouchDist(): number {
    if (this.activeTouches.length < 2) return 0;
    const [a, b] = this.activeTouches;
    return Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY);
  }

  /** Arrow keys: ten screen pixels at a time */
  private nudge(dx: number, dy: number) {
    const area = this.artAreaOnScreen();
    if (!area) return;
    this.panX.update((x) => x + dx / area.w);
    this.panY.update((y) => y + dy / area.h);
  }

  // Keyboard shortcuts
  @HostListener('document:keydown', ['$event'])
  onKeyDown(event: KeyboardEvent) {
    if (!this.isOpen()) return;
    if (event.target instanceof HTMLInputElement || event.target instanceof HTMLTextAreaElement) return;
    // The editing keys rest while the dialog or the room is up
    if ((this.showDiscardConfirm() || this.view() === 'room') && event.key !== 'Escape') return;

    switch (event.key) {
      case 'Escape':
        if (this.showDiscardConfirm()) this.keepEditing();
        else this.close();
        break;
      case '+':
      case '=':
        event.preventDefault();
        this.zoomIn();
        break;
      case '-':
        event.preventDefault();
        this.zoomOut();
        break;
      case 'r':
      case 'R':
        this.toggleLandscape();
        break;
      case 'c':
      case 'C':
        this.centerImage();
        break;
      case '0':
        this.resetZoom();
        break;
      case 'ArrowLeft':
        event.preventDefault();
        this.nudge(-10, 0);
        break;
      case 'ArrowRight':
        event.preventDefault();
        this.nudge(10, 0);
        break;
      case 'ArrowUp':
        event.preventDefault();
        this.nudge(0, -10);
        break;
      case 'ArrowDown':
        event.preventDefault();
        this.nudge(0, 10);
        break;
    }
  }
}

type DesignView = 'paper' | 'framed' | 'room';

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
    Math.abs(before.panY - now.panY) > 0.001
  );
}

function viewOf(snapshot: DesignSnapshot): DesignView {
  return snapshot.framed ? 'framed' : 'paper';
}

/** A box in fractions of its container, as CSS */
function cssBox(box: Box): Record<string, string> {
  const percent = (value: number) => `${+(value * 100).toFixed(4)}%`;
  return { left: percent(box.x), top: percent(box.y), width: percent(box.w), height: percent(box.h) };
}
