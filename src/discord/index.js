import { randomUUID } from 'node:crypto';
import { ActionRowBuilder, MessageFlags, ModalBuilder, PermissionFlagsBits, TextInputBuilder, TextInputStyle } from 'discord.js';
import { commands, guide, help } from './commands.js';
import { action, buttonRows, limit, safe, selectionRow } from './components.js';
import { fallback, heading, navigation, nextMode, nextSort, ownerId } from './views.js';
import { cardPayload } from './container.js';
import { withLoading } from './loading.js';
import { homeListPanel, personalPanel, serverPanel } from './details.js';
import { handleSubscription, isSubscriptionCommand } from './subscriptions.js';

export { registerCommands } from './commands.js';

const namespace = 'eternal';
const mentionPolicy = { parse: [], repliedUser: false };
const supported = new Set(commands.map(command => command.name));
const titles = { player: 'Игрок', clan: 'Клан', map: 'Карта' };
const maxSessions = 1000;
const sessionsTtl = 15 * 60 * 1000;

const bindHint = 'Привяжите профиль командой `/set nickname:RoflikBEST` со своим ником.';
const differentPlayers = 'Для сравнения выберите двух разных игроков.';
const privateActions = new Set(['mine', 'compare-me', 'personal']);
const searches = new Map([
  ['find-player', ['player', 'profile', 'Найти игрока', 'Ник или #ID игрока']],
  ['find-map', ['map', 'map', 'Найти карту', 'Название карты или #ID']],
  ['find-clan', ['clan', 'clan', 'Найти клан', 'Название, тег или #ID клана']],
]);

