import { action, buttonRows, clanLink, limit, link, mapLink, profileLink, safe, selectionRow } from './components.js';

const formatted = new Intl.NumberFormat('ru-RU');
const number = value => typeof value === 'number' && Number.isFinite(value) ? formatted.format(value) : '—';
const rank = value => value == null ? '—' : `#${number(value)}`;
const name = item => safe(item?.username ?? item?.name);
const time = value => Number.isFinite(value)
  ? `${Math.floor(value / 60000)}:${String(Math.floor(value / 1000) % 60).padStart(2, '0')}.${String(value % 1000).padStart(3, '0')}`
  : '—';
const hours = value => Number.isFinite(value) ? `${number(Math.floor(value / 3600000))} ч ${Math.floor(value / 60000) % 60} мин` : '—';
const date = value => safe(value?.slice(0, 10));
const page = model => `Страница ${number(model.page ?? 1)}`;
const modeNames = { points: 'Очки', epoints: 'EPoints', weekly: 'За неделю', total: 'За всё время' };
const regions = { 'eu:ru': 'Россия', 'eu:de': 'Германия', 'na:us': 'США' };
const sortNames = { points: 'По очкам', name: 'По имени', joined: 'По дате вступления' };
const modeActions = { points: 'Показать очки за всё время', total: 'Показать за всё время', epoints: 'Показать EPoints', weekly: 'Показать за неделю' };

function cycle(current, choices) {
  return choices[(choices.indexOf(current) + 1) % choices.length];
}

export const nextMode = state => cycle(state.mode, state.view === 'records' ? ['solo', 'team']
  : state.view === 'points' ? ['points', 'epoints', 'weekly'] : ['total', 'weekly']);
export const nextSort = state => cycle(state.sort, ['points', 'name', 'joined']);

export function ownerId(model) {
  const id = model.items?.find(item => item.role === 'owner')?.id;
  return Number.isInteger(id) && id > 0 ? id : undefined;
}

export function heading(model, state) {
  if (state.view === 'members') return `**Состав · ${name(model.clan)}** · ${sortNames[state.sort]} · ${page(model)}`;
  if (['points', 'clans'].includes(state.view)) return `**${state.view === 'points' ? 'Топ игроков' : 'Топ кланов'}** · ${modeNames[state.mode]} · ${page(model)}`;
  return null;
}

function rows(items, formatter, empty) {
  return items.length ? items.map(formatter).join('\n') : empty;
}

function score(player) {
  return `Место ${rank(player.rank)} · Очки ${number(player.points)} · EPoints ${number(player.epoints)}\nКарт ${number(player.maps_completed)} · В игре ${hours(player.playtime?.time_ms ?? player.playtime_ms)} · Серия ${number(player.streak?.current)}`;
}

function profileSummary(player) {
  const clanName = typeof player.clan?.name === 'string' ? player.clan.name.trim() : '';
  const clan = player.clan ? `Клан ${safe(limit(clanName || player.clan.tag, 60))}` : 'Без клана';
  const difficulties = Array.isArray(player.difficulties) ? player.difficulties : [];
  const progress = difficulties.filter(entry => entry?.difficulty).slice(0, 8).map(entry =>
    `${safe(limit(entry.difficulty, 28))} ${number(entry.completed)}/${number(entry.total)}`);
  const finishes = [
    ['Лучший финиш', player.top_achievement],
    ['Последний финиш', (player.recent_activity ?? player.recent_finishes)?.[0]],
  ].filter(([, entry]) => entry).map(([label, entry]) => {
    const mapName = entry.name || entry.map_name || (entry.map_id ? `Карта #${entry.map_id}` : '—');
    const result = [safe(limit(mapName, 48)), Number.isFinite(entry.time_ms) && time(entry.time_ms),
      entry.rank > 0 && rank(entry.rank)];
    return `${label} ${result.filter(Boolean).join(' · ')}`;
  });
  return [`**Профиль · ${safe(limit(player.username, 48))}**`, score(player),
    `Очки недели ${number(player.weekly_points)} · ${clan}`, ...finishes,
    progress.length && `Прогресс · ${progress.join(' · ')}`].filter(Boolean).join('\n');
}

