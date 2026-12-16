import { ApplicationCommandType, SlashCommandBuilder } from 'discord.js';
import { subscriptionCommands } from './subscriptions.js';

const command = (name, description) => new SlashCommandBuilder().setName(name).setDescription(description).setNSFW(false);
const query = (builder, name, description, { autocomplete = false, required = true } = {}) => builder.addStringOption(option =>
  option.setName(name).setDescription(description).setRequired(required).setMaxLength(100).setAutocomplete(autocomplete));
const player = (builder, options) => query(builder, 'player', 'Точный ник или ID в формате #123.', options);
const clan = builder => query(builder, 'clan', 'Название, тег или ID. По умолчанию используется ваш клан.', { required: false });

function topMode(builder, players) {
  const choices = [{ name: 'За всё время', value: players ? 'points' : 'total' }, { name: 'За неделю', value: 'weekly' }];
  if (players) choices.push({ name: 'EPoints', value: 'epoints' });
  return builder.addStringOption(option => option.setName('mode').setDescription('Показатель рейтинга.').addChoices(...choices));
}

export const commands = [
  command('help', 'Показать гайд по командам Eternal Gores в виде картинки.'),
  command('home', 'Открыть личную сводку, карту дня и события Eternal Gores.'),
  query(command('set', 'Сохранить игровой ник или открыть настройки ника.'), 'nickname', 'Точный игровой ник или ID в формате #123.', { required: false }),
  player(command('profile', 'Показать профиль игрока. Без параметра используется сохранённый ник.'), { required: false }),
  player(command('player', 'Показать профиль игрока. Без параметра используется сохранённый ник.'), { required: false }),
  player(command('progress', 'Показать прогресс игрока по сложностям.'), { required: false }),
  player(command('stats', 'Динамика очков и напарники игрока.'), { required: false }),
  player(command('finishes', 'Показать финиши игрока.'), { required: false }),
  player(query(command('compare', 'Сравнить игроков. Без параметра player используется сохранённый ник.'), 'opponent', 'Точный ник или ID соперника.'), { required: false }),
  command('clan', 'Показать информацию о клане.')
    .addSubcommand(sub => clan(sub.setName('info').setDescription('Показать карточку клана.')))
    .addSubcommand(sub => clan(sub.setName('members').setDescription('Показать состав клана.')))
    .addSubcommand(sub => clan(sub.setName('stats').setDescription('Очки клана за неделю и месяц, лидеры состава.')))
    .addSubcommand(sub => clan(sub.setName('history').setDescription('История вступлений и выходов.')))
    .addSubcommand(sub => clan(sub.setName('activity').setDescription('Последние финиши участников клана.'))),
  command('top', 'Показать рейтинг Eternal Gores.')
    .addSubcommand(sub => topMode(sub.setName('players').setDescription('Рейтинг игроков по очкам.'), true))
    .addSubcommand(sub => topMode(sub.setName('clans').setDescription('Рейтинг кланов по очкам.'), false)),
  query(command('map', 'Найти карту Eternal Gores.'), 'name', 'Название карты или ID в формате #123.', { autocomplete: true }),
  query(command('records', 'Рекорды карты и доступные реплеи.'), 'name', 'Название карты или #ID.', { autocomplete: true })
    .addStringOption(option => option.setName('mode').setDescription('Зачёт').addChoices(
      { name: 'Личный', value: 'solo' }, { name: 'Командный', value: 'team' })),
  command('daily', 'Показать карту дня.'),
  command('servers', 'Показать онлайн на игровых серверах.')
    .addStringOption(option => option.setName('region').setDescription('Регион серверов.').addChoices(
      { name: 'Россия', value: 'eu:ru' }, { name: 'Германия', value: 'eu:de' }, { name: 'США', value: 'na:us' }))
    .addStringOption(option => option.setName('filter').setDescription('Часть названия карты.').setMaxLength(100)),
  ...subscriptionCommands,
].map(builder => builder.toJSON());

export async function registerCommands(client, guildId) {
  const manager = client.application.commands;
  const existing = await manager.fetch({ guildId, withLocalizations: true });
  const retired = existing.find(item => item.name === 'ping' && item.type === ApplicationCommandType.ChatInput);
  if (retired) await manager.delete(retired.id, guildId);

  for (const command of commands) {
    // Discord only accepts interaction contexts on global commands.
    const data = guildId ? { ...command, contexts: undefined } : command;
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

export const guide = {
  view: 'help',
  commands: [
    { usage: '/help', description: 'Гайд по командам' },
    { usage: '/home', description: 'Личная сводка' },
    { usage: '/set', description: 'Сохранение и сброс ника' },
    { usage: '/profile', description: 'Профиль игрока' },
    { usage: '/player', description: 'Профиль игрока' },
    { usage: '/progress', description: 'Прогресс по сложностям' },
    { usage: '/stats', description: 'Динамика и напарники' },
    { usage: '/finishes', description: 'Финиши и реплеи' },
    { usage: '/compare', description: 'Сравнение двух игроков' },
    { usage: '/clan info', description: 'Карточка клана' },
    { usage: '/clan members', description: 'Состав клана' },
    { usage: '/clan stats', description: 'Очки за неделю и месяц' },
    { usage: '/clan history', description: 'История состава' },
    { usage: '/clan activity', description: 'Финиши участников' },
    { usage: '/top players', description: 'Рейтинг игроков' },
    { usage: '/top clans', description: 'Рейтинг кланов' },
    { usage: '/map', description: 'Поиск карты' },
    { usage: '/records', description: 'Рекорды карты' },
    { usage: '/daily', description: 'Карта дня' },
    { usage: '/servers', description: 'Онлайн на серверах' },
    { usage: '/subscribe', description: 'Включить уведомления' },
    { usage: '/subscriptions', description: 'Подписки сервера' },
    { usage: '/unsubscribe', description: 'Отключить уведомления' },
  ],
  example: '/profile player:RoflikBEST',
  nicknameExample: '/set nickname:RoflikBEST',
};

export const help = [
  '**Команды Eternal Gores**',
  ...guide.commands.map(({ usage, description }) => `\`${usage}\` — ${description}`),
  `Сохраните ник командой \`${guide.nicknameExample}\`, затем вызывайте \`/profile\` без параметров. Команда \`/set\` без параметров открывает настройки ника.`,
  'Сохранённый профиль также используется в `/stats`, `/progress`, `/finishes` и `/compare opponent:ник`. Команды `/clan` без указания клана открывают ваш клан.',
  'Для управления подписками нужно право «Управлять сервером».',
  `Другого игрока можно найти по точному нику (\`${guide.example}\`) или по ID с префиксом \`#\` (\`/profile player:#11\`).`,
].join('\n');
