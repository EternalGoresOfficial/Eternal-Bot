import { randomUUID } from 'node:crypto';
import { ActionRowBuilder, MessageFlags, ModalBuilder, PermissionFlagsBits, TextInputBuilder, TextInputStyle } from 'discord.js';
import { commands, help } from './commands.js';
import { action, buttonRows, limit, safe, selectionRow } from './components.js';
import { controls, fallback, heading, nextMode, nextSort, ownerId, shortcuts } from './views.js';

export { registerCommands } from './commands.js';

const namespace = 'eternal';
const mentionPolicy = { parse: [], repliedUser: false };
const supported = new Set(commands.map(command => command.name));
const titles = { player: 'Игрок', clan: 'Клан', map: 'Карта' };
const maxSessions = 1000;
const sessionsTtl = 15 * 60 * 1000;

function initial(interaction) {
  const { commandName, options } = interaction;
  if (['player', 'profile', 'progress', 'finishes', 'compare'].includes(commandName)) {
    const pending = [{ kind: 'player', query: options.getString('player', true), field: 'id' }];
    if (commandName === 'compare') pending.push({ kind: 'player', query: options.getString('opponent', true), field: 'otherId' });
    return { state: { view: commandName === 'player' ? 'profile' : commandName }, pending };
  }
  if (commandName === 'clan') {
    const view = options.getSubcommand() === 'members' ? 'members' : 'clan';
    return { state: { view, sort: 'points' }, pending: [{ kind: 'clan', query: options.getString('clan', true), field: 'id' }] };
  }
  if (commandName === 'top') {
    const view = options.getSubcommand() === 'players' ? 'points' : 'clans';
    return { state: { view, mode: options.getString('mode') ?? (view === 'points' ? 'points' : 'total') } };
  }
  if (commandName === 'map') {
    return { state: { view: 'map' }, pending: [{ kind: 'map', query: options.getString('name', true), field: 'id' }] };
  }
  if (commandName === 'servers') {
    return { state: { view: 'servers', region: options.getString('region') ?? undefined, filter: options.getString('filter')?.trim() || undefined } };
  }
  return { state: { view: commandName } };
}

function explanation(error) {
  if (error.status === 429) {
    const delay = Math.ceil(Number(error.retryAfter));
    return Number.isFinite(delay) && delay > 0 ? `Сайт ограничил частоту запросов. Повторите через ${delay} сек.` : 'Сайт ограничил частоту запросов. Попробуйте чуть позже.';
  }
  if (error.status && error.message) return safe(error.message).slice(0, 1000);
  return 'Не удалось получить данные Eternal Gores. Попробуйте чуть позже.';
}

function selectIndex(value, count) {
  if (!/^\d{1,2}$/.test(value ?? '')) return -1;
  const index = Number(value);
  return index < count ? index : -1;
}

function navigate(session, id, value) {
  const { state, pending = [], matches, menu, history } = session;
  const back = [...history, state].slice(-8);
  const move = next => ({ state: next, history: back });
  if (id === 'back') return { state: history.at(-1), history: history.slice(0, -1) };
  if (id === 'select') {
    const index = selectIndex(value, (matches ?? menu).length);
    if (index < 0) return null;
    if (matches) return { state: { ...state, [pending[0].field]: matches[index].id }, pending: pending.slice(1), history };
    const entry = menu[index];
    return move(entry.state);
  }
  if (id === 'next' || id === 'previous') return { state: { ...state, page: state.page + (id === 'next' ? 1 : -1) }, history };
  if (id === 'mode') return { state: { ...state, page: 1, mode: nextMode(state) }, history };
  if (id === 'sort') return { state: { ...state, page: 1, sort: nextSort(state) }, history };
  if (id === 'compare-modal') {
    return { ...move({ view: 'compare', id: state.id }), pending: [{ kind: 'player', field: 'otherId', query: value }] };
  }
  if (id === 'clan' || id === 'members') {
    if (session.clanId) return move({ view: 'clan', id: session.clanId, playerId: state.id, sort: 'points' });
    return move({ view: id, id: state.id, playerId: state.playerId, sort: state.sort ?? 'points' });
  }
  if (id === 'points' || id === 'clans') return move({ view: id, mode: id === 'points' ? 'points' : 'total' });
  if (id === 'map' || id === 'daily') return move({ view: id, id: id === 'map' ? session.mapId : undefined, playerId: state.playerId });
  if (id === 'profile' && ['clan', 'members'].includes(state.view)) {
    const playerId = state.playerId ?? session.ownerPlayerId;
    return playerId ? move({ view: id, id: playerId }) : null;
  }
  return move({ view: id, id: state.playerId ?? state.id });
}

