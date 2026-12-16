import test from 'node:test';
import assert from 'node:assert/strict';
import { createApi } from '../src/api.js';

test('deduplicates equivalent requests and expires cached responses by age', async () => {
  let time = 0;
  let calls = 0;
  const get = createApi({
    now: () => time,
    fetchImpl: async (url) => {
      calls++;
      assert.equal(url, 'https://eternal-gores.com/api/public/v1/players/search?limit=1&q=mint');
      return Response.json([], { headers: { 'cache-control': 'public, max-age=30', age: '5' } });
    },
  });
  await Promise.all([get('/players/search', { q: 'mint', limit: 1 }), get('/players/search', { limit: 1, q: 'mint' })]);
  time = 24_999;
  await get('/players/search', { limit: 1, q: 'mint' });
  assert.equal(calls, 1);
  time++;
  await get('/players/search', { limit: 1, q: 'mint' });
  assert.equal(calls, 2);
});

test('revalidates private profiles on every call and drops a profile after a 404', async () => {
  let calls = 0;
  const get = createApi({
    fetchImpl: async (_url, { headers }) => {
      calls++;
      if (calls === 1) {
        return Response.json({ id: 11 }, { headers: { 'cache-control': 'private, no-cache, max-age=30', etag: '"a"' } });
      }
      if (calls < 5) assert.equal(headers['if-none-match'], '"a"');
      else assert.equal(headers['if-none-match'], undefined);
      if (calls === 2) return new Response(null, { status: 304 });
      if (calls === 4) return new Response(null, { status: 404 });
      return new Response('private external error message', { status: 503 });
    },
  });
  const path = '/players/11';
  assert.deepEqual(await get(path), { id: 11 });
  assert.deepEqual(await get(path), { id: 11 });
  await assert.rejects(get(path), { status: 503, message: 'Eternal Gores временно недоступен.' });
  await assert.rejects(get(path), { status: 404 });
  await assert.rejects(get(path), { status: 503 });
});

test('enforces both local quotas and respects the upstream Retry-After', async () => {
  let time = 0;
  let status = 200;
  const get = createApi({
    now: () => time,
    fetchImpl: async () => Response.json({}, { status, headers: { 'retry-after': '12' } }),
  });
  for (let i = 0; i < 24; i++) await get(`/players/${i + 1}`);
  await assert.rejects(get('/players/25'), { status: 429, retryAfter: 60 });
  for (let i = 0; i < 96; i++) await get('/servers');
  await assert.rejects(get('/servers'), { status: 429, retryAfter: 60 });
  time = 60_000;
  status = 429;
  await assert.rejects(get('/servers'), { status: 429, retryAfter: 12 });
  status = 200;
  time += 11_000;
  await assert.rejects(get('/maps/daily'), { status: 429, retryAfter: 1 });
  time += 1000;
  assert.deepEqual(await get('/maps/daily'), {});
});

test('cancels a timed-out request and keeps internal errors out of the public response', async (t) => {
  const timer = new AbortController();
  t.mock.method(AbortSignal, 'timeout', (duration) => {
    assert.equal(duration, 6000);
    return timer.signal;
  });
  let first = true;
  const get = createApi({
    fetchImpl: async (_url, { signal }) => {
      if (!first) return Response.json({ id: 11 });
      first = false;
      return new Promise((_resolve, reject) => {
        signal.addEventListener('abort', () => reject(signal.reason), { once: true });
      });
    },
  });
  const request = get('/players/11');
  timer.abort(new DOMException('Internal URL or diagnostics', 'TimeoutError'));
  await assert.rejects(request, { status: 503, message: 'Eternal Gores временно недоступен.' });
  assert.deepEqual(await get('/players/11'), { id: 11 });
});
