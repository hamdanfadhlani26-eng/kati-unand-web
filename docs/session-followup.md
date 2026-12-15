# Sesi mentoring dan tindak lanjut

Alur minimum: mentor mengatur sesi → mentee konfirmasi atau mengusulkan perubahan → mentor mencatat sesi terlaksana dan satu tindak lanjut → mentee mengirim progres/tautan hasil → mentor menyelesaikan atau meminta perbaikan.

## Jadwal dan hasil sesi

Pada Dashboard Mentor, buka nama pada **Mentee saya → Atur jadwal**. Isi topik, tanggal/jam WIB, durasi 15–240 menit, dan tempat atau tautan. Mentee merespons dari Dashboard Mentee. Jika waktunya sudah lewat tetapi sesi belum dicatat, konfirmasi masih tersedia di Sesi menunggu pencatatan.

Permintaan perubahan harus berisi alasan/usulan waktu. Mentor mengedit jadwal setelah menyepakati waktunya; perubahan selalu mengembalikan status ke menunggu konfirmasi. Nomor versi jadwal mencegah respons lama menyetujui jadwal baru tanpa disadari.

Sesi baru dapat ditandai terlaksana setelah waktu mulai tiba dan mentee mengonfirmasi hadir. Mentor wajib mengisi ringkasan, satu tindak lanjut utama, dan tenggat WIB. Sesi lama yang sudah selesai tetap dapat dibaca tanpa diwajibkan memiliki tugas baru.

## Tindak lanjut

- Mentee mengisi apa yang sudah dikerjakan dan kendalanya; tautan hasil HTTP/HTTPS opsional. Pengiriman tetap diperbolehkan jika lewat tenggat, dengan penanda terlambat pada pekerjaan yang belum dikirim.
- Status: Perlu dikerjakan → Menunggu tinjauan mentor → Selesai / Perlu perbaikan. Hasil yang sedang ditinjau tidak bisa ditimpa; mentee mengirim versi baru setelah mentor meminta perbaikan.
- Mentor/pengelola wajib memberi komentar saat meninjau. Kiriman dan tinjauan tersimpan sebagai riwayat per sesi, termasuk tautan setiap versi. Nomor versi tugas menolak tinjauan yang sudah kedaluwarsa.
- Kotak Menunggu tinjauan pada dashboard mentor menautkan hasil yang perlu diperiksa. Dashboard mentee menampilkan tindak lanjut, tenggat, dan masukan pada riwayat sesi.
- Pendampingan tidak dapat ditandai selesai selama tindak lanjut masih terbuka, menunggu tinjauan, atau perlu perbaikan. Mentee tetap dapat membatalkan pendampingan; riwayat disimpan dan berhenti menerima perubahan.

## Aktivasi Supabase

Jalankan `supabase/migrations/20261214_session_followup.sql` setelah migrasi dashboard mentor. Migrasi ini menambah kolom sesi, mengganti RPC perubahan sesi, menambahkan penanda kesiapan pada RPC pembacaan, dan memasang pemeriksaan sebelum pendampingan ditutup. Tidak menghapus data lama dan dapat dijalankan ulang. Tidak perlu mengubah email/Auth.

Sebelum migrasi tersedia, web memakai formulir jadwal/catatan sebelumnya dan menyembunyikan tindakan konfirmasi/tindak lanjut. Migrasi dan deploy web diverifikasi secara terpisah.

Seluruh perubahan dilakukan melalui RPC yang memeriksa identitas: hanya mentee terkait boleh mengonfirmasi dan mengirim hasil, hanya mentor terkait/pengelola boleh menjadwalkan, mencatat sesi, dan meninjau. Tabel tetap tidak dapat ditulis langsung. Penguncian memakai urutan pendampingan kemudian sesi sehingga perubahan dan penutupan tidak saling melewati pemeriksaan.

## Presentasi singkat

1. Buka Demo Mentor, klik Reset demo, lalu pilih **Salsa Amalia** pada Mentee saya.
2. Sesi latihan Salsa sudah lewat waktunya dan berstatus dikonfirmasi. Klik Tandai sesi terlaksana, isi ringkasan, tindak lanjut, dan tenggat.
3. Buka Demo Mentee pada browser yang sama dan pilih Salsa. Klik Kirim progres & hasil, isi progres dan tautan contoh.
4. Kembali ke Demo Mentor → Menunggu tinjauan → Buka hasil. Pilih Perlu perbaikan dan beri masukan.
5. Dari sisi Salsa, kirim perbaikan. Mentor meninjau ulang dan memilih Selesai.
6. Tunjukkan riwayat kiriman/tinjauan, lalu selesaikan pendampingan.

Untuk memperlihatkan penjadwalan, buat sesi baru bagi mentee aktif, lalu buka profil mentee tersebut dan konfirmasi. Sesi mendatang belum bisa ditandai terlaksana; gunakan sesi latihan Salsa untuk demonstrasi sesudah sesi tanpa menunggu waktu nyata.

Demo berbagi data lokal pada browser/origin yang sama, tidak membuat akun atau data Supabase. Data demo lama ditingkatkan tanpa menghapus perubahan. Perangkat berbeda memakai skenario berbeda.

## Verifikasi

`npm run test:followups`: PostgreSQL terisolasi, kepemilikan, versi jadwal/tugas, revisi berulang, riwayat, penutupan dan migrasi ulang. `npm run test:auth`: alur browser memakai RPC PostgreSQL sintetis termasuk konfirmasi dan revisi. `npm run test:demo`: seluruh alur dua sisi, mobile, reset, dan reload dengan nol request Supabase. Tidak ada data uji yang ditulis ke produksi.
