# Pemilihan mentor berdasarkan minat

Mentee dapat memilih mentor yang sudah disetujui melalui tab **Cari mentor**, kemudian mengajukan pendampingan langsung. Alur ini berdampingan dengan pendaftaran program/cohort yang sudah ada.

## Alur

1. Mentor mendaftar sendiri dengan bidang pendampingan, keahlian, pengalaman, bukti profesional, jadwal, dan kapasitas. Pengelola juga dapat memilih profil Talent Pool yang sudah terhubung ke sesi dan mendaftarkannya dengan persetujuan mentor.
2. Pendaftaran mentor tetap melalui tiga tahap tinjauan. Hanya mentor berstatus `approved` muncul di daftar pilihan mentee.
3. Daftar diurutkan berdasarkan kecocokan bidang dengan minat pada profil mentee. Pencocokan memakai label bidang dan kata kunci keahlian; bukan penilaian kualitas atau jaminan hasil. Pengguna dapat mencari nama/keahlian, menyaring bidang, dan memilih hanya mentor yang memiliki slot.
4. Mentee memilih mentor, mengisi minat, tujuan, dan waktu yang tersedia. Pengajuan masuk ke **Pengajuan mentor**, hanya dapat dilihat mentee, mentor yang dituju, dan pengelola.
5. Mentor atau pengelola menerima/menolak dengan catatan. Setelah [dashboard mentor](mentor-dashboard.md) diaktifkan, mentor dapat menerima terlebih dahulu lalu mengatur pertemuan. Sebelum migrasi dashboard, penerimaan masih membutuhkan kesepakatan jadwal. Tautan hanya muncul bagi pihak yang berhak; tidak ada email otomatis.
6. Mentee dapat membatalkan. Mentor/pengelola dapat menandai selesai dengan hasil atau tindak lanjut. Riwayat tetap tersimpan; pendampingan selesai/batal membebaskan slot.

Pendampingan langsung tidak otomatis membuat proyek/cohort, webinar, atau apresiasi. Fitur proyek terstruktur tetap tersedia melalui program mentoring.

## Aktivasi

Jalankan `supabase/migrations/20261214_mentor_selection.sql` setelah dua migrasi mentoring/pengunjung sebelumnya. Migrasi dapat dijalankan ulang tanpa menghapus data. Pengaturan sesi pengunjung yang sudah aktif tetap digunakan; tidak perlu pengaturan email.

Jika migrasi belum tersedia, profil dan program lama tetap dapat dibuka. Daftar mentor dapat dilihat, tetapi pengajuan langsung belum aktif.

## Aturan penyimpanan

- `mentoring_requests` menyimpan identitas mentor/mentee, minat, tujuan, waktu, keputusan, dan jadwal.
- RLS dan pencabutan akses tabel langsung membatasi semua perubahan melalui RPC yang memeriksa sesi, peran, dan status.
- Mentee tidak dapat memilih diri sendiri, menyetujui pengajuan sendiri, atau membuat dua pengajuan terbuka kepada mentor yang sama.
- Persetujuan mengunci baris mentor dan memeriksa kapasitas. Slot mencakup permintaan langsung yang diterima serta enrollment cohort berstatus accepted/active. Trigger pada enrollment juga menjaga kapasitas ketika kurasi dilakukan melalui RPC lama.
- Pendaftaran mentor oleh pengelola tidak memberikan persetujuan otomatis; asal pendaftaran dicatat dalam audit.

## Verifikasi

`npm run test:mentors` menguji pencocokan minat serta aturan pendaftaran, keputusan, kepemilikan, kuota lintas alur, dan migrasi ulang di PostgreSQL terisolasi. `npm run test:auth` menguji daftar/filter mentor, pengajuan mentee, persetujuan mentor, jadwal, pembatalan, pendaftaran oleh pengelola, serta layout mobile menggunakan browser dan database sintetis. Tidak ada penulisan data uji ke produksi.
