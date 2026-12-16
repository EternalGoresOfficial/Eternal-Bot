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
    '/players/11': { id: 11, clan: { id: 16, tag: 'ABC' }, recent_activity: [{ map_id: 731 }, { map_id: 45 }] },
    '/maps/catalog': [{ id: 731, name: 'Example map' }],
    '/clans/16': { clan: { id: 16, name: 'Example clan', avatar_url: '/clan.webp', owner_username: 'Owner', member_count: 1 } },
    '/clans/16/members': { items: [{ username: 'Owner', role: 'owner', avatar_url: '/owner.webp' }] },
  };
  const service = createService(async (path) => responses[path]);
  const profile = await service.load({ view: 'profile', id: 11 });
  assert.deepEqual(profile.player.clan, { id: 16, tag: 'ABC', name: 'Example clan', avatar_url: '/clan.webp' });
  assert.deepEqual(profile.player.recent_activity, [{ map_id: 731, name: 'Example map' }, { map_id: 45 }]);
  const clan = await service.load({ view: 'clan', id: 16 });
  assert.equal(clan.clan.owner_avatar_url, '/owner.webp');
});

test('profile keeps the clan tag when the clan endpoint is unavailable and can load a name without an avatar', async () => {
  const service = createService(async path => {
    if (path === '/players/1') return { id: 1, clan: { id: 16, tag: 'EG' } };
    if (path === '/players/2') return { id: 2, clan: { id: 17, tag: 'GO' } };
    if (path === '/clans/17') return { clan: { id: 17, name: 'Gores' } };
    throw new Error('Unavailable');
  });
  assert.deepEqual((await service.load({ view: 'profile', id: 1 })).player.clan, { id: 16, tag: 'EG' });
  assert.deepEqual((await service.load({ view: 'profile', id: 2 })).player.clan, { id: 17, tag: 'GO', name: 'Gores' });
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

test('loads the selected player’s weekly result from outside the leaderboard page', async () => {
  const service = createService(async (path, params) => {
    assert.equal(path, '/leaderboards/weekly');
    assert.deepEqual(params, { player_id: 11, page: 1, page_size: 1, hide_banned: 1 });
    return {
      items: [{ id: 1, rank: 1 }], me: {
        id: 11, username: 'Player', rank: 234, weekly_points: 0, points: 400, maps_completed: 2,
      },
    };
  });
  assert.deepEqual(await service.personal({ view: 'points', mode: 'weekly' }, 11), {
    view: 'points', mode: 'weekly', status: 'found', rank: 234, username: 'Player', points: 0, mapsCompleted: 2,
  });
});

test('normalizes map results against the matching mode’s leader and keeps partial errors distinct', async () => {
  let teamAvailable = true;
  const service = createService(async (path, { mode, player_id: playerId, page_size: pageSize }) => {
    assert.equal(path, '/maps/13/top');
    assert.equal(playerId, 17);
    assert.equal(pageSize, 1);
    if (mode === 'team') {
      if (!teamAvailable) throw Object.assign(new Error(), { status: 503 });
      return { items: [{ rank: 1, id: null, time_ms: 100, team: [{ id: 5 }] }] };
    }
    return {
      items: [{ id: 3, rank: 1, time_ms: 113 }],
      me: { id: 17, rank: 9, time_ms: 120, strict_solo: false, replay_path: '/replay/example', username: 'Player' },
    };
  });
  const state = { view: 'daily', mapId: 13 };
  const full = await service.personal(state, 17);
  assert.deepEqual(full.solo, {
    status: 'found', rank: 9, timeMs: 120, leaderTimeMs: 113, deltaMs: 7,
    strictSolo: false, replayPath: '/replay/example', username: 'Player',
  });
  assert.equal(full.team.status, 'none');
  teamAvailable = false;
  assert.equal((await service.personal(state, 17)).team.status, 'unknown');
});

test('identifies clan membership and uses only one bounded roster page for rank', async () => {
  let tied = false;
  const service = createService(async (path, params) => {
    if (path === '/players/11/card') return { username: 'Player', clan: { id: 16, tag: 'Clan' } };
    if (path === '/clans/16') return { clan: { name: 'Clan', tag: 'Clan', weekly_rank: 34, weekly_points: 14 } };
    assert.equal(path, '/clans/16/members');
    assert.deepEqual(params, { sort: 'points', limit: 25, offset: 0 });
    return { items: [{ id: 1, points: 200 }, { id: 11, points: 150, total_finishes: 12 }, { points: tied ? 150 : 20 }] };
  });
  assert.equal(await service.playerClanId(11), 16);
  assert.deepEqual(await service.personal({ view: 'clan', id: 12 }, 11), {
    view: 'clan', username: 'Player', isMember: false,
  });
  const state = { view: 'clans', mode: 'weekly' };
  const result = await service.personal(state, 11);
  assert.equal(result.isMember, true);
  assert.deepEqual(result.clan, { id: 16, name: 'Clan', tag: 'Clan', mode: 'weekly', rank: 34, points: 14 });
  assert.deepEqual(result.member, { rank: 2, points: 150, finishes: 12, mapsCompleted: undefined });
  tied = true;
  assert.equal((await service.personal(state, 11)).member.rank, undefined);
});

test('selects a game server by an opaque ID and reads the latest public client snapshot', async () => {
  const address = 'tw-0.7+udp://192.0.2.3:8303';
  const info = {
    name: 'Test server', map: { name: 'Example' }, max_players: 64,
    clients: [{ name: 'Old name', is_player: true }, { name: 'Spectator', is_player: false }],
  };
  let servers = [{ addresses: [address], location: 'eu:de', info }];
  const service = createService(async (path) => path === '/servers' ? { servers } : [
    { id: 8, name: 'Example', thumb_url: '/example.webp' },
  ]);
  const list = await service.load({ view: 'servers' });
  const { serverId } = list.items[0];
  assert.match(serverId, /^[\w-]{20}$/);
  info.clients[0].name = 'New name';
  const state = { view: 'server', serverId };
  const result = await service.load(state);
  assert.deepEqual(result.items, [{ name: 'New name' }]);
  assert.equal(result.server.spectators, 1);
  assert.equal(result.server.online, 1);
  assert.equal(result.mapId, 8);
  assert.doesNotMatch(JSON.stringify({ list, result }), /192\.0\.2\.3/);
  servers = [];
  await assert.rejects(service.load(state), { status: 404 });
});

test('reports an empty day and a missing explicit clan at load time', async () => {
  const service = createService(async (path) => {
    if (path === '/maps/daily') return { date: '2026-12-16', map: null };
    throw Object.assign(new Error(), { status: 404 });
  });
  await assert.rejects(service.load({ view: 'daily' }), { status: 404, message: 'Сегодня нет карты дня.' });
  await assert.rejects(service.load({ view: 'clan', id: 8 }), { status: 404 });
});
