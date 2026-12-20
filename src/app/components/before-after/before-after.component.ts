import { afterNextRender, ChangeDetectionStrategy, Component, computed, DestroyRef, effect, ElementRef, inject, input, signal, untracked, viewChild } from '@angular/core';
import { BeforeAfterImage } from '../../upscaling/upscaling';

/** A label disappears once its side shows less than this, in % */
const LABEL_MIN = 12;
/** The one hint the first time the slider comes into view: out to 62 %, back to 38 %, home to 50 % */
const HINT_MS = 1600;
const HINT_REACH = 12;
/** A touch has to move this far, in px, before it counts as a drag (a vertical one is the page scrolling) */
const TOUCH_SLOP = 4;

/**
 * Two pictures of the same spot on top of each other: the "before" on top, cut off at the handle, the "after" underneath.
 * Drag anywhere on it, click to jump, or use the arrow keys on the handle. Rendered at 50 % on the server, so the first
 * paint needs no script; in the browser it sweeps once to show it can be moved, unless the visitor asked for less motion.
 */
@Component({
  selector: 'app-before-after',
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './before-after.component.html',
  styleUrl: './before-after.component.scss',
})
export class BeforeAfterComponent {
  readonly before = input.required<BeforeAfterImage>();
  readonly after = input.required<BeforeAfterImage>();
  readonly beforeLabel = input('');
  readonly afterLabel = input('');
  /** Read out for the handle, e.g. "Show more of your photo or of the upscaled photo" */
  readonly handleLabel = input('');
  /**
   * Read out for the handle's position: a text with {{before}} and {{after}} in it (the % of each side that shows),
   * filled in here, e.g. 'upscaling.slider.valueText' | t without params. Empty: just "50 %".
   */
  readonly valueText = input('');
  readonly sizes = input('100vw');
  /** The hero slider: both pictures load at once and first */
  readonly eager = input(false);
  /** The one sweep showing it can be moved; off for a slider that replaces one already seen */
  readonly hint = input(true);
  readonly ratio = input('4 / 3');
  /** The pictures' own size, so the box keeps its place before they load */
  readonly width = input(1440);
  readonly height = input(1080);

  /** How much of the "before" shows, 0 … 100 */
  readonly position = signal(50);
  readonly positionCss = computed(() => `${this.position()}%`);
  readonly valueNow = computed(() => Math.round(this.position()));
  readonly positionText = computed(() => {
    const now = this.valueNow();
    const text = this.valueText();
    return text ? text.replace(/{{before}}/g, String(now)).replace(/{{after}}/g, String(100 - now)) : `${now} %`;
  });
  readonly showBeforeLabel = computed(() => this.position() > LABEL_MIN);
  readonly showAfterLabel = computed(() => this.position() < 100 - LABEL_MIN);

  private readonly box = viewChild.required<ElementRef<HTMLElement>>('box');
  private readonly handle = viewChild.required<ElementRef<HTMLElement>>('handle');

  /** Once the visitor touches it, the hint never plays (or stops at once) */
  private touched = false;
  private hintFrame = 0;
  private observer?: IntersectionObserver;
  private drag?: { id: number; touch: boolean; startX: number; moved: boolean };

  constructor() {
    // Another example: back to the middle, without playing the hint again
    effect(() => {
      this.before();
      this.after();
      untracked(() => {
        this.stopHint();
        this.position.set(50);
      });
    });

    afterNextRender(() => {
      if (!this.hint() || window.matchMedia('(prefers-reduced-motion: reduce)').matches || typeof IntersectionObserver === 'undefined') return;
      this.observer = new IntersectionObserver(
        (entries) => {
          if (!entries.some((entry) => entry.isIntersecting)) return;
          this.observer?.disconnect();
          if (!this.touched) this.playHint();
        },
        { threshold: 0.6 },
      );
      this.observer.observe(this.box().nativeElement);
    });

    inject(DestroyRef).onDestroy(() => {
      this.observer?.disconnect();
      this.stopHint();
    });
  }

  onPointerDown(event: PointerEvent) {
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    this.interact();
    const box = this.box().nativeElement;
    box.setPointerCapture(event.pointerId);
    const touch = event.pointerType === 'touch';
    this.drag = { id: event.pointerId, touch, startX: event.clientX, moved: false };
    this.handle().nativeElement.focus({ preventScroll: true });
    // A mouse or pen jumps at once; a finger waits, it may be scrolling the page
    if (!touch) this.moveTo(event.clientX);
  }

  onPointerMove(event: PointerEvent) {
    const drag = this.drag;
    if (!drag || drag.id !== event.pointerId) return;
    if (drag.touch && !drag.moved && Math.abs(event.clientX - drag.startX) < TOUCH_SLOP) return;
    drag.moved = true;
    this.moveTo(event.clientX);
  }

  onPointerUp(event: PointerEvent) {
    const drag = this.drag;
    if (!drag || drag.id !== event.pointerId) return;
    // A tap jumps there
    if (drag.touch && !drag.moved) this.moveTo(event.clientX);
    this.drag = undefined;
  }

  onPointerCancel() {
    this.drag = undefined;
  }

  onKeyDown(event: KeyboardEvent) {
    const step = event.shiftKey ? 10 : 2;
    const now = this.position();
    const next =
      event.key === 'ArrowLeft' || event.key === 'ArrowDown' ? now - step
      : event.key === 'ArrowRight' || event.key === 'ArrowUp' ? now + step
      : event.key === 'PageDown' ? now - 10
      : event.key === 'PageUp' ? now + 10
      : event.key === 'Home' ? 0
      : event.key === 'End' ? 100
      : null;
    if (next === null) return;
    this.interact();
    this.position.set(clamp(next));
    // A key pressed before the page was taken over is replayed afterwards, and a replayed event cannot be prevented
    try {
      event.preventDefault();
    } catch {
      /* the page may scroll this once */
    }
  }

  private moveTo(clientX: number) {
    const rect = this.box().nativeElement.getBoundingClientRect();
    if (rect.width) this.position.set(clamp(((clientX - rect.left) / rect.width) * 100));
  }

  private interact() {
    this.touched = true;
    this.observer?.disconnect();
    this.stopHint();
  }

  private playHint() {
    const start = performance.now();
    const frame = (now: number) => {
      const t = Math.min(1, (now - start) / HINT_MS);
      // Eased in and out over the whole sweep; the sine takes it 50 → 62 → 50 → 38 → 50
      const eased = (1 - Math.cos(Math.PI * t)) / 2;
      this.position.set(50 + HINT_REACH * Math.sin(2 * Math.PI * eased));
      this.hintFrame = t < 1 ? requestAnimationFrame(frame) : 0;
    };
    this.hintFrame = requestAnimationFrame(frame);
  }

  private stopHint() {
    if (!this.hintFrame) return;
    cancelAnimationFrame(this.hintFrame);
    this.hintFrame = 0;
    this.position.set(50);
  }
}

function clamp(value: number): number {
  return Math.max(0, Math.min(100, value));
}
