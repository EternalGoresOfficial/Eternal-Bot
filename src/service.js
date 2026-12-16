import { createHmac, randomBytes } from 'node:crypto';
import { apiError } from './api.js';
import { suggestPlayers } from './matching.js';

const fold = (text) => text.toLowerCase();
const validId = (id) => Number.isInteger(id) && id >= 1 && id <= 2_147_483_647;
const candidate = (kind, item) => ({ id: item.id, name: kind === 'player' ? item.username : item.name });
const getPage = (page, max) => Number.isInteger(page) ? Math.min(max, Math.max(1, page)) : 1;
const number = (value) => Number.isFinite(value) ? value : undefined;
const scoreKey = (mode) => ({ weekly: 'weekly_points', epoints: 'epoints' })[mode] ?? 'points';
const replayPath = path => typeof path === 'string' && /^\/(?!\/)[^\\\u0000-\u0020]+$/u.test(path) ? path : undefined;
const publicPlayer = player => ({
  id: validId(player.id) ? player.id : undefined,
  username: player.username,
});

function playerStats(player) {
  const dailyGains = new Map();
  for (const { finished_at, points_gained } of player.point_history ?? []) {
    if (typeof finished_at !== 'string' || !/^\d{4}-\d{2}-\d{2}T/.test(finished_at) || !Number.isFinite(points_gained)) continue;
    const date = finished_at.slice(0, 10);
    dailyGains.set(date, (dailyGains.get(date) ?? 0) + points_gained);
  }
  let total = 0;
  const history = [...dailyGains.keys()].sort().map(date => {
    total += dailyGains.get(date);
    return { date, points: total };
  });
  const period = history.length > 1 ? `${history[0].date} — ${history.at(-1).date}` : history[0]?.date;
  const partners = (player.best_teammates ?? []).map(item => ({ ...publicPlayer(item), finishes: item.count }));
  return { player, history, period, delta: history.length ? total : undefined, partners };
}

function finishEvent(row) {
  const players = (row.team ?? (row.player ? [row.player] : [])).map(publicPlayer);
  const username = row.username ?? (players.map(player => player.username).filter(Boolean).join(', ') || 'Игрок');
  const mapId = row.map?.id ?? row.map_id;
  return {
    title: `${username} · ${row.map?.name ?? row.map_name ?? 'Карта'}`,
    description: row.map?.difficulty ?? row.difficulty,
    date: row.finished_at,
    mapId,
    playerId: row.player?.id ?? row.player_id,
    players,
    time_ms: row.time_ms,
    points: row.points_gained ?? row.points,
    replay_path: replayPath(row.replay_path),
  };
}

function mapResult(data, playerId, mode) {
  const items = data?.items ?? [];
  const row = data?.me ?? items.find((item) => (item.player_id ?? item.id) === playerId ||
    (mode === 'team' && item.team?.some((member) => member.id === playerId)));
  if (!row) return { status: data ? 'none' : 'unknown' };
  const timeMs = number(row.time_ms);
  const leader = items[0];
  const leaderTimeMs = leader?.rank === 1 ? number(leader.time_ms) : undefined;
  return {
    status: 'found', rank: number(row.rank), timeMs, leaderTimeMs,
    deltaMs: timeMs >= leaderTimeMs ? timeMs - leaderTimeMs : undefined,
    replayPath: replayPath(row.replay_path),
    strictSolo: typeof row.strict_solo === 'boolean' ? row.strict_solo : undefined,
    username: mode === 'solo' ? row.username : row.team?.find((member) => member.id === playerId)?.username,
  };
}

function choose(kind, items, query) {
  const key = fold(query);
  const exact = items.filter((item) =>
    fold(kind === 'player' ? item.username : item.name) === key ||
    (kind === 'clan' && fold(item.tag) === key));
  return (exact.length ? exact : items).slice(0, 10).map((item) => candidate(kind, item));
}

