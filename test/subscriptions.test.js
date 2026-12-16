import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { openSubscriptions } from '../src/subscriptions/index.js';

function fixture(t, options) {
  const directory = mkdtempSync(join(tmpdir(), 'eternal-subscriptions-'));
  const handles = [];
  t.after(async () => {
    await Promise.all(handles.map(handle => handle.close()));
    rmSync(directory, { recursive: true, force: true });
  });
  return () => {
    const handle = openSubscriptions({ ...options, directory });
    handles.push(handle);
    return handle;
  };
}

test('initializes each channel and topic without sending existing history', async (t) => {
  let requests = 0;
  let home = {
    map_of_day: { date: '2026-12-15', map: { id: 1, name: 'Old day' } },
    new_maps: [{ id: 1, name: 'Old release' }], news: [{ id: 7, title: 'Old article' }],
  };
  const sent = [];
  const open = fixture(t, {
    get: async (path) => { assert.equal(path, '/home'); requests++; return home; },
    send: async (delivery) => { sent.push(delivery); },
  });
  let subscriptions = open();
  await subscriptions.poll();
  assert.equal(requests, 0);
  for (const topic of ['daily', 'releases', 'news']) assert.equal(subscriptions.subscribe('10', '20', topic), true);
  assert.equal(subscriptions.subscribe('10', '20', 'daily'), false);
  assert.deepEqual(subscriptions.list('10'), ['daily', 'news', 'releases'].map(topic => ({ channelId: '20', topic })));
  assert.deepEqual(subscriptions.list('99'), []);
  await subscriptions.poll();
  assert.equal(requests, 1);
  assert.deepEqual(sent, []);
  await subscriptions.close();
  subscriptions = open();
  subscriptions.subscribe('10', '21', 'news');
  home = {
    map_of_day: { date: '2026-12-16', map: { id: 1, name: 'New day' } },
    new_maps: [{ id: 2, name: '@everyone <@123>' }, ...home.new_maps],
    news: [{ date: '2026-12-16', title: 'New article', url: '//wrong.example/article' }, ...home.news],
  };
  await subscriptions.poll();
  assert.equal(requests, 2);
  assert.deepEqual(sent.map(row => [row.channelId, row.topic]), [
    ['20', 'daily'], ['20', 'releases'], ['20', 'news'],
  ]);
  assert.match(sent[0].content, /New day/);
  assert.doesNotMatch(sent[1].content, /@everyone|<@123/);
  assert.match(sent[2].content, /New article/);
  assert.doesNotMatch(sent[2].content, /wrong\.example|Old article/);
  await subscriptions.poll();
  assert.equal(sent.length, 3);
});

test('waits for a valid finish baseline instead of requesting old history after an invalid first snapshot', async (t) => {
  let feed = [{ id: 'invalid' }, { id: 8 }];
  const requested = [];
  const open = fixture(t, {
    get: async (path, params) => {
      if (path === '/home') return { feed };
      requested.push(params.after_id);
      return [];
    },
    send: async () => { assert.fail('No historical finish may be sent.'); },
  });
  const subscriptions = open();
  subscriptions.subscribe('10', '20', 'finishes');
  await assert.rejects(subscriptions.poll(), AggregateError);
  assert.deepEqual(requested, []);
  feed = [{ id: 9 }, { id: 12 }];
  await subscriptions.poll();
  assert.deepEqual(requested, []);
  await subscriptions.poll();
  assert.deepEqual(requested, ['12']);
});

