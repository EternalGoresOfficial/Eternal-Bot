import { SlashCommandBuilder } from 'discord.js';

const ping = new SlashCommandBuilder()
  .setName('ping')
  .setDescription('Проверить, отвечает ли бот Eternal Gores.')
  .toJSON();

export async function registerPing(client, guildId) {
  await client.application.commands.create(ping, guildId);
}

export async function handleInteraction(interaction) {
  if (interaction.isChatInputCommand() && interaction.commandName === ping.name) {
    await interaction.reply('Понг от Eternal Gores!');
  }
}
