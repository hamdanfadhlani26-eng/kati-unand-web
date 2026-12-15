# Dashboard mentee dan demo dua sisi

Konfirmasi jadwal, pengiriman progres/hasil, dan masukan revisi kini mengikuti [alur sesi dan tindak lanjut](session-followup.md). Untuk layanan Supabase, fitur tersebut memerlukan migrasi `20261214_session_followup.sql`.

Dashboard Mentee menjadi halaman awal bagi pengguna yang bukan mentor aktif. Mentor aktif juga dapat membuka sisi mentee lewat tab Pendampingan saya. Program/cohort, proyek, portofolio, dan menu sebelumnya tetap tersedia pada tab masing-masing.

## Isi

- Ringkasan status pengajuan, jumlah mentor pendamping aktif, dan total sesi yang dicatat terlaksana.
- Mentor saya: nama/inisial, keahlian, tujuan, bidang pendampingan, status, dan keputusan mentor.
- Pertemuan berikutnya: jadwal terdekat dalam WIB dan tautan jika tersedia. Jadwal batal, sesi selesai, dan pendampingan tertutup tidak ditampilkan sebagai pertemuan berikutnya.
- Riwayat sesi dan catatan mentor, dari yang terbaru. Mentee hanya membaca; keputusan, perubahan jadwal, dan catatan tetap dilakukan mentor/pengelola.
- Jika belum ada pengajuan, ajakan mencari mentor. Jika beberapa pengajuan tersedia, pengguna memilih pendampingan yang ditampilkan; ringkasan tetap mencakup semua pendampingan miliknya.

Data dibaca dari RPC pemilihan mentor dan dashboard yang sudah ada. Tidak ada migrasi baru untuk tampilan mentee. Jika migrasi dashboard belum aktif, ringkasan pengajuan tetap berjalan; jumlah sesi menampilkan tanda pisah dan jadwal/catatan belum tersedia. Catatan jadwal lama tetap ditampilkan untuk pendampingan aktif.

## Demo presentasi

Buka https://alumnova.vercel.app/talent-pool/mentoring/demo-mentee tanpa password atau OTP. Pilih profil pada dropdown:

- **Fajar Maulana**: pendampingan aktif, jadwal mendatang, dan catatan sesi.
- **Nadia Putri**: menunggu persetujuan mentor.
- **Dinda Maharani**: pendampingan selesai dengan riwayat tetap tersedia.
- **Bima Saputra**: mulai dari belum memiliki mentor, pilih Arif Pratama, lalu ajukan tujuan dan waktu yang tersedia.

Untuk memperlihatkan alur lengkap, ajukan sebagai Bima lalu klik Lihat Demo Mentor. Terima pengajuan Bima, atur jadwal, lalu kembali ke Demo Mentee. Pilihan profil Bima tersimpan dan keputusan mentor muncul. Sesi yang sudah lewat dapat ditandai terlaksana dari sisi mentor, kemudian catatannya terlihat pada sisi mentee. Mentee tidak dapat menandai sesi sendiri.

Kedua demo menggunakan skenario fiktif yang sama di localStorage pada browser/origin yang sama. Pergantian halaman, fokus jendela, dan perubahan tab menyegarkan data. Browser/perangkat lain memiliki skenario terpisah. Reset dari salah satu sisi mengembalikan kedua sisi ke kondisi awal. Tidak ada perubahan akun Auth, data produksi, atau pengiriman email.

`npm run test:demo` menguji alur mentor → mentee, kondisi kosong/menunggu/aktif/selesai, pembatalan, reset bersama, reload, batas akses, serta tampilan mobile; semua request Supabase diblokir dan jumlahnya harus nol. `npm run test:auth` memeriksa dashboard mentee dengan RPC database PostgreSQL sintetis dan memastikan sesi mentee lain tidak muncul.
