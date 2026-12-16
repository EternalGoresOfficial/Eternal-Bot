import assert from 'node:assert/strict';
import test from 'node:test';
import { ComponentType } from 'discord.js';
import { cardPayload } from '../src/discord/container.js';
import { navigation } from '../src/discord/views.js';

const renders = {
  player: { id: 1, username: 'Player', clan: { id: 3 }, recent_activity: [{ map_id: 8 }], top_achievement: { map_id: 9 } },
  other: { id: 2, username: 'Other' },
  clan: { id: 3 }, map: { id: 4 }, page: 2, hasNext: true,
  partners: [{ id: 7, username: 'Seven' }], stats: { top_members: [{ id: 8, username: 'Eight' }] },
  items: Array.from({ length: 4 }, (_, index) => ({
    id: index + 10, username: `Player ${index}`, name: `Map ${index}`, map_id: index + 20,
    replay_path: `/replays/${index}`, serverId: `server ${index}`, map: `Map ${index}`,
    address: '192.0.2.1:8303', players: [{ id: 9 + index, username: 'Name' }], mapId: 5, playerId: 4,
  })),
};
const navigate = (view, previous = { view: 'home-list' }, model = renders, savedId) =>
  navigation(model, { view, id: 1, otherId: 2, mode: 'points', sort: 'points' }, previous, 'eternal:card', savedId);
const rows = container => container.components.flatMap(component => component.components ?? []);
const rowIds = groups => groups.flat().map(row => row.toJSON().components.map(control =>
  control.custom_id?.split(':').at(-1) ?? control.label));

test('all card layouts retain their actions, selectors and footer within Discord limits', () => {
  for (const view of ['help', 'home', 'profile', 'progress', 'stats', 'compare', 'finishes', 'points', 'clans',
    'map', 'daily', 'records', 'clan', 'members', 'clan-stats', 'clan-history', 'clan-activity', 'servers']) {
    const { actions, groups } = navigate(view);
    const { components: [container] } = cardPayload({
      description: 'Карточка', heading: 'Заголовок', image: Buffer.from('mock PNG'), groups,
    });
    const json = container.toJSON();
    const controls = rows(json);
    const buttons = controls.filter(control => control.type === ComponentType.Button);
    const controlRows = json.components.filter(component => component.type === ComponentType.ActionRow);
    const buttonRows = controlRows.filter(row => row.components[0].type === ComponentType.Button);
    assert.equal(buttonRows.length, Math.ceil(buttons.length / 5), view);
    assert.ok(buttonRows.every(row => row.components.length >= 2), view);
    if (actions.has('select')) {
      assert.equal(controlRows.length, buttonRows.length + 1, view);
      assert.deepEqual(controlRows[0].components.map(control => control.type), [ComponentType.StringSelect], view);
    }
    assert.deepEqual(new Set(controls.flatMap(control => control.custom_id?.split(':').at(-1) ?? [])), actions, view);
    assert.equal(controls.filter(control => control.custom_id).length, actions.size, view);
    assert.ok(json.components.length <= 10, view);
    assert.ok(1 + json.components.length + controls.length <= 40, view);
    assert.ok(controls.some(control => control.label === 'На сайте'), view);
    assert.equal(actions.has('back'), true, view);
    assert.equal(actions.has('refresh'), view !== 'help', view);
    assert.equal(actions.has('help'), view !== 'help', view);
    if (view === 'finishes') {
      assert.equal(controls.filter(control => control.label?.startsWith('Реплей')).length, 4);
      assert.ok(actions.has('previous') && actions.has('next'));
    }
  }
});

test('help keeps its search, discovery and settings order in two rows', () => {
  const { groups } = navigate('help', false);
  assert.deepEqual(rowIds(groups), [
    ['home', 'mine', 'find-player', 'find-clan', 'daily'],
    ['find-map', 'points', 'servers', 'settings', 'На сайте'],
  ]);
});

test('servers use one button row on the first page and keep paging together on middle pages', () => {
  const first = navigate('servers', false, { ...renders, page: 1 }, 1);
  assert.deepEqual(rowIds(first.groups), [
    ['select'], ['mine', 'next', 'refresh', 'help', 'На сайте'],
  ]);
  const middle = navigate('servers', { view: 'help' }, renders, 1);
  assert.deepEqual(rowIds(middle.groups), [
    ['select'], ['mine', 'previous', 'next'], ['back', 'refresh', 'На сайте'],
  ]);
});

test('profile and server selectors carry stable destination IDs', () => {
  assert.deepEqual(navigate('profile', { view: 'map', id: 8 }).menu.map(item => item.state), [
    { view: 'map', id: 8, playerId: 1 },
    { view: 'map', id: 9, playerId: 1 },
  ]);
  const { groups, menu } = navigate('servers');
  assert.deepEqual(menu[0].state, { view: 'server', serverId: 'server 0' });
  const { components: [container] } = cardPayload({ groups });
  const selector = rows(container.toJSON()).find(control => control.custom_id?.endsWith(':select'));
  const { label, description, value } = selector.options[0];
  assert.deepEqual({ label, description, value }, { label: 'Map 0', description: undefined, value: '0' });
  assert.doesNotMatch(JSON.stringify(selector), /192\.0\.2\.1|server 0/);
});

test('profile shows one named option when the latest and best finish share a map', () => {
  const player = { ...renders.player, top_achievement: { map_id: 8, map_name: 'Same Map' } };
  assert.deepEqual(navigate('profile', false, { ...renders, player }).menu, [{
    label: 'Последняя и лучшая карта', description: 'Same Map', state: { view: 'map', id: 8, playerId: 1 },
  }]);
});

test('replay labels preserve row numbers when an earlier finish has no replay', () => {
  const items = renders.items.map((item, index) => index === 1 ? { ...item, replay_path: undefined } : item);
  const { groups } = navigate('finishes', false, { ...renders, items });
  const { components: [container] } = cardPayload({ groups });
  const labels = rows(container.toJSON()).map(item => item.label).filter(label => label?.startsWith('Реплей'));
  assert.deepEqual(labels, ['Реплей 1', 'Реплей 3', 'Реплей 4']);
});

test('a direct Back action replaces duplicate shortcuts and keeps other destinations', () => {
  const compare = navigate('compare', { view: 'profile', id: 1 });
  assert.equal(compare.actions.has('profile'), false);
  assert.equal(compare.actions.has('other-profile'), true);
  assert.equal(compare.actions.has('back'), true);
  const profile = navigate('profile', { view: 'progress', id: 1 });
  assert.equal(profile.actions.has('progress'), false);
  assert.equal(profile.actions.has('stats'), true);
  const map = navigate('map', { view: 'help' });
  assert.equal(map.actions.has('help'), false);
  assert.equal(map.actions.has('back'), true);
  const incompleteClan = { ...renders, player: { ...renders.player, clan: { tag: 'ABC' } } };
  assert.equal(navigate('profile', false, incompleteClan).actions.has('clan'), false);
});

test('selectors list each destination once and omit the clan owner who has a button', () => {
  assert.deepEqual(navigate('clan-activity').menu.map(item => item.state.id), [5]);
  const items = [{ id: 8, role: 'owner', username: 'Owner' }, { id: 9, username: 'Member' }];
  const clan = navigate('members', false, { ...renders, items });
  assert.equal(clan.actions.has('profile'), true);
  assert.deepEqual(clan.menu.map(entry => entry.state.id), [9]);
});
