import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createHandler, registerCommands } from '../src/discord/index.js';
import { createService } from '../src/service.js';
import { commands, guide } from '../src/discord/commands.js';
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
    update: record('replace'),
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
const controlRowIds = event => children(event.calls.at(-1)[1])
  .filter(row => row.type === ComponentType.ActionRow)
  .map(row => row.components.map(control => control.custom_id?.split(':').at(-1) ?? control.label));
function componentData(event, action) {
  const payload = event.calls.findLast(([method]) => method === 'edit')[1];
  return controls(payload).find(item => item.custom_id?.endsWith(`:${action}`));
}

const component = (event, action) => componentData(event, action)?.custom_id;

const bodyText = payload => payload.content ?? children(payload).map(row => row.content).filter(Boolean).join('\n');
const contents = event => bodyText(event.calls.at(-1)[1]);
const click = (event, id, owner = 'author') => {
  const customId = component(event, id);
  assert.ok(customId, id);
  return interaction('button', { customId, owner });
};

await test('home is private and refreshes the caller’s choice, list pages keep their map IDs', async () => {
  const preferences = new Map([['author', 2], ['reader', 9]]);
  const homeIds = [];
  const { handle } = setup({ load: async state => {
    if (state.view === 'map') return { ...state, map: { id: state.id, name: 'Destination ' + state.id } };
    homeIds.push(state.id);
    return { ...state, player: state.id && player(state.id), latestMaps: Array.from({ length: 7 },
      (_, i) => ({ name: 'Map ' + i, id: i + 30 })) };
  } }, { preferences });
  const menu = command('help');
  await handle(menu);
  const guest = click(menu, 'home', 'reader');
  await handle(guest);
  assert.equal(guest.calls[0][1].flags, MessageFlags.Ephemeral);
  assert.equal(homeIds.at(-1), 9);
  const home = command('home');
  await handle(home);
  assert.equal(home.calls[0][1].flags, MessageFlags.Ephemeral);
  assert.equal(homeIds.at(-1), 2);
  preferences.set('author', 3);
  const refreshed = click(home, 'refresh');
  await handle(refreshed);
  assert.equal(homeIds.at(-1), 3);
  const maps = click(refreshed, 'latestMaps');
  await handle(maps);
  assert.deepEqual(controlRowIds(maps), [
    ['select'], ['next', 'back', 'refresh', 'help', 'На сайте'],
  ]);
  const next = click(maps, 'next');
  await handle(next);
  const selected = interaction('select', { customId: component(next, 'select'), values: ['0'] });
  await handle(selected);
  assert.match(contents(selected), /Destination 35/);
  const back = click(selected, 'back');
  await handle(back);
  assert.match(contents(back), /Страница 2 из 2/);
  const unbound = interaction('command', { commandName: 'home', owner: 'guest' });
  await handle(unbound);
  assert.equal(componentData(unbound, 'settings').label, 'Привязать профиль');
  assert.equal(component(unbound, 'mine'), undefined);
  assert.equal(homeIds.at(-1), undefined);
});

await test('records switch mode, reset page, open the player and return to the same table', async () => {
  const states = [];
  const { handle } = setup({ load: async state => {
    states.push(state);
    return { ...state, player: player(state.id), map: { id: state.id, name: 'Ridge' }, hasNext: true,
      items: [{ rank: 1, players: [{ id: 8, username: 'Alice' }], time_ms: 82010, replay_path: '/replay/1/1' }] };
  } });
  const first = command('records', { name: 'Ridge', mode: 'team' });
  await handle(first);
  assert.match(contents(first), /Командный зачёт/);
  const next = click(first, 'next');
  await handle(next);
  const solo = click(next, 'mode');
  await handle(solo);
  assert.equal(states.at(-1).page, 1);
  assert.equal(states.at(-1).mode, 'solo');
  const chosen = interaction('select', { customId: component(solo, 'select'), values: ['0'] });
  await handle(chosen);
  assert.equal(states.at(-1).id, 8);
  const back = click(chosen, 'back');
  await handle(back);
  assert.match(contents(back), /Личный зачёт/);
  const map = click(back, 'map');
  await handle(map);
  assert.equal(component(map, 'records'), undefined);
  const records = click(map, 'back');
  await handle(records);
  assert.equal(states.at(-1).mode, 'solo');
});

