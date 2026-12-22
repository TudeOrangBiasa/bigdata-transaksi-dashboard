# Dashboard Sentimen Review Tokopedia

Repo UAS mata kuliah Big Data. Project ini mencari dataset e-commerce nyata, mengolahnya menjadi platform dashboard, dan memakainya membantu owner atau penjual marketplace mengambil keputusan bisnis dari suara pembeli. Dataset yang dipakai adalah Tokopedia Product and Review Dataset dari Kaggle: 5.410 produk unik dan 1.228.798 review berbahasa Indonesia setelah deduplikasi.

Dashboard menjawab pertanyaan yang berulang ditanyakan owner: produk dan kategori mana yang paling banyak dikeluhkan, apa penyebab rating rendah yang paling dominan, bagaimana sentimen teks pembeli berubah dari waktu ke waktu, dan produk mana yang paling banyak dibicarakan pembeli. Semua angka dihitung di server lewat aggregation pipeline MongoDB. Browser hanya menggambar kartu, grafik, dan tabel dari JSON yang sudah berupa angka final.

## Konteks, masalah, dan solusi

**Konteks.** Keputusan bisnis di marketplace sering dibuat dari review pembeli, tetapi review mentah berjumlah jutaan, berbentuk teks bebas, dan tersebar dalam struktur produk yang bersarang. Owner membutuhkan ringkasan yang bisa ditanya ulang dengan filter berbeda tanpa menghitung ulang dari berkas mentah setiap kali.

**Masalah.** Data mentah memiliki beberapa kendala sekaligus:

1. Struktur bersarang dan ukuran besar. Satu berkas JSON berisi 5.553 objek produk (663 MB) dan tiap produk membawa daftar review sendiri, total 1.346.623 entri review di berkas sumber.
2. Duplikasi di berkas sumber. Sebagian objek produk muncul lebih dari sekali dengan daftar review yang sama persis, sehingga hitungan mentah menggandakan 117.825 review.
3. Skema tidak seragam. Harga bertipe string ("None" bila kosong), `count_sold` kosong pada sebagian produk, kategori berbentuk `slug|subkategori` dengan sebagian nilai kosong, dan waktu review berbentuk epoch detik dari 2015 sampai 2025.
4. Rating sangat miring dan teks tidak selalu ada. 90% review memberi rating 5, dan hanya 87,3% review unik yang memiliki teks. Rata-rata rating saja menyembunyikan keluhan yang terkonsentrasi pada sebagian kecil review.

**Solusi yang ditawarkan.** Project mengolah data dalam tiga tahap:

1. **Pengolahan sekali jalan.** Importer membaca berkas secara streaming, menggabungkan produk duplikat menurut `product_id`, membuang review duplikat menurut `review_id`, menormalkan harga dan waktu, lalu memberi label sentimen pada teks review dengan leksikon Bahasa Indonesia berbasis rule.
2. **Penghitungan di tempat data berada.** Setiap pertanyaan dashboard diterjemahkan menjadi aggregation pipeline MongoDB di sisi server. Rating bintang dan sentimen teks disimpan sebagai dua sinyal terpisah, sehingga gap di antara keduanya (misalnya rating tinggi dengan teks mengeluh) tetap terbaca.
3. **Keputusan dari satu halaman.** Owner mengganti filter kategori atau tahun, lalu membaca kartu ringkasan, tren review beserta laju rating rendahnya, review per kategori, produk paling banyak direview, penyebab rating rendah yang paling dominan, dan catatan yang dirangkum otomatis dari angka yang sedang tampil.

Hasil akhirnya adalah dashboard satu halaman untuk membaca kesehatan produk dan layanan dari 1.228.798 review unik, dengan angka yang dapat diverifikasi silang lewat skrip Python independen yang disertakan di repo.

## Teknologi yang dipakai

| Bagian | Teknologi | Perannya di project ini |
| --- | --- | --- |
| Penyimpanan dan agregasi | MongoDB | Menyimpan koleksi `products` dan `reviews`, menghitung semua metrik dashboard lewat aggregation pipeline |
| Import data | Node.js + `stream-json` | Membaca berkas JSON 663 MB secara streaming per objek produk, meledakkan review, deduplikasi, dan pengayaan sentimen |
| Sentimen teks | Leksikon rule-based (`src/sentiment.js`) | Memberi skor dan label positif, negatif, atau campuran dari kata positif dan negatif review Bahasa Indonesia, dengan penanganan negasi |
| API server | Node.js + Express | Menyediakan endpoint agregasi, daftar produk berpaginasi, CRUD preset dan anotasi, dan menyajikan build frontend dalam satu proses |
| Frontend | React + Vite | Menampilkan filter dinamis, kartu ringkasan, dan tabel produk teratas |
| Komponen UI | shadcn/ui SDK di atas Radix (Select, Dialog, Checkbox, Label, Slot, Separator) dengan ikon Lucide | Seluruh elemen interaktif dan penampil terstruktur dashboard: Button, Input, Textarea, Card, Table, Badge, Alert, Skeleton, dan Spinner, dengan perilaku keyboard, fokus, dan portal yang aksesibel |
| Grafik | Recharts | Menggambar grafik garis tren review dan grafik batang review per kategori |
| Tampilan | Tailwind CSS | Tata letak dashboard yang responsif |
| Deploy | Docker | Satu image berisi API, build frontend, dan static server agar mudah dijalankan di server mana pun |

## Data yang dipakai

