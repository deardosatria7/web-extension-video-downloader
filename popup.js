const formatSize = (bytes) => (bytes ? `${(bytes / 1024 / 1024).toFixed(1)} MB` : 'ukuran tidak diketahui');

const baseName = (title) => {
  // Karakter yang dilarang Windows di nama file.
  const name = (title ?? '').replace(/[\\/:*?"<>|\x00-\x1f]/g, ' ').trim().replace(/\.+$/, '').slice(0, 120);
  return name || 'video';
};

const fileName = (title, item) => {
  const extension = /webm/i.test(item.contentType) || /\.webm$/i.test(new URL(item.url).pathname) ? 'webm' : 'mp4';
  return `${baseName(title)}.${extension}`;
};

const render = async () => {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  const key = `tab:${tab.id}`;
  const items = (await chrome.storage.session.get(key))[key] ?? [];

  document.getElementById('empty').hidden = items.length > 0;
  document.getElementById('list').replaceChildren(...items.map((item) => {
    const url = new URL(item.url);

    const name = document.createElement('div');
    name.className = 'name';
    name.textContent = url.pathname.split('/').pop() || url.hostname;
    name.title = item.url;

    const meta = document.createElement('div');
    meta.className = 'meta';
    meta.textContent = `${item.kind === 'hls' ? 'HLS' : formatSize(item.size)} · ${url.hostname}`;

    const info = document.createElement('div');
    info.className = 'info';
    info.append(name, meta);

    const button = document.createElement('button');
    button.textContent = 'Unduh';
    button.addEventListener('click', () => {
      if (item.kind === 'hls') {
        const query = new URLSearchParams({ url: item.url, name: baseName(tab.title) });
        chrome.tabs.create({ url: `download.html?${query}` });
        return;
      }
      chrome.downloads.download({ url: item.url, filename: fileName(tab.title, item), saveAs: true });
    });

    const row = document.createElement('li');
    row.append(info, button);
    return row;
  }));
};

chrome.storage.session.onChanged.addListener(render);
render();