await test('player and clan analytics work with saved defaults, partner selection and history controls', async () => {
  const { handle, states } = setup({ playerClanId: async () => 55 }, { preferences: new Map([['author', 8]]) });
  const stats = command('stats');
  await handle(stats);
  assert.deepEqual(states.at(-1), { view: 'stats', page: 1, id: 8 });
  const clan = command('clan', { subcommand: 'info' });
  await handle(clan);
  for (const sub of ['history', 'activity']) {
    const screen = command('clan', { subcommand: sub });
    await handle(screen);
    assert.equal(states.at(-1).id, 55);
    assert.equal(states.at(-1).view, 'clan-' + sub);
  }
  const history = click(clan, 'clan-history');
  await handle(history);
  const activity = click(history, 'clan-activity');
  await handle(activity);
  assert.equal(states.at(-1).view, 'clan-activity');
  assert.equal(states.at(-1).id, 55);
});

await test('saved defaults cover progress, finishes, comparison and clan commands', async () => {
  const preferences = new Map([['author', 8]]);
  const { handle, states } = setup({ playerClanId: async id => id === 8 ? 12 : undefined }, { preferences });
  for (const view of ['progress', 'finishes']) {
    await handle(command(view));
    assert.equal(states.at(-1).id, 8);
    await handle(command(view, { player: 'two' }));
    assert.equal(states.at(-1).id, 2);
  }
  await handle(command('compare', { opponent: 'two' }));
  assert.deepEqual(states.at(-1), { view: 'compare', page: 1, id: 8, otherId: 2 });
  for (const subcommand of ['info', 'members']) {
    await handle(command('clan', { subcommand }));
    assert.equal(states.at(-1).id, 12);
    assert.equal(states.at(-1).playerId, undefined);
    await handle(command('clan', { subcommand, clan: 'two' }));
    assert.equal(states.at(-1).id, 2);
  }
  preferences.set('author', 9);
  const noClan = command('clan', { subcommand: 'info' });
  await handle(noClan);
  assert.match(contents(noClan), /нет клана/);
});

await test('a spectator can compare privately and browse without consuming the shared card', async () => {
  const preferences = new Map([['author', 8], ['viewer', 2], ['same-player', 1]]);
  const { handle, states } = setup({}, { preferences });
  const source = command('profile', { player: 'one' });
  await handle(source);
  const own = click(source, 'compare-me', 'same-player');
  await handle(own);
  assert.match(contents(own), /ваш сохранённый профиль/);
  const other = click(source, 'compare-me', 'viewer');
  await handle(other);
  assert.deepEqual(other.calls[0], ['defer', { flags: MessageFlags.Ephemeral }]);
  assert.deepEqual(states.at(-1), { view: 'compare', page: 1, id: 1, otherId: 2 });
  const back = click(other, 'back', 'viewer');
  await handle(back);
  assert.equal(back.calls[0][0], 'update');
  assert.equal(states.at(-1).id, 1);
  const stranger = click(source, 'progress', 'third');
  await handle(stranger);
  assert.equal(stranger.calls[0][1].flags, MessageFlags.Ephemeral);
  const noProfile = click(source, 'compare-me', 'third');
  await handle(noProfile);
  assert.match(contents(noProfile), /\/set/);
  const normal = click(source, 'finishes');
  await handle(normal);
  assert.equal(normal.calls[0][0], 'update');
  assert.equal(states.at(-1).view, 'finishes');
});

