# Panel penyebab rating rendah

Panel penyebab menampilkan alasan terstruktur yang paling sering muncul pada review rating 1 sampai 2 beserta pangsa masing-masing, dan urutan serta nilainya sama dengan `/api/bad-reasons` untuk filter yang sama.

## Sub-features

- `bad-reasons-top` lists the top reasons with count and share bars.
- `bad-reasons-filter` renumbers shares against the filtered low-rating total.
- `bad-reasons-empty` handles filters whose low-rating reviews carry no structured reason text.

## How to get to it (user POV)

- Open the dashboard and look at the `Penyebab rating rendah` panel next to the top-products table.
- Use `Kategori` and `Tahun review` in the filter card to narrow the panel.

## Driving it with bb browser-automation and curl

Preconditions:

- Server healthy at `http://localhost:4020` per the Doctor check in SKILL.md.
- Unfiltered view loaded. Baseline: `totalLowRating` 28357, top reason `Kualitas barang bermasalah`.

- **Read the unfiltered panel.** The first row reads `Kualitas barang bermasalah` with count 6.469 and share 22,8%. Run `curl -s "http://localhost:4020/api/bad-reasons"` and confirm `reasons[0].count` is 6469 and `totalLowRating` is 28357.
- **Check bar proportions.** Each row bar width is its count divided by the top reason count in the same filtered list, so the top bar fills the track at 100% and lower bars descend proportionally with no minimum-width distortion. The caption under the list states this relative scaling while the numbers and shares still divide by the filtered low-rating total.
- **Filter by category.** Set `Kategori` to `elektronik`, wait, and run `curl -s "http://localhost:4020/api/bad-reasons?category=elektronik"`. Panel rows, counts, and shares match the response, and shares now divide by the Elektronik-only `totalLowRating`, so they rise compared with the unfiltered view.
- **Clear the filter.** Reset `Kategori` to `Semua kategori` and confirm the baseline values return.
- **Proof.** Screenshot the unfiltered panel to `artifacts/verify/panel-penyebab/penyebab.png` and save the unfiltered API response to `artifacts/verify/panel-penyebab/bad-reasons.json`.

## Gotchas

- Shares can sum to more than 100% across reasons because one review can carry several reasons after unwinding. Do not assert the shares sum to 100.
- A review with rating 1 or 2 but empty `badReasons` counts in `totalLowRating` but in no reason row. Row counts therefore sum to less than the total. That is correct.
- The panel shows at most 6 rows even though the API returns 10. Verify rows beyond 6 only through the API.
- Reason labels come from splitting the source `bad_rating_reason` string on commas at import time. A reason containing a comma in the source would be split too. Check the importer parser before blaming the panel.
