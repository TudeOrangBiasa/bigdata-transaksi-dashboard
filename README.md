# Dashboard Transaksi Big Data

Repo UAS mata kuliah Big Data. Platform dashboard owner kelompok berempat untuk membantu keputusan bisnis dari dataset transaksi modul Praktikum MERN (Big Data, Tugas Kedua). Backend Node dan Express menghitung semua angka lewat aggregation pipeline MongoDB, frontend React dengan Vite, Recharts, dan Tailwind menggambar kartu ringkasan, grafik batang per kategori, grafik garis tren, dan tabel pelanggan teratas dari endpoint yang sama persis.

## Tim Tugas Kedua

Tugas kedua ini adalah tugas kelompok berempat. Daftar tim berasal dari konfirmasi penulis pada 12 Desember 2026:

- I Putu Gede Saputra (NIM 2401020022), penulis dokumentasi ini
- I Gede Agus Supartana (Parta), NIM 2401020105. Parta adalah nama panggilan sehari hari yang diambil dari Suparta dalam nama Supartana. Parta pada pesan WhatsApp dan sebutan F-03 pada wawancara Technopreneur adalah orang yang sama dengan anggota spreadsheet resmi ini.
- I Made Angga Puspa Yoga (Angga), NIM 2401020019
- I Putu Gede Yoga Pradnyana (Yoga P), NIM 2401020021

