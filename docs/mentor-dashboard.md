# Dashboard mentor sederhana

Mentor berstatus disetujui langsung membuka Dashboard Mentor pada halaman mentoring. Akses tetap memakai email tracking dan sesi pengunjung yang sudah ada, tanpa password, kode, atau email otomatis.

## Isi dan alur

- Empat KPI otomatis: mentee aktif/kuota, pengajuan baru, sesi terlaksana bulan ini (WIB), dan pendampingan selesai. KPI ini mencakup pendampingan langsung; pemakaian slot oleh program lain ditampilkan terpisah.
- Pengajuan mentee: nama, minat, tujuan, profil terkait, serta terima/tolak dengan catatan. Mentor dapat menerima terlebih dahulu dan mengatur jadwal kemudian.
- Mentee saya: filter aktif/selesai, tujuan, pertemuan berikutnya, dan detail profil, jadwal, serta catatan sesi.
- Mentor mengatur atau mengubah jadwal WIB dan tautan opsional. Setelah waktunya tiba, mentor menandai sesi terlaksana dengan catatan pembahasan/tindak lanjut. Menjadwalkan sesi saja tidak menaikkan KPI.
- Menyelesaikan pendampingan membutuhkan catatan hasil. Jadwal tersisa dibatalkan, catatan sesi yang terlaksana dipertahankan, dan slot dibebaskan. Pembatalan oleh mentee juga membatalkan jadwal tersisa.
- Mentee membaca jadwal dan catatan melalui Pengajuan mentor. Hanya mentor terkait/pengelola dapat menulisnya.

## Aktivasi Supabase

Jalankan `supabase/migrations/20261214_mentor_dashboard.sql` di SQL Editor setelah migrasi pemilihan mentor. Dapat dijalankan ulang tanpa menghapus data. Tidak ada perubahan pengaturan email/Auth.

Tanpa migrasi baru, dashboard tetap menampilkan pengajuan dan mentee, tetapi penjadwalan dinonaktifkan dan KPI sesi menampilkan tanda pisah. Aktivasi harus diverifikasi terpisah dari keberhasilan deploy web.

## Penyimpanan dan pemeriksaan

`mentoring_meetings` menyimpan jadwal, status, tautan, catatan, serta penulisnya. Akses tabel langsung dicabut; RPC memeriksa sesi dan kepemilikan, mengunci pendampingan sebelum perubahan, dan menolak sesi pada pendampingan tertutup. Profil mentee dibatasi ke bidang profesional, tanpa email, telepon, atau PIN. Catatan dibagikan hanya kepada pihak pendampingan dan pengelola.

`npm run test:dashboard` memeriksa aturan akses, hitungan batas bulan WIB, penjadwalan ulang, status akhir, dan migrasi ulang di PostgreSQL terisolasi. `npm run test:auth` menguji alur browser, KPI, catatan, reload, tampilan mobile, serta akses email tracking tanpa pengiriman email. Tidak ada data uji yang ditulis ke produksi.
