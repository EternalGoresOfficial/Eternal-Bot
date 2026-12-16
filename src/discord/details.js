import { action, buttonRows, limit, link, safe, selectionRow } from './components.js';

const format = new Intl.NumberFormat('ru-RU');
const number = value => Number.isFinite(value) ? format.format(value) : '—';
const rank = value => Number.isFinite(value) ? `#${number(value)}` : '—';
const modes = { weekly: 'За неделю', points: 'Очки', epoints: 'EPoints', total: 'За всё время' };
const regions = { 'eu:ru': 'Россия', 'eu:de': 'Германия', 'na:us': 'США' };

function panel(prefix, lines, buttons, site) {
  const footer = [action('back', 'Назад', { emoji: '↩️' }), action('refresh', 'Обновить', { emoji: '🔄' }),
    action('help', 'Меню', { emoji: '🧭' }), site];
  return {
    description: lines.filter(Boolean).join('\n'),
    groups: [buttonRows(prefix, buttons, footer)],
    actions: new Set([...buttons, ...footer].filter(item => item?.id).map(item => item.id)),
  };
}

function duration(ms) {
  if (!Number.isFinite(ms)) return '—';
  return `${Math.floor(ms / 60000)}:${String(Math.floor(ms / 1000) % 60).padStart(2, '0')}.${String(ms % 1000).padStart(3, '0')}`;
}

function resultLine(title, result) {
  if (result?.status === 'none') return `**${title}** · нет результата в рейтинге`;
  if (result?.status !== 'found') return `**${title}** · данные временно недоступны`;
  const gap = result.deltaMs === 0 ? ' · время лидера'
    : result.deltaMs > 0 ? ` · +${duration(result.deltaMs)} к лидеру` : '';
  return `**${title}** · ${rank(result.rank)} · \`${duration(result.timeMs)}\`${gap}`;
}

export function personalPanel(result, state, savedId, prefix) {
  if (!result) return panel(prefix, ['Сохранённый профиль не выбран.'], [action('settings', 'Привязать профиль', { primary: true })]);
  const { view, clan, member, mode, solo, team } = result;
  const user = result.username ? safe(limit(result.username, 32)) : `Игрок #${savedId}`;
  const buttons = [action('mine', 'Мой профиль', { emoji: '👤' })];
  const lines = [];
  if (view === 'points') {
    lines.push(`### Моё место · ${modes[mode]}`, `**${user}**`);
    if (result.status === 'found') {
      lines.push(`Место **${rank(result.rank)}** · ${mode === 'epoints' ? 'EPoints' : 'Очки'} **${number(result.points)}** · Карт **${number(result.mapsCompleted)}**`);
    } else lines.push('В этом рейтинге пока нет публичного результата.');
  } else if (view === 'map' || view === 'daily') {
    lines.push(`### ${safe(state.title ?? `Карта #${result.mapId}`)} · ${user}`,
      resultLine('Личный зачёт', solo), resultLine('Командный зачёт', team));
    if (solo?.replayPath) buttons.push(link(solo.replayPath, 'Личный реплей', '🎬'));
    if (team?.replayPath) buttons.push(link(team.replayPath, 'Командный реплей', '🎬'));
  } else {
    lines.push(`### ${view === 'clans' ? 'Мой клан' : 'Мой вклад'} · ${user}`);
    if (clan) {
      lines.push(`**${safe(clan.name ?? clan.tag)}** · ${modes[clan.mode]} · ${rank(clan.rank)} · Очки клана **${number(clan.points)}**`);
      if (member) lines.push('За всё время · ' + [
        member.rank && `Место в клане **${rank(member.rank)}**`,
        `Очки **${number(member.points)}**`,
        Number.isFinite(member.finishes) && `Финиши **${number(member.finishes)}**`,
      ].filter(Boolean).join(' · '));
      else lines.push('Личные показатели не найдены в доступной части состава.');
      if (view === 'clans') buttons.push(action('clan', 'Открыть клан', { emoji: '🛡️' }));
    } else if (result.isMember === false) {
      lines.push(view === 'clans' ? 'У сохранённого игрока нет клана.' : `Сохранённый игрок не состоит в клане **${safe(state.title)}**.`);
    } else lines.push('Нет публичных сведений о членстве в клане.');
  }
  return { ...panel(prefix, lines, buttons), clanId: clan?.id };
}

export function serverPanel({ server, items, mapId }, state, prefix) {
  const size = 16;
  const count = Math.max(1, Math.ceil(items.length / size));
  const page = Math.min(state.page, count);
  const start = (page - 1) * size;
  const names = items.slice(start, start + size).map(item => safe(limit(item.name, 32)));
  const lines = [
    `### ${safe(limit(server.name, 90))} · ${safe(regions[server.location] ?? server.location)}`,
    `Карта **${safe(server.map)}** · Игроки **${number(server.online)}/${number(server.max_players)}** · Зрители **${number(server.spectators)}**`,
    names.length ? names.join('  ·  ') : 'Нет игроков для отображения.',
    count > 1 && `-# Страница ${page} из ${count}`,
  ];
  const buttons = [
    mapId && action('map', 'Открыть карту', { emoji: '🗺️', primary: true }),
    page > 1 && action('previous', 'Предыдущие'),
    page < count && action('next', 'Далее'),
  ];
  return { ...panel(prefix, lines, buttons, link('/game-servers', 'На сайте')), page, mapId };
}

const sections = { latestMaps: 'Новые карты', popularMaps: 'Популярные за неделю', news: 'Новости', activity: 'Последние финиши' };

export function homeListPanel(home, { section, page: requested }, prefix) {
  const items = home[section] ?? [];
  const count = Math.max(1, Math.ceil(items.length / 5));
  const page = Math.min(requested, count);
  const start = (page - 1) * 5;
  const lines = [`### ${sections[section]}`];
  const menu = [];
  const buttons = [];
  const source = section === 'popularMaps' ? section : 'home';
  if (!items.length) lines.push(home.unavailable?.includes(source) ? 'Раздел временно недоступен.' : 'Пока нет записей.');
  items.slice(start, start + 5).forEach((item, index) => {
    const title = limit(item.title ?? item.name, 88);
    const detail = [
      item.difficulty, item.players != null && `Игроков за неделю — ${number(item.players)}`,
      item.date?.slice(0, 10) ?? item.released_at?.slice(0, 10), item.description,
    ].filter(Boolean).join(' · ');
    lines.push(`**${start + index + 1}. ${safe(title)}**${detail ? '\n' + safe(limit(detail, 180)) : ''}`);
    const mapId = section === 'latestMaps' || section === 'popularMaps' ? item.id : item.mapId;
    if (Number.isInteger(mapId) && mapId > 0 && !menu.some(entry => entry.state.id === mapId)) {
      menu.push({ label: title, state: { view: 'map', id: mapId } });
    }
    if (section === 'news' && item.url) buttons.push(link(item.url, `Новость ${start + index + 1}`));
  });
  if (count > 1) lines.push(`-# Страница ${page} из ${count}`);
  if (page > 1) buttons.push(action('previous', 'Предыдущие'));
  if (page < count) buttons.push(action('next', 'Далее'));
  const result = panel(prefix, lines, buttons, link('/', 'На сайте'));
  if (menu.length) {
    result.actions.add('select');
    result.groups[0].unshift(selectionRow(menu, prefix, 'Открыть карту'));
  }
  return { ...result, menu, page };
}