await test('own and unbound profiles offer manual comparison without a personal shortcut', async () => {
  const preferences = new Map([['author', 1], ['viewer', 2]]);
  const { handle, states } = setup({}, { preferences });
  for (const event of [command('profile'), command('player', { player: 'one' }),
    interaction('command', { commandName: 'profile', args: { player: 'one' }, owner: 'guest' })]) {
    await handle(event);
    assert.equal(component(event, 'compare-me'), undefined);
    assert.ok(component(event, 'compare-modal'));
  }
  const own = command('profile');
  await handle(own);
  const viewerButton = click(own, 'compare-modal', 'viewer');
  await handle(viewerButton);
  assert.equal(viewerButton.calls[0][0], 'modal');
  const modal = interaction('modal', { customId: viewerButton.customId, owner: 'viewer', fields: { getTextInputValue: () => 'two' } });
  await handle(modal);
  assert.deepEqual(modal.calls[0], ['defer', { flags: MessageFlags.Ephemeral }]);
  assert.deepEqual(states.at(-1), { view: 'compare', page: 1, id: 1, otherId: 2 });
  const back = click(modal, 'back', 'viewer');
  await handle(back);
  assert.ok(component(back, 'compare-me'));
});

await test('the compare shortcut checks the current saved profile and disappears on refresh', async () => {
  const preferences = new Map([['author', 2]]);
  const { handle, states } = setup({}, { preferences });
  const source = command('profile', { player: 'one' });
  await handle(source);
  const stale = click(source, 'compare-me');
  preferences.set('author', 1);
  await handle(stale);
  assert.match(contents(stale), /ваш сохранённый профиль/);
  assert.equal(states.length, 1);
  const refreshed = click(source, 'refresh');
  await handle(refreshed);
  assert.equal(component(refreshed, 'compare-me'), undefined);
});

await test('the viewer personal result follows the selected ranking and does not leak to the author', async () => {
  const preferences = new Map([['author', 1], ['viewer', 5]]);
  const { handle } = setup({ personal: async (state, playerId) => {
    assert.equal(state.mode, 'weekly');
    return { view: 'points', mode: state.mode, status: 'found', rank: playerId + 50, points: 2, mapsCompleted: 1 };
  } }, { preferences });
  const source = command('top', { subcommand: 'players', mode: 'weekly' });
  await handle(source);
  for (const [owner, rank] of [['viewer', 55], ['author', 51]]) {
    const event = click(source, 'personal', owner);
    await handle(event);
    assert.deepEqual(event.calls[0], ['defer', { flags: MessageFlags.Ephemeral }]);
    assert.match(contents(event), new RegExp('#' + rank));
    const refresh = click(event, 'refresh', owner);
    await handle(refresh);
    const back = click(refresh, 'back', owner);
    await handle(back);
    assert.match(contents(back), /Топ игроков/);
  }
});

await test('a personal panel keeps settings and Back after unlinking and retains its weekly ranking', async () => {
  const preferences = new Map([['author', 8]]);
  const { handle, states } = setup({ personal: async state => {
    assert.equal(state.mode, 'weekly');
    return { view: 'clans', mode: state.mode, isMember: false };
  } }, { preferences });
  const players = command('top', { subcommand: 'players', mode: 'weekly' });
  await handle(players);
  const clans = click(players, 'clans');
  await handle(clans);
  assert.equal(states.at(-1).mode, 'weekly');
  assert.equal(component(clans, 'points'), undefined);
  const mine = click(clans, 'personal');
  await handle(mine);
  assert.match(contents(mine), /нет клана/);
  preferences.delete('author');
  const refreshed = click(mine, 'refresh');
  await handle(refreshed);
  assert.match(contents(refreshed), /профиль не выбран/);
  assert.equal(componentData(refreshed, 'settings').label, 'Привязать профиль');
  const back = click(refreshed, 'back');
  await handle(back);
  assert.equal(states.at(-1).mode, 'weekly');
  assert.match(contents(back), /Топ кланов/);
});

