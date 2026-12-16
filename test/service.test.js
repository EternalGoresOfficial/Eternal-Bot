import test from 'node:test';
import assert from 'node:assert/strict';
import { createService } from '../src/service.js';

test('resolves exact names, keeps ambiguous candidates and distinguishes numeric names from IDs', async () => {
  const service = createService(async (path, params) => {
    assert.equal(path, '/players/search');
    return params.q === '21' ? [{ id: 7, username: '21' }] : [
      { id: 3, username: 'MintOwl' },
      { id: 5, username: 'Mint' },
    ];
  });
  assert.deepEqual(await service.resolve('player', '#21'), [{ id: 21, name: '#21' }]);
  assert.deepEqual(await service.resolve('clan', '#21'), [{ id: 21, name: '#21' }]);
  assert.deepEqual(await service.resolve('map', 21), [{ id: 21, name: '#21' }]);
  assert.deepEqual(await service.resolve('player', '21'), [{ id: 7, name: '21' }]);
  assert.deepEqual(await service.resolve('player', 'mint'), [{ id: 5, name: 'Mint' }]);
  assert.deepEqual(await service.resolve('player', 'min'), [
    { id: 3, name: 'MintOwl' }, { id: 5, name: 'Mint' },
  ]);
});

test('prefers the original case when the literal search returns case variants', async () => {
  const service = createService(async () => [
    { id: 1, username: 'mint' }, { id: 2, username: 'Mint' },
  ]);
  assert.deepEqual(await service.resolve('player', 'Mint'), [{ id: 2, name: 'Mint' }]);
});

test('suggests a typo with spaces using only the public prefix search', async () => {
  const requests = [];
  const service = createService(async (path, params) => {
    assert.equal(path, '/players/search');
    assert.equal(params.limit, 10);
    requests.push(params.q);
    return params.q === 'RoflikBe' ? [{ id: 8, username: 'RoflikBEST' }] : [];
  });
  assert.deepEqual(await service.resolve('player', 'Roflik Besed'), [
    { id: 8, name: 'RoflikBEST', suggested: true },
  ]);
  assert.deepEqual(requests, ['Roflik Besed', 'RoflikBe']);
});

test('ranks close transpositions and keeps alternatives from the fallback prefix', async () => {
  const requests = [];
  const service = createService(async (_path, { q }) => {
    requests.push(q);
    return q === 'Min' ? [
      { id: 2, username: 'MinFarAway' },
      { id: 1, username: 'MinOwl' },
      { id: 3, username: 'Minlolw' },
    ] : [];
  });
  assert.deepEqual(await service.resolve('player', 'MinxoLW'), [
    { id: 3, name: 'Minlolw', suggested: true },
    { id: 1, name: 'MinOwl', suggested: true },
  ]);
  assert.deepEqual(requests, ['MinxoLW', 'Minx', 'Min']);
});

test('does not auto-select a lone suggestion from a full prefix page', async () => {
  const service = createService(async (_path, { q }) => q === 'RoflikBe' ? [
    { id: 1, username: 'RoflikBEST' },
    ...Array.from({ length: 9 }, (_, i) => ({ id: i + 2, username: `RoflikBeOther${i}` })),
  ] : []);
  assert.deepEqual(await service.resolve('player', 'Roflik Besed'), []);
});

test('does not broaden numeric names, short names or a hidden result', async () => {
  const requests = [];
  const service = createService(async (_path, { q }) => {
    requests.push(q);
    if (q === 'Hidden') throw Object.assign(new Error(), { status: 404 });
    return [];
  });
  for (const name of ['87129', '81 29', 'MiT', 'Hidden']) {
    assert.deepEqual(await service.resolve('player', name), []);
  }
  assert.deepEqual(requests, ['87129', '81 29', 'MiT', 'Hidden']);
});

test('enriches the recent profile finish and avatars from public catalog and clan data', async () => {
  const responses = {
    '/players/11': { id: 11, clan: { id: 16 }, recent_activity: [{ map_id: 731 }, { map_id: 45 }] },
    '/maps/catalog': [{ id: 731, name: 'Example map' }],
    '/clans/16': { clan: { id: 16, avatar_url: '/clan.webp', owner_username: 'Owner', member_count: 1 } },
    '/clans/16/members': { items: [{ username: 'Owner', role: 'owner', avatar_url: '/owner.webp' }] },
  };
  const service = createService(async (path) => responses[path]);
  const profile = await service.load({ view: 'profile', id: 11 });
  assert.equal(profile.player.clan.avatar_url, '/clan.webp');
  assert.deepEqual(profile.player.recent_activity, [{ map_id: 731, name: 'Example map' }, { map_id: 45 }]);
  const clan = await service.load({ view: 'clan', id: 16 });
  assert.equal(clan.clan.owner_avatar_url, '/owner.webp');
});

