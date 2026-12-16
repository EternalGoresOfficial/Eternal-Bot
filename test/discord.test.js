import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createHandler, registerCommands } from '../src/discord/index.js';
import { createService } from '../src/service.js';
import { ComponentType, MessageFlags } from 'discord.js';

function interaction(kind, data = {}) {
  const { args = {}, owner = 'author', ...properties } = data;
  const calls = [];
  const record = method => async payload => { calls.push([method, payload]); };
  return {
    calls, user: { id: owner }, commandName: data.commandName,
    options: { getString: key => args[key] ?? null, getSubcommand: () => args.subcommand, getFocused: () => args.name },
    isAutocomplete: () => kind === 'autocomplete', isChatInputCommand: () => kind === 'command',
    isStringSelectMenu: () => kind === 'select', isModalSubmit: () => kind === 'modal',
    isButton: () => kind === 'button', isFromMessage: () => true,
    reply: record('reply'), editReply: record('edit'), deferReply: record('defer'), deferUpdate: record('update'),
    followUp: record('followup'), showModal: record('modal'), respond: record('respond'), ...properties,
  };
}

const command = (commandName, args) => interaction('command', { commandName, args });
const player = id => ({ id, username: `<@123> #${id}`, playtime: { time_ms: 9000000 } });
const setup = (overrides = {}, extras = {}) => {
  const states = [];
  const service = {
    resolve: async (kind, query) => query === 'two' ? [{ id: 2, name: 'Two' }] : [{ id: 1, name: query }],
    load: async state => {
      states.push(state);
      return { ...state, player: player(state.id), other: player(state.otherId), hasNext: false,
        items: [], clan: { id: state.id, name: 'Clan' }, map: { id: 10, name: 'Map' } };
    },
    ...overrides,
  };
  return { handle: createHandler({ service, render: async () => { throw new Error('test'); }, ...extras }), states };
};

function children(payload) {
  assert.equal(payload.flags, MessageFlags.IsComponentsV2);
  assert.equal(payload.components.length, 1);
  const container = payload.components[0].toJSON();
  assert.equal(container.type, ComponentType.Container);
  return container.components;
}

const controls = payload => children(payload).flatMap(row => row.components ?? []);
function componentData(event, action) {
  const payload = event.calls.findLast(([method]) => method === 'edit')[1];
  return controls(payload).find(item => item.custom_id?.endsWith(`:${action}`));
}

const component = (event, action) => componentData(event, action)?.custom_id;

const bodyText = payload => payload.content ?? children(payload).map(row => row.content).filter(Boolean).join('\n');
const contents = event => bodyText(event.calls.at(-1)[1]);

await test('slow profile and button edits show loading first, then replace the entire container', async () => {
  const { handle } = setup({}, {
    render: async () => {
      await new Promise(resolve => setTimeout(resolve, 420));
      return Buffer.from('mock PNG');
    },
  });
  const profile = command('profile', { player: 'Mint' });
  await handle(profile);
  const edits = event => event.calls.filter(([kind]) => kind === 'edit').map(([, payload]) => payload);
  const [loading, image] = edits(profile);
  assert.match(bodyText(loading), /Загружаю профиль/);
  assert.equal(controls(loading).length, 0);
  const next = interaction('button', {
    customId: component(profile, 'finishes'),
    message: { components: image.components, attachments: new Map([['42', { id: '42', name: image.files[0].name }]]) },
  });
  await handle(next);
  const [waiting, result] = edits(next);
  assert.match(bodyText(waiting), /Загружаю финиши/);
  assert.deepEqual(waiting.attachments, [{ id: '42' }]);
  assert.equal(children(waiting).length, 1);
  assert.deepEqual(result.attachments, []);
  assert.equal(children(result)[0].type, ComponentType.MediaGallery);
  assert.ok(component(next, 'back'));
});

