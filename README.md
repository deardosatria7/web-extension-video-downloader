# Video Downloader

Extension Chrome/Edge yang mendeteksi video di halaman web dan mengunduhnya.

## Fitur

- Mendeteksi file video (`.mp4`, `.webm`) dan streaming HLS (`.m3u8`), termasuk dari dalam iframe.
- Jumlah video yang terdeteksi tampil di ikon; daftarnya ada di popup.
- File langsung diunduh lewat download manager browser.
- HLS diunduh dari halaman milik extension: pilih kualitas, ada progress bar dan tombol **Batalkan**.
- Pembatalan membuang data sementara dan file kosong yang tertinggal.

## Instalasi

Butuh Chrome atau Edge versi 123 ke atas.

1. Buka `chrome://extensions` (Edge: `edge://extensions`).
2. Nyalakan **Developer mode**.
3. Klik **Load unpacked**, lalu pilih folder ini.

Setelah mengubah kode, klik **Reload** pada kartu extension. Jangan reload saat unduhan HLS berjalan, karena unduhannya akan terputus.

## Cara pakai

1. Buka halaman yang ada videonya dan putar. Kalau video sudah berjalan sebelum extension dipasang, refresh halamannya.
2. Klik ikon extension, lalu **Unduh** pada video yang diinginkan.
3. Untuk HLS: di tab yang terbuka, pilih kualitas, klik **Simpan dan unduh**, pilih lokasi, dan biarkan tab terbuka sampai selesai.

Hasil HLS berupa file `.ts` (atau `.mp4` kalau playlist-nya fMP4). Bisa diputar di VLC dan Jellyfin. Untuk mengubahnya ke MP4 tanpa mengurangi kualitas:

```
ffmpeg -i video.ts -c copy video.mp4
```

## Batasan

- Video ber-DRM (Netflix, Disney+, dan sejenisnya) tidak didukung.
- YouTube sengaja diabaikan.
- HLS terenkripsi, siaran langsung, dan playlist berbasis byte range belum didukung.
- Kalau audio HLS terpisah dari video, audionya diunduh sebagai file tersendiri.
- Server yang menolak permintaan karena header `Referer` belum ditangani.
- Menutup tab unduhan di tengah jalan bisa meninggalkan file kosong atau `.crswap` yang harus dihapus manual. Pakai tombol **Batalkan** terlebih dulu.

Unduh hanya konten yang kamu berhak simpan.