export function fallback(model, state) {
  const { player, other, clan, map, record, items = [] } = model;
  switch (state.view) {
    case 'home':
      return ['**Eternal Gores**', player && `${name(player)} · ${rank(player.rank)} · Очки недели ${number(player.weekly_points)}`,
        `Карта дня · ${name(model.daily?.map)} · Игроков онлайн ${number(model.online)}`,
        `Новые карты · ${model.latestMaps?.slice(0, 3).map(name).join(', ') || '—'}`,
        `Популярные · ${model.popularMaps?.slice(0, 3).map(name).join(', ') || '—'}`,
        model.news?.length && safe(model.news[0].title), model.activity?.length && safe(model.activity[0].title)].filter(Boolean).join('\n');
    case 'stats':
      return [`**Динамика · ${name(player)}**`, model.period && safe(model.period),
        `Набрано за период · ${number(model.delta)}`, '**Напарники**',
        rows(model.partners ?? [], item => `${name(item)} · ${number(item.finishes)}`, 'Нет данных')].filter(Boolean).join('\n');
    case 'records':
      return `**${name(map)} · ${state.mode === 'team' ? 'Командный зачёт' : 'Личный зачёт'}** · ${page(model)}\n` +
        rows(items, item => `${rank(item.rank)} · ${item.players?.map(name).join(', ') || name(item)} · ${time(item.time_ms)} · ${date(item.finished_at)}`, 'Пока нет результатов.');
    case 'clan-stats': {
      const stats = model.stats;
      return [`**Статистика · ${name(clan)}**`, `За неделю · ${number(stats.points_gained_this_week)} · За месяц · ${number(stats.points_gained_this_month)}`,
        `Всего очков · ${number(stats.total_points)} · Финиши · ${number(stats.total_finishes)}`,
        rows(stats.top_members ?? [], item => `${name(item)} · ${number(item.points)}`, '')].join('\n');
    }
    case 'clan-history':
    case 'clan-activity':
      return `**${name(clan)} · ${state.view === 'clan-history' ? 'История состава' : 'Финиши'}** · ${page(model)}\n` +
        rows(items, item => [date(item.date), safe(item.title), item.description && safe(item.description)].filter(Boolean).join(' · '), 'Нет событий.');
    case 'profile':
      return profileSummary(player);
    case 'progress':
      return `**Прогресс · ${name(player)}**\nКарт пройдено ${number(player.maps_completed)}\n${rows(player.difficulties ?? [], item => `${safe(item.difficulty)} · ${number(item.completed)} / ${number(item.total)}`, 'Данные по сложностям отсутствуют.')}`;
    case 'compare':
      return `**Сравнение игроков**\n**${name(player)}**\n${score(player)}\n**${name(other)}**\n${score(other)}`;
    case 'finishes':
      return `**Финиши · ${name(player)}** · ${page(model)}\n${rows(items, (item, index) => `${index + 1}. ${item.name ? name(item) : `Карта #${item.map_id}`} · ${safe(item.difficulty)} · ${item.team ? 'Команда' : 'Личный'} · ${time(item.time_ms)} · ${rank(item.rank)} · ${date(item.finished_at)}`, 'У игрока пока нет финишей.')}`;
    case 'points':
    case 'clans':
      return `${heading(model, state)}\n${rows(items, item => `${rank(item.rank)} · ${name(item)} · ${number(item.points)}`, 'В рейтинге пока нет записей.')}`;
    case 'map':
    case 'daily':
      return `**${state.view === 'daily' ? `Карта дня · ${date(model.date)}` : 'Карта'} · ${name(map)}**\nАвтор ${safe(map.author)} · Сложность ${safe(map.difficulty)} · Звёзд ${number(map.stars)}\nНаграда ${number(map.points)} · Финиши ${number(map.finishes)} · ${record ? `Рекорд ${time(record.time_ms)}` : `Выход ${date(map.released_at)}`}`;
    case 'clan':
      return `**Клан · ${name(clan)}**\n${clan.description ? `${safe(clan.description).slice(0, 300)}\n` : ''}Владелец ${safe(clan.owner_username)} · Рейтинг ${rank(clan.rank)}\nОчки ${number(clan.total_points)} · Финиши ${number(clan.total_finishes)} · Участники ${number(clan.member_count)} / ${number(clan.max_members)}\n${rows(items, item => `${name(item)} · ${number(item.points)} очков`, 'Список участников пуст.')}`;
    case 'members':
      return `${heading(model, state)}\n${rows(items, item => `${name(item)} · ${item.role === 'owner' ? 'Владелец' : 'Участник'} · Финиши ${number(item.total_finishes)} · Очки ${number(item.points)}`, 'Список участников пуст.')}`;
    case 'servers':
      return `**Игровые серверы** · ${page(model)}\nИгроков онлайн ${number(model.online)} · Зрителей ${number(model.spectators)}${state.region ? ` · ${regions[state.region] ?? safe(state.region)}` : ''}${state.filter ? ` · Поиск ${safe(state.filter)}` : ''}\n${rows(items, item => `${safe(item.map)} · ${regions[item.location] ?? safe(item.location)} · ${number(item.online)} / ${number(item.max_players)}`, 'Подходящих серверов нет.')}`;
  }
}

