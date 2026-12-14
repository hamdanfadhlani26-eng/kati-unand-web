# Mentoring Alumnova — integrasi Supabase

Implementasi 13 Desember 2026. Aktivasi produksi memerlukan migrasi dan konfigurasi Auth di proyek Supabase yang sama dengan Talent Pool. Jangan menganggap build lokal sebagai bukti bahwa migrasi sudah terpasang.

## Perubahan aplikasi

Modul React di `components/mentoring/` menggantikan iframe dan tujuh aset demo. Tidak ada data contoh atau state mentoring yang disimpan di localStorage. Supabase Auth tetap menyimpan sesi login sesuai mekanisme SDK.

- `/talent-pool`: satu login email tanpa password, kemudian direktori dengan persetujuan pemilik, dibaca dari view `talent_directory`.
- `/talent-pool/edit`: akun terverifikasi dan editor profil pribadi.
- `/talent-pool/mentoring`: program/mentor, pendaftaran, komitmen, proyek, webinar, portofolio, rencana, serta pengelolaan sesuai hak akun.
- Portal admin lama menautkan ke pengelolaan baru. Password admin lama tidak memberikan akses ke tabel Talent Pool/mentoring.

## Model data dan aturan akses

Identitas utama adalah `auth.users.id`. `talent_pool.user_id` unik menghubungkan profil lama ketika pengguna masuk dengan email yang sudah dikonfirmasi. Dua profil dengan email yang sama tidak dipilih secara acak; pengelola perlu merapikan duplikasi di database. Kolom dan baris alumni lama dipertahankan.

Tabel `mentoring_*` menyimpan mentor, program, sesi, pendaftaran, proyek, milestone, versi hasil, ulasan, portofolio, pertanyaan, rencana, kehadiran, evaluasi, apresiasi, dan audit. Semua tabel memakai RLS tanpa akses mutasi langsung dari `anon` atau `authenticated`. RPC `mentoring_state` dan `mentoring_action` memeriksa identitas terverifikasi, peran, kepemilikan, dan transisi status. Fungsi security-definer menggunakan search_path kosong dan nama objek berkualifikasi.

Pendaftaran mengunci baris program dalam transaksi sehingga penghitungan kuota dan insert tidak terpisah. Tenggat menggunakan waktu database. Konfirmasi mentor dan peserta dilakukan oleh akun masing-masing. Hasil hanya diterima mentor yang ditugaskan; milestone dibuka berurutan. Portofolio hasil proyek tetap diperiksa terpisah. Apresiasi membutuhkan evaluasi kedua pihak dan kehadiran pada sesi pertama/terakhir, serta pemeriksaan pengelola.

`mentoring-files` adalah bucket privat, maksimal 2 MB, untuk PDF/PNG/JPG/WebP. Berkas dapat dibaca pemilik, mentor yang mendapat hasil proyek terkait, dan pengelola. Tautan unduhan berlaku 60 detik. Kebijakan restrictive melindungi bucket baru meskipun ada kebijakan Storage lama yang terlalu luas. Berkas tidak dapat ditimpa atau dihapus melalui aplikasi agar riwayat hasil tetap utuh; pengelola dapat membersihkan unggahan yang tidak terpakai lewat dashboard.

`talent-media` menyimpan foto/CV publik maksimal 5 MB. Form menjelaskan bahwa berkas ini dapat dibuka lewat tautan publik. Direktori tidak mengekspos email login, nomor HP verifikasi, atau edit_pin. Tautan publik foto/CV lama tidak otomatis dicabut oleh perubahan ini.

## Aktivasi

