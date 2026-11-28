import { TranslatePipe } from '../../services/i18n/translate.pipe';
import { afterNextRender, Component, computed, DestroyRef, effect, ElementRef, HostListener, inject, Injector, input, model, output, signal, untracked, viewChild } from '@angular/core';
import { CommonModule, DOCUMENT } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { firstValueFrom } from 'rxjs';
import { SizeOption } from '../../models/size-option';
import { ProductMetadata } from '../../models/product';
import { FrameOptionsByValue, frameMaskFor } from '../../shared/constants';
import { SizeOptionsComponent } from '../size-options/size-options.component';
import { WhiteBorderOptionsComponent } from '../white-border-options/white-border-options.component';
import { DesignActionsComponent } from '../design-actions/design-actions.component';
import { RoomViewComponent } from '../room-view/room-view.component';
import { ScrollLockService } from '../../services/scroll-lock/scroll-lock.service';
import { UnsavedChangesDialogComponent } from '../unsaved-changes-dialog/unsaved-changes-dialog.component';
import { CommonApiService } from '../../services/api/common-api.service';
import { DESIGN_WIDTH_PX, DesignLayout, FitMode, composeDesign, designToFile, loadCorsImage } from '../../shared/design-composer';
import { NO_WHITE_BORDER, WhiteBorder, fitWhiteBorder, sameWhiteBorder } from '../../shared/white-border';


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

  // Outputs
  onClose = output<void>();
  onDesignSaved = output<string>();
  onViewInRoom = output<void>();

  // Services
  private commonApi = inject(CommonApiService);

  // Refs
  viewportRef = viewChild<ElementRef<HTMLDivElement>>('viewport');

  // State
  translateX = signal(0);
  translateY = signal(0);
  scale = signal(1);
  fitMode = signal<FitMode>('contain');
  isLandscape = signal(false);
  isDragging = signal(false);
  showGhost = signal(false);
  showGuides = signal(false);
  showGuideInfo = signal(true);
  /** How the print is shown: the bare sheet, in its frame, or hanging in a room */
  view = signal<'paper' | 'framed' | 'room'>('paper');
  /** The frame is on the print only in the framed and room views: a saved design shows what the view shows */
  showsFrame = computed(() => this.view() !== 'paper');
  /** The design as the room shows it */
  roomLayout = signal<DesignLayout | null>(null, { equal: (a, b) => JSON.stringify(a) === JSON.stringify(b) });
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
  private dragStartTx = 0;
  private dragStartTy = 0;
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

  artboardRatioNum = computed(() => {
    const s = this.effectiveSize();
    return s.val1 / s.val2;
  });

  artboardRatio = computed(() => {
    const s = this.effectiveSize();
    return `${s.val1} / ${s.val2}`;
  });

  hasFrame = computed(() => !!this.frameName());

  frameInfo = computed(() => {
    const name = this.frameName();
    if (!name) return null;
    return FrameOptionsByValue[name] ?? null;
  });

  /** The print always shows framed (a rolled-up print in the frame we sell); the saved design is what is shown */
  frameMaskUrl = computed(() => {
    const size = this.effectiveSize();
    return frameMaskFor(this.frameName(), size.val1, size.val2);
  });

  /** A mat comes with a chosen frame only */
  showsMat = computed(() => this.hasFrame() && this.isMatIncluded());

  // Mat padding: when frame + mat → extra space for the matt texture to show; without a mat the print sits directly in the frame
  imagePaddingPercent = computed(() => (this.showsMat() ? 10 : 0));

  hasWhiteBorder = computed(() => this.whiteBorder().cm > 0);

  /** Mat plus white border, as CSS % of the artboard width (what padding % resolves against) */
  viewportPadding = computed(() => {
    const mat = this.imagePaddingPercent();
    const border = this.whiteBorder();
    const width = this.effectiveSize().val1;
    const side = mat + (border.cm / width) * 100;
    const bottom = mat + (border.bottomCm / width) * 100;
    return side > 0 || bottom > 0 ? `${side}% ${side}% ${bottom}%` : null;
  });

  clampedScale = computed(() => Math.max(0.7, Math.min(2, this.scale())));

  zoomPercent = computed(() => Math.round(this.clampedScale() * 100));

  imageTransform = computed(() => {
    const tx = this.translateX();
    const ty = this.translateY();
    const s = this.clampedScale();
    return `translate3d(${tx}px, ${ty}px, 0) scale(${s})`;
  });

  objectFit = computed(() => (this.fitMode() === 'contain' ? 'contain' : 'cover'));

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
    this.stopResizeWatch();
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

  // Smart init: only on first open or after options change
  private needsSmartInit = true;
  private hasEverOpened = false;
  private prevOpen = false;
  private readonly initEffect = effect(
    () => {
      const open = this.isOpen();
      if (open && !this.prevOpen) {
        this.hasEverOpened = true;
        if (this.needsSmartInit) {
          this.smartInit();
          this.needsSmartInit = false;
        }
        if (!this.baseline) this.baseline = untracked(() => this.snapshot());
      }
      this.prevOpen = open;
    },
    { allowSignalWrites: true },
  );

  // Reset view on size change (skip before first open)
  private readonly sizeChangeEffect = effect(
    () => {
      this.selectedSize();
      if (!this.hasEverOpened) return;
      this.smartInit();
      this.needsSmartInit = false;
    },
    { allowSignalWrites: true },
  );

  // Reset view on frame/mat change (skip before first open)
  private readonly optionsChangeEffect = effect(
    () => {
      this.frameName();
      this.isMatIncluded();
      if (!this.hasEverOpened) return;
      this.smartInit();
      this.needsSmartInit = false;
    },
    { allowSignalWrites: true },
  );

  /** Everything a customer can change here, to tell whether the design was edited */
  private baseline: DesignSnapshot | null = null;

  private snapshot(): DesignSnapshot {
    return {
      size: this.selectedSize(),
      matIncluded: this.isMatIncluded(),
      whiteBorder: this.whiteBorder(),
      fitMode: this.fitMode(),
      landscape: this.isLandscape(),
      scale: this.clampedScale(),
      translateX: this.translateX(),
      translateY: this.translateY(),
    };
  }

  /** The design as it was last saved; cleared when the artwork changes */
  private savedSnapshot = signal<DesignSnapshot | null>(null);

  private readonly artworkChangeEffect = effect(
    () => {
      this.imageUrl();
      untracked(() => this.savedSnapshot.set(null));
    },
    { allowSignalWrites: true },
  );

  /** Save stays off until the saved design is edited */
  isAlreadySaved = computed(() => {
    const saved = this.savedSnapshot();
    return !!saved && !differs(saved, this.snapshot());
  });

  hasUnsavedChanges(): boolean {
    if (this.isAlreadySaved()) return false;
    return !!this.baseline && differs(this.baseline, this.snapshot());
  }

  private smartInit() {
    // Cover by default: the print always shows in a frame
    this.fitMode.set('cover');
    this.showGhost.set(true);
    this.translateX.set(0);
    this.translateY.set(0);

    const view = this.openingView();
    this.isLandscape.set(view.landscape);
    this.scale.set(view.scale);
  }

  /** Orientation and zoom the editor opens with for the options chosen now */
  private openingView(): { landscape: boolean; scale: number } {
    const meta = this.metadata();
    const size = this.selectedSize();
    let landscape = false;
    // Detect image orientation from metadata: turn the print when image and size orientation don't match
    if (meta) {
      const imgW = parseFloat(meta.OriginalImageWidth) || 1;
      const imgH = parseFloat(meta.OriginalImageHeight) || 1;
      landscape = imgW > imgH !== size.val1 > size.val2;
    }
    // If mat, zoom out slightly to show mat border; otherwise fit
    return { landscape, scale: this.showsMat() ? 0.92 : 1 };
  }

  /**
   * Renders and uploads the design as Preview & Design would show it now, without opening or closing it:
   * for a cart line added without a saved design, so print prep still sees the crop the customer saw
   */
  async uploadCurrentDesign(): Promise<string> {
    // Not opened since the options last changed: it would open on its default view
    const view = this.needsSmartInit ? this.openingView() : { landscape: this.isLandscape(), scale: this.clampedScale() };
    const fitMode = this.needsSmartInit ? 'cover' : this.fitMode();
    const size = this.selectedSize();
    const border = this.whiteBorder();
    // Closed, the editor cannot measure its pan; an unsaved pan is always reset on close (save or discard), so it is none
    const layout: DesignLayout = (this.isOpen() && !this.needsSmartInit ? this.currentLayout() : null) ?? {
      fitMode,
      scale: view.scale,
      offsetX: 0,
      offsetY: 0,
      borderCm: border.cm,
      borderBottomCm: border.bottomCm,
    };
    const width = view.landscape ? size.val2 : size.val1;
    const height = view.landscape ? size.val1 : size.val2;
    const [image, frame] = await Promise.all([
      loadCorsImage(this.imageUrl()),
      this.showsFrame() ? loadCorsImage(frameMaskFor(this.frameName(), width, height)) : undefined,
    ]);
    const file = await designToFile(composeDesign(DESIGN_WIDTH_PX, { image, frame, width, height, matIncluded: this.showsMat() }, layout));
    return firstValueFrom(this.commonApi.uploadImage(file));
  }

  /** Current fit / zoom / pan, independent of the on-screen size of the preview. */
  currentLayout(): DesignLayout | null {
    const viewport = this.viewportRef()?.nativeElement;
    if (!viewport) return null;
    // clientWidth/Height include padding; the image fills the content box
    const style = getComputedStyle(viewport);
    const contentW = viewport.clientWidth - (parseFloat(style.paddingLeft) || 0) - (parseFloat(style.paddingRight) || 0);
    const contentH = viewport.clientHeight - (parseFloat(style.paddingTop) || 0) - (parseFloat(style.paddingBottom) || 0);
    return {
      fitMode: this.fitMode(),
      scale: this.clampedScale(),
      offsetX: this.translateX() / contentW,
      offsetY: this.translateY() / contentH,
      borderCm: this.whiteBorder().cm,
      borderBottomCm: this.whiteBorder().bottomCm,
    };
  }

  showRoom() {
    if (this.view() === 'room') return;
    this.roomLayout.set(this.currentLayout());
    this.view.set('room');
    this.onViewInRoom.emit();
  }

  // A size or border chosen, or the design started over, while the room shows: the room follows, once the editor underneath has laid it out
  private readonly injector = inject(Injector);
  private readonly roomFollowsEffect = effect(() => {
    if (this.view() !== 'room') return;
    this.snapshot();
    afterNextRender(() => this.roomLayout.set(this.currentLayout()), { injector: this.injector });
  });

  saveDesign() {
    if (this.isSaving() || this.isAlreadySaved()) return;
    const layout = this.currentLayout();
    if (!layout) return;

    this.isSaving.set(true);
    const frameMaskUrl = this.showsFrame() ? this.frameMaskUrl() : null;
    const matIncluded = this.showsMat();
    const size = this.effectiveSize();
    const saving = this.snapshot();

    Promise.all([loadCorsImage(this.imageUrl()), frameMaskUrl ? loadCorsImage(frameMaskUrl) : undefined])
      .then(([image, frame]) => designToFile(composeDesign(DESIGN_WIDTH_PX, { image, frame, width: size.val1, height: size.val2, matIncluded }, layout)))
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

  /** Puts size, mat and border back as they were when the preview opened */
  discardChanges() {
    const before = this.baseline;
    if (before) {
      this.selectedSize.set(before.size);
      this.isMatIncluded.set(before.matIncluded);
      this.whiteBorder.set(before.whiteBorder);
    }
    this.needsSmartInit = true;
    this.finishClose();
  }

  saveFromConfirm() {
    this.saveDesign();
  }

  finishClose() {
    this.showDiscardConfirm.set(false);
    this.baseline = null;
    // The next visit starts in the editor
    if (this.view() === 'room') this.view.set('paper');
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

  // The print changes size with the window and the sheet: a pan, kept in pixels, keeps its place on the print
  private readonly keepPanOnResize = afterNextRender(() => {
    const viewport = this.viewportRef()?.nativeElement;
    if (!viewport) return;
    let width = viewport.clientWidth;
    const observer = new ResizeObserver(() => {
      const next = viewport.clientWidth;
      // Hidden (closed) reports 0: nothing to rescale
      if (!next) return;
      if (width && next !== width) {
        const ratio = next / width;
        this.translateX.update((x) => x * ratio);
        this.translateY.update((y) => y * ratio);
      }
      width = next;
    });
    observer.observe(viewport);
    this.stopResizeWatch = () => observer.disconnect();
  });
  private stopResizeWatch: () => void = () => {};

  // Fit mode
  setFitMode(mode: FitMode) {
    this.fitMode.set(mode);
    this.translateX.set(0);
    this.translateY.set(0);
    this.scale.set(1);
  }

  // Rotate 90° (swap orientation)
  toggleLandscape() {
    this.isLandscape.update((v) => !v);
    this.translateX.set(0);
    this.translateY.set(0);
  }

  /** Starts the design over: crop, zoom, position, orientation and white border back to how they first open */
  resetDesign() {
    this.smartInit();
    this.whiteBorder.set(NO_WHITE_BORDER);
  }

  // Center after drag
  centerImage() {
    this.translateX.set(0);
    this.translateY.set(0);
  }

  // Zoom
  zoomIn() {
    this.scale.update((s) => Math.min(2, s + 0.03));
  }

  zoomOut() {
    this.scale.update((s) => Math.max(0.7, s - 0.03));
  }

  resetZoom() {
    this.scale.set(1);
    this.translateX.set(0);
    this.translateY.set(0);
  }

  onWheel(event: WheelEvent) {
    event.preventDefault();
    const delta = event.deltaY > 0 ? -0.05 : 0.05;
    this.scale.update((s) => Math.max(0.7, Math.min(2, s + delta)));
  }

  // Drag / Pan
  onPointerDown(event: PointerEvent) {
    if (event.button !== 0) return;
    this.isDragging.set(true);
    this.pointerId = event.pointerId;
    this.dragStartX = event.clientX;
    this.dragStartY = event.clientY;
    this.dragStartTx = this.translateX();
    this.dragStartTy = this.translateY();
    (event.target as HTMLElement).setPointerCapture(event.pointerId);
  }

  onPointerMove(event: PointerEvent) {
    if (!this.isDragging() || event.pointerId !== this.pointerId) return;
    const dx = event.clientX - this.dragStartX;
    const dy = event.clientY - this.dragStartY;
    let newTx = this.dragStartTx + dx;
    let newTy = this.dragStartTy + dy;

    if (this.fitMode() === 'cover') {
      if (this.hasCoverSlack()) {
        const clamped = this.clampTranslation(newTx, newTy);
        newTx = clamped.x;
        newTy = clamped.y;
      } else {
        // Nothing to pan inside the edges, so the drag switches to Free and moves the artwork as it is
        this.fitMode.set('free');
      }
    }

    this.translateX.set(newTx);
    this.translateY.set(newTy);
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
      this.scale.set(Math.max(0.7, Math.min(2, newScale)));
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

  /** Cover only pans when zoomed in past the edges */
  private hasCoverSlack() {
    return this.clampedScale() > 1;
  }

  private clampTranslation(tx: number, ty: number) {
    const viewport = this.viewportRef()?.nativeElement;
    if (!viewport) return { x: tx, y: ty };
    const vw = viewport.clientWidth;
    const vh = viewport.clientHeight;
    const s = this.clampedScale();
    const overflowX = Math.max(0, (vw * s - vw) / 2);
    const overflowY = Math.max(0, (vh * s - vh) / 2);
    return {
      x: Math.max(-overflowX, Math.min(overflowX, tx)),
      y: Math.max(-overflowY, Math.min(overflowY, ty)),
    };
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
        this.translateX.update((x) => x - 10);
        break;
      case 'ArrowRight':
        event.preventDefault();
        this.translateX.update((x) => x + 10);
        break;
      case 'ArrowUp':
        event.preventDefault();
        this.translateY.update((y) => y - 10);
        break;
      case 'ArrowDown':
        event.preventDefault();
        this.translateY.update((y) => y + 10);
        break;
    }
  }
}

interface DesignSnapshot {
  size: SizeOption;
  matIncluded: boolean;
  whiteBorder: WhiteBorder;
  fitMode: FitMode;
  landscape: boolean;
  scale: number;
  translateX: number;
  translateY: number;
}

function differs(before: DesignSnapshot, now: DesignSnapshot): boolean {
  return (
    before.size.id !== now.size.id ||
    before.matIncluded !== now.matIncluded ||
    !sameWhiteBorder(before.whiteBorder, now.whiteBorder) ||
    before.fitMode !== now.fitMode ||
    before.landscape !== now.landscape ||
    Math.abs(before.scale - now.scale) > 0.001 ||
    Math.abs(before.translateX - now.translateX) > 1 ||
    Math.abs(before.translateY - now.translateY) > 1
  );
}
