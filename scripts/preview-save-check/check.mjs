// Preview & Design: is the saved design the design on screen? (see README.md)
// node check.mjs [baseUrl] [caseFilter]
import { chromium } from 'playwright';
import fs from 'node:fs';
import path from 'node:path';

const BASE = process.argv[2] || 'http://localhost:4321';
const ONLY = process.argv[3];
const OUT = new URL('./out/', import.meta.url).pathname;
const CATALOG = '/en/products/490-a-windmill-on-a-polder-waterway-known-as-in-the-month-of-july';
const CUSTOM = '/en/your-design';
const VIEWPORTS = {
  desktop: { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 },
  phone: { viewport: { width: 390, height: 844 }, deviceScaleFactor: 3 },
};
/** Uploads are answered here and never reach storage */
const FAKE_HOST = 'https://preview-save-check.invalid';

// What counts as the same picture: no shift, the same shape, and no more than resampling noise (a painting scaled by the
// browser and by the canvas differs by a mean of 1-3; a real difference, like a crop, measured 8 and up with 4%+ of pixels far off)
const LIMITS = { meanDiff: 4, offBy: 0.01, aspect: 0.004 };

fs.mkdirSync(OUT, { recursive: true });

// ---- The cases -----------------------------------------------------------------------------------------------------
// Steps act on the page like a customer; `check` saves and compares the saved PNG with the print on screen.
const FRAME = 'Natural Oak';
const cases = [
  // Catalog product, desktop, the bare sheet
  { id: 'catalog-paper-13x18-default', steps: [['open'], ['check']] },
  { id: 'catalog-paper-13x18-contain', steps: [['open'], ['fit', 'contain'], ['check']] },
  { id: 'catalog-contain-drag-no-jump', steps: [['open'], ['fit', 'contain'], ['noJump'], ['check']] },
  { id: 'custom-contain-drag-no-jump', page: 'custom', upload: 'landscape', steps: [['noJump'], ['check']] },
  { id: 'catalog-paper-13x18-contain-zoom80', steps: [['open'], ['fit', 'contain'], ['zoom', 0.8], ['pan', 0.1, -0.06], ['check']] },
  { id: 'catalog-paper-13x18-free-pan', steps: [['open'], ['fit', 'free'], ['pan', 0.18, 0.11], ['check']] },
  { id: 'catalog-paper-13x18-cover-zoom140-pan', steps: [['open'], ['zoom', 1.4], ['pan', -0.12, 0.2], ['check']] },
  { id: 'catalog-paper-13x18-cover-zoom85', steps: [['open'], ['zoom', 0.85], ['check']] },
  { id: 'catalog-paper-13x18-wheel-keys', steps: [['open'], ['wheel', -3], ['keys', 'ArrowLeft', 4], ['keys', 'ArrowDown', 3], ['check']] },
  { id: 'catalog-paper-40x60-border-slim-zoom-pan', steps: [['size', '40x60'], ['open'], ['border', 'slim'], ['zoom', 1.3], ['pan', 0.1, 0.1], ['check']] },
  { id: 'catalog-paper-40x60-border-3cm-contain', steps: [['size', '40x60'], ['open'], ['border', 3], ['fit', 'contain'], ['check']] },
  { id: 'catalog-paper-40x60-border-gallery-free', steps: [['size', '40x60'], ['open'], ['border', 'gallery'], ['fit', 'free'], ['pan', -0.2, 0.05], ['check']] },
  { id: 'catalog-paper-13x18-turned-90', steps: [['open'], ['rotate'], ['check']] },
  { id: 'catalog-paper-13x18-turned-90-zoom-pan-border', steps: [['open'], ['rotate'], ['border', 'slim'], ['zoom', 1.25], ['pan', 0.1, -0.05], ['check']] },
  { id: 'catalog-paper-frame-chosen', steps: [['frame', FRAME], ['size', '30x40'], ['open'], ['zoom', 1.2], ['pan', 0.05, 0.1], ['check']] },
  { id: 'catalog-paper-frame-and-mat-chosen', steps: [['frame', FRAME], ['mat', true], ['size', '30x40'], ['open'], ['check']] },
  // In its frame
  { id: 'catalog-framed-30x40', steps: [['frame', FRAME], ['size', '30x40'], ['open'], ['view', 'framed'], ['check']] },
  { id: 'catalog-framed-30x40-zoom-pan', steps: [['frame', FRAME], ['size', '30x40'], ['open'], ['view', 'framed'], ['zoom', 1.5], ['pan', 0.15, -0.1], ['check']] },
  { id: 'catalog-framed-30x40-mat', steps: [['frame', FRAME], ['mat', true], ['size', '30x40'], ['open'], ['view', 'framed'], ['check']] },
  { id: 'catalog-framed-30x40-mat-border-free-pan', steps: [['frame', FRAME], ['mat', true], ['size', '30x40'], ['open'], ['view', 'framed'], ['border', 'slim'], ['fit', 'free'], ['pan', 0.1, 0.08], ['check']] },
  { id: 'catalog-framed-50x70-turned-contain', steps: [['frame', FRAME], ['size', '50x70'], ['open'], ['view', 'framed'], ['rotate'], ['fit', 'contain'], ['check']] },
  { id: 'catalog-framed-rolled-up-13x18', steps: [['open'], ['view', 'framed'], ['check']] },
  // From the room: the frame as the editor shows it
  { id: 'catalog-room-save', steps: [['frame', FRAME], ['size', '30x40'], ['open'], ['zoom', 1.3], ['pan', 0.1, 0.1], ['view', 'framed'], ['shot'], ['view', 'room'], ['save'], ['compare']] },
  { id: 'catalog-room-save-turned', steps: [['frame', FRAME], ['size', '30x40'], ['open'], ['rotate'], ['view', 'framed'], ['shot'], ['view', 'room'], ['save'], ['compare']] },
  // Close, open again, save
  { id: 'catalog-reopen-after-save', steps: [['open'], ['zoom', 1.3], ['pan', 0.1, 0.15], ['check'], ['open'], ['expectSaved', true], ['shot'], ['compare'], ['pan', -0.2, -0.1], ['expectSaved', false], ['check']] },
  { id: 'catalog-reopen-after-discard', steps: [['open'], ['zoom', 1.3], ['pan', 0.1, 0.15], ['check'], ['open'], ['fit', 'contain'], ['border', 'slim'], ['close', 'discard'], ['expectDesign', true], ['open'], ['expectSaved', true], ['shot'], ['compare']] },
  { id: 'catalog-saved-paper-then-framed', steps: [['open'], ['check'], ['open'], ['view', 'framed'], ['expectSaved', true], ['shot'], ['compare']] },
  // Size changed after saving
  { id: 'catalog-size-change-in-editor-after-save', steps: [['open'], ['zoom', 1.3], ['pan', 0.1, 0.15], ['check'], ['open'], ['size', '40x60'], ['pan', 0.05, 0.05], ['check']] },
  { id: 'catalog-size-there-and-back-in-editor', steps: [['open'], ['zoom', 1.3], ['pan', 0.1, 0.15], ['check'], ['open'], ['size', '40x60'], ['size', '13x18'], ['expectSaved', true], ['shot'], ['compare'], ['close'], ['expectDesign', true]] },
  { id: 'catalog-size-change-on-page-keep-design', steps: [['open'], ['zoom', 1.3], ['pan', 0.1, 0.15], ['check'], ['size', '40x60'], ['savedChanged', 'keep'], ['expectDesign', true], ['open'], ['expectSaved', true], ['shot'], ['compare']] },
  { id: 'catalog-size-change-on-page-new-design', steps: [['open'], ['zoom', 1.3], ['pan', 0.1, 0.15], ['check'], ['size', '40x60'], ['savedChanged', 'change'], ['expectDesign', false], ['open'], ['expectSaved', false], ['check']] },

  // Phone: the options sheet folds and the print changes size under the pan
  { id: 'phone-catalog-paper-zoom-pan-fold', device: 'phone', steps: [['open'], ['zoom', 1.4], ['pan', 0.15, 0.2], ['fold'], ['check']] },
  { id: 'phone-catalog-paper-fold-pan-unfold', device: 'phone', steps: [['open'], ['fold'], ['fit', 'free'], ['pan', 0.2, -0.1], ['fold'], ['check']] },
  { id: 'phone-catalog-paper-border-contain', device: 'phone', steps: [['size', '40x60'], ['open'], ['border', 'classic'], ['fit', 'contain'], ['zoom', 0.8], ['fold'], ['check']] },
  { id: 'phone-catalog-framed-mat-fold', device: 'phone', steps: [['frame', FRAME], ['mat', true], ['size', '30x40'], ['open'], ['view', 'framed'], ['fit', 'free'], ['pan', 0.1, 0.1], ['fold'], ['check']] },
  { id: 'phone-catalog-room-save', device: 'phone', steps: [['frame', FRAME], ['size', '30x40'], ['open'], ['zoom', 1.3], ['pan', 0.1, 0.1], ['view', 'framed'], ['fold'], ['shot'], ['fold'], ['view', 'room'], ['save'], ['compare']] },

  // The customer's own photo
  { id: 'custom-landscape-default', page: 'custom', upload: 'landscape', steps: [['check']] },
  { id: 'custom-landscape-contain-zoom80-border', page: 'custom', upload: 'landscape', steps: [['fit', 'contain'], ['zoom', 0.8], ['border', 'slim'], ['check']] },
  { id: 'custom-landscape-free-pan-turned', page: 'custom', upload: 'landscape', steps: [['rotate'], ['fit', 'free'], ['pan', 0.1, 0.12], ['check']] },
  { id: 'custom-portrait-40x60-zoom-pan', page: 'custom', upload: 'portrait', steps: [['size', '40x60'], ['zoom', 1.6], ['pan', -0.2, 0.25], ['check']] },
  { id: 'custom-portrait-framed-mat', page: 'custom', upload: 'portrait', steps: [['close'], ['frame', FRAME], ['mat', true], ['size', '30x40'], ['open'], ['view', 'framed'], ['zoom', 1.1], ['check']] },
  { id: 'custom-square-contain-13x18', page: 'custom', upload: 'square', steps: [['fit', 'contain'], ['check']] },
  // Add to cart without saving: the design is rendered with the editor closed
  { id: 'custom-cart-without-saving', page: 'custom', upload: 'landscape', steps: [['close'], ['size', '40x60'], ['cart'], ['open'], ['shot'], ['compare']] },
  { id: 'custom-cart-after-edit-closed-unsaved', page: 'custom', upload: 'portrait', steps: [['fit', 'contain'], ['border', 'slim'], ['close', 'discard'], ['cart'], ['open'], ['shot'], ['compare']] },
  { id: 'custom-cart-framed-never-saved', page: 'custom', upload: 'portrait', steps: [['close'], ['frame', FRAME], ['size', '30x40'], ['cart'], ['open'], ['shot'], ['compare']] },
  // A saved design goes to the cart as saved, also after a change that was taken back
  { id: 'custom-cart-keeps-saved-design', page: 'custom', upload: 'landscape', steps: [['zoom', 1.4], ['pan', 0.2, 0.1], ['check'], ['open'], ['border', 'slim'], ['border', 'none'], ['close'], ['expectDesign', true], ['cartUsesSaved']] },
  { id: 'phone-custom-portrait-zoom-pan-fold', device: 'phone', page: 'custom', upload: 'portrait', steps: [['zoom', 1.5], ['pan', 0.2, 0.2], ['fold'], ['check']] },
  { id: 'phone-custom-landscape-border-fold-unfold', device: 'phone', page: 'custom', upload: 'landscape', steps: [['border', 'slim'], ['fit', 'free'], ['fold'], ['pan', 0.15, 0.1], ['fold'], ['check']] },
];