await test('map personal result keeps the original daily ID, partial errors and safe replay links', async () => {
  const { handle } = setup({ personal: async state => {
    assert.equal(state.mapId, 10);
    return { view: 'daily', mapId: 10, solo: { status: 'found', timeMs: 64321, rank: 7, deltaMs: 1111,
      replayPath: '/replay/1/10/64321' }, team: { status: 'unknown' } };
  } }, { preferences: new Map([['author', 1]]) });
  const daily = command('daily');
  await handle(daily);
  const result = click(daily, 'personal');
  await handle(result);
  assert.match(contents(result), /1:04\.321.*\+0:01\.111/);
  assert.match(contents(result), /временно недоступны/);
  assert.deepEqual(controlRowIds(result), [['mine', 'Личный реплей', 'back', 'refresh', 'help']]);
  assert.ok(controls(result.calls.at(-1)[1]).some(entry => entry.url?.endsWith('/replay/1/10/64321')));
});

await test('personal clan summary opens the saved clan with a usable return path', async () => {
  const { handle, states } = setup({ personal: async () => ({ view: 'clans', clan: {
    id: 17, name: 'Leaf', rank: 3, mode: 'weekly', points: 10,
  }, member: { points: 21, finishes: 3 } }) }, { preferences: new Map([['author', 1]]) });
  const top = command('top', { subcommand: 'clans' });
  await handle(top);
  const personal = click(top, 'personal');
  await handle(personal);
  assert.match(contents(personal), /Leaf/);
  const clan = click(personal, 'clan');
  await handle(clan);
  assert.equal(states.at(-1).id, 17);
  const back = click(clan, 'back');
  await handle(back);
  assert.match(contents(back), /Leaf/);
});

await test('help searches use modals and return to the menu, with private binding settings', async () => {
  const preferences = new Map();
  const { handle, states } = setup({
    resolve: async (kind, query) => [{ id: 2, name: query }],
    getPlayer: async () => ({ id: 2, username: 'Two' }),
  }, { preferences });
  let menu = command('help');
  await handle(menu);
  for (const [kind, view] of [['player', 'profile'], ['map', 'map'], ['clan', 'clan']]) {
    const button = click(menu, 'find-' + kind);
    await handle(button);
    assert.equal(button.calls[0][0], 'modal');
    const modal = interaction('modal', { customId: button.customId, fields: { getTextInputValue: () => 'two' } });
    await handle(modal);
    assert.equal(states.at(-1).id, 2);
    assert.equal(states.at(-1).view, view);
    menu = click(modal, 'back');
    await handle(menu);
  }
  const settings = click(menu, 'settings');
  await handle(settings);
  const panel = settings.calls[0][1];
  assert.equal(panel.flags, MessageFlags.Ephemeral);
  const customId = panel.components[0].toJSON().components[0].custom_id;
  const bind = interaction('button', { customId });
  await handle(bind);
  assert.equal(bind.calls[0][0], 'modal');
  await handle(interaction('modal', { customId, fields: { getTextInputValue: () => 'Two' } }));
  assert.equal(preferences.get('author'), 2);
  const mine = click(menu, 'mine');
  await handle(mine);
  assert.equal(mine.calls[0][1].flags, MessageFlags.Ephemeral);
  assert.equal(states.at(-1).id, 2);
  assert.equal(component(mine, 'compare-me'), undefined);
});

await test('server list opens a paginated roster, restores page after a map visit and keeps names safe', async () => {
  const { handle } = setup({ load: async state => {
    if (state.view === 'servers') return { ...state, items: [{ serverId: 'opaque', name: 'East', map: 'A' }] };
    if (state.view === 'server') {
      assert.equal(state.serverId, 'opaque');
      return { server: { name: 'East', location: 'eu:ru', online: 17, spectators: 2, max_players: 64, map: 'A' },
        mapId: 3, items: Array.from({ length: 33 }, (_, i) => ({ name: '@everyone ' + i })) };
    }
    return { ...state, map: { name: 'A', id: state.id } };
  } });
  const source = command('servers');
  await handle(source);
  assert.deepEqual(controlRowIds(source), [['select'], ['mine', 'refresh', 'help', 'На сайте']]);
  const server = interaction('select', { customId: component(source, 'select'), values: ['0'] });
  await handle(server);
  assert.doesNotMatch(contents(server), /@everyone/);
  assert.deepEqual(controlRowIds(server), [['map', 'next'], ['back', 'refresh', 'help', 'На сайте']]);
  const next = click(server, 'next');
  await handle(next);
  assert.match(contents(next), /Страница 2 из 3/);
  assert.deepEqual(controlRowIds(next), [['map', 'previous', 'next'], ['back', 'refresh', 'help', 'На сайте']]);
  const map = click(next, 'map');
  await handle(map);
  const back = click(map, 'back');
  await handle(back);
  assert.match(contents(back), /Страница 2 из 3/);
});

