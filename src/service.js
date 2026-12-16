import { apiError } from './api.js';
import { suggestPlayers } from './matching.js';

const fold = (text) => text.toLowerCase();
const validId = (id) => Number.isInteger(id) && id >= 1 && id <= 2_147_483_647;
const candidate = (kind, item) => ({ id: item.id, name: kind === 'player' ? item.username : item.name });
const getPage = (page, max) => Number.isInteger(page) ? Math.min(max, Math.max(1, page)) : 1;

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
      ...(details?.avatar_url && { clan: { ...data.clan, avatar_url: details.avatar_url } }),
    };
  }

  async function load(state) {
    const { view, id, otherId } = state;
    if (['profile', 'progress', 'compare', 'finishes', 'map', 'clan', 'members'].includes(view) && !validId(id)) {
      throw apiError(400);
    }
    const maxPage = { points: 200, clans: 200, finishes: 2501, clan: 1429, members: 1429 }[view] ?? Number.MAX_SAFE_INTEGER;
    const page = getPage(state.page, maxPage);
    const model = { ...state, page, hasNext: false };
    switch (view) {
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
        const scoreKey = mode === 'weekly' ? 'weekly_points' : mode === 'epoints' ? 'epoints' : 'points';
        const items = results.items.map((row) => ({ ...row, points: row[scoreKey] }));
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
          const info = server?.info;
          if (typeof info?.map?.name !== 'string' || !Array.isArray(info.clients)) continue;
          if (state.region && state.region !== 'all' && server.location !== state.region) continue;
          if (!fold(info.map.name).includes(filter)) continue;
          const online = info.clients.filter((client) => client?.is_player === true).length;
          const spectators = info.clients.filter((client) => client?.is_player === false).length;
          rows.push({
            name: info.name, location: server.location, map: info.map.name,
            max_players: info.max_players, online, spectators,
          });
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
      default:
        throw apiError(400);
    }
  }

  return { resolve, autocomplete, load, getPlayer: player };
}