const contextButton = (id, label, emoji, primary = false) => action(id, label, { emoji, primary });

function layout(model, state, previous, savedId) {
  const { player, other, clan, map, items = [] } = model;
  const isPrevious = (view, id) => previous?.view === view && (id === undefined || previous.id === id);
  const toProfile = (id, label = 'Профиль') =>
    id && !isPrevious('profile', id) && contextButton('profile', label, '👤');
  const profile = toProfile(player?.id ?? state.id);
  const progress = !isPrevious('progress', state.id) && contextButton('progress', 'Прогресс', '📈');
  const stats = !isPrevious('stats', state.id) && contextButton('stats', 'Динамика', '📊');
  const finishes = !isPrevious('finishes', state.playerId ?? state.id) && contextButton('finishes', 'Финиши', '🏁');
  const compare = contextButton('compare-modal', 'Сравнить', '⚔️');
  const mine = contextButton('mine', 'Мой профиль', '👤');
  const personal = label => contextButton('personal', label, '👤', true);
  const clanButton = Number.isInteger(player?.clan?.id) && player.clan.id > 0 && !isPrevious('clan', player.clan.id) &&
    contextButton('clan', 'Клан', '🛡️');
  const onSite = player && profileLink(player.id ?? state.id);
  const pages = [
    (model.page ?? 1) > 1 && contextButton('previous', 'Предыдущие', '◀️'),
    model.hasNext && contextButton('next', 'Далее', '▶️'),
  ];
  const analytics = [
    state.view !== 'clan-stats' && !isPrevious('clan-stats', state.id) && contextButton('clan-stats', 'Статистика', '📊'),
    state.view !== 'clan-history' && !isPrevious('clan-history', state.id) && contextButton('clan-history', 'История', '📜'),
    state.view !== 'clan-activity' && !isPrevious('clan-activity', state.id) && contextButton('clan-activity', 'Финиши', '🏁'),
  ];
  switch (state.view) {
    case 'home': return [[
      savedId && mine, contextButton('daily', 'Карта дня', '☀️', true), contextButton('servers', 'Серверы', '📡'),
    ], [
      contextButton('latestMaps', 'Новые карты'), contextButton('popularMaps', 'Популярные'),
      contextButton('news', 'Новости'), contextButton('activity', 'Финиши'),
    ], [contextButton('settings', savedId ? 'Настройки' : 'Привязать профиль', '⚙️'), link('/', 'На сайте')]];
    case 'help': return [[
      contextButton('home', 'Главная', '🏠', true),
      mine,
      contextButton('find-player', 'Найти игрока', '🔎'),
      contextButton('find-clan', 'Найти клан', '🛡️'),
    ], [
      contextButton('daily', 'Карта дня', '☀️'),
      contextButton('find-map', 'Поиск карты', '🗺️'),
      contextButton('points', 'Топ игроков', '🏆'),
      contextButton('servers', 'Серверы', '📡'),
    ], [
      contextButton('settings', 'Настройки', '⚙️'),
      link('/', 'На сайте'),
    ]];
    case 'profile': return [[progress, stats, finishes, clanButton],
      [savedId && state.id !== savedId && contextButton('compare-me', 'Сравнить со мной', '⚔️', true), compare], [onSite]];
    case 'progress': return [[profile, stats, finishes, compare, clanButton], [onSite]];
    case 'stats': return [[profile, progress, finishes, compare, clanButton], [onSite]];
    case 'compare': return [[toProfile(state.id, player.username),
      !isPrevious('profile', state.otherId) && contextButton('other-profile', other.username, '👤')], [onSite]];
    case 'finishes': {
      const replays = items.slice(0, 4)
        .map((item, index) => item.replay_path && link(item.replay_path, `Реплей ${index + 1}`, '🎬'));
      return [[profile], [...replays, ...pages], [onSite]];
    }
    case 'points':
    case 'clans': {
      const isPlayers = state.view === 'points';
      const peerView = isPlayers ? 'clans' : 'points';
      const peerMode = state.mode === 'weekly' ? 'weekly' : isPlayers ? 'total' : 'points';
      return [[!(isPrevious(peerView) && previous.mode === peerMode) &&
        (isPlayers ? contextButton(peerView, 'Топ кланов', '🛡️') : contextButton(peerView, 'Топ игроков', '🏆')),
        personal(isPlayers ? 'Моё место' : 'Мой клан')],
        [pages[0], contextButton('mode', modeActions[nextMode(state)], '📊'), pages[1]],
        [link(isPlayers ? `/leaderboard?tab=${state.mode}` : `/clans?mode=${state.mode}`, 'На сайте')]];
    }
    case 'records': {
      const team = state.mode === 'team';
      const replays = items.map(item => item.replay_path && link(item.replay_path, `Реплей #${item.rank}`, '🎬'));
      return [[!isPrevious('map', state.id) && contextButton('map', 'Карта', '🗺️'), pages[0], contextButton('mode', team ? 'Личный зачёт' : 'Командный зачёт', '🏆'), pages[1]],
        replays, [link(`/leaderboard?map_id=${state.id}${team ? '&mode=team' : ''}`, 'На сайте')]];
    }
    case 'map':
    case 'daily': {
      const id = map.id ?? state.id;
      const relatedMap = state.view === 'map'
        ? !isPrevious('daily') && contextButton('daily', 'Карта дня', '☀️', true)
        : !isPrevious('map', id) && contextButton('map', 'Карточка карты', '🗺️', true);
      return [[relatedMap, state.playerId && finishes, personal('Мой результат'),
        !isPrevious('records', id) && contextButton('records', 'Рекорды', '🏆')], [mapLink(id)]];
    }
    case 'clan-stats':
    case 'clan-history':
    case 'clan-activity':
      return [[!isPrevious('clan', state.id) && contextButton('clan', 'Клан', '🛡️'), ...analytics], pages, [clanLink(state.id)]];
    case 'clan':
    case 'members': {
      const isClan = state.view === 'clan';
      const relatedClan = isClan ? !isPrevious('members', state.id) && contextButton('members', 'Состав', '👥', true)
        : !isPrevious('clan', state.id) && contextButton('clan', 'Клан', '🛡️');
      return [[relatedClan, !isPrevious('clans') && contextButton('clans', 'Топ кланов', '🏆'),
        state.playerId ? toProfile(state.playerId) : toProfile(ownerId(model), 'Профиль владельца'),
        personal('Мой вклад')],
      isClan ? analytics : [pages[0], contextButton('sort', `Сортировать ${sortNames[nextSort(state)].toLowerCase()}`, '↕️'), pages[1]],
      [clanLink(clan.id ?? state.id)]];
    }
    case 'servers': return [[mine], pages, [link('/game-servers', 'На сайте')]];
  }
}