- Sumber: Kaggle `musabiam/tokopedia-product-and-review-dataset`, hasil scrape Tokopedia tahun 2025, untuk riset dan pendidikan.
- Berkas yang dipakai project: `tokopedia_products_with_review.json` (663 MB, array berisi objek produk dengan field `reviews` berupa daftar objek review). Berkas tidak ikut repo karena ukurannya; arahkan importer lewat `data/tokopedia_products_with_review.json` atau env `DATASET_FILE`. Versi CSV dari dataset yang sama tidak dipakai karena field review di dalamnya tersimpan sebagai daftar string yang lebih sulit diurai.
- Database dan koleksi: `tokopedia_review.products` dan `tokopedia_review.reviews`.
- Isi terverifikasi setelah deduplikasi: **5.410 produk unik** dari 5.553 objek produk sumber, dan **1.228.798 review unik** dari 1.346.623 entri review sumber. Sebanyak 117.825 entri review adalah duplikat persis menurut `review_id` di dalam produk yang sama.
- Review dengan teks: 1.072.812 (87,3% dari review unik). Review yang terklasifikasi sentimen leksikon (ada hit kata positif atau negatif): 830.639 (77,4% dari review berteks). Sisanya berlabel `tanpa-hit`, `campuran`, atau `null` untuk teks kosong dan teks tanpa kata yang bisa dinilai.

### Provenance dataset

Dataset resmi adalah berkas Kaggle `musabiam/tokopedia-product-and-review-dataset`. Berkas JSON diunduh tanpa berlangganan melalui endpoint unduhan dataset Kaggle:

```bash
mkdir -p data
curl -L -o /tmp/tokopedia.zip "https://www.kaggle.com/api/v1/datasets/download/musabiam/tokopedia-product-and-review-dataset"
unzip -p /tmp/tokopedia.zip tokopedia_products_with_review.json > data/tokopedia_products_with_review.json
```

Verifikasi berkas: `tokopedia_products_with_review.json` berukuran 694.790.245 byte dengan sha256 `48da3eca1a0b37f79be7109f121a3f138d9a5ad477bca9e4f7da279a4bb43033`. Objek pertama adalah produk `268823794`, rentang waktu review 2015-03-27 sampai 2025-11-28 (review terakhir sebelum snapshot scrape). Harga, `count_sold`, dan stok di dataset adalah keadaan katalog pada saat scrape, bukan deret waktu historis, sehingga tidak dipakai untuk menghitung pendapatan masa lalu.

## Menjalankan project

Syarat: Node.js 22 dan MongoDB yang bisa diakses lewat `MONGODB_URI`. Contoh MongoDB lokal yang teruji adalah service lerd `mongo`. Urutan perintah persis:

Mode production menyajikan build React dan API dalam satu proses Node:

```bash
npm install
npm run import
npm run build
npm start
```

Lalu buka http://localhost:4020

Deploy satu container (Node API, build frontend, dan static server dalam satu proses). Folder `dist/` saja tidak cukup karena halaman membaca angka dari API di origin yang sama:

```bash
docker build -t bigdata-transaksi-dashboard .
docker run -d --name bigdata-dashboard -p 4020:4020 \
  -e PORT=4020 \
  -e MONGODB_URI="mongodb://USERNAME:PASSWORD@HOST_MONGO:27017/tokopedia_review?authSource=admin" \
  bigdata-transaksi-dashboard
```

Untuk container deploy, berkas dataset dimasukkan terpisah ke folder `data/` di server (tidak ikut image), lalu importer dijalankan sekali di dalam container itu:

```bash
docker compose run --rm -v "$PWD/data:/app/data" bigdata-dashboard node src/import.js
```

Mode pengembangan frontend memakai Vite terpisah pada port 5173 yang mem-proxy `/api` ke backend port 4020. Jalankan backend di satu terminal:

```bash
npm start
```

Lalu di terminal kedua:

```bash
npm run dev:frontend
```

Lalu buka http://localhost:5173.

Uji cepat tanpa import penuh memakai 20 produk pertama dari berkas sumber (sekitar 2.800 review). Perintah ini tetap mengganti seluruh isi database, jadi hanya untuk pengembangan lokal:

```bash
npm run import:sample
npm run build
npm start
```

Perintah lain:

```bash
# Verifikasi silang independen (streaming per objek, server tidak perlu jalan)
python3 scripts/verifikasi-python.py data/tokopedia_products_with_review.json

# Validasi sentimen leksikon dan invarian koleksi hasil import (server tidak perlu jalan)
node scripts/validasi-sentimen.js

# Ekspor ringkasan agregasi dashboard ke JSON kecil (server harus jalan)
npm run export-summary

# Sinkronkan statistik ringkasan produk dari reviews ke products
node scripts/sync-product-stats.mjs

# Uji fitur CRUD, import CSV, dan ML (server harus jalan)
BASE_URL=http://localhost:4020 npm run test:features

# Latih ulang model ML sentimen (opsional, butuh Python + scikit-learn)
python3 -m venv /tmp/mlvenv
/tmp/mlvenv/bin/pip install -r ml/requirements.txt
node scripts/export-ml-samples.mjs /tmp/ml-samples.jsonl 15000
/tmp/mlvenv/bin/python ml/train_sentiment.py /tmp/ml-samples.jsonl
```

Isi `.env`:

```ini
PORT=4020
MONGODB_URI=mongodb://USERNAME:PASSWORD@127.0.0.1:27017/tokopedia_review?authSource=admin
```

Untuk MongoDB lokal bawaan lerd (`lerd service` preset `mongo`), username dan password bawaannya adalah `root` dan `lerd`, jadi URI lokalnya `mongodb://root:lerd@127.0.0.1:27017/tokopedia_review?authSource=admin`. Berkas `.env` tercantum di `.gitignore` dan tidak ikut repo.

## Cara kerja

Project berjalan dalam dua tahap besar. Tahap pertama adalah pengolahan sekali jalan: dataset JSON diubah menjadi dua koleksi MongoDB oleh importer. Tahap kedua berjalan setiap halaman dibuka atau filter diubah: frontend meminta angka ke API, MongoDB menghitung agregasinya, dan browser menggambar hasilnya.

