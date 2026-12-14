# Dashboard verification map

This directory is the maintained source for verifying the user-facing behavior of Dashboard Sentimen Review Tokopedia. Read the index before driving the app, then use the matching feature file as the recipe.

## Baseline preconditions

- Launch the server with `npm start` from the repo root after a successful `npm run build`. It serves `http://localhost:4020`.
- MongoDB must hold the full imported dataset (manifest: 5410 products, 1.228.798 reviews). Run the Doctor check in SKILL.md and require `ok:true` with those counts before driving anything.
- Never run `npm run import` or `npm run import:sample` during verification: both drop the collections. If the counts are wrong, stop and re-import deliberately as a separate, reported step.
- Browser driving uses one `bb browser-automation` headless session per run. API driving uses `curl` against the same origin.
- Never drive an instance that was not started by this verification run.

## Driving conventions

- Start every recipe from the baseline state unless its preconditions say otherwise.
- Treat every command as literal. Keep select labels and values unchanged.
- Change filters through the labeled shadcn Select dropdowns (`Kategori`, `Tahun review`, `Tren per`). Activate the combobox by its accessible name, take a fresh snapshot, then activate the option by its visible text. Radix renders options in a portal, so option refs only exist while the dropdown is open.
- After a filter change, wait for the network to settle (about 2 seconds) before reading values.
- Restore the unfiltered state after a mutation recipe. Do not remove proof artifacts during cleanup.

## Proof and skip reporting

- Capture the user action and the resulting state, not only the final screen.
- Browser proof includes a screenshot with the changed values visible, saved under `artifacts/verify/<feature>/`.
- API proof includes the exact endpoint response for the same filter, saved as JSON in the same folder.
- Record the feature ID and entry point used with every artifact.
- Report an unreachable path with the attempted command and the unmet precondition.
- Do not report a skipped entry point as verified through a different path.

## Feature entry contract

Each feature file starts with an H1 title and one paragraph describing the user-visible behavior. It then uses exactly four H2 sections in this order.

1. `Sub-features` lists short IDs with one line for each behavior.
2. `How to get to it (user POV)` lists every user entry point.
3. `Driving it with <harness>` starts with `Preconditions:` and uses labeled bullets that pair each user action with an exact command and observable result.
4. `Gotchas` lists traps that can waste or invalidate a verification run.

Keep implementation details out of the map. Name only user paths, stable handles, required state, commands, and observable proof.

## Features

- [Filter dashboard mengubah semua angka](./filter-dashboard.md) covers category and year filters updating cards, charts, tables, and panels together.
- [Grafik tren dan granularitas](./grafik-tren.md) covers the trend chart rendering both lines, the peak marker, and month versus year switching.
- [Panel penyebab rating rendah](./panel-penyebab.md) covers the structured bad-reason panel and its API agreement.
- [Tabel produk teratas](./tabel-produk.md) covers the top-products table order, values, and price formatting.
- [Navigasi bagian dan reset filter](./navigasi-dan-reset.md) covers the sticky section navigation, active-section marker, back-to-top button, single-reset-per-scroll-position behavior, and filter state in the URL.
- [Daftar produk dengan search dan pagination](./daftar-produk.md) covers the paginated products endpoint, its allowlisted sorting, fail-closed validation, and same-page CSV export.
- [CRUD preset filter dan anotasi pengguna](./crud-pengguna.md) covers the saved-filter and annotation write API, its validation and status codes, CSV export, and the invariant that verified dataset counts never move.
