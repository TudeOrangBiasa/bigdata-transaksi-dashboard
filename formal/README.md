# Verifikasi formal invariant data

Model TLA+ di folder ini memeriksa janji integritas data untuk operasi tulis API dashboard. Jalankan pemeriksaan dengan skill `/statechart` dan baca hasilnya lewat skill yang sama.

## Invariant yang diperiksa

1. `StatsAtRest` pada `StatsRace.tla`: setelah dua request tambah ulasan selesai, `stored` atau `reviewCount` produk harus sama dengan jumlah ulasan sebenarnya. Pelanggaran membuat angka dashboard basi.
2. `NoOrphanReview` dan `NoOrphanAnnotation` pada `OrphanRace.tla`: setelah produk dihapus, tidak boleh ada ulasan atau anotasi yang masih menunjuk produk itu. Pelanggaran meninggalkan data yatim dan laporan keliru.
3. `MetadataConsistent` pada `MetadataRace.tla`: saat tidak ada request tulis berjalan, `productName` di setiap ulasan harus sama dengan nama produk saat ini. Pelanggaran membuat detail produk menampilkan nama lama.

## Temuan sebelum perbaikan

Model tanpa kunci di `before-serialization/` menemukan tiga counterexample pada kode sebelum commit `cdbfb61`.

1. `StatsRace`: request A menambah r1 lalu membaca jumlah 1. Request B menambah r2, membaca jumlah 2, dan menulis `stored = 2`. Request A lalu menulis `stored = 1`. Saat berhenti, tersimpan 1 padahal ada 2 ulasan.
2. `OrphanRace`: tambah ulasan lolos pengecekan produk, hapus produk menjalankan hapus ulasan lalu hapus produk, dan insert ulasan berjalan sesudahnya sehingga ulasan yatim tersisa. Jalur yang sama ada untuk anotasi.
3. `MetadataRace`: tambah ulasan membaca nama produk A. Patch produk mengubah nama ke B dan menyebarkan ke ulasan yang ada. Tambah ulasan lalu menyisipkan ulasan dengan nama A.

Perbaikannya adalah middleware `serializeApiWrites` di `src/server.js`. Semua request tulis `/api` diantrekan sehingga satu operasi selesai sebelum operasi tulis lain mulai.

## Hasil sesudah perbaikan

TLC memeriksa model ber-kunci dan semua invariant lulus.

| Model | State | Step | Hasil |
| --- | --- | --- | --- |
| `StatsRace` | 13 | 14 | `TypeOK`, `StatsAtRest`, `NoDeadlock` lulus |
| `OrphanRace` | 29 | 34 | `TypeOK`, `NoOrphanReview`, `NoOrphanAnnotation`, `NoDeadlock` lulus |
| `MetadataRace` | 9 | 10 | `TypeOK`, `MetadataConsistent`, `NoDeadlock` lulus |

Model memakai semesta kecil (dua ID ulasan, satu produk) dan satu kunci tulis di satu proses Node. Sifat di luar semesta itu, misalnya konsistensi baca saat request tulis sedang berjalan atau lebih dari satu instance server, tidak dibuktikan model ini. Batas dan cakupan lengkap ada di `.claude/skills/data-integrity/SKILL.md`.
