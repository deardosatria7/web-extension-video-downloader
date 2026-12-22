const PARALLEL = 4;
const ATTEMPTS = 3;

const params = new URLSearchParams(location.search);
const playlistUrl = params.get('url');
const baseName = params.get('name') || 'video';

const [title, quality, start, cancel, progress, status] =
  ['title', 'quality', 'start', 'cancel', 'progress', 'status'].map((id) => document.getElementById(id));

let controller = null;

const request = async (url, signal) => {
  for (let attempt = 1; ; attempt += 1) {
    try {
      const response = await fetch(url, { credentials: 'include', signal });
      if (!response.ok) throw new Error(`server menjawab ${response.status}`);
      return response;
    } catch (error) {
      if (attempt === ATTEMPTS || signal?.aborted) throw error;
      await new Promise((done) => setTimeout(done, attempt * 1000));
    }
  }
};

const loadPlaylist = async (url) => {
  const response = await request(url);
  return parsePlaylist(await response.text(), response.url);
};

const addOption = (label, url) => quality.add(new Option(label, url));

const init = async () => {
  title.textContent = baseName;
  const playlist = await loadPlaylist(playlistUrl);

  if (playlist.variants.length) {
    for (const v of playlist.variants) {
      addOption(`${v.resolution || 'video'} (${(v.bandwidth / 1e6).toFixed(1)} Mbps)`, v.url);
    }
    // Audio terpisah diunduh sebagai file sendiri.
    for (const audio of playlist.audios) addOption(`Audio saja: ${audio.name}`, audio.url);
  } else {
    addOption('Kualitas asli', playlistUrl);
  }

  quality.disabled = start.disabled = false;
  status.textContent = playlist.audios.length
    ? 'Audio video ini terpisah: unduh video, lalu unduh audionya juga.'
    : 'Siap diunduh.';
};

// Diambil paralel, tapi ditulis berurutan.
const downloadSegments = async (segments, writable, signal) => {
  const pending = [];
  let next = 0;
  for (let written = 0; written < segments.length; written += 1) {
    while (next < segments.length && pending.length < PARALLEL) {
      const buffer = request(segments[next], signal).then((response) => response.arrayBuffer());
      // Error ditangani saat giliran di-await; ini mencegah laporan unhandled rejection.
      buffer.catch(() => {});
      pending.push(buffer);
      next += 1;
    }
    await writable.write(await pending.shift());
    signal.throwIfAborted();
    progress.value = (written + 1) / segments.length;
    status.textContent = `${written + 1} / ${segments.length} potongan`;
  }
};

// Disimpan supaya klik kedua langsung membuka dialog simpan.
const cache = new Map();

// Membuang data sementara, lalu file kosong buatan dialog simpan.
const discard = async (file, writable) => {
  await writable.abort().catch(() => {});
  // File lama yang dipilih untuk ditimpa masih berisi, jadi tidak boleh dihapus.
  const empty = (await file.getFile()).size === 0;
  if (empty) await file.remove?.().catch(() => {});
};

const download = async () => {
  const media = cache.get(quality.value) ?? await loadPlaylist(quality.value);
  cache.set(quality.value, media);
  if (media.unsupported.length) throw new Error(`Belum didukung: ${media.unsupported.join(', ')}.`);
  if (!media.ended) throw new Error('Siaran langsung belum didukung.');
  if (!media.segments.length) throw new Error('Playlist tidak berisi potongan video.');

  const extension = media.fmp4 ? 'mp4' : 'ts';
  status.textContent = 'Pilih lokasi simpan.';
  // showSaveFilePicker gagal (SecurityError) kalau klik terakhir sudah lewat beberapa detik.
  const file = await showSaveFilePicker({ suggestedName: `${baseName}.${extension}` });
  const writable = await file.createWritable();

  controller = new AbortController();
  progress.value = 0;
  progress.hidden = cancel.hidden = false;
  cancel.disabled = false;
  try {
    await downloadSegments(media.segments, writable, controller.signal);
    // Setelah titik ini file sedang difinalkan dan tidak bisa dibatalkan lagi.
    cancel.hidden = true;
    await writable.close();
  } catch (error) {
    controller.abort();
    progress.hidden = cancel.hidden = true;
    await discard(file, writable);
    throw error;
  }
  status.textContent = `Selesai: ${file.name}`;
};

cancel.addEventListener('click', () => {
  cancel.disabled = true;
  status.textContent = 'Membatalkan...';
  controller.abort();
});

start.addEventListener('click', async () => {
  quality.disabled = start.disabled = true;
  try {
    await download();
  } catch (error) {
    const messages = { AbortError: 'Dibatalkan.', SecurityError: 'Klik sekali lagi untuk memilih lokasi simpan.' };
    status.textContent = messages[error.name] ?? `Gagal: ${error.message}`;
  }
  quality.disabled = start.disabled = false;
});

// Menutup tab di tengah unduhan membuang hasilnya.
window.addEventListener('beforeunload', (event) => {
  if (start.disabled && !progress.hidden) event.preventDefault();
});

init().catch((error) => { status.textContent = `Gagal: ${error.message}`; });
