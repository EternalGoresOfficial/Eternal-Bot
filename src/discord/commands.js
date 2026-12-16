import { SlashCommandBuilder } from 'discord.js';

const command = (name, description) => new SlashCommandBuilder().setName(name).setDescription(description).setNSFW(false);
const query = (builder, name, description, autocomplete = false) => builder.addStringOption(option =>
  option.setName(name).setDescription(description).setRequired(true).setMaxLength(100).setAutocomplete(autocomplete));
const player = builder => query(builder, 'player', 'Точный ник или ID в формате #123.');
const clan = builder => query(builder, 'clan', 'Название, тег или ID в формате #123.');

function topMode(builder, players) {
  const choices = [{ name: 'За всё время', value: players ? 'points' : 'total' }, { name: 'За неделю', value: 'weekly' }];
  if (players) choices.push({ name: 'EPoints', value: 'epoints' });
  return builder.addStringOption(option => option.setName('mode').setDescription('Показатель рейтинга.').addChoices(...choices));
}

export const commands = [
  command('help', 'Показать команды Eternal Gores.'),
  command('ping', 'Проверить, отвечает ли бот Eternal Gores.'),
  player(command('profile', 'Показать профиль игрока.')),
  player(command('player', 'Показать профиль игрока.')),
  player(command('progress', 'Показать прогресс игрока по сложностям.')),
  player(command('finishes', 'Показать финиши игрока.')),
  query(player(command('compare', 'Сравнить двух игроков.')), 'opponent', 'Ник или ID второго игрока.'),
  command('clan', 'Показать информацию о клане.')
    .addSubcommand(sub => clan(sub.setName('info').setDescription('Показать карточку клана.')))
    .addSubcommand(sub => clan(sub.setName('members').setDescription('Показать состав клана.'))),
  command('top', 'Показать рейтинг Eternal Gores.')
    .addSubcommand(sub => topMode(sub.setName('players').setDescription('Рейтинг игроков по очкам.'), true))
    .addSubcommand(sub => topMode(sub.setName('clans').setDescription('Рейтинг кланов по очкам.'), false)),
  query(command('map', 'Найти карту Eternal Gores.'), 'name', 'Название карты или ID в формате #123.', true),
  command('daily', 'Показать карту дня.'),
  command('servers', 'Показать онлайн на игровых серверах.')
    .addStringOption(option => option.setName('region').setDescription('Регион серверов.').addChoices(
      { name: 'Россия', value: 'eu:ru' }, { name: 'Германия', value: 'eu:de' }, { name: 'США', value: 'na:us' }))
    .addStringOption(option => option.setName('filter').setDescription('Часть названия карты.').setMaxLength(100)),
].map(builder => builder.toJSON());

export async function registerCommands(client, guildId) {
  const manager = client.application.commands;
  const existing = await manager.fetch({ guildId, withLocalizations: true });
  for (const data of commands) {
    const current = existing.find(item => item.name === data.name && item.type === data.type);
    if (!current) {
      await manager.create(data, guildId);
    } else if (!current.equals({
      ...data,
      // These command definitions leave Discord installation defaults in place.
      contexts: data.contexts ?? current.contexts,
      integration_types: data.integration_types ?? current.integrationTypes,
    }, true)) {
      await manager.edit(current.id, data, guildId);
    }
  }
}

export const help = [
  '**Команды Eternal Gores**',
  '`/profile`, `/player` — профиль игрока',
  '`/progress` — прогресс по сложностям',
  '`/finishes` — финиши и реплеи',
  '`/compare` — сравнить двух игроков',
  '`/clan info`, `/clan members` — карточка и состав клана',
  '`/top players`, `/top clans` — рейтинги по очкам',
  '`/map` — поиск карты, `/daily` — карта дня',
  '`/servers` — онлайн, `/ping` — проверка бота',
  'Например, `/profile player:RoflikBEST` или `/profile player:#11`. Ник из цифр вводится без `#`.',
].join('\n');
