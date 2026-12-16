const origin = 'https://eternal-gores.com';
const mediaPath = /^\/static\/(?:avatars|banners|clan_avatars|clan_banners)\/[\w.-]+\.(?:webp|png|jpe?g|gif)$/i;
const thumbPath = /^\/api\/maps\/[1-9]\d*\/thumb$/;
const cacheAge = 600_000;

const signatures = {
  'image/webp': (bytes) => bytes.toString('ascii', 0, 4) === 'RIFF' && bytes.toString('ascii', 8, 12) === 'WEBP',
  'image/png': (bytes) => bytes.subarray(0, 8).equals(Buffer.from('89504e470d0a1a0a', 'hex')),
  'image/jpeg': (bytes) => bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255,
  'image/gif': (bytes) => /^GIF8[79]a$/.test(bytes.toString('ascii', 0, 6)),
};

function imageUrl(input) {
  if (typeof input !== 'string' || input.length > 512) return null;
  const url = URL.parse(input, origin);
  if (!url || url.origin !== origin || url.username || url.password || url.hash) return null;
  if (mediaPath.test(url.pathname) && !url.search) return url.href;
  if (thumbPath.test(url.pathname) && /^\?v=[0-9a-f]{1,64}$/i.test(url.search)) return url.href;
  if (thumbPath.test(url.pathname) && !url.search) return url.href;
  return null;
}

export function createImageLoader({ fetchImpl = fetch, now = Date.now, maxBytes = 2 * 1024 * 1024 } = {}) {
  const cache = new Map();
  const pending = new Map();
  let cacheBytes = 0;
  const byteBudget = 8 * 1024 * 1024;
  const remove = (url) => {
    cacheBytes -= cache.get(url).value.length;
    cache.delete(url);
  };

  async function download(url) {
    const response = await fetchImpl(url, {
      redirect: 'error',
      signal: AbortSignal.timeout(2500),
      headers: { accept: 'image/webp,image/png,image/jpeg,image/gif' },
    });
    const type = response.headers.get('content-type')?.split(';')[0].trim().toLowerCase();
    if (!response.ok || !response.body || !Object.hasOwn(signatures, type) ||
      Number(response.headers.get('content-length')) > maxBytes) {
      await response.body?.cancel();
      return '';
    }
    const reader = response.body.getReader();
    const chunks = [];
    let bytes = 0;
    try {
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        bytes += value.byteLength;
        if (bytes > maxBytes) {
          await reader.cancel();
          return '';
        }
        chunks.push(value);
      }
    } finally {
      reader.releaseLock();
    }
    const buffer = Buffer.concat(chunks, bytes);
    if (!signatures[type](buffer)) return '';
    const value = `data:${type};base64,${buffer.toString('base64')}`;
    if (value.length <= byteBudget) {
      cache.set(url, { value, expires: now() + cacheAge });
      cacheBytes += value.length;
      while (cache.size > 64 || cacheBytes > byteBudget) remove(cache.keys().next().value);
    }
    return value;
  }

  return async function image(input) {
    const url = imageUrl(input);
    if (!url) return '';
    const stored = cache.get(url);
    if (stored?.expires > now()) return stored.value;
    if (stored) remove(url);
    if (pending.has(url)) return pending.get(url);
    if (pending.size >= 24) return '';
    const current = download(url).catch(() => '').finally(() => pending.delete(url));
    pending.set(url, current);
    return current;
  };
}
