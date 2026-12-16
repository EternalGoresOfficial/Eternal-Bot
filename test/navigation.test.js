import assert from 'node:assert/strict';
import test from 'node:test';
import { ButtonStyle, ComponentType } from 'discord.js';
import { navigation } from '../src/discord/views.js';

const prefix = 'card';
const player = { id: 1, username: 'Первый игрок', clan: { id: 3 } };
const other = { id: 2, username: 'Второй игрок' };
const clan = { id: 3, name: 'Клан' };
const map = { id: 4, name: 'Карта' };
const model = { player, other, clan, map, page: 2, hasNext: true };
const previous = { view: 'points', mode: 'points' };

function render(model, state, previous) {
  const { groups, actions, menu } = navigation(model, state, previous, prefix);
  const rows = groups.filter(group => group.length).map(group => group.map(row => row.toJSON().components));
  assert.ok(rows.flat(1).length <= 5);
  for (const row of rows.flat(1)) {
    assert.ok(row.length <= 5);
    if (row.some(component => component.type === ComponentType.StringSelect)) assert.equal(row.length, 1);
  }
  assert.deepEqual(actions, new Set(rows.flat(2).flatMap(component => {
    if (!component.custom_id) return [];
    assert.ok(component.custom_id.startsWith(`${prefix}:`));
    return [component.custom_id.slice(prefix.length + 1)];
  })));
  const layout = rows.map(group => group.map(row => row.map(component => component.custom_id?.slice(prefix.length + 1) ?? component.label)));
  return { rows, layout, menu };
}

const finishes = Array.from({ length: 4 }, (_, index) => ({
  map_id: index + 10,
  name: `Карта ${index + 1}`,
  replay_path: `/replays/${index + 1}`,
}));

const cases = [
  [{ view: 'profile', id: 1 }, [], [[['progress', 'compare-modal', 'finishes', 'clan']]]],
  [{ view: 'progress', id: 1 }, [], [[['profile', 'finishes', 'compare-modal', 'clan']]]],
  [{ view: 'compare', id: 1, otherId: 2 }, [], [[['profile', 'other-profile']]]],
  [{ view: 'finishes', id: 1 }, finishes, [[['profile'], ['select']],
    [['Реплей Карта 1', 'Реплей Карта 2', 'Реплей Карта 3', 'Реплей Карта 4']], [['previous', 'next']]]],
  [{ view: 'points', mode: 'points' }, [player], [[['clans'], ['select']], [['mode']], [['previous', 'next']]]],
  [{ view: 'clans', mode: 'total' }, [clan], [[['points'], ['select']], [['mode']], [['previous', 'next']]]],
  [{ view: 'map', id: 4, playerId: 1 }, [], [[['daily', 'finishes']]], ['Превью карты', 'Рекорды']],
  [{ view: 'daily' }, [], [[['map']]], ['Превью карты', 'Рекорды']],
  [{ view: 'clan', id: 3 }, [{ ...player, role: 'owner' }], [[['members', 'clans', 'profile'], ['select']]]],
  [{ view: 'members', id: 3, sort: 'points', playerId: 1 }, [player], [[['clan', 'clans', 'profile'], ['select']],
    [['sort']], [['previous', 'next']]]],
  [{ view: 'servers' }, [], [[['previous', 'next']]]],
];

for (const [state, items, groups, links = ['На сайте']] of cases) {
  test(`layouts for ${state.view} keep the footer last with and without history`, () => {
    for (const back of [false, previous]) {
      const { layout, rows, menu } = render({ ...model, items }, state, back);
      assert.deepEqual(layout, [...groups, [[...(back ? ['back'] : []), ...links]]]);
      const footerLinks = rows.at(-1)[0].filter(component => component.style === ButtonStyle.Link);
      assert.equal(footerLinks.length, links.length);
      assert.ok(footerLinks.every(component => new URL(component.url).origin === 'https://eternal-gores.com'));
      assert.equal(menu.length, items.length);
    }
  });
}

test('comparison keeps both named profile buttons when opened from either profile', () => {
  const state = { view: 'compare', id: 1, otherId: 2 };
  for (const id of [1, 2]) {
    const { rows, layout } = render(model, state, { view: 'profile', id });
    assert.deepEqual(layout, [[['profile', 'other-profile']], [['back', 'На сайте']]]);
    assert.deepEqual(rows[0][0].map(component => component.label), [player.username, other.username]);
    assert.equal(new URL(rows[1][0][1].url).pathname, '/profile/id/1');
  }
});

test('the finishes shortcut retains the player when opening a map', () => {
  const { menu } = render({ ...model, items: finishes }, { view: 'finishes', id: 1 }, false);
  assert.deepEqual(menu[0], { label: 'Карта 1', state: { view: 'map', id: 10, playerId: 1 } });
});