function initial(interaction, preferences) {
  const { commandName, options } = interaction;
  if (['player', 'profile', 'progress', 'stats', 'finishes', 'compare'].includes(commandName)) {
    const state = { view: commandName === 'player' ? 'profile' : commandName };
    const query = options.getString('player');
    const pending = [];
    if (query == null) {
      state.id = preferences.get(interaction.user.id);
      if (!state.id) return null;
    } else pending.push({ kind: 'player', query, field: 'id' });
    if (commandName === 'compare') pending.push({ kind: 'player', query: options.getString('opponent', true), field: 'otherId' });
    return { state, pending };
  }
  if (commandName === 'clan') {
    const sub = options.getSubcommand();
    const view = sub === 'members' ? 'members' : sub === 'info' ? 'clan' : `clan-${sub}`;
    const state = { view, sort: 'points' };
    const query = options.getString('clan');
    if (query != null) return { state, pending: [{ kind: 'clan', query, field: 'id' }] };
    const clanOf = preferences.get(interaction.user.id);
    return clanOf ? { state, clanOf } : null;
  }
  if (commandName === 'top') {
    const view = options.getSubcommand() === 'players' ? 'points' : 'clans';
    return { state: { view, mode: options.getString('mode') ?? (view === 'points' ? 'points' : 'total') } };
  }
  if (commandName === 'map' || commandName === 'records') {
    const state = { view: commandName };
    if (commandName === 'records') state.mode = options.getString('mode') ?? 'solo';
    return { state, pending: [{ kind: 'map', query: options.getString('name', true), field: 'id' }] };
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
  if (!/^(?:0|[1-9]\d?)$/.test(value ?? '')) return -1;
  const index = Number(value);
  return index < count ? index : -1;
}

function navigate(session, id, value, savedId) {
  const { state, pending = [], matches, menu, history } = session;
  const back = [...history, state].slice(-8);
  const move = next => ({ state: next, history: back });
  if (id === 'refresh') return { state, history };
  if (id === 'help') return move({ view: 'help' });
  if (id === 'home') return move({ view: 'home' });
  if (['latestMaps', 'popularMaps', 'news', 'activity'].includes(id)) return move({ view: 'home-list', section: id });
  if (id === 'records') return move({ view: 'records', id: session.mapId, mode: 'solo', playerId: state.playerId });
  if (id === 'stats') return move({ view: 'stats', id: state.id });
  if (id.startsWith('clan-')) return move({ view: id, id: state.id, playerId: state.playerId });
  if (searches.has(id)) {
    const [kind, view] = searches.get(id);
    return { ...move({ view }), pending: [{ kind, query: value, field: 'id' }] };
  }
  if (id === 'mine') return move({ view: 'profile', id: savedId });
  if (id === 'compare-me') return move({ view: 'compare', id: state.id, otherId: savedId });
  if (id === 'personal') return move({ view: 'personal', source: state, mapId: session.mapId, title: session.title });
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
  if (id === 'points' || id === 'clans') {
    const mode = state.mode === 'weekly' ? 'weekly' : id === 'points' ? 'points' : 'total';
    return move({ view: id, mode });
  }
  if (id === 'daily') return move({ view: 'daily' });
  if (id === 'map') return move({ view: 'map', id: session.mapId, playerId: state.playerId });
  if (id === 'profile' && ['clan', 'members'].includes(state.view)) {
    const playerId = state.playerId ?? session.ownerPlayerId;
    return playerId ? move({ view: id, id: playerId }) : null;
  }
  return move({ view: id, id: state.playerId ?? state.id });
}

function queryModal(customId, id) {
  const search = searches.get(id);
  const field = search ? 'query' : id === 'bind' ? 'nickname' : 'opponent';
  const title = search?.[2] ?? (id === 'bind' ? 'Выбрать свой профиль' : 'Сравнить игроков');
  const input = new TextInputBuilder().setCustomId(field).setLabel(search?.[3] ?? 'Ник или #ID игрока')
    .setStyle(TextInputStyle.Short).setRequired(true).setMaxLength(100);
  return new ModalBuilder().setCustomId(customId).setTitle(title)
    .addComponents(new ActionRowBuilder().addComponents(input));
}

export function createHandler({ service, render, preferences = new Map(), subscriptions, now = Date.now, ttl = sessionsTtl }) {
  const sessions = new Map();
  const privateRequests = new Set();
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

  function invalidateSettings(owner) {
    for (const [key, session] of sessions) {
      if (session.owner === owner && session.settings) sessions.delete(key);
    }
  }

  function settingsPanel(owner, id, content) {
    const key = randomUUID();
    const components = buttonRows(`${namespace}:${key}`, [
      id && action('unlink', 'Отвязать профиль'),
      action('bind', id ? 'Сменить игрока' : 'Выбрать игрока', { primary: true }),
    ]);
    prune();
    sessions.set(key, { owner, settings: true, unlinkId: id, expires: now() + ttl });
    return { content, components, allowedMentions: mentionPolicy };
  }

  async function setProfile(interaction, nickname) {
    const owner = interaction.user.id;
    if (nickname == null) {
      let id;
      try {
        id = preferences.get(owner);
      } catch (error) {
        return notice(interaction, explanation(error));
      }
      const content = id ? `Привязан профиль **#${id}**. Откройте его командой \`/profile\`.` : `Профиль ещё не привязан. ${bindHint}`;
      return interaction.reply({ ...settingsPanel(owner, id, content), flags: MessageFlags.Ephemeral });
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
        invalidateSettings(owner);
        content = `Привязан профиль **${safe(player.username)}** (#${match.id}). Теперь можно открыть его командой \`/profile\`.`;
      } else if (matches.length) {
        const choices = matches.slice(0, 10).map(item => `• ${safe(limit(item.name, 32))} (#${item.id})`).join('\n');
        content = `Укажите точный ник или #ID в команде \`/set\`. Возможные совпадения:\n${choices}`;
      } else {
        content = 'Игрок не найден. Повторите `/set` с точным ником или #ID.';
      }
    } catch (error) {
      return interaction.editReply({ content: explanation(error), allowedMentions: mentionPolicy });
    }
    return interaction.editReply(settingsPanel(owner, preferences.get(owner), content));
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

  function show(interaction, request, updating = false) {
    // A component may start a new private reply. Its source message and
    // attachments belong only to the original interaction.
    const target = updating ? interaction : { editReply: payload => interaction.editReply(payload) };
    return withLoading(target, request.state, edit => buildReply(interaction, request, edit));
  }

  async function newReply(interaction, request, privateReply = false) {
    await interaction.deferReply(privateReply ? { flags: MessageFlags.Ephemeral } : undefined);
    try {
      await show(interaction, { ...request, privateReply });
    } catch (error) {
      await interaction.editReply(cardPayload({ description: explanation(error) }));
    }
  }

  async function buildReply(interaction, request, edit) {
    let { state, pending = [], history = [] } = request;
    const corrections = [...(request.corrections ?? [])];
    state = { page: 1, ...state };
    const key = randomUUID();
    const prefix = `${namespace}:${key}`;
    const session = { state, history, owner: interaction.user.id, actions: new Set(), privateReply: request.privateReply };
    if (request.clanOf) {
      const id = await service.playerClanId(request.clanOf);
      if (!id) {
        return edit(cardPayload({ description: 'У сохранённого игрока нет клана. Можно указать другой клан в параметре `clan`.' }));
      }
      state = { ...state, id };
    }
    while (pending.length) {
      const { kind, query, field } = pending[0];
      const results = await service.resolve(kind, query);
      if (!results.length) {
        const error = new Error(`${titles[kind]} по запросу «${limit(query, 100)}» не найден${kind === 'map' ? 'а' : ''}. Проверьте имя или укажите #ID.`);
        error.status = 404;
        throw error;
      }
      const matches = (state.view === 'compare' && field === 'otherId'
        ? results.filter(match => match.id !== state.id) : results).slice(0, 25);
      if (!matches.length) throw Object.assign(new Error(differentPlayers), { status: 400 });
      // Require a selection when excluding the current player narrowed an ambiguous query.
      if (results.length > 1) {
        Object.assign(session, { state, pending, matches, corrections });
        session.actions.add('select');
        const options = matches.map(match => ({ label: match.name, description: `#${match.id}` }));
        const controls = [selectionRow(options, prefix)];
        if (history.length) {
          session.actions.add('back');
          controls.push(...buttonRows(prefix, [action('back', 'Назад', { emoji: '↩️' })]));
        }
        await edit(cardPayload({
          description: matches.some(match => match.suggested)
            ? `Возможно, вы имели в виду одного из этих игроков? Выберите ник для «${safe(limit(query, 100))}».`
            : `${titles[kind]} · несколько совпадений для «${safe(limit(query, 100))}».`, groups: [controls],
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
      throw Object.assign(new Error(differentPlayers), { status: 400 });
    }
    if (['personal', 'server', 'home-list'].includes(state.view)) {
      let panel;
      if (state.view === 'personal') {
        const savedId = preferences.get(session.owner);
        const result = savedId && await service.personal({ ...state.source, mapId: state.mapId }, savedId);
        panel = personalPanel(result, state, savedId, prefix);
      } else if (state.view === 'home-list') {
        panel = homeListPanel(await service.load({ view: 'home' }), state, prefix);
      } else {
        panel = serverPanel(await service.load(state), state, prefix);
      }
      await edit(cardPayload(panel));
      prune();
      sessions.set(key, { ...session, state: { ...state, page: panel.page ?? 1 }, actions: panel.actions,
        mapId: panel.mapId, clanId: panel.clanId, menu: panel.menu, expires: now() + ttl });
      return;
    }
    // Keep saved IDs out of the navigation history and resolve them again on refresh.
    const savedId = ['home', 'profile'].includes(state.view) ? preferences.get(session.owner) : undefined;
    const model = state.view === 'help' ? guide : await service.load(state.view === 'home'
      ? { ...state, id: savedId } : state);
    state = { ...state, page: model.page ?? state.page };
    const { groups, actions, menu } = navigation(model, state, history.at(-1), prefix, savedId);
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
        title: model.map?.name ?? model.clan?.name,
      });
    }
  }

  return async function handle(interaction) {
    if (interaction.isAutocomplete()) {
      if (!['map', 'records'].includes(interaction.commandName)) return;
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
      if (isSubscriptionCommand(interaction.commandName)) return handleSubscription(interaction, subscriptions);
      if (interaction.commandName === 'set') return setProfile(interaction, interaction.options.getString('nickname'));
      if (!supported.has(interaction.commandName)) return;
      let request;
      try {
        request = initial(interaction, preferences);
      } catch (error) {
        return notice(interaction, explanation(error));
      }
      if (!request) return setProfile(interaction);
      return newReply(interaction, request, request.state.view === 'home');
    }
    const modal = interaction.isModalSubmit();
    const select = interaction.isStringSelectMenu();
    if (!modal && !select && !interaction.isButton()) return;
    if (!interaction.customId.startsWith(`${namespace}:`)) return;
    const [, key, id] = interaction.customId.split(':');
    const session = sessions.get(key);
    if (!session || session.expires <= now()) return notice(interaction, 'Эта карточка устарела. Запустите команду ещё раз.');
    const viewer = session.owner !== interaction.user.id;
    if (viewer && (session.matches || session.settings || session.privateReply)) {
      return notice(interaction, 'Этот выбор может изменить только автор команды.');
    }
    if (session.settings) {
      if (id === 'bind' && !select) {
        if (!modal) return interaction.showModal(queryModal(interaction.customId, id));
        if (interaction.isFromMessage()) return setProfile(interaction, interaction.fields.getTextInputValue('nickname'));
      }
      if (id !== 'unlink' || !session.unlinkId || modal || select) {
        return notice(interaction, 'Эта кнопка устарела. Откройте настройки командой `/set`.');
      }
      try {
        if (preferences.get(session.owner) !== session.unlinkId) {
          return notice(interaction, 'Эта кнопка устарела. Откройте настройки командой `/set`.');
        }
        preferences.delete(session.owner);
        invalidateSettings(session.owner);
      } catch {
        return notice(interaction, 'Не удалось отвязать профиль. Попробуйте чуть позже.');
      }
      return interaction.update({ content: 'Профиль отвязан.', components: [], allowedMentions: mentionPolicy });
    }
    if (session.busy) return notice(interaction, 'Карточка уже обновляется. Повторите чуть позже.');
    const opensModal = id === 'compare-modal' || searches.has(id);
    if (!session.actions.has(id) || (select !== (id === 'select')) || (modal && (!opensModal || !interaction.isFromMessage()))) {
      return notice(interaction, 'Это действие для карточки недоступно.');
    }
    if (id === 'settings') return setProfile(interaction);
    if (opensModal && !modal) return interaction.showModal(queryModal(interaction.customId, id));
    let savedId;
    if (privateActions.has(id)) {
      try {
        savedId = preferences.get(interaction.user.id);
      } catch {
        return notice(interaction, 'Не удалось прочитать сохранённый профиль. Попробуйте позже.');
      }
      if (!savedId) return setProfile(interaction);
      if (id === 'compare-me' && savedId === session.state.id) {
        return notice(interaction, 'Это ваш сохранённый профиль. Нажмите «Сравнить» и введите ник другого игрока.');
      }
    }
    const value = modal ? interaction.fields.getTextInputValue(searches.has(id) ? 'query' : 'opponent') : select ? interaction.values[0] : undefined;
    const request = navigate(session, id, value, savedId);
    if (!request) return notice(interaction, 'Выберите один из показанных вариантов.');
    if (viewer || ((privateActions.has(id) || id === 'home') && !session.privateReply)) {
      const user = interaction.user.id;
      if (privateRequests.has(user)) return notice(interaction, 'Ваша карточка уже загружается.');
      privateRequests.add(user);
      try {
        return await newReply(interaction, request, true);
      } finally {
        privateRequests.delete(user);
      }
    }
    session.busy = true;
    try {
      await interaction.deferUpdate();
      try {
        await show(interaction, { ...request, privateReply: session.privateReply }, true);
        sessions.delete(key);
      } catch (error) {
        await interaction.followUp({ content: explanation(error), flags: MessageFlags.Ephemeral, allowedMentions: mentionPolicy });
      }
    } finally {
      session.busy = false;
    }
  };
}
