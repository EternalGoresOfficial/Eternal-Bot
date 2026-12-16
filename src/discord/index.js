import { randomUUID } from 'node:crypto';
import { ActionRowBuilder, MessageFlags, ModalBuilder, PermissionFlagsBits, TextInputBuilder, TextInputStyle } from 'discord.js';
import { commands, guide, help } from './commands.js';
import { action, buttonRows, limit, safe, selectionRow } from './components.js';
import { fallback, heading, navigation, nextMode, nextSort, ownerId } from './views.js';
import { cardPayload } from './container.js';
import { withLoading } from './loading.js';

export { registerCommands } from './commands.js';

const namespace = 'eternal';
const mentionPolicy = { parse: [], repliedUser: false };
const supported = new Set(commands.map(command => command.name));
const titles = { player: 'Игрок', clan: 'Клан', map: 'Карта' };
const maxSessions = 1000;
const sessionsTtl = 15 * 60 * 1000;

const personalProfile = name => name === 'profile' || name === 'player';
const bindHint = 'Привяжите профиль командой `/set nickname:RoflikBEST` со своим ником.';

function initial(interaction, preferences) {
  const { commandName, options } = interaction;
  if (['player', 'profile', 'progress', 'finishes', 'compare'].includes(commandName)) {
    const personal = personalProfile(commandName);
    const query = options.getString('player', !personal);
    if (personal && query == null) {
      const id = preferences.get(interaction.user.id);
      return id === undefined ? null : { state: { view: 'profile', id } };
    }
    const pending = [{ kind: 'player', query, field: 'id' }];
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
  if (id === 'other-profile') return move({ view: 'profile', id: state.otherId });
  if (id === 'select') {
    const index = selectIndex(value, (matches ?? menu).length);
    if (index < 0) return null;
    if (matches) return {
      state: { ...state, [pending[0].field]: matches[index].id },
      pending: pending.slice(1), history, corrections: session.corrections,
    };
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

export function createHandler({ service, render, preferences = new Map(), now = Date.now, ttl = sessionsTtl }) {
  const sessions = new Map();
  // Unlike player data, the guide only changes with a new release.
  let guideImage;
  async function renderCard(model) {
    if (model.view !== 'help') return render(model);
    guideImage ??= render(guide).catch(error => {
      guideImage = undefined;
      throw error;
    });
    return guideImage;
  }
  const notice = (interaction, content) => interaction.reply({ content, flags: MessageFlags.Ephemeral, allowedMentions: mentionPolicy });

  function invalidateUnlink(owner) {
    for (const [key, session] of sessions) {
      if (session.owner === owner && session.unlinkId !== undefined) sessions.delete(key);
    }
  }

  async function setProfile(interaction) {
    const owner = interaction.user.id;
    const nickname = interaction.options.getString('nickname');
    if (nickname == null) {
      let id;
      try {
        id = preferences.get(owner);
      } catch (error) {
        return notice(interaction, explanation(error));
      }
      if (id === undefined) return notice(interaction, `Профиль ещё не привязан. ${bindHint}`);
      const key = randomUUID();
      const components = buttonRows([action('unlink', 'Отвязать профиль')], `${namespace}:${key}`);
      prune();
      sessions.set(key, { owner, unlinkId: id, expires: now() + ttl });
      return interaction.reply({ content: `Привязан профиль **#${id}**.`, components, flags: MessageFlags.Ephemeral, allowedMentions: mentionPolicy });
    }
    await interaction.deferReply({ flags: MessageFlags.Ephemeral });
    let content;
    try {
      const query = nickname.trim();
      const matches = await service.resolve('player', query);
      const match = matches.length === 1 && matches[0];
      if (match && !match.suggested && (/^#\d+$/.test(query) || match.name === query)) {
        const player = await service.getPlayer(match.id);
        preferences.set(owner, match.id);
        invalidateUnlink(owner);
        content = `Привязан профиль **${safe(player.username)}** (#${match.id}). Теперь можно открыть его командой \`/profile\`.`;
      } else if (matches.length) {
        const choices = matches.slice(0, 10).map(item => `• ${safe(limit(item.name, 32))} (#${item.id})`).join('\n');
        content = `Укажите точный ник или #ID в команде \`/set\`. Возможные совпадения:\n${choices}`;
      } else {
        content = 'Игрок не найден. Повторите `/set` с точным ником или #ID.';
      }
    } catch (error) {
      content = explanation(error);
    }
    return interaction.editReply({ content, allowedMentions: mentionPolicy });
  }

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

  function show(interaction, request) {
    return withLoading(interaction, request.state, edit => buildReply(interaction, request, edit));
  }

  async function buildReply(interaction, request, edit) {
    let { state, pending = [], history = [] } = request;
    const corrections = [...(request.corrections ?? [])];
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
        Object.assign(session, { pending, matches, corrections });
        session.actions.add('select');
        const options = matches.map(match => ({ label: match.name, description: `#${match.id}` }));
        const groups = [[selectionRow(options, prefix)]];
        if (history.length) {
          session.actions.add('back');
          groups.push(buttonRows([action('back', 'Назад', { emoji: '↩️' })], prefix));
        }
        await edit(cardPayload({
          description: matches.some(match => match.suggested)
            ? `Возможно, вы имели в виду одного из этих игроков? Выберите ник для «${safe(limit(query, 100))}».`
            : `${titles[kind]} · несколько совпадений для «${safe(limit(query, 100))}».`, groups,
        }));
        prune();
        sessions.set(key, { ...session, expires: now() + ttl });
        return;
      }
      if (matches[0].suggested) corrections.push(field);
      state = { ...state, [field]: matches[0].id };
      pending = pending.slice(1);
    }
    if (state.view === 'compare' && state.id === state.otherId) {
      const error = new Error('Для сравнения выберите двух разных игроков.');
      error.status = 400;
      throw error;
    }
    const model = state.view === 'help' ? guide : await service.load(state);
    state = { ...state, page: model.page ?? state.page };
    const { groups, actions, menu } = navigation(model, state, history.at(-1) ?? false, prefix);
    session.actions = actions;
    const correctedNames = corrections.map(field => field === 'otherId' ? model.other : model.player)
      .filter(player => player?.username).map(player => `**${safe(player.username)}**`);
    const suggestion = correctedNames.length ? `Возможно, вы имели в виду ${correctedNames.join(' и ')}?` : null;
    const description = [suggestion, state.view === 'help' ? help : fallback(model, state)].filter(Boolean).join('\n');
    const canAttach = interaction.appPermissions?.has(PermissionFlagsBits.AttachFiles) ?? true;
    let image;
    if (canAttach) {
      try {
        image = await renderCard(model);
      } catch {
        // Text and all navigation remain available when image rendering fails.
      }
    }
    const hasImage = Buffer.isBuffer(image) && image.length > 0 &&
      image.length <= (interaction.attachmentSizeLimit ?? 10 * 1024 * 1024);
    const payload = { description, heading: suggestion ?? heading(model, state), groups };
    if (hasImage) {
      try {
        await edit(cardPayload({ ...payload, image }));
      } catch {
        await edit(cardPayload(payload));
      }
    } else {
      await edit(cardPayload(payload));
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
      if (interaction.commandName === 'set') return setProfile(interaction);
      if (!supported.has(interaction.commandName)) return;
      let request;
      try {
        request = initial(interaction, preferences);
      } catch (error) {
        return notice(interaction, explanation(error));
      }
      if (!request) return notice(interaction, `Профиль ещё не привязан. ${bindHint} Или укажите игрока, например \`/profile player:RoflikBEST\`.`);
      await interaction.deferReply();
      try {
        await show(interaction, request);
      } catch (error) {
        await interaction.editReply(cardPayload({ description: explanation(error) }));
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
    if (session.unlinkId !== undefined) {
      if (id !== 'unlink' || modal || select) {
        return notice(interaction, 'Эта кнопка устарела. Откройте настройки командой `/set`.');
      }
      try {
        if (preferences.get(session.owner) !== session.unlinkId) {
          return notice(interaction, 'Эта кнопка устарела. Откройте настройки командой `/set`.');
        }
        preferences.delete(session.owner);
        invalidateUnlink(session.owner);
      } catch {
        return notice(interaction, 'Не удалось отвязать профиль. Попробуйте чуть позже.');
      }
      return interaction.update({ content: 'Профиль отвязан.', components: [], allowedMentions: mentionPolicy });
    }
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