function opponentModal(customId) {
  const input = new TextInputBuilder().setCustomId('opponent').setLabel('Ник или #ID игрока')
    .setStyle(TextInputStyle.Short).setRequired(true).setMaxLength(100);
  return new ModalBuilder().setCustomId(customId).setTitle('Сравнить игроков')
    .addComponents(new ActionRowBuilder().addComponents(input));
}

export function createHandler({ service, render, now = Date.now, ttl = sessionsTtl }) {
  const sessions = new Map();
  const notice = (interaction, content) => interaction.reply({ content, flags: MessageFlags.Ephemeral, allowedMentions: mentionPolicy });

  function prune() {
    for (const [key, session] of sessions) {
      if (session.expires <= now() && !session.busy) sessions.delete(key);
    }
    while (sessions.size >= maxSessions) {
      const available = [...sessions].find(([, session]) => !session.busy);
      if (!available) break;
      sessions.delete(available[0]);
    }
  }

  async function show(interaction, request) {
    let { state, pending = [], history = [] } = request;
    state = { page: 1, ...state };
    const key = randomUUID();
    const prefix = `${namespace}:${key}`;
    const session = { state, history, owner: interaction.user.id, actions: new Set() };
    while (pending.length) {
      const { kind, query, field } = pending[0];
      const matches = await service.resolve(kind, query);
      if (!matches.length) {
        const error = new Error(`${titles[kind]} по запросу «${limit(query, 100)}» не найден${kind === 'map' ? 'а' : ''}. Проверьте имя или укажите #ID.`);
        error.status = 404;
        throw error;
      }
      if (matches.length > 1) {
        Object.assign(session, { pending, matches });
        session.actions.add('select');
        const options = matches.map(match => ({ label: match.name, description: `#${match.id}` }));
        const components = [selectionRow(options, prefix)];
        if (history.length) {
          session.actions.add('back');
          components.push(...buttonRows([action('back', 'Назад')], prefix));
        }
        await interaction.editReply({ content: `${titles[kind]} · несколько совпадений для «${safe(limit(query, 100))}».`, attachments: [], components, allowedMentions: mentionPolicy });
        prune();
        sessions.set(key, { ...session, expires: now() + ttl });
        return;
      }
      state = { ...state, [field]: matches[0].id };
      pending = pending.slice(1);
    }
    if (state.view === 'compare' && state.id === state.otherId) {
      const error = new Error('Для сравнения выберите двух разных игроков.');
      error.status = 400;
      throw error;
    }
    const model = await service.load(state);
    state = { ...state, page: model.page ?? state.page };
    const buttons = controls(model, state);
    if (history.length) buttons.push(action('back', 'Назад'));
    for (const item of buttons) if (item?.id && !item.disabled) session.actions.add(item.id);
    const components = buttonRows(buttons, prefix);
    const menu = shortcuts(model, state);
    if (menu.length) {
      session.actions.add('select');
      const placeholder = state.view === 'finishes' ? 'Открыть карту из списка'
        : state.view === 'clans' ? 'Открыть клан из списка' : 'Открыть профиль игрока';
      components.push(selectionRow(menu, prefix, placeholder));
    }
    const description = fallback(model, state);
    const canAttach = interaction.appPermissions?.has(PermissionFlagsBits.AttachFiles) ?? true;
    let image;
    if (canAttach) {
      try {
        image = await render(model);
      } catch {
        // Text and all navigation remain available when image rendering fails.
      }
    }
    const hasImage = Buffer.isBuffer(image) && image.length > 0 &&
      image.length <= (interaction.attachmentSizeLimit ?? 10 * 1024 * 1024);
    const payload = { content: description.slice(0, 1980), attachments: [], components, allowedMentions: mentionPolicy };
    if (hasImage) {
      try {
        // discord.js appends upload metadata to the supplied attachments array.
        // Keep the text retry independent of that array.
        await interaction.editReply({ ...payload, attachments: [], content: heading(model, state),
          files: [{ attachment: image, name: 'eternal-gores.png', description: description.slice(0, 1000) }],
        });
      } catch {
        await interaction.editReply(payload);
      }
    } else {
      await interaction.editReply(payload);
    }
    if (session.actions.size) {
      prune();
      sessions.set(key, {
        ...session, state, menu, expires: now() + ttl,
        clanId: model.player?.clan?.id, mapId: model.map?.id, ownerPlayerId: ownerId(model),
      });
    }
  }

  return async function handle(interaction) {
    if (interaction.isAutocomplete()) {
      if (interaction.commandName !== 'map') return;
      let choices = [];
      let timeout;
      try {
        const deadline = new Promise(resolve => { timeout = setTimeout(() => resolve([]), 2200); });
        choices = await Promise.race([service.autocomplete('map', interaction.options.getFocused()), deadline]);
      } catch {
        // Discord expects a response even if the catalog is unavailable.
      } finally {
        clearTimeout(timeout);
      }
      return interaction.respond(choices.slice(0, 25).map(({ name, value }) => ({ name: limit(name, 100), value })));
    }
    if (interaction.isChatInputCommand()) {
      if (!supported.has(interaction.commandName)) return;
      if (interaction.commandName === 'help' || interaction.commandName === 'ping') {
        return interaction.reply({ content: interaction.commandName === 'help' ? help : 'Понг от Eternal Gores!', allowedMentions: mentionPolicy });
      }
      await interaction.deferReply();
      try {
        await show(interaction, initial(interaction));
      } catch (error) {
        await interaction.editReply({ content: explanation(error), allowedMentions: mentionPolicy });
      }
      return;
    }
    const modal = interaction.isModalSubmit();
    const select = interaction.isStringSelectMenu();
    if (!modal && !select && !interaction.isButton()) return;
    if (!interaction.customId.startsWith(`${namespace}:`)) return;
    const [, key, id] = interaction.customId.split(':');
    const session = sessions.get(key);
    if (!session || session.expires <= now()) return notice(interaction, 'Эта карточка устарела. Запустите команду ещё раз.');
    if (session.owner !== interaction.user.id) return notice(interaction, 'Этими кнопками может пользоваться автор команды.');
    if (session.busy) return notice(interaction, 'Карточка уже обновляется. Повторите чуть позже.');
    if (!session.actions.has(id) || (select !== (id === 'select')) || (modal && (id !== 'compare-modal' || !interaction.isFromMessage()))) {
      return notice(interaction, 'Это действие для карточки недоступно.');
    }
    if (id === 'compare-modal' && !modal) return interaction.showModal(opponentModal(interaction.customId));
    const value = modal ? interaction.fields.getTextInputValue('opponent') : select ? interaction.values[0] : undefined;
    const request = navigate(session, id, value);
    if (!request) return notice(interaction, 'Выберите один из показанных вариантов.');
    session.busy = true;
    try {
      await interaction.deferUpdate();
      try {
        await show(interaction, request);
        sessions.delete(key);
      } catch (error) {
        await interaction.followUp({ content: explanation(error), flags: MessageFlags.Ephemeral, allowedMentions: mentionPolicy });
      }
    } finally {
      session.busy = false;
    }
  };
}
