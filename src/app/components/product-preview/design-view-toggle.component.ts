import { ChangeDetectionStrategy, Component, HostListener, computed, inject, signal } from '@angular/core';
import { DOCUMENT } from '@angular/common';
import { TranslatePipe } from '../../services/i18n/translate.pipe';
import { FrameOptionsByValue, PreviewFrameNames } from '../../shared/constants';
import { DesignSessionDirective } from './design-session.directive';

/**
 * How the print is looked at in the editor: the bare sheet, in its frame, or in a room. In frame carries the ring of
 * frames to try the print in. The view and the frame are the session's; the ring opening and folding is kept here.
 */
@Component({
  selector: 'app-design-view-toggle',
  imports: [TranslatePipe],
  templateUrl: './design-view-toggle.component.html',
  styleUrl: './design-view-toggle.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { role: 'group' },
})
export class DesignViewToggleComponent {
  readonly d = inject(DesignSessionDirective);

  /** Frames the print can be tried in, from the swatches under In frame */
  readonly previewFrames = PreviewFrameNames.map((name) => FrameOptionsByValue[name]).filter((frame) => !!frame);
  /** The shown frame, as a one-item list so its sample next to In frame is made anew (and pops in) on every change */
  shownFrameInfo = computed(() => {
    const frame = FrameOptionsByValue[this.d.shownFrame()];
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
    this.d.view.set('framed');
    // First tap opens the ring, the next folds it
    if (this.touchOnly) this.ringOpen.update((open) => !open);
  }

  @HostListener('document:pointerdown', ['$event'])
  onPointerDownAnywhere(event: PointerEvent) {
    if (this.ringOpen() && !(event.target as Element | null)?.closest?.('.frame-pick')) this.ringOpen.set(false);
  }
}
