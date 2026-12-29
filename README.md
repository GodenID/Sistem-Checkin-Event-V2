# ULI - Family Gathering 2027

Aplikasi React (Vite) untuk **check in event ULI - Family Gathering 2027** berbasis Nomor Induk Karyawan (NIK), dengan tiket **QR Code** yang dapat dipindai dan **halaman admin terpisah** di `/backdoor` (bukan SPA route).

## Menjalankan

```bash
npm install
npm run dev
```

- Halaman peserta: `http://localhost:5173/`
- Halaman admin: `http://localhost:5173/backdoor`
- Halaman scan petugas: `http://localhost:5173/scan`
- Display TV: `http://localhost:5173/display?tv=1` (TV 2: `?tv=2`, TV 3: `?tv=3`)

Semuanya halaman HTML terpisah (multi-page), bukan route SPA.

Build produksi:

```bash
npm run build
npm run preview
```

## Backend, Database & Realtime

Aplikasi bisa berjalan dua mode:

- **Mode lokal (tanpa server)**: semua data disimpan di `localStorage` browser.
- **Mode server**: data disimpan di **PostgreSQL** dan disinkronkan realtime lewat **WebSocket** ke semua perangkat (peserta, scan, admin, display).

Menjalankan backend:

```bash
# butuh database PostgreSQL
$env:DATABASE_URL="postgres://user:password@host:5432/gateon"
$env:PORT="3000"
$env:APP_TIMEZONE="Asia/Jakarta"
$env:ADMIN_USERNAME="goden"
$env:ADMIN_PASSWORD="password-kuat-anda"
npm start
```

Untuk development: jalankan `npm run server` di satu terminal dan `npm run dev` di terminal lain (Vite mem-proxy `/api` dan `/ws` ke port 3000).

Tabel dibuat otomatis saat server pertama kali jalan: `participants`, `attendance`, `officers`, `app_settings`.

Data contoh tidak diisi otomatis di database. Untuk mengisinya saat development, jalankan server dengan `SEED_DEMO=true`.

## Deploy ke Coolify

- Source aplikasi: **https://github.com/GodenID/Sistem-Checkin-Event-V2** (branch `main`).
- Project Coolify: **gateon**, aplikasi **gateon-app**, database **gateon-db** (PostgreSQL).
- Build memakai `Dockerfile` di root repo; setiap push ke `main` bisa memicu redeploy jika webhook GitHub diaktifkan di Coolify.

Untuk mengakses kamera HP petugas, aplikasi perlu dibuka lewat **HTTPS** (bukan HTTP). Aktifkan SSL/domain di pengaturan aplikasi Coolify.

Skrip `scripts/deploy-coolify.mjs` tetap tersedia sebagai alternatif deploy tanpa Git.

Hasil build menghasilkan entri terpisah: `index.html`, `backdoor/index.html`, `scan/index.html`, `display/index.html`, dan `404.html`. Contoh konfigurasi Nginx untuk VPS ada di `deploy/nginx.conf.example`.

## Alur Peserta (`/`)

1. Masukkan **NIK** — tidak ada batas minimal atau maksimal digit, bebas panjang (sesuai data yang diimpor admin).
2. Setelah login, tampil kartu tiket berisi:
   - **Registration ID** (format `FD27-00001` … `FD27-00015`)
   - **Nama Karyawan**
   - **NIK**
   - **Total Keluarga** (jumlah orang termasuk karyawan tersebut)
   - **QR Code** besar di bawahnya yang bisa dipindai (isi token hanya dikelola di panel admin, tidak ditampilkan ke peserta)
3. QR Code dapat **diketuk untuk diperbesar** dan **diunduh sebagai PNG**. Setelah check in, QR diberi watermark **SUDAH TERPAKAI** (termasuk pada hasil unduhan) dan tidak dapat dipakai lagi.
4. Status check in mengikuti catatan dari admin (tersinkron otomatis antar tab di browser yang sama). Panel admin diakses manual melalui `/backdoor`.

### Data contoh bawaan (15 peserta)

| Registration ID | NIK | Nama |
| --- | --- | --- |
| `FD27-00001` | `1024` | Raka Pratama |
| `FD27-00002` | `20230001` | Nadia Kusuma |
| `FD27-00003` | `981234567890` | Budi Santoso |
| `FD27-00004` … `FD27-00015` | berbagai panjang | lihat daftar di halaman admin |

`FD27-00001` memakai token contoh `F443266493DC43F383569B3A2B7A77FB`; peserta lain memakai token hex 32 karakter yang unik.

