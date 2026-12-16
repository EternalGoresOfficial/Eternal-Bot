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
    servers: 'serversPage',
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
