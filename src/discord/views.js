import { action, buttonRows, clanLink, link, mapLink, profileLink, safe, selectionRow } from './components.js';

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

export const nextMode = state => cycle(state.mode, state.view === 'points' ? ['points', 'epoints', 'weekly'] : ['total', 'weekly']);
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

export function fallback(model, state) {
  const { player, other, clan, map, record, items = [] } = model;
  switch (state.view) {
    case 'profile':
      return `**Профиль · ${name(player)}**\n${score(player)}\nОчки недели ${number(player.weekly_points)} · ${player.clan ? `Клан ${safe(player.clan.tag ?? player.clan.name)}` : 'Без клана'}`;
    case 'progress':
      return `**Прогресс · ${name(player)}**\nКарт пройдено ${number(player.maps_completed)}\n${rows(player.difficulties ?? [], item => `${safe(item.difficulty)} · ${number(item.completed)} / ${number(item.total)}`, 'Данные по сложностям отсутствуют.')}`;
    case 'compare':
      return `**Сравнение игроков**\n**${name(player)}**\n${score(player)}\n**${name(other)}**\n${score(other)}`;
    case 'finishes':
      return `**Финиши · ${name(player)}** · ${page(model)}\n${rows(items, item => `${item.name ? name(item) : `Карта #${item.map_id}`} · ${safe(item.difficulty)} · ${item.team ? 'Команда' : 'Личный'} · ${time(item.time_ms)} · ${rank(item.rank)} · ${date(item.finished_at)}`, 'У игрока пока нет финишей.')}`;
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

function layout(model, state, previous) {
  const { player, other, clan, map, items = [] } = model;
  const toProfile = (id, label = 'Профиль') =>
    id && !(previous?.view === 'profile' && previous.id === id) &&
      contextButton('profile', label, '👤');
  const profile = toProfile(player?.id ?? state.id);
  const progress = contextButton('progress', 'Прогресс', '📈');
  const finishes = contextButton('finishes', 'Финиши', '🏁');
  const compare = contextButton('compare-modal', 'Сравнить', '⚔️', true);
  const clanButton = player?.clan && contextButton('clan', 'Клан', '🛡️');
  const onSite = player && profileLink(player.id ?? state.id);
  const pages = [
    (model.page ?? 1) > 1 && contextButton('previous', 'Предыдущие', '◀️'),
    model.hasNext && contextButton('next', state.view === 'finishes' ? 'Ещё 4' : 'Далее', '▶️', true),
  ];
  switch (state.view) {
    case 'help': return [[
      contextButton('daily', 'Карта дня', '☀️'),
      contextButton('points', 'Топ игроков', '🏆'),
      contextButton('servers', 'Серверы', '📡'),
    ], []];
    case 'profile': return [[progress, compare, finishes, clanButton], [], [onSite]];
    case 'progress': return [[profile, finishes, compare, clanButton], [], [onSite]];
    case 'compare': return [[contextButton('profile', player.username, '👤'),
      contextButton('other-profile', other.username, '👤')], [onSite]];
    case 'finishes': {
      const replays = items.slice(0, 4)
        .map(item => item.replay_path && link(item.replay_path, `Реплей ${item.name ?? `карты #${item.map_id}`}`, '🎬'));
      return [[profile], replays, pages, [onSite]];
    }
    case 'points':
    case 'clans': {
      const isPlayers = state.view === 'points';
      return [[isPlayers ? contextButton('clans', 'Топ кланов', '🛡️') : contextButton('points', 'Топ игроков', '🏆')],
        [contextButton('mode', modeActions[nextMode(state)], '📊')], pages,
        [link(isPlayers ? `/leaderboard?tab=${state.mode}` : `/clans?mode=${state.mode}`, 'На сайте')]];
    }
    case 'map':
    case 'daily': {
      const id = map.id ?? state.id;
      return [[state.view === 'map' ? contextButton('daily', 'Карта дня', '☀️', true) : contextButton('map', 'Карточка карты', '🗺️', true),
        state.playerId && finishes], [], [mapLink(id), link(`/leaderboard?map_id=${encodeURIComponent(id)}`, 'Рекорды', '🏆')]];
    }
    case 'clan':
    case 'members': {
      const isClan = state.view === 'clan';
      return [[isClan ? contextButton('members', 'Состав', '👥', true) : contextButton('clan', 'Клан', '🛡️'),
        contextButton('clans', 'Топ кланов', '🏆'),
        state.playerId ? toProfile(state.playerId) : toProfile(ownerId(model), 'Профиль владельца')],
      isClan ? [] : [contextButton('sort', `Сортировать ${sortNames[nextSort(state)].toLowerCase()}`, '↕️')],
      isClan ? [] : pages,
      [clanLink(clan.id ?? state.id)]];
    }
    case 'servers': return [[], pages, [link('/game-servers', 'На сайте')]];
  }
}

export function navigation(model, state, previous, prefix) {
  const items = layout(model, state, previous);
  if (previous) items.at(-1).unshift(contextButton('back', 'Назад', '↩️'));
  const groups = items.map(group => buttonRows(group, prefix));
  const actions = new Set(items.flat().filter(item => item?.id).map(item => item.id));
  const menu = shortcuts(model, state);
  if (menu.length) {
    const placeholder = state.view === 'finishes' ? 'Открыть карту из списка'
      : state.view === 'clans' ? 'Открыть клан из списка' : 'Открыть профиль игрока';
    groups[0].push(selectionRow(menu, prefix, placeholder));
    actions.add('select');
  }
  return { groups, actions, menu };
}

export function shortcuts(model, state) {
  return (model.items ?? []).flatMap(item => {
    if (state.view === 'finishes' && item.map_id) return [{ label: item.name ?? `Карта #${item.map_id}`, state: { view: 'map', id: item.map_id, playerId: state.id } }];
    if (state.view === 'clans' && item.id) return [{ label: item.name, state: { view: 'clan', id: item.id } }];
    if (['clan', 'members', 'points'].includes(state.view) && item.username) {
      const id = item.id;
      if (id) return [{ label: item.username, state: { view: 'profile', id } }];
    }
    return [];
  });
}
