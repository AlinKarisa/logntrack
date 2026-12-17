# Binary Search Analyzer

Aplikasi web **Single Page Dashboard** responsif (*frontend-only*) bertema *Logistics Data Intelligence* untuk mengimplementasikan, menyimulasikan, menguji, dan menganalisis perbandingan kompleksitas waktu **Binary Search Iteratif (`O(log n)`)** dan **Binary Search Rekursif (`O(log n)`)** menggunakan **Amazon Delivery Dataset** asli dari Kaggle.

Proyek ini dikembangkan untuk memenuhi Tugas Besar mata kuliah **Analisis Kompleksitas Algoritma (AKA)**.

### Anggota Kelompok

1. Alin Karisa Hizannah - 109082500010
2. Raditsyah Bramantyo Albar - 109082530011
3. Rizky Tabriz Deanova - 109082500177

---

## Sumber Dataset

- **Dataset:** [Amazon Delivery Dataset — Kaggle (`sujalsuthar/amazon-delivery-dataset`)](https://www.kaggle.com/datasets/sujalsuthar/amazon-delivery-dataset)
- **Lokasi file pada proyek:** `data/amazon_delivery.csv`
- **Jumlah data mentah:** 43.739 baris, 16 kolom asli (`Order_ID`, `Agent_Age`, `Agent_Rating`, `Store_Latitude`, `Store_Longitude`, `Drop_Latitude`, `Drop_Longitude`, `Order_Date`, `Order_Time`, `Pickup_Time`, `Weather`, `Traffic`, `Vehicle`, `Area`, `Delivery_Time`, `Category`).
- **Hasil preprocessing:** 40.046 baris valid (91,56%).
  - Jarak (`Distance`, dalam km) dihitung menggunakan rumus **Haversine** karena tidak tersedia langsung di CSV.
  - 3.505 baris dengan koordinat placeholder `(0, 0)` dan 188 baris dengan anomali jarak lokal `> 100 km` (tanda negatif koordinat) dibuang.
  - Nilai kosong (`NaN`) pada kolom deskriptif non-key (`Agent_Rating`, `Order_Time`, `Weather`, `Traffic`) dinormalisasi menjadi `N/A` / `null` agar baris pengiriman yang valid tetap dapat diuji hingga ukuran input `n = 40.000`.

---

## Fitur Utama

1. **Header & Overview (`#overview`)** — Identitas Binary Search Analyzer, status dataset (`Loaded / Not Loaded`), ringkasan sumber CSV, serta 4 KPI utama (Total Data Pengiriman, Total Data Valid, Key Pencarian Aktif, Jumlah Pengujian Benchmark).
2. **Dataset Management (`#dataset`)** — Upload CSV, pembacaan PapaParse, preprocessing otomatis (Haversine & pembersihan anomali), pilihan key `Delivery_Time` / `Distance`, filter & pagination tabel preview.
3. **Interactive Binary Search Simulation (`#simulation`)** — Visualisasi langkah-demi-langkah (Play/Pause/Prev/Next/Reset) dengan *Search Space Halving Bar* (penyusutan ruang pencarian 50% tiap langkah), *Parcel Strip* (`L`, `MID`, `R`, `FOUND`), dan perbedaan mekanisme visual yang jelas antara **Loop State Register (Iteratif, Orange)** vs **Live Call Stack (Rekursif, Turquoise)**.
4. **Benchmark Performance (`#benchmark`)** — Pengujian pada 12 ukuran input (`1, 10, 20, 50, 100, 500, 1.000, 2.000, 5.000, 10.000, 20.000, 40.000`) pada skenario **Best Case**, **Average Case**, dan **Worst Case** dengan pengulangan `K` yang dapat diatur pengguna menggunakan `performance.now()` di luar waktu sorting.
5. **Performance Visualization & Table (`#visualization`)** — 3 grafik interaktif **Chart.js** berbasis hasil benchmark aktual + tabel hasil lengkap.
6. **Complexity Analysis (`#complexity`)** — Pembahasan fokus kompleksitas waktu **`O(log n)`** untuk Iteratif dan Rekursif (dengan kompleksitas ruang sebagai analisis tambahan).
7. **Result & Report (`#report`)** — Kesimpulan otomatis berbasis data aktual, verifikasi kesesuaian teori `O(log n)`, **Export CSV**, **Cetak / Export Laporan**, dan **Reset Pengujian**.

---

## Struktur Proyek

```text
.
├── index.html
├── README.md
├── data/
│   └── amazon_delivery.csv
└── assets/
    ├── css/
    │   └── style.css
    └── js/
        ├── iterative.js
        ├── recursive.js
        ├── dataset.js
        ├── simulation.js
        ├── benchmark.js
        ├── charts.js
        ├── analysis.js
        └── app.js
```

---

## Cara Menjalankan Secara Lokal

Karena browser memblokir `fetch('./data/amazon_delivery.csv')` jika dibuka langsung melalui protokol `file://`, jalankan menggunakan server HTTP lokal sederhana:

### Opsi 1: Python
```bash
python -m http.server 8000
```
Lalu buka `http://localhost:8000` di browser.

### Opsi 2: VS Code Live Server
Klik kanan pada `index.html` lalu pilih **Open with Live Server**.

### Opsi 3: Tanpa Server Lokal (Manual Upload)
Anda tetap dapat membuka `index.html` langsung di browser, lalu klik tombol **Upload CSV** di pojok kanan atas dan pilih file `data/amazon_delivery.csv`.

---

## Deployment ke GitHub Pages

Aplikasi ini 100% *frontend-only* (tanpa backend dan tanpa build step) sehingga dapat langsung di-hosting melalui GitHub Pages:

1. Buat repository baru di GitHub (misal: `binary-search-analyzer`).
2. Unggah seluruh isi folder proyek ini (`index.html`, `README.md`, `assets/`, dan `data/amazon_delivery.csv`) ke branch `main`:
   ```bash
   git init
   git add .
   git commit -m "Initial commit: Binary Search Analyzer"
   git branch -M main
   git remote add origin https://github.com/<username>/binary-search-analyzer.git
   git push -u origin main
   ```
3. Buka tab **Settings &rarr; Pages** pada repository GitHub Anda.
4. Pada bagian **Build and deployment &rarr; Source**, pilih **Deploy from a branch**.
5. Pilih branch **`main`** dan folder **`/ (root)`**, lalu klik **Save**.
6. Tunggu 1–2 menit hingga GitHub Pages menerbitkan URL publik:
   `https://<username>.github.io/binary-search-analyzer/`

---

## Teknologi yang Digunakan

- **HTML5 & CSS3** (Dark Analytical Dashboard, Responsive Grid & Flexbox)
- **JavaScript (Vanilla ES6+)** — Tanpa framework
- **[PapaParse](https://www.papaparse.com/)** — Parsing file CSV di browser
- **[Chart.js](https://www.chartjs.org/)** — Visualisasi grafik interaktif
- **GitHub Pages** — Platform hosting statis
