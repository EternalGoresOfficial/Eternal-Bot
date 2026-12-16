import assert from 'node:assert/strict';
import test from 'node:test';
import { ApplicationCommandType, Client, ClientApplication, GatewayIntentBits } from 'discord.js';
import { readConfig } from '../src/config.js';
import { createHandler, registerCommands } from '../src/discord/index.js';
import { commands, help } from '../src/discord/commands.js';

test('configuration requires a token and defaults to global registration', () => {
  assert.throws(() => readConfig({ DISCORD_TOKEN: ' ' }), /DISCORD_TOKEN is required/);
  assert.deepEqual(readConfig({ DISCORD_TOKEN: ' example ' }), {
    token: 'example',
    guildId: undefined,
  });
});

test('configuration accepts a Discord server ID and rejects invalid values', () => {
  assert.equal(readConfig({
    DISCORD_TOKEN: 'example',
    DISCORD_GUILD_ID: ' 123456789012345678 ',
  }).guildId, '123456789012345678');
  assert.throws(() => readConfig({
    DISCORD_TOKEN: 'example',
    DISCORD_GUILD_ID: 'wrong',
  }), /DISCORD_GUILD_ID must be a Discord server ID/);
});

test('slash commands expose nickname settings and optional profile lookup', () => {
  const options = new Map(commands.map(({ name, options }) => [name, options]));
  assert.deepEqual(options.get('set').map(({ name, required }) => [name, required]), [['nickname', false]]);
  for (const command of ['profile', 'player', 'progress', 'finishes']) {
    assert.deepEqual(options.get(command).map(({ name, required }) => [name, required]), [['player', false]]);
  }
  assert.deepEqual(options.get('compare').map(({ name, required }) => [name, required]), [['opponent', true], ['player', false]]);
  for (const subcommand of options.get('clan')) {
    assert.deepEqual(subcommand.options.map(({ name, required }) => [name, required]), [['clan', false]]);
  }
  assert.match(help, /`\/set nickname:RoflikBEST`.*`\/profile` без параметров/);
  assert.match(help, /`\/profile player:#11`/);
});

test('discord.js registers all declared commands in the selected scope', async (t) => {
  const client = new Client({ intents: [GatewayIntentBits.Guilds] });
  t.after(() => client.destroy());
  const appId = '123456789012345678';
  const guildId = '234567890123456789';
  client.application = new ClientApplication(client, { id: appId });
  const calls = [];
  const stored = new Map();
  t.mock.method(client.rest, 'get', async path => stored.get(path) ?? []);
  t.mock.method(client.rest, 'post', async (path, { body }) => {
    calls.push([path, body.name]);
    if (path.includes('/guilds/')) assert.equal(body.contexts, undefined);
    const saved = {
      ...JSON.parse(JSON.stringify(body)), nsfw: false, application_id: appId,
      id: String(345678901234567890n + BigInt(calls.length)),
    };
    stored.set(path, [...(stored.get(path) ?? []), saved]);
    return saved;
  });
  t.mock.method(client.rest, 'patch', async path => assert.fail('Unexpected update on restart: ' + path));

  await registerCommands(client);
  await registerCommands(client, guildId);
  await registerCommands(client);
  await registerCommands(client, guildId);

  assert.deepEqual(calls, [
    ...commands.map(({ name }) => [`/applications/${appId}/commands`, name]),
    ...commands.map(({ name }) => [`/applications/${appId}/guilds/${guildId}/commands`, name]),
  ]);
});

test('registration deletes only the retired slash command in the selected scope', async (t) => {
  const client = new Client({ intents: [GatewayIntentBits.Guilds] });
  t.after(() => client.destroy());
  const appId = '123456789012345678';
  const guildId = '234567890123456789';
  client.application = new ClientApplication(client, { id: appId });
  const globalPath = `/applications/${appId}/commands`;
  const guildPath = `/applications/${appId}/guilds/${guildId}/commands`;
  const ping = { id: '345678901234567891', name: 'ping', type: ApplicationCommandType.ChatInput, application_id: appId };
  const contextMenu = { ...ping, id: '345678901234567892', type: ApplicationCommandType.User };
  const unrelated = { ...ping, id: '345678901234567893', name: 'other' };
  const globalPing = { ...ping, id: '345678901234567894' };
  const stored = new Map([
    [globalPath, [globalPing]],
    [guildPath, [ping, contextMenu, unrelated]],
  ]);
  t.mock.method(client.rest, 'get', async path => stored.get(path) ?? []);
  t.mock.method(client.rest, 'post', async (path, { body }) => {
    const saved = {
      ...JSON.parse(JSON.stringify(body)), nsfw: false, application_id: appId,
      id: String(456789012345678900n + BigInt(stored.get(path).length)),
    };
    stored.get(path).push(saved);
    return saved;
  });
  const remove = t.mock.method(client.rest, 'delete', async path => {
    assert.equal(path, `${guildPath}/${ping.id}`);
    stored.set(guildPath, stored.get(guildPath).filter(command => command.id !== ping.id));
  });

  await registerCommands(client, guildId);
  await registerCommands(client, guildId);

  assert.equal(remove.mock.callCount(), 1);
  assert.deepEqual(stored.get(globalPath), [globalPing]);
  assert.deepEqual(stored.get(guildPath).slice(0, 2), [contextMenu, unrelated]);
  assert.ok(commands.every(command => command.name !== 'ping'));
});

test('the interaction handler ignores the retired /ping command and unrelated interactions', async () => {
  const handleInteraction = createHandler({});
  const replies = [];
  const interaction = {
    commandName: 'ping',
    isAutocomplete: () => false,
    isChatInputCommand: () => true,
    isModalSubmit: () => false,
    isStringSelectMenu: () => false,
    isButton: () => false,
    async reply({ content }) {
      replies.push(content);
    },
  };

  await handleInteraction(interaction);
  await handleInteraction({ ...interaction, commandName: 'other' });
  await handleInteraction({ ...interaction, isChatInputCommand: () => false });

  assert.deepEqual(replies, []);
});