// ---- Browser -------------------------------------------------------------------------------------------------------
// The APIs and blob storage only allow the live site and :4000 / :4200; a check on another port runs without CORS
const browser = await chromium.launch({ channel: 'chrome', args: ['--disable-web-security'] });

/** A blank page that makes the test photos and compares pictures */
const lab = await (await browser.newContext()).newPage();
await lab.goto('about:blank');

/** Smooth colours with a numbered grid: a shift, a zoom or a crop shows at once */
async function testPhoto(width, height) {
  const dataUrl = await lab.evaluate(
    ([w, h]) => {
      const c = document.createElement('canvas');
      c.width = w;
      c.height = h;
      const g = c.getContext('2d');
      const bg = g.createLinearGradient(0, 0, w, h);
      bg.addColorStop(0, '#1d4e89');
      bg.addColorStop(0.5, '#f2a65a');
      bg.addColorStop(1, '#7a2e39');
      g.fillStyle = bg;
      g.fillRect(0, 0, w, h);
      const cell = 200;
      g.font = 'bold 64px sans-serif';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      for (let y = 0, row = 0; y < h; y += cell, row++) {
        for (let x = 0, col = 0; x < w; x += cell, col++) {
          g.fillStyle = `hsla(${(row * 47 + col * 83) % 360}, 70%, ${35 + ((row + col) % 3) * 15}%, 0.55)`;
          g.beginPath();
          g.arc(x + cell / 2, y + cell / 2, cell * 0.36, 0, Math.PI * 2);
          g.fill();
          g.fillStyle = 'rgba(255,255,255,0.9)';
          g.fillText(`${String.fromCharCode(65 + row)}${col + 1}`, x + cell / 2, y + cell / 2);
        }
      }
      // A frame at the very edge: a crop that should not be there cuts it
      g.lineWidth = 24;
      g.strokeStyle = '#111';
      g.strokeRect(12, 12, w - 24, h - 24);
      return c.toDataURL('image/jpeg', 0.92);
    },
    [width, height],
  );
  return Buffer.from(dataUrl.split(',')[1], 'base64');
}

