import test from 'node:test';
import assert from 'node:assert/strict';
import { ChannelType, MessageFlags, PermissionFlagsBits } from 'discord.js';
import { createHandler } from '../src/discord/index.js';
import { commands } from '../src/discord/commands.js';
import { createSender } from '../src/discord/subscriptions.js';

const channel = { id: '123', guildId: '456', type: ChannelType.GuildText, permissionsFor: () => ({ has: () => true }) };
function event(commandName, target = channel, admin = true) {
  const replies = [];
  return {
    commandName, guildId: '456', user: { id: '789' }, client: { user: { id: '111' } }, channel,
    isAutocomplete: () => false, isChatInputCommand: () => true,
    memberPermissions: { has: value => admin && value === PermissionFlagsBits.ManageGuild },
    options: { getChannel: () => target, getString: () => 'finishes' },
    replies, reply: async payload => replies.push(payload), followUp: async payload => replies.push(payload),
  };
}

test('only managers can change subscriptions and the channel must belong to this guild', async () => {
  const calls = [];
  const handle = createHandler({ subscriptions: {
    subscribe: (...args) => calls.push(args), unsubscribe: (...args) => calls.push(args),
    list: () => [{ channelId: '123', topic: 'finishes' }],
  } });
  for (const name of ['subscribe', 'subscriptions', 'unsubscribe']) {
    const cmd = commands.find(c => c.name === name);
    assert.equal(cmd.default_member_permissions, String(PermissionFlagsBits.ManageGuild));
    const forbidden = event(name, channel, false);
    await handle(forbidden);
    assert.match(forbidden.replies[0].content, /Управлять сервером/);
    assert.equal(forbidden.replies[0].flags, MessageFlags.Ephemeral);
  }
  await handle(event('subscribe', { ...channel, guildId: 'elsewhere' }));
  await handle(event('subscribe', { ...channel, permissionsFor: () => ({ has: () => false }) }));
  assert.deepEqual(calls, []);
  await handle(event('subscribe', null));
  const list = event('subscriptions');
  await handle(list);
  assert.match(list.replies[0].content, /<#123> · Сводка финишей/);
  await handle(event('unsubscribe'));
  assert.deepEqual(calls, Array(2).fill(['456', '123', 'finishes']));
});

test('sender checks access, suppresses pings and sends a stable nonce without posting to a real channel', async () => {
  const payloads = [];
  let target = { ...channel, send: async body => payloads.push(body) };
  const send = createSender({ user: { id: '111' }, channels: { fetch: async () => target } });
  const args = { channelId: '123', guildId: '456', content: '@everyone', deliveryId: 'a1b2c3' };
  await send(args);
  assert.deepEqual(payloads[0].allowedMentions.parse, []);
  assert.equal(payloads[0].nonce, args.deliveryId);
  assert.equal(payloads[0].enforceNonce, true);
  target.permissionsFor = () => ({ has: () => false });
  await assert.rejects(send(args), /Missing send permission/);
  target = null;
  await assert.rejects(send(args), { permanent: true });
  assert.equal(payloads.length, 1);
});