```mermaid
flowchart LR
    A["tokopedia_products_with_review.json<br/>5.553 objek produk, 663 MB"] --> B["src/import.js<br/>streaming, dedupe, explode, sentimen"]
    B --> C[("MongoDB<br/>products + reviews")]
    C --> D["src/server.js<br/>Express API agregasi"]
    D --> E["frontend/src/App.jsx<br/>React + Recharts + Tailwind + shadcn/ui"]
    E --> F["Owner membaca<br/>kartu, grafik, tabel, catatan"]
```

### Pengolahan data: dari JSON menjadi keputusan

Importer di `src/import.js` adalah satu-satunya jembatan dari berkas sumber ke database. Alurnya dibuat streaming karena berkas sumber berukuran 663 MB:

```mermaid
flowchart TD
    A["Dataset JSON<br/>5.553 objek produk"] --> B["stream-json streamArray<br/>baca per objek produk"]
    B --> C["Gabung produk duplikat<br/>menurut product_id"]
    C --> D["Explode reviews<br/>satu review menjadi satu dokumen"]
    D --> E{"review_id<br/>sudah pernah dilihat?"}
    E -- "sudah" --> F["Buang duplikat<br/>117.825 entri"]
    E -- "belum" --> G["Normalisasi field<br/>harga, epoch, kategori"]
    G --> H["Hitung sentimen leksikon<br/>posHits dan negHits"]
    H --> I["insertMany batch 2000<br/>ke koleksi reviews"]
    I --> J["Batch produk selesai<br/>insert ke koleksi products"]
    J --> K["Buat index dan<br/>verifikasi hitungan akhir"]
```

Urutan kerjanya persis sebagai berikut:

1. Kedua koleksi target dikosongkan dulu, jadi menjalankan `npm run import` berulang menghasilkan hitungan akhir yang sama. Sifat ini membuat importer aman dijalankan ulang untuk demo, termasuk bila proses sebelumnya berhenti di tengah jalan.
2. Berkas dibaca lewat `stream-json/streamers/stream-array.js`. Satu objek produk dibaca, review di dalamnya dilepas satu per satu, lalu produk berikutnya dibaca. Array utuh dan daftar review utuh tidak pernah berada di memori sekaligus, sehingga import penuh selesai dalam sekitar 50 detik pada pengujian.
3. Produk digabung menurut `product_id`: objek produk duplikat di sumber memakai metadata kemunculan pertama, dan `reviewCount` produk adalah jumlah review unik miliknya. Review dibuang bila `review_id` sudah pernah dimasukkan, karena seluruh duplikat di sumber terbukti berada dalam produk yang sama.
4. Normalisasi field dilakukan saat import: harga string digit menjadi angka rupiah (`"None"` menjadi null, format lain dicatat sebagai anomali), `category` dipecah menjadi kategori induk dan subkategori, serta `review_time` epoch detik menjadi `reviewDate` bertipe Date. `count_sold` yang kosong tetap null dan tidak diubah menjadi 0, karena kosong berarti tidak tercatat, bukan belum terjual.
5. Sentimen teks dihitung dari `message` memakai `src/sentiment.js`: token huruf kecil (termasuk singkatan negator seperti `tdk` dan `nggak`, serta huruf memanjang seperti `bagusss` yang dirapatkan), negasi membalik kata berikutnya, hasilnya `posHits`, `negHits`, skor, dan label `positif`, `negatif`, `campuran`, `tanpa-hit`, atau `null` untuk teks kosong. Field `hasText` disimpan terpisah supaya review tanpa teks tidak pernah tercampur ke denominator sentimen.
6. Review dimasukkan per batch 2.000 dokumen dengan `insertMany` mode tidak berurutan. Produk gabungan dimasukkan setelah semua objek sumber selesai dibaca.
7. Terakhir importer membuat index dan mencetak rekonsiliasi: objek produk sumber, produk unik, entri review sumber, review unik, review berteks, duplikat yang dibuang, dan harga anomali. Bila review unik tidak sama dengan selisih entri sumber dikurangi duplikat, import dinyatakan gagal diperiksa.

Hasil akhir tahap ini adalah dua koleksi, `products` berisi 5.410 dokumen dan `reviews` berisi 1.228.798 dokumen siap ditanya oleh API.

### Cara dashboard menjawab satu filter

Setiap kali halaman dibuka atau owner mengganti filter kategori atau tahun, frontend memanggil lima endpoint agregasi sekaligus dengan parameter filter yang sama. Server menerjemahkan filter itu menjadi tahap `$match` (rentang tahun memakai kalender Asia/Jakarta), menjalankan pipeline MongoDB, dan mengembalikan JSON kecil yang sudah berupa angka final.

```mermaid
sequenceDiagram
    participant Owner
    participant Browser as Browser React
    participant API as Express src/server.js
    participant Mongo as MongoDB
    Owner->>Browser: pilih kategori dan tahun
    Browser->>API: GET /api/summary, /api/by-category, /api/trend, /api/top-products, /api/bad-reasons
    API->>Mongo: aggregation pipeline dengan filter $match
    Mongo-->>API: JSON hasil agregasi
    API-->>Browser: JSON angka final
    Browser-->>Owner: kartu, grafik Recharts, tabel, penyebab, catatan
```

Pembagian kerjanya selalu tetap: MongoDB menghitung, Express meneruskan, browser hanya menggambar. Karena itu angka di kartu, grafik, tabel, dan catatan selalu berasal dari pipeline yang sama dan tidak mungkin saling bertentangan.

