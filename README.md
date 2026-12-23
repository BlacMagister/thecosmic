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

### Chrome di VPS

Untuk VPS Linux x86_64 pribadi dengan Docker, jalankan skrip install-vps.sh sebagai root setelah memeriksanya. Skrip memasang Docker bila belum ada, membangun klien Rust dan memasang Google Chrome, TigerVNC, serta Openbox. Tidak ada port Docker yang diterbitkan. Port HTTPS keluar harus tersedia. Sisakan sekitar 2 GB RAM dan beberapa GB disk untuk build. Gunakan VPS khusus tanpa layanan internal sensitif yang bisa dijangkau browser.

Salin kode privat dari terminal ke Hubungkan VPS di halaman Pilih profil pada https://thecosmic.my.id dan konfirmasi dengan kata sandi The Cosmic. Tunggu hingga muncul VPS terhubung. Tekan Buka Claude pada kartu profil. Profil baru langsung dibuka saat koneksi siap. Satu browser dapat aktif sekaligus. Tekan Kembali sebelum berpindah profil. Tekan Ketik untuk keyboard layar. Gunakan bilah alamat Chrome untuk membuka situs lain. Kode pemasangan tersimpan di /etc/thecosmic/pair, dan Worker hanya menyimpan hash di D1. Jangan bagikan kode, akses VPS atau kata sandi utama.

Data Chrome termasuk cookie berada di volume Docker thecosmic_profiles pada direktori dan UID tersendiri per profil. Profil memakai satu container bersama sehingga cocok untuk satu pemilik. Keluar dari The Cosmic tidak menghapus cookie Chrome. Admin VPS dan pengelola infrastruktur harus dipercaya. Tampilan dan input melewati Cloudflare melalui WSS, tanpa enkripsi ujung ke ujung tambahan. Biaya atau kuota Workers, Durable Objects dan transfer VPS berlaku. Login situs pihak ketiga dapat dibatasi berdasarkan jaringan atau kebijakan situs.

Periksa dengan docker logs --tail 10 thecosmic-browser. Hentikan dengan docker stop thecosmic-browser. Jalankan lagi dengan docker start thecosmic-browser. Jangan hapus volume jika ingin mempertahankan sesi. noVNC 1.7.0 diambil dari npm. Sumber tersedia di https://github.com/novnc/noVNC/tree/v1.7.0 dan lisensi di /novnc/LICENSE.txt.

Untuk beralih dari Firefox, gunakan installer yang sama satu kali. Kode koneksi VPS dan volume lama digunakan kembali. Chrome membuat direktori baru per profil sehingga setiap akun perlu login ulang sekali. Profil seccomp Docker berasal dari https://github.com/microsoft/playwright/blob/v1.55.0/utils/docker/seccomp_profile.json untuk mendukung sandbox Chrome. Installer menjalankan pemeriksaan Chrome sebelum mengganti container lama.

### Navigasi HP

Gunakan menu titik tiga di kanan bawah untuk layar penuh, alamat, zoom, atau tab Chrome VPS. Usap satu jari untuk menggulir. Cubit untuk mengubah zoom Chrome, tahan lalu lepaskan untuk klik kanan. Ketuk kolom situs lalu ikon keyboard di bilah bawah untuk mengetik. Tombol keluar paling kiri kembali ke ruang profil. Di Chrome Android, Tambahkan ke layar utama → Instal dapat menyembunyikan bilah browser lokal jika tersedia.

Pengujian sentuh memakai Chromium dengan simulasi server RFB dan VPS lokal. Jalankan Wrangler dengan data pengujian baru dan jalankan tests/mobile.py dengan TEST_PASSWORD yang sama. Memerlukan Python Playwright, Chromium dan websockets 16.