Spreadsheet resmi "DAFTAR KELOMPOK DAN ANGGOTA" yang dibagikan di grup resmi (link https://docs.google.com/spreadsheets/d/1oyHrGK-Dw5U64WSjjuJCrIcs-BdVmwmo-GszpssRfsg/edit?usp=sharing, pesan 15 dan 29 September 2026) memuat Kelompok Gelap berisi I Gede Agus Supartana, I Made Angga Puspa Yoga, I Putu Gede Saputra, dan I Putu Yoga Pradnyana. Rekonsiliasi identitas kini selesai: perbedaan lama antara spreadsheet resmi Kelompok Gelap dan konfirmasi lisan penulis untuk Tugas Kedua selesai karena keduanya menyebut orang yang sama, dengan Parta sebagai nama panggilan. Nama dan NIM Supartana terverifikasi pada daftar NIM di berkas UAS Pemrograman Mobile Jumat PAGI1 di second brain (baris daftar isi 2401020105 I Gede Agus Supartana dan halaman 27 berkas yang sama), selaras dengan daftar resmi kelas. Spreadsheet resmi menulis I Putu Yoga Pradnyana pada baris Kelompok Gelap, nama lengkap yang sama terverifikasi sebagai I Putu Gede Yoga Pradnyana NIM 2401020021 pada daftar yang sama.

Pembagian peran berikut adalah usulan untuk diisi kesepakatan kelompok, bukan penetapan final:

| Peran usulan (belum disepakati) | Penanggung jawab |
| --- | --- |
| Data dan platform | Diisi kesepakatan kelompok |
| API dan MongoDB | Diisi kesepakatan kelompok |
| Frontend | Diisi kesepakatan kelompok |
| Pengujian dan presentasi | Diisi kesepakatan kelompok |

## Status data yang sebenarnya

- Database: MongoDB lokal service lerd `mongo`, container `lerd-mongo`, host `127.0.0.1:27017`.
- Database dan koleksi: `bigdata_transaksi.transactions`.
- Isi terverifikasi: **1.000.000 dokumen** lewat `countDocuments()` di importer, `mongosh`, endpoint `/api/health`, dan skrip Python streaming.
- Sumber file: `data/transactions.json` (214.558.978 byte, JSON array dengan 1.000.000 objek, dokumen pertama `T0001`, terakhir `T1000000`). Berkas dataset tidak ikut repo karena ukurannya; arahkan importer lewat path ini atau env `TRANSACTIONS_FILE`.
- Sampel 500 baris (`data/transactions-sample-500.json`) hanya dipakai untuk menguji importer dan endpoint sebelum import penuh. Dashboard yang berjalan sekarang berisi data penuh, bukan sampel.

Salinan lokal penulis terbukti identik byte per byte dengan berkas Drive resmi lewat sha256 pada bagian provenance di bawah. Importer streaming mampu menyelesaikan 1.000.000 dokumen dalam 11,6 detik tanpa memuat array utuh ke memori. MongoDB di server penulis juga memuat import berkas Drive yang sama sebagai salinan provenance dan pemeriksaan ketiga, dengan agregat identik sampai sen.

## Provenance resmi dataset (amandemen 12 Desember 2026)

Sumber resmi dataset adalah berkas Google Drive id `1chgGRrwhVAuZY74j5auIVNbSr6akCSzz`. Link pendek `bit.ly/3z1fPkL` pada deskripsi video dosen https://www.youtube.com/watch?v=CUVL62fX9MI (judul "Mudah Banget! Cara Instal MongoDB dan Import Data JSON dalam 6 menit!", channel Primakara Developers, dibagikan di grup resmi pada 3 November 2026) ter-resolve menjadi berkas Drive tersebut. LMS belum dapat dipakai saat pelacakan karena cache materi kosong, dan pencarian dokumen grup resmi tidak menemukan berkas transactions.json di grup.

Unduhan ke folder staging di server penulis berhasil dengan curl dua langkah (gdown dan pip tidak tersedia di server tersebut):

```bash
mkdir -p ~/bigdata-staging && cd ~/bigdata-staging
curl -sL -c cookies.txt -o try.bin "https://drive.google.com/uc?export=download&confirm=t&id=1chgGRrwhVAuZY74j5auIVNbSr6akCSzz"
UUID=$(grep -o 'name="uuid" value="[^"]*"' try.bin | sed 's/.*value="//;s/"//')
curl -sL -b cookies.txt -o transactions.json "https://drive.usercontent.google.com/download?id=1chgGRrwhVAuZY74j5auIVNbSr6akCSzz&export=download&confirm=t&uuid=$UUID"
```

Verifikasi metadata berkas Drive: HTTP 200, ukuran 214558978 byte, sha256 `ec5356d522544e527ae7adcf6aab447886281cadc07be96865dae989031d864e` yang sama persis dengan salinan lokal penulis, jumlah baris `wc -l` 8000001, dokumen pertama `T0001` dan terakhir `T1000000`. Berkas itu diimpor ke MongoDB server penulis dengan `mongoimport --db bigdata_transaksi --collection transactions --file /tmp/transactions.json --jsonArray --drop`, menghasilkan 1000000 dokumen berhasil dan 0 gagal dalam 32,5 detik. Agregat langsung MongoDB server (countDocuments 1000000, total 4499693421709.75, keempat total per kategori, teratas C0330) identik sampai sen dengan MongoDB lokal penulis. Salinan lokal penulis tetap menjadi sumber yang dibaca importer project ini karena hashnya sama dengan berkas Drive resmi.

Catatan biaya sekali: memasang preset lerd `mongo` pertama kali mengunduh image `docker.io/library/mongo:7` sebesar 274,4 MiB. Sesudah itu image dipakai ulang.

## Menjalankan di mesin ini (sudah diuji 12 Desember 2026)

Syarat: Node.js 22, MongoDB lerd service `mongo` berjalan. Urutan perintah persis:

Mode production menyajikan build React dan API dalam satu proses Node:

```bash
cd ~/Lerd/bigdata-transaksi-dashboard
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
  -e MONGODB_URI="mongodb://USERNAME:PASSWORD@HOST_MONGO:27017/bigdata_transaksi?authSource=admin" \
  bigdata-transaksi-dashboard
```

Mode pengembangan frontend memakai Vite terpisah pada port 5173 yang mem-proxy `/api` ke backend port 4020. Jalankan backend di satu terminal:

```bash
cd ~/Lerd/bigdata-transaksi-dashboard
npm start
```

Lalu di terminal kedua:

```bash
cd ~/Lerd/bigdata-transaksi-dashboard
npm run dev:frontend
```

Lalu buka http://localhost:5173. Mode pengembangan ini juga sudah diuji pada 12 Desember 2026: halaman Vite menjawab HTTP 200 dan proxy `/api/health` mengembalikan count 1000000.

Uji cepat tanpa import penuh memakai sampel 500 baris:

```bash
cd ~/Lerd/bigdata-transaksi-dashboard
npm run import:sample
npm run build
npm start
```

Perintah lain:

```bash
# Verifikasi silang independen (streaming per objek, server tidak perlu jalan)
python3 scripts/verifikasi-python.py data/transactions.json

# Ekspor ringkasan agregasi dashboard ke JSON kecil (server harus jalan)
npm run export-summary
```

Isi `.env` sekarang:

```ini
PORT=4020
MONGODB_URI=mongodb://USERNAME:PASSWORD@127.0.0.1:27017/bigdata_transaksi?authSource=admin
```

Untuk MongoDB lokal bawaan lerd (`lerd service` preset `mongo`), username dan password bawaannya adalah `root` dan `lerd`, jadi URI lokalnya `mongodb://root:lerd@127.0.0.1:27017/bigdata_transaksi?authSource=admin`. Berkas `.env` tercantum di `.gitignore` dan tidak ikut repo.

## Arsitektur

```text
transactions.json (205 MB di vault, dibaca streaming)
  -> src/import.js (stream-json, batch 2000, drop koleksi dulu, index akhir)
  -> MongoDB lerd-mongo, db bigdata_transaksi, koleksi transactions
  -> src/server.js (Express, aggregation pipeline per endpoint, menyajikan build frontend)
  -> frontend/src/App.jsx (React, Vite, Recharts, Tailwind, fetch API yang sama)
```

Frontend dibangun ulang menjadi React (React 19, Vite 8, Recharts 3, Tailwind CSS 4 pada saat build terakhir) sesudah koreksi penulis pada 12 Desember 2026. Backend Express, importer, nama database dan koleksi, serta kelima endpoint tidak diubah. `npm run build` menghasilkan folder `dist/` yang disajikan server production bersama API dalam satu proses Node. Frontend HTML polos versi pertama disimpan sebagai cadangan jelas di `public-html-lama/`, dan hanya dipakai bila folder `dist/` belum ada. Mode pengembangan memakai `npm run dev:frontend` (Vite port 5173 dengan proxy `/api` ke backend).

Catatan istilah Satgn atau UASDK: pencarian pada 12 Desember 2026 tidak menemukan definisi yang dapat diverifikasi untuk istilah-istilah itu. Sumber yang diperiksa adalah seluruh second brain (tidak ada definisi, hanya dua positif palsu di dalam data base64), teks Modul Praktikum MERN Transaksi pada stream PDF (Satgn, UASDK, UXDK, UI kit, Tailwind, Bootstrap, Material UI, Chakra, shadcn, AntD, dan PostCSS semuanya nol hasil, sedangkan Vite, React, dan Express disebut modul), serta pesan grup resmi Big Data (tidak ada pesan yang memuat istilah tersebut). Karena itu frontend memakai stack React standar di atas tanpa mengklaim memakai Satgn atau UASDK. Maksud istilah tersebut masih perlu dikonfirmasi penulis.

Importer bersifat idempotent untuk mode demo: koleksi target dihapus sebelum pengisian, jadi menjalankan `npm run import` berulang menghasilkan hitungan akhir yang sama. Importer tidak pernah membaca seluruh array ke memori karena memakai `stream-json/streamers/stream-array.js`.

## Endpoint dan query agregasinya

Semua endpoint menerima filter opsional `category` dan `year`. Nilai `category` yang diterima hanya `Clothing`, `Electronics`, `Entertainment`, `Food`. Nilai `year` yang diterima hanya `2020` sampai `2023`. Filter tersebut diubah server menjadi tahap `$match` berikut:

```js
// contoh buildMatch untuk category Food dan year 2023
{ category: "Food", date: { $gte: "2023-01-01", $lte: "2023-12-31" } }
```

### GET /api/health

`estimatedDocumentCount()` pada koleksi `transactions`. Dipakai badge dataset di dashboard.

### GET /api/summary

Total pendapatan, jumlah transaksi, dan jumlah pelanggan unik. Rata-rata dihitung dapat dari total dibagi jumlah.

```js
[
  { $match: { /* filter opsional di atas */ } },
  { $group: { _id: "$customer_id", total: { $sum: "$amount" }, n: { $sum: 1 } } },
  { $group: { _id: null, totalRevenue: { $sum: "$total" }, transactionCount: { $sum: "$n" }, uniqueCustomers: { $sum: 1 } } },
  { $project: { _id: 0, totalRevenue: { $round: ["$totalRevenue", 2] }, transactionCount: 1, uniqueCustomers: 1 } }
]
```

### GET /api/by-category

Pendapatan per kategori untuk grafik batang:

```js
[
  { $match: { /* filter opsional */ } },
  { $group: { _id: "$category", transactionCount: { $sum: 1 }, totalRevenue: { $sum: "$amount" }, avgAmount: { $avg: "$amount" } } },
  { $sort: { totalRevenue: -1 } },
  { $project: { _id: 0, category: "$_id", transactionCount: 1, totalRevenue: { $round: ["$totalRevenue", 2] }, avgAmount: { $round: ["$avgAmount", 2] } } }
]
```

### GET /api/trend

Tren per bulan secara bawaan, atau per tahun bila `granularity=year`. Cabang bulannya:

```js
[
  { $match: { /* filter opsional */ } },
  { $group: { _id: { $substrCP: ["$date", 0, 7] }, transactionCount: { $sum: 1 }, totalRevenue: { $sum: "$amount" } } },
  { $sort: { _id: 1 } },
  { $project: { _id: 0, period: "$_id", transactionCount: 1, totalRevenue: { $round: ["$totalRevenue", 2] } } }
]
```

Untuk `granularity=year`, ekspresi periodenya `$substrCP: ["$date", 0, 4]` dan hasil awalnya 4 titik. Nilai route boros lain ditolak: `granularity` selain `year` dianggap `month`.

### GET /api/top-customers

Sepuluh pelanggan total belanja terbesar secara bawaan, `limit` dibatasi 1 sampai 50:

```js
[
  { $match: { /* filter opsional */ } },
  { $group: { _id: { id: "$customer_id", name: "$customer_name" }, transactionCount: { $sum: 1 }, totalSpent: { $sum: "$amount" }, avgAmount: { $avg: "$amount" } } },
  { $sort: { totalSpent: -1 } },
  { $limit: 10 },
  { $project: { _id: 0, customerId: "$_id.id", customerName: "$_id.name", transactionCount: 1, totalSpent: { $round: ["$totalSpent", 2] }, avgAmount: { $round: ["$avgAmount", 2] } } }
]
```

## Fitur dashboard

- Kartu ringkasan: total pendapatan, jumlah transaksi, rata-rata per transaksi, pelanggan unik.
- Grafik batang horizontal pendapatan per kategori.
- Grafik garis tren per bulan (48 titik untuk semua tahun) dengan titik puncak ditandai, bisa diganti per tahun lewat pilihan Tren per.
- Tabel 10 pelanggan teratas berdasarkan total belanja.
- Filter kategori dan tahun yang berlaku untuk semua kartu, grafik, dan tabel.
- Blok Catatan untuk owner yang dibuat dari angka terfilter: kategori terbesar dan terendah beserta pangsa, periode puncak, pelanggan teratas, dan rata-rata transaksi.
- Badge dataset yang membaca `/api/health`. Bila jumlah dokumen bukan 1.000.000, badge memperingatkan bahwa data bukan dataset penuh.

Dataset tidak mencantumkan satuan mata uang, jadi dashboard menampilkan nilai `amount` apa adanya tanpa simbol mata uang. Angka besar pada kartu ringkasan dan tabel dibulatkan ke bilangan bulat untuk tampilan. Nilai mentah dua desimal tersedia di jawaban API dan berkas ekspor.

## Hasil agregasi kunci (dataset penuh, terverifikasi)

Ringkasan semua data:

| Ukuran | Nilai |
| --- | --- |
| Total pendapatan | 4499693421709.75 |
| Jumlah transaksi | 1000000 |
| Rata-rata per transaksi | 4499693.42 |
| Pelanggan unik | 1000 |

Per kategori:

| Kategori | Transaksi | Total pendapatan | Rata-rata |
| --- | --- | --- | --- |
| Clothing | 250431 | 1129087498469.55 | 4508577.21 |
| Food | 250059 | 1124820275912.76 | 4498219.52 |
| Electronics | 249872 | 1124484275613.50 | 4500241.23 |
| Entertainment | 249638 | 1121301371713.94 | 4491709.48 |

Per tahun:

| Tahun | Transaksi | Total pendapatan |
| --- | --- | --- |
| 2020 | 250263 | 1126440051357.70 |
| 2021 | 250620 | 1129306357899.49 |
| 2022 | 249952 | 1123045109840.52 |
| 2023 | 249165 | 1120901902612.04 |

Bulan puncak: `2021-10` dengan 21504 transaksi dan total 97064644227.71. Pelanggan teratas: `C0330` (Customer 330) dengan 1113 transaksi dan total belanja 5057761648.42.

## Verifikasi silang

Cara kedua yang independen adalah `scripts/verifikasi-python.py`. Skrip itu mengurai berkas sumber yang sama secara streaming (`json.JSONDecoder.raw_decode` per objek, array utuh tidak dimuat) lalu menjumlahkan count, total, per kategori, pelanggan unik, pelanggan teratas, dan bulan puncak di luar MongoDB.

Hasil pada berkas penuh:

- Count Python 1000000, sama dengan `countDocuments()` MongoDB.
- Total Python 4499693421709.79 melawan Mongo 4499693421709.75. Selisih 0.04 karena urutan penjumlahan floating point berbeda antara Mongo `$sum` dan akumulasi Python, setara galat relatif di bawah 1e-14.
- Per kategori: jumlah transaksi sama persis di keempat kategori. Total Clothing sama persis (1129087498469.55). Selisih total lain kecil: Electronics Mongo 1124484275613.50 melawan Python 1124484275613.52, Entertainment 1121301371713.94 melawan 1121301371713.93, Food 1124820275912.76 melawan 1124820275912.75.
- Pelanggan unik 1000 di kedua cara. Pelanggan teratas sama persis: C0330, 1113 transaksi, 5057761648.42. Bulan puncak sama persis: 2021-10, 21504 transaksi, 97064644227.71.

Pengujian sampel sebelum import penuh juga cocok persis: Mongo dan Python sama-sama menghasilkan count 500, total 2269538592.57, pelanggan unik 397, dan pelanggan teratas C0007. Angka per kategori dataset penuh juga cocok dengan jawaban soal 2-17, 2-18, dan 2-19 pada laporan praktikum MERN sebelumnya di vault, yang menjadi pemeriksaan kewajaran tambahan.
Pemeriksaan ketiga: MongoDB server penulis atas berkas Drive resmi menghasilkan countDocuments 1000000, total 4499693421709.75, keempat total per kategori, dan teratas C0330 yang identik sampai sen dengan MongoDB lokal, dengan sha256 berkas Drive yang sama persis dengan salinan lokal.
Sesudah frontend diganti menjadi React tanpa menyentuh backend, `GET /api/health` dan `GET /api/summary` diuji lagi dari server production pada 12 Desember 2026 dan mengembalikan angka yang sama persis: count 1000000, total pendapatan 4499693421709.75, rata-rata 4499693.42, dan pelanggan unik 1000. Screenshot React di vault menunjukkan angka layar yang sama.

Bukti lain: `scripts/export-summary.js` mengambil jawaban endpoint yang sedang berjalan dan menulisnya ke `ringkasan-agregat.json`. Screenshot dashboard React yang berjalan disimpan penulis terpisah sebagai bukti tampilan, dengan screenshot frontend HTML lama disimpan terpisah sebagai pembanding versi cadangan `public-html-lama/`.

## Struktur folder

```text
bigdata-transaksi-dashboard/
  package.json
  Dockerfile              (image deploy satu container, node:22-alpine)
  .env.example
  .env                  (lokal, tidak wajib ikut)
  src/
    db.js               (koneksi MongoDB, db bigdata_transaksi)
    import.js           (importer streaming, drop koleksi dulu)
    server.js           (Express API agregasi plus static dist, cadangan public-html-lama)
  vite.config.js        (root frontend, proxy /api ke 4020 untuk dev)
  frontend/
    index.html
    src/
      main.jsx
      index.css         (Tailwind)
      App.jsx           (fetch API, Recharts, tabel, catatan owner)
  dist/                 (hasil npm run build, disajikan server production)
  public-html-lama/     (cadangan frontend HTML polos versi pertama)
    index.html
    style.css
    app.js
  scripts/
    verifikasi-python.py
    export-summary.js
  README.md
```

## Keterbatasan

- Hanya berjalan lokal di Mac ini selama service lerd `mongo` menyala dan `npm start` dijalankan. Mode production memerlukan `npm run build` sekali untuk menghasilkan folder `dist/` yang disajikan server. Bila `dist/` belum ada, server memakai frontend HTML lama di `public-html-lama/` sebagai cadangan. Tidak ada deployment, autentikasi pengguna, atau pembuatan akun.
- Dataset adalah transaksi modul tanpa satuan mata uang, tanpa status pembayaran, tanpa biaya, dan tanpa margin. Dashboard hanya menjawab pertanyaan pendapatan dan perilaku belanja tingkat ringkas, bukan laba.
- Index yang dibuat importer adalah `category`, `customer_id`, dan `date` tanpa unique. Keunikan `transaction_id` dijamin oleh berkas sumber modul.
- `GET /api/health` memakai `estimatedDocumentCount()` agar cepat. Hitungan persis 1000000 berasal dari `countDocuments()` importer dan `mongosh` saat verifikasi.