await test('comparison opens the right-hand player and returns to the same pair', async () => {
  const { handle, states } = setup();
  const compare = command('compare', { player: 'one', opponent: 'two' });
  await handle(compare);
  const second = interaction('button', { customId: component(compare, 'other-profile') });
  await handle(second);
  assert.equal(states.at(-1).view, 'profile');
  assert.equal(states.at(-1).id, 2);
  const back = interaction('button', { customId: component(second, 'back') });
  await handle(back);
  assert.deepEqual(states.at(-1), { view: 'compare', id: 1, otherId: 2, page: 1 });
});

await test('upserts only the bot commands in the selected scope', async () => {
  const created = [];
  const updated = [];
  const manager = {
    fetch: async options => {
      assert.equal(options.guildId, 'server');
      return [{ name: 'ping', type: 1, equals: () => true }, { name: 'help', type: 1, id: 'help-id', equals: () => false },
        { name: 'profile', type: 2, equals: () => assert.fail('Message and user commands are out of scope') }];
    },
    create: async (data, guild) => { created.push([data.name, guild]); },
    edit: async (id, data, guild) => { updated.push([id, data.name, guild]); },
  };
  await registerCommands({ application: { commands: manager } }, 'server');
  assert.deepEqual(created.map(([name]) => name), ['profile', 'player', 'progress', 'finishes', 'compare', 'clan', 'top', 'map', 'daily', 'servers']);
  assert.ok(created.every(([, guild]) => guild === 'server'));
  assert.deepEqual(updated, [['help-id', 'help', 'server']]);
});

await test('defers before loading, preserves numeric usernames and gives a safe text fallback', async () => {
  const event = command('player', { player: '123' });
  const { handle } = setup({ resolve: async (kind, value) => {
    assert.equal(event.calls[0][0], 'defer');
    assert.equal(kind, 'player');
    assert.equal(value, '123');
    return [{ id: 1 }];
  } });
  await handle(event);
  assert.match(contents(event), /2 ч 30 мин.*\n.*Без клана/);
  assert.doesNotMatch(contents(event), /<@123>/);
  assert.deepEqual(event.calls.at(-1)[1].allowedMentions.parse, []);
  assert.equal(component(event, 'clan'), undefined);
});

await test('ambiguity, ownership, expiry and restart', async () => {
  let now = 0;
  const { handle, states } = setup({ resolve: async () => [{ id: 3, name: 'abc' }, { id: 4, name: 'abcd' }] }, { now: () => now, ttl: 500 });
  const event = command('profile', { player: 'ab' });
  await handle(event);
  assert.match(contents(event), /несколько совпадений/);
  const customId = component(event, 'select');
  const stranger = interaction('select', { customId, owner: 'other', values: ['1'] });
  await handle(stranger);
  assert.match(contents(stranger), /автор команды/);
  assert.deepEqual(states, []);
  const selection = interaction('select', { customId, values: ['1'] });
  await handle(selection);
  assert.equal(states[0].id, 4);
  const button = component(selection, 'progress');
  const restart = interaction('button', { customId: button });
  await setup().handle(restart);
  assert.match(contents(restart), /устарела/);
  now = 500;
  const expired = interaction('button', { customId: button });
  await handle(expired);
  assert.match(contents(expired), /устарела/);
});

await test('comparison modal only updates the current card and stale updates cannot win', async () => {
  let release;
  const gate = new Promise(resolve => { release = resolve; });
  let entered;
  const started = new Promise(resolve => { entered = resolve; });
  const { handle } = setup({ load: async state => {
    if (state.view === 'compare') { entered(); await gate; }
    return { ...state, player: player(state.id), other: player(state.otherId) };
  } });
  const event = command('profile', { player: 'one' });
  await handle(event);
  const customId = component(event, 'compare-modal');
  const button = interaction('button', { customId });
  await handle(button);
  assert.equal(button.calls[0][1].toJSON().custom_id, customId);
  const modal = interaction('modal', { customId, fields: { getTextInputValue: () => 'two' } });
  const work = handle(modal);
  await started;
  const concurrent = interaction('button', { customId: component(event, 'progress') });
  await handle(concurrent);
  assert.match(contents(concurrent), /уже обновляется/);
  release();
  await work;
  assert.match(contents(modal), /Сравнение игроков/);
  await handle(concurrent);
  assert.match(contents(concurrent), /устарела/);
});

