import { TranslatePipe } from '../../services/i18n/translate.pipe';
import { Component, computed, effect, ElementRef, input, output, signal, untracked, viewChild } from '@angular/core';
import { IconComponent } from '../shared/icon/icon.component';

export interface GalleryImage {
  id: number;
  url: string;
  /** The same image at full size (2400 px): shown at once on big screens, and on phones as soon as it has loaded */
  full?: string;
  /** A close-up crop of the artwork, labelled as such */
  isDetail?: boolean;
}

/** Once closed, the zoom note stays a small label for the rest of the visit, until the label is tapped */
const noteClosed = signal(false);

@Component({
  selector: 'app-image-gallery-modal',
  standalone: true,
  imports: [IconComponent, TranslatePipe],
  templateUrl: './image-gallery-modal.component.html',
  styleUrls: ['./image-gallery-modal.component.scss'],
  host: { '(document:keydown)': 'onSelectedImageKeyDown($event)' },
})
export class ImageGalleryModalComponent {
  isShowModal = input<boolean>(false);
  images = input<GalleryImage[]>([]);
  startIndex = input<number>(0);
  onClose = output<void>();

  currentIndex = signal(0);
  private thumbs = viewChild<ElementRef<HTMLElement>>('thumbs');
  private touchStart?: { x: number; y: number };

  constructor() {
    // Keep the current thumbnail in view when the strip is wider than the screen
    // From tablets up the thumbnails stand in a column on the left; on phones they run in a row underneath
    effect(() => {
      const index = this.currentIndex();
      const column = typeof window !== 'undefined' && window.matchMedia('(min-width: 768px)').matches;
      this.thumbs()?.nativeElement.querySelector(`[data-thumb="${index}"]`)?.scrollIntoView(
        column ? { block: 'center', inline: 'nearest', behavior: 'smooth' } : { inline: 'center', block: 'nearest', behavior: 'smooth' });
    });

    // Phones open on the 1200 px image and get the full size behind it, ready before anyone zooms in
    effect(() => {
      const full = this.isShowModal() ? this.images()[this.currentIndex()]?.full : undefined;
      if (!full || this.wideScreen || typeof Image === 'undefined' || untracked(this.loaded).has(full)) return;
      const image = new Image();
      image.onload = () => this.loaded.update((urls) => new Set(urls).add(full));
      image.src = full;
    });

    // A pinch zooms the whole page: follow it, so the note stays in view at its own size
    effect((onCleanup) => {
      const viewport = typeof window !== 'undefined' ? window.visualViewport : null;
      if (!this.isShowModal() || !viewport) return;
      const follow = () =>
        this.pinch.set(viewport.scale > 1.05
          ? { scale: viewport.scale, left: viewport.offsetLeft, top: viewport.offsetTop, width: viewport.width, height: viewport.height }
          : undefined);
      viewport.addEventListener('resize', follow);
      viewport.addEventListener('scroll', follow);
      onCleanup(() => {
        viewport.removeEventListener('resize', follow);
        viewport.removeEventListener('scroll', follow);
        this.pinch.set(undefined);
      });
    });
  }

  /** Screens with more device pixels across than the 1200 px image (desktops, retina, tablets) get the full size */
  private readonly wideScreen = typeof window !== 'undefined' && window.innerWidth * window.devicePixelRatio > 1300;

  /** Full-size images that have finished loading */
  private loaded = signal<ReadonlySet<string>>(new Set());

  srcFor(image: GalleryImage): string {
    return image.full && (this.wideScreen || this.isZoomed() || this.loaded().has(image.full)) ? image.full : image.url;
  }

  /** What is on screen after pinching in, in page pixels */
  private pinch = signal<{ scale: number; left: number; top: number; width: number; height: number } | undefined>(undefined);

  /** Prints get a note when zoomed in; close-ups and plain photos do not */
  hasZoomNote = computed(() => {
    const image = this.images()[this.currentIndex()];
    return !!image?.full && !image.isDetail;
  });

  /** Zoomed in by tap, click or pinch: the note says the print itself holds more than this picture */
  zoomNoteOn = computed(() => this.hasZoomNote() && (this.isZoomed() || !!this.pinch()));

  noteClosed = noteClosed.asReadonly();

  closeNote(event: Event) {
    event.stopPropagation();
    noteClosed.set(true);
  }

  openNote(event: Event) {
    event.stopPropagation();
    noteClosed.set(false);
  }

