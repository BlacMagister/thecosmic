# The Cosmic

[Website](https://blacmagister.github.io/thecosmic/) · GitHub Pages

1. Di Settings → Secrets and variables → Actions, buat **repository secret** bernama `COSMIC_PASSWORD` dengan minimal 16 karakter acak unik dari pengelola kata sandi.
2. Opsional, tambahkan `COSMIC_MESSAGE` untuk pesan pribadi. Pesan bawaan terlihat di kode publik.
3. Setelah mengubah secret, jalankan Actions → The Cosmic Pages → Run workflow → main. Push ke main juga memicu deploy. Tanpa password yang memenuhi syarat, hanya halaman login yang terbit.

Browser membuka pesan AES-256-GCM dengan kunci dari PBKDF2-SHA256 (600.000 iterasi). Halaman dan file terenkripsi bisa diunduh siapa pun dan tebakan password bisa diuji secara offline. GitHub Actions menerima password saat build. Lindungi akses tulis ke main dan periksa perubahan sebelum merge. Mengganti password tidak mencabut akses ke salinan lama. Jangan simpan data sensitif di repo atau gunakan untuk rahasia bernilai tinggi.

## Cloudflare Workers + D1

1. Buka [Cloudflare](https://dash.cloudflare.com/) → Workers & Pages → Create application → Import a repository. Hubungkan GitHub hanya untuk BlacMagister/thecosmic.
2. Gunakan Worker `thecosmic`, branch produksi `main`, direktori root, build command kosong dan deploy command `npx wrangler deploy`. Nonaktifkan deploy branch lain. Wrangler menyiapkan binding D1 `DB` untuk `thecosmic-room`. Gunakan database baru khusus aplikasi ini.
3. Di Worker → Settings → Variables and Secrets, tambahkan **Secret** bernama `COSMIC_PASSWORD` dengan minimal 16 karakter acak baru. Simpan dan deploy. Jangan gunakan password GitHub Pages yang lama. Secret harus tersedia saat Worker berjalan.
4. Buka URL workers.dev dari dashboard. Login pertama membuat tabel. Ubah pesan, keluar lalu masuk lagi untuk memeriksa penyimpanan. Sesi berlaku satu jam. Pesan di D1 bisa dibaca oleh administrator database. Jangan bagikan akses tulis ke repo atau Cloudflare.

GitHub Pages tetap menjalankan versi terenkripsi terpisah tanpa akses D1. Pesan lama tidak dipindahkan otomatis. Setelah Worker terverifikasi, nonaktifkan workflow Pages dan batalkan publikasi Pages jika versi lama sudah tidak diperlukan.

Untuk pengujian lokal gunakan Node.js 24, jalankan `npm ci`, isi `.dev.vars` dengan COSMIC_PASSWORD khusus pengujian lalu jalankan `npm run dev`. Uji paket dengan `npx wrangler deploy --dry-run`.

### Profil di Worker

Setelah update, login ulang sekali. Pilih **Ingat perangkat ini** hanya di browser pribadi. Cookie HttpOnly berlaku hingga 400 hari dan diperpanjang saat ada aktivitas setelah satu jam. Tanpa centang, sesi maksimal satu jam. Kunci kembali mencabut sesi browser dan menutup tampilan di semua tab pada alamat yang sama. Alamat domain berbeda memakai cookie terpisah.

Semua profil berbagi satu kunci. Setiap tab memilih profil sendiri. Pesan lama disalin ke Utama saat login pertama. Catatan dan tautan tersimpan di D1. Saat dua tab mengedit versi yang sama, perubahan kedua ditolak. Salin dulu perubahan lokal sebelum memuat ulang. Tunggu status Tersimpan sebelum menutup tab.

Uji pada D1 lokal khusus tes dengan `npm run dev` di port 8787 dan `TEST_PASSWORD` sesuai kata sandi lokal. Jalankan `node tests/profiles.mjs`. Tes menambah profil dan mengubah pesan Utama lokal.

### Pendamping Android

Aplikasi membuka https://thecosmic.my.id di WebView utama. Ketuk kartu profil untuk membuka https://claude.ai di WebView dengan profil penyimpanan tersendiri. Kembali lewat tombol atas untuk memilih profil lain. Sesi Claude tetap di Android. Kunci The Cosmic tidak mengeluarkan akun Claude. Jangan berbagi akses perangkat atau kunci utama.

Dibutuhkan Android 9+ dan Android System WebView yang mendukung MULTI_PROFILE dan WEB_MESSAGE_LISTENER. Tanpa keduanya aplikasi berhenti. Login Google, tautan email, unggah, dan situs eksternal bisa dibatasi di WebView. Browser biasa tidak dapat menggunakan pemisahan ini. Periksa dua profil dengan akun berbeda sebelum penggunaan rutin.

Workflow Cosmic Android membuat dan memverifikasi APK uji dengan kunci sementara baru di setiap build. Build berbeda memerlukan instal ulang yang menghapus sesi lokal. Gunakan kunci Android pribadi yang sama untuk menandatangani setiap pembaruan. Jangan masukkan kunci ke repo.
