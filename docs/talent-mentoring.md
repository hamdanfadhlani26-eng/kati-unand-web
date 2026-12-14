# Mentoring Alumnova — integrasi Supabase

Implementasi awal 13 Desember 2026, diperbarui 14 Desember 2026 untuk akses email dan tracking. Lihat [panduan akses pengunjung](visitor-access.md) untuk konfigurasi terbaru. Aktivasi produksi memerlukan migrasi dan konfigurasi Auth di proyek Supabase yang sama dengan Talent Pool. Jangan menganggap build lokal sebagai bukti bahwa migrasi sudah terpasang.

## Perubahan aplikasi

Modul React di `components/mentoring/` menggantikan iframe dan tujuh aset demo. Tidak ada data contoh atau state mentoring yang disimpan di localStorage. Supabase Auth tetap menyimpan sesi login sesuai mekanisme SDK.

- `/talent-pool`: pencatatan email pengunjung, kemudian direktori dengan persetujuan pemilik, dibaca dari view `talent_directory`.
- `/talent-pool/edit`: sesi pengunjung dan editor profil pribadi.
- `/talent-pool/mentoring`: program/mentor, pendaftaran, komitmen, proyek, webinar, portofolio, rencana, serta pengelolaan sesuai hak akun.
- Portal admin lama menautkan ke pengelolaan baru. Password admin lama tidak memberikan akses ke tabel Talent Pool/mentoring.
- Tab **Cari mentor** dan **Pengajuan mentor** menyediakan pemilihan berdasarkan minat serta pendampingan langsung. Lihat [alur dan aktivasi pemilihan mentor](mentor-selection.md); jalankan migrasi `20261214_mentor_selection.sql` setelah migrasi pengunjung.

## Model data dan aturan akses

Dashboard mentor sederhana menampilkan KPI, pengajuan, dan mentee dengan jadwal serta catatan sesi. Lihat [panduan dashboard mentor](mentor-dashboard.md) untuk aktivasi migrasi dan batas hitungan KPI.

Identitas penyimpanan adalah `auth.users.id`, termasuk sesi anonim yang didaftarkan di `mentoring_visitors`. Email yang diketik hanya data tracking; tidak mengambil alih profil lama atau memberi hak admin. `talent_pool.user_id` unik menghubungkan profil lama ketika pengguna masuk dengan email yang sudah dikonfirmasi. Dua profil dengan email yang sama tidak dipilih secara acak; pengelola perlu merapikan duplikasi di database. Kolom dan baris alumni lama dipertahankan.

Tabel `mentoring_*` menyimpan mentor, program, sesi, pendaftaran, proyek, milestone, versi hasil, ulasan, portofolio, pertanyaan, rencana, kehadiran, evaluasi, apresiasi, dan audit. Semua tabel memakai RLS tanpa akses mutasi langsung dari `anon` atau `authenticated`. RPC `mentoring_state` dan `mentoring_action` memeriksa sesi yang diizinkan, peran, kepemilikan, dan transisi status. Fungsi security-definer menggunakan search_path kosong dan nama objek berkualifikasi.

Pendaftaran mengunci baris program dalam transaksi sehingga penghitungan kuota dan insert tidak terpisah. Tenggat menggunakan waktu database. Konfirmasi mentor dan peserta dilakukan oleh akun masing-masing. Hasil hanya diterima mentor yang ditugaskan; milestone dibuka berurutan. Portofolio hasil proyek tetap diperiksa terpisah. Apresiasi membutuhkan evaluasi kedua pihak dan kehadiran pada sesi pertama/terakhir, serta pemeriksaan pengelola.

`mentoring-files` adalah bucket privat, maksimal 2 MB, untuk PDF/PNG/JPG/WebP. Berkas dapat dibaca pemilik, mentor yang mendapat hasil proyek terkait, dan pengelola. Tautan unduhan berlaku 60 detik. Kebijakan restrictive melindungi bucket baru meskipun ada kebijakan Storage lama yang terlalu luas. Berkas tidak dapat ditimpa atau dihapus melalui aplikasi agar riwayat hasil tetap utuh; pengelola dapat membersihkan unggahan yang tidak terpakai lewat dashboard.

