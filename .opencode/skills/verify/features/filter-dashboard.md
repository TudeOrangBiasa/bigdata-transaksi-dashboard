# Filter dashboard mengubah semua angka

Memilih kategori atau tahun di dashboard menghitung ulang kartu keputusan, grafik tren, grafik kategori, tabel produk, dan panel penyebab dari filter yang sama, dan nilai yang tampil sama dengan jawaban API untuk filter itu.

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
- Page loaded with no error banner and the Volume dan Rating decision card showing 1.228.798.

- **Record the baseline.** Read the Volume dan Rating card and request the unfiltered summary. Run `curl -s "http://localhost:4020/api/summary"`. The card figure equals `totalReviews` in the response.
- **Apply the category filter.** In the browser session, activate the `Kategori` combobox, take a fresh snapshot, then activate the `Elektronik` option, then wait 2 seconds. The Volume dan Rating card figure drops from 1.228.798 to the Elektronik-only total.
- **Confirm against the API.** Run `curl -s "http://localhost:4020/api/summary?category=elektronik"`. `totalReviews` and `avgRating` in the response equal the figures in the Volume dan Rating card, and `positiveShare` equals the figure in the Kepuasan dan Respon card (rating and share formatted with one decimal in id-ID).
- **Apply the year filter on top.** Activate the `Tahun review` combobox, choose `2025`, and wait. Run `curl -s "http://localhost:4020/api/summary?category=elektronik&year=2025"`. All cards match the combined-filter response.
- **Clear the filters.** Open each combobox and choose `Semua kategori` and `Semua tahun`, then wait. Cards return to the baseline values from step one.
- **Proof.** Save `curl -s "http://localhost:4020/api/summary?category=elektronik&year=2025"` to `artifacts/verify/filter-dashboard/summary-elektronik-2025.json` and screenshot the filtered page to `artifacts/verify/filter-dashboard/filter-elektronik-2025.png` before clearing.

## Gotchas

- A filter with too few reviews can make `positiveShare` show `0,0%` because the classified denominator is small or zero. Cross-check `sentimentClassified` in the API response before calling it a bug.
- Year boundaries use Asia/Jakarta. A review at 2025-01-01 00:30 WIB belongs to 2025 even though its UTC date is 2024-12-31. Do not recompute years in UTC when checking.
- The shadcn Select renders options in a portal at the end of the body, so a snapshot taken before opening the dropdown has no option refs. The empty filter choice uses an internal sentinel value and never appears as text to the user.
- If cards show the old server dataset (transactions-era numbers), an old Node process still owns port 4020. Run Doctor, stop it by PID, and relaunch.
