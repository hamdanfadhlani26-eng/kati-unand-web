# Presentasi sisi mentor

Untuk alur terbaru sampai hasil mentee ditinjau, gunakan [panduan sesi dan tindak lanjut](session-followup.md). Setelah mencatat sesi baru, isi tindak lanjut dan tenggat; pendampingan baru dapat diselesaikan sesudah hasilnya ditinjau sampai Selesai.

Demo mentor sekarang tersambung ke [demo mentee](mentee-dashboard.md) di browser yang sama. Gunakan tautan Lihat Demo Mentee untuk memperlihatkan dampak keputusan dan catatan mentor. Reset dari salah satu sisi mengembalikan seluruh skenario bersama.

Buka https://alumnova.vercel.app/talent-pool/mentoring/demo-mentor langsung, tanpa email, password, atau OTP. Identitas contoh: **Arif Pratama — Mentor Demo**, `mentor.demo@example.com`. Email ini hanya label fiktif, bukan kredensial akun Supabase.

Halaman memakai komponen Dashboard Mentor yang sama dengan layanan utama, dengan skenario lokal yang terpisah. Semua nama, profil, dan kegiatan adalah fiktif. Tidak ada akun, pesan, atau data contoh yang dibuat di Supabase. Demo dapat digunakan tanpa aktivasi SQL dashboard produksi. Halaman diberi noindex.

## Urutan presentasi

1. Buka link dan klik **Reset demo** jika pernah melakukan latihan. Konfirmasi untuk mengembalikan skenario awal.
2. Tunjukkan KPI: 2 mentee aktif dari kuota 5, 2 pengajuan baru, 3 sesi bulan ini, 1 pendampingan selesai.
3. Pada pengajuan Nadia Putri, klik **Lihat profil**, lalu **Terima** dan simpan catatan. KPI aktif menjadi 3, pengajuan menjadi 1.
4. Pada detail Nadia, pilih **Atur jadwal**. Isi tanggal/jam WIB dan tautan pertemuan bila diperlukan.
5. Klik **Salsa Amalia** di Mentee saya. Satu sesi berstatus Terjadwal sudah melewati waktunya agar bisa ditandai **Terlaksana** saat demonstrasi. Isi catatan; KPI sesi menjadi 4.
6. Dari sisi mentee Salsa, kirim progres/hasil. Mentor meninjau sampai tindak lanjut Selesai, lalu klik **Selesaikan pendampingan**, isi hasil dan konfirmasi. KPI selesai menjadi 2; catatan tetap tersedia melalui filter Selesai.
7. Pengajuan Rizky dapat dipakai untuk menunjukkan penolakan dengan alasan. Gunakan Reset demo untuk mengulang seluruh alur.

Perubahan disimpan dengan kunci `alumnova-mentor-demo-v1` di localStorage, tetap ada setelah refresh di browser yang sama. Browser/perangkat lain mendapat skenario awalnya sendiri. Reset hanya menyentuh data demo, tidak mengubah sesi atau email tracking yang sedang digunakan. Tanggal contoh dibuat relatif terhadap saat reset agar siap untuk presentasi hari berikutnya.

`npm run test:demo` memeriksa alur browser lengkap, penyimpanan, reset, layout ponsel, serta memastikan tidak ada permintaan Supabase. `DEMO_BASE_URL` dapat diarahkan ke situs publik untuk pemeriksaan tanpa mutasi produksi.
