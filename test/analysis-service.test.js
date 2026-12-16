import assert from 'node:assert/strict';
import test from 'node:test';
import { createService } from '../src/service.js';

test('player stats group and accumulate available gains in date order in one request', async () => {
  const service = createService(async path => {
    assert.equal(path, '/players/1');
    return {
      id: 1, points: 90,
      point_history: [
        { finished_at: '2026-04-04T20:01:00Z', points_gained: 4 },
        { finished_at: '2026-04-02T20:01:00Z', points_gained: 7 },
        { finished_at: '2026-04-04T14:01:00Z', points_gained: 2 },
        { finished_at: null, points_gained: 11 },
      ],
      best_teammates: [{ id: 3, username: 'Mint', count: 4 }],
    };
  });
  const result = await service.load({ view: 'stats', id: 1 });
  assert.deepEqual(result.history, [{ date: '2026-04-02', points: 7 }, { date: '2026-04-04', points: 13 }]);
  assert.equal(result.period, '2026-04-02 — 2026-04-04');
  assert.equal(result.delta, 13);
  assert.deepEqual(result.partners, [{ id: 3, username: 'Mint', finishes: 4 }]);
});

test('record pages use the mode and public participant IDs', async () => {
  const team = [{ id: 22, username: 'Two' }, { id: null, username: 'Hidden' }];
  const service = createService(async (path, params) => {
    if (path === '/maps/catalog') return [{ id: 8, name: 'Map' }];
    assert.equal(path, '/maps/8/top');
    assert.deepEqual(params, { mode: 'team', page: 2, page_size: 4, hide_banned: 1 });
    return { items: [
      { team, rank: 5, replay_path: '/replay/22/8/1000' },
      { team, rank: 6, replay_path: '//elsewhere.example/replay' },
    ], has_next: true };
  });
  const result = await service.load({ view: 'records', id: 8, mode: 'team', page: 2 });
  assert.equal(result.hasNext, true);
  assert.deepEqual(result.items[0].players, [{ id: 22, username: 'Two' }, { id: undefined, username: 'Hidden' }]);
  assert.equal(result.items[0].replay_path, '/replay/22/8/1000');
  assert.equal(result.items[1].replay_path, undefined);
});

test('clan history paginates at the API and clan activity uses the bounded snapshot', async () => {
  const date = '2026-04-04T20:01:00Z';
  const service = createService(async (path, params) => {
    if (path === '/clans/9') return { clan: { id: 9, name: 'Clan' } };
    if (path === '/clans/9/stats') return { points_gained_this_week: 32, points_gained_this_month: 100, top_members: [] };
    if (path === '/clans/9/history') {
      assert.deepEqual(params, { limit: 7, offset: 6 });
      return { items: Array.from({ length: 7 }, () => ({ username: 'Mint', event_type: 'joined', occurred_at: date })) };
    }
    assert.equal(path, '/clans/9/activity');
    assert.equal(params, undefined);
    return { items: Array.from({ length: 7 }, () => ({ username: 'Mint', map_id: 8, map_name: 'Map', finished_at: date })) };
  });
  const stats = await service.load({ view: 'clan-stats', id: 9 });
  assert.equal(stats.stats.points_gained_this_month, 100);
  const history = await service.load({ view: 'clan-history', id: 9, page: 2 });
  assert.equal(history.hasNext, true);
  assert.equal(history.items.length, 6);
  assert.equal(history.items[0].description, 'Вступление');
  assert.equal(history.items[0].date, date);
  const activity = await service.load({ view: 'clan-activity', id: 9, page: 5 });
  assert.equal(activity.page, 2);
  assert.equal(activity.items.length, 1);
  assert.equal(activity.items[0].mapId, 8);
});

test('home loads the public summary and optional player card and keeps data from working sources', async () => {
  const calls = [];
  const date = '2026-06-11';
  const map = { id: 8, name: 'Map' };
  const service = createService(async path => {
    calls.push(path);
    if (path === '/players/3/card') return { id: 3, weekly_points: 21 };
    if (path === '/home') return {
      map_of_day: { date, map }, new_maps: [map], news: [{ title: 'Update', published_at: date }],
      feed: [{ map, player: { id: 3, username: 'Mint' }, finished_at: date, points_gained: 7 }],
    };
    if (path === '/maps/popular') return [{ map_id: 8, players: 5 }];
    if (path === '/maps/catalog') return [map];
    throw new Error('Public servers unavailable');
  });
  const result = await service.load({ view: 'home', id: 3 });
  assert.equal(result.player.weekly_points, 21);
  assert.equal(result.daily.map, map);
  assert.deepEqual(result.latestMaps, [map]);
  assert.deepEqual(result.popularMaps, [{ ...map, players: 5 }]);
  assert.equal(result.news[0].date, date);
  assert.equal(result.activity[0].playerId, 3);
  assert.equal(result.activity[0].title, 'Mint · Map');
  assert.equal(result.online, undefined);
  assert.deepEqual(result.unavailable, ['servers']);
  assert.deepEqual(calls, ['/home', '/servers', '/maps/popular', '/players/3/card', '/maps/catalog']);
});