await test('selecting an ambiguous second player keeps the previously resolved first player', async () => {
  const { handle, states } = setup({ resolve: async (kind, q) => q === 'first'
    ? [{ id: 5, name: 'First' }] : [{ id: 6, name: 'Next1' }, { id: 7, name: 'Next2' }] });
  const source = command('compare', { player: 'first', opponent: 'Next' });
  await handle(source);
  await handle(interaction('select', { customId: component(source, 'select'), values: ['1'] }));
  assert.deepEqual(states.at(-1), { view: 'compare', page: 1, id: 5, otherId: 7 });
});

await test('saved profiles are private to the caller and explicit profile queries take priority', async () => {
  const preferences = new Map();
  const { handle, states } = setup({ getPlayer: async id => player(id) }, { preferences });
  const missing = command('profile');
  await handle(missing);
  assert.match(contents(missing), /\/set nickname:RoflikBEST/);
  assert.equal(missing.calls[0][1].flags, MessageFlags.Ephemeral);

  const bind = command('set', { nickname: 'Mint' });
  await handle(bind);
  assert.equal(bind.calls[0][1].flags, MessageFlags.Ephemeral);
  assert.equal(preferences.get('author'), 1);
  await handle(command('profile'));
  await handle(command('player'));
  await handle(command('profile', { player: 'two' }));
  assert.deepEqual(states.map(({ id }) => id), [1, 1, 2]);
  const stranger = interaction('command', { commandName: 'profile', owner: 'stranger' });
  await handle(stranger);
  assert.match(contents(stranger), /ещё не привязан/);
});

await test('nickname suggestions and unverified IDs preserve the existing binding', async () => {
  const preferences = new Map([['author', 1]]);
  const { handle } = setup({
    resolve: async (kind, query) => query === '#42' ? [{ id: 42, name: '#42' }] :
      [{ id: 2, name: 'Mint', suggested: true }, { id: 3, name: 'Minty' }],
    getPlayer: async () => { throw Object.assign(new Error('Игрок не найден.'), { status: 404 }); },
  }, { preferences });
  const typo = command('set', { nickname: 'Mit' });
  await handle(typo);
  assert.match(contents(typo), /Mint.*#2/);
  assert.equal(preferences.get('author'), 1);
  const missing = command('set', { nickname: '#42' });
  await handle(missing);
  assert.match(contents(missing), /Игрок не найден/);
  assert.equal(preferences.get('author'), 1);
});

await test('unlink buttons belong to their author and expire when the profile is rebound', async () => {
  const preferences = new Map([['author', 1]]);
  const { handle } = setup({ getPlayer: async id => player(id) }, { preferences });
  const unlinkButton = async () => {
    const settings = command('set');
    await handle(settings);
    const payload = settings.calls[0][1];
    assert.match(payload.content, /#1/);
    assert.equal(payload.flags, MessageFlags.Ephemeral);
    return payload.components[0].toJSON().components[0].custom_id;
  };
  const old = await unlinkButton();
  await handle(command('set', { nickname: 'Mint' }));
  await handle(interaction('button', { customId: old }));
  assert.equal(preferences.get('author'), 1);
  const current = await unlinkButton();
  await handle(interaction('button', { customId: current, owner: 'stranger' }));
  assert.equal(preferences.get('author'), 1);
  const unlink = interaction('button', { customId: current });
  await handle(unlink);
  assert.equal(contents(unlink), 'Профиль отвязан.');
  assert.equal(preferences.has('author'), false);
});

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
      return [{ name: 'unrelated', type: 1, equals: () => true }, { name: 'help', type: 1, id: 'help-id', equals: () => false },
        { name: 'profile', type: 2, equals: () => assert.fail('Message and user commands are out of scope') }];
    },
    create: async (data, guild) => { created.push([data.name, guild]); },
    edit: async (id, data, guild) => { updated.push([id, data.name, guild]); },
  };
  await registerCommands({ application: { commands: manager } }, 'server');
  assert.deepEqual(created.map(([name]) => name), commands.map(item => item.name).filter(name => name !== 'help'));
  assert.ok(created.every(([, guild]) => guild === 'server'));
  assert.deepEqual(updated, [['help-id', 'help', 'server']]);
});

