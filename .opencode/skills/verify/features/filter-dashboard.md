# Filter dashboard mengubah semua angka

Memilih kategori atau tahun di dashboard menghitung ulang kartu, grafik tren, grafik kategori, tabel produk, panel penyebab, dan catatan owner dari filter yang sama, dan nilai yang tampil sama dengan jawaban API untuk filter itu.

## Sub-features

- `filter-category` narrows every panel to one parent category.
- `filter-year` narrows every panel to one review year in Asia/Jakarta bucketing.
- `filter-clear` restores the unfiltered totals.

## How to get to it (user POV)

- Choose a category in the `Kategori` select in the filter card at the top of the page.
- Choose a year in the `Tahun review` select next to it.
- Choose `Semua kategori` or `Semua tahun` to clear a filter.

## Driving it with bb browser-automation and curl

Preconditions:

- Server healthy at `http://localhost:4020` per the Doctor check in SKILL.md.
- Page loaded with no error banner and Total review card showing 1.228.798.

- **Record the baseline.** Read the Total review card and request the unfiltered summary. Run `curl -s "http://localhost:4020/api/summary"`. The card equals `totalReviews` in the response.
- **Apply the category filter.** In the browser session, set the first select to `elektronik` by setting its value and dispatching `change` and `input` events, then wait 2 seconds. The Total review card drops from 1.228.798 to the Elektronik-only total.
- **Confirm against the API.** Run `curl -s "http://localhost:4020/api/summary?category=elektronik"`. `totalReviews`, `avgRating`, and `positiveShare` in the response equal the three visible cards (rating and share formatted with one decimal in id-ID).
- **Apply the year filter on top.** Set the second select to `2025` the same way and wait. Run `curl -s "http://localhost:4020/api/summary?category=elektronik&year=2025"`. All cards match the combined-filter response.
- **Clear the filters.** Set both selects back to the empty value (`Semua kategori`, `Semua tahun`) and wait. Cards return to the baseline values from step one.
- **Proof.** Save `curl -s "http://localhost:4020/api/summary?category=elektronik&year=2025"` to `artifacts/verify/filter-dashboard/summary-elektronik-2025.json` and screenshot the filtered page to `artifacts/verify/filter-dashboard/filter-elektronik-2025.png` before clearing.

## Gotchas

- A filter with too few reviews can make `positiveShare` show `0,0%` because the classified denominator is small or zero. Cross-check `sentimentClassified` in the API response before calling it a bug.
- Year boundaries use Asia/Jakarta. A review at 2025-01-01 00:30 WIB belongs to 2025 even though its UTC date is 2024-12-31. Do not recompute years in UTC when checking.
- Native select value setting without `change` and `input` events does nothing in React. Both events are required.
- If cards show the old server dataset (transactions-era numbers), an old Node process still owns port 4020. Run Doctor, stop it by PID, and relaunch.
