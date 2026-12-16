// Offline end-to-end rendering check. No Discord client, API or .env needed.
import assert from 'node:assert/strict';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';
import { cardHtml } from '../src/cards/template.js';
import { guide } from '../src/discord/commands.js';
import { createRenderer } from '../src/render.js';

const player = {
  id: 1, username: 'Тестовый игрок', points: 320, epoints: 10, maps_completed: 8,
  rank: 100, online: null, playtime: { time_ms: 7240000 },
  avatar_url: 'assets/avatar.webp', banner_url: 'assets/banner.webp',
  clan: { id: 1, tag: 'EG', logo_url: 'assets/clan.webp' },
  difficulties: ['Easy', 'Main', 'Hard', 'Insane', 'Extreme', 'Jet', 'Solo', 'Mods']
    .map(difficulty => ({ difficulty, completed: 1, total: 10 })),
};
const other = { ...player, id: 2, username: 'Другой игрок', clan: null, avatar_url: 'data/player2.webp', banner_url: 'data/player2.webp' };
player.recent_finishes = [{ name: 'Последняя карта', time_ms: 82010, rank: 6 }];
player.top_achievement = { name: 'Личный рекорд', time_ms: 8610, rank: 3 };
const map = { id: 1, name: 'Карта', author: 'Автор', difficulty: 'Easy', stars: 2, points: 5, finishes: 0, thumb_url: 'data/daily.webp' };
const clan = {
  id: 1, name: 'Пример', owner_username: player.username, member_count: 7, max_members: 10,
  logo_url: 'assets/clan.webp', banner_url: 'assets/clan-banner.webp',
};
const items = Array.from({ length: 7 }, (_, index) => ({
  ...player, ...map, id: index + 1, rank: index + 1, role: index ? 'member' : 'owner',
  time_ms: 82010, finished_at: '2026-10-12', tag: 'EG', members: 2,
  map: map.name, location: 'eu:ru', online: 2, max_players: 64,
}));
const cases = [
  guide,
  { view: 'profile', player }, { view: 'profile', player: other },
  { view: 'progress', player }, { view: 'compare', player, other },
  { view: 'finishes', player, items: items.slice(0, 4) },
  { view: 'finishes', page: 2, player, items: [] },
  { view: 'points', mode: 'epoints', items: items.slice(0, 6) },
  { view: 'clans', mode: 'weekly', items: items.slice(0, 6) },
  { view: 'map', map, record: null }, { view: 'daily', map, date: '2026-10-12' },
  { view: 'clan', clan, items }, { view: 'members', clan, items, sort: 'points' },
  { view: 'servers', items: items.slice(0, 5), total: 7, online: 14 },
  { view: 'home', daily: { map, date: '2026-10-12' }, latestMaps: [map], online: 14, total: 7 },
  { view: 'stats', player, history: [{ date: '2026-10-11', points: 2 }, { date: '2026-10-12', points: 5 }],
    period: '2026-10-11 — 2026-10-12', delta: 5, partners: [{ username: other.username, finishes: 3 }] },
  { view: 'records', map, mode: 'team', items: items.slice(0, 4).map(item => ({ ...item, players: [player, other] })) },
  { view: 'clan-stats', clan, stats: { total_points: 320, points_gained_this_week: 32, top_members: items } },
  { view: 'clan-history', clan, items: [{ title: 'Вступление', description: player.username, date: '2026-10-12' }] },
  { view: 'clan-activity', clan, items: [] },
];

let browser;
const fixtureRoot = process.env.CARD_FIXTURES ?? fileURLToPath(new URL('../docs/mockups/', import.meta.url));
const missing = new Set();
const renderer = createRenderer({
  image: async (url) => {
    const data = await readFile(join(fixtureRoot, url)).catch(error => {
      missing.add(url);
      throw error;
    });
    return `data:image/webp;base64,${data.toString('base64')}`;
  },
  launch: async (options) => {
    browser = await chromium.launch(options);
    return browser;
  },
});
try {
  const output = process.argv[2];
  if (output) await mkdir(output, { recursive: true });
  for (const model of cases) {
    const png = await renderer.render({ page: 1, ...model });
    assert.ok(Buffer.isBuffer(png) && png.length > 10_000 && png.length < 10 * 1024 ** 2);
    assert.equal(png.toString('hex', 0, 8), '89504e470d0a1a0a');
    assert.ok(png.readUInt32BE(16) >= 1800 && png.readUInt32BE(20) >= 1000);
    if (output) {
      const variant = model.view === 'profile' && !model.player.clan ? '-solo' : model.page ? `-${model.page}` : '';
      await writeFile(join(output, `${model.view}${variant}.png`), png);
    }
    console.log(model.view, png.length, 'bytes');
  }
  assert.deepEqual([...missing], [], 'Missing offline test images');
  const page = await browser.newPage({ viewport: { width: 980, height: 600 }, offline: true });
  try {
    await page.setContent(await cardHtml({ view: 'compare', player, other }, async () => ''));
    await page.waitForFunction(() => window.readyView === true);
    const bounds = await page.locator('.vs').evaluate((element) => {
      const style = getComputedStyle(element);
      const context = document.createElement('canvas').getContext('2d');
      context.font = `${style.fontStyle} ${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
      context.letterSpacing = style.letterSpacing;
      const ink = context.measureText(element.textContent);
      const box = element.getBoundingClientRect();
      const padding = parseFloat(style.paddingLeft);
      return { inkLeft: padding - ink.actualBoundingBoxLeft, inkRight: padding + ink.actualBoundingBoxRight, width: box.width };
    });
    assert.ok(bounds.inkLeft >= 0 && bounds.inkRight <= bounds.width, JSON.stringify(bounds));
  } finally {
    await page.close();
  }
} finally {
  await renderer.close();
}
