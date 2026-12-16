import assert from 'node:assert/strict';
import test from 'node:test';
import { ComponentType, ContainerBuilder, MessageFlags, MessagePayload } from 'discord.js';
import { buttonRows, selectionRow } from '../src/discord/components.js';
import { cardPayload, choicePayload } from '../src/discord/container.js';

const rows = (count, prefix) => buttonRows(Array.from({ length: count }, (_, index) => ({
  id: String(index),
  label: `Кнопка ${index}`,
})), prefix);

test('serializes a gallery upload with a single container and separated button groups', async () => {
  const image = Buffer.from('png');
  const payload = cardPayload({
    image,
    description: 'Профиль @everyone\n' + '🙂'.repeat(1024),
    heading: 'Профиль',
    groups: [[], rows(6, 'nav'), [], rows(1, 'links')],
  });
  assert.ok(payload.components[0] instanceof ContainerBuilder);
  assert.deepEqual(payload.attachments, []);
  const serialized = await MessagePayload.create({ client: { options: {} } }, payload).resolveBody().resolveFiles();
  const { body, files } = serialized;
  assert.equal(body.flags, MessageFlags.IsComponentsV2);
  assert.equal(body.content, undefined);
  assert.deepEqual(body.allowed_mentions, { parse: [], users: [], roles: [], replied_user: false });
  assert.equal(body.attachments.length, 1);
  assert.equal(body.components.length, 1);
  assert.equal(body.components[0].accent_color, undefined);
  const components = body.components[0].components;
  assert.deepEqual(components.map(({ type }) => type), [
    ComponentType.TextDisplay, ComponentType.MediaGallery, ComponentType.ActionRow,
    ComponentType.ActionRow, ComponentType.Separator, ComponentType.ActionRow,
  ]);
  assert.equal(components[0].content, '### Профиль');
  assert.equal(components[1].items[0].media.url, `attachment://${files[0].name}`);
  assert.ok(components[1].items[0].description.length <= 1024);
  assert.ok(components[1].items[0].description.isWellFormed());
  assert.deepEqual(files[0].data, image);
  assert.equal(components[4].divider, true);
  assert.equal(components[4].spacing, 1);
});

test('replaces an image with text and a select menu without retaining attachment or row state', () => {
  const group = [selectionRow([{ label: 'Игрок' }], 'choose')];
  const first = cardPayload({ image: Buffer.from('png'), description: 'Картинка', groups: [group] });
  const second = choicePayload({ description: '**Выберите игрока**', groups: [group] });
  assert.deepEqual(second.files, []);
  assert.deepEqual(second.attachments, []);
  assert.notEqual(first.attachments, second.attachments);
  assert.notEqual(first.allowedMentions.parse, second.allowedMentions.parse);
  assert.notEqual(first.components, second.components);
  assert.notEqual(first.components[0].components[1], second.components[0].components[1]);
  assert.deepEqual(second.components[0].toJSON().components.map(({ type }) => type), [
    ComponentType.TextDisplay, ComponentType.ActionRow,
  ]);
  const fallback = cardPayload({ description: 'Ошибка', heading: 'Лишняя шапка' });
  assert.deepEqual(fallback.components[0].toJSON().components, [{ type: ComponentType.TextDisplay, content: 'Ошибка' }]);
});

test('honors both component limits without leaving a trailing separator', () => {
  const wide = cardPayload({
    description: 'Карточка', groups: [rows(50, 'nav'), rows(5, 'links')],
  }).components[0].toJSON();
  const count = 1 + wide.components.reduce((number, child) => number + 1 + (child.components?.length || 0), 0);
  assert.ok(count <= 40);
  assert.equal(wide.components.filter(({ type }) => type === ComponentType.ActionRow).length, 6);
  assert.notEqual(wide.components.at(-1).type, ComponentType.Separator);
  const manyGroups = Array.from({ length: 10 }, (_, index) => rows(1, `group${index}`));
  const narrow = cardPayload({ description: 'Карточка', groups: manyGroups }).components[0].toJSON();
  assert.equal(narrow.components.length, 10);
  assert.notEqual(narrow.components.at(-1).type, ComponentType.Separator);
});