await test('help lists all registered command paths, renders once and returns from a shortcut', async () => {
  const paths = commands.flatMap(({ name, options }) => {
    const subcommands = options?.filter(option => option.type === 1) ?? [];
    return subcommands.length ? subcommands.map(sub => `/${name} ${sub.name}`) : ['/' + name];
  });
  assert.deepEqual(guide.commands.map(item => item.usage).sort(), paths.sort());
  const rendered = [];
  const { handle, states } = setup({}, { render: async model => {
    rendered.push(model.view);
    return Buffer.from('mock PNG');
  } });
  const first = command('help');
  await handle(first);
  assert.deepEqual(states, []);
  assert.equal(children(first.calls.at(-1)[1])[0].type, ComponentType.MediaGallery);
  const daily = interaction('button', { customId: component(first, 'daily') });
  await handle(daily);
  const back = interaction('button', { customId: component(daily, 'back') });
  await handle(back);
  assert.ok(component(back, 'servers'));
  assert.deepEqual(rendered, ['help', 'daily']);
});

await test('help falls back to a readable guide and retries the render after a failure', async () => {
  let attempts = 0;
  const { handle } = setup({}, { render: async () => {
    if (++attempts === 1) throw new Error('offline');
    return Buffer.from('mock PNG');
  } });
  const first = command('help');
  await handle(first);
  assert.match(contents(first), /\/profile player:RoflikBEST/);
  assert.doesNotMatch(contents(first), /\/ping/);
  await handle(command('help'));
  assert.equal(attempts, 2);
});

await test('a confident correction shows a notice with the real profile and preserves its navigation', async () => {
  const service = createService(async (path, params) => {
    if (path === '/players/search') return params.q === 'RoflikBe' ? [{ id: 11, username: 'RoflikBEST' }] : [];
    if (path === '/players/11') return { id: 11, username: 'RoflikBEST' };
    throw new Error('Unexpected request');
  });
  const handle = createHandler({ service, render: async () => Buffer.from('mock PNG') });
  const first = command('profile', { player: 'Roflik Besed' });
  await handle(first);
  assert.match(contents(first), /Возможно, вы имели в виду \*\*RoflikBEST\*\*/);
  assert.equal(children(first.calls.at(-1)[1])[1].type, ComponentType.MediaGallery);
  const progress = interaction('button', { customId: component(first, 'progress') });
  await handle(progress);
  assert.doesNotMatch(contents(progress), /Возможно/);
  const exact = command('profile', { player: '#11' });
  await handle(exact);
  assert.doesNotMatch(contents(exact), /Возможно/);
});

