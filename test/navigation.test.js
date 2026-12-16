import assert from 'node:assert/strict';
import test from 'node:test';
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
const navigate = (view, previous = { view: 'help' }, model = renders) =>
  navigation(model, { view, id: 1, mode: 'points', sort: 'points' }, previous, 'eternal:card');
const rows = container => container.components.flatMap(component => component.components ?? []);

test('all card layouts retain their actions, selectors and footer within Discord limits', () => {
  for (const view of ['help', 'home', 'profile', 'progress', 'stats', 'compare', 'finishes', 'points', 'clans',
    'map', 'daily', 'records', 'clan', 'members', 'clan-stats', 'clan-history', 'clan-activity', 'servers']) {
    const { actions, groups } = navigate(view);
    const { components: [container] } = cardPayload({
      description: 'Карточка', heading: 'Заголовок', image: Buffer.from('mock PNG'), groups,
    });
    const json = container.toJSON();
    const controls = rows(json);
    assert.deepEqual(new Set(controls.flatMap(control => control.custom_id?.split(':').at(-1) ?? [])), actions, view);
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

test('help groups its search, discovery and settings shortcuts', () => {
  const { groups } = navigate('help', false);
  assert.deepEqual(groups.map(group => group[0].toJSON().components.map(control =>
    control.custom_id?.split(':').at(-1) ?? control.label)), [
    ['home', 'mine', 'find-player', 'find-clan'],
    ['daily', 'find-map', 'points', 'servers'],
    ['settings', 'На сайте'],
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
  assert.deepEqual({ label, description, value }, { label: 'Map 0', description: 'Map 0', value: '0' });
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
