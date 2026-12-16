import { TranslatePipe } from '../../services/i18n/translate.pipe';
import { afterNextRender, ChangeDetectionStrategy, Component, computed, DestroyRef, effect, ElementRef, HostListener, inject, NgZone, signal, untracked, viewChild } from '@angular/core';
import { CommonModule, DOCUMENT } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { FrameOptionsByValue, MoreSizeOptions } from '../../shared/constants';
import { SizeOptionsComponent } from '../size-options/size-options.component';
import { WhiteBorderOptionsComponent } from '../white-border-options/white-border-options.component';
import { DesignActionsComponent } from '../design-actions/design-actions.component';
import { RoomViewComponent } from '../room-view/room-view.component';
import { UnsavedChangesDialogComponent } from '../unsaved-changes-dialog/unsaved-changes-dialog.component';
import { MAT_COLOR, SHEET_IN_FRAME_URL, SHEET_TILE_CM } from '../../shared/design-composer';
import { clampScale, clipCss, cssBox, imageAround, within } from '../../shared/design-geometry';
import * as styles from '../../shared/design-styles';
import { STYLE_IDS, SlotRole, StyleId, newStyle, styleName, styleParts, styleRuns, styleSlots } from '../../shared/design-styles';
import { ToastService } from '../../services/toast/toast.service';
import { DesignTab, DesignTabsComponent } from '../design-tabs/design-tabs.component';
import { DesignStylePanesComponent } from '../design-style-panes/design-style-panes.component';
import { StyleLayerComponent } from '../style-print/style-layer.component';
import { STYLE_UNITS_PER_CM, StylePrintComponent } from '../style-print/style-print.component';
import { TranslationService } from '../../services/i18n/translation.service';
import { styleFontsReady } from '../../shared/style-fonts';
import { DesignSessionDirective } from './design-session.directive';
import { DesignViewToggleComponent } from './design-view-toggle.component';
import { DesignToolDockComponent } from './design-tool-dock.component';

/**
 * Preview & Design, the editor: the view of a design session (DesignSessionDirective, on the element around it, `d`
 * here and in the template). It draws the print on screen from the session's geometry and turns clicks, drags, keys
 * and the panel's choices into calls on the session. All it keeps itself is what only the screen needs: the tab, the
 * guides, the ring of frames, a drag in progress. It is fetched the first time it is opened.
 */