test('sorts and consumes more than one 50-event page with an exact 64-bit cursor and no duplicates', async (t) => {
  const baseline = 9_223_372_036_854_775_700n;
  const event = (id) => ({ id: String(id), map: { name: `Map ${id - baseline}` }, team: [{ username: 'Two' }, { username: 'One' }] });
  const requested = [];
  const sent = [];
  const open = fixture(t, {
    get: async (path, params) => {
      if (path === '/home') return { feed: [event(baseline), event(baseline - 1n)] };
      assert.equal(path, '/home/feed');
      requested.push(params.after_id);
      if (params.after_id === String(baseline)) {
        return Array.from({ length: 50 }, (_, i) => event(baseline + BigInt(50 - i)));
      }
      if (params.after_id === String(baseline + 50n)) return [
        event(baseline + 54n), event(baseline + 53n), event(baseline + 51n), event(baseline + 51n), event(baseline + 50n),
      ];
      return [];
    },
    send: async (delivery) => { sent.push(delivery); },
  });
  let subscriptions = open();
  subscriptions.subscribe('10', '20', 'finishes');
  await subscriptions.poll();
  assert.deepEqual(requested, []);
  assert.deepEqual(sent, []);
  await subscriptions.poll();
  assert.deepEqual(requested, [String(baseline), String(baseline + 50n)]);
  assert.equal(sent.length, 1);
  assert.match(sent[0].content, /Two \+ One.*Map 1.*\n.*Map 2/);
  assert.match(sent[0].content, /Ещё событий: 45/);
  assert.ok(sent[0].content.length < 2000);
  await subscriptions.close();
  subscriptions = open();
  await subscriptions.poll();
  assert.equal(requested.at(-1), String(baseline + 54n));
  assert.equal(sent.length, 1);
});

test('retries the same persisted delivery after restart and removes a permanently missing channel', async (t) => {
  let date = '2026-12-15';
  let sendError = new Error('Temporary');
  let fetchError = new Error('Site unavailable');
  const attempts = [];
  const open = fixture(t, {
    get: async () => {
      if (fetchError) throw fetchError;
      return { map_of_day: { date, map: { id: 1, name: 'Map' } }, news: [] };
    },
    send: async (delivery) => {
      attempts.push(delivery);
      if (sendError) throw sendError;
    },
  });
  let subscriptions = open();
  subscriptions.subscribe('10', '20', 'daily');
  subscriptions.subscribe('10', '20', 'news');
  await assert.rejects(subscriptions.poll(), AggregateError);
  fetchError = undefined;
  await subscriptions.poll();
  assert.deepEqual(attempts, []);
  date = '2026-12-16';
  await assert.rejects(subscriptions.poll(), AggregateError);
  assert.equal(attempts.length, 1);
  await subscriptions.close();
  subscriptions = open();
  sendError = undefined;
  fetchError = new Error('Site unavailable again');
  await assert.rejects(subscriptions.poll(), AggregateError);
  assert.deepEqual(attempts, [attempts[0], attempts[0]]);
  fetchError = undefined;
  date = '2026-12-17';
  sendError = Object.assign(new Error('Missing channel'), { permanent: true });
  await subscriptions.poll();
  assert.notEqual(attempts.at(-1).deliveryId, attempts[0].deliveryId);
  assert.deepEqual(subscriptions.list('10'), []);
});

test('joins overlapping polls, ignores subscriptions removed during a fetch and waits for active shutdown', async (t) => {
  let resolveHome;
  let sends = 0;
  const open = fixture(t, {
    get: () => new Promise(resolve => { resolveHome = resolve; }),
    send: async () => { sends++; },
  });
  const subscriptions = open();
  subscriptions.subscribe('10', '20', 'daily');
  const first = subscriptions.poll();
  assert.equal(subscriptions.poll(), first);
  resolveHome({ map_of_day: { date: '2026-12-15', map: { id: 1 } } });
  await first;
  const second = subscriptions.poll();
  assert.equal(subscriptions.unsubscribe('10', '20', 'daily'), true);
  subscriptions.subscribe('10', '20', 'daily');
  const close = subscriptions.close();
  resolveHome({ map_of_day: { date: '2026-12-16', map: { id: 2 } } });
  await Promise.all([second, close]);
  assert.equal(sends, 0);
});