test('paginates finishes using lookahead and joins the map catalog', async () => {
  const player = { id: 11, username: 'Example' };
  const map = { id: 731, name: 'Example map', difficulty: 'Easy', thumb_url: '/thumb.webp' };
  const service = createService(async (path, params) => {
    if (path === '/players/11') return player;
    if (path === '/maps/catalog') return [map];
    assert.equal(path, '/players/11/finishes');
    assert.deepEqual(params, { limit: 5, offset: 4 });
    return Array.from({ length: 5 }, (_, i) => ({ map_id: map.id, time_ms: i * 1000 }));
  });
  const model = await service.load({ view: 'finishes', id: 11, page: 2 });
  assert.equal(model.player, player);
  assert.equal(model.hasNext, true);
  assert.equal(model.items.length, 4);
  assert.deepEqual(model.items[0], {
    map_id: 731, name: map.name, difficulty: map.difficulty, thumb_url: map.thumb_url, time_ms: 0,
  });
});

test('filters server population, counts spectators and resolves a map background', async () => {
  const server = (location, map, active) => ({
    location,
    info: {
      name: 'Test server', map: { name: map }, max_players: 64,
      clients: [...Array.from({ length: active }, () => ({ is_player: true })), { is_player: false }],
    },
  });
  const service = createService(async (path) => path === '/servers' ? {
    servers: [
      null, {}, { info: {} }, { info: { map: { name: 'Aqua' } } }, { info: { clients: [] } },
      server('eu:de', 'Aqua', 2), server('eu:de', 'Deep Aqua', 3), server('eu:ru', 'Aqua', 6),
    ],
  } : [{ id: 4, name: 'Deep Aqua', thumb_url: '/map.webp' }]);
  const model = await service.load({ view: 'servers', region: 'eu:de', filter: 'aQUa', page: 8 });
  assert.equal(model.page, 1);
  assert.deepEqual(model.items.map((row) => row.map), ['Deep Aqua', 'Aqua']);
  assert.ok(model.items.every((row) => !('info' in row) && !('clients' in row)));
  assert.equal(model.online, 5);
  assert.equal(model.spectators, 2);
  assert.equal(model.total, 2);
  assert.equal(model.background, '/map.webp');
});

test('uses the selected score and preserves ranks and member count across rating modes', async () => {
  const responses = {
    '/maps/catalog': [],
    '/leaderboards/weekly': { items: [{ points: 400, weekly_points: 22, epoints: 7, rank: 2, maps_completed: 4 }] },
    '/leaderboards/epoints': { items: [{ points: 400, weekly_points: 22, epoints: 7, rank: 3 }] },
    '/clans/top': { items: [{ points: 400, weekly_points: 12, rank: 4, overall_rank: 10, members: 8, weekly_maps_completed: 2 }] },
  };
  const service = createService(async (path, params) => {
    if (path === '/clans/top') assert.equal(params.mode, 'weekly');
    return responses[path];
  });
  const weekly = (await service.load({ view: 'points', mode: 'weekly' })).items[0];
  assert.equal(weekly.points, 22);
  assert.equal(weekly.maps_completed, 4);
  const epoints = (await service.load({ view: 'points', mode: 'epoints' })).items[0];
  assert.equal(epoints.points, 7);
  const clan = (await service.load({ view: 'clans', mode: 'weekly' })).items[0];
  assert.deepEqual([clan.points, clan.rank, clan.overall_rank, clan.members], [12, 4, 10, 8]);
});

test('returns a map without a record when the ranking endpoint is unavailable', async () => {
  const map = { id: 731, name: 'Example map' };
  const service = createService(async (path) => {
    if (path === '/maps/catalog') return [map];
    throw Object.assign(new Error(), { status: 404 });
  });
  const model = await service.load({ view: 'map', id: 731 });
  assert.equal(model.map, map);
  assert.equal(model.record, null);
  await assert.rejects(service.load({ view: 'map', id: 732 }), { status: 404 });
});

test('retains finishes without map metadata but never returns finishes for a hidden profile', async () => {
  let hidden = false;
  const service = createService(async (path) => {
    if (path === '/players/11/finishes') return [{ map_id: 731, time_ms: 1000 }];
    if (!hidden && path === '/players/11') return { id: 11 };
    throw Object.assign(new Error(), { status: path === '/players/11' ? 404 : 503 });
  });
  const model = await service.load({ view: 'finishes', id: 11 });
  assert.equal(model.items[0].map_id, 731);
  assert.equal(model.items[0].name, undefined);
  hidden = true;
  await assert.rejects(service.load({ view: 'finishes', id: 11 }), { status: 404 });
});

test('reports an empty day and a missing explicit clan at load time', async () => {
  const service = createService(async (path) => {
    if (path === '/maps/daily') return { date: '2026-12-16', map: null };
    throw Object.assign(new Error(), { status: 404 });
  });
  await assert.rejects(service.load({ view: 'daily' }), { status: 404, message: 'Сегодня нет карты дня.' });
  await assert.rejects(service.load({ view: 'clan', id: 8 }), { status: 404 });
});
