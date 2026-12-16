const plurals = new Intl.PluralRules('ru');
const playerUnits = { one: 'игрок', few: 'игрока', many: 'игроков', other: 'игрока' };
const pointUnits = { one: 'очко', few: 'очка', many: 'очков', other: 'очка' };

function chart(entries, { esc, num, date }) {
  const samples = entries.map(({ date: day, points }) => ({ day, points, stamp: Date.parse(day) }))
    .filter(({ points, stamp }) => Number.isFinite(points) && Number.isFinite(stamp))
    .sort((a, b) => a.stamp - b.stamp);
  if (!samples.length) return '<div class="dashEmpty">Нет истории за этот период</div>';
  const first = samples[0];
  const last = samples.at(-1);
  const lower = Math.min(0, ...samples.map(({ points }) => points));
  const upper = Math.max(0, ...samples.map(({ points }) => points));
  const singleDate = last.stamp === first.stamp;
  const flat = upper === lower;
  const x = ({ stamp }) => singleDate ? 300 : 14 + (stamp - first.stamp) / (last.stamp - first.stamp) * 572;
  const y = ({ points }) => flat ? 87 : 12 + (upper - points) / (upper - lower) * 150;
  const zero = y({ points: 0 });
  const line = samples.map((sample) => `${x(sample).toFixed(2)},${y(sample).toFixed(2)}`).join(' ');
  return `<div class="dashPlot"><div class="dashScale${flat ? ' dashScaleFlat' : ''}"><span>${num(upper)}</span>
    ${flat ? '' : `<span>${lower < 0 ? '−' : ''}${num(Math.abs(lower))}</span>`}</div>
    <svg viewBox="0 0 600 174" preserveAspectRatio="none" role="img" aria-label="Накопленные очки за доступный период">
      <defs><linearGradient id="pointFill" x2="0%" y2="100%"><stop stop-color="#92dfff" stop-opacity=".32"/><stop offset="1" stop-color="#92dfff" stop-opacity=".08"/></linearGradient></defs>
      <path d="M14 12H586M14 87H586M14 162H586" stroke="#d7ecff42" stroke-width="1" vector-effect="non-scaling-stroke" />
      ${lower < 0 && upper > 0 && zero !== 87 ? `<path d="M14 ${zero}H586" stroke="#d7ecff70" stroke-width="1" vector-effect="non-scaling-stroke" />` : ''}
      <polygon points="${x(first)},${zero} ${line} ${x(last)},${zero}" fill="url(#pointFill)" />
      <polyline points="${line}" fill="none" stroke="#a9eaff" stroke-width="3" vector-effect="non-scaling-stroke" stroke-linecap="round" stroke-linejoin="round" />
      <path class="dashPoint" d="M${x(last)} ${y(last)}h.01" fill="none" stroke="#e1faff" vector-effect="non-scaling-stroke" stroke-linecap="round" />
    </svg>
    <div class="dashDates${singleDate ? ' dashDatesSingle' : ''}"><span>${esc(date(first.day))}</span>
      ${singleDate ? '' : `<span>${esc(date(last.day))}</span>`}</div></div>`;
}

