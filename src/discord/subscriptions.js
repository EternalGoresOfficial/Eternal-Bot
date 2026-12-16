import { ChannelType, InteractionContextType, MessageFlags, PermissionFlagsBits, SlashCommandBuilder } from 'discord.js';

const topics = new Map([
  ['daily', 'Карта дня'],
  ['releases', 'Новые карты'],
  ['news', 'Новости'],
  ['finishes', 'Сводка финишей'],
]);
const types = [ChannelType.GuildText, ChannelType.GuildAnnouncement];
const permissions = [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages];
const allowedMentions = { parse: [], repliedUser: false };
const descriptions = {
  subscribe: 'Включить уведомления Eternal Gores в выбранном канале.',
  subscriptions: 'Показать уведомления, настроенные для этого сервера.',
  unsubscribe: 'Отключить выбранные уведомления в канале.',
};

export const subscriptionCommands = Object.entries(descriptions).map(([name, description]) => {
  const command = new SlashCommandBuilder().setName(name).setDescription(description).setNSFW(false)
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild).setContexts(InteractionContextType.Guild);
  if (name !== 'subscriptions') {
    command.addStringOption(option => option.setName('topic').setDescription('Вид уведомлений.').setRequired(true)
      .addChoices(...Array.from(topics, ([value, name]) => ({ name, value }))));
    command.addChannelOption(option => option.setName('channel').setDescription('Текстовый канал. По умолчанию текущий.')
      .addChannelTypes(...types));
  }
  return command;
});

export function isSubscriptionCommand(name) {
  return Object.hasOwn(descriptions, name);
}

export async function handleSubscription(interaction, subscriptions) {
  const { guildId, commandName, options } = interaction;
  const reply = content => interaction.reply({ content, flags: MessageFlags.Ephemeral, allowedMentions });
  if (!guildId || !interaction.memberPermissions?.has(PermissionFlagsBits.ManageGuild)) {
    return reply('Настраивать уведомления можно на сервере с правом «Управлять сервером».');
  }
  try {
    if (commandName === 'subscriptions') {
      const entries = subscriptions.list(guildId);
      if (!entries.length) return reply('Уведомления выключены. Выберите тему и канал командой `/subscribe`.');
      const lines = entries.map(({ channelId, topic }) => `<#${channelId}> · ${topics.get(topic)}`);
      const pages = ['**Уведомления сервера**'];
      for (const line of lines) {
        if (pages.at(-1).length + line.length > 1950) pages.push('');
        pages[pages.length - 1] += '\n' + line;
      }
      await reply(pages.shift());
      for (const content of pages) await interaction.followUp({ content, flags: MessageFlags.Ephemeral, allowedMentions });
      return;
    }
    const channel = options.getChannel('channel') ?? interaction.channel;
    const topic = options.getString('topic', true);
    if (!topics.has(topic) || channel?.guildId !== guildId || !types.includes(channel.type)) {
      return reply('Выберите тему и текстовый канал этого сервера.');
    }
    const target = `**${topics.get(topic)}** · <#${channel.id}>`;
    if (commandName === 'unsubscribe') {
      return reply(subscriptions.unsubscribe(guildId, channel.id, topic)
        ? `${target}\nУведомления выключены.` : `${target}\nЭта подписка уже отключена.`);
    }
    if (!channel.permissionsFor(interaction.user.id)?.has(PermissionFlagsBits.ViewChannel) ||
        !channel.permissionsFor(interaction.client.user.id)?.has(permissions)) {
      return reply('Проверьте доступ к каналу. Боту нужны права просмотра и отправки сообщений.');
    }
    return reply(subscriptions.subscribe(guildId, channel.id, topic)
      ? `${target}\nПодписка включена. После первого опроса будут приходить только новые события.`
      : `${target}\nЭта подписка уже включена.`);
  } catch (error) {
    if (interaction.replied) throw error;
    return reply('Не удалось прочитать или сохранить настройки. Попробуйте позже.');
  }
}

export function createSender(client) {
  return async ({ guildId, channelId, content, deliveryId }) => {
    try {
      const channel = await client.channels.fetch(channelId);
      if (!channel || channel.guildId !== guildId || !types.includes(channel.type)) {
        throw Object.assign(new Error('Channel unavailable'), { permanent: true });
      }
      if (!channel.permissionsFor(client.user.id)?.has(permissions)) throw new Error('Missing send permission');
      await channel.send({ content, allowedMentions, flags: MessageFlags.SuppressEmbeds,
        nonce: deliveryId, enforceNonce: true });
    } catch (error) {
      if (error.code === 10003 || error.code === 10004) error.permanent = true;
      throw error;
    }
  };
}