export function createService(get) {
  const catalog = () => get('/maps/catalog');
  const player = (id) => get(`/players/${id}`);
  const clan = async (id) => (await get(`/clans/${id}`)).clan;
  const serverKey = randomBytes(32);

  function serverRow(server) {
    const info = server?.info;
    if (typeof info?.map?.name !== 'string' || !Array.isArray(info.clients)) return undefined;
    const identity = Array.isArray(server.addresses) && server.addresses.length
      ? [...server.addresses].sort() : [server.location, info.name];
    return {
      serverId: createHmac('sha256', serverKey).update(JSON.stringify(identity)).digest('base64url').slice(0, 20),
      name: info.name, location: server.location, map: info.map.name,
      max_players: info.max_players,
      online: info.clients.filter((client) => client?.is_player === true).length,
      spectators: info.clients.filter((client) => client?.is_player === false).length,
    };
  }

  function playerCard(id) {
    if (!validId(id)) throw apiError(400);
    return get(`/players/${id}/card`);
  }

  async function playerClanId(id) {
    const card = await playerCard(id);
    return validId(card.clan?.id) ? card.clan.id : undefined;
  }

  async function personal(state, playerId) {
    if (!validId(playerId)) throw apiError(400);
    const { view, id } = state;
    if (view === 'points') {
      const mode = ['points', 'epoints', 'weekly'].includes(state.mode) ? state.mode : 'points';
      const data = await get(`/leaderboards/${mode}`, { player_id: playerId, page: 1, page_size: 1, hide_banned: 1 });
      const row = data.me ?? data.items?.find((item) => (item.player_id ?? item.id) === playerId);
      return {
        view, mode, status: row ? 'found' : 'none',
        rank: number(row?.rank), points: number(row?.[scoreKey(mode)]),
        mapsCompleted: number(row?.maps_completed), username: row?.username,
      };
    }

    if (view === 'map' || view === 'daily') {
      const mapId = view === 'daily' ? state.mapId : id;
      if (!validId(mapId)) throw apiError(400);
      const results = await Promise.allSettled(['solo', 'team'].map((mode) =>
        get(`/maps/${mapId}/top`, { mode, page: 1, page_size: 1, hide_banned: 1, player_id: playerId })));
      const [solo, team] = results;
      if (solo.status === 'rejected' && team.status === 'rejected') throw solo.reason;
      const soloResult = mapResult(solo.value, playerId, 'solo');
      const teamResult = mapResult(team.value, playerId, 'team');
      return { view, mapId, solo: soloResult, team: teamResult, username: soloResult.username ?? teamResult.username };
    }

    if (!['clan', 'members', 'clans'].includes(view) || (view !== 'clans' && !validId(id))) throw apiError(400);
    const card = await playerCard(playerId);
    const username = card.username;
    const clanId = card.clan?.id;
    if (!validId(clanId)) {
      return { view, username, isMember: card.clan === null ? false : undefined };
    }
    if (view !== 'clans' && id !== clanId) return { view, username, isMember: false };

    const size = 25;
    const [clanResult, memberResult] = await Promise.allSettled([
      clan(clanId),
      get(`/clans/${clanId}/members`, { sort: 'points', limit: size, offset: 0 }),
    ]);
    if (clanResult.status === 'rejected' && memberResult.status === 'rejected') throw clanResult.reason;
    const details = clanResult.value ?? card.clan;
    const mode = view === 'clans' && state.mode === 'weekly' ? 'weekly' : 'total';
    const rows = memberResult.value?.items ?? [];
    const memberIndex = rows.findIndex((item) => (item.player_id ?? item.id) === playerId);
    const member = rows[memberIndex];
    const memberPoints = number(member?.points);
    const noTies = memberPoints !== undefined &&
      rows.slice(0, memberIndex).every((item) => item.points > memberPoints) &&
      (memberIndex + 1 < rows.length ? rows[memberIndex + 1]?.points < memberPoints : rows.length < size);
    return {
      view, username, isMember: true,
      clan: {
        id: clanId, name: details.name, tag: details.tag, mode,
        rank: number(mode === 'weekly' ? details.weekly_rank : details.rank),
        points: number(mode === 'weekly' ? details.weekly_points : details.total_points),
      },
      member: member && {
        rank: number(member.rank) ?? (noTies ? memberIndex + 1 : undefined),
        points: memberPoints, mapsCompleted: number(member.maps_completed), finishes: number(member.total_finishes),
      },
    };
  }

  async function resolve(kind, query) {
    if (!['player', 'clan', 'map'].includes(kind)) throw apiError(400);
    const text = String(query ?? '').trim();
    if (!text) return [];
    try {
      if (typeof query === 'number' || /^#\d+$/.test(text)) {
        const id = Number(text.replace(/^#/, ''));
        if (!validId(id)) throw apiError(400);
        return [{ id, name: `#${id}` }];
      }

      if (kind === 'player') {
        if (Array.from(text).length > 32) throw apiError(400);
        const limit = 10;
        const search = (q) => get('/players/search', { q, limit });
        const items = await search(text);
        const exact = items.filter((item) => item.username === text);
        if (exact.length) return exact.slice(0, limit).map((item) => candidate(kind, item));
        return items.length ? choose(kind, items, text) : await suggestPlayers(text, search, limit);
      }
      if (kind === 'clan') {
        if (Array.from(text).length > 64) throw apiError(400);
        const { items } = await get('/clans', { q: text, limit: 25 });
        return choose(kind, items, text);
      }
      return choose(kind, (await catalog()).filter((map) => fold(map.name).includes(fold(text))), text);
    } catch (error) {
      if (error.status === 404) return [];
      throw error;
    }
  }

  async function autocomplete(kind, query) {
    if (kind !== 'map') return [];
    const key = fold(String(query ?? '').trim());
    const byId = /^#\d*$/.test(key);
    const items = (await catalog()).filter((map) =>
      byId ? String(map.id).startsWith(key.slice(1)) : fold(map.name).includes(key));
    if (!byId && key) items.sort((a, b) =>
      Number(fold(b.name).startsWith(key)) - Number(fold(a.name).startsWith(key)));
    return items.slice(0, 25).map((map) => ({ name: Array.from(map.name).slice(0, 100).join(''), value: `#${map.id}` }));
  }

  async function backdrop(preferredName) {
    try {
      const maps = await catalog();
      const preferred = preferredName && maps.find((map) => fold(map.name) === fold(preferredName));
      return (preferredName ? preferred : maps.find((map) => map.thumb_url))?.thumb_url;
    } catch {
      return undefined;
    }
  }

  async function profile(id) {
    const data = await player(id);
    const latest = data.recent_activity?.[0];
    const [map, details] = await Promise.all([
      latest?.map_id ? catalog().then((maps) => maps.find((entry) => entry.id === latest.map_id)).catch(() => undefined) : undefined,
      validId(data.clan?.id) ? clan(data.clan.id).catch(() => undefined) : undefined,
    ]);
    return {
      ...data,
      ...(map && { recent_activity: [{ ...latest, name: map.name }, ...data.recent_activity.slice(1)] }),
        ...(details && { clan: {
          ...data.clan,
          ...(details.name && { name: details.name }),
          ...(details.avatar_url && { avatar_url: details.avatar_url }),
          ...(details.logo_url && { logo_url: details.logo_url }),
        } }),
    };
  }

  async function home(model) {
    const unavailable = [];
    const read = async (section, request) => {
      try {
        return await request();
      } catch {
        unavailable.push(section);
        return undefined;
      }
    };
    const [main, serverList, popular, player] = await Promise.all([
      read('home', () => get('/home')),
      read('servers', () => get('/servers')),
      read('popularMaps', () => get('/maps/popular')),
      validId(model.id) ? read('player', () => playerCard(model.id)) : undefined,
    ]);
    const maps = popular?.length ? await read('catalog', catalog) : undefined;
    const mapsById = new Map((maps ?? []).map(item => [item.id, item]));
    const popularMaps = (popular ?? []).map(({ map_id, players }) => ({
      ...(mapsById.get(map_id) ?? { id: map_id, name: `Карта #${map_id}` }), players,
    }));
    const serverRows = serverList?.servers.map(serverRow).filter(Boolean);
    return {
      ...model, player, popularMaps, unavailable, daily: main?.map_of_day,
      latestMaps: main?.new_maps ?? [],
      news: (main?.news ?? []).map(entry => ({ ...entry, date: entry.date ?? entry.published_at })),
      activity: (main?.feed ?? []).map(finishEvent),
      total: serverRows?.length,
      online: serverRows?.reduce((total, row) => total + row.online, 0),
      spectators: serverRows?.reduce((total, row) => total + row.spectators, 0),
    };
  }

  async function load(state) {
    const { view, id, otherId } = state;
    if (['profile', 'progress', 'compare', 'finishes', 'map', 'clan', 'members', 'stats', 'records',
      'clan-stats', 'clan-history', 'clan-activity'].includes(view) && !validId(id)) {
      throw apiError(400);
    }
    const maxPage = {
      points: 200, clans: 200, finishes: 2501, clan: 1429, members: 1429, records: 200, 'clan-history': 1667,
    }[view] ?? Number.MAX_SAFE_INTEGER;
    const page = getPage(state.page, maxPage);
    const model = { ...state, page, hasNext: false };
    switch (view) {
      case 'home':
        return home(model);
      case 'stats':
        return { ...model, ...playerStats(await player(id)) };
      case 'records': {
        const mode = state.mode === 'team' ? 'team' : 'solo';
        const [maps, result] = await Promise.all([
          catalog(), get(`/maps/${id}/top`, { mode, page, page_size: 4, hide_banned: 1 }),
        ]);
        const map = maps.find(item => item.id === id);
        if (!map) throw apiError(404);
        const items = result.items.map(row => ({
          ...row,
          players: (mode === 'team' ? row.team ?? [] : [row]).map(publicPlayer),
          replay_path: replayPath(row.replay_path),
        }));
        return { ...model, map, mode, items, hasNext: page < maxPage && Boolean(result.has_next) };
      }
      case 'clan-stats': {
        const [details, stats] = await Promise.all([clan(id), get(`/clans/${id}/stats`)]);
        return { ...model, clan: details, stats };
      }
      case 'clan-history': {
        const size = 6;
        const [details, history] = await Promise.all([
          clan(id), get(`/clans/${id}/history`, { limit: size + 1, offset: (page - 1) * size }),
        ]);
        const items = history.items.slice(0, size).map(row => ({
          title: row.username ?? 'Игрок',
          description: ({ joined: 'Вступление', left: 'Выход' })[row.event_type] ?? 'Изменение состава',
          date: row.occurred_at,
          playerId: row.player_id,
        }));
        return { ...model, clan: details, items, hasNext: page < maxPage && history.items.length > size };
      }
      case 'clan-activity': {
        const size = 6;
        const [details, activity] = await Promise.all([clan(id), get(`/clans/${id}/activity`)]);
        const currentPage = getPage(page, Math.ceil(activity.items.length / size) || 1);
        const offset = (currentPage - 1) * size;
        const items = activity.items.slice(offset, offset + size).map(finishEvent);
        return { ...model, clan: details, page: currentPage, items, hasNext: offset + size < activity.items.length };
      }
      case 'profile':
        return { ...model, player: await profile(id) };
      case 'progress':
        return { ...model, player: await player(id) };
      case 'compare': {
        if (!validId(otherId)) throw apiError(400);
        const [one, other] = await Promise.all([player(id), player(otherId)]);
        return { ...model, player: one, other };
      }
      case 'finishes': {
        const size = 4;
        const [profile, finishes, maps] = await Promise.all([
          player(id),
          get(`/players/${id}/finishes`, { limit: size + 1, offset: (page - 1) * size }),
          catalog().catch(() => []),
        ]);
        const indexedMaps = new Map(maps.map((map) => [map.id, map]));
        const items = finishes.slice(0, size).map((finish) => {
          const map = indexedMaps.get(finish.map_id);
          return { ...finish, name: map?.name, difficulty: map?.difficulty, thumb_url: map?.thumb_url };
        });
        return { ...model, player: profile, items, hasNext: page < maxPage && finishes.length > size };
      }
      case 'points':
      case 'clans': {
        const isClan = view === 'clans';
        const modes = isClan ? ['total', 'weekly'] : ['points', 'epoints', 'weekly'];
        const mode = modes.includes(state.mode) ? state.mode : modes[0];
        const ranking = isClan
          ? get('/clans/top', { mode, page, page_size: 6 })
          : get(`/leaderboards/${mode}`, { page, page_size: 6, hide_banned: 1 });
        const [results, background] = await Promise.all([ranking, backdrop()]);
        const items = results.items.map((row) => ({ ...row, points: row[scoreKey(mode)] }));
        return { ...model, mode, items, background, hasNext: page < maxPage && Boolean(results.has_next) };
      }
      case 'map': {
        const map = (await catalog()).find((item) => item.id === id);
        if (!map) throw apiError(404);
        const results = await get(`/maps/${id}/top`, { mode: 'solo', page_size: 1, hide_banned: 1 }).catch(() => null);
        return { ...model, map, record: results?.items?.[0] ?? null };
      }
      case 'daily': {
        const { map, date, reason } = await get('/maps/daily');
        if (!map) {
          const error = apiError(404);
          error.message = 'Сегодня нет карты дня.';
          throw error;
        }
        return { ...model, map, date, reason };
      }
      case 'clan':
      case 'members': {
        const size = 7;
        const offset = (page - 1) * size;
        const sort = ['points', 'joined', 'name'].includes(state.sort) ? state.sort : 'points';
        const [details, { items }] = await Promise.all([
          clan(id), get(`/clans/${id}/members`, { sort, limit: size, offset }),
        ]);
        const owner = items.find((item) => item.role === 'owner' || item.username === details.owner_username);
        return {
          ...model, sort, clan: { ...details, owner_avatar_url: owner?.avatar_url }, items, total: details.member_count,
          hasNext: page < maxPage && offset + items.length < details.member_count && items.length === size,
        };
      }
      case 'servers': {
        const { servers } = await get('/servers');
        const filter = fold(String(state.filter ?? '').trim());
        const rows = [];
        for (const server of servers) {
          const row = serverRow(server);
          if (!row) continue;
          if (state.region && state.region !== 'all' && row.location !== state.region) continue;
          if (fold(row.map).includes(filter)) rows.push(row);
        }
        rows.sort((a, b) => b.online - a.online);
        const size = 5;
        const currentPage = Math.min(page, Math.ceil(rows.length / size) || 1);
        const offset = (currentPage - 1) * size;
        const items = rows.slice(offset, offset + size);
        return {
          ...model, page: currentPage, items, total: rows.length, hasNext: offset + size < rows.length,
          online: rows.reduce((total, row) => total + row.online, 0),
          spectators: rows.reduce((total, row) => total + row.spectators, 0),
          background: rows[0] ? await backdrop(rows[0].map) : undefined,
        };
      }
      case 'server': {
        if (typeof state.serverId !== 'string' || !/^[\w-]{20}$/.test(state.serverId)) throw apiError(400);
        const { servers } = await get('/servers');
        const matches = servers.map((entry) => ({ entry, row: serverRow(entry) }))
          .filter(({ row }) => row?.serverId === state.serverId);
        if (matches.length !== 1) throw apiError(404);
        const { entry, row } = matches[0];
        const items = entry.info.clients.filter((client) => client?.is_player === true && typeof client.name === 'string')
          .map(({ name }) => ({ name }));
        const maps = (await catalog().catch(() => []))
          .filter((map) => fold(map.name) === fold(row.map));
        const map = maps.find((entry) => entry.name === row.map) ?? (maps.length === 1 ? maps[0] : undefined);
        return { ...model, server: row, items, mapId: map?.id, background: map?.thumb_url };
      }
      default:
        throw apiError(400);
    }
  }

  return { resolve, autocomplete, load, getPlayer: player, personal, playerClanId };
}