`npm run build` menghasilkan folder `dist/` yang disajikan server production bersama API dalam satu proses Node, sehingga satu origin melayani halaman dan datanya sekaligus. Mode pengembangan memakai `npm run dev:frontend` (Vite port 5173 dengan proxy `/api` ke backend).

## Endpoint dan query agregasinya

Semua endpoint agregasi menerima filter opsional `category` (slug kategori induk, daftar lengkapnya tersedia di `/api/filters`) dan `year` (empat digit dari `reviewDate`, batas tahunnya memakai zona Asia/Jakarta). Filter tersebut diubah server menjadi tahap `$match` berikut:

```js
// contoh buildReviewMatch untuk category elektronik dan year 2025
{
  category: "elektronik",
  reviewDate: { $gte: Date("2024-12-31T17:00:00Z"), $lt: Date("2025-12-31T17:00:00Z") }
}
```

### GET /api/health

`estimatedDocumentCount()` pada `products` dan `reviews`, ditambah tanggal review terbaru. Dipakai badge dataset di dashboard.

### GET /api/filters

Daftar kategori induk beserta jumlah produk dan reviewnya, serta daftar tahun review yang tersedia (dihitung dengan timezone Asia/Jakarta). Dipakai mengisi pilihan filter, jadi nilai filter selalu cocok dengan isi database.

### GET /api/summary

Total review, review berteks, review terklasifikasi sentimen, produk yang direview, rata-rata rating, persentase positif dari review terklasifikasi, review rating rendah, dan rasio balasan penjual. Persentase sentimen selalu memakai review terklasifikasi sebagai denominator, bukan seluruh review. Rata-rata rating dihitung dari seluruh review dalam filter termasuk yang tanpa teks. Skor sentimen rata-rata adalah rata-rata selisih hit kata positif dan negatif per review terklasifikasi, bukan skala 0 sampai 5.

### GET /api/by-category

Per kategori induk: jumlah review, rata-rata rating, skor sentimen rata-rata, persentase positif, dan persentase rating rendah. Diurutkan dari review terbanyak dengan tie-breaker nama kategori agar urutan stabil antar request.

### GET /api/trend

Jumlah review per bulan secara bawaan, atau per tahun bila `granularity=year`, lengkap dengan jumlah rating rendah, rata-rata rating, dan laju rating rendah pada periode itu. Bucket waktu memakai timezone Asia/Jakarta. Nilai granularity selain `year` dianggap `month`.

### GET /api/top-products

Produk dengan jumlah review unik terbanyak, `limit` dibatasi 1 sampai 50. Tiap baris berisi nama produk, kategori, harga snapshot, jumlah review, rata-rata rating, persentase positif, dan persentase rating rendah.

### GET /api/products

Daftar produk teragregasi dengan pencarian nama produk `q` maksimal 80 karakter yang di-escape di server, filter `category` dan `year` yang sama seperti endpoint lain, sort allowlist (`reviewCount_desc`, `reviewCount_asc`, `avgRating_desc`, `avgRating_asc`, `lowRatingShare_desc`, `positiveShare_desc`, `priceIdr_asc`, `priceIdr_desc`, `name_asc`), serta pagination `page` mulai 1 dan `pageSize` 1 sampai 100. Semua sort diakhiri pemecah seri `productId` menaik sehingga urutan stabil antar request. Responsnya envelope `{ data, total, page, pageSize, totalPages }` dengan baris yang bentuknya sama seperti `/api/top-products`. Parameter di luar aturan dibalas 400 dengan objek `{ error, fields }`.

### GET /api/products/export.csv

Ekspor CSV satu halaman produk dengan parameter yang sama persis seperti `/api/products`, mengikuti pola Tugas Pertama bahwa berkas selalu cocok dengan halaman yang sedang ditampilkan. Header kolom adalah `productId,productName,category,label,priceIdr,reviewCount,avgRating,positiveShare,lowRatingShare`. Nilai teks yang mengandung koma, tanda kutip, atau baris baru dikutip sesuai aturan CSV. Unduhan memakai header `Content-Disposition: attachment`.

### GET /api/bad-reasons

Penyebab rating rendah yang paling sering muncul dari field `badReasons` pada review rating 1 sampai 2, beserta pangsa terhadap seluruh review rating rendah dalam filter yang sama. Backend mengurai alasan gabungan seperti "Kualitas barang bermasalah, Kemasan tidak aman" menjadi dua alasan terpisah saat import. Di antarmuka, panjang batang dinormalisasi terhadap penyebab terbanyak dalam filter yang sama, sementara angka dan persentase tetap dihitung dari seluruh review rating 1 sampai 2.

### CRUD preset filter dan anotasi

Dua resource milik pengguna hidup pada koleksi sampingan `saved_filters` dan `annotations` di database yang sama, terpisah dari dataset terverifikasi `products` dan `reviews` yang hanya dibaca. Importer hanya mengosongkan dua koleksi dataset, sehingga menjalankan ulang import tidak menghapus preset dan anotasi. Dashboard belum memiliki autentikasi, jadi pemilik tunggal diturunkan server dari variabel lingkungan `DASHBOARD_OWNER_ID` dengan bawaan `dashboard-owner`. Client dilarang mengirim `ownerId`, dan field asing pada body ditolak. Semua endpoint tulis memakai body JSON dengan batas 16kb dan galat berbentuk `{ error, fields }`. Kode statusnya konsisten, yaitu 201 untuk buat, 200 untuk ambil dan ubah, 204 untuk hapus, 400 untuk bentuk request salah, 404 untuk tidak ditemukan atau bukan milik pemilik, 409 untuk duplikat nama preset atau target anotasi, dan 422 khusus untuk target anotasi yang bentuknya valid tetapi tidak ditemukan di dataset terverifikasi.

