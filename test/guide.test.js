import assert from 'node:assert/strict';
import test from 'node:test';
import { cardHtml } from '../src/cards/template.js';

test('карточка справки показывает команды, алиас и пример без запроса изображений', async () => {
  const usages = [
    '/help', '/set', '/profile', '/player', '/progress', '/finishes', '/compare', '/clan info',
    '/clan members', '/top players', '/top clans', '/map', '/daily', '/servers', '/home', '/stats', '/records',
    '/clan stats', '/clan history', '/clan activity', '/subscribe', '/subscriptions', '/unsubscribe',
  ];
  const html = await cardHtml({
    view: 'help',
    commands: usages.map((usage) => ({ usage, description: '<Описание>' })),
    example: '/profile player:RoflikBEST',
    nicknameExample: '/set nickname:RoflikBEST',
  }, () => assert.fail('Карточка справки не загружает изображения'));
  assert.match(html, /class="helpPage"/);
  assert.match(html, /<h1>Команды<\/h1>/);
  for (const usage of usages) assert.ok(html.includes(`>${usage}<`), usage);
  assert.match(html, /<code>\/profile<\/code><small>\/player<\/small>/);
  assert.match(html, /&lt;Описание&gt;/);
  assert.match(html, /<code>#ID<\/code>/);
  assert.match(html, /<code>\/profile player:RoflikBEST<\/code>/);
  assert.match(html, /<code>\/set nickname:RoflikBEST<\/code>.*<code>\/profile<\/code>/);
  assert.match(html, /<code>\/compare opponent:ник<\/code>/);
  assert.match(html, /Требуется право «Управление сервером»/);
});

test('карточка справки сохраняет примеры при отсутствии списка команд', async () => {
  const html = await cardHtml({ view: 'help' });
  assert.match(html, /<h1>Команды<\/h1>/);
  assert.match(html, /<code>\/set nickname:RoflikBEST<\/code>/);
  assert.match(html, /<code>\/profile player:RoflikBEST<\/code>/);
  assert.doesNotMatch(html, /class="helpShortcut"|class="helpPermission"/);
});
