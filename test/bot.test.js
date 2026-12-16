import assert from 'node:assert/strict';
import test from 'node:test';
import { Client, ClientApplication, GatewayIntentBits } from 'discord.js';
import { readConfig } from '../src/config.js';
import { createHandler, registerCommands } from '../src/discord/index.js';
import { commands } from '../src/discord/commands.js';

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

test('/ping replies in Russian and ignores unrelated interactions', async () => {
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

  assert.deepEqual(replies, ['Понг от Eternal Gores!']);
});