const PHOTOS = {
  landscape: await testPhoto(1800, 1200),
  portrait: await testPhoto(1200, 1700),
  square: await testPhoto(1400, 1400),
};
for (const [name, bytes] of Object.entries(PHOTOS)) fs.writeFileSync(path.join(OUT, `photo-${name}.jpg`), bytes);

/**
 * Both pictures at the same small size, then: the mean difference per channel (0-255), the share of pixels far off,
 * the shift (in % of the width) at which they match best, and how far their shapes are apart
 */
async function compare(screen, saved) {
  return lab.evaluate(
    async ([screenB64, crop, savedB64]) => {
      const bitmap = async (b64) => createImageBitmap(await (await fetch('data:image/png;base64,' + b64)).blob());
      const [a, b] = [await bitmap(screenB64), await bitmap(savedB64)];
      const W = 400;
      const H = Math.round((W * b.height) / b.width);
      const pixels = (source, sx, sy, sw, sh) => {
        // Halved step by step: one big step down would alias
        let w = sw;
        let h = sh;
        let canvas = new OffscreenCanvas(Math.round(w), Math.round(h));
        let g = canvas.getContext('2d');
        g.imageSmoothingQuality = 'high';
        g.drawImage(source, sx, sy, sw, sh, 0, 0, canvas.width, canvas.height);
        while (w / 2 >= W) {
          w /= 2;
          h /= 2;
          const next = new OffscreenCanvas(Math.round(w), Math.round(h));
          g = next.getContext('2d');
          g.imageSmoothingQuality = 'high';
          g.drawImage(canvas, 0, 0, next.width, next.height);
          canvas = next;
        }
        const out = new OffscreenCanvas(W, H);
        g = out.getContext('2d', { willReadFrequently: true });
        g.imageSmoothingQuality = 'high';
        g.drawImage(canvas, 0, 0, W, H);
        return g.getImageData(0, 0, W, H).data;
      };
      const pa = pixels(a, crop.x, crop.y, crop.w, crop.h);
      const pb = pixels(b, 0, 0, b.width, b.height);
      const diffAt = (dx, dy, margin) => {
        let sum = 0;
        let far = 0;
        let n = 0;
        for (let y = margin; y < H - margin; y++) {
          for (let x = margin; x < W - margin; x++) {
            const i = (y * W + x) * 4;
            const j = ((y + dy) * W + x + dx) * 4;
            const d = (Math.abs(pa[i] - pb[j]) + Math.abs(pa[i + 1] - pb[j + 1]) + Math.abs(pa[i + 2] - pb[j + 2])) / 3;
            sum += d;
            if (d > 40) far++;
            n++;
          }
        }
        return { mean: sum / n, far: far / n };
      };
      const whole = diffAt(0, 0, 0);
      // Where do they match best? Anything but 0,0 is a shift
      const reach = 6;
      let best = { dx: 0, dy: 0, mean: diffAt(0, 0, reach).mean };
      for (let dy = -reach; dy <= reach; dy++) {
        for (let dx = -reach; dx <= reach; dx++) {
          const { mean } = diffAt(dx, dy, reach);
          if (mean < best.mean - 1e-6) best = { dx, dy, mean };
        }
      }
      return {
        meanDiff: +whole.mean.toFixed(2),
        offBy: +whole.far.toFixed(4),
        shiftPct: [+((best.dx / W) * 100).toFixed(2), +((best.dy / W) * 100).toFixed(2)],
        aspect: +(crop.w / crop.h / (b.width / b.height) - 1).toFixed(4),
        savedPx: `${b.width}x${b.height}`,
      };
    },
    [screen.png.toString('base64'), screen.crop, saved.toString('base64')],
  );
}

