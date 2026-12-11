# Product image set

Per product: the main image (the artwork, unchanged) and six mockups after it.

| #   | File stem            | What                                                                                                                                                     |
| --- | -------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | `1-studio-4x5`       | Grey studio, 4:5 (1920×2400). Frame Dark Walnut 60% / Natural Oak 20% / Smoked Oak 20%; no border 2 in 10, else dark frames the white passe-partout, Natural Oak the ivory mat. The shop's card image.  |
| 2   | `2-room-vertical`    | One of 9 vertical rooms, 4:5 (1920×2400). Any frame, borders weighted as in 1. The card's hover image.                                                   |
| 3   | `3-studio-own-shape` | Grey studio in the artwork's own shape, 9 cm of wall. Another frame than 1, the other border (after none: passe-partout or mat).                         |
| 4–6 | `4-room-<room>` …    | Three of the 12 horizontal rooms (5:3, 2400×1440), each in its own fixed frame and border; never two of one room family (`ROOM_FAMILIES` in `rooms.ts`). |

Borders follow the artwork's shape (`framed-print.ts`): near square (short/long ≥ 0.9) 4% (1.6 cm) all round; rectangle
passe-partout 8% (3.2 cm) or mat 10% (4.0 cm) all round; very long (< 0.6) mat only. The artwork is never cut. Every choice
is seeded by the product id, so a product gets the same set on every run.

Files:

- `render-set.ts`: the six images of one product. `framed-print.ts` the framed print, `studio.ts` the grey wall,
  `rooms.ts` the room tables, `assets.ts` the shared images (disk cache).
- `batch.ts`: the catalog run (below); `render-worker.ts` is its worker process; `services.ts` the APIs and blob storage.
- `missing.ts`: new products. The `room-mockups` CronJob (`DevOps/k3s/mockups.yaml`, image from `scripts/mockups/Dockerfile`)
  runs it every 5 minutes: products without their set get it, at most 20 a run.

The room photos are in blob storage under `printme-images/mockup-assets/rooms/{vertical,horizontal}/` (uploaded with
`batch.ts upload-rooms`; the 8 older horizontal rooms are the app's own `printme-images/rooms/`). `ROOMS_DIR` /
`HROOMS_DIR` point at local folders instead.

## Run

From `scripts/mockups` (`npm ci` once). A render takes 6–11 s per product on one core; `render` runs workers in
parallel (default: cores − 2). Measured on a 10-core Mac with 8 workers: 24 products in 27 s, so the 972 products take
about 20 min. Each worker keeps the room photos it used in memory (up to ~1 GB) and is replaced every 40 products.

```bash
# 0. Once, for apply/verify/rollback: the internal catalog API (leave it running in its own terminal)
kubectl --kubeconfig ~/.kube/ecommbone-k3s.yaml -n ecommbone port-forward svc/catalog-api 5091:5001

# 1. Render (reads the shop, writes files only; resumable: products with a set.json are skipped, --force renders again)
npx tsx set/batch.ts render --out ~/Desktop/set-run --limit 10            # or --ids 1658,1458,1911,1530,1177
npx tsx set/batch.ts render --out ~/Desktop/set-run                       # all

# 2. Apply: dry run first (reads the catalog, writes the backup, prints the plan), then --write
npx tsx set/batch.ts apply --out ~/Desktop/set-run --limit 10
npx tsx set/batch.ts apply --out ~/Desktop/set-run --limit 10 --write
npx tsx set/batch.ts apply --out ~/Desktop/set-run --write                # the rest (already applied ones are skipped)

# 3. Check again later (catalog exact, shop showing 7 processed images)
npx tsx set/batch.ts verify --out ~/Desktop/set-run

# Roll back (dry run without --write); --ids to restore only some
npx tsx set/batch.ts rollback --backup ~/Desktop/set-run/backups/backup-<time>.json --write
```

What `apply --write` does, per product: back up the current image list of every selected product to
`<out>/backups/backup-<time>.json` (before anything is written), upload the six webp files to
`mockups/<id>/<name>-<sha10>.webp` (skipped when already there), set the images to main image + six in one catalog call,
read them back, and at the end wait until the shop shows seven processed images. Every step is logged to
`<out>/apply-log.jsonl`. A product is skipped (and reported) when its render failed, when it has no main image, or when
its main image changed since the render. Nothing is deleted from blob storage, so a rollback brings back the old images
exactly.

`<out>/manifest.json` lists every complete set (what each image shows, sizes, blob paths) and the failed products;
`<out>/<id>/error.txt` holds a product's error.

The blob SAS comes from `MOCKUP_BLOB_SAS` or straight from the k8s secret `printmeart/mockup-blob` (key `sas`) with
`kubectl`; it is never printed. `CATALOG_INTERNAL_API` overrides `http://localhost:5091/catalog/v1`.

## The room-mockups CronJob

The CronJob (`generate.ts --missing --apply --limit 40`, every 5 min) only renders products whose images after the
main one are not all under `/mockups/`. The new sets are under `/mockups/<id>/`, so it leaves them alone; a rollback
restores the older `/mockups/` images, which it leaves alone too.
