# Navigasi bagian dan reset filter

Bilah navigasi lengket di atas halaman melompat ke lima bagian dashboard, menandai bagian yang sedang dibaca, dan tombol reset serta chip filter aktif mengembalikan angka ke keadaan tanpa filter, sama dengan jawaban API tanpa parameter.

## Sub-features

- `nav-anchor-scroll` jumps to a section by anchor and keeps its heading visible below the sticky navbar, with `aria-current="location"` on the active link.
- `nav-back-to-top` returns to the top of the page after scrolling down.
- `filter-reset-and-chips` shows one removable chip per active filter dimension and resets all filters in one click, including from the empty-results banner.
- `filter-url-sync` reflects `category`, `year`, and `granularity=year` in the URL query string so a filtered view survives reload and can be shared.

## How to get to it (user POV)

- Use a link in the sticky `Navigasi bagian` bar at the top: `Ringkasan`, `Tren & Kategori`, `Produk & Penyebab`, `Catatan Owner`, `Catatan Saya`, `Sumber Data`.
- Use `Reset filter` in the filter card, in the sticky bar while a filter is active, or in the empty-results banner.
- Remove one dimension with the `×` button on its chip under the filter selects. Chip buttons have accessible names like `Hapus filter Kategori: Elektronik`.
- Use `Kembali ke atas` (visible label `↑ Atas`) after scrolling down past the first screen.
- Open a shared link such as `http://localhost:4020/?category=elektronik&year=2025` to land on that filtered view.

## Driving it with bb browser-automation and curl

Preconditions:

- Server healthy at `http://localhost:4020` per the Doctor check in SKILL.md.
- Page loaded with no error banner and Total review card showing 1.228.798.

- **Jump to a section by anchor.** Activate the `Produk & Penyebab` link in the `Navigasi bagian` bar. The `Produk paling banyak direview` heading is visible and not covered by the sticky bar, and that link carries `aria-current="location"`. Confirm the heading position with a screenshot instead of trusting the scroll alone.
- **Confirm data agreement.** Run `curl -s "http://localhost:4020/api/summary?category=elektronik&year=2025"` and compare against the cards after applying the same filters through the selects in [filter-dashboard.md](./filter-dashboard.md). Navigation must not change any number.
- **Check chips and reset.** Apply `Kategori` `elektronik` and `Tahun review` `2025` through the selects and wait. Chips `Kategori: Elektronik` and `Tahun: 2025` appear, `Reset filter` is enabled in the filter card, and the URL query string contains `category=elektronik&year=2025`. Scroll down until the filter card leaves the viewport, then the sticky bar shows its own `Reset filter` button, so only one Reset button is visible at any scroll position. Activate `Reset filter`. Cards return to 1.228.798 total review, chips disappear, and the query string is empty.
- **Check URL deep link.** Navigate a fresh page load to `http://localhost:4020/?category=elektronik&year=2025`. The selects show Elektronik and 2025 and the cards match the combined-filter API response above.
- **Check back to top.** Scroll down until `Kembali ke atas` appears, activate it, and confirm the `Dashboard Sentimen Review Tokopedia` heading is back in view.
- **Proof.** Save the combined-filter summary to `artifacts/verify/navigasi-dan-reset/summary-elektronik-2025.json`, screenshot the anchored `Produk & Penyebab` section to `artifacts/verify/navigasi-dan-reset/navigasi-produk.png`, screenshot the filtered state with chips to `artifacts/verify/navigasi-dan-reset/filter-aktif.png`, and screenshot a 390x844 viewport showing the sticky bar and back-to-top button to `artifacts/verify/navigasi-dan-reset/mobile.png`.

## Gotchas

- Anchor targets use `scroll-mt-20` for the 56px sticky bar. A heading hidden under the bar is a real failure here, so judge it from a screenshot at desktop and mobile widths, not from `window.scrollY`.
- `granularity=month` is the default and is omitted from the URL. Only `granularity=year` appears. Its absence does not mean the URL sync is broken.
- An unknown `category` or `year` in a hand-edited URL is cleared after `/api/filters` loads, because the selects validate against the server list. The cards briefly show unfiltered totals during that first load.
- The active link follows an `IntersectionObserver` band, so it can lag one section during fast scrolling. Judge `aria-current` after scrolling settles for about 2 seconds.
- `Reset filter` is disabled when no filter is active. A disabled reset button in the unfiltered baseline is correct, not a bug.