  /** Pinched in, the note's layer covers exactly what is on screen, scaled back to its normal size */
  zoomNoteStyle = computed(() => {
    const pinch = this.pinch();
    if (!pinch) return null;
    return {
      position: 'fixed',
      inset: '0 auto auto 0',
      width: `${pinch.width * pinch.scale}px`,
      height: `${pinch.height * pinch.scale}px`,
      transformOrigin: '0 0',
      transform: `translate(${pinch.left}px, ${pinch.top}px) scale(${1 / pinch.scale})`,
    };
  });

  // Zoom state
  isZoomed = signal(false);
  mouseX = signal(50);
  mouseY = signal(50);

  zoomTransform = computed(() => {
    if (!this.isZoomed()) return 'scale(1)';
    const x = this.mouseX();
    const y = this.mouseY();
    return `scale(1.5) translate(${50 - x}%, ${50 - y}%)`;
  });

  toggleZoom(event: MouseEvent) {
    event.stopPropagation();
    if (this.isZoomed()) {
      this.isZoomed.set(false);
    } else {
      this.isZoomed.set(true);
      this.updateMousePosition(event);
    }
  }

  onZoomMouseMove(event: MouseEvent) {
    if (!this.isZoomed()) return;
    this.updateMousePosition(event);
  }

  // On touch screens a horizontal swipe changes the image; while zoomed, dragging moves around the image
  onTouchStart(event: TouchEvent) {
    const touch = event.touches[0];
    this.touchStart = event.touches.length === 1 ? { x: touch.clientX, y: touch.clientY } : undefined;
  }

  onTouchMove(event: TouchEvent) {
    if (!this.isZoomed() || event.touches.length !== 1) return;
    this.updateMousePosition(event.touches[0], event.currentTarget as HTMLElement);
  }

  onTouchEnd(event: TouchEvent) {
    const start = this.touchStart;
    this.touchStart = undefined;
    if (!start || this.isZoomed()) return;
    const touch = event.changedTouches[0];
    const dx = touch.clientX - start.x;
    if (Math.abs(dx) < 50 || Math.abs(dx) < Math.abs(touch.clientY - start.y)) return;
    if (dx < 0) this.nextSelectedImage();
    else this.prevSelectedImage();
  }

  private updateMousePosition(event: MouseEvent | Touch, target = (event as MouseEvent).currentTarget as HTMLElement) {
    const rect = target.getBoundingClientRect();
    const x = ((event.clientX - rect.left) / rect.width) * 100;
    const y = ((event.clientY - rect.top) / rect.height) * 100;
    this.mouseX.set(Math.max(0, Math.min(100, x)));
    this.mouseY.set(Math.max(0, Math.min(100, y)));
  }

  resetZoom() {
    this.isZoomed.set(false);
    this.mouseX.set(50);
    this.mouseY.set(50);
  }

  ngOnChanges() {
    if (this.isShowModal()) {
      this.currentIndex.set(this.startIndex());
      this.resetZoom();
    }
  }

  selectImage(index: number) {
    this.currentIndex.set(index);
    this.resetZoom();
  }

  prevSelectedImage() {
    const current = this.currentIndex();
    if (current > 0) {
      this.currentIndex.set(current - 1);
    } else {
      this.currentIndex.set(this.images().length - 1);
    }
  }

  nextSelectedImage() {
    const current = this.currentIndex();
    if (current < this.images().length - 1) {
      this.currentIndex.set(current + 1);
    } else {
      this.currentIndex.set(0);
    }
  }

  closeModal() {
    this.onClose.emit();
  }

  onBackdropClick(event: Event) {
    if (event.target === event.currentTarget) {
      this.closeModal();
    }
  }

  onSelectedImageKeyDown(event: KeyboardEvent) {
    if (!this.isShowModal()) return;
    if (event.key === 'Escape') {
      if (this.isZoomed()) {
        this.resetZoom();
      } else {
        this.closeModal();
      }
    } else if (event.key === 'ArrowRight' || event.key === 'ArrowDown') {
      // Up and down follow the thumbnail column on tablets and desktops
      event.preventDefault();
      this.nextSelectedImage();
      this.resetZoom();
    } else if (event.key === 'ArrowLeft' || event.key === 'ArrowUp') {
      event.preventDefault();
      this.prevSelectedImage();
      this.resetZoom();
    }
  }
}
