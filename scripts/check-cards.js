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

// Measure the actual browser layout, including states where the API has no
// images, long names, or a full last page. No screenshots needed for this pass.
const longName = 'Жёлтый маяк • Longname'.repeat(3);
const longPlayer = {
  ...player, username: longName, rank: 12845, points: 112345, maps_completed: 1234,
  clan: { ...player.clan, name: longName }, top_achievement: { ...player.top_achievement, name: longName },
};
const longMap = { ...map, name: longName, author: longName };
const longClan = { ...clan, name: longName, owner_username: longName, description: longName.repeat(3) };
const fullPage = items.map(item => ({
  ...item, name: longName, username: longName, map: longName, title: longName,
  date: item.finished_at, description: longName, points: 123456, total_finishes: 12345,
}));
const edgeCases = [
  { view: 'profile', player: longPlayer },
  { view: 'profile', player: { ...other, online: false, difficulties: [] } },
  { view: 'progress', player: { ...longPlayer, difficulties: [] } },
  { view: 'compare', player: longPlayer, other },
  { view: 'finishes', player: longPlayer, items: fullPage },
  { view: 'clans', page: 2, items: fullPage },
  { view: 'points', items: fullPage },
  { view: 'points', items: [] },
  { view: 'map', map: longMap, record: { time_ms: 7385817 } },
  { view: 'daily', map: null },
  { view: 'clan', clan: longClan, items: fullPage },
  { view: 'members', clan: longClan, items: fullPage },
  { view: 'servers', items: fullPage },
  { view: 'home', daily: { map: longMap }, player: longPlayer, news: fullPage, activity: fullPage,
    popularMaps: fullPage, latestMaps: fullPage, online: 1050, total: 123 },
  { view: 'stats', player: longPlayer, history: [], partners: fullPage },
  { view: 'records', map: longMap, mode: 'team', items: fullPage.slice(0, 1) },
  { view: 'clan-stats', clan: longClan, stats: { top_members: fullPage } },
  { view: 'clan-activity', page: 2, clan: longClan, items: fullPage },
  { view: 'clan-history', clan: longClan, items: fullPage },
];

