// Parser playlist HLS (RFC 8216). Fungsi murni, tanpa akses jaringan.
const parseAttributes = (line) =>
  Object.fromEntries(
    [...line.slice(line.indexOf(':') + 1).matchAll(/([A-Z0-9-]+)=("[^"]*"|[^,]*)/g)]
      .map(([, key, value]) => [key, value.replace(/^"|"$/g, '')]),
  );

const parsePlaylist = (text, baseUrl) => {
  const lines = text.split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
  if (lines[0] !== '#EXTM3U') throw new Error('Ini bukan playlist HLS.');

  const resolve = (uri) => new URL(uri, baseUrl).href;
  const variants = [];
  const audios = [];
  const segments = [];
  const unsupported = new Set();
  let pendingVariant = null;
  let map = null;
  let ended = false;

  for (const line of lines) {
    if (line.startsWith('#EXT-X-STREAM-INF:')) {
      pendingVariant = parseAttributes(line);
    } else if (line.startsWith('#EXT-X-MEDIA:')) {
      const media = parseAttributes(line);
      if (media.TYPE === 'AUDIO' && media.URI) {
        audios.push({ name: media.NAME ?? media.LANGUAGE ?? 'audio', url: resolve(media.URI) });
      }
    } else if (line.startsWith('#EXT-X-KEY:')) {
      if (parseAttributes(line).METHOD !== 'NONE') unsupported.add('video terenkripsi');
    } else if (line.startsWith('#EXT-X-BYTERANGE:')) {
      unsupported.add('potongan berbasis byte range');
    } else if (line.startsWith('#EXT-X-MAP:')) {
      const attributes = parseAttributes(line);
      if (attributes.BYTERANGE) unsupported.add('potongan berbasis byte range');
      const url = resolve(attributes.URI);
      if (map && map !== url) unsupported.add('lebih dari satu init segment');
      else if (!map) segments.push(url);
      map = url;
    } else if (line === '#EXT-X-ENDLIST') {
      ended = true;
    } else if (!line.startsWith('#')) {
      if (pendingVariant) {
        variants.push({
          url: resolve(line),
          resolution: pendingVariant.RESOLUTION ?? '',
          bandwidth: Number(pendingVariant.BANDWIDTH) || 0,
        });
        pendingVariant = null;
      } else {
        segments.push(resolve(line));
      }
    }
  }

  variants.sort((a, b) => b.bandwidth - a.bandwidth);
  return { variants, audios, segments, ended, fmp4: map !== null, unsupported: [...unsupported] };
};