## Halaman Admin (`/backdoor`)

- **Tipe Tiket**: setiap peserta bertipe **Biru** atau **Hijau**. Warna tampil di tiket peserta, di modal konfirmasi petugas (supaya langsung memberi tiket fisik yang sesuai), di tabel/filter admin, dan di Excel ekspor. Bisa diimpor lewat kolom `Tipe Tiket`, ditambah manual/bulk, atau diganti kapan saja lewat tombol **Ganti Warna** di tabel admin. Default: Biru.
- **Login admin**: panel `/backdoor` meminta username & password admin (dibuat dari env `ADMIN_USERNAME` / `ADMIN_PASSWORD` saat server pertama kali jalan).
- **Peserta (tabel tracking)**: daftar lengkap No, Registration ID, Nama Karyawan, NIK, Total Keluarga, Department, QR Token, Status, **Jam Check In**, Gate/Petugas, dan aksi (lihat QR + cetak, check in / batalkan, hapus). Peserta bisa ditambahkan langsung satu per satu **atau banyak sekaligus (bulk)** tanpa file Excel. Dilengkapi pencarian, filter status, filter gate, filter tipe tiket, muat ulang, ekspor Excel, **Hapus Banyak** (tempel daftar Registration ID/NIK → pratinjau → wajib password admin), dan **Hapus Semua Data** (wajib password admin).
- **Ekspor Excel**: mengikuti filter yang aktif (pencarian/status/gate), menghasilkan `.xlsx` dengan **filter otomatis aktif** di baris header, sheet **Peserta** dan **Ringkasan** (tanggal ekspor, filter, total hadir, persentase, rekap per gate).
- **Impor Data**: unggah `.xls` / `.xlsx` / `.csv`, pratinjau baris valid & ditolak (validasi duplikat), lalu simpan. Impor **selalu menambah** ke data yang sudah ada — data lama dan riwayat check-in tidak pernah terhapus.
- **Template Import**: tombol **Unduh Template .xls** menghasilkan file Excel dengan kolom `Registration ID`, `Nama Karyawan`, `NIK`, `Total Keluarga`, `QR Token`, `Department` plus lembar petunjuk. Registration ID baru otomatis berlanjut dari `FD27-...`.
- **QR Token**: sambungkan QR yang sudah dibuat sebelumnya ke peserta lewat import `.xls` (`QR Token` + `NIK` / `Registration ID`) atau input satu per satu.
- **Petugas**: tambah/ubah/hapus akun petugas (nama, username, password, gate 1–6). Contoh bawaan: `andi` / `andi123` (Gate 6) dan `siti` / `siti123` (Gate 1).
- **Display**: atur pemetaan gate per TV, durasi sambutan, tema background, suara, dan volume; tersedia tombol buka TV dan mode kiosk.
- **Verifikasi**: cari peserta dari hasil scan QR Token, Registration ID, atau NIK lalu lakukan check in. QR yang sudah dipakai ditolak (tidak bisa check in ulang) dan menampilkan peringatan jam check in.

## Halaman Scan Petugas (`/scan`)

1. Petugas login dengan username & password yang dibuat admin. Server membuat **sesi petugas** (token berlaku 12 jam).
2. Scan QR peserta dengan **kamera HP petugas** (tombol **Scan dengan Kamera HP**), scanner keyboard-wedge, atau tempel QR Token / Registration ID / NIK lalu tekan **Cari**. Kamera memerlukan HTTPS atau `localhost` serta izin kamera dari browser.
3. Muncul modal berisi **Registration ID**, **Nama**, **NIK**, dan **Total Keluarga** (termasuk peserta).
4. **Konfirmasi** → isi QR dikirim ke server, server yang mencari peserta dan mencatat check in memakai **Gate + nama petugas dari sesi petugas** (bukan dari browser). **Batal** → QR dapat dipindai ulang.
5. QR yang sudah terpakai ditolak server (409) dan tombol konfirmasi dinonaktifkan. Check in ganda tetap dicegah secara atomik di PostgreSQL.

## Display TV (`/display`)

Layar sambutan rasio **16:9** untuk TV di gate, dua gate per TV. Layout memakai **satu layar besar bergantian** agar nama peserta terbaca dari jauh:

| TV | URL | Gate |
| --- | --- | --- |
| TV 1 | `/display?tv=1` | Gate 1 & 2 |
| TV 2 | `/display?tv=2` | Gate 3 & 4 |
| TV 3 | `/display?tv=3` | Gate 5 & 6 |