export function navigation(model, state, previous, prefix, savedId) {
  const items = layout(model, state, previous, savedId);
  const footer = items.at(-1);
  footer.unshift(
    previous && contextButton('back', 'Назад', '↩️'),
    state.view !== 'help' && contextButton('refresh', 'Обновить', '🔄'),
    state.view !== 'help' && previous?.view !== 'help' && contextButton('help', 'Меню', '🧭'),
  );
  const controls = buttonRows(prefix, ...items);
  const actions = new Set(items.flat().filter(item => item?.id).map(item => item.id));
  const menu = shortcuts(model, state, previous);
  if (menu.length) {
    const placeholder = ['profile', 'finishes', 'clan-activity'].includes(state.view) ? 'Открыть карту'
      : state.view === 'clans' ? 'Открыть клан' : state.view === 'servers' ? 'Открыть сервер' : 'Открыть профиль игрока';
    controls.unshift(selectionRow(menu, prefix, placeholder));
    actions.add('select');
  }
  return { groups: [controls], actions, menu };
}

export function shortcuts(model, state, previous) {
  const clanProfile = ['clan', 'members'].includes(state.view) ? state.playerId ?? ownerId(model) : undefined;
  const seen = new Set();
  return shortcutEntries(model, state).filter(({ state: { view, id, serverId } }) => {
    if (serverId == null && (!Number.isInteger(id) || id <= 0)) return false;
    if (view === 'profile' && (id === clanProfile || previous?.view === 'profile' && id === previous.id)) return false;
    const key = serverId ?? id;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  }).slice(0, 25);
}