| Metode dan path | Fungsi |
| --- | --- |
| `GET /api/saved-filters` | Daftar preset filter milik pemilik dengan search nama, sort `createdAt_desc` atau `name_asc`, serta pagination yang sama seperti `/api/products` |
| `POST /api/saved-filters` | Membuat preset dari `{ name, filters: { category, year, granularity, sort } }`. Nama dipangkas 1 sampai 60 karakter dan unik per pemilik tanpa peduli huruf besar kecil |
| `GET /api/saved-filters/:id` | Mengambil satu preset |
| `PATCH /api/saved-filters/:id` | Mengubah nama dan atau filters preset dengan warisan nilai yang tidak dikirim |
| `DELETE /api/saved-filters/:id` | Menghapus preset |
| `GET /api/annotations` | Daftar anotasi dengan filter `targetType`, `status`, `isWatched`, `targetKeys`, dan pencarian `q` pada catatan maksimal 200 karakter |
| `GET /api/annotations/export.csv` | Ekspor CSV satu halaman anotasi mengikuti filter daftar yang sama, dengan label terbaca produk atau kategori |
| `POST /api/annotations` | Membuat anotasi untuk satu produk atau kategori. Target harus ditemukan di dataset terverifikasi dan tepat satu anotasi berlaku per target |
| `GET /api/annotations/:id` | Mengambil satu anotasi |
| `PATCH /api/annotations/:id` | Mengubah `status`, `isWatched`, dan `note`. Target tidak dapat diubah sesudah dibuat |
| `DELETE /api/annotations/:id` | Menghapus anotasi |

Status anotasi adalah enum `perlu_dicek`, `dipantau`, atau `selesai`. `isWatched` menandai pantauan pada dokumen yang sama, bukan koleksi tersendiri. Catatan dibatasi 500 karakter sesudah pangkasan.

Tombol Tambah Catatan di tab Tindak Lanjut membuka dialog pilih target lebih dulu. Pengguna memilih jenis target (Kategori atau Produk) dan itemnya sebelum formulir catatan terbuka; tidak ada target yang dipilih otomatis. Tombol Tandai pada baris kategori atau produk tetap membawa target item tersebut karena pengguna mengklik item yang dimaksud.

### CRUD produk dan ulasan

Koleksi `products` dan `reviews` kini bisa dikelola lewat dashboard dan API. Statistik ringkasan produk (`reviewCount`, `avgRating`, `positiveShare`, `lowRatingShare`) disimpan di dokumen produk dan dihitung ulang setiap ulasan dibuat, diubah, dihapus, atau diimpor. Daftar produk tanpa filter tahun membaca koleksi `products` langsung sehingga produk baru tanpa ulasan tetap muncul; filter tahun tetap memakai agregasi `reviews` agar statistiknya sesuai rentang tahun.

| Metode dan path | Fungsi |
| --- | --- |
| `GET /api/products/:productId` | Mengambil metadata satu produk |
| `POST /api/products` | Membuat produk baru dengan `name` wajib, `productId` opsional (otomatis dari ID tertinggi + 1), plus `category`, `subcategory`, `priceIdr`, `soldCount`, `stock`, `shopLocation`, `productUrl` |
| `PATCH /api/products/:productId` | Mengubah metadata produk. Perubahan nama, kategori, subkategori, dan harga diteruskan ke seluruh ulasan produk tersebut |
| `DELETE /api/products/:productId` | Menghapus produk beserta ulasannya, anotasi produk itu, dan keputusan ML terkait |
| `POST /api/products/:productId/reviews` | Menambah ulasan baru: `rating` 1 sampai 5 wajib, `reviewId` opsional (dibuat otomatis), `message`, `reviewDate`, `variantName`, `badReasons`, `hasSellerResponse`, `reviewLike` |
| `PATCH /api/reviews/:id` | Mengubah ulasan dan menghitung ulang sentimen leksikon serta `badReasons` |
| `DELETE /api/reviews/:id` | Menghapus satu ulasan dan memperbarui statistik produk |

Nilai sentimen ulasan baru dihitung memakai leksikon yang sama dengan importer. Respons detail dan respons tulis ulasan menyertakan `mlInsight` berisi saran model ML (label, confidence, alasan token) yang bukan label final.

### Import CSV

`POST /api/import/csv?dryRun=1` memvalidasi CSV tanpa menulis, sedangkan `POST /api/import/csv` menulis hanya jika seluruh baris valid. Body dikirim sebagai `text/csv` dengan batas 10 MB. Jenis CSV dideteksi dari header:

1. Produk: kolom wajib `product_id` dan `name`; kolom opsional `category`, `subcategory`, `price_idr`, `sold_count`, `stock`, `shop_location`, `product_url`. Baris dengan `product_id` yang sudah ada diperbarui (upsert), dan perubahan metadata diteruskan ke ulasan produk tersebut.
2. Ulasan: kolom wajib `review_id`, `product_id`, `rating`; kolom opsional `message`, `review_date`, `variant_name`, `bad_reasons`, `review_like`, `has_seller_response`. Produk harus sudah ada di database dan `review_id` tidak boleh duplikat. Sentimen leksikon dihitung saat import, lalu statistik produk yang terlibat dihitung ulang.

Respons validasi berisi `type`, `totalRows`, `validRows`, `invalidRows`, `errors` (nomor baris dan pesan) serta `sample`. Respons commit menambahkan `created` dan `updated` untuk produk atau `inserted` untuk ulasan. Dialog Import CSV di tab Produk dan Keluhan menyediakan unduh template, validasi, lalu tombol import setelah semua baris valid.

### Insight ML untuk dicek owner