Saat petugas mengonfirmasi check in di gate mana pun pada TV tersebut, layar menampilkan **"Selamat datang keluarga Bapak/Ibu {nama}"**, **total keluarga**, gate, dan jam check in. Tampilan bertahan 10 detik; jika ada beberapa peserta, sambutan masuk antrean dan ditampilkan bergantian sesuai urutan check in dengan transisi halus. Saat tidak ada sambutan, layar menampilkan departure board kedua gate.

Tema bandara: background bertitik ala lantai terminal, garis runway, animasi pesawat, board status gate, dan **jam realtime** dengan tanggal. Tersedia dalam tema **Hangat**, **Navy** (branding GATEON), dan **Merah** yang tersimpan di perangkat.

Kartu sambutan menampilkan **progress bar durasi tayang** dan indikator antrean **"+N keluarga menunggu"**. Di bar atas tersedia **statistik kehadiran per TV**, misalnya **"8/15 keluarga sudah check in"** (dihitung dari check-in di gate TV tersebut).

Kontrol di header display:
- **Tema background** (titik warna) - sama dengan pengaturan di admin.
- **Simulasi / Stop**: contoh sambutan bergantian tanpa mengubah data check in.
- **Suara**: chime berbunyi saat sambutan baru muncul (aktif otomatis setelah interaksi pertama, sesuai kebijakan browser). Chime bisa diganti dengan file audio sendiri (MP3/WAV/OGG, maks 1,5 MB) lewat tab **Display** di admin.
- **Layar Penuh**: mode fullscreen untuk TV - header, logo, nama event, dan kontrol disembunyikan sehingga hanya tampilan display dan jam yang tersisa.

Mode kiosk (`/display?tv=1&kiosk=1`) menampilkan layar mulai satu tombol: fullscreen, audio, dan Wake Lock (layar TV tidak tidur) langsung aktif. Indikator status data (aktif / belum ada peserta / penyimpanan tidak tersedia) juga tampil di bar atas.

Link TV 1–3 tersedia di header panel admin.

Catatan: display membaca data dari `localStorage` browser yang sama. Jika HP petugas dan TV berbeda perangkat, sinkronisasi real-time memerlukan backend/WebSocket.

## Halaman 404

`404.html` tampil otomatis dari server statis (lihat contoh Nginx) atau dibuka manual di `/404` saat dev. Desainnya responsif dengan tema bandara, logo GATEON, dan tautan ke halaman peserta, admin, scan, dan display.

## Indikator Online/Offline

Komponen `ConnectionStatus` memantau `navigator.onLine` dan event `online`/`offline`, ditampilkan di header admin, scan, tiket peserta, dan display TV.

## Keamanan

- `/api/state` publik hanya mengembalikan data terbatas (tanpa NIK/QR token); data lengkap hanya untuk sesi admin.
- Tiket peserta diambil per NIK lewat `/api/participants/pass`, dan lookup scan lewat `/api/officers/lookup` yang membutuhkan sesi petugas.
- Login admin & petugas dibatasi **5 percobaan gagal per IP + username**, lalu terkunci **2 menit**. Admin dapat membuka kunci dari tab **Petugas → Buka Kunci Login**.
- Sesi admin/petugas berupa token acak 256-bit berlaku 12 jam; password disimpan sebagai hash scrypt. Endpoint tulis memerlukan sesi valid.
- Login peserta masih berbasis NIK (tanpa PIN); QR token hanya dikirim untuk NIK yang cocok.

## Penyimpanan

- **Mode server**: peserta, QR token, check in (waktu, gate, petugas), akun petugas, pengaturan display, dan suara chime disimpan di PostgreSQL. Perubahan disiarkan via WebSocket (`/ws`) sehingga semua halaman ter-update tanpa refresh. Sesi peserta dan sesi scan tetap disimpan di perangkat.
- **Mode lokal**: data disimpan di `localStorage` dan tersinkron antar tab lewat event `storage`.

## Teknologi

React 19, Vite 8 (multi-page), Express 5 + PostgreSQL (`pg`) + WebSocket (`ws`) untuk backend realtime, SheetJS (`xlsx-js-style`) untuk baca/tulis Excel `.xls`/`.xlsx` beserta styling cell, `qrcode.react` untuk QR, dan `jsqr` untuk membaca QR dari kamera HP.

## Desain

Latar putih, primary merah `#d41c2c`, tipografi Inter, garis tipis 1px, mobile-first pada halaman peserta, tanpa gradien atau dekorasi berlebih.
