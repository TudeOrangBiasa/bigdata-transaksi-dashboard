---
name: data-integrity
description: Formal verification of dashboard write invariants for product and review CRUD, product stats, cascade delete, annotation creation, and metadata propagation. Use when changing src/server.js write endpoints or middleware, src/product-stats.js, src/review-fields.js, src/csv-import.js, src/db.js indexes, or when asked to model-check data integrity.
---

# Data integrity formal verification

Covered code at sync commit `cdbfb61`:

- `src/server.js`: middleware `serializeApiWrites`, route produk dan ulasan (`POST/PATCH/DELETE /api/products`, `POST /api/products/:productId/reviews`, `PATCH/DELETE /api/reviews/:id`), route anotasi, route import CSV, route keputusan ML.
- `src/product-stats.js`: `recomputeProductStats`.
- `src/review-fields.js`: `buildReviewFields` dan `buildReviewDocument`.
- `src/db.js`: indeks unik `ml_feedback` dan anotasi.
- Model TLA+: `formal/StatsRace.tla`, `formal/OrphanRace.tla`, `formal/MetadataRace.tla` beserta berkas `.cfg`.

Rules verified, each in one plain sentence:

1. Setelah dua request tambah ulasan selesai, `reviewCount` tersimpan di produk harus sama dengan jumlah ulasan sebenarnya.
2. Menghapus produk tidak boleh menyisakan ulasan atau anotasi yang menunjuk produk itu.
3. Saat tidak ada request tulis berjalan, `productName` setiap ulasan harus sama dengan nama produk saat ini.

How to check a change:

1. If your change touches the covered files above, read the TLA+ models first and confirm their steps and the `lock` variable still match the code. The lock models the single request queue in `serializeApiWrites`.
2. Run `/statechart` against each model in `formal/` with its `.cfg` file. Read every result with `/statechart`; it owns the command syntax and renders each broken rule as a shortest path. Passing means TLC exhausts the small model with no rule broken.
3. If a rule breaks, compare the shortest path with the real code before changing anything. A real bug gets fixed in code. An intentional design change gets the model updated in the same change, without weakening a rule unless the owner approves.
4. When the model and code still agree and the check passes, move the sync commit in this file to the new commit.

Show the check can fail:

- `formal/before-serialization/` holds the pre-fix models and reports that found the stats, orphan, and metadata races before `serializeApiWrites` existed.
- To test a change, temporarily remove the lock guard from one model or break the matching code on a scratch branch, and confirm TLC fails on the expected rule. Do not leave the code broken.

Scope:

- Verified: ordering of writes in one Node process with the single `serializeApiWrites` queue, small universes (two review IDs, one product, one annotation).
- Not verified: read consistency while a write is in flight, deployments with more than one server instance writing the database, CSV row validation details, ML model quality, HTTP authentication, or retry semantics.
