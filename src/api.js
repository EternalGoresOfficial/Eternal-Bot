const base = 'https://eternal-gores.com/api/public/v1';
const lightPaths = new Set(['', '/meta', '/servers', '/maps/catalog', '/maps/daily', '/maps/popular', '/home']);
const windowMs = 60_000;
const messages = {
  400: 'Проверьте параметры запроса.',
  404: 'Не найдено или скрыто.',
  429: 'Слишком много запросов. Попробуйте позже.',
  503: 'Eternal Gores временно недоступен.',
};

export function apiError(status, retryAfter) {
  const error = new Error(messages[status]);
  error.status = status;
  if (retryAfter !== undefined) error.retryAfter = retryAfter;
  return error;
}

function cacheEntry(headers, body, timestamp, previous) {
  const control = headers.get('cache-control') ?? previous?.control ?? '';
  if (/(?:^|,)\s*no-store\s*(?:,|$)/i.test(control)) return null;
  const age = Number(headers.get('age')) || 0;
  const maxAge = Number(control.match(/(?:^|,)\s*max-age\s*=\s*"?(\d+)/i)?.[1]) || 0;
  const noCache = /(?:^|,)\s*no-cache\b/i.test(control);
  const etag = headers.get('etag') ?? previous?.etag;
  if (!etag && (noCache || maxAge <= age)) return null;
  return { body, control, etag, expires: noCache ? timestamp : timestamp + Math.max(0, maxAge - age) * 1000 };
}

function retrySeconds(value, timestamp) {
  if (value && /^\d+$/.test(value)) return Math.max(1, Number(value));
  const date = Date.parse(value);
  return Number.isFinite(date) ? Math.max(1, Math.ceil((date - timestamp) / 1000)) : 60;
}

export function createApi({ fetchImpl = fetch, now = Date.now } = {}) {
  const pending = new Map();
  const cache = new Map();
  const all = [];
  const heavier = [];
  let blockedUntil = 0;

  function reserve(path, timestamp) {
    const heavy = !lightPaths.has(path);
    for (const history of [all, heavier]) {
      while (history.length && history[0] <= timestamp - windowMs) history.shift();
    }
    const next = Math.max(
      blockedUntil,
      all.length >= 120 ? all[0] + windowMs : 0,
      heavy && heavier.length >= 24 ? heavier[0] + windowMs : 0,
    );
    if (next > timestamp) throw apiError(429, Math.ceil((next - timestamp) / 1000));
    all.push(timestamp);
    if (heavy) heavier.push(timestamp);
  }

  async function request(url, path, previous) {
    reserve(path, now());
    const signal = AbortSignal.timeout(6000);
    const headers = { accept: 'application/json' };
    if (previous?.etag) headers['if-none-match'] = previous.etag;
    let response;
    try {
      response = await fetchImpl(url, { headers, signal, redirect: 'error' });
    } catch {
      throw apiError(503);
    }

    let body;
    if (response.status === 304 && previous) {
      body = previous.body;
    } else if (response.ok) {
      try {
        if (path === '/home' || path === '/home/feed') {
          body = JSON.parse(await response.text(), (key, value, context) =>
            key === 'id' && typeof value === 'number' && !Number.isSafeInteger(value)
              && /^\d+$/.test(context.source) ? context.source : value);
        } else {
          body = await response.json();
        }
      } catch {
        throw apiError(503);
      }
    } else {
      if (response.status === 404) {
        cache.delete(url);
        throw apiError(404);
      }
      if (response.status === 429) {
        const timestamp = now();
        const delay = retrySeconds(response.headers.get('retry-after'), timestamp);
        blockedUntil = Math.max(blockedUntil, timestamp + delay * 1000);
        throw apiError(429, delay);
      }
      if ([400, 422].includes(response.status)) throw apiError(400);
      throw apiError(503);
    }

    const entry = cacheEntry(response.headers, body, now(), response.status === 304 ? previous : null);
    cache.delete(url);
    if (entry) {
      cache.set(url, entry);
      if (cache.size > 256) cache.delete(cache.keys().next().value);
    }
    return body;
  }

  return async function get(path, params = {}, { revalidate = false } = {}) {
    if (typeof path !== 'string' || (path !== '' && !/^(?:\/[A-Za-z0-9._~!$&'()*+,;=:@%-]+)+$/.test(path))) {
      throw apiError(400);
    }
    const target = new URL(base + path);
    if (target.pathname !== new URL(base).pathname + path) throw apiError(400);
    for (const [key, value] of Object.entries(params).sort(([a], [b]) => a.localeCompare(b))) {
      if (value !== undefined && value !== null) target.searchParams.set(key, value);
    }
    const url = target.href;
    const previous = cache.get(url);
    if (!revalidate && previous?.expires > now()) return previous.body;
    if (pending.has(url)) return pending.get(url);
    const current = request(url, path, previous).finally(() => pending.delete(url));
    pending.set(url, current);
    return current;
  };
}
