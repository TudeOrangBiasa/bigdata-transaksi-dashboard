# Daftar produk dengan search dan pagination

Endpoint daftar produk menghitung ulang tabel produk dari review terdedup dengan pencarian nama, sort allowlist, dan pagination server, dan jawaban halamannya sama baris per baris dengan data yang diekspor CSV untuk parameter yang sama.

## Sub-features

- `products-search` narrows aggregated products by an escaped case-insensitive name substring.
- `products-sort` orders by an allowlisted key with a permanent productId ascending tie-breaker.
- `products-pagination` returns disjoint pages whose union equals the filtered total.
- `products-export` downloads exactly the current page as CSV with stable headers and quoting.

## How to get to it (user POV)

- Request `GET /api/products` with optional `q`, `category`, `year`, `sort`, `page`, and `pageSize`.
- Request `GET /api/products/export.csv` with the same parameters to download the current page.
- The existing `GET /api/top-products` keep serving the unpaginated top summary for the current dashboard table until the frontend switches in a later PR.

## Driving it with bb browser-automation and curl

Preconditions:

- Server healthy at `http://localhost:4020` per the Doctor check in SKILL.md.
- Page loaded with no error banner.

- **Read page one.** Run `curl -s "http://localhost:4020/api/products?page=1&pageSize=3"`. The envelope `total` is the filtered product count, `data` has 3 rows, and row one matches `/api/top-products?limit=3` row one product for product.
- **Read page two and compare.** Run page 2 with the same pageSize. No productId repeats page one, and the first page count plus `total` stays consistent across both responses.
- **Search and filter.** Run `curl -s "http://localhost:4020/api/products?q=rak&category=elektronik&year=2025&pageSize=10"`. Every returned productName contains `rak` case-insensitively and the total never exceeds the Elektronik 2025 distinct product count from `/api/summary?category=elektronik&year=2025`.
- **Reject bad input.** Run `curl -s -w " %{http_code}\n" "http://localhost:4020/api/products?sort=bogus"` and the same shape for `pageSize=101` and a `q` longer than 80 characters. Each returns 400 with an error object naming the field.
- **Export the current page.** Run `curl -s "http://localhost:4020/api/products/export.csv?page=1&pageSize=3"` into a file. Header plus data rows equals the JSON page one row count plus one, values match the JSON rows cell for cell, and names containing commas stay quoted.
- **Proof.** Save page one JSON to `artifacts/verify/daftar-produk/products-page1.json` and the CSV download to `artifacts/verify/daftar-produk/products-page1.csv` from the same parameters.

## Gotchas

- Sort values outside the allowlist are a 400, not a silent default. The dashboard filter selects keep their fail-open behavior on old endpoints, but this endpoint is fail-closed by design.
- `priceIdr` null sorts by MongoDB null order inside the price sort keys. A dash in the UI still means the source price was `None`, never zero.
- Page numbers beyond the last page return empty `data` with the real `total`, not an error.
- By keyboard, `Berikutnya` keeps focus on itself between pages, but landing on the last page disables it and moves focus to the `Halaman … produk` text (likewise `Sebelumnya` on page 1). The same-page CSV export always carries the page the controls currently show.
- The tie-breaker is always `productId` ascending and cannot be selected away, so identical requests must return identical rows in identical order.
