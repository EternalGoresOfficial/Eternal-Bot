import assert from 'node:assert/strict';
import test from 'node:test';
import { cardHtml } from '../src/cards/template.js';

const noImage = async () => '';

test('график показывает отрицательную шкалу и заливает область до нуля', async () => {
  const html = await cardHtml({
    view: 'stats', history: [{ date: '2026-10-12', points: 10 }, { date: '2026-10-11', points: -20 }],
  }, noImage);
  assert.match(html, /<span>−20<\/span>/);
  assert.match(html, /<polygon points="14,62 14\.00,162\.00 586\.00,12\.00 586,62"/);
});

test('график с одной нулевой точкой показывает одну дату и одну отметку шкалы', async () => {
  const html = await cardHtml({ view: 'stats', history: [{ date: '2026-10-12', points: 0 }] }, noImage);
  assert.match(html, /class="dashScale dashScaleFlat"><span>0<\/span>\s*<\/div>/);
  assert.match(html, /class="dashDates dashDatesSingle"><span>12\.10\.2026<\/span>\s*<\/div>/);
});

test('рекорды карты показывают число остальных игроков отдельно от имён', async () => {
  const players = ['Первый', 'Второй', 'Третий', 'Четвёртый'].map(username => ({ username }));
  const html = await cardHtml({ view: 'records', mode: 'team', items: [{ players }] }, noImage);
  assert.match(html, /class="dashRecordName"><span>Первый, Второй<\/span><small>\+2<\/small>/);
});