await test('ambiguous corrections ask for a choice before loading the player', async () => {
  const { handle, states } = setup({
    resolve: async () => [{ id: 1, name: 'First', suggested: true }, { id: 2, name: 'Second', suggested: true }],
  });
  const first = command('profile', { player: 'typo' });
  await handle(first);
  assert.match(contents(first), /Возможно, вы имели в виду/);
  assert.deepEqual(states, []);
  await handle(interaction('select', { customId: component(first, 'select'), values: ['1'] }));
  assert.equal(states[0].id, 2);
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
  assert.equal(componentData(page2, 'select').placeholder, 'Открыть карту');
  const map = interaction('select', { customId: component(page2, 'select'), values: ['0'] });
  await handle(map);
  assert.match(contents(map), /Карта · Map/);
  assert.equal(component(map, 'finishes'), undefined);
  const daily = click(map, 'daily');
  await handle(daily);
  assert.equal(component(daily, 'finishes'), undefined);
  const restoreMap = click(daily, 'back');
  await handle(restoreMap);
  const back = click(restoreMap, 'back');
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

await test('profile text and image description show the clan name, finishes and up to eight difficulties', async () => {
  const { handle } = setup({ load: async state => ({ ...state, player: {
    ...player(state.id), clan: { id: 12, name: 'Full Clan Name', tag: 'ABC' },
    top_achievement: { name: 'Best Map', time_ms: 41000, rank: 1 },
    recent_activity: [{ map_id: 14, map_name: 'Recent Map', time_ms: 54000, rank: 2 }],
    difficulties: [{ total: 3 }, ...Array.from({ length: 9 }, (_, i) => ({
      difficulty: `Difficulty ${i + 1}`, completed: i, total: 15,
    }))],
  } }) }, { render: async () => Buffer.from('mock PNG') });
  const args = { player: 'one' };
  const fallback = interaction('command', { commandName: 'profile', args, appPermissions: { has: () => false } });
  await handle(fallback);
  const rendered = command('profile', args);
  await handle(rendered);
  const gallery = children(rendered.calls.at(-1)[1]).find(child => child.type === ComponentType.MediaGallery);
  const alt = gallery.items[0].description;
  assert.ok(alt.length <= 1024);
  for (const summary of [contents(fallback), alt]) {
    assert.match(summary, /Клан Full Clan Name/);
    assert.doesNotMatch(summary, /Клан ABC/);
    assert.match(summary, /Лучший финиш Best Map · 0:41.000 · #1/);
    assert.match(summary, /Последний финиш Recent Map · 0:54.000 · #2/);
    assert.match(summary, /Difficulty 1 0\/15.*Difficulty 8 7\/15/);
    assert.doesNotMatch(summary, /Difficulty 9/);
  }
});

await test('does not load or render a comparison between two queries for the same player', async () => {
  const { handle, states } = setup({}, { preferences: new Map([['author', 1]]) });
  for (const options of [{ player: 'one', opponent: '#1' }, { opponent: '#1' }]) {
    const event = command('compare', options);
    await handle(event);
    assert.match(contents(event), /выберите двух разных игроков/);
  }
  assert.deepEqual(states, []);
});

await test('comparison modal rejects the current profile and removes it from ambiguous opponents', async () => {
  const { handle, states } = setup({ resolve: async (kind, query) => query === 'ambiguous'
    ? [{ id: 1, name: 'Current' }, { id: 2, name: 'Other' }] : [{ id: 1, name: 'Current' }] });
  const profile = command('profile', { player: 'one' });
  await handle(profile);
  const customId = component(profile, 'compare-modal');
  const duplicate = interaction('modal', { customId, fields: { getTextInputValue: () => '#1' } });
  await handle(duplicate);
  assert.deepEqual(duplicate.calls.map(([method]) => method), ['update', 'followup']);
  assert.match(contents(duplicate), /выберите двух разных игроков/);
  assert.equal(states.length, 1);

  const ambiguous = interaction('modal', { customId, fields: { getTextInputValue: () => 'ambiguous' } });
  await handle(ambiguous);
  const selector = componentData(ambiguous, 'select');
  assert.deepEqual(selector.options.map(option => option.label), ['Other']);
  const selection = interaction('select', { customId: selector.custom_id, values: ['0'] });
  await handle(selection);
  assert.deepEqual(states.at(-1), { view: 'compare', page: 1, id: 1, otherId: 2 });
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