1. Jalankan `supabase/migrations/20261213_mentoring.sql` melalui SQL Editor sebagai pemilik proyek Supabase. Migrasi transaksional dan dapat dijalankan ulang. Tidak membutuhkan service-role key pada website.
2. Tetapkan email pengelola yang disetujui di tabel `mentoring_admins` melalui SQL Editor. Gunakan skrip `supabase/setup_mentoring_admin.sql`, ganti placeholder email. Hak admin baru berlaku setelah akun dengan email tersebut dikonfirmasi.
3. Untuk kode tanpa redirect, gunakan isi `supabase/templates/email-login.html` pada **dua** template Auth Email Templates: **Confirm signup** dan **Magic link**, dengan subjek `Kode masuk Alumnova`. Template menampilkan `{{ .Token }}`. Akun baru dan lama memakai alur yang sama: masukkan email, terima kode, verifikasi. Kode diverifikasi langsung di aplikasi; tidak perlu password atau halaman reset.
4. Di Supabase Authentication → URL Configuration, set Site URL ke `https://alumnova.vercel.app` dan izinkan redirect:
   - `https://alumnova.vercel.app/talent-pool/mentoring`
   - `https://alumnova.vercel.app/**` (halaman asal yang meminta tautan masuk)
   - origin localhost yang dipakai pengembang, bila diperlukan.
5. Pertahankan Confirm email aktif. Pastikan pengiriman email Auth menggunakan custom SMTP atau Send Email hook yang sudah dikonfigurasi untuk pengguna umum. SMTP bawaan Supabase membatasi pengiriman ke anggota tim proyek. Uji pengiriman kode untuk akun baru dan lama, verifikasi, serta login ulang setelah keluar dengan alamat yang disetujui pemilik.
6. Publikasikan perubahan frontend setelah migrasi berhasil. Migrasi menutup API penulisan Talent Pool lama; lakukan migrasi dan deployment berdekatan agar halaman lama tidak lama mengalami penolakan akses.
7. Pengelola masuk, mentor mendaftar, pengelola menyelesaikan tiga tahap tinjauan, lalu mentor menyusun program. Tidak ada mentor/program contoh yang diimpor.

## Pengujian

`npm run test:mentoring` menjalankan PostgreSQL terisolasi (PGlite) dengan akun sintetis: verifikasi identitas, klaim profil, penolakan eskalasi peran, akses lintas pengguna, kuota/tenggat, komitmen terpisah, revisi, portofolio, kehadiran/evaluasi, apresiasi, Storage privat, dan migrasi ulang. Pengujian tidak mengakses database alumni online.

`npm run build` lalu `npm run test:auth` menjalankan regresi browser dengan Chrome (lokasi dapat diatur melalui `CHROME_PATH`) dan PostgreSQL sintetis. Semua permintaan Supabase dicegat; pengujian tidak mengirim email nyata. Cakupan tambahan: kode salah, kirim ulang, kegagalan penyedia email, login di direktori lalu mentoring tanpa login kedua, sesi setelah reload, logout bersama, dan penolakan flag email/formulir lama.

Browser lokal diuji dengan respons Auth/REST yang diarahkan ke PostgreSQL terisolasi: login antarperan, perubahan profil bersama, rencana, portofolio, pembuatan program, antrean pengelola, reload, dan layout 1440/390 px. Build produksi dan lint komponen baru juga diperiksa. Uji email nyata, Storage Supabase nyata, serta penerapan migrasi online masih memerlukan akses pengelolaan proyek dan akun uji yang disetujui.

## Batas layanan

Webinar menggunakan tautan pertemuan eksternal milik mentor; aplikasi tidak menyediakan streaming atau undangan kalender otomatis. Pembaruan dimuat setelah aksi, saat kembali ke tab browser, atau melalui Muat ulang. Ringkasan penyelesaian tersimpan di database dan dapat diunduh sebagai HTML untuk dicetak; bukan sertifikasi kompetensi atau dokumen dengan tanda tangan resmi. Halaman yang sebelumnya memakai form akses email (Talent Pool, Job Post, Jaringan Alumni, detail layanan) sekarang memakai sesi Supabase yang sama. Data pendataan lama dipertahankan, tetapi bukan bukti kepemilikan email. Portal admin lama tetap terpisah; hak mentoring tetap diperiksa database.

## Referensi implementasi

- https://supabase.com/docs/guides/database/postgres/row-level-security
- https://supabase.com/docs/guides/database/functions
- https://supabase.com/docs/guides/auth/auth-email-passwordless
- https://supabase.com/docs/reference/javascript/auth-onauthstatechange
- https://supabase.com/docs/guides/auth/auth-smtp