@Component({
  selector: 'app-product-preview',
  imports: [TranslatePipe, CommonModule, FormsModule, SizeOptionsComponent, WhiteBorderOptionsComponent, UnsavedChangesDialogComponent, DesignActionsComponent, RoomViewComponent, StyleLayerComponent, StylePrintComponent, DesignStylePanesComponent, DesignTabsComponent, DesignViewToggleComponent, DesignToolDockComponent],
  templateUrl: './product-preview.component.html',
  styleUrl: './product-preview.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ProductPreviewComponent {
  readonly d = inject(DesignSessionDirective);

  constructor() {
    // The styles came with the editor: from here the session lays a style out without waiting for them
    this.d.useStyles(styles);
  }

  // Refs
  viewportRef = viewChild<ElementRef<HTMLDivElement>>('viewport');

  // State
  isDragging = signal(false);
  showGuides = signal(false);

  readonly moreSizes = MoreSizeOptions;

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

  /** The artboard is the frame's outer edge: the print's shape, or wider around it for a frame that grows outwards */
  artboardRatioNum = computed(() => this.d.geometry().width / this.d.geometry().height);

  artboardRatio = computed(() => `${this.d.geometry().width} / ${this.d.geometry().height}`);

  frameInfo = computed(() => {
    const name = this.d.frameName();
    if (!name) return null;
    return FrameOptionsByValue[name] ?? null;
  });

  private readonly document = inject(DOCUMENT);
  /** Phones have no style teaser, so its fonts are not fetched there */
  readonly narrow = !!this.document.defaultView?.matchMedia?.('(max-width: 1024px)').matches;

  readonly matColor = MAT_COLOR;

  /** The panel's tab */
  tab = signal<DesignTab>('size');

  readonly styleIds = STYLE_IDS;
  /** The styles shown small on the size tab, to lead the way to the style tab */
  readonly teaserStyles: readonly StyleId[] = STYLE_IDS.slice(0, 4);
  /** The page asked for a tab (Try a style): the editor opens on it, once */
  private readonly startTabEffect = effect(() => {
    const wanted = this.d.isOpen() ? this.d.startTab() : null;
    if (!wanted) return;
    untracked(() => {
      this.tab.set(wanted);
      this.d.startTab.set(null);
    });
  });
  private readonly i18n = inject(TranslationService);

  /** Every style with the words and the artwork as they are now, for the tiles; a style starts in its own colours */
  styleChoices = computed(() => this.styleIds.map((id) => (this.d.style()?.id === id ? this.d.style()! : newStyle(id, this.d.textSuggestion(), this.d.typed()))));
  teaserChoices = computed(() => this.styleChoices().filter((style) => this.teaserStyles.includes(style.id)));
  /**
   * What an empty field says, by what its text is for: on a catalog print what belongs there, on a customer's own
   * photo an example. The examples also show faint on the print where nothing is typed. Never saved or printed
   */
  private readonly roles: SlotRole[] = ['artist', 'surname', 'word', 'name', 'title', 'year', 'yearPlace', 'number', 'medium', 'note'];
  private readonly examples = Object.fromEntries(this.roles.map((role) => [role, this.i18n.t(`design.slotExample.${role}`)]));
  placeholders = computed<Record<string, string>>(() =>
    Object.fromEntries(this.roles.map((role) => [role, this.d.textSuggestion() ? this.i18n.t(`design.slot.${role}`) : this.i18n.t('design.eg', { text: this.examples[role] })])),
  );
  /** A catalog print comes with its texts; a customer's own photo shows where theirs will go */
  printExamples = computed(() => (this.d.textSuggestion() ? undefined : this.examples));
  private hintsFor(id: StyleId): string[] | undefined {
    const examples = this.printExamples();
    return examples && styleSlots(id).map((slot) => examples[slot.role] ?? '');
  }
  teaserHints = (id: StyleId) => this.hintsFor(id);
  readonly styleName = styleName;

  /** A save was refused for a text longer than its style takes: the text tab shows which */
  private readonly toast = inject(ToastService);
  private readonly textRefusedEffect = effect(() => {
    if (!this.d.textRefused()) return;
    untracked(() => {
      this.tab.set('text');
      this.toast.error('design.textTooLong');
    });
  });

  /** A style picked (null: Origineel), as it starts: in its own colours, with the words typed so far */
  pickStyle(id: StyleId | null) {
    this.d.pickStyle(id ? newStyle(id, this.d.textSuggestion(), this.d.typed()) : null);
  }

  /** The visible sheet a style is laid out on; the same while the artwork is dragged or zoomed, so nothing is set again */
  private readonly styleSheet = computed(() => ({ w: this.d.geometry().opening.w, h: this.d.geometry().opening.h }), { equal: (a, b) => a.w === b.w && a.h === b.h });
  styleUnits = computed(() => ({ w: this.styleSheet().w * STYLE_UNITS_PER_CM, h: this.styleSheet().h * STYLE_UNITS_PER_CM }));
  /** The style's shapes on screen, in the SVG's units */
  styled = computed(() => {
    const style = this.d.style();
    return style ? styleParts(style, this.styleSheet().w, this.styleSheet().h, STYLE_UNITS_PER_CM) : null;
  });
  /**
   * The style's text on screen, once its fonts are there (it is measured with them, so it never jumps when they
   * arrive); a customer's own photo shows hints where nothing is typed yet
   */
  styleText = computed(() => {
    const style = this.d.style();
    if (!style || !this.d.isOpen() || !styleFontsReady(style.id)) return [];
    return styleRuns(style, this.styleSheet().w, this.styleSheet().h, STYLE_UNITS_PER_CM, this.hintsFor(style.id));
  });

  /** Text that the artwork lies over, and the rest */
  styleTextUnder = computed(() => this.styleText().filter((run) => run.under));
  styleTextOver = computed(() => this.styleText().filter((run) => !run.under));

  onImageLoad(event: Event) {
    const image = event.target as HTMLImageElement;
    if (image.naturalWidth && image.naturalHeight) this.d.loadedImage.set({ url: this.d.imageUrl(), ratio: image.naturalWidth / image.naturalHeight });
  }

  /**
   * In frame, the sheet around the artwork shows as ivory mat board, the tile at its real size (the saved design
   * draws the same); the Paper view keeps it white paper
   */
  readonly sheetImage = `url(${SHEET_IN_FRAME_URL})`;
  /** A white border shows In frame as mat board lying on the sheet, with the white paper inside it */
  hasWhiteBorder = computed(() => this.d.whiteBorder().xCm > 0 || this.d.whiteBorder().yCm > 0);
  sheetTile = computed(() => `${+((SHEET_TILE_CM / this.d.geometry().paper.w) * 100).toFixed(4)}% auto`);
  openingTile = computed(() => `${+((SHEET_TILE_CM / Math.max(0.01, this.d.geometry().opening.w)) * 100).toFixed(4)}% auto`);
  /** Guides: the print's size and, without a style, its white border, e.g. "Print 13 × 18 cm · witte rand 1,25 cm" */
  sizeChip = computed(() => {
    const [size, border] = [this.d.effectiveSize(), this.d.whiteBorder()];
    const cm = (value: number) => `${parseFloat(value.toFixed(2))}`.replace('.', ',');
    const edge = border.xCm === border.yCm ? cm(border.xCm) : `${cm(border.xCm)} × ${cm(border.yCm)}`;
    const print = `${this.i18n.t('design.printChip')} ${size.val1} × ${size.val2} cm`;
    return this.hasWhiteBorder() && !this.d.style() ? `${print} · ${this.i18n.t('design.borderChip')} ${edge} cm` : print;
  });
  /** Guides: the sheet less the mat's opening, as a clip path */
  matHole = computed(() => {
    const { paper, opening } = this.d.geometry();
    const [l, t, r, b] = [opening.x - paper.x, opening.y - paper.y, opening.x - paper.x + opening.w, opening.y - paper.y + opening.h].map((v, i) => `${(v / (i % 2 ? paper.h : paper.w)) * 100}%`);
    return `polygon(evenodd, 0 0, 100% 0, 100% 100%, 0 100%, 0 0, ${l} ${t}, ${r} ${t}, ${r} ${b}, ${l} ${b}, ${l} ${t})`;
  });
  paperBox = computed(() => cssBox(within(this.d.geometry().paper, { x: 0, y: 0, w: this.d.geometry().width, h: this.d.geometry().height })));
  openingBox = computed(() => cssBox(within(this.d.geometry().opening, this.d.geometry().paper)));
  windowBox = computed(() => clipCss(this.d.geometry(), this.d.geometry().paper));
  pictureBox = computed(() => cssBox(within(this.d.geometry().picture, this.d.geometry().clip)));
  imageBox = computed(() => cssBox(imageAround(this.d.geometry().source)));

  // Rendered at body level, above the header, cookie banner and anything else on the page: the product
  // page wraps the sidebar in its own stacking context, which would keep the overlay underneath them
  private readonly host = inject(ElementRef<HTMLElement>).nativeElement;
  private readonly moveToBody = afterNextRender(() => this.document.body.appendChild(this.host));

  private readonly removeOnDestroy = inject(DestroyRef).onDestroy(() => this.host.remove());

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

  onWheel(event: WheelEvent) {
    event.preventDefault();
    this.d.zoomBy(event.deltaY > 0 ? -0.05 : 0.05);
  }

  /** The placing area on screen, in px: what a pan is a fraction of */
  private artAreaOnScreen(): { w: number; h: number } | null {
    const paper = this.viewportRef()?.nativeElement.getBoundingClientRect();
    if (!paper?.width || !paper.height) return null;
    const { area, paper: sheet } = this.d.geometry();
    return { w: (paper.width * area.w) / sheet.w, h: (paper.height * area.h) / sheet.h };
  }

  /**
   * Wheel, drag and pinch on the sheet are listened to outside Angular's zone: a pointer that only passes over the
   * print costs the page nothing, and a drag redraws the editor through the signals it writes
   */
  private readonly zone = inject(NgZone);
  private readonly listenToSheet = afterNextRender(() => {
    const sheet = this.viewportRef()?.nativeElement;
    if (!sheet) return;
    this.zone.runOutsideAngular(() => {
      sheet.addEventListener('wheel', (event) => this.onWheel(event), { passive: false });
      sheet.addEventListener('pointerdown', (event) => (this.onPointerDown(event), this.onMultiPointerDown(event)));
      sheet.addEventListener('pointermove', (event) => (this.onPointerMove(event), this.onMultiPointerMove(event)));
      for (const end of ['pointerup', 'pointercancel'] as const) sheet.addEventListener(end, (event) => (this.onPointerUp(event), this.onMultiPointerUp(event)));
    });
  });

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
    this.dragStartPanX = this.d.panX();
    this.dragStartPanY = this.d.panY();
    (event.target as HTMLElement).setPointerCapture(event.pointerId);
  }

  onPointerMove(event: PointerEvent) {
    if (!this.isDragging() || event.pointerId !== this.pointerId) return;
    const panX = this.dragStartPanX + (event.clientX - this.dragStartX) / this.dragArea.w;
    const panY = this.dragStartPanY + (event.clientY - this.dragStartY) / this.dragArea.h;

    this.d.panX.set(panX);
    this.d.panY.set(panY);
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
      this.pinchStartScale = this.d.scale();
    }
  }

  onMultiPointerMove(event: PointerEvent) {
    const idx = this.activeTouches.findIndex((t) => t.pointerId === event.pointerId);
    if (idx >= 0) this.activeTouches[idx] = event;
    if (this.activeTouches.length === 2) {
      const dist = this.getTouchDist();
      const newScale = this.pinchStartScale * (dist / this.pinchStartDist);
      this.d.scale.set(clampScale(newScale, this.d.fitMode()));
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
    this.d.panX.update((x) => x + dx / area.w);
    this.d.panY.update((y) => y + dy / area.h);
  }

  // Keyboard shortcuts
  @HostListener('document:keydown', ['$event'])
  onKeyDown(event: KeyboardEvent) {
    if (!this.d.isOpen()) return;
    if (event.target instanceof HTMLInputElement || event.target instanceof HTMLTextAreaElement) return;
    // The editing keys rest while the dialog or the room is up
    if ((this.d.showDiscardConfirm() || this.d.view() === 'room') && event.key !== 'Escape') return;

    switch (event.key) {
      case 'Escape':
        if (this.d.showDiscardConfirm()) this.d.keepEditing();
        else this.d.close();
        break;
      case '+':
      case '=':
        event.preventDefault();
        this.d.zoomIn();
        break;
      case '-':
        event.preventDefault();
        this.d.zoomOut();
        break;
      case 'r':
      case 'R':
        this.d.toggleLandscape();
        break;
      case 'c':
      case 'C':
        this.d.centerImage();
        break;
      case '0':
        this.d.resetZoom();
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
