# Tabel produk teratas

Tabel produk paling banyak direview menampilkan produk dengan review unik terbanyak dalam urutan menurun, dengan harga snapshot, jumlah review, rata-rata rating, dan persentase positif yang sama dengan `/api/top-products`.

## Sub-features

- `top-products-order` sorts by unique review count descending with a stable tie-breaker.
- `top-products-values` matches count, rating, positive share, and formatted price per row.
- `top-products-filter` re-ranks within the active category and year filters.

## How to get to it (user POV)

- Open the dashboard and look at the `Daftar produk` table below the charts.
- Use `Kategori` and `Tahun review` in the filter card to re-rank the table.

## Driving it with bb browser-automation and curl

Preconditions:

- Server healthy at `http://localhost:4020` per the Doctor check in SKILL.md.
- Unfiltered view loaded with 10 table rows visible.

- **Read the first rows.** Row 1 is `COD LACOOK rak toilet rak serbaguna square rak dapur rak susun 4 tingkat dengan roda` with 9.757 reviews. Run `curl -s "http://localhost:4020/api/top-products?limit=3"` and confirm `productName`, `reviewCount`, and `avgRating` match row by row for the first three rows.
- **Check price formatting.** Prices render as `Rp` plus an id-ID grouped integer (for example `Rp 23.900`). A dash means the source price was `None` and parsed to null. Run `curl -s "http://localhost:4020/api/top-products?limit=10"` and confirm every dash row has `priceIdr: null`.
- **Check ordering stability.** Review counts must be non-increasing down the table. Products tied on count are ordered by `productId` on the API side and must keep that order between two identical requests.
- **Filter and re-rank.** Set `Kategori` to `elektronik`, wait, and run `curl -s "http://localhost:4020/api/top-products?category=elektronik&limit=10"`. The table category line under every product reads `Elektronik` and values match the response. Clear the filter afterwards.
- **Proof.** Screenshot the unfiltered table to `artifacts/verify/tabel-produk/produk-teratas.png` and save the limit-10 API response to `artifacts/verify/tabel-produk/top-products.json`.

## Gotchas

- The source file contains duplicated product objects. The table groups by `productId` over deduplicated reviews, so counts are unique-review counts, not raw source entry counts. The Python recount in SKILL.md Helpers uses the same dedupe rule.
- Prices are scrape-time snapshots. A price that looks wrong against today's marketplace listing is not a bug.
- Long product names wrap to two lines in the name cell (`line-clamp-2`). Assert on the API `productName`, not on the visually truncated text.
- `positiveShare` divides by classified reviews only. A product can show a high share with very few classified reviews. Check `reviewCount` (all reviews) before trusting the share.
- The row action button is named `Tandai` when the product has no annotation and `Ubah tanda` when it does. Do not drive it as `Catat` or plain `Ubah`.