Model sentimen ringan dilatih offline dengan scikit-learn (open source) memakai TF-IDF 1-2 gram dan Logistic Regression. Artefak model ada di `ml/sentiment-model.json` (sekitar 710 KB) dan dieksekusi di Node tanpa service tambahan; inferensi hanya untuk sejumlah kecil ulasan yang ditampilkan. Label latih memakai bintang sebagai weak label (rating 1-2 negatif, 4-5 positif) dan dievaluasi pada test set terpisah di `ml/metrics.json`. Model ini adalah insight, bukan pengganti leksikon; label leksikon di database tidak ditimpa.

| Metode dan path | Fungsi |
| --- | --- |
| `GET /api/ml/insights?limit=5` | Mengambil ulasan berleksikon `tanpa-hit` yang belum diputuskan, berisi `mlLabel`, `mlConfidence`, `mlReasons`, plus versi dan metrik model |
| `POST /api/ml/insights/:reviewId/decision` | Menyimpan keputusan owner: `decision` salah satu `disetujui`, `dikoreksi`, atau `diabaikan`; `correctedLabel` wajib untuk `dikoreksi` |
| `DELETE /api/ml/insights/:reviewId/decision` | Menghapus keputusan (reset) untuk ulasan tersebut |

Keputusan disimpan di koleksi `ml_feedback` per `ownerId` dan `reviewId`. Panel Insight ML di tab Ringkasan menampilkan saran beserta tombol Setujui, Koreksi ke label sebaliknya, dan Abaikan; setelah diputuskan ulasan keluar dari antrean saran. Badge Insight ML di dialog detail produk hanya menandai saran model dengan confidence, tetap terpisah dari label leksikon.

## Fitur dashboard

- CRUD produk dan ulasan: tambah, ubah, dan hapus produk (dengan konfirmasi dan cascade ulasan) serta tambah, ubah, dan hapus ulasan di dialog detail produk.
- Import CSV produk dan ulasan dengan validasi dry-run, template, dan laporan baris bermasalah sebelum menulis ke MongoDB.
- Insight ML untuk ulasan `tanpa-hit` dengan tombol Setujui, Koreksi, dan Abaikan yang disimpan sebagai keputusan owner; badge ML juga tampil di daftar ulasan mentah.
- Tiga kartu keputusan di Ringkasan: kategori yang perlu diperbaiki dulu beserta keluhan utamanya, kepuasan dan respon penjual (persentase positif, keluhan 1-2, dan rasio balasan penjual dari basis ulasan berteks), serta volume review dengan rata-rata rating dan puncak periode.
- Grafik garis tren per bulan (atau per tahun lewat pilihan Tren per) yang menampilkan total review dan rating rendah sekaligus, dengan titik puncak volume review ditandai.
- Grafik batang horizontal jumlah review per kategori teratas, dengan ringkasan rata-rata rating, persentase positif, dan persentase rating rendah per kategori. Legenda rating rendah tertinggi hanya tampil bila kategori berisiko termasuk dalam delapan kategori yang digambar.
- Panel penyebab rating rendah: alasan terstruktur terbanyak beserta pangsa dan batang proporsinya.
- Tabel produk paling banyak direview: harga snapshot, jumlah review, rata-rata rating, dan persentase positif.
- Filter kategori dan tahun yang berlaku untuk semua kartu, grafik, tabel, dan panel.
- Bilah navigasi lengket untuk lompat antar bagian (Ringkasan, Tren & Kategori, Produk & Keluhan, Tindak Lanjut) dengan penanda bagian yang sedang dibaca, plus tombol kembali ke atas.
- Tombol reset filter yang hanya satu terlihat pada satu posisi gulir, ringkasan filter aktif pada bilah navigasi saat kartu filter tergulir keluar, dan filter yang ikut tercatat di URL sehingga tampilan terfilter bisa dibagikan dan tetap ada setelah halaman dimuat ulang.
- Tabel produk yang bisa dicari namanya, diurutkan lewat sort allowlist server, dinavigasi per halaman, dan diunduh sebagai CSV halaman aktif, dilengkapi tombol Tambah Produk, Import CSV, Ubah, dan Hapus.
- Preset tampilan filter yang disimpan pengguna, diterapkan dengan satu klik, dan dihapus lewat dialog konfirmasi.
- Catatan keputusan per produk dan per kategori dengan status tindak lanjut dan pilihan pantauan, lengkap dengan panel Tindak Lanjut Saya. Panel menampilkan chip hitungan per status (Perlu dicek, Dipantau, Selesai) yang bisa diklik untuk menyaring daftar, hanya tampilkan panduan satu langkah ke bagian Produk dan Keluhan saat masih nol catatan, dan saat ada catatan bisa difilter, dicari, dinavigasi, diubah, dihapus, dan diekspor sebagai CSV.

## Hasil agregasi kunci (review unik, terverifikasi)

Ringkasan semua data terfilter:

| Ukuran | Nilai |
| --- | --- |
| Produk unik di katalog | 5410 |
| Produk yang punya review | 4083 |
| Total review unik | 1228798 |
| Review dengan teks | 1072812 |
| Review terklasifikasi sentimen | 830639 |
| Rata-rata rating | 4.82 |
| Sentimen positif dari yang terklasifikasi | 92,76% |
| Review rating 1 sampai 2 | 28357 (2,31%) |
| Penjual membalas review | 65,69% |

Label sentimen dari 1.228.798 review unik: positif 770.470, negatif 36.215, campuran 23.954, tanpa-hit 227.572, dan null 170.587 (review tanpa teks dan teks tanpa kata yang bisa dinilai).

Per kategori teratas berdasarkan jumlah review:

