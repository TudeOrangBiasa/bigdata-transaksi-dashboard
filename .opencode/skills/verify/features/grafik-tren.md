# Grafik tren dan granularitas

Grafik tren menggambar dua garis SVG (total review dan rating rendah) plus a peak marker, and switching Tren per between month and year redraws it from the matching API granularity without flattening or emptying the chart.

## Sub-features

- `trend-month` renders monthly points with the brand peak dot (white ring) on the highest-volume month.
- `trend-year` renders one point per year with the same two series.
- `trend-empty` shows the empty message instead of a broken chart when a filter has no reviews.

## How to get to it (user POV)

- Open the dashboard and look at the `Tren review` panel below the summary cards.
- Choose `Per tahun` or `Per bulan` in the `Tren per` select in the filter card.
- Combine with `Kategori` or `Tahun review` to narrow the series.

## Driving it with bb browser-automation and curl

Preconditions:

- Server healthy at `http://localhost:4020` per the Doctor check in SKILL.md.
- At least the unfiltered month view loaded.

- **Confirm the month chart renders.** In the page, evaluate the count of `.recharts-wrapper` elements (expect 2 on the page) and the path count inside the first wrapper (expect at least 2 paths for the two lines). Run `curl -s "http://localhost:4020/api/trend?granularity=month"` and confirm the peak point: `2025-09` with `reviewCount` 51181 in the unfiltered manifest.
- **Switch to year granularity.** Activate the `Tren per` combobox, choose `Per tahun`, and wait 2 seconds. The x-axis labels become years 2015 through 2025. Run `curl -s "http://localhost:4020/api/trend?granularity=year"` and confirm the last point is `2025` with the largest `reviewCount`.
- **Confirm the peak caption.** Read the `Puncak:` caption in the trend card header (beside the `Tren review` title). It names the same period, count, and average rating as the API maximum. There is no peak line in the Volume dan Rating decision card and no period note under the chart; do not look for either.
- **Exercise the empty state.** Set `Kategori` to a category and `Tahun review` to a year combination with no reviews (for example a small category in 2015). The panel shows `Tidak ada data tren untuk filter ini.` and no SVG paths. Clear both filters afterwards.
- **Proof.** Screenshot the year view to `artifacts/verify/grafik-tren/tren-tahun.png` and save `curl -s "http://localhost:4020/api/trend?granularity=year"` to `artifacts/verify/grafik-tren/trend-year.json`.

## Gotchas

- The last month and last year are partial because the dataset is a 2025 scrape snapshot (latest review 2025-11-28). A dip at the right edge is expected, not a rendering bug.
- Early years (2015 to 2017) have tiny volumes next to 2025. The y-axis uses the data maximum, so early points hug the axis. That is correct scaling, not missing data.
- `ResponsiveContainer` renders zero-size wrappers when the page is loaded hidden or before layout. Always wait for network idle plus about 2 seconds and read `clientWidth` on the wrapper before judging the chart blank.
- Month labels are bucketed in Asia/Jakarta on the API side. Never re-bucket epoch seconds in UTC in the browser or in a checker script.
- The charts are not keyboard stops: Tab moves from `Simpan tampilan` straight to the first category `Tandai` button on both desktop and 390px widths. Per-point chart exploration is unavailable by keyboard; the text equivalents are the peak caption, the `role="img"` chart summary, and the per-category values next to the chart.
- The trend legend has only two items (`Total review`, `Rating rendah`); the peak is carried by the dot and the `Puncak:` caption in the card header, with no third legend item. In the category chart, the green legend item is `Kategori lain` (every drawn bar that is not the risky category; do not drive it as `Volume aman`, which was removed as a false safety claim), and the red `Rating rendah tertinggi` legend appears only when the risky category is among the eight drawn bars.
