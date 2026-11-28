# Preview & Design: saved = shown

Opens Preview & Design on a catalog product and on the custom upload page, sets up a design (size, fit, zoom, pan,
white border, 90°, frame, mat, view), screenshots the print on screen, saves, and compares the saved PNG with the
screenshot pixel by pixel: mean difference, share of pixels far off, shift, and shape. Also covers saving from the
room, close and reopen, a size change after saving, the phone's folding options sheet and add to cart without saving.

```bash
npx ng serve --configuration development --port 4321      # the dev build: the check drives the components through `ng`
cd scripts/preview-save-check && npm install               # once; uses the installed Chrome
node check.mjs http://localhost:4321                       # every case
node check.mjs http://localhost:4321 '^custom-'            # cases matching a regular expression
```

Uploads are caught in the browser and never reach storage; cart lines are caught too. Chrome runs without CORS checks,
since the APIs only allow the live site and ports 4000 / 4200. Screenshots and saved PNGs land in `out/`.
