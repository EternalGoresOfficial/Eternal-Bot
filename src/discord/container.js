import {
  ActionRowBuilder, AttachmentBuilder, ContainerBuilder, MediaGalleryBuilder,
  MediaGalleryItemBuilder, MessageFlags, SeparatorBuilder, SeparatorSpacingSize, TextDisplayBuilder,
} from 'discord.js';

const filename = 'eternal-gores.png';
const maxChildren = 10;
const maxComponents = 40;
const clip = (value, limit) => value.slice(0, limit).replace(/[\uD800-\uDBFF]$/, '').toWellFormed();

export function cardPayload({ image, description, heading, groups = [] }) {
  const container = new ContainerBuilder();
  const body = description?.trim() || 'Карточка Eternal Gores';
  const files = [];
  if (image?.length) {
    if (heading?.trim()) {
      // The view already escapes user-provided names and adds title formatting.
      container.addTextDisplayComponents(new TextDisplayBuilder().setContent(`### ${clip(heading.trim(), 240)}`));
    }
    const item = new MediaGalleryItemBuilder()
      .setURL(`attachment://${filename}`)
      .setDescription(clip(body.replace(/\s+/g, ' '), 1024));
    container.addMediaGalleryComponents(new MediaGalleryBuilder().addItems(item));
    files.push(new AttachmentBuilder(image, { name: filename }));
  } else {
    container.addTextDisplayComponents(new TextDisplayBuilder().setContent(clip(body, 4000)));
  }

  let total = 1 + container.components.length;
  let separate = false;
  for (const group of groups) {
    let first = true;
    for (const row of group) {
      if (!row.components.length) continue;
      const needsSeparator = first && separate;
      const addedChildren = needsSeparator ? 2 : 1;
      const addedTotal = addedChildren + row.components.length;
      if (container.components.length + addedChildren > maxChildren || total + addedTotal > maxComponents) break;
      if (needsSeparator) {
        container.addSeparatorComponents(new SeparatorBuilder().setDivider(true).setSpacing(SeparatorSpacingSize.Small));
      }
      container.addActionRowComponents(new ActionRowBuilder(structuredClone(row.toJSON())));
      first = false;
      separate = true;
      total += addedTotal;
    }
  }

  return {
    flags: MessageFlags.IsComponentsV2,
    allowedMentions: { parse: [], users: [], roles: [], repliedUser: false },
    attachments: [],
    files,
    components: [container],
  };
}

export function choicePayload({ description, groups }) {
  return cardPayload({ description, groups });
}
