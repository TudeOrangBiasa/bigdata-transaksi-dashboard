# CRUD preset filter dan anotasi pengguna

Preset filter dan anotasi adalah data milik pengguna pada koleksi sampingan yang bisa dibuat, dibaca, diubah, dan dihapus lewat API, sementara dataset terverifikasi produk dan review hanya dibaca dan angkanya tidak berubah oleh siklus tulis mana pun.

## Sub-features

- `saved-filters-crud` creates, reads, updates, lists, and deletes filter presets owned by the server-derived owner.
- `annotations-crud` creates, reads, updates, lists, and deletes one annotation per product or category target.
- `crud-validation` rejects unknown fields, client-sent ownerId, immutable target changes, and invalid enum or length values with field errors.
- `annotations-export` downloads exactly the current filtered annotation page as quoted CSV.

## How to get to it (user POV)

- Use `POST`, `GET`, `PATCH`, and `DELETE` on `/api/saved-filters` and `/api/annotations` with JSON bodies.
- In the dashboard, use `Simpan tampilan` in the filter card to save the current filters as a named preset, then apply or delete it from the preset chips.
- Use the `Tandai` button on a product row or a top category entry to create an annotation (`Tandai item` dialog), `Ubah tanda` to edit it (`Ubah tanda` dialog), and the `Tindak Lanjut Saya` panel (nav link `Tindak Lanjut`) to filter by status chip, search, page, edit, delete, and export all annotations as `Unduh CSV`.
- Use `GET /api/annotations/export.csv` with the same list parameters to download the current page.

## Driving it with bb browser-automation and curl

Preconditions:

- Server healthy at `http://localhost:4020` per the Doctor check in SKILL.md, with baseline `/api/health` counts recorded before any write.
- The local database is the verification database for this run. Delete every test document this recipe creates before finishing.

- **Create a preset.** Run `curl -s -X POST http://localhost:4020/api/saved-filters -H 'Content-Type: application/json' -d '{"name":"Baku Elektronik 2025","filters":{"category":"elektronik","year":"2025","granularity":"month","sort":"reviewCount_desc"}}'`. Expect 201 with the stored filters and server timestamps.
- **Reject duplicates and foreign fields.** Repeat the same name in different letter case and expect 409. Post with an extra field or a client-sent `ownerId` and expect 400 naming the field.
- **Update and read back.** Patch the preset name, expect 200 with the new name and unchanged filters, then `GET /api/saved-filters/:id` returns the same document.
- **Create annotations.** Post one annotation for a real productId from `/api/products?page=1&pageSize=1` and one for category `elektronik`, both 201. Repeating either target returns 409. A well-formed but unknown productId returns 422.
- **Reject target mutation.** Patch an annotation with a different `targetKey` and expect 400. Patch only `status` to `selesai` and expect 200 with the target unchanged.
- **List and export.** List `GET /api/annotations?targetType=product&targetKeys=<productId>` and confirm exactly the created annotation. Download `GET /api/annotations/export.csv?targetType=product` and confirm header plus rows match the JSON page for the same parameters, including a note containing a comma and a quote surviving CSV parsing.
- **Delete and re-read.** Delete the preset and both annotations expecting 204 each, then GET each id expecting 404. Re-run `/api/health` and `/api/summary` and confirm both equal the baseline recorded at the start.
- **Drive the frontend preset flow.** In the browser, set `Kategori` to `elektronik` and `Tahun review` to `2025`, activate `Simpan tampilan`, type a name starting with `Baku`, and activate `Simpan`. A chip with that name appears under the filter card. Screenshot it to `artifacts/verify/crud-pengguna/preset-tersimpan.png`. Apply a different filter, then activate the preset chip and confirm the selects return to Elektronik and 2025.
- **Drive the frontend annotation flow.** Activate `Tandai` on the first product row. The dialog title is `Tandai item`. Set status `Perlu dicek`, tick `Pantau produk ini`, type a note starting with `baku browser`, and activate `Simpan catatan`. The row then shows the status and `Ubah tanda`, and reopening it shows the `Ubah tanda` dialog title. Screenshot the open form before saving to `artifacts/verify/crud-pengguna/form-anotasi.png`. Open the `Tindak Lanjut` nav link, confirm the annotation is listed in the `Tindak Lanjut Saya` panel, and screenshot the panel to `artifacts/verify/crud-pengguna/panel-catatan.png`.
- **Check status chips and the empty guide.** With annotations present, the panel shows `Semua` plus the three status chips with counts (`Perlu dicek · N`, `Dipantau · N`, `Selesai · N`, each counted with `pageSize=1`). Activate the `Perlu dicek` chip and confirm the list narrows; activate it again (or `Semua`) to clear the filter. After deleting every annotation with no panel filter active, the toolbar and pagination are hidden and only the guide with the `Pilih produk atau kategori untuk ditandai` link to `#produk-penyebab` remains.
- **Proof.** Save the create, duplicate, patch, and 422 responses plus the CSV download under `artifacts/verify/crud-pengguna/` with the failing and succeeding status codes recorded in the file names or a sibling summary.

## Gotchas

- A 404 deliberately covers both missing documents and documents owned by someone else, so existence never leaks across owners. With the single default owner both cases look identical locally.
- Annotation target existence is checked against the verified dataset only at creation. Deleting or re-importing products afterwards does not cascade into annotations, and importer runs only clear `products` and `reviews`.
- `targetKeys` on the list endpoint requires a valid `targetType` in the same request. Product keys must be numeric and category keys must be slugs.
- Unique indexes are created idempotently before the first user-collection operation. A duplicate-key failure from MongoDB is translated to 409 in exactly one place per resource.
- Test documents use clearly named values starting with `Baku`. Never verify CRUD against a production deployment database, and always delete what the recipe created.
- The annotation form and the delete confirmation are shadcn/Radix Dialogs rendered in a portal, so take a fresh snapshot after opening them before looking for their fields. The dialog titles are `Tandai item` / `Ubah tanda`, `Batal` still closes by button or Escape, and the watched checkbox is still named by its label (`Pantau produk ini` / `Pantau kategori ini`, panel filter `Hanya yang dipantau`).
- Closing the annotation form by Escape, `Batal`, the close (X) button, or a successful `Simpan catatan` returns keyboard focus to the exact button that opened it (`Tandai`, `Ubah tanda`, or `Ubah`). Judging focus after a close by a following Tab stop is not enough: the active element itself should be that button again.
- In the delete confirmation, `Batal` (initial focus) returns focus to the `Hapus` button or preset `×` button that opened it. Confirming a deletion instead lands focus on the `Tindak Lanjut Saya` section for an annotation, or on `Simpan tampilan` for a preset, because the clicked row or chip is gone.
- Saving or cancelling the `Simpan tampilan` preset form returns focus to the `Simpan tampilan` button. When pagination lands on the first or last page, the just-used `Sebelumnya`/`Berikutnya` button disables and focus moves to the `Halaman …` text beside it in both paginations.