`talent-media` menyimpan foto/CV publik maksimal 5 MB. Form menjelaskan bahwa berkas ini dapat dibuka lewat tautan publik. Direktori tidak mengekspos email login, nomor HP verifikasi, atau edit_pin. Tautan publik foto/CV lama tidak otomatis dicabut oleh perubahan ini.

## Aktivasi

1. Jalankan `supabase/migrations/20261213_mentoring.sql` melalui SQL Editor sebagai pemilik proyek Supabase. Migrasi transaksional dan dapat dijalankan ulang. Tidak membutuhkan service-role key pada website.
2. Jalankan `supabase/migrations/20261214_visitor_mentoring.sql`. Migrasi ini mempertahankan tabel dan alur sebelumnya serta menambahkan kepemilikan untuk sesi pengunjung.
3. Di Supabase Authentication → Sign In / Providers, aktifkan **Allow anonymous sign-ins**. Aplikasi tidak menggunakan password, OTP, atau pengiriman email. Email pengunjung tetap disimpan di tracking biasa.
4. Untuk pengelola dengan akun terverifikasi lama, allowlist `mentoring_admins` tetap berlaku. Untuk sesi pengunjung, hanya pemilik database yang boleh menetapkan ID sesi yang benar di `mentoring_admin_accounts`; email tracking bukan dasar pemberian peran.
5. Publikasikan frontend. Pengunjung bisa membuka direktori setelah email tercatat. Penyimpanan mentoring memerlukan kedua migrasi dan provider anonim aktif.
6. Mentor mendaftar, pengelola menyelesaikan tiga tahap tinjauan, lalu mentor menyusun program. Tidak ada mentor/program contoh yang diimpor.

## Pengujian

`npm run test:mentoring` menjalankan PostgreSQL terisolasi (PGlite) dengan akun sintetis: verifikasi identitas, klaim profil, penolakan eskalasi peran, akses lintas pengguna, kuota/tenggat, komitmen terpisah, revisi, portofolio, kehadiran/evaluasi, apresiasi, Storage privat, dan migrasi ulang. Pengujian tidak mengakses database alumni online.

`npm run test:visitors` memeriksa registrasi sesi anonim, kepemilikan isian/lampiran, dan penolakan pengambilalihan menggunakan email yang sama.

`npm run build` lalu `npm run test:auth` menjalankan Chrome (dapat diatur melalui `CHROME_PATH`) dengan Auth sintetis dan PostgreSQL terisolasi. Cakupan: pencatatan tracking, direktori langsung terbuka, sesi mentoring otomatis, profil/rencana tersimpan, reload, keluar, registrasi lama, kegagalan tracking, dan layanan sesi belum aktif. Semua permintaan Supabase dicegat; tidak mengirim email atau menulis database produksi.

## Batas layanan

Webinar menggunakan tautan pertemuan eksternal milik mentor; aplikasi tidak menyediakan streaming atau undangan kalender otomatis. Pembaruan dimuat setelah aksi, saat kembali ke tab browser, atau melalui Muat ulang. Ringkasan penyelesaian tersimpan di database dan dapat diunduh sebagai HTML untuk dicetak; bukan sertifikasi kompetensi atau dokumen dengan tanda tangan resmi. Halaman yang sebelumnya memakai form akses email (Talent Pool, Job Post, Jaringan Alumni, detail layanan) sekarang memakai pencatatan email pengunjung yang sama. Data pendataan lama dipertahankan, tetapi bukan bukti kepemilikan email. Portal admin lama tetap terpisah; hak mentoring tetap diperiksa database.

## Referensi implementasi

- https://supabase.com/docs/guides/database/postgres/row-level-security
- https://supabase.com/docs/guides/database/functions
- https://supabase.com/docs/guides/auth/auth-anonymous
- https://supabase.com/docs/reference/javascript/auth-onauthstatechange
