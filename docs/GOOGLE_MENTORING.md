# Mengaktifkan Google untuk Alumnova

Kode memakai Supabase Auth dengan PKCE. Pengunjung lama memilih **Hubungkan Google dari browser asal**; akun mempertahankan UUID dan semua relasi mentoring. Pada perangkat baru, pilih **Masuk dengan Google** menggunakan Google yang sama.

## Pengaturan sekali oleh pemilik layanan

1. Buka [Google Auth Platform](https://console.cloud.google.com/auth/overview), pilih/buat proyek untuk Alumnova. Lengkapi Branding, Audience dan data kontak. Gunakan scope standar `openid`, `userinfo.email`, `userinfo.profile`; aplikasi tidak meminta akses kalender Google.
2. Di Clients, buat OAuth client bertipe **Web application**. Authorized JavaScript origins: `https://alumnova.vercel.app`. Authorized redirect URI: `https://opdbeiioxvpqcqzucein.supabase.co/auth/v1/callback`.
3. Buka [provider Google Supabase Alumnova](https://supabase.com/dashboard/project/opdbeiioxvpqcqzucein/auth/providers). Aktifkan Google, isi Client ID dan Client Secret dari langkah 2, lalu simpan. **Masukkan secret hanya di dashboard Supabase, jangan ke chat, GitHub, atau variabel NEXT_PUBLIC.**
4. Di Supabase Authentication → URL Configuration, Site URL: `https://alumnova.vercel.app`. Tambahkan Redirect URL persis `https://alumnova.vercel.app/auth/callback`. Untuk pengujian lokal saja, tambahkan `http://localhost:3000/auth/callback`; jangan memakai wildcard untuk semua deployment preview.
5. Di Authentication → Sign In / Providers, aktifkan **Allow manual linking**. Pertahankan **Allow anonymous sign-ins** agar pengunjung lama tetap bisa menghubungkan riwayat. Jangan mematikan sesi anonim sebelum migrasi pengguna selesai.
6. Bila Google masih dalam mode Testing, tambahkan akun demonstrasi/penguji sebagai Test users di Audience. Untuk pengguna umum, atur Audience/Publishing status sesuai kebutuhan aplikasi dan ikuti permintaan verifikasi Google jika muncul.

Dokumentasi resmi: [Google di Supabase](https://supabase.com/docs/guides/auth/social-sign-in/auth-google), [menghubungkan akun anonim](https://supabase.com/docs/guides/auth/auth-anonymous/convert), [penghubungan identitas](https://supabase.com/docs/guides/auth/auth-identity-linking).

## Uji aktivasi dengan akun sendiri

1. Buka browser yang menyimpan riwayat mentoring lama, masuk ruang mentoring, pilih Hubungkan Google. Pilih Google milik Anda; pastikan riwayat tetap ada.
2. Buka perangkat/browser lain atau jendela privat. Pilih Masuk dengan Google. Pastikan profil, pengajuan dan catatan yang sama muncul.
3. Uji mentor dan mentee memakai dua Google yang berbeda. Mentor membuat jadwal, mentee mengonfirmasi, mentor mencatat sesi setelah waktunya tiba, mentee mengirim hasil, mentor meninjau dan menyelesaikan pendampingan.
4. Simpan satu sesi ke kalender, lalu periksa tanggal/jam dan notifikasinya. Jadwal dashboard menggunakan WIB; file kalender memakai UTC agar aplikasi kalender dapat menyesuaikan zona waktu.

## Aturan riwayat lama

- Email yang diketik hanya data kontak. Email yang sama tidak boleh mengambil akun pengunjung di perangkat lain.
- Hubungkan Google sebelum keluar, menghapus data browser, atau pindah perangkat. Jika sesi lama sudah hilang, pemulihan perlu pengelola dan bukti kepemilikan; sistem tidak mengklaim riwayat otomatis berdasarkan email.
- Jika Google sudah terhubung ke akun lain, penghubungan ditolak dan sesi asal tidak sengaja dikeluarkan. Penggabungan dua akun yang sudah terpisah tidak dilakukan otomatis. Pengelola harus memverifikasi kedua akun terlebih dahulu.
- Migrasi `20261217_mentor_auto_publication.sql` diperlukan untuk mentor disetujui → profil expert otomatis. Endpoint internalnya sudah terdeteksi ada dan terlindungi saat pengerjaan ini. Tidak diperlukan SQL baru untuk login Google, pengingat dashboard, atau ekspor kalender.

## Pengingat dan kalender

Dashboard menampilkan pengajuan, konfirmasi/perubahan jadwal, sesi menunggu catatan, tugas melewati tenggat, dan hasil menunggu tinjauan. Data dibaca ulang setiap menit saat halaman terlihat, ketika kembali fokus, dan saat koneksi pulih; form yang sedang terbuka tidak dipotong oleh pembaruan.

Sesi dan tenggat tugas dapat disimpan melalui Google Calendar atau file `.ics`. Pengguna harus menekan Simpan/Impor di aplikasi kalender. File menyertakan alarm 30 menit sebelum acara; penerapannya bergantung aplikasi kalender. Tombol Google Calendar menggunakan pengaturan notifikasi kalender pengguna.

Ekspor adalah **salinan, bukan langganan kalender otomatis**. Setelah jadwal berubah/dibatalkan, pengguna perlu mengubah/menghapus salinan kalender. Jangan menambahkan acara yang sama berulang kali. Catatan privat, hasil tugas, lampiran, email dan nomor telepon tidak ikut diekspor; topik/lokasi/tautan pertemuan ikut kalender, sehingga pengguna perlu menjaga kalendernya tetap privat.

## Validasi kode

`npm run test:account-calendar` menguji kepemilikan setelah konversi UUID, penolakan klaim email, callback, konflik identitas, pengingat sesuai peran, kalender UTC, pelipatan Unicode dan pengecualian data privat. `npm run test:auth` menguji browser dengan Supabase Auth/RPC yang diintersepsi ke data sintetis, termasuk penghubungan Google dan login kembali dengan penyimpanan browser kosong. Pengujian tersebut tidak menggantikan uji Google sungguhan setelah konfigurasi provider selesai.