export async function dashboard(model, { array, badge, banner, clanBanner, date, esc, icon, load, num, photo, rank, thumb, time }) {
  const helpers = { esc, num, date };
  const player = model.player || {};
  const clan = model.clan || {};
  const items = array(model.items);
  const heading = (symbol, title, subject = '', detail = '') => `<header class="pane dashHead">
    <span class="dashEmblem" aria-hidden="true">${icon(symbol)}</span><div><div class="brand">ETERNAL-GORES</div>
    <h1>${esc(title)}</h1></div><div class="dashContext"><strong>${esc(subject)}</strong><small>${esc(detail)}</small></div></header>`;
  const pane = (symbol, title, body, cls = '') => `<section class="pane dashPanel ${cls}"><h2>${badge(symbol, title)}</h2>${body}</section>`;
  const placeholder = (label) => `<div class="dashEmpty">${esc(label)}</div>`;
  const numbered = (rows, label) => rows.length ? `<ul class="dashRows">${rows.join('')}</ul>` : placeholder(label);
  const signed = (value) => Number.isFinite(value) ? `${value > 0 ? '+' : value < 0 ? '−' : ''}${num(Math.abs(value))}` : '—';
  const key = (label, value) => `<div><span>${label}</span><strong>${value}</strong></div>`;
  const playerImage = banner(player);
  const clanImage = clanBanner(clan);
  const card = (layout, body, background, mode = 'player') => ({ css: `dashPage ${layout}`, body, background, mode });
  switch (model.view) {
    case 'home': {
      const daily = model.daily?.map;
      const dailyImage = daily ? await photo(load, thumb(daily), 'dashMapArt', daily.name) : '';
      const titles = (list) => array(list).slice(0, 2).map((map) => `<li><strong>${esc(map.name)}</strong>
        <span>${Number.isFinite(map.players) ? `${num(map.players)} ${playerUnits[plurals.select(map.players)]}` : esc(map.difficulty)}</span></li>`);
      const news = array(model.news)[0];
      const homeUnavailable = model.unavailable?.includes('home');
      const popularUnavailable = model.unavailable?.includes('popularMaps');
      const feed = array(model.activity).slice(0, 2).map((row) => `<li><strong>${esc(row.title)}</strong><span>${date(row.date)}</span></li>`);
      const dailyBody = daily ? `<div class="dashDaily">${dailyImage}<div><strong>${esc(daily.name)}</strong>
        <span>${[daily.difficulty, daily.author].filter(Boolean).map(esc).join(' · ')}</span></div></div>` : placeholder('Карта дня недоступна');
      const live = model.unavailable?.includes('servers') ? placeholder('Онлайн пока недоступен')
        : `<div class="dashNumbers">${key('Игроки онлайн', num(model.online))}${key('Серверы', num(model.total))}</div>`;
      const personal = [
        player.rank > 0 ? rank(player.rank) : '',
        Number.isFinite(player.points) && player.points >= 0 ? `${num(player.points)} ${pointUnits[plurals.select(player.points)]}` : '',
        Number.isFinite(player.weekly_points) ? `${signed(player.weekly_points)} за неделю` : '',
      ].filter(Boolean).join(' · ');
      const playerContext = player.username || (model.unavailable?.includes('player') ? 'Профиль недоступен' : '/set · Выбрать игрока');
      return card('homeDash', heading('LayoutGrid', 'Главная', playerContext, personal) +
        pane('Sun', 'Карта дня', dailyBody, 'homeDaily') + pane('Radio', 'Онлайн', live, 'homeLive') +
        pane('Map', 'Новые карты', numbered(titles(model.latestMaps), homeUnavailable ? 'Список пока недоступен' : 'Нет новых карт')) +
        pane('Flame', 'Популярные за неделю', numbered(titles(model.popularMaps), popularUnavailable ? 'Список пока недоступен' : 'Нет популярных карт')) +
        pane('BookOpen', 'Последняя новость', news ? `<div class="dashStory"><strong>${esc(news.title)}</strong><span>${date(news.date)}</span></div>`
          : placeholder(homeUnavailable ? 'Новости пока недоступны' : 'Нет новостей')) +
        pane('Activity', 'Лента', numbered(feed, homeUnavailable ? 'Лента пока недоступна' : 'Нет событий')), playerImage || thumb(daily || {}));
    }
    case 'stats': {
      const period = typeof model.period === 'string' ? model.period.split(' — ').map(date).join(' — ') : '';
      const partners = array(model.partners).slice(0, 5).map((entry) => `<li><strong>${esc(entry.username)}</strong><span>${num(entry.finishes)}</span></li>`);
      const totals = `<div class="dashNumbers">${key('Всего у игрока', num(player.points))}${key('Набрано за период', signed(model.delta))}</div>`;
      return card('statsDash', heading('TrendingUp', 'Статистика игрока', player.username || '', period) +
        pane('ChartNoAxesColumn', 'Накопленные очки за период', totals + chart(array(model.history), helpers), 'statsPlot') +
        pane('Users', 'Напарники по финишам', numbered(partners, 'Нет командных финишей'), 'statsPeers'), playerImage);
    }
    case 'records': {
      const map = model.map || {};
      const team = model.mode === 'team';
      const rows = items.slice(0, 6).map((entry) => {
        const names = array(entry.players).map(({ username }) => username).filter(Boolean);
        const label = names.slice(0, 2).join(', ');
        const others = names.length > 2 ? `<small>+${num(names.length - 2)}</small>` : '';
        return `<div class="dashRecord"><span>${rank(entry.rank)}</span><strong class="dashRecordName"><span>${esc(label || entry.username)}</span>${others}</strong>
          <strong class="mono">${time(entry.time_ms)}</strong><span>${date(entry.finished_at)}</span></div>`;
      });
      return card('tableDash', heading('Trophy', team ? 'Командные рекорды' : 'Личные рекорды', map.name || '',
        model.page > 1 ? `Страница ${num(model.page)}` : '') +
        `<section class="pane dashTable"><div class="dashRecord dashRecordLabels">
        <span>Место</span><span>${team ? 'Команда' : 'Игрок'}</span><span>Время</span><span>Дата</span></div>
        ${rows.length ? `<div class="dashRecordRows" style="--dash-record-rows:${Math.max(4, rows.length)}">${rows.join('')}</div>`
          : placeholder('Нет рекордов')}</section>`, thumb(map), 'land');
    }
    case 'clan-stats': {
      const stats = model.stats || {};
      const average = Number.isFinite(stats.avg_points_per_member)
        ? stats.avg_points_per_member.toLocaleString('ru-RU', { maximumFractionDigits: 1 }) : '—';
      const facts = `<div class="dashNumbers">${key('Всего очков', num(stats.total_points))}
        ${key('Финиши', num(stats.total_finishes))}${key('Участники', num(stats.member_count))}
        ${key('Очков на участника', average)}
        ${key('За неделю', signed(stats.points_gained_this_week ?? stats.weekly_points))}
        ${key('За месяц', signed(stats.points_gained_this_month))}</div>`;
      const rows = array(stats.top_members).slice(0, 6).map((entry) =>
        `<li><strong>${esc(entry.username)}</strong><span>${num(entry.points)}</span></li>`);
      return card('statsDash clanDash', heading('Shield', 'Статистика клана', clan.name || clan.tag || '') +
        pane('ChartNoAxesColumn', 'Показатели клана', facts, 'clanNumbers') +
        pane('Trophy', 'Лидеры по очкам', numbered(rows, 'Нет данных об участниках'), 'statsPeers'), clanImage, 'clan');
    }
    case 'clan-history':
    case 'clan-activity': {
      const history = model.view === 'clan-history';
      const rows = items.slice(0, 6).map((entry) => {
        const detail = [entry.description && esc(entry.description), Number.isFinite(entry.time_ms) && time(entry.time_ms)].filter(Boolean).join(' · ');
        return `<li><div><strong>${esc(entry.title)}</strong>
          ${detail ? `<small>${detail}</small>` : ''}</div><span>${date(entry.date)}</span></li>`;
      });
      return card('tableDash timelineDash', heading(history ? 'History' : 'Activity', history ? 'История клана' : 'Активность клана',
        clan.name || clan.tag || '', model.page > 1 ? `Страница ${num(model.page)}` : '') +
        pane(history ? 'CalendarDays' : 'Flag', history ? 'События клана' : 'Последние действия',
          numbered(rows, 'Нет событий для показа')), clanImage, 'clan');
    }
    default: throw new RangeError('Неизвестный вид панели');
  }
}
