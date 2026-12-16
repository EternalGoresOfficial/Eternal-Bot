import assert from 'node:assert/strict';
import test from 'node:test';
import { ComponentType, MessageFlags } from 'discord.js';
import { withLoading } from '../src/discord/loading.js';

test('fast work makes just the final edit', async () => {
  const calls = [];
  const final = { components: [] };
  const interaction = { editReply: async payload => calls.push(payload) };
  await withLoading(interaction, { view: 'profile' }, edit => edit(final), 0);
  assert.deepEqual(calls, [final]);
});

test('the final edit waits for the in-flight loading edit', async () => {
  const started = Promise.withResolvers();
  const sent = Promise.withResolvers();
  const final = { components: [] };
  const calls = [];
  const interaction = {
    async editReply(payload) {
      calls.push(payload);
      if (payload === final) return;
      started.resolve();
      await sent.promise;
    },
  };
  const operation = withLoading(interaction, { view: 'finishes' }, async edit => {
    await started.promise;
    const finished = edit(final);
    await Promise.resolve();
    assert.equal(calls.length, 1);
    sent.resolve();
    await finished;
  }, 0);

  await operation;
  assert.equal(calls[0].flags, MessageFlags.IsComponentsV2);
  assert.equal(calls[0].components[0].toJSON().components[0].content, '⏳ Загружаю финиши…');
  assert.equal(calls[1], final);
});

test('loading hides the gallery and restores its attachment and controls on error', async () => {
  const url = 'https://cdn.discordapp.com/attachments/1/2/card.png';
  const gallery = { type: ComponentType.MediaGallery, items: [
    { media: { url }, description: 'Карточка', spoiler: true },
    { media: { url: 'https://example.com/image.png' } },
  ] };
  const row = { type: ComponentType.ActionRow, components: [
    { type: ComponentType.Button, style: 1, custom_id: 'back', label: 'Назад' },
  ] };
  const original = { type: ComponentType.Container, accent_color: 42, components: [gallery, row] };
  const shown = Promise.withResolvers();
  const calls = [];
  const interaction = {
    message: {
      attachments: new Map([['2', { id: '2', name: 'card.png', url }]]),
      components: [{ toJSON: () => original }],
    },
    async editReply(payload) {
      calls.push(payload);
      shown.resolve();
    },
  };
  const failure = new Error('render failed');
  await assert.rejects(withLoading(interaction, { view: 'profile' }, async () => {
    await shown.promise;
    throw failure;
  }, 0), error => error === failure);

  assert.equal(calls.length, 2);
  assert.deepEqual(calls[0].attachments, [{ id: '2' }]);
  assert.deepEqual(calls[0].files, []);
  const expectedGallery = structuredClone(gallery);
  expectedGallery.items[0].media.url = 'attachment://card.png';
  const [loadingText] = calls[0].components[0].toJSON().components;
  assert.equal(loadingText.type, ComponentType.TextDisplay);
  assert.equal(calls[0].components[0].components.length, 1);
  assert.deepEqual(calls[1], {
    flags: MessageFlags.IsComponentsV2, allowedMentions: { parse: [] },
    attachments: [{ id: '2' }],
    components: [{ ...original, components: [expectedGallery, row] }],
  });
  assert.equal(gallery.items[0].media.url, url);
});
