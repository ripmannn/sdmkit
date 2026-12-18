# SDMKit

SDMKit adalah aplikasi web untuk mengolah foto dan dokumen PDF langsung di dalam browser. Seluruh pemrosesan berjalan 100% di sisi klien tanpa akun, tanpa database, tanpa token API, dan tanpa mengunggah file ke server luar.

## Fitur utama

- **Kompres Foto (`/compress-image`)**: kompres banyak gambar JPG, PNG, dan WebP sekaligus di Web Worker browser, atur kualitas 10% sampai 100%, ubah batas dimensi maksimal, konversi format ke WebP/JPG/PNG, lalu unduh satuan atau dalam satu arsip `.zip`.
- **Kompres PDF (`/compress-pdf`)**: kompres hingga 10 dokumen PDF dalam satu antrean dengan pilihan tingkat Rendah, Sedang, atau Tinggi, lengkap dengan perbandingan ukuran sebelum dan sesudah serta unduh satuan atau `.zip`.
- **Merge PDF (`/merge-pdf`)**: gabungkan beberapa file PDF menjadi satu dokumen utuh dengan pratinjau halaman pertama, informasi jumlah halaman, serta pengaturan urutan lewat geser kartu atau tombol naik/turun.
- **Split PDF (`/split-pdf`)**: ekstrak rentang halaman tertentu (misalnya `1-3, 5, 8-10`) atau pecah seluruh halaman menjadi file PDF terpisah dalam satu arsip `.zip` lewat grid pratinjau ber-checkbox.
- **Edit PDF & Download (`/edit-pdf`)**: klik teks asli pada PDF digital untuk mengganti atau menghapus isinya, tambahkan teks baru dengan pilihan font (Helvetica, Times Roman, Courier) serta gaya tebal, miring, dan garis bawah, sisipkan tanda tangan dari papan gambar atau file PNG/JPG, buat coretan bebas, stabilo, kotak, garis, putar halaman 90°/180°, urutkan ulang atau hapus halaman, lalu unduh langsung.
- **Gambar ke PDF (`/image-to-pdf`)**: satukan satu atau banyak gambar JPG, PNG, dan WebP menjadi dokumen PDF berukuran A4, F4/Folio, Letter, atau mengikuti ukuran asli gambar dengan pengaturan orientasi dan margin.

## Privasi dan arsitektur

- Semua file diproses di CPU dan RAM perangkat pengguna sendiri. Dokumen tidak pernah dikirim ke server backend atau layanan pihak ketiga.
- Worker rendering PDF (`public/pdf.worker.min.mjs`) dan aset logo (`public/images/logobps.png`) disimpan lokal di dalam aplikasi.
- Tidak memerlukan variabel lingkungan, kunci API, maupun database. Aplikasi dapat dijalankan di hosting statis/edge (Vercel, Cloudflare Pages, Netlify) atau server intranet kantor.

## Teknologi yang digunakan

- Next.js 15 (App Router) dan React 19
- TypeScript 5 dan Tailwind CSS 4
- `browser-image-compression` untuk kompresi gambar di Web Worker
- `pdf-lib` untuk menggabungkan, memisahkan, menyusun, dan mengedit PDF
- `pdfjs-dist` untuk merender pratinjau halaman dan membaca lapisan teks PDF
- `jszip` untuk mengemas banyak file hasil proses ke arsip `.zip`

## Cara menjalankan di lokal

Pastikan Node.js (versi 20 ke atas disarankan) sudah terpasang.

1. Pasang dependensi proyek:

   ```bash
   npm install
   ```

2. Jalankan server pengembangan:

   ```bash
   npm run dev
   ```

3. Buka `http://localhost:3000` di browser.

> Catatan untuk Windows PowerShell: jika kebijakan eksekusi memblokir `npm.ps1`, gunakan `npm.cmd` (misalnya `npm.cmd install` dan `npm.cmd run dev`).

## Build produksi dan pengujian

- Menjalankan tes unit:

  ```bash
  npm test
  ```

- Pemeriksaan tipe TypeScript:

  ```bash
  npx tsc --noEmit
  ```

- Build dan jalankan versi produksi:

  ```bash
  npm run build
  npm run start
  ```

## Struktur proyek

```text
public/
  images/logobps.png       Logo dan ikon aplikasi
  pdf.worker.min.mjs       Worker lokal pdfjs-dist
src/
  app/
    page.tsx               Beranda dan dropzone cepat
    compress-image/        Halaman Kompres Foto
    compress-pdf/          Halaman Kompres PDF (maks. 10 file)
    merge-pdf/             Halaman Merge PDF
    split-pdf/             Halaman Split PDF
    edit-pdf/              Halaman Edit PDF & Download
    image-to-pdf/          Halaman Gambar ke PDF
    not-found.tsx          Halaman 404
    error.tsx              Halaman 500 per rute
    global-error.tsx       Fallback 500 tingkat root
  components/              AppShell, Dropzone, MobileControlSheet, ProgressBar, SignaturePadModal, Icons
  lib/                     Utilitas format, parser rentang halaman, pemetaan koordinat PDF, dan loader pdfjs
tests/
  core.test.mjs            Tes unit logika inti dan rasio kontras warna WCAG AA
```

## Batasan yang perlu diketahui

- Kompres PDF dibatasi maksimal 10 file per antrean. File PDF yang terkunci kata sandi (*encrypted*) tidak dapat diproses.
- Kompres PDF sisi klien merender ulang halaman ke gambar JPEG, sehingga PDF berisi teks murni belum tentu mengecil ukurannya dan teks hasil kompresi tidak lagi bisa diblok/dicari.
- Pengeditan teks asli di Edit PDF bekerja dengan menutup area teks lama dan menimpanya dengan teks baru (tidak otomatis *reflow* seperti pengolah kata) serta memakai tiga keluarga font standar PDF (karakter Latin standar).
- File berukuran di atas 50 MB memunculkan peringatan memori, terutama untuk penggunaan di perangkat mobile.