// ---- Driving the page ----------------------------------------------------------------------------------------------
async function run(testCase) {
  const device = VIEWPORTS[testCase.device ?? 'desktop'];
  const ctx = await browser.newContext(device);
  const page = await ctx.newPage();
  const uploads = [];
  const basket = [];
  const problems = [];
  page.on('pageerror', (e) => problems.push(`page error: ${e.message}`));

  // Uploads (the customer's photo and every saved design) are caught and answered here; nothing lands in storage
  await page.route('**/catalog/v1/images/upload', async (route) => {
    const body = route.request().postDataBuffer();
    const start = body.indexOf('\r\n\r\n') + 4;
    const end = body.lastIndexOf('\r\n--');
    const bytes = body.subarray(start, end);
    const png = bytes[0] === 0x89;
    uploads.push({ bytes, png });
    await route.fulfill({ json: { url: `${FAKE_HOST}/${uploads.length - 1}.${png ? 'png' : 'jpg'}` } });
  });
  await page.route(`${FAKE_HOST}/**`, async (route) => {
    const upload = uploads[parseInt(new URL(route.request().url()).pathname.slice(1))];
    await route.fulfill({ body: upload.bytes, contentType: upload.png ? 'image/png' : 'image/jpeg', headers: { 'access-control-allow-origin': '*' } });
  });
  // The cart is not what is checked: lines are caught, not added
  await page.route('**/basket-api/**', async (route) => {
    if (route.request().method() === 'GET') return route.continue();
    basket.push(route.request().postData() ?? '');
    await route.fulfill({ json: {} });
  });

  await page.addInitScript(() => {
    window.__check = {
      sidebar: () => window.ng.getComponent([...document.querySelectorAll('app-product-purchase-sidebar')].find((el) => el.getClientRects().length)),
      preview: () => window.__check.sidebar().preview(),
    };
  });

  await page.goto(BASE + (testCase.page === 'custom' ? CUSTOM : CATALOG), { waitUntil: 'networkidle' });
  const modal = page.locator('app-product-preview .preview-modal:visible');
  const settle = async () => {
    await page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))));
    await page.waitForTimeout(350);
  };
  const artworkShown = async () => {
    await modal.locator('.preview-image').first().waitFor({ state: 'attached' });
    await page.waitForFunction(() => {
      const open = [...document.querySelectorAll('app-product-preview .preview-modal')].find((el) => el.style.display !== 'none');
      const img = open?.querySelector('.preview-image');
      return !!img && img.complete && img.naturalWidth > 0;
    });
    await settle();
  };

  if (testCase.upload) {
    await page.setInputFiles('#file-upload', { name: `${testCase.upload}.jpg`, mimeType: 'image/jpeg', buffer: PHOTOS[testCase.upload] });
    // The editor opens by itself once the photo is uploaded
    await artworkShown();
  }

  let shot = null;
  let saved = null;
  const results = [];
  const uploadedDesigns = () => uploads.filter((u) => u.png).length;

  const actions = {
    open: async () => {
      await page.evaluate(() => window.__check.sidebar().onPreviewClick());
      await artworkShown();
    },
    close: async (answer) => {
      await modal.locator('.close-btn').click();
      if (answer === 'discard') await page.locator('app-unsaved-changes-dialog .confirm-discard').click();
      await page.waitForFunction(() => ![...document.querySelectorAll('app-product-preview .preview-modal')].some((el) => el.style.display !== 'none'));
      await settle();
    },
    frame: async (name) => {
      await page.evaluate((frame) => {
        const sidebar = window.__check.sidebar();
        const groups = sidebar.product().optionGroups;
        const index = groups.findIndex((g) => g.name.toLowerCase() === 'frame');
        sidebar.selectFrame(index, groups[index].options.find((o) => o.value === frame).id);
      }, name);
      await settle();
    },
    mat: async (on) => {
      await page.evaluate((value) => window.__check.sidebar().isMatIncluded.set(value), on);
      await settle();
    },
    size: async (name) => {
      await page.evaluate((sizeName) => {
        const sidebar = window.__check.sidebar();
        const size = [...sidebar.availableSizes(), ...sidebar.moreSizes].find((s) => s.name === sizeName);
        if (!size) throw new Error(`No size ${sizeName}`);
        const open = [...document.querySelectorAll('app-product-preview .preview-modal')].some((el) => el.style.display !== 'none');
        // In the editor the size tiles write the editor's own size; on the page, the sidebar's
        if (open) sidebar.preview().selectedSize.set(size);
        else sidebar.selectedSize.set(size);
      }, name);
      await settle();
    },
    border: async (value) => {
      await page.evaluate((border) => {
        const preview = window.__check.preview();
        // A preset is fitted to the print by the editor; a number is a custom width in cm
        preview.whiteBorder.set(typeof border === 'number' ? { presetId: null, cm: border, bottomCm: border } : { presetId: border, cm: 0, bottomCm: 0 });
      }, value);
      await settle();
    },
    zoom: async (value) => {
      await page.evaluate((scale) => window.__check.preview().scale.set(scale), value);
      await settle();
    },
    wheel: async (notches) => {
      const box = await modal.locator('.image-viewport').boundingBox();
      await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
      for (let i = 0; i < Math.abs(notches); i++) await page.mouse.wheel(0, Math.sign(notches) * 100);
      await settle();
    },
    keys: async (key, times) => {
      for (let i = 0; i < times; i++) await page.keyboard.press(key);
      await settle();
    },
    fit: async (mode) => {
      await modal.locator('.toolbar .tool-btn').nth(['contain', 'cover', 'free'].indexOf(mode)).click();
      await settle();
    },
    rotate: async () => {
      await modal.locator('.toolbar .tool-btn').nth(3).click();
      await settle();
    },
    view: async (view) => {
      await modal.locator('.view-btn').nth(['paper', 'framed', 'room'].indexOf(view)).click();
      await settle();
      if (view === 'room') await modal.locator('app-room-view canvas:not(.pending)').waitFor();
    },
    /** A drag across the print, as a share of its width and height */
    pan: async (fx, fy) => {
      const box = await modal.locator('.image-viewport').boundingBox();
      const [x, y] = [box.x + box.width / 2, box.y + box.height / 2];
      await page.mouse.move(x, y);
      await page.mouse.down();
      await page.mouse.move(x + (fx * box.width) / 2, y + (fy * box.height) / 2, { steps: 4 });
      await page.mouse.move(x + fx * box.width, y + fy * box.height, { steps: 4 });
      await page.mouse.up();
      await settle();
    },
    /** Phones: folds the options sheet, or brings it back */
    fold: async () => {
      await modal.locator('.sheet-handle').click();
      await page.waitForTimeout(450);
      await settle();
    },
    /** The print on screen in its frame: a design is always saved framed, also from the Paper view */
    shot: async () => {
      const framed = await modal.evaluate((el) => el.classList.contains('view-framed'));
      if (!framed) await actions.view('framed');
      const box = await modal.locator('.artboard').evaluate((el) => {
        const r = el.getBoundingClientRect();
        return { x: r.x, y: r.y, width: r.width, height: r.height };
      });
      // The screenshot is cut on whole pixels; the print's own edges (often between pixels) are cut when comparing
      const clip = { x: Math.floor(box.x), y: Math.floor(box.y) };
      clip.width = Math.ceil(box.x + box.width) - clip.x;
      clip.height = Math.ceil(box.y + box.height) - clip.y;
      const dpr = device.deviceScaleFactor;
      shot = {
        png: await page.screenshot({ clip }),
        crop: { x: (box.x - clip.x) * dpr, y: (box.y - clip.y) * dpr, w: box.width * dpr, h: box.height * dpr },
        screenPx: `${Math.round(box.width)}x${Math.round(box.height)}`,
      };
      if (!framed) await actions.view('paper');
    },
    save: async () => {
      const before = uploadedDesigns();
      await modal.locator('.save-design-btn').click();
      await page.waitForFunction(() => ![...document.querySelectorAll('app-product-preview .preview-modal')].some((el) => el.style.display !== 'none'));
      if (uploadedDesigns() !== before + 1) throw new Error('Save uploaded no design');
      saved = uploads.filter((u) => u.png).at(-1).bytes;
      await settle();
    },
    /** Add to cart with the editor closed: the design is rendered there and then */
    cart: async () => {
      const before = uploadedDesigns();
      await page.waitForFunction(() => window.__check.sidebar().hasAllOptionsSelected() && window.__check.sidebar().calculatedPrice() > 0);
      await page.evaluate(() => window.__check.sidebar().addToCart());
      await page.waitForFunction(() => true);
      for (let i = 0; i < 100 && uploadedDesigns() === before; i++) await page.waitForTimeout(100);
      if (uploadedDesigns() !== before + 1) throw new Error('Add to cart rendered no design');
      saved = uploads.filter((u) => u.png).at(-1).bytes;
      await settle();
    },
    /** Add to cart must send the design that was saved, not render a new one */
    cartUsesSaved: async () => {
      const before = uploadedDesigns();
      const lines = basket.length;
      await page.waitForFunction(() => window.__check.sidebar().hasAllOptionsSelected() && window.__check.sidebar().calculatedPrice() > 0);
      await page.evaluate(() => window.__check.sidebar().addToCart());
      for (let i = 0; i < 50 && basket.length === lines; i++) await page.waitForTimeout(100);
      const savedUrl = `${FAKE_HOST}/${uploads.findLastIndex((u) => u.png)}.png`;
      if (uploadedDesigns() !== before) problems.push('add to cart rendered the design again instead of sending the saved one');
      else if (!basket.slice(lines).some((line) => line.includes(savedUrl))) problems.push('the cart line does not carry the saved design');
      results.push({ note: 'cart line carries the saved design', ok: !problems.length });
    },
    compare: async () => {
      fs.writeFileSync(path.join(OUT, `${testCase.id}-${results.length}-screen.png`), shot.png);
      fs.writeFileSync(path.join(OUT, `${testCase.id}-${results.length}-saved.png`), saved);
      const diff = await compare(shot, saved);
      const ok = diff.meanDiff <= LIMITS.meanDiff && diff.offBy <= LIMITS.offBy && Math.abs(diff.aspect) <= LIMITS.aspect && diff.shiftPct.every((s) => s === 0);
      results.push({ ...diff, screenPx: shot.screenPx, ok });
    },
    /** A 1px drag in Contain switches to Free without the artwork changing size or place */
    noJump: async () => {
      await actions.shot();
      const before = shot;
      const box = await modal.locator('.image-viewport').boundingBox();
      const [x, y] = [box.x + box.width / 2, box.y + box.height / 2];
      await page.mouse.move(x, y);
      await page.mouse.down();
      await page.mouse.move(x + 1, y, { steps: 1 });
      await page.mouse.up();
      await settle();
      const mode = (await modal.locator('.tool-btn.active').allInnerTexts()).join(' ');
      if (!/free|vrij/i.test(mode)) problems.push(`a drag in Contain left the mode on "${mode}", not Free`);
      await actions.shot();
      const diff = await compare(before, shot.png);
      // Only the 1px move may differ: no change of size, a shift of at most about one pixel
      const ok = Math.abs(diff.aspect) < 0.01 && Math.abs(diff.shiftPct[0]) <= 0.75 && Math.abs(diff.shiftPct[1]) <= 0.5 && diff.meanDiff < 8;
      results.push({ ...diff, note: 'contain → free on drag', ok });
    },
    /** The usual: look, save, compare */
    check: async () => {
      await actions.shot();
      await actions.save();
      await actions.compare();
    },
    /** Save is off exactly when what shows is what was saved */
    expectSaved: async (expected) => {
      const disabled = await modal.locator('.save-design-btn').isDisabled();
      if (disabled !== expected) problems.push(`editor says ${disabled ? 'saved' : 'not saved'}, expected ${expected ? 'saved' : 'not saved'}`);
    },
    /** Whether the page still holds a saved design for the cart */
    expectDesign: async (expected) => {
      const has = await page.evaluate(() => !!window.__check.sidebar().savedDesignUrl());
      if (has !== expected) problems.push(`page ${has ? 'holds' : 'has dropped'} the saved design, expected it ${expected ? 'kept' : 'dropped'}`);
    },
    /** The page's question after an option changed under a saved design */
    savedChanged: async (answer) => {
      await page.locator(`app-saved-design-changed-dialog .${answer === 'keep' ? 'confirm-save' : 'confirm-discard'}`).click();
      await settle();
    },
  };

  try {
    for (const [name, ...args] of testCase.steps) await actions[name](...args);
  } catch (error) {
    problems.push(`${error.message.split('\n')[0]}`);
    await page.screenshot({ path: path.join(OUT, `${testCase.id}-failure.png`) }).catch(() => {});
  }
  await ctx.close();
  return { id: testCase.id, results, problems, ok: !problems.length && results.length > 0 && results.every((r) => r.ok) };
}

// ---- Report --------------------------------------------------------------------------------------------------------
const report = [];
for (const testCase of cases) {
  if (ONLY && !new RegExp(ONLY).test(testCase.id)) continue;
  const outcome = await run(testCase);
  report.push(outcome);
  const numbers = outcome.results
    .map((r) => (r.note ? r.note : `mean ${r.meanDiff} · off ${(r.offBy * 100).toFixed(2)}% · shift ${r.shiftPct.join('/')}% · shape ${(r.aspect * 100).toFixed(2)}% · screen ${r.screenPx} → saved ${r.savedPx}`))
    .join('  |  ');
  console.log(`${outcome.ok ? 'PASS' : 'FAIL'}  ${outcome.id}  ${numbers}${outcome.problems.length ? '  !! ' + outcome.problems.join('; ') : ''}`);
}
await browser.close();
fs.writeFileSync(path.join(OUT, 'report.json'), JSON.stringify(report, null, 1));
const failed = report.filter((r) => !r.ok);
console.log(`\n${report.length - failed.length} / ${report.length} cases: the saved design is the design on screen.`);
process.exit(failed.length ? 1 : 0);
