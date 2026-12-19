import { TranslatePipe } from '../../services/i18n/translate.pipe';
import { Component, ElementRef, PLATFORM_ID, Signal, computed, effect, inject, input, signal, viewChild } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { FrameOptionsByValue, frameMaskFor } from '../../shared/constants';
import { ArtworkImage, DESIGN_WIDTH_PX, DesignLayout, composeDesign, decodeImage, fitArtwork, loadArtwork, scaledCopy, loadCorsImage, loadSheetTexture } from '../../shared/design-composer';
import { loadStyleFonts } from '../../shared/design-styles';
import { ROOM_SCENES, RoomScene } from './rooms';
import { PrintOnWall, RoomCrop, RoomRenderer } from './room-renderer';
import { PreparingStateComponent } from '../shared/preparing-state/preparing-state.component';

/** Narrow screens get fewer rooms and a taller piece of each */
const PHONE_QUERY = '(max-width: 900px)';

/** The room tab of Preview & Design: the design hanging in a room, at real scale, with a strip of rooms to pick from */
@Component({
  imports: [TranslatePipe, PreparingStateComponent],
  selector: 'app-room-view',
  standalone: true,
  templateUrl: './room-view.component.html',
  styleUrl: './room-view.component.scss',
})
export class RoomViewComponent {
  // The print, as designed in Preview & Design
  imageUrl = input.required<string>();
  /** Frame option name as chosen on the product page; null for a rolled-up print, which shows in the frame we sell */
  frameName = input<string | null>(null);
  matIncluded = input(false);
  /** Crop / zoom / pan from Preview & Design */
  layout = input.required<DesignLayout>();
  /** Print size in cm as it hangs: the size chosen in Preview & Design, turned the way it is turned there */
  printSize = input<{ width: number; height: number } | null>(null);

  private readonly phone = isPlatformBrowser(inject(PLATFORM_ID)) && window.matchMedia(PHONE_QUERY).matches;

  /** Phones offer half the rooms, so the picker stays short */
  readonly rooms = this.phone ? ROOM_SCENES.slice(0, Math.ceil(ROOM_SCENES.length / 2)) : ROOM_SCENES;
  readonly room = signal<RoomScene>(this.rooms[0]);

  private readonly art = loaded<ArtworkImage>(() => loadArtwork(this.imageUrl()));
  /** Same frame as Preview & Design, for the print as it hangs (portrait or landscape) */
  private readonly frameMask = loaded(() => {
    const size = this.printSize();
    return size ? loadCorsImage(frameMaskFor(this.frameName(), size.width, size.height, this.matIncluded())) : null;
  });
  private readonly roomPhotos = new Map<string, Promise<ArtworkImage>>();
  private readonly roomPhoto = loaded<ArtworkImage>(() => this.photoOf(this.room()));

  /** Room the stage last finished drawing; until it matches, the preparing state shows */
  private readonly renderedRoom = signal<string | null>(null);
  readonly ready = computed(() => this.renderedRoom() === this.room().id);

  private readonly stage = viewChild<ElementRef<HTMLCanvasElement>>('stage');
  private readonly renderer = new RoomRenderer();
  private renderRun = 0;
  /** The mat board tile for the sheet around the artwork; undefined until fetched, null if it could not be */
  private readonly sheet = signal<HTMLImageElement | null | undefined>(undefined);

  /** The style whose fonts are loaded: the room waits for them, so its text never shows in a fallback font */
  private readonly fontsFor = signal<string | null>(null);

  constructor() {
    if (isPlatformBrowser(inject(PLATFORM_ID))) loadSheetTexture().then((sheet) => this.sheet.set(sheet));
    effect(() => {
      const id = this.layout().style?.id;
      // Only the style still chosen counts: a font that arrives late never takes its place
      if (id) loadStyleFonts(id).then(() => this.layout().style?.id === id && this.fontsFor.set(id));
    });
    effect(() => {
      const canvas = this.stage()?.nativeElement;
      const art = this.art();
      const frame = this.frameMask();
      const photo = this.roomPhoto();
      const size = this.printSize();
      const sheet = this.sheet();
      const style = this.layout().style;
      if (!canvas || !art || !frame || !photo || !size || sheet === undefined || (style && this.fontsFor() !== style.id)) return;

      const room = this.room();
      // A frame that grows outwards around the print hangs at its own outer size
      const frameOverlap = FrameOptionsByValue[this.frameName() ?? '']?.overlap;
      const reach = frameOverlap != null ? frameOverlap * Math.min(size.width, size.height) : 0;
      const layout = this.layout();
      const parts = { image: art, frame, sheet: sheet ?? undefined, width: size.width, height: size.height, matIncluded: this.matIncluded(), frameOverlap };
      const crop = this.crop(size);
      const onWall = { widthCm: size.width + 2 * reach, heightCm: size.height + 2 * reach };
      // The artwork and the room photo are scaled in the background first, then drawn at their own size
      const run = ++this.renderRun;
      Promise.all([
        fitArtwork(DESIGN_WIDTH_PX, parts, layout),
        photo instanceof ImageBitmap ? this.stagePhoto(room, photo, { design: photo, ...onWall }, crop) : null,
      ]).then(([fitted, stagePhoto]) => {
        // A newer render has started meanwhile; only the latest one draws
        if (run !== this.renderRun) return;
        const design = composeDesign(DESIGN_WIDTH_PX, fitted, layout);
        this.renderer.render(canvas, room, photo, { design, ...onWall }, crop, stagePhoto ?? undefined);
        this.renderedRoom.set(room.id);
      });
    });
  }

  /** Room photos scaled to the stage, per room and scale: a new size of the print mostly keeps the room's scale */
  private readonly stagePhotos = new Map<string, Promise<ImageBitmap | null>>();
  private stagePhoto(room: RoomScene, photo: ImageBitmap, print: PrintOnWall, crop: RoomCrop): Promise<ImageBitmap | null> {
    const { width, height } = this.renderer.stageScale(room, photo, print, crop);
    const key = `${room.id} ${width}x${height}`;
    let scaled = this.stagePhotos.get(key);
    if (!scaled) {
      scaled = scaledCopy(photo, width, height);
      this.stagePhotos.set(key, scaled);
    }
    return scaled;
  }

  /** Phones are tall: show a tall piece of the room for a tall print and a square one for a wide print, rather than a thin strip */
  private crop(size: { width: number; height: number }): RoomCrop {
    if (!this.phone) return {};
    return { aspect: size.height > size.width ? 4 / 5 : 1 };
  }

  /** Room photos are large; each is fetched and decoded (off the main thread) once and kept while the view is open */
  private photoOf(room: RoomScene): Promise<ArtworkImage> {
    let photo = this.roomPhotos.get(room.id);
    if (!photo) {
      // Served from blob storage with CORS, so the canvas stays readable for the light map
      photo = decodeImage(room.image);
      this.roomPhotos.set(room.id, photo);
    }
    return photo;
  }
}

/** The image a loader resolves to, as a signal; null while it loads, and again whenever the loader's inputs change */
function loaded<T = HTMLImageElement>(load: () => Promise<T> | null): Signal<T | null> {
  const image = signal<T | null>(null);
  let latest: Promise<T> | null = null;
  effect(() => {
    image.set(null);
    const pending = (latest = load());
    pending?.then(
      // A newer load may have started meanwhile; only the latest one counts
      (result) => latest === pending && image.set(result),
      () => {},
    );
  });
  return image.asReadonly();
}
