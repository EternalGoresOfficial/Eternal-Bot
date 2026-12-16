import test from 'node:test';
import assert from 'node:assert/strict';
import { createImageLoader } from '../src/images.js';
import { createRenderer } from '../src/render.js';

const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jXxUAAAAASUVORK5CYII=', 'base64');
const avatar = '/static/avatars/sample.png';

test('image loader only fetches permitted URLs and deduplicates equal images', async () => {
  const calls = [];
  const image = createImageLoader({
    fetchImpl: async (url, options) => {
      calls.push(url);
      assert.equal(options.redirect, 'error');
      return new Response(png, { headers: { 'content-type': 'image/png' } });
    },
  });
  const url = `https://eternal-gores.com${avatar}`;
  const results = await Promise.all([image(avatar), image(url)]);
  assert.deepEqual(results, Array(2).fill(`data:image/png;base64,${png.toString('base64')}`));
  assert.equal(await image(url), results[0]);
  for (const invalid of ['https://elsewhere.test' + avatar, '/static/other/sample.png',
    'https://user@eternal-gores.com' + avatar, '/api/maps/1/thumb?v=aaa&evil=1', '/static/avatars/sample.svg']) {
    assert.equal(await image(invalid), '');
  }
  assert.deepEqual(calls, [url]);
});

test('image loader rejects oversized streams, type mismatches and redirects', async () => {
  const cases = [
    () => new Response(png, { headers: { 'content-type': 'image/png', 'content-length': '99' } }),
    () => new Response(png, { headers: { 'content-type': 'image/png' } }),
    () => new Response('pretend image', { headers: { 'content-type': 'image/png' } }),
    () => new Response(null, { status: 301, headers: { location: 'https://elsewhere.test' } }),
  ];
  const image = createImageLoader({ maxBytes: 16, fetchImpl: async () => cases.shift()() });
  for (let attempt = 0; attempt < 4; attempt++) assert.equal(await image(avatar), '');
});

function mockBrowser(capture) {
  let connected = true;
  return {
    isConnected: () => connected,
    close: async () => { connected = false; },
    newContext: async (options) => {
      assert.deepEqual(options, {
        viewport: { width: 980, height: 600 }, deviceScaleFactor: 2, offline: true, serviceWorkers: 'block',
      });
      return {
        close: async () => {},
        route: async (pattern, handler) => {
          assert.equal(pattern, '**/*');
          await handler({ abort: async () => {} });
        },
        routeWebSocket: async (pattern, handler) => {
          assert.equal(pattern, '**/*');
          await handler({ close: async () => {} });
        },
        newPage: async () => ({
          setContent: async () => {},
          waitForFunction: async () => {},
          locator: (selector) => {
            assert.equal(selector, '#card');
            return { screenshot: () => capture(() => { connected = false; }) };
          },
        }),
      };
    },
  };
}

test('renderer limits the waiting queue and expires jobs before starting them', async (t) => {
  const captured = Promise.withResolvers();
  const started = [];
  const renderer = createRenderer({
    launch: async () => mockBrowser(() => captured.promise),
    html: async (model) => { started.push(model); return '<div id="card"></div>'; },
    maxQueued: 1,
    waitMs: 20,
  });
  t.after(() => {
    captured.resolve(png);
    return renderer.close();
  });
  const first = renderer.render(1);
  const second = renderer.render(2);
  await assert.rejects(renderer.render(3), /Очередь карточек заполнена/);
  await assert.rejects(second, /Время ожидания карточки истекло/);
  captured.resolve(png);
  assert.equal(await first, png);
  assert.deepEqual(started, [1]);
});

test('renderer restarts disconnected Chromium and isolates its environment', async (t) => {
  let launches = 0;
  const renderer = createRenderer({
    html: async () => '<div id="card"></div>',
    launch: async (options) => {
      assert.deepEqual(options.args, ['--disable-dev-shm-usage', '--disable-lcd-text']);
      assert.equal(Object.hasOwn(options.env, 'DISCORD_TOKEN'), false);
      launches++;
      return mockBrowser((disconnect) => {
        if (launches === 1) {
          disconnect();
          throw new Error('Browser disconnected');
        }
        return png;
      });
    },
  });
  t.after(() => renderer.close());
  assert.equal(await renderer.render({}), png);
  assert.equal(await renderer.render({}), png);
  assert.equal(launches, 2);
  await renderer.close();
  await assert.rejects(renderer.render({}), /Создание карточек остановлено/);
});
