# The Cosmic

[Website](https://blacmagister.github.io/thecosmic/) · GitHub Pages

1. Di Settings → Secrets and variables → Actions, buat **repository secret** bernama `COSMIC_PASSWORD` dengan minimal 16 karakter acak unik dari pengelola kata sandi.
2. Opsional, tambahkan `COSMIC_MESSAGE` untuk pesan pribadi. Pesan bawaan terlihat di kode publik.
3. Setelah mengubah secret, jalankan Actions → The Cosmic Pages → Run workflow → main. Push ke main juga memicu deploy. Tanpa password yang memenuhi syarat, hanya halaman login yang terbit.

Browser membuka pesan AES-256-GCM dengan kunci dari PBKDF2-SHA256 (600.000 iterasi). Halaman dan file terenkripsi bisa diunduh siapa pun dan tebakan password bisa diuji secara offline. GitHub Actions menerima password saat build. Lindungi akses tulis ke main dan periksa perubahan sebelum merge. Mengganti password tidak mencabut akses ke salinan lama. Jangan simpan data sensitif di repo atau gunakan untuk rahasia bernilai tinggi.
