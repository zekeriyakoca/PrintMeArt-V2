/** The app's renderers create their scratch canvases through the DOM; in Node they get @napi-rs/canvas ones */
import { createCanvas } from '@napi-rs/canvas';

(globalThis as { document?: unknown }).document ??= { createElement: () => createCanvas(1, 1) };