| Kategori | Review | Rata-rata rating | Positif | Rating rendah |
| --- | --- | --- | --- | --- |
| Perawatan Tubuh | 171740 | 4.86 | 90,95% | 1,59% |
| Elektronik | 120339 | 4.74 | 91,90% | 3,81% |
| Rumah Tangga | 118128 | 4.77 | 91,77% | 2,87% |
| Kecantikan | 112491 | 4.86 | 90,71% | 1,48% |
| Olahraga | 112081 | 4.81 | 94,63% | 2,08% |
| Makanan & Minuman | 69883 | 4.87 | 92,88% | 1,58% |
| Kantor & ATK | 68760 | 4.77 | 93,55% | 3,32% |
| Komputer & Laptop | 65704 | 4.90 | 95,52% | 1,02% |

Penyebab rating rendah terbanyak (dari 28.357 review rating 1 sampai 2): Kualitas barang bermasalah 6.469 (22,81%), Pengiriman lama 2.604 (9,18%), Pelayanan penjual kurang 2.588 (9,13%), Tidak lengkap/salah kirim 1.907 (6,72%), dan Kemasan tidak aman 1.838 (6,48%).

Bulan review terbanyak adalah 2025-09 dengan 51.181 review dan rata-rata rating 4,77. Volume review per tahun naik dari 48 review pada 2015 menjadi 419.217 review pada 2025, sehingga tren jangka panjang lebih banyak mencerminkan pertumbuhan volume review di katalog hasil scrape daripada perubahan kualitas semata. Produk dengan review unik terbanyak adalah "COD LACOOK rak toilet rak serbaguna square rak dapur rak susun 4 tingkat dengan roda" (9.757 review, rata-rata rating 4,57).

## Verifikasi silang

Cara kedua yang independen adalah `scripts/verifikasi-python.py`. Skrip itu mengurai berkas sumber yang sama secara streaming (`json.JSONDecoder.raw_decode` per objek produk, array utuh tidak dimuat) lalu menerapkan aturan deduplikasi yang sama dan menghitung ulang jumlah produk unik, review unik, review berteks, rata-rata rating, distribusi rating, hitungan per kategori, penyebab rating rendah, produk teratas, dan bulan puncak di luar MongoDB.

Hasil perbandingan terakhir antara skrip Python dan API, semuanya cocok persis: produk unik 5410, review unik 1228798, review berteks 1072812, produk yang direview 4083, rata-rata rating 4,82, review rating rendah 28357, penyebab teratas "Kualitas barang bermasalah" 6469, produk teratas 9757 review, bulan puncak 2025-09 dengan 51181 review, serta seluruh hitungan dan rata-rata per kategori.

Cara ketiga adalah `scripts/validasi-sentimen.js` yang berjalan atas database hasil import:

1. Determinisme sentimen: 900 review sampel berstrata menurut rating dihitung ulang dari teksnya. Label, skor, `posHits`, dan `negHits` yang tersimpan cocok seluruhnya (0 mismatch).
2. Kewajaran leksikon terhadap rating pada sampel 300 review berteks per kelompok rating: kelompok rating 1 sampai 2 menghasilkan label negatif 123, positif 25, campuran 15, dan tanpa-hit 137 dari 300. Kelompok rating 4 sampai 5 menghasilkan positif 218, negatif 7, campuran 9, dan tanpa-hit 65 dari 300. Pola ini menunjukkan leksikon menangkap keluhan eksplisit pada review buruk dan pujian eksplisit pada review baik, dengan sisa teks pendek atau slang yang tidak mengandung kata leksikon.
3. Invarian konservasi atas seluruh 1.228.798 review: partisi berteks dan tanpa teks berjumlah tepat total, partisi label sentimen berjumlah tepat total, `reviewId` unik seluruhnya, dan `reviewCount` setiap produk sama dengan jumlah review unik miliknya (0 produk mismatch).

Bukti lain: `scripts/export-summary.js` mengambil jawaban endpoint yang sedang berjalan dan menulisnya ke `ringkasan-agregat.json`.

## Verifikasi formal

Tiga invariant integritas data untuk alur tulis produk, ulasan, dan anotasi dimodelkan dengan TLA+ di folder `formal/`. Sebelum middleware antrean tulis ditambahkan, TLC menemukan tiga race condition (statistik produk basi, ulasan atau anotasi yatim setelah hapus produk, dan nama produk tidak tersebar ke ulasan baru). Sesudah antrean tulis, ketiga model lulus. Ringkasan invariant, batas semesta, dan hasil TLC ada di `formal/README.md`; panduan menjalankan ulang pemeriksaan ada di `.claude/skills/data-integrity/SKILL.md`.

## Struktur folder

