import assert from 'node:assert/strict';
import test from 'node:test';
import { Client, ClientApplication, GatewayIntentBits } from 'discord.js';
import { readConfig } from '../src/config.js';
import { handleInteraction, registerPing } from '../src/ping.js';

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

test('discord.js registers only /ping in the selected scope', async (t) => {
  const client = new Client({ intents: [GatewayIntentBits.Guilds] });
  t.after(() => client.destroy());
  const appId = '123456789012345678';
  const guildId = '234567890123456789';
  client.application = new ClientApplication(client, { id: appId });
  const calls = [];
  t.mock.method(client.rest, 'post', async (path, { body }) => {
    calls.push([path, body.name]);
    return { ...body, id: '345678901234567890', application_id: appId };
  });

  await registerPing(client);
  await registerPing(client, guildId);

  assert.deepEqual(calls, [
    [`/applications/${appId}/commands`, 'ping'],
    [`/applications/${appId}/guilds/${guildId}/commands`, 'ping'],
  ]);
});

test('/ping replies in Russian and ignores unrelated interactions', async () => {
  const replies = [];
  const interaction = {
    commandName: 'ping',
    isChatInputCommand: () => true,
    async reply(content) {
      replies.push(content);
    },
  };

  await handleInteraction(interaction);
  await handleInteraction({ ...interaction, commandName: 'other' });
  await handleInteraction({ ...interaction, isChatInputCommand: () => false });

  assert.deepEqual(replies, ['Понг от Eternal Gores!']);
});
