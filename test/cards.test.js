import assert from 'node:assert/strict';
import test from 'node:test';
import { cardHtml } from '../src/cards/template.js';

const noImage = async () => '';

test('all card layouts tolerate missing fields and expose their readiness signal', async () => {
  const views = {
    profile: 'profile profileSolo', 'profile-solo': 'profile profileSolo',
    progress: 'progressPage', compare: 'comparePage', finishes: 'finishPage',
    finishes2: 'finishPage', points: 'topPage tableOnly', clans: 'topPage tableOnly',
    map: 'mapPage', daily: 'mapPage', clan: 'clanPage', members: 'membersPage',
    servers: 'serversPage', home: 'dashPage homeDash', stats: 'dashPage statsDash',
    records: 'dashPage tableDash', 'clan-stats': 'dashPage statsDash clanDash',
    'clan-history': 'dashPage tableDash timelineDash', 'clan-activity': 'dashPage tableDash timelineDash',
  };
  for (const [view, css] of Object.entries(views)) {
    const html = await cardHtml({ view }, noImage);
    assert.ok(html.includes(`id="card" class="${css}"`), view);
    assert.ok(html.includes('window.readyView = true'), view);
    assert.doesNotMatch(html, />NaN<|>undefined</);
  }
});

test('profile uses live data, escapes display names and rejects unsafe media output', async () => {
  const urls = [];
  const html = await cardHtml({
    view: 'profile',
    player: {
      username: '"><script>evil()</script>',
      avatar_url: '/dynamic.webp',
      clan: { tag: 'Live Clan' },
      points: 549,
      top_achievement: { name: 'Live Map', time_ms: 61302, rank: 6 },
    },
  }, async (url) => {
    urls.push(url);
    return 'data:image/svg+xml,<svg onload="evil()">';
  });
  assert.deepEqual(urls, ['/dynamic.webp']);
  assert.match(html, /&quot;&gt;&lt;script&gt;evil\(\)&lt;\/script&gt;/);
  assert.match(html, />Live Clan<|>Live Map</);
  assert.match(html, /01:01\.302/);
  assert.doesNotMatch(html, /<script>evil\(\)|data:image\/svg\+xml|profile profileSolo|RoflikBEST/);
});

test('later leaderboard pages display the real ranks in rows without medals', async () => {
  const model = { view: 'points', items: [{ username: 'Лидер', rank: 7, points: 82 }] };
  const first = await cardHtml({ ...model, page: 1 }, noImage);
  const later = await cardHtml({ ...model, page: 2 }, noImage);
  assert.match(first, /class="pane winner w1"/);
  assert.match(later, /<span>#7<\/span>/);
  assert.match(later, /<span>Место<\/span>.*\s+.*<span>Игрок<\/span>/);
  assert.doesNotMatch(later, /class="medal"/);
});

test('finish table labels the data and numbers replay references by row on every page', async () => {
  const html = await cardHtml({
    view: 'finishes', page: 2,
    items: [{ name: 'Первая карта' }, { name: 'Вторая карта', replay_path: '/demo' }],
  }, noImage);
  for (const label of ['Карта', 'Дата', 'Время', 'Место']) assert.ok(html.includes(`<span>${label}</span>`));
  assert.deepEqual([...html.matchAll(/class="runNumber">(\d+)</g)].map((match) => match[1]), ['1', '2']);
  assert.doesNotMatch(html, /class="pane run"/);
});

test('stats distinguishes points gained over the available period from the points balance', async () => {
  const html = await cardHtml({
    view: 'stats', player: { username: 'Игрок', points: 400 }, delta: 9,
    history: [{ date: '2026-10-12', points: 3 }, { date: '2026-10-13', points: 9 }],
    partners: [{ username: 'Напарник', finishes: 4 }], period: '2026-10-12 — 2026-10-13',
  }, noImage);
  assert.match(html, /Накопленные очки за период/);
  assert.match(html, /Всего у игрока<\/span><strong>400/);
  assert.match(html, /Набрано за период<\/span><strong>\+9/);
  assert.match(html, /<polyline points="14\.00,112\.00 586\.00,12\.00"/);
  assert.match(html, />Напарник<\/strong><span>4/);
});

test('records list the named team and home indicates an unavailable feed', async () => {
  const records = await cardHtml({
    view: 'records', mode: 'team', map: { name: 'Карта' },
    items: [{ rank: 1, players: [{ username: '<Один>' }, { username: 'Два' }], time_ms: 10_400 }],
  }, noImage);
  assert.match(records, /Командные рекорды/);
  assert.match(records, /&lt;Один&gt;, Два/);
  assert.match(records, /00:10\.400/);
  const home = await cardHtml({ view: 'home', online: 0, total: 0, unavailable: ['home'] }, noImage);
  assert.match(home, /Игроки онлайн<\/span><strong>0/);
  assert.match(home, /Лента пока недоступна/);
  assert.match(home, /\/set · Выбрать игрока/);
  const personalized = await cardHtml({
    view: 'home', player: { username: 'Ник', rank: 5, points: 400, weekly_points: 12 },
  }, noImage);
  assert.match(personalized, /Ник<\/strong><small>#5 · 400 очков · \+12 за неделю/);
});