```text
bigdata-transaksi-dashboard/
  package.json
  components.json         (konfigurasi registry shadcn)
  eslint.config.js        (lint frontend dan server)
  Dockerfile              (image deploy satu container, node:22-alpine)
  .env.example
  .env                  (lokal, tidak wajib ikut)
  src/
    db.js               (koneksi MongoDB, db tokopedia_review)
    import.js           (importer streaming: dedupe, explode, sentimen)
    sentiment.js        (leksikon sentimen Bahasa Indonesia)
    src/
      import.js         (importer streaming dari JSON ke MongoDB)
      server.js         (Express API: agregasi, CRUD produk/ulasan, import CSV, ML)
      db.js             (koneksi MongoDB, nama koleksi, indeks)
      sentiment.js      (leksikon sentimen rule-based)
      ml.js             (inferensi ML TF-IDF + Logistic Regression)
      csv-import.js     (parser dan validasi import CSV)
      review-fields.js  (validasi dan dokumen ulasan bersama)
      product-stats.js  (hitung ulang statistik produk)
    ml/
      train_sentiment.py (pelatihan model scikit-learn)
      requirements.txt
      sentiment-model.json (artefak model untuk inferensi Node)
      metrics.json       (metrik test set dan baseline leksikon)
  vite.config.js        (root frontend, proxy /api ke 4020 untuk dev)
  frontend/
    index.html
    src/
      main.jsx
      index.css         (Tailwind dan token shadcn)
      App.jsx           (fetch API, Recharts, tabel, panel penyebab, panel Tindak Lanjut Saya)
      components/ui/    (Button, Select, Dialog, AlertDialog, Card, Table, dan komponen shadcn lain)
      lib/utils.js      (helper cn untuk menggabung kelas)
      lib/format.js     (format angka id-ID bersama)
      lib/worst-case-data.js (fixture dev ?data=worst|empty|one)
      components/charts.jsx (grafik tren dan kategori, lazy)
      components/product-form-dialog.jsx (form tambah/ubah produk)
      components/review-form-dialog.jsx (form tambah/ubah ulasan)
      components/import-csv-dialog.jsx (dialog validasi dan import CSV)
      components/ml-insight-panel.jsx (panel saran ML untuk dicek owner)
      components/annotation-target-dialog.jsx (pilih target sebelum Tambah Catatan)
      lib/api.js (fetch JSON bersama untuk komponen baru)
  dist/                 (hasil npm run build, disajikan server production)
  data/                 (berkas dataset 663 MB, tidak ikut repo)
  scripts/
    verifikasi-python.py
    validasi-sentimen.js
    export-summary.js
    export-ml-samples.mjs (ekspor sampel latih dari MongoDB)
    sync-product-stats.mjs (sinkron statistik produk dari reviews)
    test-features.mjs (uji CRUD, CSV, dan ML)
  ml/                   (skrip latih dan artefak model)
  formal/               (model TLA+ dan laporan TLC)
  README.md
```

## Kontribusi

Kontribusi dibuka untuk perbaikan project ini dalam cakupan tugas yang sama:

1. Fork repo ini, buat branch baru dengan nama pendek yang menggambarkan perubahan, lalu buat pull request dengan penjelasan singkat: masalah apa yang diperbaiki dan bagaimana cara mengujinya.
2. Sebelum mengirim pull request, pastikan `npm run build` berhasil dan dashboard masih menjawab benar lewat `npm run import:sample` (20 produk pertama) atau dataset penuh.
3. Endpoint baru mengikuti pola yang sudah ada di `src/server.js`: filter selalu dilewatkan lewat `buildReviewMatch`, angka selalu dihitung pipeline MongoDB di server, denominator metrik sentimen selalu dinyatakan eksplisit, dan batas input selalu divalidasi di server.
4. Perubahan importer, leksikon, atau pipeline wajib disertai pemeriksaan silang: jalankan `scripts/verifikasi-python.py` terhadap berkas sumber dan `scripts/validasi-sentimen.js` terhadap database, lalu pastikan keduanya cocok dengan jawaban API.
5. Dataset tidak ikut repo karena ukurannya. Jangan commit berkas di folder `data/`, berkas `.env`, atau hasil build `dist/`.
6. Jangan pernah memasukkan informasi pribadi ke README, kode, atau commit: tanpa nama orang, NIM, alamat absolut mesin lokal, dan kredensial nyata. README repo ini fokus pada produknya: tujuan, konteks masalah dan solusi, cara install, cara kerja, dan cara berkontribusi.
7. Komponen UI dashboard wajib memakai fondasi shadcn/ui SDK dari registry (`frontend/src/components/ui/`). Komponen custom hanya boleh berupa penyesuaian `className` tipis (misalnya lebar, tinggi sentuh minimum 44px, atau `tabular-nums`) di atas komponen shadcn, dan bila padanan shadcn sudah ada maka padanan itulah yang wajib dipakai, bukan elemen HTML polos yang distyling sendiri atau primitif UI baru. Sebelum mengirim pull request, `npm run lint` dan `npm run build` wajib lolos.

## Keterbatasan

- Skor sentimen leksikon adalah sentimen teks keseluruhan berbasis leksikon rule-based, bukan penilaian kualitas produk murni. Kata tentang pengiriman, kemasan, dan pelayanan ikut terhitung dalam skor yang sama. Cakupannya 830.639 dari 1.072.812 review berteks; teks slang pendek tanpa kata leksikon berlabel `tanpa-hit`.
- Insight ML adalah saran yang dilatih dari label bintang (weak label), bukan kebenaran final. Ulasan yang disarankan model wajib dicek owner lewat Setujui, Koreksi, atau Abaikan; label leksikon dan rating bintang tidak ditimpa oleh model.
- Rating sangat miring ke 5 (1.217.252 dari 1.346.623 entri sumber), jadi rata-rata rating mudah menyembunyikan masalah. Dashboard selalu menampilkan jumlah absolut dan laju rating rendah di samping rata-rata.
- Harga, `count_sold`, stok, dan status produk adalah snapshot katalog saat scrape 2025. Keduanya tidak dapat dipakai menghitung pendapatan historis per tanggal review, dan `count_sold` yang kosong berarti tidak tercatat, bukan nol terjual.
- Dataset adalah hasil scrape produk yang masih ada pada 2025, sehingga produk dan toko yang sudah tutup tidak terwakili (survivorship bias). Volume review tahun lama jauh lebih kecil dan tidak sebanding langsung dengan tahun terbaru.
- Dataset tidak memuat HPP, margin, biaya iklan riil, atau biaya retur. Dashboard menjawab pertanyaan kualitas produk, layanan, pengiriman, dan prioritas perbaikan operasional, bukan laba bersih.
- Adanya balasan penjual tidak otomatis berarti layanan baik, karena sebagian balasan adalah template otomatis. Rasio balasan dibaca sebagai sinyal perhatian penjual, bukan bukti penyelesaian keluhan.
- Hanya berjalan selama MongoDB terhubung dan `npm start` dijalankan, atau satu container Docker dari `Dockerfile` di repo ini. Tidak ada autentikasi pengguna atau pembuatan akun.
