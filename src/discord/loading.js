import { ComponentType, MessageFlags } from 'discord.js';
import { cardPayload } from './container.js';

const viewLabels = new Map([
  ['help', 'справку'],
  ['home', 'вашу сводку'],
  ['home-list', 'подборку'],
  ['stats', 'динамику игрока'],
  ['records', 'рекорды карты'],
  ['clan-stats', 'статистику клана'],
  ['clan-activity', 'финиши клана'],
  ['clan-history', 'историю клана'],
  ['profile', 'профиль'],
  ['progress', 'прогресс'],
  ['finishes', 'финиши'],
  ['compare', 'сравнение'],
  ['points', 'топ игроков'],
  ['clans', 'топ кланов'],
  ['clan', 'клан'],
  ['members', 'состав клана'],
  ['map', 'карту'],
  ['daily', 'карту дня'],
  ['servers', 'серверы'],
  ['server', 'список игроков'],
  ['personal', 'ваши результаты'],
]);

function originalPayload(message) {
  const files = [...message.attachments.values()];
  const attachmentURLs = new Map(files.map(file => [file.url, `attachment://${file.name}`]));
  const components = message.components.map(component => structuredClone(component.toJSON()));
  for (const component of components) {
    const children = component.type === ComponentType.Container ? component.components : [component];
    for (const child of children) {
      if (child.type !== ComponentType.MediaGallery) continue;
      for (const item of child.items) {
        const url = attachmentURLs.get(item.media.url);
        if (url) item.media = { url };
      }
    }
  }
  return {
    flags: MessageFlags.IsComponentsV2, allowedMentions: { parse: [] },
    components, attachments: files.map(file => ({ id: file.id })),
  };
}

export async function withLoading(interaction, state, work, delay = 350) {
  const payload = cardPayload({ description: `⏳ Загружаю ${viewLabels.get(state?.view) ?? 'данные'}…` });
  let original;
  let loading;
  const timer = setTimeout(() => {
    loading = (async () => {
      if (interaction.message) {
        original = originalPayload(interaction.message);
        // V2 only displays media referenced by a component. Retain the file
        // for rollback without showing the old picture while the new one loads.
        payload.attachments = [...original.attachments];
      }
      await interaction.editReply(payload);
    })().catch(() => {
      // The final edit can still succeed if the loading edit fails.
    });
  }, delay);

  try {
    return await work(async finalPayload => {
      clearTimeout(timer);
      await loading;
      return interaction.editReply(finalPayload);
    });
  } catch (error) {
    clearTimeout(timer);
    await loading;
    if (original) {
      try {
        await interaction.editReply(original);
      } catch {
        // Preserve the work error if the message cannot be restored.
      }
    }
    throw error;
  } finally {
    clearTimeout(timer);
  }
}
