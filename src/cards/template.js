import { readFileSync } from 'node:fs';
import * as art from './profile-art.js';
import { guide, guideCss } from './guide.js';
import { presentationCss } from './presentation.js';
import { dashboard } from './dashboard.js';
import { dashboardCss } from './dashboard-style.js';

const read = (file) => readFileSync(new URL(`../../docs/mockups/${file}`, import.meta.url), 'utf8');
const icons = JSON.parse(read('assets/icons.json'));
const font = (name, family, weights) => {
  const data = readFileSync(new URL(`../../docs/mockups/assets/${name}.woff2`, import.meta.url));
  return `@font-face{font-family:${family};src:url(data:font/woff2;base64,${data.toString('base64')});font-weight:${weights}}`;
};
const styles = ['glass.css', 'style.css', 'crystal.css'].map(read).join('\n');
const lens = read('lens.js');
const licenses = ['lucide', 'jakarta', 'jet'].map((name) => read(`assets/${name}-license.txt`)).join('\n').replaceAll('--', '–');
const colors = ['#99eac0', '#8fc6ff', '#ffbf83', '#ff898e', '#d89aff', '#9ae3ff', '#fd99cd', '#d2d3ff'];
const icon = (name) => icons[name] || '';
const esc = (value) => String(value ?? '—').replace(/[&<>"']/g, (c) =>
  ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const numeric = (value) => typeof value === 'number' && Number.isFinite(value) && value >= 0;
const num = (value) => numeric(value) ? value.toLocaleString('ru-RU') : '—';
const rank = (value) => value > 0 ? `#${num(value)}` : '—';
const date = (value) => /^(\d{4})-(\d{2})-(\d{2})/.test(value) ? value.slice(0, 10).split('-').reverse().join('.') : '—';
const time = (ms) => {
  if (!numeric(ms)) return '—';
  return `${String(Math.floor(ms / 60000)).padStart(2, '0')}:${String(Math.floor(ms / 1000) % 60).padStart(2, '0')}.${String(Math.floor(ms % 1000)).padStart(3, '0')}`;
};
const duration = (ms) => numeric(ms) ? `${Math.floor(ms / 3600000)} ч ${Math.floor(ms / 60000) % 60} мин` : '—';
const percent = (n, total) => numeric(n) && total > 0 ? Math.min(100, n * 100 / total) : 0;
const array = (value) => Array.isArray(value) ? value.filter(Boolean) : [];
const pick = (...values) => values.find((value) => typeof value === 'string' && value.trim());
const initial = (value) => esc(Array.from(String(value || '—'))[0]);
const safeData = (value) => typeof value === 'string' && /^data:image\/(?:png|webp|jpeg|gif|avif);base64,[a-z0-9+/]+={0,2}$/i.test(value) ? value : '';
const photo = async (load, url, cls, label) => {
  const data = await load(url);
  return data ? `<img class="${cls}" src="${data}" alt="">`
    : `<span aria-hidden="true" class="${cls} photoFallback">${initial(label)}</span>`;
};
const badge = (image, label) => `<span class="over">${icon(image)}${label}</span>`;
const meter = (n, total, color = '#eceefd') => `<div class="meter"><div style="width:${percent(n, total)}%;--c:${color}"></div></div>`;
const metric = (image, label, value, fit = true) => `<div class="pane tile">${badge(image, label)}<b${fit ? ' data-fit' : ''}>${value}</b></div>`;
const head = (image, title, sub) => `<div class="pane headband"><div>${icon(image)}<strong>${title}</strong></div><div class="minor">${sub}</div></div>`;
const empty = (message) => `<div class="pane empty">${message}</div>`;
const avatar = (p) => p?.avatar_url;
const banner = (p) => pick(p?.banner_url, p?.avatar_url);
const crest = (c) => pick(c?.logo_url, c?.avatar_url, c?.image_url);
const clanBanner = (c) => pick(c?.banner_url, crest(c));
const thumb = (m) => pick(m?.thumb_url, m?.thumbnail_url);
const playtime = (p) => p.playtime?.time_ms ?? p.playtime_ms;
const mapName = (entry) => entry?.name ?? (entry?.map_id ? `Карта #${entry.map_id}` : null);
const screen = (css, body, background, mode = 'player', second) => ({ css, body, background, mode, second });

async function profile(p, load, solo) {
  const clan = solo ? null : p.clan;
  const clanName = pick(clan?.name, clan?.tag);
  const [portrait, emblem] = await Promise.all([
    photo(load, avatar(p), '', p.username),
    clan ? photo(load, crest(clan), '', clanName) : '',
  ]);
  const best = p.top_achievement;
  const recent = array(p.recent_activity ?? p.recent_finishes)[0];
  const levels = array(p.difficulties).filter((entry) => entry.difficulty).slice(0, 8);
  const status = p.online === true ? 'Онлайн' : p.online === false ? 'Офлайн' : 'Статус неизвестен';
  const supporter = array(p.badges).some((entry) => /supporter/i.test(entry?.type ?? entry?.name ?? entry));
  return screen(`profile${clan ? '' : ' profileSolo'}`, `<div class="pane person">
    <div class="brand">ETERNAL-GORES</div>
    <div class="profileIdentity">
      <div class="portrait">${portrait}${supporter ? `<i title="Supporter">${icon('Star')}</i>` : ''}</div>
      <div class="nickname">${esc(p.username)}</div>
      <div class="status ${p.online == null ? 'unknown' : p.online ? 'online' : ''}"><i></i>${status}</div>
      ${clan ? `<div class="profileClan"><div class="clan-logo">${emblem}</div><div><div class="caption">Клан</div><b class="truncate">${esc(clanName)}</b></div></div>` : ''}
    </div>
    <div class="wallet"><div><span>Очки</span><b data-fit>${num(p.points)}</b></div>
    <div><span>EPoints</span><b data-fit>${num(p.epoints)}</b></div></div>
  </div>
  <div class="pane profileMetric rank">${art.rank}<div><div class="caption">Общий рейтинг</div><b data-fit>${rank(p.rank)}</b></div></div>
  <div class="pane profileMetric maps">${art.maps}<div><div class="caption">Пройдено карт</div><b data-fit>${num(p.maps_completed)}</b></div></div>
  <div class="pane lane best"><div><div class="caption">Лучший финиш</div><b>${esc(mapName(best) ?? 'Нет финишей')}</b>
    ${best ? `<div class="sub" data-fit>${time(best.time_ms)} <em>·</em> ${rank(best.rank)}</div>` : ''}</div><i>${art.best}</i></div>
  <div class="pane lane last"><i>${icon('Flag')}</i><div><div class="caption">Последний финиш</div><b>${esc(mapName(recent) ?? 'Нет финишей')}</b>
    ${recent ? `<div class="sub" data-fit>${time(recent.time_ms)}${recent.rank > 0 ? ` · ${rank(recent.rank)}` : ''}</div>` : ''}</div></div>
  <div class="pane lane hours"><i>${icon('Clock')}</i><div><div class="caption">Время в игре</div><b data-fit>${duration(playtime(p))}</b></div></div>
  <div class="pane progress"><div class="capLine"><div class="caption">Прогресс</div>${icon('ChartNoAxesColumn')}</div>
    ${levels.length ? `<div class="profileLevels">${levels.map((entry) => `<div class="profileLevel">
      <div class="level"><span class="truncate">${esc(entry.difficulty)}</span><strong data-fit>${num(entry.completed)} <small>/ ${num(entry.total)}</small></strong></div>
      <div class="track"><div style="width:${percent(entry.completed, entry.total)}%"></div></div>
    </div>`).join('')}</div>` : '<span class="muted profileNoLevels">Нет данных</span>'}</div>`, banner(p));
}

async function playerName(p, load) {
  return `${await photo(load, avatar(p), 'tiny', p.username)}<span class="truncate">${esc(p.username)}</span>`;
}

async function progress(p, load) {
  const levels = array(p.difficulties);
  const total = levels.reduce((sum, entry) => sum + (numeric(entry.total) ? entry.total : 0), 0);
  const pct = percent(p.maps_completed, total);
  const body = `<div class="pane gauge">${badge('Target', 'Прогресс')}
  <div class="ring" style="--pct:${pct}%"><div><b>${total && numeric(p.maps_completed) ? `${Math.round(pct)}%` : '—'}</b><span>пройдено</span></div></div>
  <strong data-fit>${num(p.maps_completed)} <em>/ ${levels.length ? num(total) : '—'}</em></strong><div class="muted">карт всех сложностей</div>
  <div class="who">${await playerName(p, load)}</div></div>`;
  const skills = levels.slice(0, 8).map((entry, index) => {
    const color = colors[index];
    return `<div class="pane skill" style="--c:${color}"><div><strong><i></i><span class="truncate">${esc(entry.difficulty)}</span></strong>
    <span class="skillCount" data-fit>${num(entry.completed)}<em> / ${num(entry.total)}</em></span></div>${meter(entry.completed, entry.total, color)}</div>`;
  }).join('');
  return screen('progressPage', body + (skills || empty('Нет данных о сложностях')), banner(p));
}

async function compare(one, two, load) {
  async function duelist(p, accent) {
    return `<div class="pane duelist" style="--accent:${accent}"><div class="brand">ETERNAL-GORES</div>
    ${await photo(load, avatar(p), 'cmpAvatar', p.username)}<b>${esc(p.username)}</b><div class="muted">${esc(p.clan?.tag)}</div>
    <div class="rankmedal">${icon('Trophy')} <span data-fit>${rank(p.rank)}</span></div></div>`;
  }
  const [left, right] = await Promise.all([duelist(one, '#bfdcff'), duelist(two, '#e1caff')]);
  const fields = [
    ['Очки', 'points', num], ['EPoints', 'epoints', num], ['Карты', 'maps_completed', num],
    ['В игре', 'playtime_ms', (n) => numeric(n) ? `${num(Math.floor(n / 3600000))} ч` : '—'],
    ['Серия дней', 'streak', num],
  ];
  const rows = fields.map(([label, key, format]) => {
    const value = (p) => key === 'streak' ? p.streak?.current : key === 'playtime_ms' ? playtime(p) : p[key];
    const a = value(one);
    const b = value(two);
    const max = Math.max(a ?? 0, b ?? 0, 1);
    return `<div class="duelRow"><div class="duelValues"><strong data-fit>${format(a)}</strong><span>${label}</span><strong data-fit>${format(b)}</strong></div>
    <div class="halves">${meter(a, max, '#c4deff')}${meter(b, max, '#e1caff')}</div></div>`;
  }).join('');
  return screen('comparePage', `${left}<div class="pane versus"><div class="vs">VS</div>${rows}</div>${right}`, banner(one), 'duel', banner(two));
}

async function finishes(p, items, load) {
  const rows = await Promise.all(items.slice(0, 4).map(async (entry, index) =>
    `<div class="run"><span class="runNumber">${index + 1}</span>
     <div class="runMap">${await photo(load, thumb(entry), 'thumb', entry.name)}
     <div class="runName"><strong>${esc(mapName(entry))}</strong>
     <small>${esc(entry.difficulty)} · ${entry.team ? 'Команда' : 'Личный'}</small></div></div>
     <span class="date">${date(entry.finished_at)}</span><strong class="mono" data-fit>${time(entry.time_ms)}</strong>
     <div class="ranktag" data-fit>${rank(entry.rank)}</div></div>`));
  return screen('finishPage', head('Flag', 'Финиши по картам', await playerName(p, load)) +
    (rows.length ? `<div class="pane runList"><div class="run runLabels"><span>№</span><span>Карта</span>
     <span>Дата</span><span>Время</span><span>Место</span></div>${rows.join('')}</div>` : empty('Нет финишей')), banner(p));
}

const modes = { points: 'Очки', epoints: 'EPoints', weekly: 'За неделю', total: 'Общий зачёт' };
const plurals = new Intl.PluralRules('ru');

async function leaderboard(model, items, load) {
  const isClan = model.view === 'clans';
  const label = modes[model.mode] || modes[isClan ? 'total' : 'points'];
  const name = (entry) => isClan ? entry.name : entry.username;
  const winners = model.page <= 1 || model.page == null ? items.slice(0, 3) : [];
  const podium = await Promise.all(winners.map(async (entry, i) => {
    const unit = !isClan && model.mode === 'epoints' ? 'EPoints'
      : ({ one: 'очко', few: 'очка', many: 'очков' })[plurals.select(entry.points)] || 'очков';
    const picture = await photo(load, isClan ? crest(entry) : avatar(entry),
      `winnerPhoto${isClan && crest(entry) ? ' wide' : ''}`, name(entry));
    return `<div class="pane winner w${i + 1}"><div class="medal">${icon(i ? 'Medal' : 'Crown')} <span data-fit>${rank(entry.rank)}</span></div>
    ${picture}<b>${esc(name(entry))}</b><div class="score"><span data-fit>${num(entry.points)}</span> <small>${unit}</small></div></div>`;
  }));
  const rows = items.slice(winners.length, 6).map((entry) => `<div><span>${rank(entry.rank)}</span>
    <strong>${esc(name(entry))}</strong><span>${esc(isClan ? entry.tag : entry.clan?.tag ?? entry.clan_tag)}</span>
    <span class="tableCount"><span data-fit>${num(isClan ? entry.members : entry.maps_completed)}</span> ${icon(isClan ? 'Users' : 'Flag')}</span>
    <strong data-fit>${num(entry.points)}</strong></div>`).join('');
  const lower = rows ? `<div class="pane lower"><div class="rankLabels"><span>Место</span>
    <span>${isClan ? 'Клан' : 'Игрок'}</span><span>${isClan ? 'Тег' : 'Клан'}</span>
    <span>${isClan ? 'Участники' : 'Карты'}</span><span>${model.mode === 'epoints' ? 'EPoints' : 'Очки'}</span></div>${rows}</div>` : '';
  return screen(`topPage${winners.length ? '' : ' tableOnly'}`,
    head('Trophy', isClan ? 'Топ кланов' : 'Топ игроков', label) + podium.join('') + lower +
    (items.length ? '' : empty('Нет участников')), model.background, 'podium');
}

function mapInfo(model) {
  const daily = model.view === 'daily';
  const map = model.map;
  const viewLabel = daily ? `Карта дня · ${date(model.date)}` : `Карта ${rank(map?.id)}`;
  if (!map) return screen('mapPage', `<div class="mapTitle">${badge('Sun', viewLabel)}<h1>Карта дня не назначена</h1></div>
    <div class="mapBrand">ETERNAL-GORES</div>`, model.background, 'land');
  const starCount = ['Mods', 'Jet', 'Solo'].includes(map.difficulty) ? 5 : 3;
  const stars = Array.from({ length: starCount }, (_, index) =>
    `<i class="${index < map.stars ? 'lit' : ''}">${icon('Star')}</i>`).join('');
  const end = !daily || model.record ? metric('Timer', 'Рекорд карты', time(model.record?.time_ms))
    : metric('CalendarDays', 'Дата выхода', date(map.released_at));
  return screen('mapPage', `<div class="mapTitle"><div>${badge(daily ? 'Sun' : 'Map', viewLabel)}</div>
    <h1>${esc(map.name)}</h1><div class="auth">Автор · ${esc(map.author)}</div><div class="stars">${stars}</div></div>
    <div class="mapBrand">ETERNAL-GORES</div><div class="strip">${metric('Mountain', 'Сложность', esc(map.difficulty), false)}
    ${metric('Star', 'Награда', numeric(map.points) ? '+' + num(map.points) : '—')}
    ${metric('Flag', 'Финиши', num(map.finishes))}${end}</div>`, thumb(map), 'land');
}

const capacity = (c) => `${num(c.member_count)} / ${num(c.max_members)}`;
const roles = { owner: 'Владелец', officer: 'Офицер', admin: 'Администратор', member: 'Участник' };

async function clanCard(c, list, load) {
  const [emblem, owner] = await Promise.all([
    photo(load, crest(c), 'clanEmblem', c.name),
    photo(load, c.owner_avatar_url, 'tiny', c.owner_username),
  ]);
  const description = pick(c.descriptions?.ru, c.descriptions?.en, c.descriptions?.de, c.description);
  const facts = [
    ['Общий рейтинг', rank(c.rank)], ['Участники', capacity(c)],
    ['Очки', num(c.total_points)], ['Финиши', num(c.total_finishes)],
  ].map(([label, value]) => `<div><span>${label}</span><strong data-fit>${value}</strong></div>`).join('');
  const members = list.slice(0, 7).map((entry) =>
    `<li><strong>${esc(entry.username)}</strong>${entry.role === 'owner' ? '<span>Владелец</span>' : ''}<b>${num(entry.points)}</b></li>`).join('');
  return screen('clanPage', `<div class="pane clanSummary">
    <div class="clanIdentity">${emblem}<div>${badge('Shield', 'Клан')}<h1>${esc(c.name ?? c.tag)}</h1></div></div>
    <p>${esc(description || 'Описание отсутствует')}</p>
    <div class="clanOwner">${owner}<div><span>Владелец</span><strong>${esc(c.owner_username)}</strong></div></div>
    <div class="clanFacts">${facts}</div></div>
    <div class="pane clanRoster"><div class="clanRosterTitle">${badge('Users', 'Состав клана')}<small>Очки</small></div>
    <ul>${members || '<li>Нет данных о составе</li>'}</ul></div>`, clanBanner(c), 'clan');
}

function members(c, list, model) {
  const offset = (Math.max(1, model.page || 1) - 1) * 7;
  const rows = list.slice(0, 7).map((entry, index) =>
    `<div class="member${entry.role === 'owner' ? ' ownerRow' : ''}"><span>${offset + index + 1}</span>
    <strong>${esc(entry.username)}</strong><span>${esc(Object.hasOwn(roles, entry.role) ? roles[entry.role] : entry.role)}</span>
    <span data-fit>${num(entry.total_finishes)}</span><strong data-fit>${num(entry.points)}</strong></div>`).join('');
  const points = model.sort == null || model.sort === 'points' ? 'Очки ↓' : 'Очки';
  return screen('membersPage', head('Users', esc(c.name ?? c.tag), `Состав · ${capacity(c)}`) +
    `<div class="pane memberList"><div class="member cols"><span>№</span><span>Игрок</span><span>Роль</span>
     <span>Финиши</span><span>${points}</span></div>${rows || '<div class="empty">Нет участников</div>'}</div>`, clanBanner(c), 'clan');
}

const regions = { 'eu:ru': 'Россия', 'eu:de': 'Германия', 'na:us': 'США' };
const regionName = (key) => Object.hasOwn(regions, key) ? regions[key] : key;

function servers(model, list) {
  const online = model.online ?? list.reduce((count, item) => count + (numeric(item.online) ? item.online : 0), 0);
  const rows = list.slice(0, 5).map((item) => {
    const id = typeof item.name === 'string' ? item.name.match(/#\d+/)?.[0] : '';
    const where = [regionName(item.location), id].filter(Boolean).join(' · ');
    return `<div class="server"><div><strong>${esc(typeof item.map === 'object' ? item.map?.name : item.map)}</strong>
      <small>${esc(where || item.name)}</small></div><div class="srvbar">${meter(item.online, item.max_players, '#9af2e3')}</div>
      <span data-fit>${num(item.online)} <em>/ ${num(item.max_players)}</em></span></div>`;
  }).join('');
  return screen('serversPage', `<div class="pane live"><div class="brand">ETERNAL-GORES</div>${icon('Radio')}
    <h2 data-fit>${num(online)}</h2><span>Игроков онлайн</span><div class="livefoot">
    <span>Регион <strong class="truncate">${esc(regionName(model.region) || 'Все')}</strong></span>
    <span>Серверов <strong data-fit>${num(model.total ?? list.length)}</strong></span></div></div>
    <div class="pane serverList"><div class="serverHeading">${icon('Server')}<strong>Серверы</strong><span>По числу игроков</span></div>
    ${rows || '<div class="empty">Нет серверов</div>'}</div>`, model.background, 'podium');
}

const cardCss = `
.photoFallback{display:grid;place-items:center;flex:none;background:linear-gradient(140deg,#6a6a6a,#232323);color:#fff;font-weight:800}
.portrait .photoFallback,.clan-logo .photoFallback{width:100%;height:100%;border-radius:inherit}
.portrait .photoFallback,.cmpAvatar.photoFallback{font-size:4cqw}
.clanEmblem.photoFallback,.thumb.photoFallback{font-size:2.5cqw}
.status.online i{background:#99eac0;box-shadow:0 0 .8cqw #91ffbca6}
.status.unknown i{background:#b4bdce;box-shadow:0 0 .8cqw #b4bdce80}
.nickname,.duelist b,.duelist .muted,.winner b,.lane b,.runName strong,.server strong,
.server small,.clanIdentity h1,.clanOwner strong,.clanRoster li strong,.member strong,
.lower strong,.lower span,.truncate,.auth,.tile b{max-width:100%;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.lane>div:first-child,.lane.hours>div,.lane.last>div,.clanIdentity>div,.clanOwner>div,
.headband .minor,.mapTitle,.who{min-width:0}
.headband .minor{max-width:50%;flex:none}
.clanRoster li b,.clanRoster li span{flex:none}
.clanSummary p,.mapTitle h1{display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:2;overflow:hidden;overflow-wrap:anywhere}
.mapTitle{right:4cqw}
.mapTitle .auth{align-self:stretch}
#card .empty{color:#d2d3e2;justify-content:center;text-align:center;padding:1.75cqw}
#card .pane.empty{grid-column:1/-1}
#card.progressPage .pane.empty{grid-column:2/-1}
#card.topPage.tableOnly{grid-template-rows:7.55cqw 1fr}
#card .run{font-weight:650}
`;
const pageCss = `
*{box-sizing:border-box}
body{margin:0;min-height:100svh;display:grid;place-items:center;font-family:Jakarta,'Segoe UI',sans-serif;color:white}
main{width:min(980px,100%);container-type:inline-size}
#preview{padding:2cqw}
`;
const encodedFonts = font('jakarta', 'Jakarta', '200 800') + font('jet', 'Jet', '100 800');

const readyScript = `
const revision = 1;
function fallback(right) {
  const canvas = document.createElement('canvas');
  canvas.width = 480;
  canvas.height = 260;
  const ctx = canvas.getContext('2d');
  const wash = ctx.createLinearGradient(0, 0, canvas.width, canvas.height);
  const palette = right ? ['#555555', '#363636', '#191919'] : ['#636363', '#383838', '#191919'];
  wash.addColorStop(0, palette[0]);
  wash.addColorStop(.55, palette[1]);
  wash.addColorStop(1, palette[2]);
  ctx.fillStyle = wash;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  if (mode === 'guide') {
    for (let band = 0; band < 8; band++) {
      ctx.fillStyle = band % 2 ? '#ffffff0e' : '#10101020';
      ctx.beginPath();
      ctx.moveTo(band * 87 - 260, canvas.height);
      ctx.lineTo(band * 87 + 58, 0);
      ctx.lineTo(band * 87 + 108, 0);
      ctx.lineTo(band * 87 - 171, canvas.height);
      ctx.fill();
    }
  }
  return canvas.toDataURL();
}
async function backgroundData(url, right) {
  if (url) {
    const img = new Image();
    img.src = url;
    try { await img.decode(); return url; } catch {}
  }
  return fallback(right);
}
function fitCardValues() {
  for (const element of document.querySelectorAll('#card [data-fit], .lower>div:not(.rankLabels)>span:first-child')) {
    const available = element.clientWidth;
    if (available < 2) continue;
    const range = document.createRange();
    range.selectNodeContents(element);
    for (let pass = 0; pass < 3; pass++) {
      const width = range.getBoundingClientRect().width;
      if (width <= available) break;
      const fontSize = parseFloat(getComputedStyle(element).fontSize);
      element.style.fontSize = (fontSize * (available - 1) / width) + 'px';
    }
  }
}
(async () => {
  try {
    await Promise.all([
      document.fonts.ready,
      ...[...document.images].map((image) => image.decode().catch(() => { image.style.visibility = 'hidden'; })),
      backgroundData(assets[key], false).then((url) => { assets[key] = url; }),
      mode === 'duel' && backgroundData(assets['second-banner'], true).then((url) => { assets['second-banner'] = url; }),
    ]);
    fitCardValues();
    await drawGlass(key, mode, revision);
  } catch {
    document.getElementById('optics').hidden = true;
  } finally {
    window.readyView = true;
  }
})();
`;

export async function cardHtml(model, image) {
  const pending = new Map();
  function load(url) {
    if (!url || typeof url !== 'string') return Promise.resolve('');
    if (!pending.has(url)) {
      pending.set(url, Promise.resolve().then(() => image(url)).then(safeData).catch(() => ''));
    }
    return pending.get(url);
  }
  const player = model.player || {};
  const clan = model.clan || {};
  const items = array(model.items);
  let view;
  switch (model.view) {
    case 'profile': case 'profile-solo': view = await profile(player, load, model.view === 'profile-solo'); break;
    case 'progress': view = await progress(player, load); break;
    case 'compare': view = await compare(player, model.other || {}, load); break;
    case 'finishes': case 'finishes2': view = await finishes(player, items, load); break;
    case 'points': case 'clans': view = await leaderboard(model, items, load); break;
    case 'map': case 'daily': view = mapInfo(model); break;
    case 'clan': view = await clanCard(clan, items, load); break;
    case 'members': view = members(clan, items, model); break;
    case 'servers': view = servers(model, items); break;
    case 'help': view = screen('helpPage', guide(model, esc, icon), undefined, 'guide'); break;
    case 'home': case 'stats': case 'records': case 'clan-stats': case 'clan-history': case 'clan-activity':
      view = await dashboard(model, { array, badge, banner, clanBanner, date, esc, icon, load, num, photo, rank, thumb, time });
      break;
    default: throw new RangeError('Неизвестный вид карточки');
  }
  const [background, second] = await Promise.all([load(view.background), load(view.second)]);
  const key = model.view === 'daily' ? 'daily' : 'background';
  const assets = { [key]: background, 'second-banner': second };
  return `<!doctype html><html lang="ru"><head><meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data:; font-src data:">
  <title>Eternal Gores</title><style>${encodedFonts}${pageCss}${styles}${cardCss}${presentationCss}${model.view === 'help' ? guideCss : ''}${view.css.startsWith('dashPage ') ? dashboardCss : ''}</style></head>
  <body><main><div id="preview"><div id="card" class="${view.css}">
  <canvas id="optics" aria-hidden="true"></canvas>${art.defs}${view.body}</div></div></main>
  <script>const assets = ${JSON.stringify(assets)}; const key = ${JSON.stringify(key)}; const mode = ${JSON.stringify(view.mode)};
  ${lens}\n${readyScript}</script></body></html>\n<!--\n${licenses}\n-->`;
}
