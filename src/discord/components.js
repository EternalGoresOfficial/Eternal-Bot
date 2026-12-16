import { ActionRowBuilder, ButtonBuilder, ButtonStyle, StringSelectMenuBuilder, escapeMarkdown } from 'discord.js';

const site = 'https://eternal-gores.com';
export const text = value => String(value ?? '—').replace(/[\u0000-\u001f\u007f]+/g, ' ');
export const safe = value => escapeMarkdown(text(value)).replaceAll('@', '@\u200b').replaceAll('<', '<\u200b');
export const limit = (value, length = 80) => {
  const string = text(value).trim();
  const clipped = string.length > length ? `${string.slice(0, length - 1).replace(/[\uD800-\uDBFF]$/, '')}…` : string;
  return clipped || '—';
};

function siteUrl(path) {
  if (typeof path !== 'string' || path.length > 490 || /[\u0000-\u001f\\]/.test(path)) return null;
  try {
    const url = new URL(path, site);
    if (url.origin === site && !url.username && !url.password) return url.href;
  } catch {
    return null;
  }
  return null;
}

export const action = (id, label, { emoji, primary = false } = {}) => ({ id, label, emoji, primary });
export const link = (path, label, emoji = '🌐') => ({ url: siteUrl(path), label, emoji });
export const profileLink = (id, label = 'На сайте') => link(`/profile/id/${encodeURIComponent(id)}`, label);
export const clanLink = id => link(`/clans/${encodeURIComponent(id)}`, 'На сайте');
export const mapLink = id => link(`/maps/${encodeURIComponent(id)}/preview`, 'На сайте');

export function buttonRows(prefix, ...groups) {
  const buttons = [];
  const groupEnds = [];
  for (const group of groups) {
    for (const item of group.filter(Boolean)) {
      const button = new ButtonBuilder().setLabel(limit(item.label));
      if (item.emoji) button.setEmoji(item.emoji);
      if (item.url) button.setStyle(ButtonStyle.Link).setURL(item.url);
      else if (item.id) button.setStyle(item.primary ? ButtonStyle.Primary : ButtonStyle.Secondary).setCustomId(`${prefix}:${item.id}`);
      else continue;
      buttons.push(button);
    }
    groupEnds.push(buttons.length);
  }

  const maxButtons = 5;
  const rows = [];
  for (let start = 0; start < buttons.length;) {
    const remaining = buttons.length - start;
    const followingRows = Math.ceil(remaining / maxButtons) - 1;
    // Keep at least two buttons per row when possible and prefer a break between groups.
    const earliest = start + Math.max(2, remaining - followingRows * maxButtons);
    const latest = start + Math.min(maxButtons, remaining - followingRows * 2);
    const end = groupEnds.findLast(index => index >= earliest && index <= latest) ?? latest;
    rows.push(new ActionRowBuilder().addComponents(buttons.slice(start, end)));
    start = end;
  }
  return rows;
}

export function selectionRow(options, prefix, placeholder = 'Выберите совпадение') {
  return new ActionRowBuilder().addComponents(new StringSelectMenuBuilder()
    .setCustomId(`${prefix}:select`)
    .setPlaceholder(placeholder)
    .addOptions(options.slice(0, 25).map((option, index) => ({
      label: limit(option.label, 100),
      description: option.description ? limit(option.description, 100) : undefined,
      value: String(index),
    }))));
}