function shortcutEntries(model, state) {
  if (['stats', 'records', 'clan-stats', 'clan-history'].includes(state.view)) {
    const people = state.view === 'stats' ? model.partners : state.view === 'records'
      ? model.items?.flatMap(row => row.players ?? []) : state.view === 'clan-stats' ? model.stats?.top_members : model.items;
    return (people ?? []).flatMap(person => {
      const id = person.playerId ?? person.player_id ?? (state.view === 'clan-history' ? undefined : person.id);
      if (Number.isInteger(id) && id > 0 && !(state.view === 'stats' && state.id === id)) {
        return [{ label: person.username ?? person.title ?? `#${id}`, state: { view: 'profile', id } }];
      }
      return [];
    });
  }
  if (state.view === 'clan-activity') return (model.items ?? []).flatMap(item =>
    item.mapId ? [{ label: item.title, state: { view: 'map', id: item.mapId } }] : []);
  if (state.view === 'profile') {
    const { player } = model;
    const latest = (player?.recent_activity ?? player?.recent_finishes)?.[0];
    const best = player?.top_achievement;
    const sameMap = latest?.map_id === best?.map_id;
    const entries = sameMap
      ? [[latest, 'Последняя и лучшая карта']]
      : [[latest, 'Последняя карта'], [best, 'Лучшая карта']];
    return entries.flatMap(([entry, label]) => {
      if (!Number.isInteger(entry?.map_id) || entry.map_id <= 0) return [];
      const description = entry.map_name || entry.name || (sameMap ? best?.map_name || best?.name : undefined);
      return [{ label, description, state: { view: 'map', id: entry.map_id, playerId: state.id } }];
    });
  }
  return (model.items ?? []).flatMap(item => {
    if (state.view === 'servers' && item.serverId != null) {
      return [{ label: item.name ?? item.map, description: item.name && item.name !== item.map ? item.map : undefined,
        state: { view: 'server', serverId: item.serverId } }];
    }
    if (state.view === 'finishes' && item.map_id) return [{ label: item.name ?? `Карта #${item.map_id}`, state: { view: 'map', id: item.map_id, playerId: state.id } }];
    if (state.view === 'clans' && item.id) return [{ label: item.name, state: { view: 'clan', id: item.id } }];
    if (['clan', 'members', 'points'].includes(state.view) && item.username) {
      const id = item.id;
      if (id) return [{ label: item.username, state: { view: 'profile', id } }];
    }
    return [];
  });
}