await test('paginates finishes, opens a map and restores the same page', async () => {
  const { handle } = setup({ load: async state => ({ ...state, player: player(state.id), map: { id: 15, name: 'Map' },
    hasNext: state.page === 1, items: state.view === 'finishes' ? [{ map_id: 15, name: 'Map', replay_path: '/replay/1/15/1800' }] : [] }) });
  const event = command('finishes', { player: 'one' });
  await handle(event);
  const page2 = interaction('button', { customId: component(event, 'next') });
  await handle(page2);
  assert.match(contents(page2), /Страница 2/);
  assert.equal(componentData(page2, 'select').placeholder, 'Открыть карту из списка');
  const map = interaction('select', { customId: component(page2, 'select'), values: ['0'] });
  await handle(map);
  assert.match(contents(map), /Карта · Map/);
  const back = interaction('button', { customId: component(map, 'back') });
  await handle(back);
  assert.match(contents(back), /Страница 2/);
});

await test('provides autocomplete and retries rejected attachments as text', async () => {
  const { handle } = setup({ autocomplete: async (kind, query) => [{ name: `${kind}-${query}`, value: '#1' }] }, { render: async () => Buffer.from('image') });
  const auto = interaction('autocomplete', { commandName: 'map', args: { name: 'query' } });
  await handle(auto);
  assert.deepEqual(auto.calls, [['respond', [{ name: 'map-query', value: '#1' }]]]);
  const attempts = [];
  const event = interaction('command', { commandName: 'top', args: { subcommand: 'players', mode: 'weekly' }, editReply: async payload => {
    attempts.push(payload);
    if (payload.files?.length) {
      payload.attachments.push({ id: '0' });
      throw new Error('Missing Permissions');
    }
  } });
  await handle(event);
  assert.equal(attempts.length, 2);
  assert.deepEqual(attempts[1].attachments, []);
  assert.match(bodyText(attempts[1]), /Топ игроков\*\* · За неделю/);
  assert.match(controls(attempts[1]).find(button => button.url).url, /tab=weekly$/);
});

await test('sorts members from the first page and labels both current and next sorting', async () => {
  const { handle } = setup({ load: async state => ({ ...state, hasNext: state.page === 1,
    clan: { id: state.id, name: 'Clan', owner_username: 'PublicOwner' },
    items: [{ id: 8, role: 'owner', username: 'PublicOwner' }],
  }) }, { render: async () => Buffer.from('image') });
  const event = command('clan', { subcommand: 'members', clan: '#1' });
  await handle(event);
  assert.match(contents(event), /По очкам · Страница 1/);
  assert.equal(componentData(event, 'profile').label, 'Профиль владельца');
  const page2 = interaction('button', { customId: component(event, 'next') });
  await handle(page2);
  assert.match(contents(page2), /По очкам · Страница 2/);
  assert.equal(componentData(page2, 'sort').label, 'Сортировать по имени');
  const sorted = interaction('button', { customId: component(page2, 'sort') });
  await handle(sorted);
  assert.match(contents(sorted), /По имени · Страница 1/);
  assert.equal(componentData(sorted, 'sort').label, 'Сортировать по дате вступления');
});