async function checkGeometry(browser) {
  const page = await browser.newPage({ viewport: { width: 980, height: 600 }, offline: true });
  const failures = [];
  try {
    for (const model of [...cases, ...edgeCases]) {
      // Start with a new Window so readyView cannot leak between cards.
      await page.goto('about:blank');
      await page.setContent(await cardHtml(model, async () => ''));
      await page.waitForFunction(() => window.readyView === true, undefined, { timeout: 6000 });
      const issues = await page.evaluate((levelCount) => {
        const card = document.querySelector('#card');
        const bounds = card.getBoundingClientRect();
        const problems = [];
        if (card.querySelector('#optics').hidden) problems.push('Failed to draw glass');
        for (const pane of card.querySelectorAll('.pane')) {
          const box = pane.getBoundingClientRect();
          if (box.left < bounds.left || box.right > bounds.right || box.top < bounds.top || box.bottom > bounds.bottom ||
              !box.width || !box.height) problems.push(pane.className + ' outside card');
          if (pane.scrollHeight > pane.clientHeight + 1 || pane.scrollWidth > pane.clientWidth + 1) {
            problems.push(pane.className + ' overflow ' + [pane.scrollWidth - pane.clientWidth, pane.scrollHeight - pane.clientHeight]);
          }
          // A neutral CSS gradient can still hide the banner.
          const style = getComputedStyle(pane);
          if (style.backgroundColor !== 'rgba(0, 0, 0, 0)' || style.backgroundImage !== 'none') {
            problems.push(pane.className + ' has a CSS fill');
          }
        }
        if (card.classList.contains('profile')) {
          const box = selector => card.querySelector(selector).getBoundingClientRect();
          const progress = box('.progress');
          const person = box('.person');
          const rank = box('.rank');
          const maps = box('.maps');
          const best = box('.best');
          if (Math.abs(progress.top - person.top) > 1 || Math.abs(progress.bottom - person.bottom) > 1 ||
              best.top < Math.max(rank.bottom, maps.bottom) || best.right > progress.left ||
              rank.left < person.right || Math.abs(rank.height - maps.height) > 1) {
            problems.push('Misaligned profile columns');
          }
          const levels = card.querySelectorAll('.progress .level');
          if (levels.length !== levelCount) problems.push('Missing difficulty rows');
          for (const level of levels) {
            const rect = level.getBoundingClientRect();
            if (!rect.height || rect.bottom > progress.bottom || rect.top < progress.top) problems.push('Clipped difficulty');
          }
          if (card.querySelector('.profileClan') && box('.profileClan').top < box('.status').bottom) {
            problems.push('Clan overlaps status');
          }
        }
        // All columns use the same baselines, even the shorter subscription list.
        const columns = [...card.querySelectorAll('.helpGroup dl')];
        if (columns.length) {
          const first = columns[0].children;
          for (const column of columns) {
            [...column.children].forEach((row, i) => {
              for (const selector of ['dt', 'dd']) {
                const cell = row.querySelector(selector);
                const reference = first[i].querySelector(selector);
                const box = cell.getBoundingClientRect();
                const line = row.getBoundingClientRect();
                if (Math.abs(box.top - reference.getBoundingClientRect().top) > 1 ||
                    box.top <= line.top || box.bottom >= line.bottom ||
                    cell.scrollWidth > cell.clientWidth + 1 || cell.scrollHeight > cell.clientHeight + 1) {
                  problems.push('Misaligned or clipped guide cell: ' + cell.textContent);
                }
              }
            });
          }
        }
        return problems;
      }, model.player?.difficulties?.length);
      if (issues.length) failures.push({ view: model.view, edge: edgeCases.includes(model), issues });
    }
    assert.deepEqual(failures, [], 'Layout issues: ' + JSON.stringify(failures));
    console.log(cases.length + edgeCases.length, 'card layouts checked');
  } finally {
    await page.close();
  }
}

// Compare the same pixels with and without the lens. Checking CSS alone
// misses a grey overlay painted directly into the canvas.
async function checkGlass(page) {
  const banner = await page.evaluate(() => {
    const canvas = document.createElement('canvas');
    canvas.width = 480;
    canvas.height = 260;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#bf3818';
    ctx.fillRect(0, 0, 240, 260);
    ctx.fillStyle = '#15499f';
    ctx.fillRect(240, 0, 240, 260);
    return canvas.toDataURL();
  });
  await page.setContent(await cardHtml({ view: 'home', player }, async () => banner));
  await page.waitForFunction(() => window.readyView === true, undefined, { timeout: 6000 });
  const samples = await page.evaluate(async () => {
    const canvas = document.querySelector('#optics');
    const rect = canvas.getBoundingClientRect();
    const ctx = canvas.getContext('2d');
    const points = ['.homeDaily', '.homeLive'].map(selector => {
      const box = document.querySelector(selector).getBoundingClientRect();
      return [(box.left + box.width / 2 - rect.left) * canvas.width / rect.width,
        (box.top + box.height / 2 - rect.top) * canvas.height / rect.height];
    });
    const read = () => points.map(([x, y]) => [...ctx.getImageData(x, y, 1, 1).data].slice(0, 3));
    const glass = read();
    document.querySelectorAll('.pane').forEach(pane => pane.classList.remove('pane'));
    await drawGlass(key, mode, revision);
    return { glass, backdrop: read() };
  });
  for (const [i, rgb] of samples.glass.entries()) {
    const base = samples.backdrop[i];
    assert.ok(Math.max(...base) - Math.min(...base) > 30, 'Missing test banner');
    assert.ok(rgb.every((value, c) => Math.abs(value - base[c]) < 10), JSON.stringify(samples));
  }
  console.log('Glass preserves warm and cool banner colours');
}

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
  await checkGeometry(browser);
  const page = await browser.newPage({ viewport: { width: 980, height: 600 }, offline: true });
  try {
    await checkGlass(page);
    await page.goto('about:blank');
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
