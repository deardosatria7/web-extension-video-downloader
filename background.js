const MIN_FILE_SIZE = 500 * 1024;
const YOUTUBE = /(^|\.)(youtube\.com|googlevideo\.com)$/;

// Semua tulisan ke storage diantrekan supaya request yang datang bersamaan tidak saling menimpa.
let queue = Promise.resolve();
const enqueue = (task) => { queue = queue.then(task).catch(console.error); };

const header = (details, name) =>
  details.responseHeaders?.find((h) => h.name.toLowerCase() === name)?.value ?? '';

const classify = (url, contentType) => {
  const path = url.pathname.toLowerCase();
  const type = contentType.toLowerCase();
  // Potongan stream bukan video utuh, jadi tidak didaftar.
  if (/\.(ts|m4s)$/.test(path) || /mp2t|iso\.segment/.test(type)) return null;
  if (path.endsWith('.m3u8') || type.includes('mpegurl')) return 'hls';
  if (/\.(mp4|webm)$/.test(path) || type.startsWith('video/')) return 'file';
  return null;
};

chrome.webRequest.onHeadersReceived.addListener(
  (details) => {
    if (details.tabId < 0 || details.statusCode >= 300) return;
    // Request halaman unduhan sendiri tidak ikut didaftar.
    if (details.initiator?.startsWith('chrome-extension://')) return;

    const url = new URL(details.url);
    if (YOUTUBE.test(url.hostname)) return;

    const contentType = header(details, 'content-type');
    const kind = classify(url, contentType);
    if (!kind) return;

    // Pada request sebagian (206), ukuran file utuh ada di Content-Range, bukan Content-Length.
    const total = header(details, 'content-range').split('/')[1] ?? header(details, 'content-length');
    const size = Number(total) || 0;
    if (kind === 'file' && size && size < MIN_FILE_SIZE) return;

    enqueue(async () => {
      const key = `tab:${details.tabId}`;
      const list = (await chrome.storage.session.get(key))[key] ?? [];
      if (list.some((item) => item.url === details.url)) return;
      list.push({ url: details.url, kind, size, contentType });
      await chrome.storage.session.set({ [key]: list });
      await chrome.action.setBadgeText({ tabId: details.tabId, text: String(list.length) });
    });
  },
  { urls: ['<all_urls>'], types: ['media', 'xmlhttprequest', 'object', 'other'] },
  ['responseHeaders'],
);

const clearList = async (tabId) => {
  await chrome.storage.session.remove(`tab:${tabId}`);
  // Gagal kalau tabnya sudah ditutup.
  await chrome.action.setBadgeText({ tabId, text: '' }).catch(() => {});
};

// Daftar dikosongkan saat halaman dimuat ulang...
chrome.webRequest.onBeforeRequest.addListener(
  (details) => { if (details.tabId >= 0) enqueue(() => clearList(details.tabId)); },
  { urls: ['<all_urls>'], types: ['main_frame'] },
);

// ...dan saat alamat berganti tanpa muat ulang (pushState), yang tidak memicu request main_frame.
chrome.tabs.onUpdated.addListener((tabId, changeInfo) => {
  if (!changeInfo.url) return;
  const page = changeInfo.url.split('#')[0];
  enqueue(async () => {
    const key = `page:${tabId}`;
    if ((await chrome.storage.session.get(key))[key] === page) return;
    await chrome.storage.session.set({ [key]: page });
    await clearList(tabId);
  });
});

chrome.tabs.onRemoved.addListener((tabId) => {
  enqueue(() => chrome.storage.session.remove([`tab:${tabId}`, `page:${tabId}`]));
});