await test('only offers a public clan owner profile and preserves the card when a profile is unavailable', async () => {
  const queries = [];
  const { handle } = setup({
    resolve: async (kind, query) => { queries.push([kind, query]); return [{ id: query === 'hidden' ? 1 : 2 }]; },
    load: async state => {
      if (state.view === 'profile') throw Object.assign(new Error('Не найдено или скрыто.'), { status: 404 });
      return { ...state, clan: { id: state.id, name: 'Clan', owner_username: 'Nick' },
        items: [{ id: state.id === 1 ? null : 11, role: 'owner', username: 'Nick' }] };
    },
  });
  const hidden = command('clan', { subcommand: 'info', clan: 'hidden' });
  await handle(hidden);
  assert.equal(component(hidden, 'profile'), undefined);
  assert.equal(component(hidden, 'select'), undefined);
  const event = command('clan', { subcommand: 'info', clan: 'open' });
  await handle(event);
  const profile = interaction('button', { customId: component(event, 'profile') });
  await handle(profile);
  assert.deepEqual(queries, [['clan', 'hidden'], ['clan', 'open']]);
  assert.deepEqual(profile.calls.map(([method]) => method), ['update', 'followup']);
  assert.match(contents(profile), /Не найдено или скрыто/);
});

await test('uses text without rendering when the bot cannot attach files', async () => {
  let renders = 0;
  const { handle } = setup({}, { render: async () => { renders++; return Buffer.from('image'); } });
  const event = interaction('command', { commandName: 'profile', args: { player: 'one' }, appPermissions: { has: () => false } });
  await handle(event);
  assert.equal(renders, 0);
  assert.match(contents(event), /Профиль/);
  assert.deepEqual(event.calls.at(-1)[1].files, []);
});

await test('does not load or render a comparison between two queries for the same player', async () => {
  const { handle, states } = setup();
  const event = command('compare', { player: 'one', opponent: '#1' });
  await handle(event);
  assert.deepEqual(states, []);
  assert.match(contents(event), /выберите двух разных игроков/);
});

await test('profile by nickname opens the correct clan, roster and another member, then goes back', async () => {
  const views = [];
  const service = createService(async (path, params) => {
    if (path === '/players/search' && params.q === 'Mint') return [{ id: 8, username: 'Mint' }];
    if (path === '/players/8') return { id: 8, username: 'Mint', clan: { id: 12, tag: 'ABC' } };
    if (path === '/clans/12') return { clan: { id: 12, name: 'ABC', member_count: 2 } };
    if (path === '/clans/12/members') return { items: [
      { id: 9, username: 'Other', role: 'member' }, { id: null, username: 'Hidden', role: 'member' },
    ] };
    if (path === '/players/9') return { id: 9, username: 'Other', clan: null };
    throw new Error('Unexpected API call');
  });
  const handle = createHandler({ service, render: async model => {
    views.push([model.view, model.id]);
    return Buffer.from('mock PNG');
  } });
  let event = command('profile', { player: 'Mint' });
  await handle(event);
  for (const id of ['progress', 'clan', 'members', 'select', 'back', 'profile']) {
    const control = componentData(event, id);
    assert.ok(control, id);
    if (id === 'select') assert.deepEqual(control.options.map(option => option.label), ['Other']);
    event = interaction(id === 'select' ? 'select' : 'button', { customId: control.custom_id, values: ['0'] });
    await handle(event);
    const reply = event.calls.at(-1)[1];
    assert.equal(reply.files.length, 1);
    const rows = children(reply).filter(row => row.type === ComponentType.ActionRow);
    assert.ok(rows.length <= 5 && rows.every(row => row.components.length <= 5));
  }
  assert.deepEqual(views, [
    ['profile', 8], ['progress', 8], ['clan', 12], ['members', 12],
    ['profile', 9], ['members', 12], ['profile', 8],
  ]);
});

await test('a rate limit on navigation leaves the current controls usable for retry', async () => {
  let attempts = 0;
  const { handle } = setup({ load: async state => {
    if (state.view === 'progress' && attempts++ === 0) {
      throw Object.assign(new Error(), { status: 429, retryAfter: 11 });
    }
    return { ...state, player: player(1) };
  } });
  const event = command('profile', { player: 'Mint' });
  await handle(event);
  const customId = component(event, 'progress');
  const rejected = interaction('button', { customId });
  await handle(rejected);
  assert.match(contents(rejected), /11 сек/);
  const retry = interaction('button', { customId });
  await handle(retry);
  assert.match(contents(retry), /Прогресс/);
});
