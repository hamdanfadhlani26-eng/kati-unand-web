# Mentoring dari Profile Expert/Mentor

Daftar Cari mentor bersumber dari `alumni_profiles`, sama dengan Profile Expert/Mentor pada halaman profil alumni. Akun mentor terpisah dari profil katalog dan hanya dihubungkan secara eksplisit oleh pengelola mentoring yang berwenang; nama maupun email yang diketik tidak memberikan hak atas profil expert.

## Aktivasi

Jalankan `supabase/migrations/20261215_expert_mentoring.sql` di Supabase SQL Editor setelah migrasi sesi/tindak lanjut. Migrasi dapat dijalankan ulang. Tidak perlu mengubah pengaturan email atau anonymous sign-in yang sudah aktif.

Sebelum migrasi tersedia, web tetap menampilkan profil profesional dari katalog dan menonaktifkan pengajuan baru. Pengajuan, sesi, dan catatan lama tetap dapat diakses.

## Alur mentee

1. Dari kartu Profile Expert/Mentor, klik Ajukan pendampingan, atau buka Mentoring → Cari mentor.
2. Bandingkan pengalaman, bidang, dan ketersediaan. Expert yang belum terhubung tidak ditampilkan sebagai mentor aktif dan tidak memiliki angka slot rekaan.
3. Lengkapi profil Talent Pool bila diperlukan, lalu isi minat, tujuan, dan waktu yang tersedia.
4. Untuk expert tanpa akun mentor, pengajuan berstatus menunggu pengelola. Pengelola mengonfirmasi kesediaan expert dan menghubungkan akunnya.
5. Mentor/pengelola meninjau pengajuan. Setelah diterima, alur jadwal, konfirmasi mentee, catatan sesi, tugas, revisi, dan penyelesaian berjalan seperti sebelumnya.

## Pengelola

Tab Pengelola → Hubungkan Profile Expert/Mentor menampilkan jumlah pengajuan yang menunggu. Jika akun belum ada, expert masuk pada browsernya sendiri, mengisi profil Talent Pool, lalu mendaftar sebagai mentor atau didaftarkan pengelola. Selesaikan tiga tahap pemeriksaan mentor yang sudah tersedia.

Pilih akun mentor aktif yang benar, verifikasi identitas serta kesediaan expert, dan centang konfirmasi sebelum menghubungkan. Pengajuan menunggu diteruskan tanpa otomatis disetujui. Hubungan satu expert–satu akun tidak bisa ditimpa dari UI. Jika ada pengajuan ke diri sendiri atau pengajuan ganda yang lama, selesaikan/batalkan terlebih dahulu; sistem tidak menghapusnya diam-diam.

Pengelola mentoring memakai hak `mentoring_admins`; login halaman admin lama tidak otomatis memberikan hak ini. Jangan memakai email tracking sebagai bukti kepemilikan akun. Sesi pengunjung masih terikat browser yang sama seperti sebelumnya.

## Data dan pengujian

RPC katalog hanya mengembalikan field profesional yang disebutkan secara eksplisit, bukan kontak privat atau PIN. Riwayat menyimpan ID dan nama expert saat dipilih sehingga penghapusan katalog tidak menghapus pengajuan lama. Kapasitas tetap diperiksa pada pengajuan ke akun aktif dan pada persetujuan.

- `npm run test:experts`: pencocokan katalog, migrasi, privasi, otorisasi, penghubungan, kapasitas, jadwal, dan riwayat.
- `npm run build` lalu `npm run test:auth`: browser dengan database PostgreSQL sintetis dan seluruh panggilan Supabase dicegat; mencakup expert terhubung/tidak terhubung, tautan langsung, pengelola, mentor, mentee, dan tampilan sebelum migrasi.

Demo mentor/mentee tetap menggunakan tokoh sintetis yang diberi label demo. Integrasi katalog nyata berada pada halaman mentoring utama.
